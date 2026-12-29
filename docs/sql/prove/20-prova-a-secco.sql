-- PROVA A SECCO del blocco 20 (classifica della gara e posizione in città dopo la gara). Atleti, gare e città finti;
-- alla fine un errore apposta annulla tutto («ESITO {...}»). Da sola (dopo il blocco 20) o in coda al blocco 20 senza «commit».
-- Una città finta («it-prova») tiene fuori dai conti gli atleti veri.
-- A guarda. Gara «ev», partenza 1 (Collina): A 1°, C 2° (prima gara), B 3°, P 4° (profilo non pubblico), H 5° (bloccato da A),
-- K ritirato, F non partito (vive in un'altra città), G squalificato. Partenza 2 (Vetta e PEAQ): D 1°, E 2° (fuori dalle classifiche).
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); d uuid := gen_random_uuid();
  e uuid := gen_random_uuid(); f uuid := gen_random_uuid(); g uuid := gen_random_uuid(); h uuid := gen_random_uuid();
  k uuid := gen_random_uuid(); p uuid := gen_random_uuid();
  e0 uuid; ev uuid; e2 uuid; ev_prev uuid; ev_draft uuid; w1 uuid; w2 uuid;
  t0 timestamptz := now() - interval '30 days'; t timestamptz := now() - interval '10 days'; t2 timestamptz := now() - interval '2 days';
  o jsonb := '{}'::jsonb; n integer;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into public.cities (id, name, region, country_code) values ('it-prova', 'Città di prova', 'Prova', 'IT');
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid'), (b, 'prova-b@peaq.invalid'), (c, 'prova-c@peaq.invalid'),
    (d, 'prova-d@peaq.invalid'), (e, 'prova-e@peaq.invalid'), (f, 'prova-f@peaq.invalid'), (g, 'prova-g@peaq.invalid'),
    (h, 'prova-h@peaq.invalid'), (k, 'prova-k@peaq.invalid'), (p, 'prova-p@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at) values
    (a, 'prova_a', 'IT', 'it-prova', 'run', 9001, now()), (b, 'prova_b', 'IT', 'it-prova', 'run', 9002, now()),
    (c, 'prova_c', 'IT', 'it-prova', 'run', 9003, now()), (d, 'prova_d', 'IT', 'it-prova', 'run', 9004, now()),
    (e, 'prova_e', 'IT', 'it-prova', 'run', 9005, now()), (f, 'prova_f', 'IT', 'it-padova', 'run', 9006, now()),
    (g, 'prova_g', 'IT', 'it-prova', 'run', 9007, now()), (h, 'prova_h', 'IT', 'it-prova', 'run', 9008, now()),
    (k, 'prova_k', 'IT', 'it-prova', 'run', 9009, now()), (p, 'prova_p', 'IT', 'it-prova', 'run', 9010, now());
  insert into public.athlete_ratings (user_id, discipline) values (a, 'run'), (b, 'run'), (c, 'run'), (d, 'run'), (e, 'run'),
    (f, 'run'), (g, 'run'), (h, 'run'), (k, 'run'), (p, 'run');
  insert into public.athlete_settings (user_id, public_profile) values (p, false) on conflict (user_id) do update set public_profile = false;
  insert into public.athlete_settings (user_id, show_in_rankings) values (e, false) on conflict (user_id) do update set show_in_rankings = false;
  insert into public.athlete_blocks (blocker_id, blocked_id) values (a, h);

  -- Le gare le crea un admin, come dal pannello.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status) values ('Prova prima', 'run', t0, 'published') returning id into e0;
  insert into public.events (title, discipline, starts_at, status) values ('Prova classifica', 'run', t, 'published') returning id into ev;
  insert into public.events (title, discipline, starts_at, status) values ('Prova dopo', 'run', t2, 'published') returning id into e2;
  insert into public.events (title, discipline, starts_at, status) values ('Prova in anteprima', 'run', t2, 'published') returning id into ev_prev;
  insert into public.events (title, discipline, starts_at, status) values ('Prova in bozza', 'run', t2, 'draft') returning id into ev_draft;

  -- Risultati e storico scritti a mano, con le date che servono (la pubblicazione vera scrive le stesse colonne).
  perform set_config('role', 'postgres', true);
  insert into public.event_waves (event_id, number, leagues, published_at) values (ev, 1, array['collina'], t) returning id into w1;
  insert into public.event_waves (event_id, number, leagues, published_at) values (ev, 2, array['vetta', 'peaq'], t) returning id into w2;
  insert into public.results (event_id, user_id, wave_id, discipline, status, position_wave, rating_before, rating_after, league_before, league_after, state, published_at, details) values
    (ev, a, w1, 'run', 'finished', 1, 320, 345, 'collina', 'collina', 'published', t, '{"rated": true, "classified": 6}'),
    (ev, c, w1, 'run', 'finished', 2, 250, 340, 'collina', 'collina', 'published', t, '{"rated": true, "classified": 6}'),
    (ev, b, w1, 'run', 'finished', 3, 350, 330, 'collina', 'collina', 'published', t, '{"rated": true, "classified": 6}'),
    (ev, p, w1, 'run', 'finished', 4, 300, 290, 'collina', 'collina', 'published', t, '{"rated": true, "classified": 6}'),
    (ev, h, w1, 'run', 'finished', 5, 450, 440, 'collina', 'collina', 'published', t, '{"rated": true, "classified": 6}'),
    (ev, k, w1, 'run', 'dnf', 6, 300, 280, 'collina', 'collina', 'published', t, '{"rated": true, "classified": 6}'),
    (ev, f, w1, 'run', 'dns', null, null, null, null, null, 'published', t, '{"rated": false, "classified": 6}'),
    (ev, g, w1, 'run', 'dsq', null, null, null, null, null, 'published', t, '{"rated": false, "classified": 6}'),
    (ev, d, w2, 'run', 'finished', 1, 400, 405, 'vetta', 'vetta', 'published', t, '{"rated": true, "classified": 2}'),
    (ev, e, w2, 'run', 'finished', 2, 500, 510, 'peaq', 'peaq', 'published', t, '{"rated": true, "classified": 2}'),
    (e2, a, null, 'run', 'finished', 1, 345, 345, 'collina', 'collina', 'published', t2, '{"rated": false, "classified": 2}'),
    (e2, d, null, 'run', 'finished', 2, 405, 300, 'vetta', 'vetta', 'published', t2, '{"rated": false, "classified": 2}'),
    (ev_prev, a, null, 'run', 'finished', 1, null, null, null, null, 'preview', null, '{}'),
    (ev_prev, b, null, 'run', 'finished', 2, null, null, null, null, 'preview', null, '{}'),
    (ev_draft, a, null, 'run', 'finished', 1, 345, 345, 'collina', 'collina', 'published', t2, '{"rated": false, "classified": 1}');
  insert into public.rating_history (user_id, discipline, event_id, rating_before, rating_after, reason, created_at) values
    (a, 'run', e0, 300, 320, 'race', t0), (a, 'run', ev, 320, 345, 'race', t),
    (b, 'run', e0, 340, 350, 'race', t0), (b, 'run', ev, 350, 330, 'race', t),
    (c, 'run', ev, 250, 340, 'race', t),
    (d, 'run', e0, 380, 400, 'race', t0), (d, 'run', ev, 400, 405, 'race', t), (d, 'run', e2, 405, 300, 'race', t2),
    (e, 'run', e0, 480, 500, 'race', t0), (e, 'run', ev, 500, 510, 'race', t),
    (f, 'run', e0, 600, 700, 'race', t0),
    (g, 'run', null, 250, 600, 'manual', t0),
    (h, 'run', e0, 430, 450, 'race', t0), (h, 'run', ev, 450, 440, 'race', t),
    (k, 'run', ev, 300, 280, 'race', t),
    (p, 'run', e0, 310, 300, 'race', t0), (p, 'run', ev, 300, 290, 'race', t);

  -- ── 1. La classifica della gara vista da A: niente P (profilo non pubblico), H (bloccato), F (non partito), G (squalificato).
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '01_classifica_vista_da_A', (select jsonb_agg(jsonb_build_array(r.wave_number, r.place, r.username, r.status, r.league, r.delta, r.is_me) order by r.ordinality)
      from public.event_ranking(ev) with ordinality r),
    '02_campi', (select jsonb_agg(x.key order by x.key) from (select to_jsonb(r) as j from public.event_ranking(ev) r limit 1) y, jsonb_object_keys(y.j) x(key)),
    '03_partenze_e_classificati', (select jsonb_agg(jsonb_build_array(r.username, r.wave_leagues, r.classified, r.bib_number) order by r.username)
      from public.event_ranking(ev) r where r.username in ('prova_a', 'prova_d')),
    '04_anteprima_non_si_vede', (select count(*) from public.event_ranking(ev_prev)),
    '05_gara_in_bozza_non_si_vede', (select count(*) from public.event_ranking(ev_draft)),
    '06_risultati_degli_altri_letti_dalla_tabella', (select count(*) from public.results x where x.event_id = ev and x.user_id <> a));

  -- ── 2. La posizione in città di A: prima 3° (dietro D 400 e B 350), dopo 2° (dietro D 405) su 6 in classifica.
  o := o || jsonb_build_object(
    '07_posizione_di_A', public.event_city_move(ev),
    '08_gara_che_non_muove_il_rating', public.event_city_move(e2),
    '09_gara_in_anteprima', public.event_city_move(ev_prev),
    '10_gara_mai_fatta', public.event_city_move(e0));

  -- ── 3. Gli altri: P vede anche sé stesso; H non vede A; F (non partito) vede la classifica ma non c'è; l'admin vede la bozza.
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('11_vista_da_P', (select jsonb_agg(r.username order by r.ordinality) from public.event_ranking(ev) with ordinality r));
  perform set_config('request.jwt.claims', json_build_object('sub', h, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('12_vista_da_H', (select jsonb_agg(r.username order by r.ordinality) from public.event_ranking(ev) with ordinality r));
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('13_vista_da_F_non_partito', (select count(*) from public.event_ranking(ev)), '14_posizione_di_F', public.event_city_move(ev));
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('15_prima_gara_di_C', public.event_city_move(ev));
  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('16_E_fuori_dalle_classifiche', public.event_city_move(ev));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('17_admin_vede_la_bozza', (select count(*) from public.event_ranking(ev_draft)));

  -- ── 4. Senza accesso: le funzioni non si possono nemmeno chiamare.
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
  begin select count(*) into n from public.event_ranking(ev); o := o || '{"18_classifica_senza_accesso":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('18_classifica_senza_accesso', sqlerrm); end;
  begin perform public.event_city_move(ev); o := o || '{"19_posizione_senza_accesso":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('19_posizione_senza_accesso', sqlerrm); end;
  perform set_config('role', 'postgres', true);
  raise exception 'ESITO %', o;
end $$;
