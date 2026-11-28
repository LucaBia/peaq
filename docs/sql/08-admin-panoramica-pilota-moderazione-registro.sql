-- PEAQ · blocco 8 · funzioni per il pannello admin: panoramica, gara pilota, segnalazioni, registro attivita'
-- Solo funzioni nuove, tutte riservate agli admin tranne pilot_is_open (la legge l'app per sapere se le conferme sono aperte).
begin;

create or replace function public.admin_overview()
returns table (athletes integer, athletes_week integer, signups_incomplete integer, events_upcoming integer, pilot_confirmed integer, documents_pending integer, reports_open integer, admins integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query select
    (select count(*)::int from public.athlete_profiles p where p.onboarding_completed_at is not null),
    (select count(*)::int from public.athlete_profiles p where p.onboarding_completed_at > now() - interval '7 days'),
    (select count(*)::int from public.athlete_profiles p where p.onboarding_completed_at is null),
    (select count(*)::int from public.events e where e.status = 'published' and e.starts_at > now()),
    (select count(*)::int from public.pilot_confirmations),
    (select count(*)::int from public.athlete_documents d where d.status = 'pending'),
    (select count(*)::int from public.athlete_reports r where r.status = 'open'),
    (select count(*)::int from public.user_roles u where u.role = 'admin');
end $$;

-- Le conferme della gara pilota sono aperte se gli atleti possono chiamare la funzione di conferma.
create or replace function public.pilot_is_open()
returns boolean language sql stable security definer set search_path = public as $$
  select has_function_privilege('authenticated', 'public.confirm_pilot_presence(text)', 'execute');
$$;

-- Apre o chiude le conferme, senza toccare il codice dell'app.
create or replace function public.admin_set_pilot_open(_open boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if _open then execute 'grant execute on function public.confirm_pilot_presence(text) to authenticated';
  else execute 'revoke execute on function public.confirm_pilot_presence(text) from authenticated'; end if;
  perform public.log_activity(case when _open then 'pilot.open' else 'pilot.close' end, 'pilot', null);
end $$;

-- Segnalazioni di profili, con i nomi e quante volte quell'atleta e' stato segnalato.
create or replace function public.admin_list_reports()
returns table (id uuid, created_at timestamptz, status text, reporter_username text, reported_id uuid, reported_username text, reported_bib integer, reports_on_athlete integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select r.id, r.created_at, r.status, a.username, r.reported_id, b.username, b.bib_number,
      (select count(*)::int from public.athlete_reports x where x.reported_id = r.reported_id)
    from public.athlete_reports r
    join public.athlete_profiles a on a.user_id = r.reporter_id
    join public.athlete_profiles b on b.user_id = r.reported_id
    order by (r.status = 'open') desc, r.created_at desc
    limit 300;
end $$;

create or replace function public.admin_review_report(_id uuid, _status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if _status not in ('reviewed', 'dismissed', 'open') then raise exception 'invalid_status'; end if;
  update public.athlete_reports r set status = _status, reviewed_by = auth.uid(), reviewed_at = now() where r.id = _id;
  if not found then raise exception 'not_found'; end if;
  perform public.log_activity('report.' || _status, 'athlete_report', _id::text);
end $$;

-- Registro attivita' leggibile: chi, cosa, su chi.
create or replace function public.admin_list_activity(_limit integer default 200)
returns table (id bigint, created_at timestamptz, actor_username text, action text, target_type text, target_id text, target_username text, details jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select l.id, l.created_at, a.username, l.action, l.target_type, l.target_id, t.username, l.details
    from public.activity_log l
    left join public.athlete_profiles a on a.user_id = l.actor_id
    left join public.athlete_profiles t on t.user_id::text = l.target_id
    order by l.id desc
    limit least(greatest(coalesce(_limit, 200), 1), 1000);
end $$;

revoke execute on function public.admin_overview(), public.pilot_is_open(), public.admin_set_pilot_open(boolean), public.admin_list_reports(),
  public.admin_review_report(uuid, text), public.admin_list_activity(integer) from public, anon;
grant execute on function public.admin_overview(), public.pilot_is_open(), public.admin_set_pilot_open(boolean), public.admin_list_reports(),
  public.admin_review_report(uuid, text), public.admin_list_activity(integer) to authenticated;

commit;
