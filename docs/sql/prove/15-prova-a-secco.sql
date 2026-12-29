-- PROVA A SECCO del blocco 15 (correzioni dopo il controllo del 2 dicembre). Atleti e gara finti; alla fine un errore apposta
-- annulla tutto e il risultato si legge nel testo dell'errore («ESITO {...}»). Da sola (dopo il blocco 15) o in coda al blocco 15 senza «commit».
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); d uuid := gen_random_uuid();
  ev uuid; doc uuid; o jsonb := '{}'::jsonb; n integer;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid'), (b, 'prova-b@peaq.invalid'), (c, 'prova-c@peaq.invalid'), (d, 'prova-d@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', 'it-padova', 'run', 9001, now()), (b, 'prova_b', 'IT', 'it-padova', 'run', 9002, now()),
         (c, 'prova_c', 'IT', 'it-padova', 'run', 9003, now()), (d, 'prova_d', 'IT', 'it-padova', 'run', 9004, now());
  insert into public.athlete_ratings (user_id, discipline) values (a, 'run'), (b, 'run'), (c, 'run'), (d, 'run') on conflict do nothing;
  update public.athlete_ratings set rating = 400, placement_races_completed = 3, rated_races = 5 where user_id in (a, b, c, d);
  insert into public.athlete_performance (user_id, run_distance_km, run_time_seconds) values (a, 5, 1320)
    on conflict (user_id) do update set run_distance_km = 5, run_time_seconds = 1320;
  insert into public.athlete_settings (user_id, public_profile) values (c, false) on conflict (user_id) do update set public_profile = false;
  insert into public.follows (follower_id, followed_id) values (c, b), (a, b);
  insert into public.notifications (user_id, kind, actor_id) values (b, 'new_follower', a);
  insert into public.athlete_blocks (blocker_id, blocked_id) values (d, a);

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status) values ('Gara di prova', 'run', now() + interval '10 days', 'published') returning id into ev;
  perform public.admin_set_registration(ev, a, 'confirmed', 'collina');
  perform public.admin_set_registration(ev, b, 'confirmed', 'collina');
  perform public.admin_set_registration(ev, c, 'confirmed', 'collina');

  -- 1. L'admin vede il tempo dichiarato.
  o := o || jsonb_build_object('01_tempo_dichiarato', (select run_distance_km || ' km in ' || run_time_seconds || ' s' from public.admin_list_registrations(ev) r where r.user_id = a));

  -- 2. Posti fuori dal gruppo rifiutati, pari merito accettati.
  begin
    perform public.admin_save_results(ev, jsonb_build_array(jsonb_build_object('user_id', a, 'status', 'finished', 'place', 1),
      jsonb_build_object('user_id', b, 'status', 'finished', 'place', 40), jsonb_build_object('user_id', c, 'status', 'dnf')));
    o := o || '{"02_posto_40_su_2_arrivati":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('02_posto_40_su_2_arrivati', sqlerrm); end;
  perform public.admin_save_results(ev, jsonb_build_array(jsonb_build_object('user_id', a, 'status', 'finished', 'place', 1),
    jsonb_build_object('user_id', b, 'status', 'finished', 'place', 1), jsonb_build_object('user_id', c, 'status', 'dsq')));
  o := o || jsonb_build_object('03_pari_merito_salvati', (select count(*) from public.results where event_id = ev and state = 'preview'));

  -- 3. Chi ha un risultato salvato non si toglie (anche squalificato).
  begin perform public.admin_set_registration(ev, c, 'cancelled_by_admin'); o := o || '{"04_toglie_squalificato_con_risultato":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('04_toglie_squalificato_con_risultato', sqlerrm); end;

  -- 4. Risultati: ognuno legge solo i suoi (dopo la pubblicazione).
  perform public.admin_publish_results(ev);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('05_risultati_letti_da_A', (select count(*) from public.results where event_id = ev),
                               '06_di_cui_suoi', (select count(*) from public.results where event_id = ev and user_id = a));

  -- 5. Follower: C ha il profilo nascosto e non si conta; D ha bloccato A e non compare a A né in ricerca né in classifica.
  o := o || jsonb_build_object('07_follower_di_B_visti_da_A', (select followers from public.follow_counts(b)),
    '08_follower_in_athlete_public', (select followers from public.athlete_public(b)),
    '09_ricerca_D_da_A', (select count(*) from public.search_athletes('prova_d')),
    '10_classifica_con_D_da_A', (select count(*) from public.city_ranking('run', 'it-padova') r where r.user_id = d));

  -- 6. Smettere di seguire toglie l'avviso.
  perform public.unfollow_athlete(b);
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('11_avviso_dopo_unfollow', (select count(*) from public.notifications where user_id = b and actor_id = a));

  -- 7. Admin: gare vere nella scheda, registro per documenti e ruoli, niente «Gara modificata» per la sola versione delle regole.
  insert into public.athlete_documents (user_id, doc_type, storage_path) values (a, 'medical_certificate', a::text || '/prova.pdf') returning id into doc;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('12_gare_nella_scheda', (select public.admin_athlete_detail(a)->'ratings'->0->'races'));
  perform public.review_document(doc, 'approved');
  perform public.admin_set_admin(d, true);
  perform public.admin_set_admin(d, false);
  select count(*) into n from public.activity_log where action = 'event.update' and target_id = ev::text;
  update public.events set rules_version = rules_version where id = ev;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('13_registro_documento', (select count(*) from public.activity_log where action = 'document.approved' and target_id = a::text),
    '14_registro_admin', (select count(*) from public.activity_log where action in ('admin.grant','admin.revoke') and target_id = d::text),
    '15_gara_modificata_in_piu', (select count(*) from public.activity_log where action = 'event.update' and target_id = ev::text) - n,
    '16_regole_file_documenti', (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects'
      and policyname in ('Athletes upload own docs','Athletes delete own docs') and coalesce(qual, with_check) like '%athlete_documents%'));

  -- 8. Elimina account con un risultato in anteprima: la riga sparisce.
  insert into public.results (event_id, user_id, discipline, status, version, state) values (ev, d, 'run', 'dns', 1, 'preview');
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  perform public.delete_my_account();
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('17_anteprima_senza_utente', (select count(*) from public.results where event_id = ev and state = 'preview' and user_id is null));
  raise exception 'ESITO %', o;
end $$;
