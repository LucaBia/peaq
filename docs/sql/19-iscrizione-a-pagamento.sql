-- PEAQ Race · blocco 19 · iscrizione a pagamento, lista d'attesa e crediti (7 dicembre 2026). Nessun dato cambiato.
-- Un nuovo modo di iscriversi a una gara, «register», accanto alla conferma gratuita («choose_league», che resta com'è):
--  · finestra: apre 4 settimane prima (24 h prima dalla Tappa 3, 48 h prima dalla Tappa 15), chiude 24 h prima del via;
--    le due date si possono scrivere a mano su events (registration_opens_at, registration_closes_at);
--  · contatto di emergenza obbligatorio; si parte con la propria lega (come il blocco 18);
--  · prezzo: il credito migliore si applica da solo (metà prezzo), la gara gratis solo se l'atleta lo chiede;
--  · pagamento con un link esterno scritto sulla gara (events.payment_url): l'iscrizione resta «in attesa di pagamento»,
--    tiene il posto, e un admin la segna pagata. Con un fornitore vero basterà far scrivere a lui la stessa riga di payments;
--  · gara piena: lista d'attesa. Quando si libera un posto, offerta di 12 ore al primo (prima chi è dalla Tappa 5), poi al successivo;
--  · annullare: rimborso fino a 48 h prima del via (24 h dalla Tappa 6); dopo si annulla senza rimborso;
--  · gara annullata o atleta tolto da un admin: iscrizione chiusa e pagamento «da rimborsare»;
--  · crediti delle Tappe: metà prezzo alla 2 e alla 8, gara gratis alla 12 e alla 18, validi 12 mesi.
-- Le offerte scadute si chiudono alla prima azione sulla gara (non c'è ancora un lavoro pianificato).
begin;

-- ── 1. Colonne e stati.
alter table public.events
  add column payment_url text check (payment_url is null or (char_length(payment_url) <= 500 and payment_url ~ '^https://[^[:space:]]+$'));
alter table public.events drop constraint events_signup_mode_check;
alter table public.events add constraint events_signup_mode_check check (signup_mode in ('none','choose_league','register'));
comment on column public.events.signup_mode is 'none = dall''app non ci si iscrive; choose_league = conferma gratuita; register = iscrizione completa (prezzo, lista d''attesa, crediti)';

alter table public.registrations add column price_cents integer check (price_cents >= 0);
comment on column public.registrations.price_cents is 'quanto deve pagare l''atleta dopo i crediti (0 = niente)';

alter table public.race_credits add column stage integer check (stage > 1);
create unique index race_credits_one_per_stage on public.race_credits (user_id, stage) where source = 'stage_reward';

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('new_follower','race_result','waitlist_offer'));

-- ── 2. Crediti delle Tappe: nascono quando si sale, spariscono (se non usati) se una pubblicazione viene annullata.
create or replace function public.peaq_stage_credits() returns trigger language plpgsql security definer set search_path = public as $$
declare before integer := 1;
begin
  if tg_op = 'UPDATE' then before := old.level; end if;
  if new.level > before then
    insert into public.race_credits (user_id, source, kind, stage, expires_at)
    select new.user_id, 'stage_reward', v.kind, v.stage, now() + interval '12 months'
    from (values (2, 'half_price'), (8, 'half_price'), (12, 'free'), (18, 'free')) v(stage, kind)
    where v.stage > before and v.stage <= new.level
    on conflict do nothing;
  elsif new.level < before then
    delete from public.race_credits where user_id = new.user_id and source = 'stage_reward' and stage > new.level and used_registration_id is null;
  end if;
  return new;
end $$;
revoke execute on function public.peaq_stage_credits() from public, anon, authenticated;
create trigger peaq_stage_credits after insert or update of level on public.athlete_progression for each row execute function public.peaq_stage_credits();

-- ── 3. Date e posti di una gara.
-- Da quando un atleta può iscriversi (con l'anticipo della sua Tappa) e fino a quando.
create or replace function public.peaq_signup_opens(_e public.events, _user_id uuid)
returns timestamptz language sql stable security definer set search_path = public as $$
  select coalesce(_e.registration_opens_at, _e.starts_at - interval '28 days')
    - case when coalesce((select g.level from public.athlete_progression g where g.user_id = _user_id), 1) >= 15 then interval '48 hours'
           when coalesce((select g.level from public.athlete_progression g where g.user_id = _user_id), 1) >= 3 then interval '24 hours'
           else interval '0' end;
$$;
create or replace function public.peaq_signup_closes(_e public.events)
returns timestamptz language sql immutable as $$ select coalesce(_e.registration_closes_at, _e.starts_at - interval '24 hours'); $$;
-- Fino a quando chi annulla viene rimborsato.
create or replace function public.peaq_refund_until(_e public.events, _user_id uuid)
returns timestamptz language sql stable security definer set search_path = public as $$
  select _e.starts_at - case when coalesce((select g.level from public.athlete_progression g where g.user_id = _user_id), 1) >= 6
    then interval '24 hours' else interval '48 hours' end;
$$;
-- Posti presi: chi ha pagato o sta pagando, chi è in gara e chi ha un'offerta ancora valida.
create or replace function public.peaq_taken(_event_id uuid)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from public.registrations r
  where r.event_id = _event_id
    and (r.status in ('pending_payment','confirmed','checked_in','finished','dnf') or (r.status = 'offered' and r.offered_until > now()));
$$;
revoke execute on function public.peaq_signup_opens(public.events, uuid), public.peaq_signup_closes(public.events),
  public.peaq_refund_until(public.events, uuid), public.peaq_taken(uuid) from public, anon, authenticated;

-- Chiude le offerte scadute e offre i posti liberi ai primi in lista (12 ore a testa), con un avviso nell'app.
create or replace function public.peaq_waitlist_offer(_event_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; nxt uuid; who uuid;
begin
  select * into e from public.events where id = _event_id;
  if e.id is null then return; end if;
  update public.registrations set status = 'expired', offered_until = null, updated_at = now()
    where event_id = _event_id and status = 'offered' and offered_until <= now();
  if e.status <> 'published' or e.signup_mode <> 'register' or not e.signup_open or now() >= public.peaq_signup_closes(e) then return; end if;
  while e.capacity is null or public.peaq_taken(_event_id) < e.capacity loop
    select r.id, r.user_id into nxt, who from public.registrations r
      left join public.athlete_progression g on g.user_id = r.user_id
      where r.event_id = _event_id and r.status = 'waiting'
      order by (coalesce(g.level, 1) >= 5) desc, r.updated_at, r.created_at limit 1;
    exit when nxt is null;
    update public.registrations set status = 'offered', offered_until = now() + interval '12 hours', updated_at = now() where id = nxt;
    insert into public.notifications (user_id, kind, event_id) values (who, 'waitlist_offer', _event_id);
    nxt := null;
  end loop;
end $$;
revoke execute on function public.peaq_waitlist_offer(uuid) from public, anon, authenticated;

-- ── 4. Quando un'iscrizione si chiude: il credito non usato torna, il pagamento fatto va rimborsato.
-- _refund = false: annullata dopo il termine, niente rimborso e il credito resta speso.
create or replace function public.peaq_close_registration(_registration_id uuid, _refund boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.payments set status = 'failed', updated_at = now() where registration_id = _registration_id and status = 'pending';
  if _refund then
    update public.payments set status = 'to_refund', updated_at = now() where registration_id = _registration_id and status = 'paid';
    update public.race_credits set used_registration_id = null, used_at = null where used_registration_id = _registration_id;
  end if;
end $$;
revoke execute on function public.peaq_close_registration(uuid, boolean) from public, anon, authenticated;

-- Tolto da un admin o gara annullata: sempre con rimborso.
create or replace function public.registrations_closed() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('cancelled_by_admin','cancelled_event') and old.status is distinct from new.status then
    perform public.peaq_close_registration(new.id, true);
  end if;
  return new;
end $$;
revoke execute on function public.registrations_closed() from public, anon, authenticated;
create trigger registrations_closed after update of status on public.registrations for each row execute function public.registrations_closed();

create or replace function public.events_cancelled() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    update public.registrations set status = 'cancelled_event', cancelled_at = now(), offered_until = null, updated_at = now()
      where event_id = new.id and status in ('pending_payment','confirmed','checked_in','waiting','offered');
  end if;
  return new;
end $$;
revoke execute on function public.events_cancelled() from public, anon, authenticated;
create trigger events_cancelled after update of status on public.events for each row execute function public.events_cancelled();

-- ── 5. Atleta: cosa vedo di una gara con iscrizione.
create or replace function public.event_registration(_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); e public.events%rowtype; r public.registrations%rowtype; st text; half integer; free integer; pay public.payments%rowtype; prio boolean;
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
    'emergency_name', r.emergency_contact_name, 'emergency_phone', r.emergency_contact_phone);
end $$;
revoke execute on function public.event_registration(uuid) from public, anon;
grant execute on function public.event_registration(uuid) to authenticated;

-- ── 6. Atleta: iscriversi (o accettare un'offerta della lista d'attesa). Restituisce il nuovo stato:
-- confirmed (gratis o coperta da un credito), pending_payment, waiting.
-- Errori: closed, not_open, emergency_required, invalid_league, not_your_league, locked, already.
create or replace function public.register_for_event(_event_id uuid, _league text, _emergency_name text, _emergency_phone text, _use_free boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); e public.events%rowtype; had public.registrations%rowtype; w uuid; waves integer; own text[];
  offered boolean; amount integer; credit uuid; st text; rid uuid;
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
    -- Gara piena: in lista d'attesa (chi c'era già tiene il suo posto in fila).
    insert into public.registrations (event_id, user_id, status, source, league_snapshot, wave_id, emergency_contact_name, emergency_contact_phone)
    values (_event_id, uid, 'waiting', 'app', _league, w, _emergency_name, _emergency_phone)
    on conflict (event_id, user_id) do update
      set league_snapshot = excluded.league_snapshot, wave_id = excluded.wave_id, emergency_contact_name = excluded.emergency_contact_name,
          emergency_contact_phone = excluded.emergency_contact_phone, cancelled_at = null, offered_until = null,
          updated_at = case when public.registrations.status = 'waiting' then public.registrations.updated_at else now() end, status = 'waiting';
    if had.status is distinct from 'waiting' then perform public.log_activity('registration.wait', 'event', _event_id::text); end if;
    return 'waiting';
  end if;

  -- Prezzo: gara gratis se chiesta e disponibile, altrimenti il credito a metà prezzo si applica da solo.
  amount := e.price_cents;
  if amount > 0 then
    if _use_free then
      select c.id into credit from public.race_credits c where c.user_id = uid and c.kind = 'free' and c.used_registration_id is null
        and (c.expires_at is null or c.expires_at > now()) order by c.expires_at nulls last, c.created_at limit 1;
      if credit is null then raise exception 'no_free_credit'; end if;
      amount := 0;
    else
      select c.id into credit from public.race_credits c where c.user_id = uid and c.kind = 'half_price' and c.used_registration_id is null
        and (c.expires_at is null or c.expires_at > now()) order by c.expires_at nulls last, c.created_at limit 1;
      if credit is not null then amount := (amount + 1) / 2; end if;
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
  if amount > 0 then
    insert into public.payments (user_id, registration_id, provider, provider_ref, amount_cents, status)
    values (uid, rid, 'link', gen_random_uuid()::text, amount, 'pending');
  end if;
  perform public.log_activity('registration.signup', 'event', _event_id::text, jsonb_build_object('start', _league, 'cents', amount, 'status', st));
  return st;
end $$;
revoke execute on function public.register_for_event(uuid, text, text, text, boolean) from public, anon;
grant execute on function public.register_for_event(uuid, text, text, text, boolean) to authenticated;

-- ── 7. Atleta: annullare. Restituisce 'refund' (pagamento da rimborsare), 'no_refund' (oltre il termine) o 'cancelled' (niente da rimborsare).
create or replace function public.cancel_registration(_event_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); e public.events%rowtype; r public.registrations%rowtype; refund boolean; paid boolean; o text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  select * into e from public.events where id = _event_id;
  if e.id is null then raise exception 'not_found'; end if;
  select * into r from public.registrations where event_id = _event_id and user_id = uid;
  if r.id is null or r.status not in ('pending_payment','confirmed','waiting','offered') then raise exception 'locked'; end if;
  -- A gara partita non si annulla più: chi non si presenta resta un'assenza.
  if not e.date_tbd and e.starts_at <= now() then raise exception 'closed'; end if;
  refund := r.status <> 'confirmed' or now() <= public.peaq_refund_until(e, uid);
  paid := exists (select 1 from public.payments p where p.registration_id = r.id and p.status = 'paid');
  update public.registrations set status = 'cancelled_by_user', cancelled_at = now(), offered_until = null, updated_at = now() where id = r.id;
  perform public.peaq_close_registration(r.id, refund);
  o := case when paid and refund then 'refund' when paid then 'no_refund' else 'cancelled' end;
  perform public.log_activity('registration.cancel', 'event', _event_id::text, jsonb_build_object('outcome', o));
  perform public.peaq_waitlist_offer(_event_id);
  return o;
end $$;
revoke execute on function public.cancel_registration(uuid) from public, anon;
grant execute on function public.cancel_registration(uuid) to authenticated;

-- I miei crediti (gare gratis e a metà prezzo ancora da usare).
create or replace function public.my_credits()
returns table (id uuid, kind text, source text, stage integer, expires_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.kind, c.source, c.stage, c.expires_at from public.race_credits c
  where c.user_id = auth.uid() and c.used_registration_id is null and (c.expires_at is null or c.expires_at > now())
  order by c.expires_at nulls last, c.created_at;
$$;
revoke execute on function public.my_credits() from public, anon;
grant execute on function public.my_credits() to authenticated;

-- ── 8. Admin: pagamenti.
create or replace function public.admin_list_payments(_event_id uuid default null)
returns table (id uuid, registration_id uuid, event_id uuid, event_title text, user_id uuid, username text, bib_number integer, email text,
  amount_cents integer, refunded_cents integer, status text, method_label text, registration_status text, created_at timestamptz, updated_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if _event_id is not null then perform public.peaq_waitlist_offer(_event_id); end if;
  return query
    select p.id, p.registration_id, r.event_id, ev.title, p.user_id, a.username, a.bib_number, u.email::text,
      p.amount_cents, p.refunded_cents, p.status, p.method_label, r.status, p.created_at, p.updated_at
    from public.payments p
    left join public.registrations r on r.id = p.registration_id
    left join public.events ev on ev.id = r.event_id
    left join public.athlete_profiles a on a.user_id = p.user_id
    left join auth.users u on u.id = p.user_id
    where _event_id is null or r.event_id = _event_id
    order by array_position(array['to_refund','pending','paid','refunded','failed'], p.status), p.created_at desc
    limit 500;
end $$;
revoke execute on function public.admin_list_payments(uuid) from public, anon;
grant execute on function public.admin_list_payments(uuid) to authenticated;

-- Segna un pagamento: 'paid' (arrivato: l'iscrizione è confermata), 'failed' (non arrivato: il posto torna libero),
-- 'refunded' (rimborso fatto dal fornitore). Errori: not_found, invalid_status.
create or replace function public.admin_set_payment(_payment_id uuid, _status text, _method text default null)
returns void language plpgsql security definer set search_path = public as $$
declare p public.payments%rowtype; r public.registrations%rowtype;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  select * into p from public.payments where id = _payment_id;
  if p.id is null then raise exception 'not_found'; end if;
  select * into r from public.registrations where id = p.registration_id;
  if r.event_id is not null then perform pg_advisory_xact_lock(hashtext('peaq_event_' || r.event_id::text)); end if;
  if _status = 'paid' and p.status = 'pending' then
    -- Pagato dopo che l'iscrizione era già stata chiusa: i soldi vanno restituiti.
    update public.payments set status = case when r.status = 'pending_payment' then 'paid' else 'to_refund' end,
      method_label = left(nullif(trim(coalesce(_method, '')), ''), 60), updated_at = now() where id = p.id;
    update public.registrations set status = 'confirmed', updated_at = now() where id = r.id and status = 'pending_payment';
  elsif _status = 'failed' and p.status = 'pending' then
    update public.registrations set status = 'expired', updated_at = now() where id = r.id and status = 'pending_payment';
    perform public.peaq_close_registration(r.id, true);
    if r.event_id is not null then perform public.peaq_waitlist_offer(r.event_id); end if;
  elsif _status = 'refunded' and p.status in ('to_refund','paid') then
    update public.payments set status = 'refunded', refunded_cents = amount_cents, updated_at = now() where id = p.id;
  else
    raise exception 'invalid_status';
  end if;
  perform public.log_activity('payment.' || _status, 'athlete', p.user_id::text, jsonb_build_object('cents', p.amount_cents, 'event', (select title from public.events where id = r.event_id)));
end $$;
revoke execute on function public.admin_set_payment(uuid, text, text) from public, anon;
grant execute on function public.admin_set_payment(uuid, text, text) to authenticated;

commit;
