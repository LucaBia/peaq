-- PROVA A SECCO del blocco 11 (sistema di punteggio). Crea atleti e gare finti, prova tutto, poi solleva un errore apposta:
-- l'errore annulla ogni cosa e il risultato si legge nel testo dell'errore («ESITO {...}»).
-- Si può eseguire da sola (dopo il blocco 11) oppure in coda al blocco 11 senza il suo «commit» finale.
-- I numeri attesi della gara A sono quelli del foglio «PEAQ · Kit gara pilota» (foglio Calcolo, stesse formule del motore):
-- 23 classificati, tutti a 300, prima gara per tutti.
do $$
declare
  adm uuid; o jsonb := '{}'::jsonb; u uuid; i integer; rules jsonb;
  a uuid[] := '{}'; b uuid[] := '{}'; c uuid[] := '{}'; d uuid[] := '{}'; s uuid[] := '{}';
  ev_a uuid; ev_b uuid; ev_c uuid; ev_d uuid; w_valle uuid; w_collina uuid; got jsonb; n integer;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  rules := public.peaq_rules();
  o := o || jsonb_build_object('00_regole_versione', rules->>'version',
    '00_giometto_dopo', (select json_agg(json_build_object('sport', discipline, 'rating', rating, 'lega', league, 'partenza', start_rating) order by discipline) from public.athlete_ratings where user_id = adm));

  -- ── 1. Rating di partenza, come nella registrazione: prima nasce la riga dello sport, poi arriva il tempo dichiarato.
  for i in 1..4 loop
    u := gen_random_uuid(); s := s || u;
    insert into auth.users (id, email) values (u, 'prova-s' || i || '@peaq.invalid');
    insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
    values (u, 'start_0' || i, 'IT', 'it-padova', 'both', 9500 + i, now());
    insert into public.athlete_ratings (user_id, discipline) values (u, 'run'), (u, 'bike');
  end loop;
  o := o || jsonb_build_object('01_chi_salta', (select json_agg(json_build_object('r', rating, 'l', league, 'p', start_rating)) from public.athlete_ratings where user_id = s[1]));
  insert into public.athlete_performance (user_id, run_distance_km, run_time_seconds) values (s[2], 10, 48 * 60);          -- 10 km in 48' -> 405
  o := o || jsonb_build_object('02_corsa_10km_48min', (select rating || ' ' || league from public.athlete_ratings where user_id = s[2] and discipline = 'run'));
  insert into public.athlete_performance (user_id, bike_wkg) values (s[3], 3.2);                                          -- 3,2 W/kg -> 366
  insert into public.athlete_performance (user_id, run_distance_km, run_time_seconds, bike_wkg) values (s[4], 5, 25 * 60, 4.6);  -- 5 km in 25' -> 343; 4,6 W/kg -> 600 (tetto)
  update public.athlete_performance set run_time_seconds = 30 * 60, run_distance_km = 10 where user_id = s[2];             -- corregge: 10 km in 30' -> 600 (tetto)
  o := o || jsonb_build_object(
    '02_corsa_10km_30min', (select rating from public.athlete_ratings where user_id = s[2] and discipline = 'run'),
    '02_stesso_atleta_bici_senza_dato', (select rating from public.athlete_ratings where user_id = s[2] and discipline = 'bike'),
    '03_bici_3_2', (select rating || ' ' || league from public.athlete_ratings where user_id = s[3] and discipline = 'bike'),
    '04_corsa_5km_25min', (select rating || ' ' || league from public.athlete_ratings where user_id = s[4] and discipline = 'run'),
    '04_bici_4_6', (select rating || ' ' || league from public.athlete_ratings where user_id = s[4] and discipline = 'bike'));

  -- ── 2. Gara A: i numeri del foglio. 23 atleti a 300, eliminazione, un solo gruppo.
  for i in 1..23 loop
    u := gen_random_uuid(); a := a || u;
    insert into auth.users (id, email) values (u, 'prova-a' || i || '@peaq.invalid');
    insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
    values (u, 'kit_' || lpad(i::text, 2, '0'), 'IT', 'it-padova', 'run', 9100 + i, now());
    insert into public.athlete_ratings (user_id, discipline, rating, league, start_rating) values (u, 'run', 300, 'collina', 300);
  end loop;
  insert into public.events (title, discipline, starts_at, capacity, status, format, lap_m)
  values ('Gara A di prova', 'run', now() - interval '1 day', 40, 'published', 'elimination', 670) returning id into ev_a;
  insert into public.registrations (event_id, user_id, status, source) select ev_a, x, 'checked_in', 'admin' from unnest(a) x;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a[1], 'role', 'authenticated')::text, true);
  begin perform public.admin_save_results(ev_a, '[]'::jsonb); o := o || '{"10_atleta_salva_risultati":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('10_atleta_salva_risultati', sqlerrm); end;
  begin perform public.admin_publish_results(ev_a); o := o || '{"10_atleta_pubblica":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('10_atleta_pubblica', sqlerrm); end;
  begin perform public.admin_results(ev_a); o := o || '{"10_atleta_legge_anteprima":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('10_atleta_legge_anteprima', sqlerrm); end;
  begin perform public.peaq_compute_event(ev_a, false); o := o || '{"10_atleta_funzione_interna":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('10_atleta_funzione_interna', left(sqlerrm, 30)); end;
  begin update public.athlete_ratings set rating = 999 where user_id = a[1]; get diagnostics n = row_count; o := o || jsonb_build_object('10_atleta_si_cambia_il_rating', n || ' righe'); exception when others then o := o || jsonb_build_object('10_atleta_si_cambia_il_rating', left(sqlerrm, 30)); end;

  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin perform public.admin_publish_results(ev_a); o := o || '{"11_pubblica_senza_risultati":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('11_pubblica_senza_risultati', sqlerrm); end;
  -- 1° e 2° con il posto dato a mano (finale); gli altri con il giro di uscita, tre per giro. I km sono quelli del foglio.
  perform public.admin_save_results(ev_a, (
    select jsonb_agg(jsonb_build_object('user_id', a[x.i], 'status', 'finished', 'place', x.place, 'eliminated_lap', x.lap, 'km', x.km))
    from (values (1, 1, null, 7.37), (2, 2, null, 7.37), (3, null, 7, 6.7), (4, null, 7, 6.7), (5, null, 7, 6.7), (6, null, 6, 6.03), (7, null, 6, 6.03), (8, null, 6, 6.03),
      (9, null, 5, 5.36), (10, null, 5, 5.36), (11, null, 5, 5.36), (12, null, 4, 4.69), (13, null, 4, 4.69), (14, null, 4, 4.69), (15, null, 3, 4.02), (16, null, 3, 4.02), (17, null, 3, 4.02),
      (18, null, 2, 2.68), (19, null, 2, 2.68), (20, null, 2, 2.68), (21, null, 1, 1.34), (22, null, 1, 1.34), (23, null, 1, 1.34)) as x(i, place, lap, km)));
  select jsonb_object_agg(r.username, jsonb_build_array(r.place, r.rating_before, r.rating_after, r.league_after, r.promoted, r.xp, r.stage_after)) into got
  from public.admin_results(ev_a) r where r.username in ('kit_01', 'kit_02', 'kit_03', 'kit_06', 'kit_18');
  o := o || jsonb_build_object('12_anteprima_come_il_foglio', got = '{
    "kit_01": [1, 300, 365, "passo", true, 547, 3],
    "kit_02": [2, 300, 360, "passo", true, 527, 3],
    "kit_03": [3, 300, 349, "collina", false, 357, 2],
    "kit_06": [6, 300, 332, "collina", false, 294, 2],
    "kit_18": [18, 300, 267, "collina", false, 213, 2]}'::jsonb, '12_anteprima', got);
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('13_anteprima_non_scrive', (select rating from public.athlete_ratings where user_id = a[1] and discipline = 'run'));
  perform set_config('role', 'authenticated', true);

  o := o || jsonb_build_object('14_pubblicati', public.admin_publish_results(ev_a));
  begin perform public.admin_publish_results(ev_a); o := o || '{"15_pubblica_due_volte":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('15_pubblica_due_volte', sqlerrm); end;
  begin perform public.admin_save_results(ev_a, '[]'::jsonb); o := o || '{"15_salva_dopo_pubblicazione":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('15_salva_dopo_pubblicazione', sqlerrm); end;
  o := o || jsonb_build_object('16_admin_legge_pubblicato', (select jsonb_build_array(r.place, r.rating_after, r.league_after, r.xp, r.published, r.registration_status) from public.admin_results(ev_a) r where r.username = 'kit_01'));

  -- L'atleta legge i suoi risultati e la notifica.
  perform set_config('request.jwt.claims', json_build_object('sub', a[1], 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '17_atleta_rating', (select jsonb_build_array(rating, league, rated_races, protection_left, provisional, placement_races_completed) from public.athlete_ratings where user_id = a[1]),
    '17_atleta_tappa', (select jsonb_build_array(xp, level, events_completed) from public.athlete_progression where user_id = a[1]),
    '17_atleta_storico', (select jsonb_build_array(rating_before, rating_after) from public.rating_history where user_id = a[1]),
    '17_atleta_risultato', (select jsonb_build_array(status, position_wave, xp_earned, km) from public.results where user_id = a[1] and state = 'published'),
    '17_atleta_notifica', (select jsonb_build_array(kind, event_title, unread) from public.my_notifications() limit 1));

  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '18_storico_righe', (select count(*) from public.rating_history where event_id = ev_a),
    '18_gara_versione_regole', (select rules_version from public.events where id = ev_a),
    '18_xp_righe_del_primo', (select details->'xp_lines' from public.results where user_id = a[1] and event_id = ev_a));

  -- ── 3. Annulla la pubblicazione: tutto torna come prima.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('20_annullati', public.admin_unpublish_results(ev_a));
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '21_dopo_annullo_rating', (select jsonb_build_array(rating, league, rated_races, protection_left, start_rating) from public.athlete_ratings where user_id = a[1]),
    '21_dopo_annullo_tappa', (select jsonb_build_array(xp, level, events_completed) from public.athlete_progression where user_id = a[1]),
    '21_dopo_annullo_resti', jsonb_build_array((select count(*) from public.rating_history where event_id = ev_a), (select count(*) from public.notifications where event_id = ev_a),
      (select count(*) from public.results where event_id = ev_a and state = 'published'), (select status from public.registrations where event_id = ev_a and user_id = a[1]),
      (select position_wave from public.results where event_id = ev_a and user_id = a[3])));

  -- ── 4. Gara B: partenze per lega con scelta, ritirato, assente, gruppo piccolo, rating di partenza dalla lega scelta.
  for i in 1..9 loop
    u := gen_random_uuid(); b := b || u;
    insert into auth.users (id, email) values (u, 'prova-b' || i || '@peaq.invalid');
    insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
    values (u, 'lega_' || lpad(i::text, 2, '0'), 'IT', 'it-padova', 'run', 9200 + i, now());
    insert into public.athlete_ratings (user_id, discipline) values (u, 'run');   -- come nella registrazione: 250
  end loop;
  insert into public.events (title, discipline, starts_at, capacity, status, format, lap_m, signup_mode, invite_only)
  values ('Gara B di prova', 'run', now() - interval '1 day', 40, 'published', 'elimination', 700, 'choose_league', true) returning id into ev_b;
  insert into public.event_waves (event_id, number, leagues, published_at) values (ev_b, 1, array['valle'], now()) returning id into w_valle;
  insert into public.event_waves (event_id, number, leagues, published_at) values (ev_b, 2, array['collina'], now()) returning id into w_collina;
  insert into public.registrations (event_id, user_id, status, source, league_snapshot, wave_id)
  select ev_b, b[x], 'checked_in', 'app', case when x <= 5 then 'valle' else 'collina' end, case when x <= 5 then w_valle else w_collina end from generate_series(1, 9) x;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  -- Valle: podio 1-2-3, uno fuori al 1° giro, uno ritirato dopo 1 giro. Collina: tre arrivati (gruppo sotto i 5) e un assente.
  perform public.admin_save_results(ev_b, jsonb_build_array(
    jsonb_build_object('user_id', b[1], 'status', 'finished', 'place', 1), jsonb_build_object('user_id', b[2], 'status', 'finished', 'place', 2),
    jsonb_build_object('user_id', b[3], 'status', 'finished', 'place', 3), jsonb_build_object('user_id', b[4], 'status', 'finished', 'eliminated_lap', 1),
    jsonb_build_object('user_id', b[5], 'status', 'dnf', 'eliminated_lap', 1),
    jsonb_build_object('user_id', b[6], 'status', 'finished', 'place', 1), jsonb_build_object('user_id', b[7], 'status', 'finished', 'place', 2),
    jsonb_build_object('user_id', b[8], 'status', 'finished', 'place', 3), jsonb_build_object('user_id', b[9], 'status', 'dns')));
  o := o || jsonb_build_object(
    '30_senza_lega_scelta', (select jsonb_agg(jsonb_build_array(r.username, r.rating_before, r.rating_after) order by r.username) from public.admin_results(ev_b, false) r where r.username in ('lega_01', 'lega_05')),
    '31_con_lega_scelta', (select jsonb_object_agg(r.username, jsonb_build_array(r.place, r.km, r.rated, r.rating_before, r.rating_after, r.league_after, r.promoted, r.xp)) from public.admin_results(ev_b, true) r));
  perform public.admin_publish_results(ev_b, true);
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '32_vincitore_valle', (select jsonb_build_array(rating, league, start_rating, rated_races, protection_left) from public.athlete_ratings where user_id = b[1]),
    '32_ritirato', (select jsonb_build_array(r.rating, r.league, r.rated_races, p.xp, p.events_completed, g.status) from public.athlete_ratings r join public.athlete_progression p on p.user_id = r.user_id join public.registrations g on g.user_id = r.user_id and g.event_id = ev_b where r.user_id = b[5]),
    '32_gruppo_piccolo', (select jsonb_build_array(r.rating, r.rated_races, p.xp, (select count(*) from public.rating_history h where h.user_id = b[6])) from public.athlete_ratings r join public.athlete_progression p on p.user_id = r.user_id where r.user_id = b[6]),
    '32_assente', (select jsonb_build_array(r.rating, (select count(*) from public.athlete_progression p where p.user_id = b[9]), g.status, (select count(*) from public.notifications x where x.user_id = b[9])) from public.athlete_ratings r join public.registrations g on g.user_id = r.user_id and g.event_id = ev_b where r.user_id = b[9]));

  -- ── 5. Gara C: il pavimento. Un atleta a 400 con partenza 480 (pavimento 380) arriva ultimo contro quattro a 200.
  for i in 1..5 loop
    u := gen_random_uuid(); c := c || u;
    insert into auth.users (id, email) values (u, 'prova-c' || i || '@peaq.invalid');
    insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
    values (u, 'pav_' || lpad(i::text, 2, '0'), 'IT', 'it-padova', 'run', 9300 + i, now());
    insert into public.athlete_ratings (user_id, discipline, rating, league, start_rating, rated_races)
    values (u, 'run', case when i = 5 then 400 else 200 end, case when i = 5 then 'passo' else 'collina' end, case when i = 5 then 480 else 200 end, case when i = 5 then 5 else 20 end);
  end loop;
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Gara C di prova', 'run', now() - interval '1 day', 'published', 5000) returning id into ev_c;
  insert into public.registrations (event_id, user_id, status, source) select ev_c, x, 'checked_in', 'admin' from unnest(c) x;
  perform set_config('role', 'authenticated', true);
  perform public.admin_save_results(ev_c, (select jsonb_agg(jsonb_build_object('user_id', c[x], 'status', 'finished', 'place', x)) from generate_series(1, 5) x));
  o := o || jsonb_build_object('40_pavimento', (select jsonb_build_array(r.rating_before, r.rating_after, r.league_after, r.km, r.xp) from public.admin_results(ev_c) r where r.username = 'pav_05'),
    '40_vincitore_dopo_20_gare', (select jsonb_build_array(r.rating_before, r.rating_after, r.xp) from public.admin_results(ev_c) r where r.username = 'pav_01'));

  -- ── 6. Gara D: margine di retrocessione e gare protette. Tutti in Collina; nessun punto di benvenuto (più di 10 gare).
  perform set_config('role', 'postgres', true);
  for i in 1..5 loop
    u := gen_random_uuid(); d := d || u;
    insert into auth.users (id, email) values (u, 'prova-d' || i || '@peaq.invalid');
    insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
    values (u, 'retro_' || lpad(i::text, 2, '0'), 'IT', 'it-padova', 'run', 9400 + i, now());
    insert into public.athlete_ratings (user_id, discipline, rating, league, start_rating, rated_races, protection_left)
    values (u, 'run', case i when 4 then 180 when 5 then 204 else 205 end, 'collina', 250, 12, case when i = 4 then 2 else 0 end);
  end loop;
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Gara D di prova', 'run', now() - interval '1 day', 'published', 5000) returning id into ev_d;
  insert into public.registrations (event_id, user_id, status, source) select ev_d, x, 'checked_in', 'admin' from unnest(d) x;
  perform set_config('role', 'authenticated', true);
  perform public.admin_save_results(ev_d, (select jsonb_agg(jsonb_build_object('user_id', d[x], 'status', 'finished', 'place', x)) from generate_series(1, 5) x));
  perform public.admin_publish_results(ev_d);
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('50_primo', (select jsonb_build_array(rating, league, protection_left) from public.athlete_ratings where user_id = d[1]),
    '51_protetto_resta', (select jsonb_build_array(rating, league, protection_left) from public.athlete_ratings where user_id = d[4]),
    '52_retrocesso', (select jsonb_build_array(rating, league, protection_left) from public.athlete_ratings where user_id = d[5]));

  -- ── 7. Annullare una gara quando c'è già una gara successiva pubblicata per gli stessi atleti: rifiutato.
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Gara E di prova', 'run', now(), 'published', 5000) returning id into ev_a;
  insert into public.registrations (event_id, user_id, status, source) select ev_a, x, 'checked_in', 'admin' from unnest(d) x;
  update public.results set published_at = now() - interval '1 hour' where event_id = ev_d;
  perform set_config('role', 'authenticated', true);
  perform public.admin_save_results(ev_a, (select jsonb_agg(jsonb_build_object('user_id', d[x], 'status', 'finished', 'place', 6 - x)) from generate_series(1, 5) x));
  perform public.admin_publish_results(ev_a);
  begin perform public.admin_unpublish_results(ev_d); o := o || '{"60_annulla_con_gara_successiva":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('60_annulla_con_gara_successiva', sqlerrm); end;
  o := o || jsonb_build_object('61_annulla_la_successiva', public.admin_unpublish_results(ev_a), '62_poi_la_prima', public.admin_unpublish_results(ev_d));
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('63_tornato_come_prima', (select jsonb_build_array(rating, league, rated_races, protection_left) from public.athlete_ratings where user_id = d[4]));

  -- ── 8. Visitatore senza accesso.
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
  begin perform public.admin_results(ev_d); o := o || '{"70_visitatore":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('70_visitatore', left(sqlerrm, 30)); end;
  begin select count(*) into n from public.game_rules; o := o || jsonb_build_object('71_visitatore_regole', n); exception when others then o := o || jsonb_build_object('71_visitatore_regole', left(sqlerrm, 30)); end;
  perform set_config('role', 'postgres', true);
  raise exception 'ESITO %', o;
end $$;
