-- PEAQ Race · blocco 15 · correzioni dopo il controllo completo del 2 dicembre 2026.
-- Nessun dato cambiato: solo regole di lettura, funzioni e un trigger. In ordine:
--  1. results: ogni atleta legge solo i propri risultati (gli altri passano da athlete_stats, che toglie tempi, DNS, DSQ e profili nascosti);
--  2. admin_list_registrations: anche il tempo dichiarato (5 o 10 km) e i W/kg, per fare le fasce della gara pilota;
--  3. admin_save_results: un posto d'arrivo deve stare tra 1 e il numero di arrivati del gruppo (pari merito ammessi);
--  4. admin_set_registration: chi ha già un risultato salvato (anteprima o pubblicato) non si toglie né si sposta;
--  5. delete_my_account: toglie anche i risultati in anteprima, che altrimenti bloccherebbero la pubblicazione;
--  6. review_document e admin_set_admin: scrivono nel registro attività;
--  7. documenti nello storage: un file già controllato dall'admin non si cancella né si sostituisce dall'app;
--  8. city_ranking e search_athletes: rispettano i blocchi e i profili nascosti (la ricerca filtra prima di tenere i primi 20);
--  9. follow_counts e athlete_public: contano solo i follower che chi guarda può vedere, come l'elenco;
-- 10. unfollow_athlete: toglie anche l'avviso «ha iniziato a seguirti»;
-- 11. admin_athlete_detail: «gare» è il numero vero di gare con rating, non fermo a 3;
-- 12. events_log: non registra «Gara modificata» quando cambia solo la versione delle regole (pubblicazione dei risultati).
begin;

-- ── 1. Risultati: solo i propri.
drop policy "Published results are readable" on public.results;
create policy "Own results read" on public.results for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));

