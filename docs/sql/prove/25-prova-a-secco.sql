-- PROVA A SECCO del blocco 25 (pannello admin). Atleti e gare finti; alla fine un errore apposta annulla tutto («ESITO {...}»).
-- Valori attesi in fondo al file.
do $$
declare
  adm uuid; ua uuid := gen_random_uuid(); ub uuid := gen_random_uuid(); uc uuid := gen_random_uuid();
  ev1 uuid; ev2 uuid; ev3 uuid; ev4 uuid; o jsonb := '{}'::jsonb; a0 jsonb; a1 jsonb; h jsonb; x jsonb; free_n integer; n integer;
  mine text := 'Prova 25 %';
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  -- Le cose da sistemare di adesso, prima dei dati finti: più sotto si guarda solo la differenza.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  a0 := public.admin_attention();

  insert into auth.users (id, email) values (ua, 'prova-a@peaq.invalid'), (ub, 'prova-b@peaq.invalid'), (uc, 'prova-c@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (ua, 'prova_a', 'IT', 'it-padova', 'run', 9001, now()), (ub, 'prova_b', 'IT', 'it-padova', 'run', 9002, now()), (uc, 'prova_c', 'IT', 'it-padova', 'run', 9003, now());
  insert into public.athlete_ratings (user_id, discipline) values (ua, 'run'), (ub, 'run'), (uc, 'run') on conflict do nothing;
  insert into public.athlete_details (user_id, first_name, last_name) values (ua, 'Ada', 'Provetta');
  insert into public.athlete_performance (user_id, run_distance_km, run_time_seconds) values (ua, 5, 1500)
    on conflict (user_id) do update set run_distance_km = 5, run_time_seconds = 1500;
  insert into public.athlete_documents (user_id, doc_type, status) values (ua, 'medical_certificate', 'pending');
  insert into public.athlete_reports (reporter_id, reported_id) values (ub, ua);

  -- Quattro gare: una di due giorni fa, una tra 10 giorni con le conferme chiuse, una tra 30 ore sotto il minimo, e (più sotto) una di ieri.
  perform set_config('role', 'authenticated', true);
  insert into public.events (title, discipline, starts_at, status) values ('Prova 25 passata', 'run', now() - interval '2 days', 'published') returning id into ev1;
  perform public.admin_set_event_waves(ev1, '[{"leagues":["collina"]}]'::jsonb);
  insert into public.events (title, discipline, starts_at, status, signup_mode) values ('Prova 25 vicina', 'run', now() + interval '10 days', 'published', 'choose_league') returning id into ev2;
  perform public.admin_set_event_waves(ev2, '[{"leagues":["collina"]}]'::jsonb);
  insert into public.events (title, discipline, starts_at, status, min_participants) values ('Prova 25 domani', 'run', now() + interval '30 hours', 'published', 5) returning id into ev3;
  perform public.admin_set_event_waves(ev3, '[{"leagues":["collina"]}]'::jsonb);
  perform public.admin_set_registration(ev1, ua, 'checked_in', 'collina');
  perform public.admin_set_registration(ev1, ub, 'checked_in', 'collina');
  perform public.admin_set_registration(ev1, uc, 'confirmed', 'collina');
  perform public.admin_set_registration(ev3, ub, 'confirmed', 'collina');

  -- Un pagamento da rimborsare e un atleta rimasto senza partenza: scritti a mano, come farebbero le funzioni delle iscrizioni.
  perform set_config('role', 'postgres', true);
  insert into public.payments (user_id, registration_id, provider, provider_ref, amount_cents, status)
  values (ua, (select r.id from public.registrations r where r.event_id = ev1 and r.user_id = ua), 'prova', 'prova-rif-25', 1200, 'to_refund');
  update public.registrations set wave_id = null where event_id = ev3 and user_id = ub;
  perform set_config('role', 'authenticated', true);

  -- 1. Cose da sistemare: la differenza rispetto a prima e le righe delle gare finte.
  a1 := public.admin_attention();
  o := o || jsonb_build_object(
    '01_da_rimborsare_in_piu', ((a1->'payments_to_refund'->>'n')::int - (a0->'payments_to_refund'->>'n')::int) || ' · cent ' || ((a1->'payments_to_refund'->>'cents')::int - (a0->'payments_to_refund'->>'cents')::int),
    '02_documenti_da_controllare_in_piu', (a1->'documents_pending'->>'n')::int - (a0->'documents_pending'->>'n')::int,
    '03_segnalazioni_di_profili_in_piu', (a1->>'reports_athletes')::int - (a0->>'reports_athletes')::int,
    '04_gare_da_sistemare', (select jsonb_agg((l->>'title') || ' · ' || (l->>'kind') || coalesce(' · ' || (l->>'n'), '') || coalesce(' su ' || (l->>'of'), ''))
      from jsonb_array_elements(a1->'events') l where l->>'title' like mine));

  -- 2. Risultati: salvati (anteprima), pubblicati, poi una gara successiva che impedisce di annullare.
  perform public.admin_save_results(ev1, jsonb_build_array(
    jsonb_build_object('user_id', ua, 'status', 'finished', 'place', 1), jsonb_build_object('user_id', ub, 'status', 'finished', 'place', 2),
    jsonb_build_object('user_id', uc, 'status', 'dns')));
  a1 := public.admin_attention();
  o := o || jsonb_build_object('05_dopo_il_salvataggio', (select jsonb_agg((l->>'kind') || ' · ' || (l->>'n')) from jsonb_array_elements(a1->'events') l where l->>'title' = 'Prova 25 passata'));
  h := public.admin_results_history(ev1);
  o := o || jsonb_build_object('06_storia_prima_di_pubblicare', (h->>'published') || ' · ' || (select string_agg(e->>'action', ', ') from jsonb_array_elements(h->'history') e));
  perform public.admin_publish_results(ev1, false);
  a1 := public.admin_attention();
  h := public.admin_results_history(ev1);
  o := o || jsonb_build_object(
    '07_dopo_la_pubblicazione_righe_della_gara', (select count(*) from jsonb_array_elements(a1->'events') l where l->>'title' = 'Prova 25 passata'),
    '08_storia', (h->>'published') || ' · atleti ' || (h->>'athletes') || ' · bloccati ' || (h->>'blocked_athletes') || ' · '
      || (select string_agg((e->>'action') || coalesce(' di ' || (e->>'actor'), ''), ', ') from jsonb_array_elements(h->'history') e));

  insert into public.events (title, discipline, starts_at, status) values ('Prova 25 dopo', 'run', now() - interval '1 day', 'published') returning id into ev4;
  perform public.admin_set_event_waves(ev4, '[{"leagues":["collina"]}]'::jsonb);
  perform public.admin_set_registration(ev4, ua, 'checked_in', 'collina');
  perform public.admin_save_results(ev4, jsonb_build_array(jsonb_build_object('user_id', ua, 'status', 'finished', 'place', 1)));
  perform public.admin_publish_results(ev4, false);
  -- Nella prova tutto succede nello stesso istante: la seconda pubblicazione viene spostata un minuto dopo.
  perform set_config('role', 'postgres', true);
  update public.results set published_at = published_at + interval '1 minute' where event_id = ev4;
  perform set_config('role', 'authenticated', true);
  h := public.admin_results_history(ev1);
  o := o || jsonb_build_object('09_con_una_gara_dopo', 'bloccati ' || (h->>'blocked_athletes') || ' · ' || (h->'blocking'->0->>'title') || ' (' || (h->'blocking'->0->>'athletes') || ')');
  begin perform public.admin_unpublish_results(ev1); o := o || '{"10_annullare_lo_stesso":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('10_annullare_lo_stesso', sqlerrm); end;
  o := o || jsonb_build_object('11_ultima_gara_si_puo_annullare', 'bloccati ' || (public.admin_results_history(ev4)->>'blocked_athletes'));

  -- 3. Scheda atleta: risultati, pagamenti, crediti (metà prezzo della Tappa 2), risposte alla registrazione.
  x := public.admin_athlete_extra(ua);
  o := o || jsonb_build_object('12_scheda_di_A', 'risultati ' || jsonb_array_length(x->'results') || ' · pagamenti ' || jsonb_array_length(x->'payments')
      || ' (' || (x->'payments'->0->>'status') || ', ' || (x->'payments'->0->>'event_title') || ') · crediti ' || jsonb_array_length(x->'credits')
      || ' (' || (x->'credits'->0->>'kind') || ') · 5 km in ' || (x->'answers'->>'run_time_seconds') || ' s · invitati ' || jsonb_array_length(x->'invite'->'invited'),
    '13_primo_risultato_di_A', (select (r->>'status') || ' · posto ' || (r->>'place') from jsonb_array_elements(x->'results') r where (r->>'event_id')::uuid = ev1));
  begin perform public.admin_athlete_extra(gen_random_uuid()); o := o || '{"14_atleta_che_non_esiste":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('14_atleta_che_non_esiste', sqlerrm); end;

  -- 4. Ricerca.
  x := public.admin_search('prova_');
  o := o || jsonb_build_object('15_cerca_prova_', 'atleti ' || jsonb_array_length(x->'athletes') || ' · gare ' || jsonb_array_length(x->'events') || ' · pagamenti ' || jsonb_array_length(x->'payments'));
  x := public.admin_search('Prova 25');
  o := o || jsonb_build_object('16_cerca_Prova_25', 'atleti ' || jsonb_array_length(x->'athletes') || ' · gare ' || jsonb_array_length(x->'events') || ' · prima ' || (x->'events'->0->>'title'));
  x := public.admin_search('#9001');
  o := o || jsonb_build_object('17_cerca_#9001', (x->'athletes'->0->>'username') || ' · atleti ' || jsonb_array_length(x->'athletes') || ' · gare ' || jsonb_array_length(x->'events') || ' · pagamenti ' || jsonb_array_length(x->'payments'));
  o := o || jsonb_build_object(
    '18_cerca_per_email', public.admin_search('prova-b@peaq')->'athletes'->0->>'username',
    '19_cerca_per_cognome', public.admin_search('provetta')->'athletes'->0->>'username',
    '20_cerca_il_riferimento_del_pagamento', public.admin_search('prova-rif-25')->'payments'->0->>'amount_cents',
    '21_una_lettera_sola', public.admin_search('p'),
    '22_cancelletto_senza_numero', jsonb_array_length(public.admin_search('#prova')->'athletes'),
    '23_il_percento_non_e_un_jolly', jsonb_array_length(public.admin_search('%%')->'athletes'));

  -- 5. Numeri da 1 a 100: il più alto libero e senza nota riceve una nota, poi va a B.
  select g.num into free_n from public.admin_reserved_numbers() g where g.user_id is null and g.reason is null order by g.num desc limit 1;
  perform public.admin_note_number(free_n, '  Tenuto per la prova  ');
  o := o || jsonb_build_object('24_numeri_in_elenco', (select count(*) from public.admin_reserved_numbers()),
    '25_nota', (select coalesce(g.username, 'nessuno') || ' · ' || g.reason from public.admin_reserved_numbers() g where g.num = free_n),
    '26_stato_nella_tabella', (select rn.status from public.reserved_numbers rn where rn.number = free_n));
  perform public.admin_set_bib(ub, free_n);
  o := o || jsonb_build_object('27_dopo_averlo_dato_a_B', (select coalesce(g.username, 'nessuno') || ' · ' || g.reason from public.admin_reserved_numbers() g where g.num = free_n));
  perform public.admin_note_number(free_n, '');
  o := o || jsonb_build_object('28_nota_tolta', (select rn.status || ' · ' || coalesce(rn.reason, 'senza nota') from public.reserved_numbers rn where rn.number = free_n));
  begin perform public.admin_note_number(101, 'no'); o := o || '{"29_numero_101":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('29_numero_101', sqlerrm); end;
  begin perform public.admin_note_number(free_n, repeat('x', 201)); o := o || '{"30_nota_troppo_lunga":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('30_nota_troppo_lunga', sqlerrm); end;

  -- 6. Messaggio agli iscritti: alla gara di due giorni fa (A e B con un risultato, C non partito: tutti e tre hanno un posto).
  n := public.admin_notify_event(ev1, '  Le foto della gara sono pronte.  ');
  o := o || jsonb_build_object('31_destinatari', n);
  begin perform public.admin_notify_event(ev2, 'ciao'); o := o || '{"32_gara_senza_iscritti":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('32_gara_senza_iscritti', sqlerrm); end;
  begin perform public.admin_notify_event(ev1, '   '); o := o || '{"33_messaggio_vuoto":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('33_messaggio_vuoto', sqlerrm); end;
  begin perform public.admin_notify_event(ev1, repeat('x', 501)); o := o || '{"34_messaggio_troppo_lungo":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('34_messaggio_troppo_lungo', sqlerrm); end;
  begin perform public.admin_notify_event(gen_random_uuid(), 'ciao'); o := o || '{"35_gara_che_non_esiste":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('35_gara_che_non_esiste', sqlerrm); end;
  o := o || jsonb_build_object('36_ultimo_messaggio_mandato', (select m.event_title || ' · ' || m.body || ' · ' || m.recipients || ' · da ' || coalesce(m.actor_username, 'nessuno') from public.admin_event_messages(5) m limit 1));

  -- C legge il suo messaggio; le funzioni admin non sono per gli atleti.
  perform set_config('request.jwt.claims', json_build_object('sub', uc, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '37_C_legge', (select count(*) || ' · ' || min(m.body) from public.my_event_messages() m),
    '38_C_nelle_notifiche', (select jsonb_agg(m.kind || ' · ' || m.event_title || ' · da leggere ' || m.unread::text) from public.my_notifications() m where m.kind = 'event_message'));
  begin perform public.admin_attention(); o := o || '{"39_atleta_chiama_admin_attention":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('39_atleta_chiama_admin_attention', sqlerrm); end;
  begin perform public.admin_results_history(ev1); o := o || '{"40_atleta_chiama_admin_results_history":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('40_atleta_chiama_admin_results_history', sqlerrm); end;
  begin perform public.admin_athlete_extra(ua); o := o || '{"41_atleta_chiama_admin_athlete_extra":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('41_atleta_chiama_admin_athlete_extra', sqlerrm); end;
  begin perform public.admin_search('prova'); o := o || '{"42_atleta_chiama_admin_search":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('42_atleta_chiama_admin_search', sqlerrm); end;
  begin perform count(*) from public.admin_reserved_numbers(); o := o || '{"43_atleta_chiama_admin_reserved_numbers":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('43_atleta_chiama_admin_reserved_numbers', sqlerrm); end;
  begin perform public.admin_note_number(1, 'mio'); o := o || '{"44_atleta_chiama_admin_note_number":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('44_atleta_chiama_admin_note_number', sqlerrm); end;
  begin perform public.admin_notify_event(ev1, 'ciao'); o := o || '{"45_atleta_chiama_admin_notify_event":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('45_atleta_chiama_admin_notify_event', sqlerrm); end;
  begin perform count(*) from public.admin_event_messages(); o := o || '{"46_atleta_chiama_admin_event_messages":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('46_atleta_chiama_admin_event_messages', sqlerrm); end;
  -- Anche A ha ricevuto lo stesso messaggio: ognuno legge solo la sua copia.
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('47_A_legge_la_sua_copia', (select count(*) from public.my_event_messages()));

  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('48_registro', (select jsonb_object_agg(s.action, s.n) from (
    select l.action, count(*) as n from public.activity_log l
    where l.created_at = now() and l.action in ('event.message', 'number.note') group by l.action) s));
  raise exception 'ESITO %', o;
end $$;

-- Valori attesi:
--  01_da_rimborsare_in_piu                  "1 · cent 1200"
--  02_documenti_da_controllare_in_piu       1
--  03_segnalazioni_di_profili_in_piu        1
--  04_gare_da_sistemare                     ["Prova 25 passata · results_missing · 3", "Prova 25 domani · below_min · 1 su 5", "Prova 25 domani · no_start · 1", "Prova 25 vicina · signup_closed"]
--  05_dopo_il_salvataggio                   ["results_preview · 3"]
--  06_storia_prima_di_pubblicare            "false · results.save"
--  07_dopo_la_pubblicazione_righe_della_gara  0
--  08_storia                                "true · atleti 3 · bloccati 0 · results.publish di giometto, results.save di giometto"
--  09_con_una_gara_dopo                     "bloccati 1 · Prova 25 dopo (1)"
--  10_annullare_lo_stesso                   "later_results"
--  11_ultima_gara_si_puo_annullare          "bloccati 0"
--  12_scheda_di_A                           "risultati 2 · pagamenti 1 (to_refund, Prova 25 passata) · crediti 1 (half_price) · 5 km in 1500 s · invitati 0"
--  13_primo_risultato_di_A                  "finished · posto 1"
--  14_atleta_che_non_esiste                 "not_found"
--  15_cerca_prova_                          "atleti 3 · gare 0 · pagamenti 1"
--  16_cerca_Prova_25                        "atleti 0 · gare 4 · prima Prova 25 vicina"
--  17_cerca_#9001                           "prova_a · atleti 1 · gare 0 · pagamenti 1"
--  18_cerca_per_email                       "prova_b"
--  19_cerca_per_cognome                     "prova_a"
--  20_cerca_il_riferimento_del_pagamento    "1200"
--  21_una_lettera_sola                      {"events": [], "athletes": [], "payments": []}
--  22_cancelletto_senza_numero              0
--  23_il_percento_non_e_un_jolly            0
--  24_numeri_in_elenco                      100
--  25_nota                                  "nessuno · Tenuto per la prova"
--  26_stato_nella_tabella                   "held"
--  27_dopo_averlo_dato_a_B                  "prova_b · Tenuto per la prova"
--  28_nota_tolta                            "given · senza nota"
--  29_numero_101                            "invalid"
--  30_nota_troppo_lunga                     "too_long"
--  31_destinatari                           3
--  32_gara_senza_iscritti                   "no_recipients"
--  33_messaggio_vuoto                       "empty"
--  34_messaggio_troppo_lungo                "too_long"
--  35_gara_che_non_esiste                   "not_found"
--  36_ultimo_messaggio_mandato              "Prova 25 passata · Le foto della gara sono pronte. · 3 · da giometto"
--  37_C_legge                               "1 · Le foto della gara sono pronte."
--  38_C_nelle_notifiche                     ["event_message · Prova 25 passata · da leggere true"]
--  39_… 46_atleta_chiama_admin_…            "forbidden" (tutte e otto)
--  47_A_legge_la_sua_copia                  1
--  48_registro                              {"number.note": 2, "event.message": 1}
-- Note: 04 può avere le righe in un altro ordine solo se due gare finte avessero lo stesso orario (non succede).
--       12: il credito è quello a metà prezzo che nasce alla Tappa 2, dopo la prima gara pubblicata.
--       15: il pagamento finto è di prova_a, quindi «prova_» lo trova per nome utente.
