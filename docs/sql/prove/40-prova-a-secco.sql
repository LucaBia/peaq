-- PROVA A SECCO del blocco 40 (pannello: stato delle gare, rating degli iscritti, grafico, dislivello, registro 24 mesi).
-- Si esegue in coda al blocco 40 senza il suo «commit» finale. Atleti e gare finti; alla fine un errore apposta annulla
-- ogni cosa, blocco 40 compreso («ESITO {...}»). Valori attesi in fondo.
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  e1 uuid; e2 uuid; o jsonb := '{}'::jsonb; base jsonb; dopo jsonb; j jsonb; today date := (now() at time zone 'Europe/Rome')::date;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  -- Il grafico di adesso, prima dei dati finti: più sotto si guarda solo la differenza.
  base := (select jsonb_object_agg(s.day, s.n) from public.admin_signups_14d() s);

  insert into auth.users (id, email) values (a, 'prova40-a@peaq.invalid'), (b, 'prova40-b@peaq.invalid'), (c, 'prova40-c@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova40_a', 'it-padova', 'run', 9101, now()), (b, 'prova40_b', 'it-padova', 'run', 9102, now()), (c, 'prova40_c', 'it-padova', 'run', 9103, now());
  -- Con start_rating scritto: senza, il trigger peaq_ratings_start (blocco 11) mette il rating di partenza (250).
  insert into public.athlete_ratings (user_id, discipline, rating, start_rating) values (a, 'run', 412, 412), (a, 'bike', 388, 388), (b, 'run', 250, 250)
    on conflict (user_id, discipline) do update set rating = excluded.rating;
  delete from public.athlete_ratings where user_id = c;

  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity)
    values ('Prova 40 · gara con 2 posti', 'run', now() + interval '10 days', 'published', 'register', true, 2) returning id into e1;
  insert into public.events (title, discipline, starts_at, status) values ('Prova 40 · gara finita', 'run', now() - interval '20 days', 'published') returning id into e2;
  insert into public.registrations (event_id, user_id, status) values (e1, a, 'confirmed'), (e1, b, 'pending_payment'), (e1, c, 'waiting');
  insert into public.registrations (event_id, user_id, status, created_at) values (e2, a, 'finished', now() - interval '20 days');
  insert into public.registrations (event_id, user_id, status) values (e2, b, 'expired');
  insert into public.results (event_id, user_id, discipline, status, position_wave, version, state) values (e2, a, 'run', 'finished', 1, 1, 'published');

  -- ══ 1. Colonne nuove: valori giusti e sbagliati.
  update public.events set elevation_m = 120, terrain = 'ondulato' where id = e1;
  o := o || jsonb_build_object('01_colonne_scritte', (select jsonb_build_array(elevation_m, terrain) from public.events where id = e1),
    '02_colonne_vuote_di_partenza', (select jsonb_build_array(elevation_m, terrain) from public.events where id = e2));
  begin update public.events set elevation_m = 9001 where id = e1; o := o || '{"03_dislivello_9001":"ACCETTATO (male)"}'; exception when check_violation then o := o || '{"03_dislivello_9001":"rifiutato"}'; end;
  begin update public.events set elevation_m = -1 where id = e1; o := o || '{"04_dislivello_negativo":"ACCETTATO (male)"}'; exception when check_violation then o := o || '{"04_dislivello_negativo":"rifiutato"}'; end;
  begin update public.events set terrain = 'montagna' where id = e1; o := o || '{"05_tipo_montagna":"ACCETTATO (male)"}'; exception when check_violation then o := o || '{"05_tipo_montagna":"rifiutato"}'; end;
  o := o || jsonb_build_object('06_registro_cambio', (select count(*) from public.activity_log where action = 'event.update' and target_id = e1::text and created_at = now()));

  -- ══ 2. Stato delle gare: posti presi (conferma + da pagare; la lista d'attesa no) e risultati pubblicati.
  o := o || jsonb_build_object(
    '07_stato_gara_con_2_posti', (select jsonb_build_array(s.taken, s.has_results) from public.admin_events_state() s where s.event_id = e1),
    '08_stato_gara_finita', (select jsonb_build_array(s.taken, s.has_results) from public.admin_events_state() s where s.event_id = e2));

  -- ══ 3. Rating degli iscritti: A corsa e bici, B solo corsa, C senza righe.
  o := o || jsonb_build_object('09_rating', (select jsonb_object_agg(p.username, jsonb_build_array(r.run_rating, r.bike_rating))
    from public.admin_event_ratings(e1) r join public.athlete_profiles p on p.user_id = r.user_id));

  -- ══ 4. Grafico: 14 giorni, oggi compreso. Oggi si aggiungono le 3 iscrizioni di e1 (confermata, da pagare, in attesa);
  --       la «scaduta» di e2 non conta e la finita di A, di 20 giorni fa, non rientra nei 14 giorni.
  dopo := (select jsonb_object_agg(s.day, s.n) from public.admin_signups_14d() s);
  o := o || jsonb_build_object(
    '10_giorni', (select count(*) from public.admin_signups_14d()),
    '11_primo_e_ultimo', (select jsonb_build_array(min(s.day) = today - 13, max(s.day) = today) from public.admin_signups_14d() s),
    '12_in_piu_oggi', ((dopo ->> today::text)::int - coalesce((base ->> today::text)::int, 0)));

  -- ══ 5. Solo gli admin: un atleta riceve «forbidden» da tutte e tre.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin perform count(*) from public.admin_events_state(); o := o || '{"13_atleta_stato":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('13_atleta_stato', sqlerrm); end;
  begin perform count(*) from public.admin_event_ratings(e1); o := o || '{"14_atleta_rating":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('14_atleta_rating', sqlerrm); end;
  begin perform count(*) from public.admin_signups_14d(); o := o || '{"15_atleta_grafico":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('15_atleta_grafico', sqlerrm); end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('16_permessi_anon', (select count(*) from pg_proc p where p.proname in ('admin_events_state', 'admin_event_ratings', 'admin_signups_14d')
    and has_function_privilege('anon', p.oid, 'execute')));

  -- ══ 6. Conservazione del registro: una riga di 25 mesi fa va, una di 23 mesi fa resta.
  insert into public.activity_log (actor_id, action, created_at) values (a, 'prova40.vecchia', now() - interval '25 months'), (a, 'prova40.recente', now() - interval '23 months');
  j := public.peaq_cron_retention();
  o := o || jsonb_build_object(
    '17_conservazione_registro_cancellate', j -> 'activity_log',
    '18_conservazione_restano', (select jsonb_agg(l.action order by l.action) from public.activity_log l where l.action like 'prova40.%'),
    '19_conservazione_riga_nel_registro', (select (l.details ->> 'activity_log')::int from public.activity_log l where l.action = 'system.retention' and l.created_at = now() order by l.id desc limit 1),
    '20_conservazione_seconda_volta', (public.peaq_cron_retention() -> 'activity_log'),
    '21_conservazione_non_chiamabile_dai_client', (has_function_privilege('anon', 'public.peaq_cron_retention()', 'execute') or has_function_privilege('authenticated', 'public.peaq_cron_retention()', 'execute')));

  raise exception 'ESITO %', o;
