-- PROVA A SECCO del blocco 17 (decisioni del 2 dicembre). Atleti e gara finti; alla fine un errore apposta annulla tutto («ESITO {...}»).
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); ev uuid; doc uuid; old_doc uuid; o jsonb := '{}'::jsonb;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid'), (b, 'prova-b@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', 'it-padova', 'run', 9001, now()), (b, 'prova_b', 'IT', 'it-padova', 'run', 9002, now());
  insert into public.notifications (user_id, kind, actor_id) values (a, 'new_follower', b);

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  -- 1-2. Termini e foto.
  perform public.accept_legal('2026-12-02');
  perform public.set_photo_consent(true);
  o := o || jsonb_build_object('01_termini_e_foto', (select legal_version || ' / ' || photo_consent from public.athlete_settings where user_id = a));
  -- 3. Nazionalità vuota accettata.
  perform public.save_personal_info('prova_a', date '1990-01-01', 'undisclosed', '', 'it-padova');
  o := o || jsonb_build_object('02_nazionalita', coalesce((select nationality from public.athlete_profiles where user_id = a), 'vuota'));
  -- 4. Documento con consenso: la data resta.
  insert into public.athlete_documents (user_id, doc_type, storage_path, consent_at) values (a, 'medical_certificate', a::text || '/y.pdf', now()) returning id into doc;
  o := o || jsonb_build_object('04_documento_con_consenso', (select consent_at is not null from public.athlete_documents where id = doc));
  -- 6. Notifiche: con «nuovi follower» spento non si vede.
  o := o || jsonb_build_object('05_avvisi_prima', (select count(*) from public.my_notifications()));
  perform set_config('role', 'postgres', true);
  insert into public.notification_preferences (user_id, new_followers) values (a, false);
  perform set_config('role', 'authenticated', true);
  o := o || jsonb_build_object('06_avvisi_dopo', (select count(*) from public.my_notifications()));

  -- 4b. Admin: documenti da cancellare (scaduto da 40 giorni) e cancellazione con registro.
  perform set_config('role', 'postgres', true);
  insert into public.athlete_documents (user_id, doc_type, storage_path, status, expires_on, consent_at) values (a, 'medical_certificate', a::text || '/old.pdf', 'approved', current_date - 40, now()) returning id into old_doc;
  insert into public.athlete_reports (reporter_id, reported_id) values (b, a);
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('07_da_cancellare', (select count(*) from public.admin_documents_to_delete() x where x.user_id = a));
  perform public.admin_delete_document(old_doc);
  o := o || jsonb_build_object('08_cancellato', (select count(*) from public.athlete_documents where id = old_doc));
  -- 7. Gara con risultati pubblicati: non si ritira.
  insert into public.events (title, discipline, starts_at, status) values ('Gara di prova', 'run', now() + interval '10 days', 'published') returning id into ev;
  perform set_config('role', 'postgres', true);
  insert into public.results (event_id, user_id, discipline, status, version, state) values (ev, a, 'run', 'finished', 1, 'published');
  perform set_config('role', 'authenticated', true);
  begin update public.events set status = 'draft' where id = ev; o := o || jsonb_build_object('09_ritira_con_risultati', (select status from public.events where id = ev));
  exception when others then o := o || jsonb_build_object('09_ritira_con_risultati', sqlerrm); end;
  perform set_config('role', 'postgres', true);
  -- 5. Segnalazione senza nome dopo l'eliminazione dell'account segnalato.
  delete from public.results where event_id = ev;
  delete from auth.users where id = a;
  o := o || jsonb_build_object('10_segnalazione_resta', (select count(*) from public.athlete_reports where reporter_id = b and reported_id is null),
    '11_registro', (select count(*) from public.activity_log where action in ('legal.accept','athlete.photo_consent','document.delete') and target_id = a::text));
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('12_pannello_segnalazioni', (select count(*) from public.admin_list_reports() x where x.reporter_username = 'prova_b'));
  perform set_config('role', 'postgres', true);
  raise exception 'ESITO %', o;
end $$;
