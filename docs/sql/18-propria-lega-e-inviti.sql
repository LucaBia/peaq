-- PEAQ Race · blocco 18 · decisioni di Giovanni del 2 dicembre 2026. Nessun dato cambiato.
--  1. confirm_presence: si parte solo con la propria lega (il rating dello sport della gara; per una gara corsa e bici
--     una delle due leghe; senza rating in quello sport: Collina, il punto di partenza di chi non ha un tempo).
--     Eccezione: una gara con una sola partenza (la gara pilota) la accetta da tutti, perché lì tutti partono insieme;
--  2. accept_invite: l'invito vale solo per un account creato da meno di 7 giorni (difesa contro gli inviti finti).
begin;

-- Uguale al blocco 12, più il controllo della lega.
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

-- Uguale al blocco 12, più il limite dei 7 giorni.
create or replace function public.accept_invite(_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); inviter uuid; fresh boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid) then return false; end if;
  -- Un invito porta un iscritto nuovo: un account più vecchio di 7 giorni non lo prende.
  if not exists (select 1 from auth.users u where u.id = uid and u.created_at > now() - interval '7 days') then return false; end if;
  select user_id into inviter from public.invite_codes where code = lower(trim(_code));
  if inviter is null or inviter = uid then return false; end if;
  if exists (select 1 from public.invites i where i.inviter_id = uid and i.invited_user_id = inviter) then return false; end if;
  if exists (select 1 from public.athlete_progression g where g.user_id = uid and g.events_completed > 0) then return false; end if;
  insert into public.invites (inviter_id, invited_user_id) values (inviter, uid) on conflict do nothing;
  fresh := found;
  if fresh then perform public.log_activity('invite.accept', 'athlete', inviter::text); end if;
  return fresh;
end $$;

commit;