end $$;

-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI
--  01_colonne_scritte                         [120, "ondulato"]
--  02_colonne_vuote_di_partenza               [null, null]
--  03_dislivello_9001                         "rifiutato"
--  04_dislivello_negativo                     "rifiutato"
--  05_tipo_montagna                           "rifiutato"
--  06_registro_cambio                         1 o più (il cambio dei valori giusti; i rifiutati non scrivono)
--  07_stato_gara_con_2_posti                  [2, false]               (confermata + da pagare; la lista d'attesa non occupa un posto)
--  08_stato_gara_finita                       [1, true]                (la scaduta non conta come posto)
--  09_rating                                  {"prova40_a": [412, 388], "prova40_b": [250, null], "prova40_c": [null, null]}
--  10_giorni                                  14
--  11_primo_e_ultimo                          [true, true]
--  12_in_piu_oggi                             3                        (confermata, da pagare e in attesa di e1; la scaduta no)
--  13_atleta_stato / 14_atleta_rating / 15_atleta_grafico   "forbidden"
--  16_permessi_anon                           0
--  17_conservazione_registro_cancellate       1                        (di più solo se il registro ha già righe di più di 24 mesi)
--  18_conservazione_restano                   ["prova40.recente"]
--  19_conservazione_riga_nel_registro         lo stesso numero di 17
--  20_conservazione_seconda_volta             0
--  21_conservazione_non_chiamabile_dai_client false
