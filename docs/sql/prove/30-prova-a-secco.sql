-- PROVA A SECCO del blocco 30 (gare, lobby, iscrizioni). Atleti, club e gare finti; alla fine un errore apposta annulla tutto («ESITO {...}»).
-- Da sola (dopo il blocco 30) o in coda al blocco 30 senza «commit». Valori attesi in fondo al file.
-- A ha nome e cognome; B no (li scrive a metà prova); C ha due assenze; D ha il profilo non pubblico; E è nel club di A; F ha bloccato A.
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); d uuid := gen_random_uuid();
  e uuid := gen_random_uuid(); f uuid := gen_random_uuid();
  ev1 uuid; evr uuid; evp1 uuid; evp2 uuid; evc uuid; evg uuid; evg1 uuid; k uuid; pay uuid; x text; det text; j jsonb;
  o jsonb := '{}'::jsonb; city text := 'hr-zagreb';
begin
  -- Nella prova il controllo di nome e cognome è acceso (nel database vero resta spento fino al merge su main).
  execute 'create or replace function public.peaq_name_required() returns boolean language sql immutable set search_path = public as $f$ select true $f$';
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid'), (b, 'prova-b@peaq.invalid'), (c, 'prova-c@peaq.invalid'),
    (d, 'prova-d@peaq.invalid'), (e, 'prova-e@peaq.invalid'), (f, 'prova-f@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', city, 'run', 9001, now()), (b, 'prova_b', 'IT', city, 'run', 9002, now()), (c, 'prova_c', 'IT', city, 'run', 9003, now()),
         (d, 'prova_d', 'IT', city, 'run', 9004, now()), (e, 'prova_e', 'IT', city, 'run', 9005, now()), (f, 'prova_f', 'IT', city, 'run', 9006, now());
  insert into public.athlete_details (user_id, first_name, last_name) values (a, 'Ada', 'Prova'), (c, 'Ciro', 'Prova'), (d, 'Dora', 'Prova'), (e, 'Elio', 'Prova'), (f, 'Fede', 'Prova');
  insert into public.athlete_ratings (user_id, discipline) values (a, 'run'), (b, 'run'), (c, 'run'), (d, 'run'), (e, 'run'), (f, 'run') on conflict do nothing;
  update public.athlete_ratings set rating = 550, league = 'cresta' where user_id = a and discipline = 'run';
  update public.athlete_ratings set rating = 300, league = 'collina' where user_id in (b, e) and discipline = 'run';
  update public.athlete_ratings set rating = 300, league = 'collina' where user_id = c and discipline = 'run';
  update public.athlete_ratings set rating = 600, league = 'cresta' where user_id = d and discipline = 'run';
  update public.athlete_ratings set rating = 550, league = 'cresta' where user_id = f and discipline = 'run';
  insert into public.athlete_settings (user_id, public_profile) values (d, false) on conflict (user_id) do update set public_profile = false;
  insert into public.follows (follower_id, followed_id) values (a, b), (a, d), (a, f);
  insert into public.athlete_blocks (blocker_id, blocked_id) values (f, a);

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  -- Una gara con la conferma gratuita (una sola partenza) e una con l'iscrizione completa, gratis, tra 10 giorni.
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open) values ('Prova 30 conferma', 'run', now() + interval '10 days', 'published', 'choose_league', true) returning id into ev1;
  perform public.admin_set_event_waves(ev1, '[{"leagues":["collina"]}]'::jsonb);
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open) values ('Prova 30 iscrizione', 'run', now() + interval '10 days', 'published', 'register', true) returning id into evr;

  -- 1. Nome e cognome alla prima conferma o iscrizione.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin perform public.confirm_presence(ev1, 'collina'); o := o || '{"01_B_conferma_senza_nome":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('01_B_conferma_senza_nome', sqlerrm); end;
  begin perform public.register_for_event(evr, null, 'Mamma', '3331234567'); o := o || '{"02_B_iscrizione_senza_nome":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('02_B_iscrizione_senza_nome', sqlerrm); end;
  perform public.save_details('Bea', 'Prova', '', '');
  perform public.confirm_presence(ev1, 'collina');
  o := o || jsonb_build_object('03_B_conferma_con_il_nome', (select status from public.registrations where event_id = ev1 and user_id = b),
    '04_B_iscrizione_con_il_nome', public.register_for_event(evr, null, 'Mamma', '3331234567'));

  -- 2. Assenze: C non parte in due gare passate (20 e 3 giorni fa); A arriva. D annulla da sola: non è un'assenza.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status) values ('Prova 30 saltata 1', 'run', now() - interval '20 days', 'published') returning id into evp1;
  perform public.admin_set_event_waves(evp1, '[{"leagues":["collina","cresta"]}]'::jsonb);
  insert into public.events (title, discipline, starts_at, status) values ('Prova 30 saltata 2', 'run', now() - interval '3 days', 'published') returning id into evp2;
  perform public.admin_set_event_waves(evp2, '[{"leagues":["collina","cresta"]}]'::jsonb);
  perform public.admin_set_registration(evp1, a, 'checked_in', 'cresta');
  perform public.admin_set_registration(evp1, c, 'confirmed', 'collina');
  perform public.admin_set_registration(evp1, d, 'confirmed', 'cresta');
  perform set_config('role', 'postgres', true);
  update public.registrations set status = 'cancelled_by_user', cancelled_at = now() where event_id = evp1 and user_id = d;
  perform set_config('role', 'authenticated', true);
  perform public.admin_save_results(evp1, jsonb_build_array(jsonb_build_object('user_id', a, 'status', 'finished', 'place', 1), jsonb_build_object('user_id', c, 'status', 'dns')));
  perform public.admin_publish_results(evp1, false);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  j := public.my_absences();
  o := o || jsonb_build_object('05_C_dopo_la_prima', 'assenze ' || (j->>'count') || ' · pausa ' || coalesce(j->>'pause_until', 'nessuna') || ' · ' || (j->'races'->0->>'title'),
    '06_C_notifiche_dopo_la_prima', (select string_agg(n.kind, ', ' order by n.kind) from public.my_notifications() n where n.kind like 'absence%'));
  perform public.confirm_presence(ev1, 'collina');
  perform public.cancel_presence(ev1);
  o := o || jsonb_build_object('07_C_con_una_assenza_conferma', 'sì (poi annulla)');

  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_registration(evp2, a, 'checked_in', 'cresta');
  perform public.admin_set_registration(evp2, c, 'confirmed', 'collina');
  perform public.admin_save_results(evp2, jsonb_build_array(jsonb_build_object('user_id', a, 'status', 'finished', 'place', 1), jsonb_build_object('user_id', c, 'status', 'dns')));
  perform public.admin_publish_results(evp2, false);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  j := public.my_absences();
  o := o || jsonb_build_object('08_C_dopo_la_seconda', 'assenze ' || (j->>'count') || ' · fine pausa = gara di 3 giorni fa + 7 giorni: '
      || ((j->>'pause_until')::timestamptz = date_trunc('second', (select starts_at from public.events where id = evp2) + interval '7 days'))::text,
    '09_C_notifiche_dopo_la_seconda', (select string_agg(n.kind || ' · ' || n.event_title, ', ' order by n.kind) from public.my_notifications() n where n.kind like 'absence%'));
  begin perform public.confirm_presence(ev1, 'collina'); o := o || '{"10_C_conferma_in_pausa":"PERMESSO (male)"}';
  exception when others then get stacked diagnostics det = pg_exception_detail;
    o := o || jsonb_build_object('10_C_conferma_in_pausa', sqlerrm || ' · fine nel dettaglio: ' || (det = j->>'pause_until')::text); end;
  begin perform public.register_for_event(evr, null, 'Mamma', '3331234567'); o := o || '{"11_C_iscrizione_in_pausa":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('11_C_iscrizione_in_pausa', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('12_A_assenze', public.my_absences()->>'count');
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('13_D_ha_annullato_non_e_assenza', public.my_absences()->>'count');

  -- 3. Gara annullata: A ha pagato, B deve ancora pagare, E è in lista d'attesa.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, price_cents, payment_url)
  values ('Prova 30 annullata', 'run', now() + interval '10 days', 'published', 'register', true, 2, 1500, 'https://pagamenti.example/gara') returning id into evc;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.register_for_event(evc, null, 'Mamma', '3331234567');
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.register_for_event(evc, null, 'Mamma', '3331234567');
  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('14_E_in_lista', public.register_for_event(evc, null, 'Mamma', '3331234567'));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  select p.id into pay from public.admin_list_payments(evc) p where p.user_id = a;
  perform public.admin_set_payment(pay, 'paid', 'prova');
  update public.events set status = 'cancelled' where id = evc;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '15_messaggi_mandati', (select count(*) from public.notifications n where n.event_id = evc and n.kind = 'event_message'),
    '16_messaggio_di_A', (select n.body from public.notifications n where n.event_id = evc and n.user_id = a),
    '17_messaggio_di_B', (select n.body from public.notifications n where n.event_id = evc and n.user_id = b),
    '18_E_in_lista_niente', (select count(*) from public.notifications n where n.event_id = evc and n.user_id = e),
    '19_stati_dopo', (select string_agg(r.status, ', ' order by r.status) from public.registrations r where r.event_id = evc),
    '20_pagamento_di_A', (select p.status from public.payments p where p.id = pay));
  perform set_config('role', 'authenticated', true);
  o := o || jsonb_build_object('21_nel_pannello', (select m.event_title || ' · ' || m.recipients || ' · da ' || coalesce(m.actor_username, 'nessuno') from public.admin_event_messages(5) m limit 1));

  -- 4. Griglie: due partenze tra due ore (Cresta; Collina e Valle) e una gara con una sola partenza.
  insert into public.events (title, discipline, starts_at, status, signup_mode) values ('Prova 30 griglie', 'run', now() + interval '2 hours', 'published', 'choose_league') returning id into evg;
  perform public.admin_set_event_waves(evg, ('[{"leagues":["cresta"],"starts_at":"' || (now() + interval '2 hours') || '"},{"leagues":["collina","valle"],"starts_at":"' || (now() + interval '2 hours 5 minutes') || '"}]')::jsonb);
  insert into public.events (title, discipline, starts_at, status, signup_mode) values ('Prova 30 una partenza', 'run', now() + interval '2 hours', 'published', 'choose_league') returning id into evg1;
  perform public.admin_set_event_waves(evg1, '[{"leagues":["collina","cresta"]}]'::jsonb);
  perform public.admin_set_registration(evg, a, 'confirmed', 'cresta');
  perform public.admin_set_registration(evg, d, 'confirmed', 'cresta');
  perform public.admin_set_registration(evg, f, 'confirmed', 'cresta');
  perform public.admin_set_registration(evg, b, 'confirmed', 'collina');
  perform public.admin_set_registration(evg, e, 'confirmed', 'collina');
  perform public.admin_set_registration(evg1, a, 'confirmed', 'cresta');
  perform public.admin_set_registration(evg1, b, 'confirmed', 'collina');
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  j := public.lobby_grids(evg);
  o := o || jsonb_build_object(
    '22_B_vede_partenza_1', (select string_agg('P' || coalesce(el->>'position', '-') || ' ' || (el->>'username'), ', ') from jsonb_array_elements(j->0->'athletes') el) || ' · di ' || (j->0->>'total'),
    '23_B_vede_partenza_2', (select string_agg('P' || coalesce(el->>'position', '-') || ' ' || (el->>'username'), ', ') from jsonb_array_elements(j->1->'athletes') el) || ' · posizioni ' || (j->1->>'positions'));
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  j := public.lobby_grids(evg);
  o := o || jsonb_build_object('24_A_vede_partenza_1', (select string_agg('P' || coalesce(el->>'position', '-') || ' ' || (el->>'username'), ', ') from jsonb_array_elements(j->0->'athletes') el) || ' · di ' || (j->0->>'total'));
  j := public.lobby_grids(evg1);
  o := o || jsonb_build_object('25_una_sola_partenza', (select string_agg(coalesce(el->>'position', 'senza posto') || ' ' || (el->>'username'), ', ') from jsonb_array_elements(j->0->'athletes') el) || ' · posizioni ' || (j->0->>'positions'));

  -- 5. «Chi partecipa»: A segue B, D (non pubblico) e F (che l'ha bloccato); E è nel club di A.
  k := public.create_club('Prova Club Trenta', city, 'run', 'open', 'blue');
  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  perform public.join_club(k);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('26_A_chi_partecipa', (select string_agg(x.username || ' · ' || case when x.following then 'segue' else '-' end || ' · ' || case when x.same_club then x.club_name else '-' end, ', ')
    from public.event_friends(evg) x));
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('27_C_nessuno', (select count(*) from public.event_friends(evg)));
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin perform count(*) from public.event_friends(evg); o := o || '{"28_senza_accesso":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('28_senza_accesso', sqlerrm); end;
  perform set_config('role', 'authenticated', true);

  -- 6. Ritirato sul posto.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin perform public.admin_set_withdrawn(evg, b, true); o := o || '{"29_senza_check_in":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('29_senza_check_in', sqlerrm); end;
  perform public.admin_set_registration(evg, b, 'checked_in');
  perform public.admin_set_withdrawn(evg, b, true);
  perform public.admin_set_withdrawn(evg, b, true);
  perform set_config('role', 'postgres', true);   -- un admin legge dalla tabella dei profili solo il proprio
  o := o || jsonb_build_object('30_ritirati', (select string_agg(p.username, ', ') from public.admin_withdrawals(evg) w join public.athlete_profiles p on p.user_id = w.user_id));
  perform set_config('role', 'authenticated', true);
  perform public.admin_set_registration(evg, b, 'confirmed');
  o := o || jsonb_build_object('31_check_in_annullato', (select count(*) from public.admin_withdrawals(evg)));
  perform public.admin_set_registration(evg, b, 'checked_in');
  o := o || jsonb_build_object('32_di_nuovo_dentro_senza_ritiro', (select count(*) from public.admin_withdrawals(evg)));
  perform public.admin_set_withdrawn(evg, b, true);
  perform public.admin_set_withdrawn(evg, b, false);
  perform public.admin_set_withdrawn(evg, b, true);
  perform public.admin_save_results(evg, jsonb_build_array(jsonb_build_object('user_id', b, 'status', 'dnf')));
  begin perform public.admin_set_withdrawn(evg, b, false); o := o || '{"33_con_un_risultato":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('33_con_un_risultato', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin perform public.admin_set_withdrawn(evg, a, true); o := o || '{"34_atleta_chiama_admin_set_withdrawn":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('34_atleta_chiama_admin_set_withdrawn', sqlerrm); end;
  begin perform count(*) from public.admin_withdrawals(evg); o := o || '{"35_atleta_chiama_admin_withdrawals":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('35_atleta_chiama_admin_withdrawals', sqlerrm); end;

  -- 7. Colonne nuove della gara e registro.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  update public.events set day_schedule = '15:30 ritrovo' || chr(10) || '16:05 via', race_rules = 'Cuffie in un orecchio solo.' where id = ev1;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('36_atleta_legge_programma_e_regole', (select replace(day_schedule, chr(10), ' / ') || ' · ' || race_rules from public.events where id = ev1));
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('37_registro', (select jsonb_object_agg(s.action, s.n) from (
    select l.action, count(*) as n from public.activity_log l
    where l.created_at = now() and l.action in ('event.message', 'registration.withdrawn', 'registration.unwithdrawn') group by l.action) s));
  raise exception 'ESITO %', o;
end $$;

-- Valori attesi:
--  01_B_conferma_senza_nome                 "name_required"
--  02_B_iscrizione_senza_nome               "name_required"
--  03_B_conferma_con_il_nome                "confirmed"
--  04_B_iscrizione_con_il_nome              "confirmed"
--  05_C_dopo_la_prima                       "assenze 1 · pausa nessuna · Prova 30 saltata 1"
--  06_C_notifiche_dopo_la_prima             "absence_warning"
--  07_C_con_una_assenza_conferma            "sì (poi annulla)"
--  08_C_dopo_la_seconda                     "assenze 2 · fine pausa = gara di 3 giorni fa + 7 giorni: true"
--  09_C_notifiche_dopo_la_seconda           "absence_pause · Prova 30 saltata 2, absence_warning · Prova 30 saltata 1"
--  10_C_conferma_in_pausa                   "absences_pause · fine nel dettaglio: true"
--  11_C_iscrizione_in_pausa                 "absences_pause"
--  12_A_assenze                             "0"
--  13_D_ha_annullato_non_e_assenza          "0"
--  14_E_in_lista                            "waiting"
--  15_messaggi_mandati                      2
--  16_messaggio_di_A                        "La gara «Prova 30 annullata» è stata annullata: il tuo posto non vale più. Avevi già pagato: PEAQ ti rimborserà la quota."
--  17_messaggio_di_B                        "La gara «Prova 30 annullata» è stata annullata: il tuo posto non vale più."
--  18_E_in_lista_niente                     0
--  19_stati_dopo                            "cancelled_event, cancelled_event, cancelled_event"
--  20_pagamento_di_A                        "to_refund"
--  21_nel_pannello                          "Prova 30 annullata · 2 · da giometto"
--  22_B_vede_partenza_1                     "P2 prova_a, P3 prova_f · di 3"            (P1 è prova_d, non pubblico: conta ma non si vede)
--  23_B_vede_partenza_2                     "P1 prova_b, P2 prova_e · posizioni true"   (stesso rating: davanti il pettorale più basso)
--  24_A_vede_partenza_1                     "P2 prova_a · di 3"                         (F ha bloccato A: non si vedono)
--  25_una_sola_partenza                     "senza posto prova_a, senza posto prova_b · posizioni false"
--  26_A_chi_partecipa                       "prova_b · segue · -, prova_e · - · Prova Club Trenta"
--  27_C_nessuno                             0
--  28_senza_accesso                         "permission denied for function event_friends"
--  29_senza_check_in                        "not_checked_in"
--  30_ritirati                              "prova_b"
--  31_check_in_annullato                    0
--  32_di_nuovo_dentro_senza_ritiro          0
--  33_con_un_risultato                      "locked"
--  34_atleta_chiama_admin_set_withdrawn     "forbidden"
--  35_atleta_chiama_admin_withdrawals       "forbidden"
--  36_atleta_legge_programma_e_regole       "15:30 ritrovo / 16:05 via · Cuffie in un orecchio solo."
--  37_registro                              {"event.message": 1, "registration.withdrawn": 3,"registration.unwithdrawn": 1}
-- Note: 08 confronta al secondo (la fine della pausa si scrive senza frazioni di secondo).
--       37: il secondo «ritirato» di fila non scrive niente (era già segnato).
--       28: il messaggio esatto dipende dalla versione di Postgres; conta che non sia «PERMESSO».
