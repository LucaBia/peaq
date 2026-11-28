-- PEAQ Race · blocco 10 · gare complete dal pannello admin, iscritti per gara, gara pilota come evento vero.
-- Cosa cambia:
--  1. events: tre colonne in piu' (data da fissare, come ci si iscrive, iscrizioni aperte) e un trigger che scrive nel registro.
--  2. Conferma della presenza per QUALSIASI gara gratuita con scelta della lega (non piu' solo la gara pilota):
--     le conferme sono righe di public.registrations, le partenze sono righe di public.event_waves.
--  3. Funzioni per il pannello admin: iscritti di una gara, aggiungi / check-in / togli, partenze, conteggi, scheda atleta.
--  4. Cartella pubblica per le foto delle gare (event-images), scrivibile solo dagli admin.
--  5. Via la tabella pilot_confirmations e le sue funzioni (blocchi 1, 4 e 8): erano vuote e sono sostituite dal punto 2.
-- Tutto o niente.
begin;

-- Sicurezza: la tabella vecchia delle conferme deve essere vuota, altrimenti ci si ferma qui.
do $$ begin
  if exists (select 1 from public.pilot_confirmations) then
    raise exception 'pilot_confirmations non e'' vuota: fermarsi e portare prima le righe in registrations';
  end if;
end $$;

-- ── 1. Gare: colonne nuove (tutte con un valore di partenza: le righe e il codice esistenti non cambiano).
alter table public.events
  add column date_tbd boolean not null default false,
  add column signup_mode text not null default 'none' check (signup_mode in ('none','choose_league')),
  add column signup_open boolean not null default false;
comment on column public.events.date_tbd is 'true = data da fissare: starts_at e'' solo indicativa e l''app non la mostra';
comment on column public.events.signup_mode is 'none = dall''app non ci si iscrive; choose_league = conferma gratuita scegliendo la lega di partenza';
comment on column public.events.signup_open is 'interruttore del pannello admin: conferme aperte o chiuse';

-- Un atleta tolto da un admin ha il suo stato, diverso da chi annulla da solo.
alter table public.registrations drop constraint registrations_status_check;
alter table public.registrations add constraint registrations_status_check check (status in
  ('pending_payment','confirmed','checked_in','finished','dnf','dns','cancelled_by_user','cancelled_by_admin','cancelled_event','waiting','offered','expired'));

-- Ogni modifica a una gara finisce nel registro attivita' (le gare si scrivono direttamente sulla tabella, con le policy degli admin).
create or replace function public.events_log() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_activity('event.create', 'event', new.id::text, jsonb_build_object('title', new.title));
    return new;
  elsif tg_op = 'DELETE' then
    perform public.log_activity('event.delete', 'event', old.id::text, jsonb_build_object('title', old.title));
    return old;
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
create trigger events_log after insert or update or delete on public.events for each row execute function public.events_log();

-- ── 2. Conferma della presenza (app atleti).
-- La mia iscrizione a una gara pubblicata e quanti posti sono presi.
create or replace function public.event_signup(_event_id uuid)
returns table (my_status text, my_league text, taken integer)
language sql stable security definer set search_path = public as $$
  select
    (select r.status from public.registrations r where r.event_id = _event_id and r.user_id = auth.uid()),
    (select r.league_snapshot from public.registrations r where r.event_id = _event_id and r.user_id = auth.uid()),
    (select count(*)::int from public.registrations r where r.event_id = _event_id and r.status in ('confirmed','checked_in','finished','dnf'))
  where auth.uid() is not null
    and exists (select 1 from public.events e where e.id = _event_id and e.status = 'published');
$$;

-- Conferma, o cambia la lega di partenza se gia' confermato. Errori: closed, invalid_league, full, locked.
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
  perform public.log_activity(case when had.status = 'confirmed' then 'event.change_start' else 'event.confirm' end, 'event', _event_id::text,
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
  if found then perform public.log_activity('event.cancel', 'event', _event_id::text, jsonb_build_object('start', l)); end if;
end $$;

-- ── 3. Pannello admin.
-- Gli iscritti di una gara, con nome e contatto di emergenza (servono il giorno della gara).
create or replace function public.admin_list_registrations(_event_id uuid)
returns table (user_id uuid, email text, username text, bib_number integer, first_name text, last_name text,
  emergency_contact_name text, emergency_contact_phone text, league text, status text, source text, created_at timestamptz, checked_in_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select r.user_id, u.email::text, p.username, p.bib_number, d.first_name, d.last_name,
      d.emergency_contact_name, d.emergency_contact_phone, r.league_snapshot, r.status, r.source, r.created_at, r.checked_in_at
    from public.registrations r
    join public.athlete_profiles p on p.user_id = r.user_id
    join auth.users u on u.id = r.user_id
    left join public.athlete_details d on d.user_id = r.user_id
    where r.event_id = _event_id
    order by (r.status in ('confirmed','checked_in','finished','dnf')) desc,
      array_position(array['valle','collina','passo','cresta','vetta','peaq'], r.league_snapshot), p.bib_number;
end $$;

-- Aggiunge un atleta a mano, lo registra all'arrivo (check-in), annulla il check-in o lo toglie dalla gara.
-- Errori: invalid_status, not_found, invalid_league, full.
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
  l := coalesce(_league, had.league_snapshot);

  if _status = 'cancelled_by_admin' then
    if had.id is null then return; end if;
    update public.registrations set status = 'cancelled_by_admin', cancelled_at = now(), updated_at = now() where id = had.id;
    what := 'registration.cancel';
  else
    if l is not null and l not in ('valle','collina','passo','cresta','vetta','peaq') then raise exception 'invalid_league'; end if;
    if exists (select 1 from public.event_waves v where v.event_id = _event_id) then
      select v.id into w from public.event_waves v where v.event_id = _event_id and l = any(v.leagues) order by v.number limit 1;
      if w is null then raise exception 'invalid_league'; end if;
    end if;
    if had.id is null or had.status not in ('confirmed','checked_in','finished','dnf') then
      select count(*) into taken from public.registrations where event_id = _event_id and status in ('confirmed','checked_in','finished','dnf');
      if e.capacity is not null and taken >= e.capacity then raise exception 'full'; end if;
    end if;
    insert into public.registrations (event_id, user_id, status, source, league_snapshot, wave_id, checked_in_at)
    values (_event_id, _user_id, _status, 'admin', l, w, case when _status = 'checked_in' then now() end)
    on conflict (event_id, user_id) do update
      set status = excluded.status, league_snapshot = excluded.league_snapshot, wave_id = excluded.wave_id, cancelled_at = null,
          checked_in_at = case when excluded.status = 'checked_in' then coalesce(public.registrations.checked_in_at, now()) end, updated_at = now();
    what := 'registration.' || case
      when _status = 'checked_in' then 'check_in'
      when had.status = 'checked_in' then 'undo_check_in'
      when had.status = 'confirmed' then 'change_start'
      else 'add' end;
  end if;
  perform public.log_activity(what, 'athlete', _user_id::text, jsonb_build_object('event', e.title, 'start', l));
end $$;

-- Le partenze di una gara: un elenco di { "leagues": ["valle"], "starts_at": "2027-01-30T19:30:00Z" | null }, nell'ordine di partenza.
-- Sostituisce quelle di prima e ricollega gli iscritti alla partenza della loro lega.
create or replace function public.admin_set_event_waves(_event_id uuid, _waves jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare w jsonb; n smallint := 0; ls text[]; seen text[] := '{}';
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.events e where e.id = _event_id) then raise exception 'not_found'; end if;
  if _waves is null or jsonb_typeof(_waves) <> 'array' then raise exception 'invalid'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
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
  update public.registrations r
    set wave_id = (select v.id from public.event_waves v where v.event_id = _event_id and r.league_snapshot = any(v.leagues) order by v.number limit 1)
  where r.event_id = _event_id;
  perform public.log_activity('event.waves', 'event', _event_id::text, jsonb_build_object('waves', n));
end $$;

-- Quanti iscritti ha ogni gara (per l'elenco delle gare).
create or replace function public.admin_registration_counts()
returns table (event_id uuid, confirmed integer, checked_in integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select r.event_id,
      (count(*) filter (where r.status in ('confirmed','checked_in','finished','dnf')))::int,
      (count(*) filter (where r.status = 'checked_in'))::int
    from public.registrations r group by r.event_id;
end $$;

-- La scheda di un atleta per il pannello: dati, contatto di emergenza, rating, documenti, gare.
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
        'provisional', r.provisional, 'races', r.placement_races_completed) order by r.discipline desc), '[]'::jsonb)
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

-- Panoramica: al posto dei confermati alla gara pilota, gli iscritti alle prossime gare. Cambia una colonna: va ricreata.
drop function public.admin_overview();
create function public.admin_overview()
returns table (athletes integer, athletes_week integer, signups_incomplete integer, events_upcoming integer, registrations_upcoming integer,
  documents_pending integer, reports_open integer, admins integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query select
    (select count(*)::int from public.athlete_profiles p where p.onboarding_completed_at is not null),
    (select count(*)::int from public.athlete_profiles p where p.onboarding_completed_at > now() - interval '7 days'),
    (select count(*)::int from public.athlete_profiles p where p.onboarding_completed_at is null),
    (select count(*)::int from public.events e where e.status = 'published' and (e.date_tbd or e.starts_at > now())),
    (select count(*)::int from public.registrations r join public.events e on e.id = r.event_id
      where e.status = 'published' and (e.date_tbd or e.starts_at > now()) and r.status in ('confirmed','checked_in')),
    (select count(*)::int from public.athlete_documents d where d.status = 'pending'),
    (select count(*)::int from public.athlete_reports r where r.status = 'open'),
    (select count(*)::int from public.user_roles u where u.role = 'admin');
end $$;

-- Registro: nella colonna «su» ora compare anche il titolo della gara (stesse colonne di prima).
create or replace function public.admin_list_activity(_limit integer default 200)
returns table (id bigint, created_at timestamptz, actor_username text, action text, target_type text, target_id text, target_username text, details jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select l.id, l.created_at, a.username, l.action, l.target_type, l.target_id, coalesce(t.username, ev.title), l.details
    from public.activity_log l
    left join public.athlete_profiles a on a.user_id = l.actor_id
    left join public.athlete_profiles t on t.user_id::text = l.target_id
    left join public.events ev on ev.id::text = l.target_id
    order by l.id desc
    limit least(greatest(coalesce(_limit, 200), 1), 1000);
end $$;

-- ── 4. Foto delle gare: cartella pubblica in lettura (sono locandine), scrive solo un admin.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-images', 'event-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy "Admins upload event images" on storage.objects for insert to authenticated
  with check (bucket_id = 'event-images' and public.has_role(auth.uid(), 'admin'));
create policy "Admins update event images" on storage.objects for update to authenticated
  using (bucket_id = 'event-images' and public.has_role(auth.uid(), 'admin'))
  with check (bucket_id = 'event-images' and public.has_role(auth.uid(), 'admin'));
create policy "Admins delete event images" on storage.objects for delete to authenticated
  using (bucket_id = 'event-images' and public.has_role(auth.uid(), 'admin'));

-- ── 5. Via la vecchia conferma della sola gara pilota (tabella vuota, controllato in cima).
drop function public.my_pilot_start();
drop function public.confirm_pilot_presence(text);
drop function public.cancel_pilot_presence();
drop function public.admin_list_pilot_confirmations();
drop function public.pilot_is_open();
drop function public.admin_set_pilot_open(boolean);
drop table public.pilot_confirmations;

-- ── Permessi: niente per i visitatori; le funzioni admin_… controllano il ruolo da sole.
revoke execute on function public.event_signup(uuid), public.confirm_presence(uuid, text), public.cancel_presence(uuid),
  public.admin_list_registrations(uuid), public.admin_set_registration(uuid, uuid, text, text), public.admin_set_event_waves(uuid, jsonb),
  public.admin_registration_counts(), public.admin_athlete_detail(uuid), public.admin_overview(), public.admin_list_activity(integer)
  from public, anon;
grant execute on function public.event_signup(uuid), public.confirm_presence(uuid, text), public.cancel_presence(uuid),
  public.admin_list_registrations(uuid), public.admin_set_registration(uuid, uuid, text, text), public.admin_set_event_waves(uuid, jsonb),
  public.admin_registration_counts(), public.admin_athlete_detail(uuid), public.admin_overview(), public.admin_list_activity(integer)
  to authenticated;

commit;
