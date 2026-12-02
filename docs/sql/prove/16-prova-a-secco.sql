-- PROVA A SECCO del blocco 16. Atleti e gara finti; alla fine un errore apposta annulla tutto («ESITO {...}»).
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); ev uuid; o jsonb := '{}'::jsonb;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', 'it-padova', 'run', 9001, now());
  insert into public.athlete_documents (user_id, doc_type, storage_path, status) values (a, 'medical_certificate', a::text || '/prova.pdf', 'approved');
  insert into public.events (title, discipline, starts_at, status) values ('Gara di prova', 'run', now() + interval '10 days', 'published') returning id into ev;
  insert into public.results (event_id, user_id, discipline, status, version, state) values (ev, a, 'run', 'finished', 1, 'preview');

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('01_anteprima_vista_da_A', (select count(*) from public.results where event_id = ev));
  perform public.forget_my_documents();
  o := o || jsonb_build_object('02_documenti_dopo', (select count(*) from public.athlete_documents where user_id = a));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('03_anteprima_vista_da_admin', (select count(*) from public.results where event_id = ev));
  begin perform public.forget_my_documents(); o := o || '{"04_admin":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('04_admin', sqlerrm); end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('05_registro', (select count(*) from public.activity_log where action = 'document.forget' and target_id = a::text));
  raise exception 'ESITO %', o;
end $$;
