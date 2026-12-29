-- PEAQ Race · blocco 27 · codici sconto nell'iscrizione a pagamento (Figma C3 «Hai un codice sconto?», 8 dicembre 2026).
-- Cosa fa (solo aggiunte: nessun dato cambiato):
--  1. Due tabelle nuove: discount_codes (i codici, creati da un admin) e discount_redemptions (chi ha usato quale codice).
--     Un codice: sconto in percentuale (1–100) OPPURE in centesimi; gara facoltativa (vale solo per quella), scadenza
--     facoltativa, numero massimo di usi facoltativo, attivo sì/no. Un solo uso per atleta e codice.
--     Gli atleti non leggono i codici dalla tabella (niente elenco da sbirciare): solo la funzione di controllo.
--  2. check_discount_code (sola lettura): dice all'app se il codice va bene e quanto si paga; se no, perché.
--  3. register_for_event riceve il codice (_code, facoltativo). Codice e crediti NON si sommano: si applica lo sconto
--     migliore (la gara gratis, se chiesta, vince sempre). A parità vince il codice, così il credito resta per un'altra gara.
--     Il codice si usa solo quando conta: gara a pagamento, posto libero (non in lista d'attesa), gara gratis non chiesta.
--     ATTENZIONE: la funzione vecchia a 5 argomenti si toglie e si crea quella nuova a 6, nella stessa transazione.
--     Il sito pubblicato da main la chiama con gli argomenti per nome e senza _code: trova la nuova (il codice vale null).
--  4. peaq_close_registration (stessa firma): quando un'iscrizione si chiude con rimborso il codice torna usabile.
--  5. event_registration (stessa firma): due chiavi in più, 'code' e 'code_cents' (il codice usato e lo sconto).
--  6. Admin: admin_discount_codes (elenco con gli usi), admin_create_discount_code, admin_set_discount_code_active,
--     admin_discount_uses (chi l'ha usato). Ogni scrittura va nel registro attività.
-- Tutto o niente.
begin;

-- ── 1. Tabelle.
create table public.discount_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^[A-Z0-9][A-Z0-9_-]{2,29}$'),
  percent_off integer check (percent_off between 1 and 100),
  amount_off_cents integer check (amount_off_cents > 0 and amount_off_cents <= 1000000),
  event_id uuid references public.events(id) on delete cascade,
  expires_at timestamptz,
  max_uses integer check (max_uses > 0),
  active boolean not null default true,
  note text check (char_length(note) <= 200),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((percent_off is null) <> (amount_off_cents is null))
);
create unique index discount_codes_code_key on public.discount_codes (code);

create table public.discount_redemptions (
  id uuid primary key default gen_random_uuid(),
  code_id uuid not null references public.discount_codes(id) on delete cascade,
  user_id uuid references public.athlete_profiles(user_id) on delete set null,
  registration_id uuid references public.registrations(id) on delete set null,
  discount_cents integer not null check (discount_cents >= 0),
  created_at timestamptz not null default now(),
  -- Iscrizione chiusa con rimborso: l'uso non conta più e il codice torna usabile.
  released_at timestamptz
);
create unique index discount_redemptions_one_per_athlete on public.discount_redemptions (code_id, user_id) where released_at is null;
create index discount_redemptions_registration_idx on public.discount_redemptions (registration_id);

revoke all on public.discount_codes, public.discount_redemptions from anon, authenticated;
grant all on public.discount_codes, public.discount_redemptions to service_role;
grant select on public.discount_codes, public.discount_redemptions to authenticated;
alter table public.discount_codes enable row level security;
alter table public.discount_redemptions enable row level security;
create policy "Admins read discount codes" on public.discount_codes for select to authenticated using (public.has_role(auth.uid(),'admin'));
create policy "Own discount uses read" on public.discount_redemptions for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));

