-- PROVA A SECCO del blocco 42 (foto della gara). Si esegue in coda al blocco 42 senza il suo «commit» finale.
-- Atleti e gara finti: a (consenso, iscritto), b (senza consenso, iscritto), c (consenso, non iscritto), x (admin).
-- Alla fine un errore apposta annulla ogni cosa, blocco 42 compreso («ESITO {...}»). Valori attesi in fondo.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); x uuid := gen_random_uuid();
  ev uuid; p1 uuid; p2 uuid; p3 uuid; esito text; o jsonb := '{}'::jsonb; pth text;
begin
  insert into auth.users (id, email, created_at) values
    (a, 'prova42-a@peaq.invalid', now()), (b, 'prova42-b@peaq.invalid', now()), (c, 'prova42-c@peaq.invalid', now()), (x, 'prova42-x@peaq.invalid', now());
  insert into public.athlete_profiles (user_id, username, city_id, discipline, bib_number, onboarding_completed_at) values
    (a, 'prova42_a', 'it-padova', 'run', 9871, now()), (b, 'prova42_b', 'it-padova', 'run', 9872, now()),
    (c, 'prova42_c', 'it-padova', 'run', 9873, now()), (x, 'prova42_x', 'it-padova', 'run', null, now());
  insert into public.user_roles (user_id, role) values (x, 'admin');
  insert into public.athlete_settings (user_id, photo_consent) values (a, true), (b, false), (c, true);
  insert into public.events (title, discipline, starts_at, status) values ('Prova 42 · gara', 'run', now() - interval '2 days', 'published') returning id into ev;
  insert into public.registrations (event_id, user_id, status) values (ev, a, 'confirmed'), (ev, b, 'confirmed');

  -- ══ 1. L'admin carica tre foto e tagga.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', x, 'role', 'authenticated')::text, true);
  p1 := public.add_race_photo(ev, ev::text || '/uno.jpg');
  p2 := public.add_race_photo(ev, ev::text || '/due.jpg');
  p3 := public.add_race_photo(ev, ev::text || '/tre.jpg');
  begin perform public.add_race_photo(ev, 'altra-gara/quattro.jpg'); esito := 'accettato (male)'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('01_percorso_di_un_altra_gara', esito);
  o := o || jsonb_build_object('02_tag_con_tre_casi', public.tag_race_photo(p1, array[9871, 9872, 9874, 9871, 0]));
  o := o || jsonb_build_object('03_tag_senza_iscrizione', public.tag_race_photo(p2, array[9871, 9873]));

  -- ══ 2. Cosa vede ognuno.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('04_a_foto_e_con_te', (select jsonb_build_object('foto', count(*), 'con_te', count(*) filter (where mine),
    'prime', (select l.mine from public.list_race_photos(ev) l limit 1), 'tag_visibili', count(bibs)) from public.list_race_photos(ev)));
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('05_b_senza_consenso', (select jsonb_build_object('foto', count(*), 'con_te', count(*) filter (where mine)) from public.list_race_photos(ev)));
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('06_c_non_iscritto', (select count(*) from public.list_race_photos(ev)));
  o := o || jsonb_build_object('07_c_puo_vedere', public.can_see_race_photos(ev));
  perform set_config('request.jwt.claims', json_build_object('sub', x, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('08_admin', (select jsonb_build_object('foto', count(*), 'tag_visibili', count(*) filter (where cardinality(bibs) > 0)) from public.list_race_photos(ev)));

  -- ══ 3. Un atleta non può caricare, taggare o cancellare, né scrivere nella tabella.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin perform public.add_race_photo(ev, ev::text || '/a.jpg'); esito := 'ok (male)'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('09_a_carica', esito);
  begin perform public.tag_race_photo(p3, array[9871]); esito := 'ok (male)'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('10_a_tagga', esito);
  begin perform public.delete_race_photo(p3); esito := 'ok (male)'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('11_a_cancella', esito);
  begin insert into public.race_photos (event_id, storage_path) values (ev, ev::text || '/diretta.jpg'); esito := 'ok (male)'; exception when others then esito := 'rifiutato'; end;
  o := o || jsonb_build_object('12_a_scrive_la_tabella', esito);
  o := o || jsonb_build_object('13_a_legge_la_tabella', (select count(*) from public.race_photos));

  -- ══ 4. A toglie il consenso: non è più «con te».
  perform public.set_photo_consent(false);
  o := o || jsonb_build_object('14_a_senza_piu_consenso', (select count(*) filter (where mine) from public.list_race_photos(ev)));

  -- ══ 5. L'admin cancella una foto.
  perform set_config('request.jwt.claims', json_build_object('sub', x, 'role', 'authenticated')::text, true);
  pth := public.delete_race_photo(p3);
  o := o || jsonb_build_object('15_cancellata', pth = ev::text || '/tre.jpg');
  o := o || jsonb_build_object('16_rimaste', (select count(*) from public.list_race_photos(ev)));

  -- ══ 6. Registro, cartella e permessi.
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('17_registro', jsonb_build_object(
    'upload', (select count(*) from public.activity_log where action = 'photo.upload' and target_id = ev::text),
    'tag', (select count(*) from public.activity_log where action = 'photo.tag' and target_id = ev::text),
    'delete', (select count(*) from public.activity_log where action = 'photo.delete' and target_id = ev::text)));
  o := o || jsonb_build_object('18_cartella', (select jsonb_build_object('privata', not b2.public, 'regole', (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname in ('Admins upload race photos', 'Admins delete race photos', 'Athletes of the race read race photos')))
    from storage.buckets b2 where b2.id = 'race-photos'));
  o := o || jsonb_build_object('19_permessi', jsonb_build_object(
    'anon_elenco', has_function_privilege('anon', 'public.list_race_photos(uuid)', 'execute'),
    'anon_tag', has_function_privilege('anon', 'public.tag_race_photo(uuid, integer[])', 'execute'),
    'atleti_elenco', has_function_privilege('authenticated', 'public.list_race_photos(uuid)', 'execute'),
    'atleti_scrivono', has_table_privilege('authenticated', 'public.race_photos', 'insert')));
  raise exception 'ESITO %', o;
end $$;

-- VALORI ATTESI
-- 01 «invalid_path»
-- 02 {"saved": [9871], "no_consent": [9872], "unknown": [9874]}   (lo 0 è fuori dai numeri e sparisce; il doppio 9871 conta uno)
-- 03 {"saved": [9871, 9873], "no_consent": [], "unknown": []}
-- 04 {"foto": 3, "con_te": 2, "prime": true, "tag_visibili": 0}
-- 05 {"foto": 3, "con_te": 0}
-- 06 0   · 07 false
-- 08 {"foto": 3, "tag_visibili": 2}
-- 09 «forbidden» · 10 «forbidden» · 11 «forbidden» · 12 «rifiutato» · 13 0
-- 14 0
-- 15 true · 16 2
-- 17 {"upload": 3, "tag": 2, "delete": 1}
-- 18 {"privata": true, "regole": 3}
-- 19 {"anon_elenco": false, "anon_tag": false, "atleti_elenco": true, "atleti_scrivono": false}
