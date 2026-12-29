-- PEAQ Race · blocco 12 · correzioni dopo la rilettura dei blocchi 06–10b (29 novembre 2026).
-- Nessuna tabella nuova. Cosa cambia:
--  1. Gare: le conferme si chiudono da sole quando la gara non è pubblicata o non prevede iscrizione dall'app.
--  2. Partenze: quelle delle gare non pubblicate non si leggono più; non si può togliere una lega che ha atleti,
--     né cambiare le partenze dopo aver inserito i risultati.
--  3. Conferma della presenza: solo gare gratuite e non ancora corse; riconfermare la stessa lega non fa niente.
--  4. Iscritti (admin): chi ha già un risultato non si tocca; si aggiunge solo chi ha finito la registrazione;
--     l'elenco dice anche chi ha negato il consenso alle foto.
--  5. Elimina account: libera il numero riservato e non si blocca più per chi ha creato una gara.
--  6. Inviti: codici che iniziano con una lettera; niente inviti incrociati né a chi ha già finito una gara.
--  7. Notifiche: una sola per follower (rinnovata se segue di nuovo); spariscono con un blocco.
--  8. Dati personali: nome e cognome insieme, contatto di emergenza con nome e telefono insieme, telefono plausibile.
--  9. Segnalazioni: riaprirne una quando ne esiste già un'altra aperta dà un errore chiaro.
-- Tutto o niente.
begin;

-- ── 1. Le conferme valgono solo per una gara pubblicata con conferma dall'app.
create or replace function public.events_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if new.status <> 'published' or new.signup_mode = 'none' then new.signup_open := false; end if;
  return new;
end $$;
revoke execute on function public.events_guard() from public, anon, authenticated;
create trigger events_guard before insert or update on public.events for each row execute function public.events_guard();

-- ── 2. Partenze.
drop policy "Published waves are readable" on public.event_waves;
create policy "Waves of published events are readable" on public.event_waves for select to authenticated
  using (public.has_role(auth.uid(), 'admin') or exists (select 1 from public.events e where e.id = event_waves.event_id and e.status = 'published'));

create or replace function public.admin_set_event_waves(_event_id uuid, _waves jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare w jsonb; n smallint := 0; ls text[]; seen text[] := '{}';
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.events e where e.id = _event_id) then raise exception 'not_found'; end if;
  if _waves is null or jsonb_typeof(_waves) <> 'array' then raise exception 'invalid'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  -- I risultati sono legati alla partenza: dopo averli inseriti le partenze non cambiano più.
  if exists (select 1 from public.results x where x.event_id = _event_id) then raise exception 'has_results'; end if;
  delete from public.event_waves where event_id = _event_id;
  for w in select * from jsonb_array_elements(_waves) loop
    n := n + 1;
    if jsonb_typeof(w->'leagues') is distinct from 'array' then raise exception 'invalid'; end if;
    select array_agg(x) into ls from jsonb_array_elements_text(w->'leagues') x;
    if ls is null or not (ls <@ array['valle','collina','passo','cresta','vetta','peaq']::text[]) or ls && seen then raise exception 'invalid'; end if;
    seen := seen || ls;
    insert into public.event_waves (event_id, number, leagues, starts_at, published_at)
    values (_event_id, n, ls, nullif(w->>'starts_at', '')::timestamptz, now());
  end loop;
  -- Una lega con atleti in gara non può sparire (se le partenze restano, chi ne è fuori non potrebbe più fare il check-in).
  if n > 0 and exists (select 1 from public.registrations r where r.event_id = _event_id and r.status in ('confirmed','checked_in')
      and r.league_snapshot is not null and not (r.league_snapshot = any(seen))) then
    raise exception 'league_in_use';
  end if;
  update public.registrations r
    set wave_id = (select v.id from public.event_waves v where v.event_id = _event_id and r.league_snapshot = any(v.leagues) order by v.number limit 1)
  where r.event_id = _event_id;
  perform public.log_activity('event.waves', 'event', _event_id::text, jsonb_build_object('waves', n));
end $$;

-- ── 3. Conferma della presenza.
create or replace function public.confirm_presence(_event_id uuid, _league text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); e public.events%rowtype; had public.registrations%rowtype; w uuid; taken integer;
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
  select * into had from public.registrations where event_id = _event_id and user_id = uid;
  -- Chi è già stato registrato all'arrivo, ha un risultato o è stato tolto da un admin non cambia più da solo.
  if had.id is not null and had.status not in ('confirmed','cancelled_by_user') then raise exception 'locked'; end if;
  if had.status = 'confirmed' and had.league_snapshot = _league then return; end if;
  if had.id is null or had.status <> 'confirmed' then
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

