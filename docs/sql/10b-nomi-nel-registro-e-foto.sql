-- PEAQ Race · blocco 10b · due ritocchi al blocco 10, trovati provando il pannello.
--  1. Nel registro la presenza annullata da un atleta e la gara annullata da un admin avevano lo stesso nome («event.cancel»).
--     Le azioni degli atleti ora si chiamano presence.confirm, presence.change_start, presence.cancel.
--  2. Foto delle gare: per poter togliere o sostituire un file, un admin deve anche poterlo leggere dall'elenco
--     (la lettura pubblica dall'indirizzo del file funzionava gia').
begin;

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
  if e.signup_mode <> 'choose_league' or not e.signup_open then raise exception 'closed'; end if;
  select v.id into w from public.event_waves v where v.event_id = _event_id and _league = any(v.leagues) order by v.number limit 1;
  if w is null then raise exception 'invalid_league'; end if;
  select * into had from public.registrations where event_id = _event_id and user_id = uid;
  -- Chi e' gia' stato registrato all'arrivo, o tolto da un admin, non cambia piu' da solo.
  if had.id is not null and had.status not in ('confirmed','cancelled_by_user') then raise exception 'locked'; end if;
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
  update public.registrations set status = 'cancelled_by_user', cancelled_at = now(), updated_at = now()
  where event_id = _event_id and user_id = uid and status = 'confirmed'
  returning league_snapshot into l;
  if found then perform public.log_activity('presence.cancel', 'event', _event_id::text, jsonb_build_object('start', l)); end if;
end $$;

create policy "Admins list event images" on storage.objects for select to authenticated
  using (bucket_id = 'event-images' and public.has_role(auth.uid(), 'admin'));

commit;