-- ── 2. Il prezzo con un codice (arrotondato al centesimo in su, come la metà prezzo) e il controllo di un codice.
create or replace function public.peaq_code_price(_amount integer, _percent integer, _off integer)
returns integer language sql immutable as $$
  select case when _amount <= 0 then 0 when _percent is not null then (_amount * (100 - _percent) + 99) / 100 else greatest(0, _amount - coalesce(_off, 0)) end;
$$;

-- Se un codice vale per questo atleta e questa gara. Restituisce {status, id, code, cents}: status 'ok' oppure
-- not_found (non esiste o è spento: stessa risposta, per non dire quali codici esistono), expired, other_event,
-- used (l'atleta l'ha già usato), exhausted (finiti gli usi). cents = prezzo della gara con il codice.
create or replace function public.peaq_code_lookup(_e public.events, _user_id uuid, _code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d public.discount_codes%rowtype; c text := upper(btrim(coalesce(_code, '')));
begin
  select * into d from public.discount_codes x where x.code = c and x.active;
  if d.id is null then return jsonb_build_object('status', 'not_found', 'code', c); end if;
  if d.expires_at is not null and d.expires_at <= now() then return jsonb_build_object('status', 'expired', 'code', d.code); end if;
  if d.event_id is not null and d.event_id <> _e.id then return jsonb_build_object('status', 'other_event', 'code', d.code); end if;
  if exists (select 1 from public.discount_redemptions u where u.code_id = d.id and u.user_id = _user_id and u.released_at is null) then
    return jsonb_build_object('status', 'used', 'code', d.code);
  end if;
  if d.max_uses is not null and (select count(*) from public.discount_redemptions u where u.code_id = d.id and u.released_at is null) >= d.max_uses then
    return jsonb_build_object('status', 'exhausted', 'code', d.code);
  end if;
  return jsonb_build_object('status', 'ok', 'id', d.id, 'code', d.code, 'cents', public.peaq_code_price(_e.price_cents, d.percent_off, d.amount_off_cents));
end $$;
revoke execute on function public.peaq_code_price(integer, integer, integer), public.peaq_code_lookup(public.events, uuid, text) from public, anon, authenticated;

-- Atleta: prima di iscriversi. Restituisce {status, code, price_cents (prezzo della gara), code_cents (con il codice),
-- final_cents (quello che pagherà davvero), applied ('code', 'half_price', 'free' o null)}.
-- status: ok, not_found, expired, other_event, used, exhausted, free_race (gara gratis: il codice non serve), not_found anche per una gara che non vedo.
create or replace function public.check_discount_code(_event_id uuid, _code text, _use_free boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); e public.events%rowtype; l jsonb; half boolean; free boolean; best integer; applied text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into e from public.events where id = _event_id and status = 'published';
  if e.id is null then return jsonb_build_object('status', 'not_found'); end if;
  if e.price_cents <= 0 then return jsonb_build_object('status', 'free_race', 'price_cents', 0); end if;
  l := public.peaq_code_lookup(e, uid, _code);
  if l->>'status' <> 'ok' then return jsonb_build_object('status', l->>'status', 'code', l->>'code', 'price_cents', e.price_cents); end if;
  half := exists (select 1 from public.race_credits c where c.user_id = uid and c.kind = 'half_price' and c.used_registration_id is null and (c.expires_at is null or c.expires_at > now()));
  free := coalesce(_use_free, false) and exists (select 1 from public.race_credits c where c.user_id = uid and c.kind = 'free' and c.used_registration_id is null and (c.expires_at is null or c.expires_at > now()));
  best := (l->>'cents')::int; applied := 'code';
  if free then best := 0; applied := 'free';
  elsif half and (e.price_cents + 1) / 2 < best then best := (e.price_cents + 1) / 2; applied := 'half_price';
  end if;
  return jsonb_build_object('status', 'ok', 'code', l->>'code', 'price_cents', e.price_cents, 'code_cents', (l->>'cents')::int, 'final_cents', best, 'applied', applied);
end $$;
revoke execute on function public.check_discount_code(uuid, text, boolean) from public, anon;
grant execute on function public.check_discount_code(uuid, text, boolean) to authenticated;

-- ── 3. Iscriversi, ora con il codice. Tutto il resto è come nel blocco 19.
-- Errori nuovi: code_not_found, code_expired, code_other_event, code_used, code_exhausted (solo quando il codice conta).
drop function public.register_for_event(uuid, text, text, text, boolean);
create function public.register_for_event(_event_id uuid, _league text, _emergency_name text, _emergency_phone text, _use_free boolean default false, _code text default null)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); e public.events%rowtype; had public.registrations%rowtype; w uuid; waves integer; own text[];
  offered boolean; amount integer; credit uuid; st text; rid uuid; l jsonb; code_id uuid; code_cents integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.athlete_profiles p where p.user_id = uid and p.onboarding_completed_at is not null) then
    raise exception 'incomplete_profile';
  end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  select * into e from public.events where id = _event_id;
  if e.id is null or e.status <> 'published' then raise exception 'not_found'; end if;
  if e.signup_mode <> 'register' or not e.signup_open or e.date_tbd then raise exception 'closed'; end if;
  if now() < public.peaq_signup_opens(e, uid) then raise exception 'not_open'; end if;
  if now() >= public.peaq_signup_closes(e) then raise exception 'closed'; end if;
  _emergency_name := nullif(trim(coalesce(_emergency_name, '')), ''); _emergency_phone := nullif(trim(coalesce(_emergency_phone, '')), '');
  if _emergency_name is null or _emergency_phone is null or char_length(_emergency_name) > 120 or _emergency_phone !~ '^\+?[0-9 ().-]{6,30}$' then
    raise exception 'emergency_required';
  end if;
  -- La lega: la propria, salvo le gare con una sola partenza (come nel blocco 18).
  select count(*) into waves from public.event_waves v where v.event_id = _event_id;
  if waves > 0 then
    select v.id into w from public.event_waves v where v.event_id = _event_id and _league = any(v.leagues) order by v.number limit 1;
    if w is null then raise exception 'invalid_league'; end if;
    if waves > 1 then
      select coalesce(array_agg(r.league), '{}') into own from public.athlete_ratings r
        where r.user_id = uid and (e.discipline = 'both' or r.discipline = e.discipline);
      if cardinality(own) = 0 then own := array['collina']; end if;
      if not (_league = any(own)) then raise exception 'not_your_league'; end if;
    end if;
  elsif _league is not null and _league not in ('valle','collina','passo','cresta','vetta','peaq') then raise exception 'invalid_league';
  end if;

  perform public.peaq_waitlist_offer(_event_id);
  select * into had from public.registrations where event_id = _event_id and user_id = uid;
  if had.status in ('pending_payment','confirmed') then raise exception 'already'; end if;
  if had.id is not null and had.status not in ('cancelled_by_user','expired','waiting','offered') then raise exception 'locked'; end if;
  offered := coalesce(had.status = 'offered' and had.offered_until > now(), false);

  if not offered and e.capacity is not null and public.peaq_taken(_event_id) >= e.capacity then
    -- Gara piena: in lista d'attesa (chi c'era già tiene il suo posto in fila). Il codice si userà quando arriva il posto.
    insert into public.registrations (event_id, user_id, status, source, league_snapshot, wave_id, emergency_contact_name, emergency_contact_phone)
    values (_event_id, uid, 'waiting', 'app', _league, w, _emergency_name, _emergency_phone)
    on conflict (event_id, user_id) do update
      set league_snapshot = excluded.league_snapshot, wave_id = excluded.wave_id, emergency_contact_name = excluded.emergency_contact_name,
          emergency_contact_phone = excluded.emergency_contact_phone, cancelled_at = null, offered_until = null,
          updated_at = case when public.registrations.status = 'waiting' then public.registrations.updated_at else now() end, status = 'waiting';
    if had.status is distinct from 'waiting' then perform public.log_activity('registration.wait', 'event', _event_id::text); end if;
    return 'waiting';
  end if;

  -- Prezzo: gara gratis se chiesta e disponibile; altrimenti lo sconto migliore tra il credito a metà prezzo e il codice
  -- (non si sommano; a parità il codice, così il credito resta).
  amount := e.price_cents;
  if amount > 0 then
    if _use_free then
      select c.id into credit from public.race_credits c where c.user_id = uid and c.kind = 'free' and c.used_registration_id is null
        and (c.expires_at is null or c.expires_at > now()) order by c.expires_at nulls last, c.created_at limit 1;
      if credit is null then raise exception 'no_free_credit'; end if;
      amount := 0;
    else
      if nullif(btrim(coalesce(_code, '')), '') is not null then
        perform pg_advisory_xact_lock(hashtext('peaq_code_' || upper(btrim(_code))));
        l := public.peaq_code_lookup(e, uid, _code);
        if l->>'status' <> 'ok' then raise exception '%', 'code_' || (l->>'status'); end if;
        code_id := (l->>'id')::uuid; code_cents := (l->>'cents')::int;
      end if;
      select c.id into credit from public.race_credits c where c.user_id = uid and c.kind = 'half_price' and c.used_registration_id is null
        and (c.expires_at is null or c.expires_at > now()) order by c.expires_at nulls last, c.created_at limit 1;
      if credit is not null and (code_id is null or (amount + 1) / 2 < code_cents) then
        amount := (amount + 1) / 2; code_id := null;
      elsif code_id is not null then
        credit := null; code_cents := amount - code_cents; amount := amount - code_cents;
      end if;
    end if;
  end if;
  st := case when amount = 0 then 'confirmed' else 'pending_payment' end;

  insert into public.registrations (event_id, user_id, status, source, league_snapshot, wave_id, emergency_contact_name, emergency_contact_phone, price_cents)
  values (_event_id, uid, st, 'app', _league, w, _emergency_name, _emergency_phone, amount)
  on conflict (event_id, user_id) do update
    set status = excluded.status, league_snapshot = excluded.league_snapshot, wave_id = excluded.wave_id,
        emergency_contact_name = excluded.emergency_contact_name, emergency_contact_phone = excluded.emergency_contact_phone,
        price_cents = excluded.price_cents, cancelled_at = null, offered_until = null, updated_at = now()
  returning id into rid;
  if credit is not null then update public.race_credits set used_registration_id = rid, used_at = now() where id = credit; end if;
  if code_id is not null then
    insert into public.discount_redemptions (code_id, user_id, registration_id, discount_cents) values (code_id, uid, rid, code_cents);
  end if;
  if amount > 0 then
    insert into public.payments (user_id, registration_id, provider, provider_ref, amount_cents, status)
    values (uid, rid, 'link', gen_random_uuid()::text, amount, 'pending');
  end if;
  perform public.log_activity('registration.signup', 'event', _event_id::text, jsonb_build_object('start', _league, 'cents', amount, 'status', st)
    || case when code_id is not null then jsonb_build_object('code', l->>'code') else '{}'::jsonb end);
  return st;