create or replace function public.cancel_presence(_event_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); l text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  -- A gara partita non si annulla più: chi non si è presentato resta un'assenza.
  if exists (select 1 from public.events e where e.id = _event_id and not e.date_tbd and e.starts_at <= now()) then raise exception 'closed'; end if;
  update public.registrations set status = 'cancelled_by_user', cancelled_at = now(), updated_at = now()
  where event_id = _event_id and user_id = uid and status = 'confirmed'
  returning league_snapshot into l;
  if found then perform public.log_activity('presence.cancel', 'event', _event_id::text, jsonb_build_object('start', l)); end if;
end $$;

-- ── 4. Iscritti dal pannello admin.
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
  -- Chi ha già un risultato (arrivato, ritirato, non partito) non si tocca: prima va annullata la pubblicazione dei risultati.
  if had.status in ('finished','dnf','dns') then raise exception 'locked'; end if;
  l := coalesce(_league, had.league_snapshot);

  if _status = 'cancelled_by_admin' then
    if had.id is null or had.status not in ('confirmed','checked_in') then return; end if;
    update public.registrations set status = 'cancelled_by_admin', cancelled_at = now(), updated_at = now() where id = had.id;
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
      select count(*) into taken from public.registrations where event_id = _event_id and status in ('confirmed','checked_in','finished','dnf');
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
  perform public.log_activity(what, 'athlete', _user_id::text, jsonb_build_object('event', e.title, 'start', l));
end $$;

-- L'elenco degli iscritti dice anche il consenso alle foto: cambia una colonna, quindi la funzione va ricreata.
drop function public.admin_list_registrations(uuid);
create function public.admin_list_registrations(_event_id uuid)
returns table (user_id uuid, email text, username text, bib_number integer, first_name text, last_name text,
  emergency_contact_name text, emergency_contact_phone text, league text, status text, source text, created_at timestamptz,
  checked_in_at timestamptz, photo_consent boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select r.user_id, u.email::text, p.username, p.bib_number, d.first_name, d.last_name,
      d.emergency_contact_name, d.emergency_contact_phone, r.league_snapshot, r.status, r.source, r.created_at, r.checked_in_at,
      coalesce(s.photo_consent, false)
    from public.registrations r
    join public.athlete_profiles p on p.user_id = r.user_id
    join auth.users u on u.id = r.user_id
    left join public.athlete_details d on d.user_id = r.user_id
    left join public.athlete_settings s on s.user_id = r.user_id
    where r.event_id = _event_id
    order by (r.status in ('confirmed','checked_in','finished','dnf')) desc,
      array_position(array['valle','collina','passo','cresta','vetta','peaq'], r.league_snapshot), p.bib_number;
end $$;
revoke execute on function public.admin_list_registrations(uuid) from public, anon;
grant execute on function public.admin_list_registrations(uuid) to authenticated;

-- ── 5. Elimina account.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  -- Un admin non si cancella da solo dall'app: prima va tolto il ruolo.
  if public.has_role(uid, 'admin') then raise exception 'admin_cannot_delete'; end if;
  perform public.log_activity('account.delete', 'athlete', uid::text);
  delete from public.athlete_documents where user_id = uid;
  delete from public.notification_preferences where user_id = uid;
  delete from public.onboarding_progress where user_id = uid;
  -- Un numero da 1 a 100 torna libero; le gare che aveva creato da admin restano, senza autore.
  update public.reserved_numbers set status = 'free', user_id = null, updated_at = now() where user_id = uid;
  update public.events set created_by = null where created_by = uid;
  -- Il profilo e tutto ciò che gli è legato (rating, Tappa, segui, blocchi, iscrizioni) se ne va con l'utente.
  delete from auth.users where id = uid;
end $$;

-- ── 6. Inviti.
create or replace function public.my_invite_code()
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select code into c from public.invite_codes where user_id = uid;
  if c is not null then return c; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid and onboarding_completed_at is not null) then raise exception 'incomplete_profile'; end if;
  loop
    -- Inizia sempre con una lettera da g a z: un codice di sole cifre (o tipo «1e234567») verrebbe letto come numero dal link.
    c := chr(103 + floor(random() * 20)::int) || substr(md5(gen_random_uuid()::text), 1, 7);
    begin insert into public.invite_codes (user_id, code) values (uid, c); return c; exception when unique_violation then
      select code into c from public.invite_codes where user_id = uid; if c is not null then return c; end if;
    end;
  end loop;
end $$;

