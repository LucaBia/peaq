-- PROVA A SECCO del blocco 29 (regole versione 4, tempo bloccato, partenze unite, correzione, lista di controllo, inviti).
-- Atleti e gare finti; alla fine un errore apposta annulla tutto («ESITO {...}»). Da sola (dopo il blocco 29) o in coda al
-- blocco 29 senza «commit». Valori attesi in fondo al file, con il conto fatto a mano.
-- Gare finte:
--  R1 (3 giorni fa): A, B, C, D, E, tutti a 300 in Collina, già con 10 gare con rating (K 60, niente +5). Arrivano in ordine.
--  R2 (ieri): A (330 dopo R1) con F, H, I, J, tutti a 330. H ha 4 gare con rating (prende i +5), J ne ha 6 (non più, con la
--     versione 4), I è in Passo a 330 senza gare protette (con il margine di 50 non retrocede).
--  Poi R1 si corregge: A e C si scambiano il posto. A ha R2 dopo, C no.
--  R3 (2 giorni fa, 3 classificati: non muove il rating): G (tempo bloccato), L e N (invitati da K e da M).
--  R5 (tra 10 giorni): tre partenze da unire. R6: bozza per la lista di controllo.
do $$
declare
  adm uuid;
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); d uuid := gen_random_uuid(); e uuid := gen_random_uuid();
  f uuid := gen_random_uuid(); h uuid := gen_random_uuid(); i uuid := gen_random_uuid(); j uuid := gen_random_uuid(); g uuid := gen_random_uuid();
  k uuid := gen_random_uuid(); l uuid := gen_random_uuid(); m uuid := gen_random_uuid(); n uuid := gen_random_uuid();
  r1 uuid; r2 uuid; r3 uuid; r5 uuid; r6 uuid; r7 uuid; code_k text; code_m text; x text; o jsonb := '{}'::jsonb;
  rules jsonb; v_old integer;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';

  -- 1. Regole attive: la versione nuova e quella di prima, che resta (non attiva).
  rules := public.peaq_rules();
  select max(version) into v_old from public.game_rules where not active;
  o := o || jsonb_build_object(
    '01_versione_attiva', (rules->>'version')::int,
    '02_numeri_nuovi', (rules->'xp'->>'per_rating_point') || ' XP per punto, massimo ' || (rules->'xp'->>'rating_cap') || ' · retrocessione '
      || (rules->'league'->>'relegation_margin') || ' · +' || (rules->'rating'->>'welcome_points') || ' nelle prime ' || (rules->'rating'->>'welcome_races')
      || ' · promozione +' || (rules->'xp'->>'promotion') || ' · K ' || (rules->'rating'->>'k') || '/' || (rules->'rating'->>'k_first_races'),
    '03_chiavi_nuove', 'blocco ' || (rules->'start'->>'lock_after_race') || ' · inviti ' || (rules->'invite')::text || ' · unire sotto ' || (rules->'starts'->>'merge_below'),
    '04_versione_di_prima', v_old || ' · ' || (select (gr.rules->'xp'->>'per_rating_point') || ' XP per punto, retrocessione ' || (gr.rules->'league'->>'relegation_margin')
      from public.game_rules gr where gr.version = v_old));

  -- Atleti finti, tutti corsa, a Padova.
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid'), (b, 'prova-b@peaq.invalid'), (c, 'prova-c@peaq.invalid'), (d, 'prova-d@peaq.invalid'),
    (e, 'prova-e@peaq.invalid'), (f, 'prova-f@peaq.invalid'), (h, 'prova-h@peaq.invalid'), (i, 'prova-i@peaq.invalid'), (j, 'prova-j@peaq.invalid'),
    (g, 'prova-g@peaq.invalid'), (k, 'prova-k@peaq.invalid'), (l, 'prova-l@peaq.invalid'), (m, 'prova-m@peaq.invalid'), (n, 'prova-n@peaq.invalid');
  -- Gli inviti valgono per account creati da meno di 7 giorni: in auth.users created_at non ha un valore predefinito.
  update auth.users set created_at = now() where id in (l, n);
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', 'it-padova', 'run', 9001, now()), (b, 'prova_b', 'IT', 'it-padova', 'run', 9002, now()), (c, 'prova_c', 'IT', 'it-padova', 'run', 9003, now()),
         (d, 'prova_d', 'IT', 'it-padova', 'run', 9004, now()), (e, 'prova_e', 'IT', 'it-padova', 'run', 9005, now()), (f, 'prova_f', 'IT', 'it-padova', 'run', 9006, now()),
         (h, 'prova_h', 'IT', 'it-padova', 'run', 9007, now()), (i, 'prova_i', 'IT', 'it-padova', 'run', 9008, now()), (j, 'prova_j', 'IT', 'it-padova', 'run', 9009, now()),
         (g, 'prova_g', 'IT', 'it-padova', 'run', 9010, now()), (k, 'prova_k', 'IT', 'it-padova', 'run', 9011, now()), (l, 'prova_l', 'IT', 'it-padova', 'run', 9012, now()),
         (m, 'prova_m', 'IT', 'it-padova', 'run', 9013, now()), (n, 'prova_n', 'IT', 'it-padova', 'run', 9014, now());
  insert into public.athlete_ratings (user_id, discipline) values (a, 'run'), (b, 'run'), (c, 'run'), (d, 'run'), (e, 'run'), (f, 'run'), (h, 'run'), (i, 'run'), (j, 'run');
  update public.athlete_ratings set rating = 300, league = 'collina', start_rating = 300, rated_races = 10, protection_left = 0 where user_id in (a, b, c, d, e);
  update public.athlete_ratings set rating = 330, league = 'collina', start_rating = 330, rated_races = 10, protection_left = 0 where user_id = f;
  update public.athlete_ratings set rating = 330, league = 'collina', start_rating = 330, rated_races = 4, protection_left = 0 where user_id = h;
  update public.athlete_ratings set rating = 330, league = 'passo', start_rating = 330, rated_races = 10, protection_left = 0 where user_id = i;
  update public.athlete_ratings set rating = 330, league = 'collina', start_rating = 330, rated_races = 6, protection_left = 0 where user_id = j;
  insert into public.athlete_progression (user_id, xp, level, events_completed)
  select u, 0, 1, 10 from unnest(array[a, b, c, d, e, f, h, i, j]) u;

  -- G dichiara 45' sui 10 km (450, Passo), poi corregge in 40' prima di correre (525, Cresta): il rating di partenza segue.
  insert into public.athlete_performance (user_id, run_distance_km, run_time_seconds) values (g, 10, 2700)
    on conflict (user_id) do update set run_distance_km = 10, run_time_seconds = 2700;
  insert into public.athlete_ratings (user_id, discipline) values (g, 'run');
  o := o || jsonb_build_object('05_G_dichiara_45', (select r.rating || ' · ' || r.league from public.athlete_ratings r where r.user_id = g));
  update public.athlete_performance set run_time_seconds = 2400 where user_id = g;
  o := o || jsonb_build_object('06_G_corregge_in_40', (select r.rating || ' · ' || r.league from public.athlete_ratings r where r.user_id = g));

  -- 2. R1 e R2, pubblicate in ordine (R2 un minuto dopo: nella prova tutto succede nello stesso istante).
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Prova 29 R1', 'run', now() - interval '3 days', 'published', 5000) returning id into r1;
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Prova 29 R2', 'run', now() - interval '1 day', 'published', 5000) returning id into r2;
  perform public.admin_set_event_waves(r1, '[{"leagues":["collina"]}]'::jsonb);
  perform public.admin_set_event_waves(r2, '[{"leagues":["collina","passo"]}]'::jsonb);
  perform public.admin_set_registration(r1, u, 'checked_in', 'collina') from unnest(array[a, b, c, d, e]) u;
  perform public.admin_set_registration(r2, u, 'checked_in', 'collina') from unnest(array[a, f, h, i, j]) u;
  perform public.admin_save_results(r1, jsonb_build_array(
    jsonb_build_object('user_id', a, 'status', 'finished', 'place', 1), jsonb_build_object('user_id', b, 'status', 'finished', 'place', 2),
    jsonb_build_object('user_id', c, 'status', 'finished', 'place', 3), jsonb_build_object('user_id', d, 'status', 'finished', 'place', 4),
    jsonb_build_object('user_id', e, 'status', 'finished', 'place', 5)));
  perform public.admin_publish_results(r1, false);
  o := o || jsonb_build_object(
    '07_R1', (select jsonb_agg(p.username || ' ' || rs.position_wave || '° · ' || rs.rating_before || '→' || rs.rating_after || ' · ' || rs.league_after || ' · ' || rs.xp_earned || ' XP' order by rs.position_wave)
      from public.results rs join public.athlete_profiles p on p.user_id = rs.user_id where rs.event_id = r1 and rs.state = 'published'),
    '08_XP_di_A_in_R1', (select string_agg((t->>'k') || ' ' || (t->>'xp'), ', ') from public.results rs, jsonb_array_elements(rs.details->'xp_lines') t where rs.event_id = r1 and rs.user_id = a),
    '09_R1_salva_la_versione', (select ev.rules_version = (rules->>'version')::int from public.events ev where ev.id = r1));
  perform public.admin_save_results(r2, jsonb_build_array(
    jsonb_build_object('user_id', a, 'status', 'finished', 'place', 1), jsonb_build_object('user_id', f, 'status', 'finished', 'place', 2),
    jsonb_build_object('user_id', h, 'status', 'finished', 'place', 3), jsonb_build_object('user_id', i, 'status', 'finished', 'place', 4),
    jsonb_build_object('user_id', j, 'status', 'finished', 'place', 5)));
  perform public.admin_publish_results(r2, false);
  perform set_config('role', 'postgres', true);
  update public.results set published_at = published_at + interval '1 minute' where event_id = r2;
  perform set_config('role', 'authenticated', true);
  perform set_config('role', 'postgres', true);   -- un admin legge dalle tabelle solo le proprie righe
  o := o || jsonb_build_object(
    '10_R2', (select jsonb_agg(p.username || ' ' || rs.rating_before || '→' || rs.rating_after || ' · ' || rs.league_after || ' · ' || rs.xp_earned || ' XP' order by rs.position_wave)
      from public.results rs join public.athlete_profiles p on p.user_id = rs.user_id where rs.event_id = r2 and rs.state = 'published'),
    '11_A_dopo_R2', (select r.rating || ' · ' || r.league || ' · protette ' || r.protection_left || ' · xp ' || pr.xp
      from public.athlete_ratings r join public.athlete_progression pr on pr.user_id = r.user_id where r.user_id = a and r.discipline = 'run'));
  perform set_config('role', 'authenticated', true);

  -- 3. Correzione di R1: A e C si scambiano. Prima gli errori.
  begin perform public.admin_save_results(r1, '[]'::jsonb); o := o || '{"12_salva_risultati_su_gara_pubblicata":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('12_salva_risultati_su_gara_pubblicata', sqlerrm); end;
  begin perform public.admin_publish_correction(r1); o := o || '{"13_pubblica_senza_correzione":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('13_pubblica_senza_correzione', sqlerrm); end;
  begin
    perform public.admin_save_correction(r1, jsonb_build_array(jsonb_build_object('user_id', a, 'status', 'finished', 'place', 1), jsonb_build_object('user_id', b, 'status', 'finished', 'place', 2)));
    o := o || '{"14_correzione_senza_tutti":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('14_correzione_senza_tutti', sqlerrm); end;
  begin
    perform public.admin_save_correction(r1, jsonb_build_array(jsonb_build_object('user_id', f, 'status', 'finished', 'place', 1)));
    o := o || '{"15_correzione_con_chi_non_era_in_gara":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('15_correzione_con_chi_non_era_in_gara', sqlerrm); end;
  -- Una correzione salvata e poi buttata: i risultati pubblicati restano.
  perform public.admin_save_correction(r1, jsonb_build_array(
    jsonb_build_object('user_id', a, 'status', 'dns'), jsonb_build_object('user_id', b, 'status', 'finished', 'place', 1),
    jsonb_build_object('user_id', c, 'status', 'finished', 'place', 2), jsonb_build_object('user_id', d, 'status', 'finished', 'place', 3),
    jsonb_build_object('user_id', e, 'status', 'finished', 'place', 4)));
  perform public.admin_discard_correction(r1);
  o := o || jsonb_build_object('16_dopo_averla_buttata', (select count(*) filter (where rs.state = 'preview') || ' in anteprima · ' || count(*) filter (where rs.state = 'published') || ' pubblicati'
    from public.results rs where rs.event_id = r1));

  perform public.admin_save_correction(r1, jsonb_build_array(
    jsonb_build_object('user_id', c, 'status', 'finished', 'place', 1), jsonb_build_object('user_id', b, 'status', 'finished', 'place', 2),
    jsonb_build_object('user_id', a, 'status', 'finished', 'place', 3), jsonb_build_object('user_id', d, 'status', 'finished', 'place', 4),
    jsonb_build_object('user_id', e, 'status', 'finished', 'place', 5)));
  o := o || jsonb_build_object('17_anteprima', (select jsonb_agg(p.username || ' ' || coalesce(v.old_place::text, '-') || '°→' || v.place || '° · ' || v.rating_before || '→' || v.rating_after
      || ' (prima →' || v.old_rating_after || ') · ' || v.old_xp || '→' || v.xp || ' XP · adesso ' || v.rating_now || '→' || v.rating_now_after || ' ' || v.league_now_after
      || case when v.later then ' · gare dopo' else '' end order by v.place)
    from public.admin_correction_preview(r1) v join public.athlete_profiles p on p.user_id = v.user_id));
  -- L'anteprima non cambia niente.
  perform set_config('role', 'postgres', true);   -- un admin legge dalle tabelle solo le proprie righe
  o := o || jsonb_build_object('18_A_durante_l_anteprima', (select r.rating || ' · ' || r.league from public.athlete_ratings r where r.user_id = a and r.discipline = 'run'));
  perform set_config('role', 'authenticated', true);
  x := public.admin_publish_correction(r1, '  Arrivi invertiti al traguardo  ')::text;
  perform set_config('role', 'postgres', true);   -- un admin legge dalle tabelle solo le proprie righe
  o := o || jsonb_build_object(
    '19_atleti_ricalcolati', x::int,
    '20_A_in_R1', (select x2.status || ' ' || x2.position_wave || '° · ' || x2.rating_before || '→' || x2.rating_after || ' · ' || x2.xp_earned || ' XP · versione ' || x2.version
      || ' · prima ' || (x2.details->'previous'->>'place') || '° ' || (x2.details->'previous'->>'xp') || ' XP · gare dopo ' || (x2.details->>'later_unchanged')
      from public.results x2 where x2.event_id = r1 and x2.user_id = a and x2.state = 'published'),
    '21_A_adesso', (select r.rating || ' · ' || r.league || ' · protette ' || r.protection_left || ' · gare con rating ' || r.rated_races || ' · xp ' || pr.xp || ' · Tappa ' || pr.level
      from public.athlete_ratings r join public.athlete_progression pr on pr.user_id = r.user_id where r.user_id = a and r.discipline = 'run'),
    '22_C_adesso', (select r.rating || ' · ' || r.league || ' · gare con rating ' || r.rated_races || ' · xp ' || pr.xp
      from public.athlete_ratings r join public.athlete_progression pr on pr.user_id = r.user_id where r.user_id = c and r.discipline = 'run'),
    '23_B_D_E_invariati', (select string_agg(r.rating::text || '/' || pr.xp, ' ' order by r.rating desc) from public.athlete_ratings r join public.athlete_progression pr on pr.user_id = r.user_id
      where r.user_id in (b, d, e) and r.discipline = 'run'),
    '24_R2_di_A_invariata', (select x2.position_wave || '° · ' || x2.rating_before || '→' || x2.rating_after || ' · ' || x2.xp_earned || ' XP · stato di prima salvato ' || (x2.details->'before'->>'rating')
      || ' / ' || (x2.details->'before'->>'xp') || ' XP' from public.results x2 where x2.event_id = r2 and x2.user_id = a),
    '25_storico_di_A', (select jsonb_agg(hh.reason || ' ' || hh.rating_before || '→' || hh.rating_after || coalesce(' · ' || hh.note, '') order by hh.id)
      from public.rating_history hh where hh.user_id = a and hh.event_id = r1),
    '26_registro', (select (lg.details->>'athletes') || ' atleti · cambiati ' || (lg.details->>'changed') || ' · con gare dopo ' || (lg.details->>'later_unchanged') || ' · nota ' || (lg.details->>'note')
      from public.activity_log lg where lg.action = 'results.correct' and lg.target_id = r1::text order by lg.id desc limit 1),
    '27_iscrizioni_e_anteprime', (select count(*) from public.results x2 where x2.event_id = r1 and x2.state = 'preview') || ' anteprime · '
      || (select string_agg(distinct rg.status, ',') from public.registrations rg where rg.event_id = r1));
  perform set_config('role', 'authenticated', true);
  begin perform public.admin_unpublish_results(r1); o := o || '{"28_annullare_R1":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('28_annullare_R1', sqlerrm); end;
  -- Annullare R2 riporta A allo stato di prima di R2, che contiene già la correzione di R1.
  perform public.admin_unpublish_results(r2);
  perform set_config('role', 'postgres', true);   -- un admin legge dalle tabelle solo le proprie righe
  o := o || jsonb_build_object('29_A_dopo_aver_annullato_R2', (select r.rating || ' · ' || r.league || ' · gare con rating ' || r.rated_races || ' · xp ' || pr.xp || ' · Tappa ' || pr.level
    from public.athlete_ratings r join public.athlete_progression pr on pr.user_id = r.user_id where r.user_id = a and r.discipline = 'run'));
  perform set_config('role', 'authenticated', true);

  -- 4. Inviti: K invita L, M invita N. M ha già avuto 3 gare gratis da inviti quest'anno.
  perform set_config('request.jwt.claims', json_build_object('sub', k, 'role', 'authenticated')::text, true);
  code_k := public.my_invite_code();
  perform set_config('request.jwt.claims', json_build_object('sub', m, 'role', 'authenticated')::text, true);
  code_m := public.my_invite_code();
  perform set_config('request.jwt.claims', json_build_object('sub', l, 'role', 'authenticated')::text, true);
  x := public.accept_invite(code_k)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', n, 'role', 'authenticated')::text, true);
  x := x || ' / ' || public.accept_invite(code_m)::text;
  perform set_config('role', 'postgres', true);
  insert into public.race_credits (user_id, source, kind, expires_at) select m, 'invite', 'free', now() + interval '12 months' from generate_series(1, 3);
  o := o || jsonb_build_object('30_inviti_accettati', x,
    '31_credito_di_L', (select string_agg(cr.source || ' · ' || cr.kind || ' · scade tra ' || round(extract(epoch from cr.expires_at - now()) / 86400 / 30.4) || ' mesi', ', ') from public.race_credits cr where cr.user_id = l));

  -- R3: G, L, N arrivano (3 classificati: il rating non si muove).
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Prova 29 R3', 'run', now() - interval '2 days', 'published', 5000) returning id into r3;
  perform public.admin_set_event_waves(r3, '[{"leagues":["collina"]}]'::jsonb);
  perform public.admin_set_registration(r3, u, 'checked_in', 'collina') from unnest(array[g, l, n]) u;
  perform public.admin_save_results(r3, jsonb_build_array(
    jsonb_build_object('user_id', l, 'status', 'finished', 'place', 1), jsonb_build_object('user_id', n, 'status', 'finished', 'place', 2),
    jsonb_build_object('user_id', g, 'status', 'finished', 'place', 3)));
  perform public.admin_publish_results(r3, false);
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '32_K_dopo_la_gara_di_L', (select count(*) from public.race_credits cr where cr.user_id = k and cr.source = 'invite' and cr.kind = 'free') || ' gare gratis · xp '
      || (select pr.xp from public.athlete_progression pr where pr.user_id = k),
    '33_M_dopo_la_gara_di_N', (select count(*) from public.race_credits cr where cr.user_id = m and cr.source = 'invite' and cr.kind = 'free') || ' gare gratis · xp '
      || (select pr.xp from public.athlete_progression pr where pr.user_id = m),
    '34_stato_degli_inviti', (select string_agg(iv.status, ', ') from public.invites iv where iv.invited_user_id in (l, n)),
    '35_registro_premi', (select jsonb_agg((lg.details->>'free_race') || ' · ' || (lg.details->>'xp') order by (lg.details->>'free_race')) from public.activity_log lg
      where lg.action = 'invite.reward' and lg.target_id in (k::text, m::text)));
  -- G ha corso R3 (senza rating): il tempo dichiarato non cambia più il rating di partenza.
  update public.athlete_performance set run_time_seconds = 3000 where user_id = g;
  o := o || jsonb_build_object('36_G_dopo_la_gara_cambia_il_tempo', (select r.rating || ' · ' || r.league || ' · gare con rating ' || r.rated_races from public.athlete_ratings r where r.user_id = g));
  -- Annullare e ripubblicare R3 non dà il premio una seconda volta.
  perform set_config('role', 'authenticated', true);
  perform public.admin_unpublish_results(r3);
  perform public.admin_publish_results(r3, false);
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('37_K_dopo_la_ripubblicazione', (select count(*) from public.race_credits cr where cr.user_id = k and cr.source = 'invite') || ' gare gratis · xp '
      || (select pr.xp from public.athlete_progression pr where pr.user_id = k) || ' · premi nel registro '
      || (select count(*) from public.activity_log lg where lg.action = 'invite.reward' and lg.target_id = k::text));

  -- 5. Partenze piccole unite (R5: Valle 2, Collina 6, Passo 3).
  perform set_config('role', 'authenticated', true);
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Prova 29 R5', 'run', now() + interval '10 days', 'published', 5000) returning id into r5;
  perform public.admin_set_event_waves(r5, '[{"leagues":["valle"]},{"leagues":["collina"]},{"leagues":["passo"],"starts_at":"2030-01-01T10:00:00Z"}]'::jsonb);
  perform public.admin_set_registration(r5, u, 'confirmed', 'valle') from unnest(array[a, b]) u;
  perform public.admin_set_registration(r5, u, 'confirmed', 'collina') from unnest(array[c, d, e, f, h, i]) u;
  perform public.admin_set_registration(r5, u, 'confirmed', 'passo') from unnest(array[j, g, k]) u;
  o := o || jsonb_build_object('38_unisci_Valle_in_Collina', public.admin_merge_starts(r5, 1, 2));
  o := o || jsonb_build_object(
    '39_partenze', (select jsonb_agg(w.number || ': ' || array_to_string(w.leagues, ',') || ' · ' || (select count(*) from public.registrations rg where rg.wave_id = w.id) order by w.number)
      from public.event_waves w where w.event_id = r5));
  o := o || jsonb_build_object('40_unisci_Passo_nella_prima', public.admin_merge_starts(r5, 2, 1));
  o := o || jsonb_build_object(
    '41_partenze', (select jsonb_agg(w.number || ': ' || array_to_string(w.leagues, ',') || ' · ' || (select count(*) from public.registrations rg where rg.wave_id = w.id) || ' · ' || coalesce(w.starts_at::text, 'senza orario') order by w.number)
      from public.event_waves w where w.event_id = r5));
  begin perform public.admin_merge_starts(r5, 1, 1); o := o || '{"42_unire_una_partenza_con_se_stessa":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('42_unire_una_partenza_con_se_stessa', sqlerrm); end;
  begin perform public.admin_merge_starts(r1, 1, 2); o := o || '{"43_unire_con_i_risultati":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('43_unire_con_i_risultati', sqlerrm); end;

  -- 6. Lista di controllo: una bozza senza posti né partenze non si pubblica.
  insert into public.events (title, discipline, starts_at, status) values ('Prova 29 R6', 'run', now() + interval '20 days', 'draft') returning id into r6;
  begin update public.events set status = 'published' where id = r6; o := o || '{"44_pubblica_senza_posti_ne_partenze":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('44_pubblica_senza_posti_ne_partenze', sqlerrm); end;
  update public.events set capacity = 30 where id = r6;
  begin update public.events set status = 'published' where id = r6; o := o || '{"45_pubblica_senza_partenze":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('45_pubblica_senza_partenze', sqlerrm); end;
  perform public.admin_set_event_waves(r6, '[{"leagues":["collina"]}]'::jsonb);
  update public.events set status = 'published' where id = r6;
  -- Con «data da definire», senza foto né briefing: si pubblica. Una gara già pubblicata si modifica come prima.
  insert into public.events (title, discipline, starts_at, status, date_tbd, capacity) values ('Prova 29 R7', 'run', now() + interval '60 days', 'draft', true, 20) returning id into r7;
  perform public.admin_set_event_waves(r7, '[{"leagues":["valle","collina"]}]'::jsonb);
  update public.events set status = 'published' where id = r7;
  update public.events set title = 'Prova 29 R5 bis' where id = r5;
  o := o || jsonb_build_object('46_pubblicate', (select string_agg(ev.title || ' ' || ev.status, ', ' order by ev.title) from public.events ev where ev.id in (r5, r6, r7)));

  -- 7. Gli atleti non chiamano le funzioni nuove dell'admin.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin perform public.admin_merge_starts(r5, 1, 2); o := o || '{"47_atleta_admin_merge_starts":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('47_atleta_admin_merge_starts', sqlerrm); end;
  begin perform public.admin_save_correction(r1, '[]'::jsonb); o := o || '{"48_atleta_admin_save_correction":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('48_atleta_admin_save_correction', sqlerrm); end;
  begin perform count(*) from public.admin_correction_preview(r1); o := o || '{"49_atleta_admin_correction_preview":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('49_atleta_admin_correction_preview', sqlerrm); end;
  begin perform public.admin_publish_correction(r1); o := o || '{"50_atleta_admin_publish_correction":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('50_atleta_admin_publish_correction', sqlerrm); end;
  begin perform public.admin_discard_correction(r1); o := o || '{"51_atleta_admin_discard_correction":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('51_atleta_admin_discard_correction', sqlerrm); end;
  begin perform public.peaq_correction_plan(r1); o := o || '{"52_atleta_funzione_interna":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('52_atleta_funzione_interna', sqlerrm); end;

  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('53_registro', (select jsonb_object_agg(s.action, s.n) from (
    select lg.action, count(*) as n from public.activity_log lg
    where lg.created_at = now() and lg.action in ('results.correct', 'results.correction_save', 'results.correction_discard', 'event.waves_merge', 'invite.reward') group by lg.action) s));
  raise exception 'ESITO %', o;
end $$;

-- Valori attesi (conto a mano; «v» è il numero della versione nuova, 4 se prima era attiva la 3):
--  01_versione_attiva                      4
--  02_numeri_nuovi                         "1 XP per punto, massimo 50 · retrocessione 50 · +5 nelle prime 5 · promozione +150 · K 60/120"
--  03_chiavi_nuove                         "blocco true · inviti {\"xp\": 100, \"credit_months\": 12, \"free_races_per_year\": 3} · unire sotto 5"
--  04_versione_di_prima                    "3 · 2 XP per punto, retrocessione 25"
--  05_G_dichiara_45                        "450 · passo"           (600 − 15 × (45 − 35))
--  06_G_corregge_in_40                     "525 · cresta"          (600 − 15 × 5)
--  07_R1  K 60, 5 classificati, tutti a 300: 15 punti per ogni avversario battuto in più del previsto (2 su 4).
--         XP: 100 arrivo + 25 (5 km) + podio 60/40/25 + 1 per punto (non più 2).
--         ["prova_a 1° · 300→330 · collina · 215 XP", "prova_b 2° · 300→315 · collina · 180 XP", "prova_c 3° · 300→300 · collina · 150 XP",
--          "prova_d 4° · 300→285 · collina · 125 XP", "prova_e 5° · 300→270 · collina · 125 XP"]
--  08_XP_di_A_in_R1                        "finished 100, km 25, podium 60, rating 30"
--  09_R1_salva_la_versione                 true
--  10_R2  tutti a 330. A promosso in Passo (+150 XP). H ha 4 gare con rating: +5 di benvenuto (e 5 XP). J ne ha 6: con la
--         versione 4 niente +5. I è in Passo, scende a 315: con il margine di 50 resta in Passo (con 25 sarebbe retrocesso).
--         ["prova_a 330→360 · passo · 365 XP", "prova_f 330→345 · collina · 180 XP", "prova_h 330→335 · collina · 155 XP",
--          "prova_i 330→315 · passo · 125 XP", "prova_j 330→300 · collina · 125 XP"]
--  11_A_dopo_R2                            "360 · passo · protette 3 · xp 580"
--  12_salva_risultati_su_gara_pubblicata   "already_published"
--  13_pubblica_senza_correzione            "no_correction"
--  14_correzione_senza_tutti               "missing_athletes"
--  15_correzione_con_chi_non_era_in_gara   "not_in_results"
--  16_dopo_averla_buttata                  "0 in anteprima · 5 pubblicati"
--  17_anteprima  C primo (+30), A terzo (0). A ha R2 dopo: adesso 360 + (0 − 30) = 330, resta in Passo (3 gare protette).
--         ["prova_c 3°→1° · 300→330 (prima →300) · 150→215 XP · adesso 300→330 collina",
--          "prova_b 2°→2° · 300→315 (prima →315) · 180→180 XP · adesso 315→315 collina",
--          "prova_a 1°→3° · 300→300 (prima →330) · 215→150 XP · adesso 360→330 passo · gare dopo",
--          "prova_d 4°→4° · 300→285 (prima →285) · 125→125 XP · adesso 285→285 collina",
--          "prova_e 5°→5° · 300→270 (prima →270) · 125→125 XP · adesso 270→270 collina"]
--  18_A_durante_l_anteprima                "360 · passo"
--  19_atleti_ricalcolati                   5
--  20_A_in_R1                              "finished 3° · 300→300 · 150 XP · versione 2 · prima 1° 215 XP · gare dopo true"
--  21_A_adesso                             "330 · passo · protette 3 · gare con rating 12 · xp 515 · Tappa 3"   (580 − 215 + 150; Tappa 3 da 450 XP)
--  22_C_adesso                             "330 · collina · gare con rating 11 · xp 215"
--  23_B_D_E_invariati                      "315/180 285/125 270/125"
--  24_R2_di_A_invariata                    "1° · 330→360 · 365 XP · stato di prima salvato 300 / 150 XP"
--  25_storico_di_A                         ["race 300→300", "correction 360→330 · Correzione di «Prova 29 R1»"]
--  26_registro                             "5 atleti · cambiati 2 · con gare dopo 1 · nota Arrivi invertiti al traguardo"
--  27_iscrizioni_e_anteprime               "0 anteprime · finished"
--  28_annullare_R1                         "later_results"
--  29_A_dopo_aver_annullato_R2             "300 · collina · gare con rating 11 · xp 150 · Tappa 1"   (come se avesse corso solo R1 corretta)
--  30_inviti_accettati                     "true / true"
--  31_credito_di_L                         "invited_first_race · half_price · scade tra 12 mesi"
--  32_K_dopo_la_gara_di_L                  "1 gare gratis · xp 100"
--  33_M_dopo_la_gara_di_N                  "3 gare gratis · xp 100"     (già 3 nell'anno: solo gli XP)
--  34_stato_degli_inviti                   "credited, credited"
--  35_registro_premi                       ["false · 100", "true · 100"]
--  36_G_dopo_la_gara_cambia_il_tempo       "525 · cresta · gare con rating 0"   (con 50' sarebbe 375: bloccato)
--  37_K_dopo_la_ripubblicazione            "1 gare gratis · xp 100 · premi nel registro 1"
--  38_unisci_Valle_in_Collina              2
--  39_partenze                             ["1: valle,collina · 8", "2: passo · 3"]
--  40_unisci_Passo_nella_prima             3
--  41_partenze                             ["1: valle,collina,passo · 11 · senza orario"]
--  42_unire_una_partenza_con_se_stessa     "invalid"
--  43_unire_con_i_risultati                "has_results"
--  44_pubblica_senza_posti_ne_partenze     "publish_incomplete: places,starts"
--  45_pubblica_senza_partenze              "publish_incomplete: starts"
--  46_pubblicate                           "Prova 29 R5 bis published, Prova 29 R6 published, Prova 29 R7 published"
--  47_… 51_atleta_admin_…                  "forbidden" (tutte e cinque)
--  52_atleta_funzione_interna              "permission denied for function peaq_correction_plan"
--  53_registro                             {"invite.reward": 2, "results.correct": 1, "event.waves_merge": 2, "results.correction_save": 2, "results.correction_discard": 1}
-- Note: 21 «gare con rating 12»: 10 + R1 + R2 (la correzione non cambia se R1 muove il rating). 29: lo stato di prima di R2
--       salvato in R2 aveva preso la differenza della correzione (300 invece di 330, 150 XP invece di 215).
--       31: «12 mesi» arrotondato (la durata esatta dipende dai mesi).
--       Le più delicate: 17, 21, 24 e 29 (la correzione con una gara dopo).