end $$;
revoke execute on function public.register_for_event(uuid, text, text, text, boolean, text) from public, anon;
grant execute on function public.register_for_event(uuid, text, text, text, boolean, text) to authenticated;

-- ── 4. Iscrizione chiusa: come nel blocco 19, e con il rimborso torna usabile anche il codice.
create or replace function public.peaq_close_registration(_registration_id uuid, _refund boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.payments set status = 'failed', updated_at = now() where registration_id = _registration_id and status = 'pending';
  if _refund then
    update public.payments set status = 'to_refund', updated_at = now() where registration_id = _registration_id and status = 'paid';
    update public.race_credits set used_registration_id = null, used_at = null where used_registration_id = _registration_id;
    update public.discount_redemptions set released_at = now() where registration_id = _registration_id and released_at is null;
  end if;
end $$;
revoke execute on function public.peaq_close_registration(uuid, boolean) from public, anon, authenticated;

-- ── 5. Atleta: cosa vedo di una gara con iscrizione (come nel blocco 19, più il codice usato).
create or replace function public.event_registration(_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); e public.events%rowtype; r public.registrations%rowtype; st text; half integer; free integer; pay public.payments%rowtype; prio boolean;
  used_code text; used_cents integer;
begin
  if uid is null then return null; end if;
  prio := coalesce((select g.level from public.athlete_progression g where g.user_id = uid), 1) >= 5;
  select * into e from public.events where id = _event_id and status = 'published';
  if e.id is null then return null; end if;
  select * into r from public.registrations where event_id = _event_id and user_id = uid;
  st := case when r.status = 'offered' and r.offered_until <= now() then 'expired' else r.status end;
  select count(*) filter (where c.kind = 'half_price'), count(*) filter (where c.kind = 'free') into half, free
    from public.race_credits c where c.user_id = uid and c.used_registration_id is null and (c.expires_at is null or c.expires_at > now());
  select * into pay from public.payments p where p.registration_id = r.id order by p.created_at desc limit 1;
  select d.code, u.discount_cents into used_code, used_cents from public.discount_redemptions u join public.discount_codes d on d.id = u.code_id
    where u.registration_id = r.id and u.released_at is null order by u.created_at desc limit 1;
  return jsonb_build_object(
    'status', st, 'league', r.league_snapshot, 'taken', public.peaq_taken(_event_id), 'capacity', e.capacity,
    'price_cents', e.price_cents, 'my_price_cents', r.price_cents,
    'half_credits', half, 'free_credits', free,
    'opens_at', public.peaq_signup_opens(e, uid), 'closes_at', public.peaq_signup_closes(e),
    'refund_until', public.peaq_refund_until(e, uid),
    'offered_until', case when st = 'offered' then r.offered_until end,
    'waiting_position', case when st = 'waiting' then (select count(*) from public.registrations w
        left join public.athlete_progression g on g.user_id = w.user_id
        where w.event_id = _event_id and w.status = 'waiting'
          and ((coalesce(g.level, 1) >= 5 and not prio) or ((coalesce(g.level, 1) >= 5) = prio and (w.updated_at, w.created_at) <= (r.updated_at, r.created_at)))) end,
    'payment_status', pay.status,
    'payment_url', case when st = 'pending_payment' then e.payment_url end,
    'emergency_name', r.emergency_contact_name, 'emergency_phone', r.emergency_contact_phone,
    'code', used_code, 'code_cents', used_cents);
end $$;
revoke execute on function public.event_registration(uuid) from public, anon;
grant execute on function public.event_registration(uuid) to authenticated;

-- ── 6. Admin.
-- Tutti i codici, i più nuovi prima, con gli usi che contano (non quelli tornati liberi con un rimborso).
create or replace function public.admin_discount_codes()
returns table (id uuid, code text, percent_off integer, amount_off_cents integer, event_id uuid, event_title text, expires_at timestamptz,
  max_uses integer, active boolean, note text, uses integer, created_at timestamptz, created_by_username text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select d.id, d.code, d.percent_off, d.amount_off_cents, d.event_id, ev.title, d.expires_at, d.max_uses, d.active, d.note,
      (select count(*)::int from public.discount_redemptions u where u.code_id = d.id and u.released_at is null), d.created_at, a.username
    from public.discount_codes d
    left join public.events ev on ev.id = d.event_id
    left join public.athlete_profiles a on a.user_id = d.created_by
    order by d.created_at desc
    limit 500;
end $$;

-- Crea un codice. Esattamente uno tra percentuale e centesimi. Il codice si scrive in maiuscolo (lettere, cifre, - e _).
-- Errori: invalid_code, invalid_discount, invalid_uses, invalid_expiry (già passata), event_not_found, too_long, duplicate.
create or replace function public.admin_create_discount_code(_code text, _percent_off integer, _amount_off_cents integer,
  _event_id uuid default null, _expires_at timestamptz default null, _max_uses integer default null, _note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare c text := upper(btrim(coalesce(_code, ''))); n text := nullif(btrim(coalesce(_note, '')), ''); nid uuid;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if c !~ '^[A-Z0-9][A-Z0-9_-]{2,29}$' then raise exception 'invalid_code'; end if;
  if (_percent_off is null) = (_amount_off_cents is null) or _percent_off not between 1 and 100 or _amount_off_cents not between 1 and 1000000 then
    raise exception 'invalid_discount';
  end if;
  if _max_uses is not null and _max_uses < 1 then raise exception 'invalid_uses'; end if;
  if _expires_at is not null and _expires_at <= now() then raise exception 'invalid_expiry'; end if;
  if _event_id is not null and not exists (select 1 from public.events ev where ev.id = _event_id) then raise exception 'event_not_found'; end if;
  if char_length(n) > 200 then raise exception 'too_long'; end if;
  if exists (select 1 from public.discount_codes d where d.code = c) then raise exception 'duplicate'; end if;
  insert into public.discount_codes (code, percent_off, amount_off_cents, event_id, expires_at, max_uses, note)
  values (c, _percent_off, _amount_off_cents, _event_id, _expires_at, _max_uses, n) returning discount_codes.id into nid;
  perform public.log_activity('discount.create', 'discount', nid::text, jsonb_build_object('code', c, 'percent', _percent_off, 'cents', _amount_off_cents,
    'event', (select ev.title from public.events ev where ev.id = _event_id), 'max_uses', _max_uses));
  return nid;
end $$;

-- Accende o spegne un codice. Spento, non vale più per nessuno; chi l'ha già usato tiene il suo prezzo. Errori: not_found.
create or replace function public.admin_set_discount_code_active(_id uuid, _active boolean)
returns void language plpgsql security definer set search_path = public as $$
declare d public.discount_codes%rowtype;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  select * into d from public.discount_codes x where x.id = _id;
  if d.id is null then raise exception 'not_found'; end if;
  if d.active is distinct from coalesce(_active, false) then
    update public.discount_codes set active = coalesce(_active, false), updated_at = now() where id = _id;
    perform public.log_activity(case when coalesce(_active, false) then 'discount.on' else 'discount.off' end, 'discount', _id::text, jsonb_build_object('code', d.code));
  end if;
end $$;

-- Chi ha usato un codice: atleta, gara, sconto, stato dell'iscrizione; released_at se il codice è tornato libero con un rimborso.
create or replace function public.admin_discount_uses(_id uuid)
returns table (id uuid, user_id uuid, username text, event_id uuid, event_title text, discount_cents integer, registration_status text,
  created_at timestamptz, released_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select u.id, u.user_id, a.username, r.event_id, ev.title, u.discount_cents, r.status, u.created_at, u.released_at
    from public.discount_redemptions u
    left join public.athlete_profiles a on a.user_id = u.user_id
    left join public.registrations r on r.id = u.registration_id
    left join public.events ev on ev.id = r.event_id
    where u.code_id = _id
    order by u.created_at desc
    limit 500;
end $$;

revoke execute on function public.admin_discount_codes(), public.admin_create_discount_code(text, integer, integer, uuid, timestamptz, integer, text),
  public.admin_set_discount_code_active(uuid, boolean), public.admin_discount_uses(uuid) from public, anon;
grant execute on function public.admin_discount_codes(), public.admin_create_discount_code(text, integer, integer, uuid, timestamptz, integer, text),
  public.admin_set_discount_code_active(uuid, boolean), public.admin_discount_uses(uuid) to authenticated;

commit;
