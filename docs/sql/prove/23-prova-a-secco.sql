-- PROVA A SECCO del blocco 23 («Non lo so», avviso di nuova Tappa, classifica dei seguiti, interruttori delle notifiche).
-- Atleti finti; alla fine un errore apposta annulla tutto («ESITO {...}»). Si esegue dopo il blocco 23.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); d uuid := gen_random_uuid();
  o jsonb := '{}'::jsonb; rules jsonb; n4 uuid;
begin
  rules := public.peaq_rules();
  o := o || jsonb_build_object('01_regole_versione', rules->>'version', '02_fasce_corsa', rules->'start'->'weekly'->'run'->'rating',
    '03_fasce_bici_km', rules->'start'->'weekly'->'bike'->'km', '04_tetto_senza_tempo', rules->'start'->'weekly'->>'max',
    '05_regole_di_prima_intatte', (rules->'rating'->>'k') || ' · ' || (rules->'start'->>'default'),
    '06_versioni_attive', (select count(*) from public.game_rules where active));

  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid'), (b, 'prova-b@peaq.invalid'), (c, 'prova-c@peaq.invalid'), (d, 'prova-d@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', 'it-padova', 'both', 9001, now()), (b, 'prova_b', 'IT', 'it-milano', 'run', 9002, now()),
         (c, 'prova_c', 'IT', 'it-padova', 'run', 9003, now()), (d, 'prova_d', 'IT', 'it-padova', 'run', 9004, now());
  insert into public.athlete_ratings (user_id, discipline) values (a, 'run'), (a, 'bike'), (b, 'run'), (c, 'run'), (d, 'run');
  insert into public.athlete_progression (user_id) values (a), (b), (c), (d) on conflict do nothing;
  o := o || jsonb_build_object('07_chi_salta', (select string_agg(discipline || ' ' || rating || ' ' || league, ' · ' order by discipline desc) from public.athlete_ratings where user_id = a));

  -- 1. «Non lo so»: A dice i km a settimana. Corsa meno di 10 km -> 150; bici più di 300 km -> 450 (Passo, il tetto).
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.save_weekly_volume(1, 4);
  o := o || jsonb_build_object('08_corsa_fascia_1_bici_fascia_4', (select string_agg(discipline || ' ' || rating || ' ' || league, ' · ' order by discipline desc) from public.athlete_ratings where user_id = a));
  perform public.save_weekly_volume(3, null);
  o := o || jsonb_build_object('09_corsa_fascia_3_bici_tolta', (select string_agg(discipline || ' ' || rating || ' ' || league, ' · ' order by discipline desc) from public.athlete_ratings where user_id = a));
  -- Un tempo dichiarato conta più della fascia (10 km in 48' -> 405); tolto il tempo, torna la fascia.
  perform public.save_performance(10, 48 * 60, null);
  o := o || jsonb_build_object('10_con_il_tempo_vince_il_tempo', (select rating from public.athlete_ratings where user_id = a and discipline = 'run'));
  perform public.save_performance(null, null, null);
  o := o || jsonb_build_object('11_tolto_il_tempo_torna_la_fascia', (select rating from public.athlete_ratings where user_id = a and discipline = 'run'));
  begin perform public.save_weekly_volume(5, null); o := o || '{"12_fascia_5":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('12_fascia_5', sqlerrm); end;
  -- Chi ha già fatto una gara non si muove più.
  perform set_config('role', 'postgres', true);
  update public.athlete_ratings set rating = 420, league = 'passo', rated_races = 1, placement_races_completed = 1 where user_id = b;
  update public.athlete_ratings set rating = 380, league = 'passo', rated_races = 1, placement_races_completed = 1 where user_id = c;
  update public.athlete_ratings set rating = 500, league = 'cresta', rated_races = 1, placement_races_completed = 1 where user_id = d;
  update public.athlete_ratings set rating = 300, league = 'collina', rated_races = 1, placement_races_completed = 1 where user_id = a and discipline = 'run';
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.save_weekly_volume(1, null);
  o := o || jsonb_build_object('13_dopo_una_gara_non_cambia', (select rating from public.athlete_ratings where user_id = b and discipline = 'run'));
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('14_registro', (select count(*) from public.activity_log where action = 'athlete.weekly_volume' and actor_id in (a, b)));

  -- 2. Nuova Tappa: un avviso a ogni salita, via se la Tappa torna giù; si segna letto uno alla volta, solo il proprio.
  update public.athlete_progression set level = 2 where user_id = a;
  update public.athlete_progression set level = 4 where user_id = a;
  o := o || jsonb_build_object('15_avvisi_dopo_due_salite', (select jsonb_agg(stage order by stage) from public.notifications where user_id = a and kind = 'new_stage'));
  select id into n4 from public.notifications where user_id = a and kind = 'new_stage' and stage = 4;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('16_A_li_vede_non_letti', (select count(*) from public.my_notifications() m where m.kind = 'new_stage' and m.unread),
    '17_A_legge_la_Tappa_dalla_tabella', (select jsonb_agg(stage order by stage) from public.notifications where kind = 'new_stage'));
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.mark_notification_read(n4);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('18_B_non_puo_segnare_quelli_di_A', (select count(*) from public.my_notifications() m where m.kind = 'new_stage' and m.unread));
  perform public.mark_notification_read(n4);
  o := o || jsonb_build_object('19_A_ne_segna_uno', (select count(*) from public.my_notifications() m where m.kind = 'new_stage' and m.unread));
  perform set_config('role', 'postgres', true);
  update public.athlete_progression set level = 2 where user_id = a;
  o := o || jsonb_build_object('20_Tappa_tornata_a_2', (select jsonb_agg(stage order by stage) from public.notifications where user_id = a and kind = 'new_stage'),
    '21_tipi_di_notifica', (select pg_get_constraintdef(k.oid) from pg_constraint k where k.conrelid = 'public.notifications'::regclass and k.conname = 'notifications_kind_check'));

  -- 3. Seguiti: A segue B (Milano) e C (Padova), non D. C poi si toglie dalle classifiche, B blocca A.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.follow_athlete(b);
  perform public.follow_athlete(c);
  o := o || jsonb_build_object('22_A_e_i_seguiti', (select string_agg(f.rank || ' ' || f.username || ' ' || f.rating || ' ' || f.city, ' · ' order by f.rank) from public.following_ranking('run') f),
    '23_bici_nessuno_in_classifica', (select count(*) from public.following_ranking('bike')));
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform public.save_privacy(true, false, true, false);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('24_C_fuori_dalle_classifiche', (select string_agg(f.rank || ' ' || f.username, ' · ' order by f.rank) from public.following_ranking('run') f));
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.block_athlete(a);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('25_B_ha_bloccato_A', (select string_agg(f.rank || ' ' || f.username, ' · ' order by f.rank) from public.following_ranking('run') f));

  -- 4. Interruttori nuovi: spenti in partenza, l'atleta li accende da solo.
  insert into public.notification_preferences (user_id, new_events, lobby_opening, results) values (a, true, true, true);
  o := o || jsonb_build_object('26_interruttori_nuovi_spenti', (select rank_passes or friends_signup or weekly_summary or news_offers from public.notification_preferences where user_id = a));
  update public.notification_preferences set rank_passes = true, weekly_summary = true where user_id = a;
  o := o || jsonb_build_object('27_accesi_dall_atleta', (select rank_passes and weekly_summary and not news_offers from public.notification_preferences where user_id = a));
  raise exception 'ESITO %', o;
end $$;