-- ── 2. Iscritti con il tempo dichiarato. Cambiano le colonne: la funzione va ricreata.
drop function public.admin_list_registrations(uuid);
create function public.admin_list_registrations(_event_id uuid)
returns table (user_id uuid, email text, username text, bib_number integer, first_name text, last_name text,
  emergency_contact_name text, emergency_contact_phone text, league text, status text, source text, created_at timestamptz,
  checked_in_at timestamptz, photo_consent boolean, run_distance_km smallint, run_time_seconds integer, bike_wkg numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select r.user_id, u.email::text, p.username, p.bib_number, d.first_name, d.last_name,
      d.emergency_contact_name, d.emergency_contact_phone, r.league_snapshot, r.status, r.source, r.created_at, r.checked_in_at,
      coalesce(s.photo_consent, false), f.run_distance_km, f.run_time_seconds, f.bike_wkg
    from public.registrations r
    join public.athlete_profiles p on p.user_id = r.user_id
    join auth.users u on u.id = r.user_id
    left join public.athlete_details d on d.user_id = r.user_id
    left join public.athlete_settings s on s.user_id = r.user_id
    left join public.athlete_performance f on f.user_id = r.user_id
    where r.event_id = _event_id
    order by (r.status in ('confirmed','checked_in','finished','dnf')) desc,
      array_position(array['valle','collina','passo','cresta','vetta','peaq'], r.league_snapshot), p.bib_number;
end $$;
revoke execute on function public.admin_list_registrations(uuid) from public, anon;
grant execute on function public.admin_list_registrations(uuid) to authenticated;

-- ── 3. Posti d'arrivo dentro il gruppo. Uguale al blocco 11, più il controllo finale.
create or replace function public.admin_save_results(_event_id uuid, _rows jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; r jsonb; uid uuid; st text; reg public.registrations%rowtype; n integer := 0;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  select * into e from public.events where id = _event_id;
  if e.id is null then raise exception 'not_found'; end if;
  if e.discipline not in ('run','bike') then raise exception 'sport_required'; end if;
  if _rows is null or jsonb_typeof(_rows) <> 'array' then raise exception 'invalid'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  if exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'published') then raise exception 'already_published'; end if;
  delete from public.results where event_id = _event_id and state = 'preview';
  for r in select * from jsonb_array_elements(_rows) loop
    uid := (r->>'user_id')::uuid; st := r->>'status';
    if st is null or st not in ('finished','dnf','dns','dsq') then raise exception 'invalid_status'; end if;
    select * into reg from public.registrations where event_id = _event_id and user_id = uid;
    if reg.id is null or reg.status not in ('confirmed','checked_in') then raise exception 'not_registered'; end if;
    insert into public.results (event_id, user_id, wave_id, discipline, status, position_wave, eliminated_lap, km, version, state)
    values (_event_id, uid, reg.wave_id, e.discipline, st,
      case when st = 'finished' then nullif(r->>'place', '')::int end,
      case when st in ('finished','dnf') then nullif(r->>'eliminated_lap', '')::smallint end,
      case when st in ('finished','dnf') then nullif(r->>'km', '')::numeric end, 1, 'preview');
    n := n + 1;
  end loop;
  -- Un arrivato con il posto 40 in un gruppo di 25 finirebbe dietro ai ritirati: il posto va da 1 al numero di arrivati del gruppo.
  if exists (
    select 1 from public.results x
    where x.event_id = _event_id and x.state = 'preview' and x.status = 'finished' and x.position_wave is not null
      and (x.position_wave < 1 or x.position_wave > (select count(*) from public.results y
        where y.event_id = _event_id and y.state = 'preview' and y.status = 'finished' and y.wave_id is not distinct from x.wave_id))
  ) then raise exception 'invalid_places'; end if;
  perform public.log_activity('results.save', 'event', _event_id::text, jsonb_build_object('rows', n));
end $$;

-- ── 4. Iscrizioni bloccate quando c'è un risultato salvato. Uguale al blocco 12, cambia solo il controllo «locked».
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

-- ── 5. Elimina account: uguale al blocco 12, più i risultati in anteprima.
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
  -- I risultati pubblicati restano senza nome; quelli in anteprima no, perché la gara non è ancora chiusa.
  delete from public.results where user_id = uid and state = 'preview';
  -- Un numero da 1 a 100 torna libero; le gare che aveva creato da admin restano, senza autore.
  update public.reserved_numbers set status = 'free', user_id = null, updated_at = now() where user_id = uid;
  update public.events set created_by = null where created_by = uid;
  -- Il profilo e tutto ciò che gli è legato (rating, Tappa, segui, blocchi, iscrizioni) se ne va con l'utente.
  delete from auth.users where id = uid;
end $$;

-- ── 6. Registro attività per documenti e admin. Stessa firma di setup/supabase-schema.sql.
create or replace function public.review_document(_id uuid, _status text, _note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare owner uuid; kind text;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if _status not in ('approved','rejected','expired','pending') then raise exception 'invalid_status'; end if;
  update public.athlete_documents set status = _status, review_note = _note, reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
    where id = _id returning user_id, doc_type into owner, kind;
  if owner is null then raise exception 'not_found'; end if;
  -- Nel registro va solo tipo ed esito, mai il contenuto del documento.
  perform public.log_activity('document.' || _status, 'athlete', owner::text, jsonb_build_object('type', kind));
end $$;

create or replace function public.admin_set_admin(_user_id uuid, _grant boolean)
returns void language plpgsql security definer set search_path = public as $$
declare admin_count integer;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if _user_id is null then raise exception 'invalid_user'; end if;
  if _grant then
    if not exists (select 1 from auth.users where id = _user_id) then raise exception 'user_not_found'; end if;
    insert into public.user_roles (user_id, role) values (_user_id, 'admin') on conflict (user_id, role) do nothing;
    if found then perform public.log_activity('admin.grant', 'athlete', _user_id::text); end if;
  else
    select count(*) into admin_count from public.user_roles where role = 'admin';
    if admin_count <= 1 then raise exception 'last_admin'; end if;
    delete from public.user_roles where user_id = _user_id and role = 'admin';
    if found then perform public.log_activity('admin.revoke', 'athlete', _user_id::text); end if;
  end if;
end $$;

-- ── 7. File dei documenti: si carica solo un file nuovo, si cancella solo finché l'admin non l'ha guardato.
drop policy "Athletes upload own docs" on storage.objects;
create policy "Athletes upload own docs" on storage.objects for insert to authenticated
  with check (bucket_id = 'athlete-documents' and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (select 1 from public.athlete_documents d where d.storage_path = objects.name));
drop policy "Athletes delete own docs" on storage.objects;
create policy "Athletes delete own docs" on storage.objects for delete to authenticated
  using (bucket_id = 'athlete-documents' and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (select 1 from public.athlete_documents d where d.storage_path = objects.name and d.status <> 'pending'));

-- ── 8. Classifica della città e ricerca: blocchi e profili nascosti.
create or replace function public.city_ranking(_discipline text, _city_id text)
returns table (user_id uuid, username text, rating integer, league text, rank bigint)
language sql stable security definer set search_path = public as $$
  select p.user_id, p.username, r.rating, r.league, rank() over (order by r.rating desc) as rank
  from public.athlete_ratings r join public.athlete_profiles p on p.user_id = r.user_id
  where auth.uid() is not null
    and r.discipline = _discipline and p.city_id = _city_id
    and p.onboarding_completed_at is not null
    and r.placement_races_completed > 0
    and coalesce((select s.show_in_rankings from public.athlete_settings s where s.user_id = p.user_id), true)
    and not exists (select 1 from public.athlete_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = p.user_id) or (b.blocker_id = p.user_id and b.blocked_id = auth.uid()))
  order by r.rating desc, p.username
  limit 200;
$$;

create or replace function public.search_athletes(_q text)
returns table (user_id uuid, username text, bib_number integer, league text, discipline text, city text, following boolean)
language sql stable security definer set search_path = public as $$
  select * from public.athlete_rows(array(
    select p.user_id from public.athlete_profiles p
    where auth.uid() is not null and char_length(trim(coalesce(_q, ''))) >= 2
      and p.user_id <> auth.uid() and p.onboarding_completed_at is not null
      and public.athlete_visible(p.user_id)
      and lower(p.username) like '%' || replace(replace(replace(lower(trim(_q)), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    order by (lower(p.username) like replace(replace(replace(lower(trim(_q)), '\', '\\'), '%', '\%'), '_', '\_') || '%') desc, p.username
    limit 20));
$$;

-- ── 9. Contatori uguali agli elenchi.
create or replace function public.follow_counts(_user_id uuid)
returns table (followers integer, following integer)
language sql stable security definer set search_path = public as $$
  select (select count(*)::int from public.follows f where f.followed_id = _user_id and public.athlete_visible(f.follower_id)),
         (select count(*)::int from public.follows f where f.follower_id = _user_id and public.athlete_visible(f.followed_id))
  where auth.uid() is not null and (_user_id = auth.uid() or public.athlete_visible(_user_id));
$$;

create or replace function public.athlete_public(_user_id uuid)
returns table (user_id uuid, username text, bib_number integer, league text, discipline text, city text, following boolean,
  run_rating integer, run_league text, bike_rating integer, bike_league text, level integer, xp integer, races_done integer, followers integer, following_count integer)
language sql stable security definer set search_path = public as $$
  select a.user_id, a.username, a.bib_number, a.league, a.discipline, a.city, a.following,
    run.rating, run.league, bike.rating, bike.league,
    coalesce(g.level, 1), coalesce(g.xp, 0), coalesce(g.events_completed, 0),
    (select count(*)::int from public.follows f where f.followed_id = a.user_id and public.athlete_visible(f.follower_id)),
    (select count(*)::int from public.follows f where f.follower_id = a.user_id and public.athlete_visible(f.followed_id))
  from public.athlete_rows(array[_user_id]) a
  left join public.athlete_ratings run on run.user_id = a.user_id and run.discipline = 'run'
  left join public.athlete_ratings bike on bike.user_id = a.user_id and bike.discipline = 'bike'
  left join public.athlete_progression g on g.user_id = a.user_id
  where auth.uid() is not null;
$$;

-- ── 10. Smettere di seguire toglie l'avviso.
create or replace function public.unfollow_athlete(_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  delete from public.follows where follower_id = uid and followed_id = _user_id;
  if found then
    delete from public.notifications where user_id = _user_id and actor_id = uid and kind = 'new_follower';
    perform public.log_activity('athlete.unfollow', 'athlete', _user_id::text);
  end if;
end $$;

-- ── 11. Scheda atleta dell'admin: gare con rating vere. Uguale al blocco 10, cambia solo 'races'.
create or replace function public.admin_athlete_detail(_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare o jsonb;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  select jsonb_build_object(
    'user_id', p.user_id, 'email', u.email, 'email_confirmed', u.email_confirmed_at is not null, 'last_sign_in_at', u.last_sign_in_at,
    'username', p.username, 'bib_number', p.bib_number, 'discipline', p.discipline, 'nationality', p.nationality, 'city', c.name,
    'created_at', p.created_at, 'onboarding_completed_at', p.onboarding_completed_at,
    'date_of_birth', pr.date_of_birth, 'gender', pr.gender,
    'first_name', d.first_name, 'last_name', d.last_name,
    'emergency_contact_name', d.emergency_contact_name, 'emergency_contact_phone', d.emergency_contact_phone,
    'is_admin', public.has_role(p.user_id, 'admin'),
    'xp', g.xp, 'stage', g.level, 'events_completed', g.events_completed,
    'ratings', (select coalesce(jsonb_agg(jsonb_build_object('discipline', r.discipline, 'rating', r.rating, 'league', r.league,
        'provisional', r.provisional, 'races', r.rated_races) order by r.discipline desc), '[]'::jsonb)
      from public.athlete_ratings r where r.user_id = p.user_id),
    'documents', (select coalesce(jsonb_agg(jsonb_build_object('type', x.doc_type, 'status', x.status, 'expires_on', x.expires_on) order by x.created_at desc), '[]'::jsonb)
      from public.athlete_documents x where x.user_id = p.user_id),
    'registrations', (select coalesce(jsonb_agg(jsonb_build_object('event_id', ev.id, 'title', ev.title, 'status', r.status, 'league', r.league_snapshot) order by r.created_at desc), '[]'::jsonb)
      from public.registrations r join public.events ev on ev.id = r.event_id where r.user_id = p.user_id),
    'followers', (select count(*) from public.follows f where f.followed_id = p.user_id),
    'following', (select count(*) from public.follows f where f.follower_id = p.user_id),
    'reports', (select count(*) from public.athlete_reports a where a.reported_id = p.user_id)
  ) into o
  from public.athlete_profiles p
  join auth.users u on u.id = p.user_id
  left join public.cities c on c.id = p.city_id
  left join public.athlete_private pr on pr.user_id = p.user_id
  left join public.athlete_details d on d.user_id = p.user_id
  left join public.athlete_progression g on g.user_id = p.user_id
  where p.user_id = _user_id;
  if o is null then raise exception 'not_found'; end if;
  return o;
end $$;

-- ── 12. Registro delle gare: niente «Gara modificata» quando cambiano solo colonne di servizio.
create or replace function public.events_log() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_activity('event.create', 'event', new.id::text, jsonb_build_object('title', new.title));
    return new;
  elsif tg_op = 'DELETE' then
    perform public.log_activity('event.delete', 'event', old.id::text, jsonb_build_object('title', old.title));
    return old;
  end if;
  if (to_jsonb(new) - 'rules_version' - 'updated_at' - 'created_by') = (to_jsonb(old) - 'rules_version' - 'updated_at' - 'created_by') then
    return new;
  end if;
  if new.status is distinct from old.status then
    perform public.log_activity('event.' || case new.status when 'published' then 'publish' when 'cancelled' then 'cancel' else 'unpublish' end,
      'event', new.id::text, jsonb_build_object('title', new.title));
  elsif new.signup_open is distinct from old.signup_open then
    perform public.log_activity(case when new.signup_open then 'event.signup_open' else 'event.signup_close' end, 'event', new.id::text, jsonb_build_object('title', new.title));
  else
    perform public.log_activity('event.update', 'event', new.id::text, jsonb_build_object('title', new.title));
  end if;
  return new;
end $$;
revoke execute on function public.events_log() from public, anon, authenticated;

commit;
