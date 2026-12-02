-- PEAQ Race · blocco 17 · decisioni di Giovanni del 2 dicembre 2026 (dopo il controllo completo). Nessun dato cambiato.
--  1. Termini e Privacy: si salva chi li ha accettati, quando e quale versione (accept_legal);
--  2. consenso alle foto chiesto alla conferma di una gara (set_photo_consent);
--  3. nazionalità facoltativa (save_personal_info la accetta vuota);
--  4. certificati e tessere: consenso esplicito al caricamento (colonna consent_at, scritta dall'app);
--     gli admin vedono quelli da cancellare (rifiutati da più di 30 giorni o scaduti da più di 30) e li cancellano, file compreso;
--  5. segnalazioni: restano senza nome quando un account viene eliminato (prima sparivano);
--  6. notifiche nell'app: valgono gli interruttori «risultati» e il nuovo «nuovi follower»;
--  7. una gara con risultati pubblicati non si ritira né si annulla.
begin;

-- ── 1. Termini e Privacy accettati.
alter table public.athlete_settings add column legal_version text, add column legal_accepted_at timestamptz;

create or replace function public.accept_legal(_version text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if _version is null or _version !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'invalid_version'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid) then raise exception 'no_profile'; end if;
  insert into public.athlete_settings (user_id, legal_version, legal_accepted_at) values (uid, _version, now())
  on conflict (user_id) do update set legal_version = excluded.legal_version, legal_accepted_at = now(), updated_at = now();
  perform public.log_activity('legal.accept', 'athlete', uid::text, jsonb_build_object('version', _version));
end $$;
revoke execute on function public.accept_legal(text) from public, anon;
grant execute on function public.accept_legal(text) to authenticated;

-- ── 2. Consenso alle foto, da solo (la conferma della gara lo chiede).
create or replace function public.set_photo_consent(_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if _on is null then raise exception 'invalid'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid) then raise exception 'no_profile'; end if;
  insert into public.athlete_settings (user_id, photo_consent) values (uid, _on)
  on conflict (user_id) do update set photo_consent = excluded.photo_consent, updated_at = now();
  perform public.log_activity('athlete.photo_consent', 'athlete', uid::text, jsonb_build_object('on', _on));
end $$;
revoke execute on function public.set_photo_consent(boolean) from public, anon;
grant execute on function public.set_photo_consent(boolean) to authenticated;

-- ── 3. Nazionalità facoltativa. Uguale a setup/supabase-schema.sql, cambia solo il controllo della nazionalità.
create or replace function public.save_personal_info(_username text, _dob date, _gender text, _nationality text, _city_id text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); existing text; done timestamptz;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  _username := lower(trim(_username));
  if _username !~ '^[a-z0-9_.]{3,20}$' then raise exception 'invalid_username'; end if;
  if _dob is null or _dob > (current_date - interval '18 years')::date or _dob < date '1900-01-01' then raise exception 'underage'; end if;
  if _gender not in ('male','female','non_binary','undisclosed') then raise exception 'invalid_gender'; end if;
  _nationality := nullif(trim(coalesce(_nationality, '')), '');
  if _nationality is not null and _nationality !~ '^[A-Z]{2}$' then raise exception 'invalid_nationality'; end if;
  if not exists (select 1 from public.cities where id = _city_id) then raise exception 'invalid_city'; end if;
  select username, onboarding_completed_at into existing, done from public.athlete_profiles where user_id = uid;
  if done is not null and existing is distinct from _username then raise exception 'username_locked'; end if;
  begin
    insert into public.athlete_profiles (user_id, username, nationality, city_id)
    values (uid, _username, _nationality, _city_id)
    on conflict (user_id) do update set username = excluded.username, nationality = excluded.nationality, city_id = excluded.city_id, updated_at = now();
  exception when unique_violation then raise exception 'username_taken';
  end;
  insert into public.athlete_private (user_id, date_of_birth, gender) values (uid, _dob, _gender)
  on conflict (user_id) do update set date_of_birth = excluded.date_of_birth, gender = excluded.gender, updated_at = now();
end $$;

-- ── 4. Documenti: consenso al caricamento; pulizia dopo 30 giorni dal rifiuto o dalla scadenza.
-- L'app nuova lo scrive sempre; non è ancora obbligatorio nel database perché il sito pubblicato (main) non lo conosce:
-- dopo il passaggio su main si può aggiungere «consent_at is not null» alla regola «Athletes add pending documents».
alter table public.athlete_documents add column consent_at timestamptz;

create or replace function public.admin_documents_to_delete()
returns table (id uuid, user_id uuid, username text, doc_type text, status text, storage_path text, expires_on date, reviewed_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select d.id, d.user_id, p.username, d.doc_type, d.status, d.storage_path, d.expires_on, d.reviewed_at
    from public.athlete_documents d left join public.athlete_profiles p on p.user_id = d.user_id
    where (d.status = 'rejected' and d.reviewed_at < now() - interval '30 days')
       or (d.expires_on is not null and d.expires_on < current_date - 30)
    order by coalesce(d.expires_on, d.reviewed_at::date);
end $$;
revoke execute on function public.admin_documents_to_delete() from public, anon;
grant execute on function public.admin_documents_to_delete() to authenticated;

-- La riga si toglie dopo il file (il pannello cancella prima il file dallo Storage).
create or replace function public.admin_delete_document(_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare owner uuid; kind text;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  delete from public.athlete_documents where id = _id returning user_id, doc_type into owner, kind;
  if owner is null then raise exception 'not_found'; end if;
  perform public.log_activity('document.delete', 'athlete', owner::text, jsonb_build_object('type', kind));
end $$;
revoke execute on function public.admin_delete_document(uuid) from public, anon;
grant execute on function public.admin_delete_document(uuid) to authenticated;

create policy "Admins delete athlete docs" on storage.objects for delete to authenticated
  using (bucket_id = 'athlete-documents' and public.has_role(auth.uid(), 'admin'));

-- ── 5. Segnalazioni senza nome dopo l'eliminazione di un account (la privacy dice: conservate 2 anni).
alter table public.athlete_reports alter column reporter_id drop not null, alter column reported_id drop not null;
alter table public.athlete_reports drop constraint athlete_reports_reporter_id_fkey,
  add constraint athlete_reports_reporter_id_fkey foreign key (reporter_id) references public.athlete_profiles(user_id) on delete set null;
alter table public.athlete_reports drop constraint athlete_reports_reported_id_fkey,
  add constraint athlete_reports_reported_id_fkey foreign key (reported_id) references public.athlete_profiles(user_id) on delete set null;

-- Il pannello le mostra anche senza nome. Uguale al blocco 08, con left join.
create or replace function public.admin_list_reports()
returns table (id uuid, created_at timestamptz, status text, reporter_username text, reported_id uuid, reported_username text, reported_bib integer, reports_on_athlete integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select r.id, r.created_at, r.status, a.username, r.reported_id, b.username, b.bib_number,
      case when r.reported_id is null then 1 else (select count(*)::int from public.athlete_reports x where x.reported_id = r.reported_id) end
    from public.athlete_reports r
    left join public.athlete_profiles a on a.user_id = r.reporter_id
    left join public.athlete_profiles b on b.user_id = r.reported_id
    order by (r.status = 'open') desc, r.created_at desc
    limit 300;
end $$;

-- ── 6. Notifiche nell'app secondo gli interruttori (senza scelte salvate si vede tutto).
alter table public.notification_preferences add column new_followers boolean not null default true;

create or replace function public.my_notifications()
returns table (id uuid, kind text, actor_id uuid, actor_username text, unread boolean, created_at timestamptz, event_id uuid, event_title text)
language sql stable security definer set search_path = public as $$
  select n.id, n.kind, n.actor_id, p.username, n.read_at is null, n.created_at, n.event_id, e.title
  from public.notifications n
  left join public.athlete_profiles p on p.user_id = n.actor_id
  left join public.events e on e.id = n.event_id
  left join public.notification_preferences np on np.user_id = n.user_id
  where n.user_id = auth.uid() and (n.actor_id is null or public.athlete_visible(n.actor_id))
    and (n.kind <> 'race_result' or coalesce(np.results, true))
    and (n.kind <> 'new_follower' or coalesce(np.new_followers, true))
  order by n.created_at desc limit 50;
$$;

-- ── 7. Gara con risultati pubblicati: resta pubblicata. Uguale al blocco 12, più il controllo.
create or replace function public.events_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.status = 'published' and new.status <> 'published'
    and exists (select 1 from public.results r where r.event_id = new.id and r.state = 'published') then
    raise exception 'has_published_results';
  end if;
  if new.status <> 'published' or new.signup_mode = 'none' then new.signup_open := false; end if;
  return new;
end $$;
revoke execute on function public.events_guard() from public, anon, authenticated;

commit;