-- Vale una volta sola, per chi non ha ancora un invitante e non ha ancora finito una gara; niente inviti incrociati.
create or replace function public.accept_invite(_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); inviter uuid; fresh boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid) then return false; end if;
  select user_id into inviter from public.invite_codes where code = lower(trim(_code));
  if inviter is null or inviter = uid then return false; end if;
  if exists (select 1 from public.invites i where i.inviter_id = uid and i.invited_user_id = inviter) then return false; end if;
  if exists (select 1 from public.athlete_progression g where g.user_id = uid and g.events_completed > 0) then return false; end if;
  insert into public.invites (inviter_id, invited_user_id) values (inviter, uid) on conflict do nothing;
  fresh := found;
  if fresh then perform public.log_activity('invite.accept', 'athlete', inviter::text); end if;
  return fresh;
end $$;

-- ── 7. Notifiche di nuovo follower: una per coppia.
delete from public.notifications n using public.notifications m
where n.kind = 'new_follower' and m.kind = 'new_follower' and n.user_id = m.user_id and n.actor_id = m.actor_id
  and (n.created_at, n.id) < (m.created_at, m.id);
create unique index notifications_one_follow on public.notifications (user_id, actor_id) where kind = 'new_follower';

create or replace function public.follow_athlete(_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if _user_id is null or _user_id = uid then raise exception 'invalid_user'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid and onboarding_completed_at is not null) then raise exception 'incomplete_profile'; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(uid, _user_id)::text || greatest(uid, _user_id)::text, 0));
  if not public.athlete_visible(_user_id) then raise exception 'user_not_found'; end if;
  if not coalesce((select s.accept_followers from public.athlete_settings s where s.user_id = _user_id), true) then raise exception 'not_accepting'; end if;
  insert into public.follows (follower_id, followed_id) values (uid, _user_id) on conflict do nothing;
  if found then
    insert into public.notifications (user_id, kind, actor_id) values (_user_id, 'new_follower', uid)
    on conflict (user_id, actor_id) where kind = 'new_follower' do update set created_at = now(), read_at = null;
    perform public.log_activity('athlete.follow', 'athlete', _user_id::text);
  end if;
end $$;

create or replace function public.block_athlete(_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); fresh boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if _user_id is null or _user_id = uid then raise exception 'invalid_user'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = _user_id) then raise exception 'user_not_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(uid, _user_id)::text || greatest(uid, _user_id)::text, 0));
  insert into public.athlete_blocks (blocker_id, blocked_id) values (uid, _user_id) on conflict do nothing;
  fresh := found;
  delete from public.follows where (follower_id = uid and followed_id = _user_id) or (follower_id = _user_id and followed_id = uid);
  delete from public.notifications where (user_id = uid and actor_id = _user_id) or (user_id = _user_id and actor_id = uid);
  if fresh then perform public.log_activity('athlete.block', 'athlete', _user_id::text); end if;
end $$;

-- Nell'elenco non compare chi nel frattempo ha nascosto il profilo.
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

-- ── 8. Dati personali.
create or replace function public.save_details(_first_name text, _last_name text, _emergency_name text, _emergency_phone text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
  fn text := nullif(trim(_first_name), ''); ln text := nullif(trim(_last_name), '');
  en text := nullif(trim(_emergency_name), ''); ep text := nullif(trim(_emergency_phone), '');
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid) then raise exception 'profile_missing'; end if;
  if (fn is null) <> (ln is null) then raise exception 'invalid_name'; end if;
  if (en is null) <> (ep is null) then raise exception 'invalid_contact'; end if;
  if ep is not null and (ep !~ '^\+?[0-9 ()./-]{6,30}$' or length(regexp_replace(ep, '[^0-9]', '', 'g')) < 6) then raise exception 'invalid_phone'; end if;
  insert into public.athlete_details (user_id, first_name, last_name, emergency_contact_name, emergency_contact_phone)
  values (uid, fn, ln, en, ep)
  on conflict (user_id) do update set first_name = excluded.first_name, last_name = excluded.last_name,
    emergency_contact_name = excluded.emergency_contact_name, emergency_contact_phone = excluded.emergency_contact_phone, updated_at = now();
  perform public.log_activity('athlete.save_details', 'athlete', uid::text);
end $$;

-- ── 9. Segnalazioni.
create or replace function public.admin_review_report(_id uuid, _status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if _status not in ('reviewed', 'dismissed', 'open') then raise exception 'invalid_status'; end if;
  begin
    update public.athlete_reports r set status = _status, reviewed_by = auth.uid(), reviewed_at = now() where r.id = _id;
    if not found then raise exception 'not_found'; end if;
  exception when unique_violation then raise exception 'already_open';
  end;
  perform public.log_activity('report.' || _status, 'athlete_report', _id::text);
end $$;

commit;
