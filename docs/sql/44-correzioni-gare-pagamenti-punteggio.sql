-- PEAQ Race · blocco 44 · correzioni dopo il controllo del 9 dicembre 2026 (gruppo db-b): gare, iscrizioni, pagamenti,
-- lista d'attesa, crediti, risultati, punteggio, avvisi «Nuove gare» e «Nuova Tappa», events_guard.
-- Nessun dato della gara pilota cambia (è una gara a conferma gratuita: le funzioni dell'iscrizione completa non la toccano).
-- Funzioni ricreate con la stessa firma, partendo dalla loro ultima versione (indicata accanto a ognuna): il sito
-- pubblicato da main non chiama nessuna di queste funzioni e non legge le colonne nuove.
--
-- Cosa cambia e perché, un punto per ogni problema del controllo:
--  P00 · «Nuove gare» diceva «Iscrizioni aperte» appena una gara con iscrizione completa era pubblicata, anche se le
--        iscrizioni si aprono solo 4 settimane prima del via; quando si aprivano davvero non arrivava niente. Ora il trigger
--        avvisa solo chi può già iscriversi; gli altri ricevono l'avviso dal lavoro nuovo «peaq-nuove-gare» (ogni 15 minuti)
--        quando si apre la loro finestra (con l'anticipo della Tappa). Gli avvisi già mandati troppo presto si tolgono.
--  P27 · Avvisi dentro l'app (deciso da Giovanni il 9 dicembre): gli interruttori delle notifiche valgono solo per le
--        notifiche sul telefono. my_notifications non filtra più con notification_preferences (stesse colonne).
--  P30 · «Nuova Tappa» attribuiva alla gara in pubblicazione i 100 XP di un invito. Ora il premio dell'invito lo segnala al
--        trigger, che in quel caso scrive l'avviso senza gara né XP (come prima del blocco 37).
--  P02 · Pagamento arrivato dopo l'annullamento. Chi annulla prima che l'admin segni il pagamento ha il pagamento «non
--        arrivato» (failed); se poi i soldi arrivano, il pannello non poteva più registrarli. admin_set_payment ora accetta
--        «pagato» anche da «non arrivato»: il pagamento passa a «da rimborsare» (il posto non torna).
--  P03 · Offerta della lista d'attesa oltre la chiusura delle iscrizioni. L'offerta dura 12 ore ma mai oltre la chiusura
--        (dopo non si può più accettare): peaq_waitlist_offer scrive come scadenza la più vicina tra le due.
--  P08 · «Aggiungi» e «Rimetti in gara» dal pannello contavano solo i posti confermati. admin_set_registration ora conta i
--        posti come l'atleta (peaq_taken: anche chi deve pagare e le offerte valide), senza il posto che l'atleta stesso tiene.
--  P13 · Iscriversi di nuovo alla stessa gara dopo un annullamento in ritardo faceva tornare «da rimborsare» il pagamento
--        perso e libero il credito o il codice spesi. Ora un annullamento senza rimborso segna pagamento, credito e codice
--        come «persi» (colonna nuova forfeited_at): le chiusure successive della stessa iscrizione non li toccano più.
--  P32 · Lo stesso credito usato da due iscrizioni nello stesso istante. register_for_event prende un blocco per atleta
--        prima di scegliere il credito: la seconda iscrizione aspetta la prima e non trova più il credito già usato.
--  P65 · «Togli dalla gara» (deciso da Giovanni il 9 dicembre): admin_set_registration con 'cancelled_by_admin' chiude anche
--        chi deve pagare, chi è in lista d'attesa e chi ha un'offerta; il posto liberato passa al primo della lista d'attesa.
--  P69 · Il posto offerto a chi è in pausa per le assenze o sospeso (che non può accettarlo). peaq_waitlist_offer lo salta:
--        resta in fila al suo posto e il posto va al successivo.
--
-- Tutto o niente.
begin;

-- ══ 1. Colonne (P13).
alter table public.payments add column forfeited_at timestamptz;
alter table public.race_credits add column forfeited_at timestamptz;
alter table public.discount_redemptions add column forfeited_at timestamptz;
comment on column public.payments.forfeited_at is 'iscrizione annullata dopo il termine: il pagamento resta a PEAQ e le chiusure successive della stessa iscrizione non lo toccano (blocco 44)';
comment on column public.race_credits.forfeited_at is 'iscrizione annullata dopo il termine: il credito resta speso per sempre, anche se l''atleta si iscrive di nuovo alla stessa gara (blocco 44)';
comment on column public.discount_redemptions.forfeited_at is 'iscrizione annullata dopo il termine: il codice resta usato per sempre, anche se l''atleta si iscrive di nuovo alla stessa gara (blocco 44)';

-- ══ 2. Lista d'attesa (P03, P69). Ultima versione: blocco 19.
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
    -- Blocco 44 (P69): chi è in pausa per le assenze o sospeso non potrebbe accettare; resta in fila al suo posto.
    select r.id, r.user_id into nxt, who from public.registrations r
      left join public.athlete_progression g on g.user_id = r.user_id
      where r.event_id = _event_id and r.status = 'waiting'
        and (public.peaq_absences(r.user_id)->>'pause_until') is null and not public.peaq_suspended(r.user_id)
      order by (coalesce(g.level, 1) >= 5) desc, r.updated_at, r.created_at limit 1;
    exit when nxt is null;
    -- Blocco 44 (P03): 12 ore, ma mai oltre la chiusura delle iscrizioni, perché dopo l'offerta non si può più accettare.
    update public.registrations set status = 'offered', offered_until = least(now() + interval '12 hours', public.peaq_signup_closes(e)), updated_at = now()
      where id = nxt;
    insert into public.notifications (user_id, kind, event_id) values (who, 'waitlist_offer', _event_id);
    nxt := null;
  end loop;
end $$;
revoke execute on function public.peaq_waitlist_offer(uuid) from public, anon, authenticated;

-- ══ 3. Iscrizione chiusa (P13). Ultima versione: blocco 27.
-- Con rimborso: come prima, ma solo pagamenti, crediti e codici non persi. Senza rimborso (annullata dopo il termine):
-- il pagamento fatto, il credito e il codice usati restano spesi e vengono segnati, così una nuova iscrizione alla stessa
-- gara (che riusa la stessa riga di registrations) non li fa tornare indietro quando si chiude.
create or replace function public.peaq_close_registration(_registration_id uuid, _refund boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.payments set status = 'failed', updated_at = now() where registration_id = _registration_id and status = 'pending';
  if _refund then
    update public.payments set status = 'to_refund', updated_at = now()
      where registration_id = _registration_id and status = 'paid' and forfeited_at is null;
    update public.race_credits set used_registration_id = null, used_at = null
      where used_registration_id = _registration_id and forfeited_at is null;
    update public.discount_redemptions set released_at = now()
      where registration_id = _registration_id and released_at is null and forfeited_at is null;
  else
    update public.payments set forfeited_at = now() where registration_id = _registration_id and status = 'paid' and forfeited_at is null;
    update public.race_credits set forfeited_at = now() where used_registration_id = _registration_id and forfeited_at is null;
    update public.discount_redemptions set forfeited_at = now()
      where registration_id = _registration_id and released_at is null and forfeited_at is null;
  end if;
end $$;
revoke execute on function public.peaq_close_registration(uuid, boolean) from public, anon, authenticated;

-- Atleta: annullare (P13). Ultima versione: blocco 19. Cambia solo «paid»: conta il pagamento di questa iscrizione,
-- non quello perso con un annullamento in ritardo di prima.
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
  paid := exists (select 1 from public.payments p where p.registration_id = r.id and p.status = 'paid' and p.forfeited_at is null);
  update public.registrations set status = 'cancelled_by_user', cancelled_at = now(), offered_until = null, updated_at = now() where id = r.id;
  perform public.peaq_close_registration(r.id, refund);
  o := case when paid and refund then 'refund' when paid then 'no_refund' else 'cancelled' end;
  perform public.log_activity('registration.cancel', 'event', _event_id::text, jsonb_build_object('outcome', o));
  perform public.peaq_waitlist_offer(_event_id);
  return o;
end $$;
revoke execute on function public.cancel_registration(uuid) from public, anon;
grant execute on function public.cancel_registration(uuid) to authenticated;

-- Atleta: cosa vedo di una gara con iscrizione (P13). Ultima versione: blocco 27. Pagamento e codice sono quelli
-- dell'iscrizione di adesso: un pagamento o un codice persi prima non contano (altrimenti l'app direbbe «rimborso»).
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
  select * into pay from public.payments p where p.registration_id = r.id and p.forfeited_at is null order by p.created_at desc limit 1;
  select d.code, u.discount_cents into used_code, used_cents from public.discount_redemptions u join public.discount_codes d on d.id = u.code_id
    where u.registration_id = r.id and u.released_at is null and u.forfeited_at is null order by u.created_at desc limit 1;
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

-- ══ 4. Iscriversi (P32). Ultima versione: blocco 30 (stessa firma a 6 argomenti). Cambia solo il blocco per atleta
-- prima di scegliere il credito: due iscrizioni dello stesso atleta a due gare diverse nello stesso istante (il blocco
-- della gara è diverso) non leggono più lo stesso credito libero.
create or replace function public.register_for_event(_event_id uuid, _league text, _emergency_name text, _emergency_phone text, _use_free boolean default false, _code text default null)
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
  -- Blocco 30: nome e cognome, e niente pausa per le assenze (anche per entrare in lista d'attesa o prendere un posto offerto).
  perform public.peaq_signup_checks(uid);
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
    -- Blocco 44 (P32): un'iscrizione alla volta per atleta sceglie il credito (il blocco resta fino alla fine della transazione).
    perform pg_advisory_xact_lock(hashtext('peaq_credits_' || uid::text));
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

-- ══ 5. Pannello: iscritti (P08, P65). Ultima versione: blocco 15.
create or replace function public.admin_set_registration(_event_id uuid, _user_id uuid, _status text, _league text default null)
returns void language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; had public.registrations%rowtype; l text; w uuid; taken integer; what text;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if _status is null or _status not in ('confirmed','checked_in','cancelled_by_admin') then raise exception 'invalid_status'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  select * into e from public.events where id = _event_id;
  if e.id is null then raise exception 'not_found'; end if;
  if not exists (select 1 from public.athlete_profiles p where p.user_id = _user_id) then raise exception 'not_found'; end if;
  select * into had from public.registrations where event_id = _event_id and user_id = _user_id;
  -- Chi ha già un risultato (salvato in anteprima o pubblicato, squalificati compresi) non si tocca:
  -- prima si salvano i risultati senza di lui o si annulla la pubblicazione.
  if had.status in ('finished','dnf','dns')
    or exists (select 1 from public.results x where x.event_id = _event_id and x.user_id = _user_id) then raise exception 'locked'; end if;
  l := coalesce(_league, had.league_snapshot);

  if _status = 'cancelled_by_admin' then
    -- Blocco 44 (P65, deciso da Giovanni il 9 dicembre): «Togli dalla gara» chiude anche chi deve pagare, chi è in lista
    -- d'attesa e chi ha un'offerta. Pagamenti, crediti e codici si chiudono con il rimborso (trigger registrations_closed).
    if had.id is null or had.status not in ('confirmed','checked_in','pending_payment','waiting','offered') then return; end if;
    update public.registrations set status = 'cancelled_by_admin', cancelled_at = now(), offered_until = null, updated_at = now() where id = had.id;
    what := 'registration.cancel';
  else
    if had.id is null and not exists (select 1 from public.athlete_profiles p where p.user_id = _user_id and p.onboarding_completed_at is not null) then
      raise exception 'not_onboarded';
    end if;
    if l is not null and l not in ('valle','collina','passo','cresta','vetta','peaq') then raise exception 'invalid_league'; end if;
    if exists (select 1 from public.event_waves v where v.event_id = _event_id) then
      select v.id into w from public.event_waves v where v.event_id = _event_id and l = any(v.leagues) order by v.number limit 1;
      if w is null then raise exception 'invalid_league'; end if;
    end if;
    if had.id is null or had.status not in ('confirmed','checked_in') then
      -- Blocco 44 (P08): i posti presi come li conta l'atleta (peaq_taken: anche chi deve pagare e le offerte ancora valide),
      -- tolto il posto che questo atleta tiene già (da pagare, o un'offerta valida). Nella conferma gratuita è lo stesso conto di prima.
      taken := public.peaq_taken(_event_id)
        - case when had.status = 'pending_payment' or coalesce(had.status = 'offered' and had.offered_until > now(), false) then 1 else 0 end;
      if e.capacity is not null and taken >= e.capacity then raise exception 'full'; end if;
    end if;
    insert into public.registrations (event_id, user_id, status, source, league_snapshot, wave_id, checked_in_at)
    values (_event_id, _user_id, _status, 'admin', l, w, case when _status = 'checked_in' then now() end)
    on conflict (event_id, user_id) do update
      set status = excluded.status, league_snapshot = excluded.league_snapshot, wave_id = excluded.wave_id, cancelled_at = null,
          checked_in_at = case when excluded.status = 'checked_in' then coalesce(public.registrations.checked_in_at, now()) end, updated_at = now();
    what := 'registration.' || case
      when had.status in ('confirmed','checked_in') and had.league_snapshot is distinct from l then 'change_start'
      when _status = 'checked_in' and had.status is distinct from 'checked_in' then 'check_in'
      when _status = 'confirmed' and had.status = 'checked_in' then 'undo_check_in'
      when had.status in ('confirmed','checked_in') then 'change_start'
      else 'add' end;
  end if;
  perform public.log_activity(what, 'athlete', _user_id::text, jsonb_build_object('event', e.title, 'start', l)
    || case when _status = 'cancelled_by_admin' then jsonb_build_object('from', had.status) else '{}'::jsonb end);
  -- Blocco 44 (P65): il posto liberato passa al primo della lista d'attesa (solo nelle gare con iscrizione completa).
  if _status = 'cancelled_by_admin' then perform public.peaq_waitlist_offer(_event_id); end if;
end $$;
revoke execute on function public.admin_set_registration(uuid, uuid, text, text) from public, anon;
grant execute on function public.admin_set_registration(uuid, uuid, text, text) to authenticated;

-- ══ 6. Pannello: pagamenti (P02). Ultima versione: blocco 19.
-- Segna un pagamento: 'paid' (arrivato: l'iscrizione è confermata; se l'iscrizione è già chiusa, da rimborsare),
-- 'failed' (non arrivato: il posto torna libero), 'refunded' (rimborso fatto dal fornitore). Errori: not_found, invalid_status.
create or replace function public.admin_set_payment(_payment_id uuid, _status text, _method text default null)
returns void language plpgsql security definer set search_path = public as $$
declare p public.payments%rowtype; r public.registrations%rowtype; late boolean := false;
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
  elsif _status = 'paid' and p.status = 'failed' then
    -- Blocco 44 (P02): i soldi arrivano dopo che l'iscrizione si è chiusa (annullata dall'atleta, gara annullata, atleta tolto
    -- o pagamento segnato «non arrivato»). Il posto non torna: il pagamento va rimborsato.
    update public.payments set status = 'to_refund', method_label = left(nullif(trim(coalesce(_method, '')), ''), 60), updated_at = now() where id = p.id;
    late := true;
  elsif _status = 'failed' and p.status = 'pending' then
    update public.registrations set status = 'expired', updated_at = now() where id = r.id and status = 'pending_payment';
    perform public.peaq_close_registration(r.id, true);
    if r.event_id is not null then perform public.peaq_waitlist_offer(r.event_id); end if;
  elsif _status = 'refunded' and p.status in ('to_refund','paid') then
    update public.payments set status = 'refunded', refunded_cents = amount_cents, updated_at = now() where id = p.id;
  else
    raise exception 'invalid_status';
  end if;
  perform public.log_activity('payment.' || _status, 'athlete', p.user_id::text, jsonb_build_object('cents', p.amount_cents, 'event', (select title from public.events where id = r.event_id))
    || case when late then jsonb_build_object('to_refund', true) else '{}'::jsonb end);
end $$;
revoke execute on function public.admin_set_payment(uuid, text, text) from public, anon;
grant execute on function public.admin_set_payment(uuid, text, text) to authenticated;

-- ══ 7. «Nuove gare» quando le iscrizioni si aprono davvero (P00). Ultima versione del trigger: blocco 37.
-- Conferma gratuita: come prima (si conferma appena la gara è pubblicata con le conferme aperte). Iscrizione completa:
-- l'avviso va solo a chi può già iscriversi (finestra aperta con l'anticipo della sua Tappa, e non ancora chiusa).
create or replace function public.peaq_new_race_notice() returns trigger language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  begin
    if new.status = 'published' and new.signup_open and not new.invite_only and not new.date_tbd and new.starts_at > now()
       and (tg_op = 'INSERT' or not (old.status = 'published' and old.signup_open)) then
      insert into public.notifications (user_id, kind, event_id)
      select p.user_id, 'new_race', new.id
      from public.athlete_profiles p
      where p.onboarding_completed_at is not null
        and (new.discipline = 'both' or p.discipline = 'both' or p.discipline = new.discipline)
        and not exists (select 1 from public.registrations r where r.event_id = new.id and r.user_id = p.user_id)
        and (new.signup_mode <> 'register' or (public.peaq_signup_opens(new, p.user_id) <= now() and now() < public.peaq_signup_closes(new)))
      on conflict do nothing;
      get diagnostics n = row_count;
      if n > 0 then perform public.log_activity('system.new_race', 'event', new.id::text, jsonb_build_object('notices', n)); end if;
    end if;
  exception when others then null;
  end;
  return new;
end $$;
revoke execute on function public.peaq_new_race_notice() from public, anon, authenticated;

-- Gli altri li manda un lavoro ogni 15 minuti (come «lobby aperta»), quando si apre la finestra di ogni atleta.
-- Solo a chi era già su PEAQ quando la sua finestra si è aperta: chi arriva dopo trova la gara in Eventi (come succede con
-- le gare pubblicate prima della sua registrazione). Una volta sola per gara e atleta (indice unico del blocco 37).
-- Restituisce quanti avvisi nuovi.
create or replace function public.peaq_cron_new_races()
returns integer language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; k integer; n integer := 0;
begin
  for e in
    select * from public.events ev
    where ev.status = 'published' and ev.signup_mode = 'register' and ev.signup_open and not ev.invite_only and not ev.date_tbd
      and ev.starts_at > now() and now() < public.peaq_signup_closes(ev)
  loop
    insert into public.notifications (user_id, kind, event_id)
    select p.user_id, 'new_race', e.id
    from public.athlete_profiles p
    where p.onboarding_completed_at is not null
      and (e.discipline = 'both' or p.discipline = 'both' or p.discipline = e.discipline)
      and not exists (select 1 from public.registrations r where r.event_id = e.id and r.user_id = p.user_id)
      and public.peaq_signup_opens(e, p.user_id) <= now()
      and p.onboarding_completed_at < public.peaq_signup_opens(e, p.user_id)
    on conflict do nothing;
    get diagnostics k = row_count;
    if k > 0 then
      perform public.log_activity('system.new_race', 'event', e.id::text, jsonb_build_object('notices', k));
      n := n + k;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.peaq_cron_new_races() from public, anon, authenticated;

select cron.unschedule(jobname) from cron.job where jobname = 'peaq-nuove-gare';
select cron.schedule('peaq-nuove-gare', '*/15 * * * *', 'select public.peaq_cron_new_races()');

-- Avvisi «nuova gara» già mandati troppo presto (gara con iscrizione completa, finestra non ancora aperta per quell'atleta):
-- si tolgono, e il lavoro li rimanda quando la finestra si apre. Non tocca la pilota (conferma gratuita).
delete from public.notifications n using public.events e
where n.kind = 'new_race' and n.event_id = e.id and e.signup_mode = 'register' and now() < public.peaq_signup_opens(e, n.user_id);

-- ══ 8. Avvisi dentro l'app sempre visibili (P27, deciso da Giovanni il 9 dicembre). Ultima versione: blocco 37.
-- Gli interruttori delle notifiche valgono solo per le future notifiche sul telefono: dentro l'app si vedono sempre
-- lobby aperta, nuove gare, risultati, nuovi follower e Nuova Tappa. Le preferenze restano salvate. Stesse colonne di prima.
create or replace function public.my_notifications()
returns table (id uuid, kind text, actor_id uuid, actor_username text, unread boolean, created_at timestamptz, event_id uuid, event_title text)
language sql stable security definer set search_path = public as $$
  select n.id, n.kind, n.actor_id, p.username, n.read_at is null, n.created_at, n.event_id, e.title
  from public.notifications n
  left join public.athlete_profiles p on p.user_id = n.actor_id
  left join public.events e on e.id = n.event_id
  where n.user_id = auth.uid() and (n.actor_id is null or public.athlete_visible(n.actor_id))
  order by n.created_at desc limit 50;
$$;
revoke execute on function public.my_notifications() from public, anon;
grant execute on function public.my_notifications() to authenticated;

-- ══ 9. «Nuova Tappa»: gli XP dell'invito non sono della gara (P30).
-- Il premio dell'invito segna da dove vengono i suoi XP (variabile della transazione peaq.xp_source), e l'avviso
-- in quel caso non scrive gara né XP (l'avviso di prima). Ultime versioni: trigger blocco 37, premio blocco 29.
create or replace function public.peaq_stage_notice() returns trigger language plpgsql security definer set search_path = public as $$
declare before integer := 1; ev uuid; gained integer;
begin
  if tg_op = 'UPDATE' then before := old.level; end if;
  begin
    if new.level > before then
      if tg_op = 'UPDATE' and new.xp > old.xp and coalesce(current_setting('peaq.xp_source', true), '') <> 'invite' then
        ev := public.peaq_event_being_published(new.user_id);
        if ev is not null then gained := new.xp - old.xp; end if;
      end if;
      insert into public.notifications (user_id, kind, stage, event_id, xp_gained) values (new.user_id, 'new_stage', new.level, ev, gained);
    elsif new.level < before then
      delete from public.notifications where user_id = new.user_id and kind = 'new_stage' and stage > new.level;
    end if;
  exception when others then null;
  end;
  return new;
end $$;
revoke execute on function public.peaq_stage_notice() from public, anon, authenticated;

create or replace function public.peaq_invite_reward(_user_id uuid, _event_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare i public.invites%rowtype; ir jsonb; max_free integer; bonus integer; months integer; given integer; free_ boolean := false; rules jsonb;
begin
  select * into i from public.invites v where v.invited_user_id = _user_id for update;
  if i.inviter_id is null or i.status = 'credited' then return; end if;
  rules := public.peaq_rules();
  ir := coalesce(rules->'invite', '{}'::jsonb);
  max_free := coalesce((ir->>'free_races_per_year')::int, 3);
  bonus := coalesce((ir->>'xp')::int, 100);
  months := coalesce((ir->>'credit_months')::int, 12);
  select count(*) into given from public.race_credits c
  where c.user_id = i.inviter_id and c.source = 'invite' and c.kind = 'free'
    and c.created_at >= (date_trunc('year', now() at time zone 'Europe/Rome') at time zone 'Europe/Rome');
  if given < max_free then
    insert into public.race_credits (user_id, source, kind, expires_at) values (i.inviter_id, 'invite', 'free', now() + make_interval(months => months));
    free_ := true;
  end if;
  if bonus > 0 then
    insert into public.athlete_progression (user_id) values (i.inviter_id) on conflict do nothing;
    -- Blocco 44 (P30): questi XP vengono dall'invito, non dalla gara in pubblicazione (lo legge peaq_stage_notice).
    perform set_config('peaq.xp_source', 'invite', true);
    update public.athlete_progression set xp = xp + bonus, level = public.peaq_stage_for_xp(xp + bonus, rules), updated_at = now()
    where user_id = i.inviter_id;
    perform set_config('peaq.xp_source', '', true);
  end if;
  update public.invites set status = 'credited', updated_at = now() where invited_user_id = _user_id;
  perform public.log_activity('invite.reward', 'athlete', i.inviter_id::text,
    jsonb_build_object('invited', _user_id, 'event_id', _event_id, 'free_race', free_, 'xp', bonus, 'free_this_year', given + case when free_ then 1 else 0 end));
end $$;
revoke execute on function public.peaq_invite_reward(uuid, uuid) from public, anon, authenticated;

commit;
