-- PEAQ Race · blocco 30 · gare, lobby e iscrizioni: decisioni di Giovanni dell'8 dicembre 2026 (docs/06, «Decise l'8 dicembre»).
-- Cosa fa (solo aggiunte: nessun dato cambiato, nessuna firma cambiata):
--  1. Colonne nuove, tutte facoltative: events.day_schedule («Programma della giornata»), events.race_rules («Regole di
--     questa gara»), registrations.withdrawn_at (ritirato sul posto, segnato dallo staff al check-in).
--  2. Due tipi nuovi di notifica, aggiunti all'elenco chiuso senza togliere gli altri (come nei blocchi 23 e 25):
--     'absence_warning' (prima gara saltata senza annullare) e 'absence_pause' (seconda: iscrizioni in pausa una settimana).
--  3. Gara annullata (trigger events_cancelled del blocco 19): oltre a chiudere le iscrizioni, manda a chi aveva un posto
--     un messaggio dentro l'app (tipo 'event_message' del blocco 25) con un testo fisso; a chi aveva pagato dice che verrà
--     rimborsato. Il messaggio finisce anche nell'elenco «Messaggi mandati» del pannello (azione 'event.message').
--  4. Assenze: «non partito» (stato dns, scritto dalla pubblicazione dei risultati) nelle gare degli ultimi 6 mesi.
--     Annullare l'iscrizione, anche fuori tempo, non è un'assenza. Dopo la prima: avviso. Dalla seconda: una settimana
--     senza iscrizioni, contata dal giorno della gara saltata più di recente (come in Figma: saltata il 28 nov, in pausa
--     fino al 5 dic). peaq_absences (interna) e my_absences (per l'app) dicono gare saltate e fine della pausa.
--  5. confirm_presence (dal blocco 18) e register_for_event (dal blocco 27, stessa firma a 6 argomenti): due controlli in più
--     prima di prendere un posto nuovo: 'name_required' se mancano nome e cognome nei Dati personali, 'absences_pause'
--     (con la fine della pausa nel DETAIL dell'errore, in UTC: 2026-12-05T10:00:00Z) durante la pausa. Chi cambia solo la
--     lega di partenza di un posto che ha già non viene fermato.
--  6. lobby_grids (stessa firma): ogni atleta ha la sua posizione in griglia dentro la partenza (rating più alto davanti,
--     a parità il pettorale più basso), contando anche chi non si vede. Niente posizioni nelle gare con una sola partenza
--     (la pilota) e per chi è senza partenza.
--  7. event_friends (sola lettura, «Chi partecipa»): a chi ha fatto l'accesso, solo le persone che segue e i membri del suo
--     club che hanno un posto nella gara; mai chi ha il profilo non pubblico o un blocco.
--  8. Ritirato sul posto: admin_set_withdrawn segna (o toglie) il ritiro di chi ha fatto il check-in, finché l'atleta non ha
--     un risultato salvato; admin_withdrawals li elenca per il modulo dei risultati. Annullare il check-in toglie il segno.
-- Tutto o niente.
begin;

-- ── 1. Colonne.
alter table public.events add column day_schedule text check (day_schedule is null or char_length(day_schedule) <= 4000);
alter table public.events add column race_rules text check (race_rules is null or char_length(race_rules) <= 4000);
comment on column public.events.day_schedule is 'programma della giornata, testo libero scritto dall''admin (facoltativo)';
comment on column public.events.race_rules is 'regole di questa gara, in più del regolamento generale PEAQ (facoltativo)';
alter table public.registrations add column withdrawn_at timestamptz;
comment on column public.registrations.withdrawn_at is 'ritirato sul posto, segnato dallo staff dopo il check-in: il modulo dei risultati lo propone come ritirato';

-- ── 2. Tipi di notifica nuovi.
do $$
declare def text; k text;
begin
  foreach k in array array['absence_warning', 'absence_pause'] loop
    select pg_get_constraintdef(c.oid) into def from pg_constraint c where c.conrelid = 'public.notifications'::regclass and c.conname = 'notifications_kind_check';
    if def is null or position('ARRAY[' in def) = 0 then raise exception 'notifications_kind_check_not_found'; end if;
    if position('''' || k || '''' in def) = 0 then
      alter table public.notifications drop constraint notifications_kind_check;
      execute 'alter table public.notifications add constraint notifications_kind_check ' || replace(def, 'ARRAY[', 'ARRAY[''' || k || '''::text, ');
    end if;
  end loop;
end $$;

-- ── 3. Gara annullata: iscrizioni chiuse come nel blocco 19, poi il messaggio a chi aveva un posto.
-- «Un posto»: in attesa di pagamento, confermato, check-in fatto, o un'offerta della lista d'attesa ancora valida.
-- Chi era solo in lista d'attesa non riceve il messaggio (la sua iscrizione si chiude lo stesso).
create or replace function public.events_cancelled() returns trigger language plpgsql security definer set search_path = public as $$
declare ids uuid[]; n integer; txt text;
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    select coalesce(array_agg(r.id), '{}') into ids from public.registrations r
      where r.event_id = new.id and (r.status in ('pending_payment','confirmed','checked_in') or (r.status = 'offered' and r.offered_until > now()));
    update public.registrations set status = 'cancelled_event', cancelled_at = now(), offered_until = null, updated_at = now()
      where event_id = new.id and status in ('pending_payment','confirmed','checked_in','waiting','offered');
    -- Istruzione separata: i pagamenti sono già passati a «da rimborsare» (trigger registrations_closed del blocco 19).
    txt := 'La gara «' || left(new.title, 120) || '» è stata annullata: il tuo posto non vale più.';
    insert into public.notifications (user_id, kind, event_id, body)
      select r.user_id, 'event_message', new.id,
        txt || case when exists (select 1 from public.payments p where p.registration_id = r.id and p.status in ('to_refund','refunded'))
          then ' Avevi già pagato: PEAQ ti rimborserà la quota.' else '' end
      from public.registrations r where r.id = any(ids);
    get diagnostics n = row_count;
    if n > 0 then
      perform public.log_activity('event.message', 'event', new.id::text, jsonb_build_object('event', new.title, 'recipients', n, 'body', txt, 'automatic', true));
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.events_cancelled() from public, anon, authenticated;

-- ── 4. Assenze.
-- Le gare che l'atleta ha saltato senza annullare negli ultimi 6 mesi, e fino a quando è in pausa (null se non lo è).
create or replace function public.peaq_absences(_user_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with a as (
    select e.id, e.title, e.starts_at from public.registrations r join public.events e on e.id = r.event_id
    where r.user_id = _user_id and r.status = 'dns' and not e.date_tbd and e.starts_at > now() - interval '6 months'
  ), s as (select count(*)::int as n, max(a.starts_at) as last from a)
  select jsonb_build_object(
    'count', s.n,
    'pause_until', case when s.n >= 2 and s.last + interval '7 days' > now()
      then to_char((s.last + interval '7 days') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end,
    'races', coalesce((select jsonb_agg(jsonb_build_object('event_id', a.id, 'title', a.title, 'starts_at', a.starts_at) order by a.starts_at) from a), '[]'::jsonb))
  from s;
$$;
revoke execute on function public.peaq_absences(uuid) from public, anon, authenticated;

-- Per l'app: le mie assenze ({count, pause_until, races}); null senza accesso.
create or replace function public.my_absences()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then null else public.peaq_absences(auth.uid()) end;
$$;
revoke execute on function public.my_absences() from public, anon;
grant execute on function public.my_absences() to authenticated;

-- Quando un'iscrizione diventa «non partito»: l'avviso dopo la prima assenza, quello della pausa dalla seconda.
-- Una sola notifica per gara e tipo (una pubblicazione annullata e rifatta non la ripete).
create or replace function public.registrations_absence() returns trigger language plpgsql security definer set search_path = public as $$
declare a jsonb; k text;
begin
  if new.status = 'dns' and old.status is distinct from 'dns' then
    a := public.peaq_absences(new.user_id);
    k := case when a->>'pause_until' is not null then 'absence_pause' when (a->>'count')::int = 1 then 'absence_warning' end;
    if k is not null and not exists (select 1 from public.notifications n where n.user_id = new.user_id and n.kind = k and n.event_id = new.event_id) then
      insert into public.notifications (user_id, kind, event_id) values (new.user_id, k, new.event_id);
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.registrations_absence() from public, anon, authenticated;
create trigger registrations_absence after update of status on public.registrations for each row execute function public.registrations_absence();

-- Annullare il check-in toglie anche il segno di ritirato.
create or replace function public.registrations_withdrawn_reset() returns trigger language plpgsql set search_path = public as $$
begin
  if old.status = 'checked_in' and new.status in ('confirmed','cancelled_by_admin','cancelled_event') then new.withdrawn_at := null; end if;
  return new;
end $$;
revoke execute on function public.registrations_withdrawn_reset() from public, anon, authenticated;
create trigger registrations_withdrawn_reset before update of status on public.registrations for each row execute function public.registrations_withdrawn_reset();

-- Nome e cognome obbligatori nel database: SPENTO finché il sito pubblicato da main (che non li chiede) è online.
-- L'app nuova li chiede già prima di confermare. Dopo il merge su main: stessa funzione con «select true».
create or replace function public.peaq_name_required()
returns boolean language sql immutable set search_path = public as $$ select false $$;
revoke execute on function public.peaq_name_required() from public, anon, authenticated;

-- Controlli comuni prima di prendere un posto nuovo: nome e cognome (se acceso), pausa per le assenze.
create or replace function public.peaq_signup_checks(_user_id uuid)
returns void language plpgsql stable security definer set search_path = public as $$
declare pause text;
begin
  if public.peaq_name_required() and not exists (select 1 from public.athlete_details d where d.user_id = _user_id
      and nullif(btrim(coalesce(d.first_name, '')), '') is not null and nullif(btrim(coalesce(d.last_name, '')), '') is not null) then
    raise exception 'name_required';
  end if;
  pause := public.peaq_absences(_user_id)->>'pause_until';
  if pause is not null then raise exception 'absences_pause' using detail = pause; end if;
end $$;
revoke execute on function public.peaq_signup_checks(uuid) from public, anon, authenticated;

-- ── 5. Conferma gratuita: uguale al blocco 18, più i controlli per un posto nuovo.
create or replace function public.confirm_presence(_event_id uuid, _league text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); e public.events%rowtype; had public.registrations%rowtype; w uuid; taken integer; waves integer; own text[];
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.athlete_profiles p where p.user_id = uid and p.onboarding_completed_at is not null) then
    raise exception 'incomplete_profile';
  end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  select * into e from public.events where id = _event_id;
  if e.id is null or e.status <> 'published' then raise exception 'not_found'; end if;
  -- Aperta solo se: conferma dall'app, interruttore acceso, gara gratuita, gara non ancora partita.
  if e.signup_mode <> 'choose_league' or not e.signup_open or e.price_cents > 0 or (not e.date_tbd and e.starts_at <= now()) then
    raise exception 'closed';
  end if;
  select v.id into w from public.event_waves v where v.event_id = _event_id and _league = any(v.leagues) order by v.number limit 1;
  if w is null then raise exception 'invalid_league'; end if;
  -- Solo la propria lega, salvo le gare con una sola partenza.
  select count(*) into waves from public.event_waves v where v.event_id = _event_id;
  if waves > 1 then
    select coalesce(array_agg(r.league), '{}') into own from public.athlete_ratings r
      where r.user_id = uid and (e.discipline = 'both' or r.discipline = e.discipline);
    if cardinality(own) = 0 then own := array['collina']; end if;
    if not (_league = any(own)) then raise exception 'not_your_league'; end if;
  end if;
  select * into had from public.registrations where event_id = _event_id and user_id = uid;
  -- Chi è già stato registrato all'arrivo, ha un risultato o è stato tolto da un admin non cambia più da solo.
  if had.id is not null and had.status not in ('confirmed','cancelled_by_user') then raise exception 'locked'; end if;
  if had.status = 'confirmed' and had.league_snapshot = _league then return; end if;
  if had.id is null or had.status <> 'confirmed' then
    -- Un posto nuovo: servono nome e cognome, e niente pausa per le assenze (blocco 30).
    perform public.peaq_signup_checks(uid);
    select count(*) into taken from public.registrations where event_id = _event_id and status in ('confirmed','checked_in','finished','dnf');
    if e.capacity is not null and taken >= e.capacity then raise exception 'full'; end if;
  end if;
  insert into public.registrations (event_id, user_id, status, source, league_snapshot, wave_id)
  values (_event_id, uid, 'confirmed', 'app', _league, w)
  on conflict (event_id, user_id) do update
    set status = 'confirmed', league_snapshot = excluded.league_snapshot, wave_id = excluded.wave_id, cancelled_at = null, updated_at = now();
  perform public.log_activity(case when had.status = 'confirmed' then 'presence.change_start' else 'presence.confirm' end, 'event', _event_id::text,
    jsonb_build_object('start', _league, 'before', case when had.status = 'confirmed' then had.league_snapshot end));
end $$;

-- Iscrizione completa: uguale al blocco 27 (stessa firma), più i controlli per un posto nuovo, anche in lista d'attesa.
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

-- ── 6. Griglie con le posizioni. Uguale al blocco 21, più 'position' (posto in griglia dentro la partenza) e, per ogni
-- partenza, 'positions' (false nelle gare con una sola partenza e per il gruppo senza partenza).
create or replace function public.lobby_grids(_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); e public.events%rowtype; ranked boolean;
begin
  if uid is null then return null; end if;
  select * into e from public.events ev where ev.id = _event_id;
  if public.peaq_lobby_phase(e, uid) is distinct from 'open' then return null; end if;
  ranked := (select count(*) from public.event_waves v where v.event_id = _event_id) > 1;
  return coalesce((
    with starts as (
      select v.id as wave_id, v.number::int as number, v.leagues, v.starts_at from public.event_waves v where v.event_id = _event_id
      union all
      select null::uuid, 0, '{}'::text[], null::timestamptz
      where exists (select 1 from public.registrations r where r.event_id = _event_id and r.wave_id is null and r.status in ('confirmed','checked_in','finished','dnf'))
    ), rated as (
      select r.wave_id, r.user_id, r.league_snapshot, p.username, p.bib_number,
        (select ar.rating from public.athlete_ratings ar
          where ar.user_id = r.user_id and (e.discipline = 'both' or ar.discipline = e.discipline)
          order by (ar.league = r.league_snapshot) desc, ar.rating desc limit 1) as rating
      from public.registrations r join public.athlete_profiles p on p.user_id = r.user_id
      where r.event_id = _event_id and r.status in ('confirmed','checked_in','finished','dnf')
    ), people as (
      -- Il posto conta tutti quelli della partenza, anche chi non si vede: così è lo stesso per tutti.
      select q.*, case when ranked and q.wave_id is not null
        then row_number() over (partition by q.wave_id order by q.rating desc nulls last, q.bib_number nulls last, q.username) end as position
      from rated q
    )
    select jsonb_agg(jsonb_build_object(
      'number', g.number, 'leagues', to_jsonb(g.leagues), 'starts_at', g.starts_at,
      'positions', ranked and g.wave_id is not null,
      'total', (select count(*) from people q where q.wave_id is not distinct from g.wave_id),
      'athletes', coalesce((
        select jsonb_agg(jsonb_build_object('user_id', q.user_id, 'username', q.username, 'bib_number', q.bib_number, 'league', q.league_snapshot,
            'rating', q.rating, 'me', q.user_id = uid, 'position', q.position,
            'following', exists (select 1 from public.follows f where f.follower_id = uid and f.followed_id = q.user_id))
          order by q.position nulls last, q.rating desc nulls last, q.bib_number, q.username)
        from people q
        where q.wave_id is not distinct from g.wave_id and (q.user_id = uid or public.athlete_visible(q.user_id))), '[]'::jsonb)
    ) order by g.number)
    from starts g), '[]'::jsonb);
end $$;

-- ── 7. «Chi partecipa»: le persone che seguo e i membri del mio club con un posto nella gara (io escluso).
create or replace function public.event_friends(_event_id uuid)
returns table (user_id uuid, username text, bib_number integer, league text, rating integer, following boolean, same_club boolean, club_name text)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as uid, (select m.club_id from public.club_members m where m.user_id = auth.uid()) as club_id),
  people as (
    select r.user_id, p.username, p.bib_number, r.league_snapshot as league,
      (select ar.rating from public.athlete_ratings ar
        where ar.user_id = r.user_id and (e.discipline = 'both' or ar.discipline = e.discipline)
        order by (ar.league = r.league_snapshot) desc, ar.rating desc limit 1) as rating,
      exists (select 1 from public.follows f where f.follower_id = me.uid and f.followed_id = r.user_id) as following,
      coalesce(me.club_id is not null and exists (select 1 from public.club_members m where m.user_id = r.user_id and m.club_id = me.club_id), false) as same_club,
      (select c.name from public.clubs c where c.id = me.club_id) as club_name
    from me
    join public.registrations r on r.event_id = _event_id and r.user_id <> me.uid
      and r.status in ('pending_payment','confirmed','checked_in','finished','dnf')
    join public.events e on e.id = r.event_id and e.status = 'published'
    join public.athlete_profiles p on p.user_id = r.user_id
    where me.uid is not null and public.athlete_visible(r.user_id)
  )
  select x.user_id, x.username, x.bib_number, x.league, x.rating, x.following, x.same_club, x.club_name
  from people x where x.following or x.same_club
  order by x.rating desc nulls last, x.username
  limit 500;
$$;
revoke execute on function public.event_friends(uuid) from public, anon;
grant execute on function public.event_friends(uuid) to authenticated;

-- ── 8. Ritirato sul posto (staff). Solo per chi ha fatto il check-in e non ha ancora un risultato salvato.
-- Errori: not_found (gara o atleta), not_checked_in, locked (c'è già un risultato, in anteprima o pubblicato).
create or replace function public.admin_set_withdrawn(_event_id uuid, _user_id uuid, _withdrawn boolean)
returns void language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; r public.registrations%rowtype; on_ boolean := coalesce(_withdrawn, false);
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  select * into e from public.events ev where ev.id = _event_id;
  if e.id is null then raise exception 'not_found'; end if;
  select * into r from public.registrations g where g.event_id = _event_id and g.user_id = _user_id;
  if r.id is null then raise exception 'not_found'; end if;
  if exists (select 1 from public.results x where x.event_id = _event_id and x.user_id = _user_id) or r.status in ('finished','dnf','dns') then raise exception 'locked'; end if;
  if r.status <> 'checked_in' then raise exception 'not_checked_in'; end if;
  if (r.withdrawn_at is not null) = on_ then return; end if;
  update public.registrations set withdrawn_at = case when on_ then now() end, updated_at = now() where id = r.id;
  perform public.log_activity(case when on_ then 'registration.withdrawn' else 'registration.unwithdrawn' end, 'athlete', _user_id::text, jsonb_build_object('event', e.title));
end $$;

-- Chi è segnato come ritirato in una gara (con il check-in ancora valido).
create or replace function public.admin_withdrawals(_event_id uuid)
returns table (user_id uuid, withdrawn_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query select r.user_id, r.withdrawn_at from public.registrations r
    where r.event_id = _event_id and r.status = 'checked_in' and r.withdrawn_at is not null order by r.withdrawn_at;
end $$;

revoke execute on function public.admin_set_withdrawn(uuid, uuid, boolean), public.admin_withdrawals(uuid) from public, anon;
grant execute on function public.admin_set_withdrawn(uuid, uuid, boolean), public.admin_withdrawals(uuid) to authenticated;

commit;
