-- PROVA A SECCO del blocco 26 (uscite di club, prossima gara insieme, «Il mio club» nella classifica della gara).
-- Atleti, club e gare finti; alla fine un errore apposta annulla tutto («ESITO {...}»). Valori attesi in fondo al file.
-- Da sola (dopo i blocchi 22 e 26) o in coda al blocco 26 senza «commit».
-- I club finti stanno a Zagabria, dove non ci sono club veri.
-- A capitano del club Uno (corsa, aperto) con B (vice) e C; D capitano del club Due (corsa, su richiesta); H non è in nessun club.
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); d uuid := gen_random_uuid();
  h uuid := gen_random_uuid();
  k1 uuid; k2 uuid; o1 uuid; o2 uuid; o3 uuid; ev uuid; ev2 uuid; ev3 uuid; j jsonb; n integer := 0; x text;
  o jsonb := '{}'::jsonb; city text := 'hr-zagreb'; t1 timestamptz := date_trunc('minute', now()) + interval '2 days';
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid'), (b, 'prova-b@peaq.invalid'), (c, 'prova-c@peaq.invalid'), (d, 'prova-d@peaq.invalid'), (h, 'prova-h@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', city, 'run', 9001, now()), (b, 'prova_b', 'IT', city, 'run', 9002, now()), (c, 'prova_c', 'IT', city, 'run', 9003, now()),
         (d, 'prova_d', 'IT', city, 'run', 9004, now()), (h, 'prova_h', 'IT', city, 'run', 9008, now());
  insert into public.athlete_ratings (user_id, discipline) values (a, 'run'), (b, 'run'), (c, 'run'), (d, 'run') on conflict do nothing;
  update public.athlete_ratings set rating = 600, league = 'cresta' where user_id = a and discipline = 'run';
  update public.athlete_ratings set rating = 400, league = 'passo' where user_id = c and discipline = 'run';

  -- Club Uno (A, poi B vice e C) e club Due (D).
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  k1 := public.create_club('Prova Uscite Uno', city, 'run', 'open', 'blue');
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.join_club(k1);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform public.join_club(k1);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.set_club_role(b, 'vice');
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  k2 := public.create_club('Prova Uscite Due', city, 'run', 'request', 'green');

  -- 1. Creare: solo capitano e vice; i campi vengono controllati.
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  begin perform public.create_club_outing('Corsa di C', t1, 'Parco'); o := o || '{"01_crea_un_membro":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('01_crea_un_membro', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o1 := public.create_club_outing('  Corsa   di gruppo ', t1, ' Parco Maksimir, ingresso ', ' 8 km · passo tranquillo ');
  o := o || jsonb_build_object('02_creata', (select title || ' · ' || meeting_point || ' · ' || details || ' · ' || sport || ' · ' || status from public.club_outings where id = o1));
  begin perform public.create_club_outing('Nel passato', now() - interval '1 hour', 'Parco'); o := o || '{"03_nel_passato":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('03_nel_passato', sqlerrm); end;
  begin perform public.create_club_outing('Troppo lontana', now() + interval '91 days', 'Parco'); o := o || '{"04_tra_91_giorni":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('04_tra_91_giorni', sqlerrm); end;
  begin perform public.create_club_outing('Giro sbagliato', t1, 'Parco', null, null, 'https://www.strava.com/routes/1'); o := o || '{"05_link_non_komoot":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('05_link_non_komoot', sqlerrm); end;
  begin perform public.create_club_outing('Senza ritrovo', t1, '  '); o := o || '{"06_senza_ritrovo":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('06_senza_ritrovo', sqlerrm); end;
  begin perform public.create_club_outing('In bici', t1, 'Parco', null, 'bike'); o := o || '{"07_bici_in_un_club_di_corsa":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('07_bici_in_un_club_di_corsa', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  o2 := public.create_club_outing('Uscita del vice', t1 + interval '1 day', 'Ponte della Libertà', null, null, 'https://www.komoot.com/it-it/tour/123456');
  o := o || jsonb_build_object('08_creata_dal_vice', (select sport || ' · ' || route_url from public.club_outings where id = o2));

  -- 2. «Ci sono»: i membri sì, chi è fuori no. Due volte di fila non conta doppio.
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform public.set_outing_going(o1, true);
  perform public.set_outing_going(o1, true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.set_outing_going(o1, true);
  perform set_config('request.jwt.claims', json_build_object('sub', h, 'role', 'authenticated')::text, true);
  begin perform public.set_outing_going(o1, true); o := o || '{"09_ci_sono_da_fuori":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('09_ci_sono_da_fuori', sqlerrm); end;
  o := o || jsonb_build_object('10_da_fuori_elenco', (select count(*) from public.club_outing_list(k1)), '11_da_fuori_pagina', public.club_outing_detail(o1),
    '12_da_fuori_tabella', (select count(*) from public.club_outings where club_id = k1), '13_da_fuori_partecipanti', (select count(*) from public.club_outing_participants where outing_id = o1));
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  begin perform public.cancel_club_outing(o1); o := o || '{"14_annulla_il_capitano_di_un_altro_club":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('14_annulla_il_capitano_di_un_altro_club', sqlerrm); end;

  -- 3. Cosa vede un membro: l'elenco, e chi partecipa (B ha il profilo non pubblico: C non lo vede, il capitano sì).
  perform set_config('role', 'postgres', true);
  insert into public.athlete_settings (user_id, public_profile) values (b, false) on conflict (user_id) do update set public_profile = false;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('15_elenco_visto_da_C', (select jsonb_agg(jsonb_build_array(l.title, l.going, l.me_going, l.can_manage) order by l.starts_at) from public.club_outing_list(k1) l));
  j := public.club_outing_detail(o1);
  o := o || jsonb_build_object('16_pagina_vista_da_C', jsonb_build_array(j->'going', j->'me_going', j->'can_manage', j->'open', j->'created_by', j->'my_role'),
    '17_partecipanti_visti_da_C', (select jsonb_agg(jsonb_build_array(p->>'username', p->>'league', (p->>'rating')::int)) from jsonb_array_elements(j->'participants') p),
    '18_tabella_letta_da_un_membro', (select count(*) from public.club_outings where club_id = k1));
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  j := public.club_outing_detail(o1);
  o := o || jsonb_build_object('19_partecipanti_visti_dal_capitano', (select jsonb_agg(p->>'username' order by p->>'username') from jsonb_array_elements(j->'participants') p), '20_capitano_gestisce', j->'can_manage');

  -- 4. Modificare e annullare.
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  begin perform public.update_club_outing(o1, 'Cambio di C', t1, 'Parco'); o := o || '{"21_modifica_un_membro":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('21_modifica_un_membro', sqlerrm); end;
  perform public.set_outing_going(o1, false);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.update_club_outing(o1, 'Corsa del giovedì', t1 + interval '1 hour', 'Parco Maksimir', null);
  o := o || jsonb_build_object('22_dopo_la_modifica', (select title || ' · ' || coalesce(details, 'senza dettagli') || ' · ' || (starts_at - t1)::text from public.club_outings where id = o1),
    '23_dopo_che_C_lo_ha_tolto', (public.club_outing_detail(o1))->'going');
  perform public.cancel_club_outing(o2);
  o := o || jsonb_build_object('24_annullata', (select status || ' · ' || (cancelled_at is not null)::text from public.club_outings where id = o2));
  begin perform public.update_club_outing(o2, 'Di nuovo', t1, 'Parco'); o := o || '{"25_modifica_annullata":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('25_modifica_annullata', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  begin perform public.set_outing_going(o2, true); o := o || '{"26_ci_sono_ad_annullata":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('26_ci_sono_ad_annullata', sqlerrm); end;
  o := o || jsonb_build_object('27_annullata_ancora_in_elenco', (select l.status from public.club_outing_list(k1) l where l.id = o2));

  -- 5. Un'uscita già cominciata non si cambia più; chi apre la pagina la vede ancora.
  perform set_config('role', 'postgres', true);
  update public.club_outings set starts_at = now() - interval '1 hour' where id = o1;
  perform set_config('role', 'authenticated', true);
  begin perform public.set_outing_going(o1, true); o := o || '{"28_ci_sono_a_uscita_cominciata":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('28_ci_sono_a_uscita_cominciata', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin perform public.cancel_club_outing(o1); o := o || '{"29_annulla_uscita_cominciata":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('29_annulla_uscita_cominciata', sqlerrm); end;
  o := o || jsonb_build_object('30_pagina_dopo_l_inizio', jsonb_build_array((public.club_outing_detail(o1))->'open', (public.club_outing_detail(o1))->'can_manage'));

  -- 6. Al massimo 10 uscite in programma: o1 è cominciata e o2 annullata, quindi se ne creano 10 e l'undicesima no.
  loop
    begin
      perform public.create_club_outing('Uscita ' || (n + 1), t1 + make_interval(days => n + 2), 'Parco');
      n := n + 1;
    exception when others then x := sqlerrm; exit;
    end;
    exit when n > 20;
  end loop;
  o := o || jsonb_build_object('31_create_prima_del_limite', n, '32_errore_al_limite', x);

  -- 7. Prossima gara insieme: la prima gara futura con almeno 2 membri iscritti.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Prova 26 solo A', 'run', now() + interval '3 days', 'published', 5000) returning id into ev3;
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Prova 26 insieme', 'run', now() + interval '5 days', 'published', 5000) returning id into ev2;
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Prova 26 fatta', 'run', now() - interval '10 days', 'published', 5000) returning id into ev;
  perform set_config('role', 'postgres', true);
  insert into public.registrations (event_id, user_id, status, source) values (ev3, a, 'confirmed', 'admin'), (ev2, a, 'confirmed', 'admin'), (ev2, b, 'pending_payment', 'admin'), (ev2, d, 'confirmed', 'admin');
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  j := public.club_next_race(k1);
  o := o || jsonb_build_object('33_prossima_gara_vista_da_C', jsonb_build_array(j->>'title', j->'members', j->'me_in'));
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('34_vista_da_A', (public.club_next_race(k1))->'me_in');
  perform set_config('request.jwt.claims', json_build_object('sub', h, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('35_da_fuori_club_aperto', (public.club_next_race(k1))->'members', '36_da_fuori_club_su_richiesta', public.club_next_race(k2));

  -- 8. Classifica della gara · il mio club. A e B entrati «30 giorni fa», C dopo la gara. B ha il profilo non pubblico.
  perform set_config('role', 'postgres', true);
  update public.club_members set joined_at = now() - interval '30 days' where user_id in (a, b);
  insert into public.results (event_id, user_id, discipline, status, position_wave, state, published_at) values
    (ev, a, 'run', 'finished', 1, 'published', now()),   -- conta per il club
    (ev, b, 'run', 'finished', 2, 'published', now()),   -- conta, ma C non lo vede
    (ev, c, 'run', 'dnf', null, 'published', now()),     -- ritirato: in gara, non dà punti
    (ev, d, 'run', 'finished', 3, 'published', now());   -- un altro club
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  j := public.event_my_club(ev);
  o := o || jsonb_build_object('37_il_mio_club_visto_da_C', jsonb_build_array(j->>'name', j->'members', j->'in_race', j->'counted', j->'finish_points'),
    -- I nomi si leggono da postgres più sotto: un atleta legge dalla tabella solo il proprio profilo.
    '38_atleti_del_club_visibili_a_C', j->'user_ids',
    '39_classifica_vista_da_C', (select jsonb_agg(r.username order by r.username) from public.event_ranking(ev) r));
  perform set_config('request.jwt.claims', json_build_object('sub', h, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('40_senza_club', public.event_my_club(ev));
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('41_club_Due_visto_da_D', (select jsonb_build_array(j2->'in_race', j2->'counted') from (select public.event_my_club(ev) as j2) s));

  -- 9. Chi esce dal club non conta più tra chi partecipa e non vede più le uscite.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.leave_club();
  o := o || jsonb_build_object('42_B_fuori_dal_club', (select count(*) from public.club_outing_list(k1)));
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('43_partecipanti_dopo_l_uscita_di_B', (public.club_outing_detail(o1))->'going');

  -- 10. Club sospeso: niente uscite nuove, niente elenco.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_club_status(k2, 'hidden', 'Prova a secco');
  o := o || jsonb_build_object('44_admin_uscite_del_club_Uno', (select count(*) from public.admin_club_outings(k1)));
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  begin perform public.create_club_outing('Club sospeso', t1, 'Parco'); o := o || '{"45_club_sospeso":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('45_club_sospeso', sqlerrm); end;
  begin perform public.admin_club_outings(k1); o := o || '{"46_admin_a_un_atleta":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('46_admin_a_un_atleta', sqlerrm); end;

  -- 11. Senza accesso: niente.
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
  begin perform public.club_outing_list(k1); o := o || '{"47_senza_accesso":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('47_senza_accesso', sqlerrm); end;
  begin perform (select count(*) from public.club_outings); o := o || '{"48_tabella_senza_accesso":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('48_tabella_senza_accesso', sqlerrm); end;

  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('49_registro', (select jsonb_object_agg(s.action, s.n) from (
    select l.action, count(*) as n from public.activity_log l
    where l.action like 'club.outing%' and l.target_id in (k1::text, k2::text) group by l.action) s));
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('38_atleti_del_club_visibili_a_C', (select jsonb_agg(p.username order by p.username) from jsonb_array_elements_text(o->'38_atleti_del_club_visibili_a_C') u join public.athlete_profiles p on p.user_id = u::uuid));
  raise exception 'ESITO %', o;
end $$;

-- Valori attesi:
--  01_crea_un_membro                     "forbidden"
--  02_creata                             "Corsa di gruppo · Parco Maksimir, ingresso · 8 km · passo tranquillo · run · scheduled"
--  03_nel_passato                        "invalid_time"
--  04_tra_91_giorni                      "invalid_time"
--  05_link_non_komoot                    "invalid_route"
--  06_senza_ritrovo                      "invalid_place"
--  07_bici_in_un_club_di_corsa           "invalid_sport"
--  08_creata_dal_vice                    "run · https://www.komoot.com/it-it/tour/123456"
--  09_ci_sono_da_fuori                   "not_found"
--  10_da_fuori_elenco                    0
--  11_da_fuori_pagina                    null
--  12_da_fuori_tabella                   0
--  13_da_fuori_partecipanti              0
--  14_annulla_il_capitano_di_un_altro_club  "forbidden"
--  15_elenco_visto_da_C                  [["Corsa di gruppo", 2, true, false], ["Uscita del vice", 0, false, false]]
--  16_pagina_vista_da_C                  [2, true, false, true, "prova_a", "member"]
--  17_partecipanti_visti_da_C            [["prova_c", "passo", 400]]
--  18_tabella_letta_da_un_membro         2
--  19_partecipanti_visti_dal_capitano    ["prova_b", "prova_c"]
--  20_capitano_gestisce                  true
--  21_modifica_un_membro                 "forbidden"
--  22_dopo_la_modifica                   "Corsa del giovedì · senza dettagli · 01:00:00"
--  23_dopo_che_C_lo_ha_tolto             1
--  24_annullata                          "cancelled · true"
--  25_modifica_annullata                 "outing_closed"
--  26_ci_sono_ad_annullata               "outing_closed"
--  27_annullata_ancora_in_elenco         "cancelled"
--  28_ci_sono_a_uscita_cominciata        "outing_closed"
--  29_annulla_uscita_cominciata          "outing_closed"
--  30_pagina_dopo_l_inizio               [false, false]
--  31_create_prima_del_limite            10
--  32_errore_al_limite                   "too_many"
--  33_prossima_gara_vista_da_C           ["Prova 26 insieme", 2, false]
--  34_vista_da_A                         true
--  35_da_fuori_club_aperto               2
--  36_da_fuori_club_su_richiesta         null
--  37_il_mio_club_visto_da_C             ["Prova Uscite Uno", 3, 3, 2, 10]
--  38_atleti_del_club_visibili_a_C       ["prova_a", "prova_c"]   (gli id diventano nomi alla fine; B non si vede perché non pubblico)
--  39_classifica_vista_da_C              ["prova_a", "prova_c", "prova_d"]
--  40_senza_club                         null
--  41_club_Due_visto_da_D                [1, 0]
--  42_B_fuori_dal_club                   0
--  43_partecipanti_dopo_l_uscita_di_B    0
--  44_admin_uscite_del_club_Uno          12
--  45_club_sospeso                       "club_not_active"
--  46_admin_a_un_atleta                  "forbidden"
--  47_senza_accesso                      "permission denied for function club_outing_list"
--  48_tabella_senza_accesso              "permission denied for table club_outings"
--  49_registro                           {"club.outing_join": 2, "club.outing_leave": 1, "club.outing_cancel": 1, "club.outing_create": 12, "club.outing_update": 1}
-- Note: 09 dice not_found anche a chi non è nel club, così non si scopre che l'uscita esiste.
--       15: «Ci sono» due volte di fila conta una volta (C e B: 2).
--       22: (starts_at − t1) è l'ora in più messa con la modifica.
--       33: «Prova 26 solo A» è prima ma ha un solo membro iscritto; in «Prova 26 insieme» D non conta (è in un altro club).
--       37: membri 3 (A, B, C), in gara 3 (anche B, che C non vede, e C ritirato), gare che danno punti 2 (A e B, entrati prima), 10 punti l'una.
--       41: D è entrato nel club Due oggi, dopo la gara: è in gara ma la sua gara non conta per il club.
--       43: dopo l'uscita di B nessuno partecipa più a o1 (C lo aveva già tolto).
--       49: le righe «join» sono 2 (C e B su o1; il secondo «Ci sono» di C non cambia niente e non si scrive).
