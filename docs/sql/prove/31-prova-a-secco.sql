-- PROVA A SECCO del blocco 31 (persone, sicurezza, città e club). Atleti, gare e club finti; alla fine un errore apposta
-- annulla tutto («ESITO {...}»). Valori attesi in fondo al file.
-- A, B e C abitano a Zagabria (dove non ci sono atleti né club veri): A viene sospeso, B guarda e segnala, C cambia città
-- e diventa «ospite» di Zagabria. F1…F51 servono per il limite dei 50 «segui» e per i club.
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  f uuid[] := array(select gen_random_uuid() from generate_series(1, 51));
  ev_lobby uuid; ev_next uuid; ev_wait uuid; ev_past uuid; msg uuid; k1 uuid; k2 uuid; rq uuid; a0 jsonb; a1 jsonb; det text;
  o jsonb := '{}'::jsonb; city text := 'hr-zagreb';
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid'), (b, 'prova-b@peaq.invalid'), (c, 'prova-c@peaq.invalid');
  insert into auth.users (id, email) select x.id, 'prova-f' || x.n || '@peaq.invalid' from unnest(f) with ordinality as x(id, n);
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', city, 'run', 9001, now()), (b, 'prova_b', 'IT', city, 'run', 9002, now()), (c, 'prova_c', 'IT', city, 'run', 9003, now());
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  select x.id, 'prova_f' || x.n, 'IT', city, 'run', 9100 + x.n, now() from unnest(f) with ordinality as x(id, n);
  insert into public.athlete_private (user_id, date_of_birth, gender) values (c, '1990-01-01', 'female');
  insert into public.athlete_ratings (user_id, discipline) values (a, 'run'), (b, 'run'), (c, 'run') on conflict do nothing;
  update public.athlete_ratings set rating = 600, league = 'cresta', placement_races_completed = 1 where user_id = a and discipline = 'run';
  update public.athlete_ratings set rating = 500, league = 'cresta', placement_races_completed = 1 where user_id = b and discipline = 'run';
  update public.athlete_ratings set rating = 450, league = 'passo', placement_races_completed = 1 where user_id = c and discipline = 'run';

  -- Gare a Zagabria: una tra un'ora (lobby), una tra 10 giorni, una tra mezz'ora (C in lista d'attesa), una di 10 giorni fa.
  insert into public.events (title, discipline, starts_at, status, city_id) values ('Prova 31 lobby', 'run', now() + interval '1 hour', 'published', city) returning id into ev_lobby;
  insert into public.events (title, discipline, starts_at, status, city_id) values ('Prova 31 prossima', 'run', now() + interval '10 days', 'published', city) returning id into ev_next;
  insert into public.events (title, discipline, starts_at, status, city_id) values ('Prova 31 attesa', 'run', now() + interval '30 minutes', 'published', city) returning id into ev_wait;
  insert into public.events (title, discipline, starts_at, status, city_id) values ('Prova 31 passata', 'run', now() - interval '10 days', 'published', city) returning id into ev_past;
  insert into public.registrations (event_id, user_id, status) values (ev_lobby, b, 'confirmed'), (ev_lobby, c, 'confirmed'), (ev_next, c, 'confirmed'), (ev_wait, c, 'waiting');
  insert into public.lobby_messages (event_id, author_id, body) values (ev_lobby, c, 'Messaggio di prova') returning id into msg;
  insert into public.results (event_id, user_id, discipline, status, position_wave, state, published_at) values (ev_past, c, 'run', 'finished', 1, 'published', now());

  -- 1. Sospensione.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('01_B_vede_A_prima', (select count(*) from public.athlete_public(a)));
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin perform public.admin_suspend_account(b, 'Prova'); o := o || '{"02_atleta_sospende":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('02_atleta_sospende', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin perform public.admin_suspend_account(a, '  x '); o := o || '{"03_motivo_corto":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('03_motivo_corto', sqlerrm); end;
  perform public.admin_suspend_account(a, '  Prova:   offese in chat ');
  o := o || jsonb_build_object('04_sospeso', (public.admin_suspension(a)->'active'->>'reason') || ' · da ' || (public.admin_suspension(a)->'active'->>'by'));
  begin perform public.admin_suspend_account(a, 'Ancora'); o := o || '{"05_di_nuovo":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('05_di_nuovo', sqlerrm); end;
  begin perform public.admin_suspend_account(adm, 'Me stesso'); o := o || '{"06_se_stesso":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('06_se_stesso', sqlerrm); end;

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '07_B_non_vede_A', (select count(*) from public.athlete_public(a)),
    '08_B_non_trova_A', (select count(*) from public.search_athletes('prova_a')),
    '09_classifica_senza_A', (select jsonb_agg(r.username order by r.rank) from public.city_ranking('run', city) r where r.username like 'prova\_%'));
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '10_A_sa_di_essere_sospeso', public.my_suspension() ? 'since',
    '11_A_vede_se_stesso', (select count(*) from public.athlete_public(a)));
  begin perform public.follow_athlete(b); o := o || '{"12_A_segue":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('12_A_segue', sqlerrm); end;
  -- Le scritture dirette sono quelle che fanno le funzioni di conferma, iscrizione, lobby e bacheca.
  perform set_config('role', 'postgres', true);
  insert into public.clubs (name, city_id) values ('Prova 31 Uno', city) returning id into k1;
  insert into public.clubs (name, city_id) values ('Prova 31 Due', city) returning id into k2;
  begin insert into public.registrations (event_id, user_id, status) values (ev_next, a, 'confirmed'); o := o || '{"13_A_si_conferma":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('13_A_si_conferma', sqlerrm); end;
  begin insert into public.lobby_messages (event_id, author_id, body) values (ev_lobby, a, 'ciao'); o := o || '{"14_A_scrive_in_lobby":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('14_A_scrive_in_lobby', sqlerrm); end;
  begin insert into public.club_posts (club_id, author_id, body) values (k1, a, 'ciao'); o := o || '{"15_A_scrive_in_bacheca":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('15_A_scrive_in_bacheca', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin insert into public.registrations (event_id, user_id, status, source) values (ev_next, a, 'confirmed', 'admin'); o := o || '{"16_admin_aggiunge_A":"ok"}'; exception when others then o := o || jsonb_build_object('16_admin_aggiunge_A', sqlerrm); end;
  perform set_config('role', 'authenticated', true);
  perform public.admin_lift_suspension(a, 'Chiarito');
  begin perform public.admin_lift_suspension(a); o := o || '{"17_togliere_di_nuovo":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('17_togliere_di_nuovo', sqlerrm); end;
  o := o || jsonb_build_object('18_storia', (select jsonb_agg((h->>'reason') || ' · ' || (h->>'note')) from jsonb_array_elements(public.admin_suspension(a)->'history') h),
    '19_ancora_attiva', public.admin_suspension(a)->'active');
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('20_B_rivede_A', (select count(*) from public.athlete_public(a)));

  -- 2. Segnalazioni con il motivo.
  perform public.report_athlete(c, 'fake', '  finge di essere un altro  ');
  begin perform public.report_athlete(c, 'boh'); o := o || '{"21_motivo_sconosciuto":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('21_motivo_sconosciuto', sqlerrm); end;
  begin perform public.report_athlete(_user_id => c); o := o || '{"22_chiamata_del_sito_vecchio":"ok"}'; exception when others then o := o || jsonb_build_object('22_chiamata_del_sito_vecchio', sqlerrm); end;
  perform public.lobby_report(msg, 'offensive');
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '23_elenco_admin', (select jsonb_agg(r.reason || ' · ' || r.details || ' · sospeso ' || r.reported_suspended::text) from public.admin_list_reports() r where r.reported_id = c),
    '24_motivi_lobby', (select jsonb_agg(r.reason || ' · ' || r.body || ' · da ' || r.reporter_username) from public.admin_lobby_report_reasons() r where r.message_id = msg));

  -- 3. Limiti: B ha già 2 segnalazioni; 18 in più (senza nome, come dopo un account eliminato) arrivano a 20.
  perform set_config('role', 'postgres', true);
  insert into public.athlete_reports (reporter_id, reported_id) select b, null from generate_series(1, 18);
  insert into public.follows (follower_id, followed_id) select b, x from unnest(f[1:50]) as x;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin perform public.report_athlete(a, 'spam'); o := o || '{"25_ventunesima_segnalazione":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('25_ventunesima_segnalazione', sqlerrm); end;
  begin perform public.report_athlete(c, 'fake'); o := o || '{"26_segnalazione_gia_aperta":"ok"}'; exception when others then o := o || jsonb_build_object('26_segnalazione_gia_aperta', sqlerrm); end;
  begin perform public.follow_athlete(f[51]); o := o || '{"27_cinquantunesimo_segui":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('27_cinquantunesimo_segui', sqlerrm); end;
  begin perform public.follow_athlete(f[1]); o := o || '{"28_segue_chi_segue_gia":"ok"}'; exception when others then o := o || jsonb_build_object('28_segue_chi_segue_gia', sqlerrm); end;

  -- 4. Prossima gara di C vista da B: la prima confermata (la lobby, tra un'ora), non la lista d'attesa tra mezz'ora.
  o := o || jsonb_build_object('29_prossima_gara_di_C', public.athlete_next_race(c)->>'title');
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform public.set_show_next_race(false);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('30_con_l_interruttore_spento', coalesce(public.athlete_next_race(c)::text, 'nessuna'));

  -- 5. Città: C va a Padova (libero), poi prova a tornare subito.
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform public.save_personal_info('prova_c', '1990-01-01', 'female', null, 'it-padova');
  begin
    perform public.save_personal_info('prova_c', '1990-01-01', 'female', null, city);
    o := o || '{"31_torna_subito":"PERMESSO (male)"}';
  exception when others then
    get stacked diagnostics det = pg_exception_detail;
    o := o || jsonb_build_object('31_torna_subito', sqlerrm || ' · data giusta ' || (det = to_char((now() + interval '6 months') at time zone 'Europe/Rome', 'YYYY-MM-DD'))::text);
  end;
  o := o || jsonb_build_object('32_citta_di_C', (select p.city_id from public.athlete_profiles p where p.user_id = c),
    '33_C_ospite_a', (select jsonb_agg(g.city_id) from public.my_guest_cities() g));
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '34_classifica_con_ospiti', (select jsonb_agg(r.username || ' · ' || r.rank || ' · ospite ' || r.guest::text order by r.rank) from public.city_ranking_guests('run', city) r where r.username like 'prova\_%'),
    '35_classifica_di_prima', (select jsonb_agg(r.username order by r.rank) from public.city_ranking('run', city) r where r.username like 'prova\_%'));

  -- 6. Classifica dei club della settimana. Uno: A, B e F1 (rating 600 + 500). Due: F2, F3, F4 (senza rating).
  perform set_config('role', 'postgres', true);
  insert into public.club_members (club_id, user_id, role) values (k1, a, 'captain'), (k1, b, 'member'), (k1, f[1], 'member'), (k2, f[2], 'captain'), (k2, f[3], 'member'), (k2, f[4], 'member');
  perform set_config('role', 'authenticated', true);
  o := o || jsonb_build_object('36_prima_lettura', public.save_club_week('run', city), '37_seconda_lettura', public.save_club_week('run', city),
    '38_sport_sconosciuto', public.save_club_week('swim', city));
  -- In un'istruzione a parte: una funzione «stable» non vede quello che la stessa istruzione ha appena scritto.
  o := o || jsonb_build_object('39_salvata', (select jsonb_agg(cl.name || ' · ' || w.week_rank order by w.week_rank) from public.club_week_moves('run', city) w join public.clubs cl on cl.id = w.club_id));
  -- Il club Due prende tre atleti forti: adesso è primo, lunedì era secondo (freccia in su di 1).
  perform set_config('role', 'postgres', true);
  insert into public.athlete_ratings (user_id, discipline, rating, league, placement_races_completed) select x, 'run', 900, 'peaq', 1 from unnest(f[2:4]) as x
    on conflict (user_id, discipline) do update set rating = 900, league = 'peaq', placement_races_completed = 1;
  -- Un rating appena inserito riparte dal tempo dichiarato (trigger dei blocchi 11–12): lo si mette a 900 dopo.
  update public.athlete_ratings set rating = 900, league = 'peaq', placement_races_completed = 1 where user_id = any (f[2:4]) and discipline = 'run';
  perform set_config('role', 'authenticated', true);
  o := o || jsonb_build_object('40_frecce', (select jsonb_agg(r.name || ' · ora ' || r.rank || ' · lunedì ' || w.week_rank || ' · ' || (w.week_rank - r.rank) order by r.rank)
    from public.club_ranking('run', city) r join public.club_week_moves('run', city) w on w.club_id = r.club_id));

  -- 7. Tessera: C chiede, l'admin rifiuta, C richiede, l'admin la fa.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  a0 := public.admin_attention();
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  rq := public.request_membership('Carla Prova', 'Padova', 'RSSMRA80A01H501U', 'Via Roma 1, Padova', true, true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  a1 := public.admin_attention();
  o := o || jsonb_build_object('41_richieste_aperte_in_piu', (a1->'membership_requests'->>'n')::int - (a0->'membership_requests'->>'n')::int,
    '42_le_altre_chiavi_restano', a1 ? 'payments_pending' and a1 ? 'events');
  perform public.admin_handle_membership_request(rq, 'rejected', null, null, 'Foto illeggibile');
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  rq := public.request_membership('Carla Prova', 'Padova', 'RSSMRA80A01H501U', 'Via Roma 1, Padova', true, true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_handle_membership_request(rq, 'done', 'P-31', null, null);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('43_avvisi_di_C', (select jsonb_agg(n.kind order by n.kind) from public.my_notifications() n where n.kind like 'membership%'));

  -- 8. Le funzioni admin non sono per gli atleti; la funzione di prima non si chiama più dall'app.
  begin perform public.admin_suspension(a); o := o || '{"44_atleta_chiama_admin_suspension":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('44_atleta_chiama_admin_suspension', sqlerrm); end;
  begin perform public.admin_lift_suspension(a); o := o || '{"45_atleta_chiama_admin_lift_suspension":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('45_atleta_chiama_admin_lift_suspension', sqlerrm); end;
  begin perform count(*) from public.admin_lobby_report_reasons(); o := o || '{"46_atleta_chiama_admin_lobby_report_reasons":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('46_atleta_chiama_admin_lobby_report_reasons', sqlerrm); end;
  begin perform public.admin_attention(); o := o || '{"47_atleta_chiama_admin_attention":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('47_atleta_chiama_admin_attention', sqlerrm); end;
  begin perform public.peaq_attention_base(); o := o || '{"48_atleta_chiama_peaq_attention_base":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('48_atleta_chiama_peaq_attention_base', sqlerrm); end;
  begin perform (select count(*) from public.account_suspensions); o := o || jsonb_build_object('49_atleta_legge_le_sospensioni', (select count(*) from public.account_suspensions)); exception when others then o := o || jsonb_build_object('49_atleta_legge_le_sospensioni', sqlerrm); end;

  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('50_registro', (select jsonb_object_agg(s.action, s.n) from (
    select l.action, count(*) as n from public.activity_log l
    where l.created_at = now() and l.action in ('account.suspend', 'account.unsuspend', 'athlete.city_change', 'athlete.next_race_visibility', 'club.week_snapshot') group by l.action) s));
  raise exception 'ESITO %', o;
end $$;

-- Valori attesi:
--  01_B_vede_A_prima                         1
--  02_atleta_sospende                        "forbidden"
--  03_motivo_corto                           "invalid_reason"
--  04_sospeso                                "Prova: offese in chat · da giometto"
--  05_di_nuovo                               "already_suspended"
--  06_se_stesso                              "own_account"
--  07_B_non_vede_A                           0
--  08_B_non_trova_A                          0
--  09_classifica_senza_A                     ["prova_b", "prova_c"]
--  10_A_sa_di_essere_sospeso                 true
--  11_A_vede_se_stesso                       1
--  12_A_segue                                "account_suspended"
--  13_A_si_conferma                          "account_suspended"
--  14_A_scrive_in_lobby                      "account_suspended"
--  15_A_scrive_in_bacheca                    "account_suspended"
--  16_admin_aggiunge_A                       "ok"
--  17_togliere_di_nuovo                      "not_suspended"
--  18_storia                                 ["Prova: offese in chat · Chiarito"]
--  19_ancora_attiva                          null
--  20_B_rivede_A                             1
--  21_motivo_sconosciuto                     "invalid_reason"
--  22_chiamata_del_sito_vecchio              "ok"
--  23_elenco_admin                           ["fake · finge di essere un altro · sospeso false"]
--  24_motivi_lobby                           ["offensive · Messaggio di prova · da prova_b"]
--  25_ventunesima_segnalazione               "too_many_reports"
--  26_segnalazione_gia_aperta                "ok"
--  27_cinquantunesimo_segui                  "too_many_follows"
--  28_segue_chi_segue_gia                    "ok"
--  29_prossima_gara_di_C                     "Prova 31 lobby"
--  30_con_l_interruttore_spento              "nessuna"
--  31_torna_subito                           "city_locked · data giusta true"
--  32_citta_di_C                             "it-padova"
--  33_C_ospite_a                             ["hr-zagreb"]
--  34_classifica_con_ospiti                  ["prova_a · 1 · ospite false", "prova_b · 2 · ospite false", "prova_c · 3 · ospite true"]
--  35_classifica_di_prima                    ["prova_a", "prova_b"]
--  36_prima_lettura                          true
--  37_seconda_lettura                        false
--  38_sport_sconosciuto                      false
--  39_salvata                                ["Prova 31 Uno · 1", "Prova 31 Due · 2"]
--  40_frecce                                 ["Prova 31 Due · ora 1 · lunedì 2 · 1", "Prova 31 Uno · ora 2 · lunedì 1 · -1"]
--  41_richieste_aperte_in_piu                1
--  42_le_altre_chiavi_restano                true
--  43_avvisi_di_C                            ["membership_done", "membership_rejected"]
--  44_… 47_atleta_chiama_admin_…             "forbidden" (tutte e quattro)
--  48_atleta_chiama_peaq_attention_base      "permission denied for function peaq_attention_base"
--  49_atleta_legge_le_sospensioni            0 (la tabella si legge, ma la regola dà le righe solo agli admin)
--  50_registro                               {"account.suspend": 1, "account.unsuspend": 1, "athlete.city_change": 1, "club.week_snapshot": 1, "athlete.next_race_visibility": 1}
-- Note: 09 e 34: A è sospeso in 09 e di nuovo visibile in 34 (la sospensione è tolta al punto 1).
--       16: l'admin aggiunge A quando A è ancora sospeso (la sospensione si toglie subito dopo): le iscrizioni fatte da un admin passano.
--       39 e 40: se in questa settimana qualcuno avesse già letto la classifica dei club di Zagabria (non ci sono club veri), 36 sarebbe false.
--       50: club.week_snapshot una sola volta (la corsa); 38 non scrive niente.
