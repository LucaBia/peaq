-- PROVA A SECCO del blocco 44 (correzioni del 9 dicembre, gruppo db-b: iscrizioni, pagamenti, lista d'attesa, crediti,
-- avvisi, annullamento e correzione dei risultati, lista di controllo). Si esegue in coda al blocco 44 senza il suo
-- «commit» finale. Atleti e gare finti; alla fine un errore apposta annulla ogni cosa, blocco 44 compreso («ESITO {...}»).
-- Attenzione: sul database vero il lavoro «nuove gare» e i trigger toccano anche gli atleti veri (avvisi che poi si
-- annullano con l'errore finale); per questo i controlli contano solo gli atleti e le gare finti. Valori attesi in fondo.
do $$
declare
  adm uuid; pilota uuid := '431dd231-6d5a-4d22-99e7-b68c03f0eb5f'; pil0 text; piln0 integer;
  -- «Nuove gare» (P00) e avvisi sempre visibili (P27)
  o1 uuid := gen_random_uuid(); o2 uuid := gen_random_uuid(); t3 uuid := gen_random_uuid(); nw uuid := gen_random_uuid();
  -- Pagamenti e iscrizioni
  j uuid := gen_random_uuid(); x3 uuid := gen_random_uuid(); y3 uuid := gen_random_uuid();
  x9 uuid := gen_random_uuid(); w1 uuid := gen_random_uuid(); w2 uuid := gen_random_uuid(); w3 uuid := gen_random_uuid();
  a8 uuid := gen_random_uuid(); b8 uuid := gen_random_uuid(); c8 uuid := gen_random_uuid(); d8 uuid := gen_random_uuid(); f8 uuid := gen_random_uuid();
  g1 uuid := gen_random_uuid(); g2 uuid := gen_random_uuid(); g3 uuid := gen_random_uuid();
  k uuid := gen_random_uuid(); k2 uuid := gen_random_uuid(); l32 uuid := gen_random_uuid();
  -- Avvisi e risultati
  inv uuid := gen_random_uuid(); ind uuid := gen_random_uuid(); m uuid := gen_random_uuid(); z uuid := gen_random_uuid(); z2 uuid := gen_random_uuid();
  v uuid := gen_random_uuid();
  ids uuid[]; names text[];
  ef uuid; en uuid; et uuid; ec uuid; e2 uuid; e3 uuid; e69 uuid; p1e uuid; p2e uuid; ev8 uuid; ev8b uuid; ev65 uuid; ev13 uuid;
  eva uuid; evb uuid; ev30 uuid; r76 uuid; b76 uuid; c76 uuid; g76 uuid; ev77 uuid; ev78 uuid;
  pay uuid; cr uuid; x text; j2 jsonb; n integer; o jsonb := '{}'::jsonb;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  select md5(to_jsonb(e)::text) into pil0 from public.events e where e.id = pilota;
  select count(*) into piln0 from public.notifications where event_id = pilota;

  -- ══ 0. Lo script: colonne, lavoro pianificato, nessun avviso «nuova gara» mandato troppo presto (dati veri).
  o := o || jsonb_build_object(
    '00_colonne_forfeited_at', (select count(*) from information_schema.columns where table_schema = 'public' and column_name = 'forfeited_at'
      and table_name in ('payments', 'race_credits', 'discount_redemptions')),
    '00_lavoro_nuove_gare', (select count(*) from cron.job where jobname = 'peaq-nuove-gare'),
    '00_avvisi_prematuri', (select count(*) from public.notifications nn join public.events e on e.id = nn.event_id
      where nn.kind = 'new_race' and e.signup_mode = 'register' and now() < public.peaq_signup_opens(e, nn.user_id)));

  -- Atleti finti, tutti corsa, a Padova, registrati da 30 giorni (nw da adesso), con nome e cognome.
  ids := array[o1, o2, t3, nw, j, x3, y3, x9, w1, w2, w3, a8, b8, c8, d8, f8, g1, g2, g3, k, k2, l32, inv, ind, m, z, z2, v];
  names := array['o1', 'o2', 't3', 'nw', 'j', 'x3', 'y3', 'x9', 'w1', 'w2', 'w3', 'a8', 'b8', 'c8', 'd8', 'f8', 'g1', 'g2', 'g3', 'k', 'k2', 'l32', 'inv', 'ind', 'm', 'z', 'z2', 'v'];
  insert into auth.users (id, email) select t.u, 'prova44-' || t.nm || '@peaq.invalid' from unnest(ids, names) as t(u, nm);
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at)
    select t.u, 'prova44_' || t.nm, 'it-padova', 'run', now() - interval '30 days' from unnest(ids, names) as t(u, nm);
  update public.athlete_profiles set onboarding_completed_at = now() where user_id = nw;
  insert into public.athlete_details (user_id, first_name, last_name) select u, 'Prova', 'Quarantaquattro' from unnest(ids) u
    on conflict (user_id) do update set first_name = excluded.first_name, last_name = excluded.last_name;
  insert into public.athlete_progression (user_id) select u from unnest(ids) u on conflict do nothing;
  update public.athlete_progression set xp = 450, level = 3 where user_id = t3;

  -- ══ 1. «Nuove gare» (P00). Iscrizione completa: lontana (si apre tra 32 giorni), vicina (aperta), Tappa 3 (aperta solo
  --       dalla Tappa 3, un giorno prima degli altri); conferma gratuita: subito, come prima.
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity)
    values ('Prova 44 · lontana', 'run', now() + interval '60 days', 'published', 'register', true, 50) returning id into ef;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity)
    values ('Prova 44 · vicina', 'run', now() + interval '10 days', 'published', 'register', true, 50) returning id into en;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, registration_opens_at)
    values ('Prova 44 · Tappa 3', 'run', now() + interval '20 days', 'published', 'register', true, 50, now() + interval '12 hours') returning id into et;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity)
    values ('Prova 44 · conferma', 'run', now() + interval '60 days', 'published', 'choose_league', true, 50) returning id into ec;
  o := o || jsonb_build_object(
    '01_P00_lontana_subito', (select count(*) from public.notifications where kind = 'new_race' and event_id = ef and user_id in (o1, o2, t3, nw)),
    '02_P00_vicina_subito', (select count(*) from public.notifications where kind = 'new_race' and event_id = en and user_id in (o1, o2, t3, nw)),
    '03_P00_tappa3_subito', (select jsonb_agg(p.username order by p.username) from public.notifications nn join public.athlete_profiles p on p.user_id = nn.user_id
      where nn.kind = 'new_race' and nn.event_id = et and nn.user_id in (o1, o2, t3, nw)),
    '04_P00_conferma_subito', (select count(*) from public.notifications where kind = 'new_race' and event_id = ec and user_id in (o1, o2, t3, nw)));
  -- La lontana apre adesso (un'ora fa): ci pensa il lavoro, non il trigger. nw si è registrato dopo l'apertura.
  update public.events set registration_opens_at = now() - interval '1 hour' where id = ef;
  n := public.peaq_cron_new_races();
  o := o || jsonb_build_object('05_P00_lontana_dopo_il_lavoro', (select jsonb_agg(p.username order by p.username) from public.notifications nn
      join public.athlete_profiles p on p.user_id = nn.user_id where nn.kind = 'new_race' and nn.event_id = ef and nn.user_id in (o1, o2, t3, nw)),
    '06_P00_tappa3_dopo_il_lavoro', (select count(*) from public.notifications where kind = 'new_race' and event_id = et and user_id in (o1, o2, t3, nw)));
  n := public.peaq_cron_new_races();
  o := o || jsonb_build_object('07_P00_seconda_volta', (select count(*) from public.notifications where kind = 'new_race' and event_id = ef and user_id in (o1, o2, t3, nw)),
    '08_P00_registro', (select count(*) >= 1 from public.activity_log where action = 'system.new_race' and target_id = ef::text));

  -- ══ 2. Avvisi dentro l'app sempre visibili (P27): o1 spegne tutti gli interruttori, vede lo stesso ogni avviso.
  insert into public.notification_preferences (user_id, results, new_followers, new_races, lobby_opening) values (o1, false, false, false, false)
    on conflict (user_id) do update set results = false, new_followers = false, new_races = false, lobby_opening = false;
  insert into public.notifications (user_id, kind, event_id) values (o1, 'race_result', en), (o1, 'lobby_open', en);
  insert into public.notifications (user_id, kind, actor_id) values (o1, 'new_follower', o2);
  perform set_config('request.jwt.claims', json_build_object('sub', o1, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('09_P27_tipi_visti_da_o1', (select jsonb_agg(distinct q.kind order by q.kind) from public.my_notifications() q));

  -- ══ 3. Pagamento arrivato dopo l'annullamento (P02).
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, price_cents, payment_url)
    values ('Prova 44 · pagamento', 'run', now() + interval '10 days', 'published', 'register', true, 10, 1500, 'https://pagamenti.example/prova44') returning id into e2;
  perform set_config('request.jwt.claims', json_build_object('sub', j, 'role', 'authenticated')::text, true);
  x := public.register_for_event(e2, 'collina', 'Mamma', '+39 333 1234567');
  select p.id into pay from public.payments p join public.registrations r on r.id = p.registration_id where r.event_id = e2 and r.user_id = j;
  x := x || ' / ' || public.cancel_registration(e2);
  o := o || jsonb_build_object('10_P02_iscritto_e_annullato', x || ' · pagamento ' || (select status from public.payments where id = pay));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_payment(pay, 'paid', 'Bonifico');
  o := o || jsonb_build_object('11_P02_arrivato_dopo', (select p.status || ' · ' || r.status from public.payments p join public.registrations r on r.id = p.registration_id where p.id = pay),
    '12_P02_registro', (select l.details->>'to_refund' from public.activity_log l where l.action = 'payment.paid' and l.target_id = j::text order by l.id desc limit 1));
  perform public.admin_set_payment(pay, 'refunded');
  o := o || jsonb_build_object('13_P02_rimborsato', (select status from public.payments where id = pay));
  begin perform public.admin_set_payment(pay, 'paid'); o := o || '{"14_P02_pagato_da_rimborsato":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('14_P02_pagato_da_rimborsato', sqlerrm); end;

  -- ══ 4. Offerta mai oltre la chiusura (P03): via tra 30 ore, iscrizioni chiuse tra 6. Un posto, x3 lo lascia, y3 è in attesa.
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity)
    values ('Prova 44 · chiude presto', 'run', now() + interval '30 hours', 'published', 'register', true, 1) returning id into e3;
  perform set_config('request.jwt.claims', json_build_object('sub', x3, 'role', 'authenticated')::text, true);
  x := public.register_for_event(e3, 'collina', 'Mamma', '+39 333 1234567');
  perform set_config('request.jwt.claims', json_build_object('sub', y3, 'role', 'authenticated')::text, true);
  x := x || ' / ' || public.register_for_event(e3, 'collina', 'Mamma', '+39 333 1234567');
  perform set_config('request.jwt.claims', json_build_object('sub', x3, 'role', 'authenticated')::text, true);
  x := x || ' / ' || public.cancel_registration(e3);
  o := o || jsonb_build_object('15_P03_percorso', x,
    '16_P03_offerta', (select jsonb_build_array(r.status, round(extract(epoch from r.offered_until - now()) / 3600), r.offered_until = public.peaq_signup_closes(e))
      from public.registrations r join public.events e on e.id = r.event_id where r.event_id = e3 and r.user_id = y3));

  -- ══ 5. Offerta che salta chi è in pausa o sospeso (P69). w1 ha due assenze recenti, w2 è sospeso, w3 no; in fila w1, w2, w3.
  insert into public.events (title, discipline, starts_at, status) values ('Prova 44 · saltata 1', 'run', now() - interval '3 days', 'published') returning id into p1e;
  insert into public.events (title, discipline, starts_at, status) values ('Prova 44 · saltata 2', 'run', now() - interval '20 days', 'published') returning id into p2e;
  insert into public.registrations (event_id, user_id, status) values (p1e, w1, 'dns'), (p2e, w1, 'dns');
  insert into public.account_suspensions (user_id, reason, suspended_by) values (w2, 'Prova 44', adm);
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity)
    values ('Prova 44 · lista d''attesa', 'run', now() + interval '10 days', 'published', 'register', true, 1) returning id into e69;
  insert into public.registrations (event_id, user_id, status, league_snapshot) values (e69, x9, 'confirmed', 'collina');
  insert into public.registrations (event_id, user_id, status, league_snapshot, created_at, updated_at) values
    (e69, w1, 'waiting', 'collina', now() - interval '3 hours', now() - interval '3 hours'),
    (e69, w2, 'waiting', 'collina', now() - interval '2 hours', now() - interval '2 hours'),
    (e69, w3, 'waiting', 'collina', now() - interval '1 hour', now() - interval '1 hour');
  o := o || jsonb_build_object('17_P69_w1_in_pausa', (public.peaq_absences(w1)->>'pause_until') is not null, '18_P69_w2_sospeso', public.peaq_suspended(w2));
  perform set_config('request.jwt.claims', json_build_object('sub', x9, 'role', 'authenticated')::text, true);
  perform public.cancel_registration(e69);
  o := o || jsonb_build_object(
    '19_P69_stati', (select jsonb_object_agg(p.username, r.status) from public.registrations r join public.athlete_profiles p on p.user_id = r.user_id
      where r.event_id = e69 and r.user_id in (w1, w2, w3)),
    '20_P69_avvisi_offerta', (select jsonb_agg(p.username) from public.notifications nn join public.athlete_profiles p on p.user_id = nn.user_id
      where nn.kind = 'waitlist_offer' and nn.event_id = e69));

  -- ══ 6. Posti contati dal pannello come dall'atleta (P08). Gara da 2 posti: a8 confermato, b8 deve pagare.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, price_cents)
    values ('Prova 44 · due posti', 'run', now() + interval '10 days', 'published', 'register', true, 2, 1000) returning id into ev8;
  insert into public.registrations (event_id, user_id, status, league_snapshot) values (ev8, a8, 'confirmed', 'collina'), (ev8, b8, 'pending_payment', 'collina');
  begin perform public.admin_set_registration(ev8, c8, 'confirmed', 'collina'); o := o || '{"21_P08_aggiungi_con_chi_deve_pagare":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('21_P08_aggiungi_con_chi_deve_pagare', sqlerrm); end;
  perform public.admin_set_registration(ev8, b8, 'confirmed', 'collina');
  o := o || jsonb_build_object('22_P08_conferma_chi_deve_pagare', (select status from public.registrations where event_id = ev8 and user_id = b8));
  -- Seconda gara da 2 posti: a8 confermato, d8 con un'offerta valida, f8 aveva annullato («Rimetti in gara»).
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, price_cents)
    values ('Prova 44 · offerta', 'run', now() + interval '10 days', 'published', 'register', true, 2, 1000) returning id into ev8b;
  insert into public.registrations (event_id, user_id, status, league_snapshot, offered_until) values
    (ev8b, a8, 'confirmed', 'collina', null), (ev8b, d8, 'offered', 'collina', now() + interval '5 hours'), (ev8b, f8, 'cancelled_by_user', 'collina', null);
  begin perform public.admin_set_registration(ev8b, f8, 'confirmed', 'collina'); o := o || '{"23_P08_rimetti_in_gara_con_offerta":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('23_P08_rimetti_in_gara_con_offerta', sqlerrm); end;
  perform public.admin_set_registration(ev8b, d8, 'confirmed', 'collina');
  o := o || jsonb_build_object('24_P08_conferma_chi_ha_l_offerta', (select status from public.registrations where event_id = ev8b and user_id = d8));

  -- ══ 7. «Togli dalla gara» per chi deve pagare, chi è in attesa e chi ha un'offerta (P65). Un posto: g1 deve pagare, g2 e g3 in attesa.
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, price_cents, payment_url)
    values ('Prova 44 · togli', 'run', now() + interval '10 days', 'published', 'register', true, 1, 1000, 'https://pagamenti.example/prova44') returning id into ev65;
  perform set_config('request.jwt.claims', json_build_object('sub', g1, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ev65, 'collina', 'Mamma', '+39 333 1234567');
  perform set_config('request.jwt.claims', json_build_object('sub', g2, 'role', 'authenticated')::text, true);
  x := x || ' / ' || public.register_for_event(ev65, 'collina', 'Mamma', '+39 333 1234567');
  perform set_config('request.jwt.claims', json_build_object('sub', g3, 'role', 'authenticated')::text, true);
  x := x || ' / ' || public.register_for_event(ev65, 'collina', 'Mamma', '+39 333 1234567');
  -- Nella prova tutto succede nello stesso istante: g2 è entrato in lista prima di g3.
  update public.registrations set created_at = now() - interval '2 minutes', updated_at = now() - interval '2 minutes' where event_id = ev65 and user_id = g2;
  update public.registrations set created_at = now() - interval '1 minute', updated_at = now() - interval '1 minute' where event_id = ev65 and user_id = g3;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_registration(ev65, g1, 'cancelled_by_admin');
  o := o || jsonb_build_object('25_P65_iscrizioni', x,
    '26_P65_tolto_chi_deve_pagare', (select jsonb_build_array(
      (select status from public.registrations where event_id = ev65 and user_id = g1),
      (select p.status from public.payments p join public.registrations r on r.id = p.registration_id where r.event_id = ev65 and r.user_id = g1),
      (select status from public.registrations where event_id = ev65 and user_id = g2))));
  perform public.admin_set_registration(ev65, g3, 'cancelled_by_admin');
  perform public.admin_set_registration(ev65, g2, 'cancelled_by_admin');
  o := o || jsonb_build_object(
    '27_P65_tolti_in_attesa_e_con_offerta', (select jsonb_build_array(
      (select status from public.registrations where event_id = ev65 and user_id = g3), (select status from public.registrations where event_id = ev65 and user_id = g2))),
    '28_P65_registro', (select jsonb_agg(l.details->>'from' order by l.id) from public.activity_log l
      where l.action = 'registration.cancel' and l.target_id in (g1::text, g2::text, g3::text) and l.details ? 'from'));

  -- ══ 8. Annullare in ritardo, iscriversi di nuovo, annullare ancora (P13). Via tra 40 ore: rimborso fino a 8 ore fa,
  --       iscrizioni aperte per altre 16 ore. k usa un credito a metà prezzo, k2 un codice del 10%.
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, price_cents, payment_url)
    values ('Prova 44 · ripensamento', 'run', now() + interval '40 hours', 'published', 'register', true, 10, 2000, 'https://pagamenti.example/prova44') returning id into ev13;
  insert into public.race_credits (user_id, source, kind, expires_at) values (k, 'invited_first_race', 'half_price', now() + interval '1 year') returning id into cr;
  perform set_config('request.jwt.claims', json_build_object('sub', k, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ev13, 'collina', 'Mamma', '+39 333 1234567');
  select p.id into pay from public.payments p join public.registrations r on r.id = p.registration_id where r.event_id = ev13 and r.user_id = k;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_payment(pay, 'paid');
  perform set_config('request.jwt.claims', json_build_object('sub', k, 'role', 'authenticated')::text, true);
  x := x || ' / ' || public.cancel_registration(ev13);
  o := o || jsonb_build_object('29_P13_prima_iscrizione', x,
    '30_P13_dopo_il_primo_annullamento', (select jsonb_build_array(p.status, p.forfeited_at is not null,
      (select c.used_registration_id is not null and c.forfeited_at is not null from public.race_credits c where c.id = cr)) from public.payments p where p.id = pay));
  x := public.register_for_event(ev13, 'collina', 'Mamma', '+39 333 1234567');
  o := o || jsonb_build_object('31_P13_nuova_iscrizione', x || ' · ' || (select price_cents from public.registrations where event_id = ev13 and user_id = k));
  j2 := public.event_registration(ev13);
  o := o || jsonb_build_object('32_P13_vista_dall_app', jsonb_build_array(j2->>'payment_status', j2->>'code'));
  x := public.cancel_registration(ev13);
  o := o || jsonb_build_object('33_P13_secondo_annullamento', x,
    '34_P13_dopo_il_secondo', jsonb_build_array((select status from public.payments where id = pay),
      (select c.used_registration_id is not null from public.race_credits c where c.id = cr),
      (select count(*) from public.payments where user_id = k and status = 'to_refund')));
  -- k2 con il codice.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_create_discount_code('PROVA44K', 10, null, ev13);
  perform set_config('request.jwt.claims', json_build_object('sub', k2, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ev13, 'collina', 'Papà', '+39 333 7654321', false, 'PROVA44K');
  select p.id into pay from public.payments p join public.registrations r on r.id = p.registration_id where r.event_id = ev13 and r.user_id = k2;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_payment(pay, 'paid');
  perform set_config('request.jwt.claims', json_build_object('sub', k2, 'role', 'authenticated')::text, true);
  x := x || ' · ' || (select price_cents from public.registrations where event_id = ev13 and user_id = k2) || ' / ' || public.cancel_registration(ev13);
  x := x || ' / ' || public.register_for_event(ev13, 'collina', 'Papà', '+39 333 7654321');
  j2 := public.event_registration(ev13);
  x := x || ' · codice ' || coalesce(j2->>'code', 'nessuno') || ' / ' || public.cancel_registration(ev13);
  o := o || jsonb_build_object('35_P13_codice_percorso', x,
    '36_P13_codice_resta_usato', (select jsonb_build_array(u.released_at is null, u.forfeited_at is not null) from public.discount_redemptions u
      join public.discount_codes d on d.id = u.code_id where d.code = 'PROVA44K' and u.user_id = k2),
    '37_P13_codice_di_nuovo', public.check_discount_code(ev13, 'PROVA44K')->>'status',
    '38_P13_pagamento_del_codice', (select status from public.payments where id = pay));

  -- ══ 9. Un credito alla volta (P32): l32 ha un credito a metà prezzo e si iscrive a due gare da 10 €.
  insert into public.race_credits (user_id, source, kind, expires_at) values (l32, 'invited_first_race', 'half_price', now() + interval '1 year');
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, price_cents) values ('Prova 44 · A', 'run', now() + interval '10 days', 'published', 'register', true, 1000) returning id into eva;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, price_cents) values ('Prova 44 · B', 'run', now() + interval '10 days', 'published', 'register', true, 1000) returning id into evb;
  perform set_config('request.jwt.claims', json_build_object('sub', l32, 'role', 'authenticated')::text, true);
  perform public.register_for_event(eva, 'collina', 'Mamma', '+39 333 1234567');
  o := o || jsonb_build_object('39_P32_blocco_dei_crediti_tenuto', exists (select 1 from pg_locks lk
      where lk.locktype = 'advisory' and lk.pid = pg_backend_pid() and lk.objsubid = 1
        and lk.classid = ((hashtext('peaq_credits_' || l32::text)::bigint >> 32) & 4294967295)::oid
        and lk.objid = (hashtext('peaq_credits_' || l32::text)::bigint & 4294967295)::oid));
  perform public.register_for_event(evb, 'collina', 'Mamma', '+39 333 1234567');
  o := o || jsonb_build_object('40_P32_prezzi', (select jsonb_build_array(
    (select price_cents from public.registrations where event_id = eva and user_id = l32), (select price_cents from public.registrations where event_id = evb and user_id = l32))));

  -- ══ 10. «Nuova Tappa» con gli XP dell'invito (P30). inv ha 150 XP e un risultato in anteprima nella gara che si sta
  --        pubblicando (blocco tenuto); l'invitato ind finisce la prima gara: +100 a inv, Tappa 2.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status) values ('Prova 44 · invito', 'run', now() - interval '1 day', 'published') returning id into ev30;
  insert into public.results (event_id, user_id, discipline, status, position_wave, version, state) values (ev30, inv, 'run', 'finished', 1, 1, 'preview');
  insert into public.invites (inviter_id, invited_user_id) values (inv, ind);
  update public.athlete_progression set xp = 150, level = 1 where user_id = inv;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || ev30::text));
  perform public.peaq_invite_reward(ind, ev30);
  o := o || jsonb_build_object('41_P30_avviso_dall_invito', (select jsonb_build_object('stage', nn.stage, 'event', nn.event_id, 'xp', nn.xp_gained)
      from public.notifications nn where nn.user_id = inv and nn.kind = 'new_stage' and nn.stage = 2),
    '42_P30_variabile_pulita', coalesce(current_setting('peaq.xp_source', true), ''));
  -- Gli XP della gara invece portano gara e XP (come nel blocco 37): 250 → 500, Tappa 3.
  update public.athlete_progression set xp = 500, level = 3 where user_id = inv;
  o := o || jsonb_build_object('43_P30_avviso_dalla_gara', (select jsonb_build_object('stage', nn.stage, 'event_giusta', nn.event_id = ev30, 'xp', nn.xp_gained)
      from public.notifications nn where nn.user_id = inv and nn.kind = 'new_stage' and nn.stage = 3));

  -- ══ 11. Annullare con una gara dopo in un altro sport (P76): m ha la corsa r76 e dopo la bici b76.
  insert into public.events (title, discipline, starts_at, status) values ('Prova 44 · corsa', 'run', now() - interval '10 days', 'published') returning id into r76;
  insert into public.events (title, discipline, starts_at, status) values ('Prova 44 · bici', 'bike', now() - interval '5 days', 'published') returning id into b76;
  insert into public.results (event_id, user_id, discipline, status, position_wave, version, state, published_at, details) values
    (r76, m, 'run', 'finished', 1, 1, 'published', now() - interval '10 days', '{"registration_status": "confirmed"}'),
    (b76, m, 'bike', 'finished', 1, 1, 'published', now() - interval '5 days', '{"registration_status": "confirmed"}');
  begin perform public.admin_unpublish_results(r76); o := o || '{"44_P76_annullare_con_bici_dopo":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('44_P76_annullare_con_bici_dopo', sqlerrm); end;
  o := o || jsonb_build_object('45_P76_pannello', public.admin_results_history(r76)->'blocked_athletes');
  -- Correzione (P76): z e z2 «non partiti» alla corsa c76 diventano arrivati. z ha già preso il +100 della prima gara
  -- nella bici g76, dopo; z2 no.
  insert into public.events (title, discipline, starts_at, status) values ('Prova 44 · corsa da correggere', 'run', now() - interval '10 days', 'published') returning id into c76;
  insert into public.events (title, discipline, starts_at, status) values ('Prova 44 · bici dopo', 'bike', now() - interval '5 days', 'published') returning id into g76;
  insert into public.results (event_id, user_id, discipline, status, version, state, published_at, details)
    select c76, u, 'run', 'dns', 1, 'published', now() - interval '10 days',
      '{"registration_status": "confirmed", "rated": false, "xp_lines": [], "before": {"had_row": false, "rated_races": 0, "protection_left": 0, "xp": 0, "events_completed": 0}}'::jsonb
    from unnest(array[z, z2]) u;
  insert into public.results (event_id, user_id, discipline, status, position_wave, version, state, published_at, xp_earned, details)
    values (g76, z, 'bike', 'finished', 1, 1, 'published', now() - interval '5 days', 200,
      '{"registration_status": "confirmed", "xp_lines": [{"k": "finished", "xp": 100}, {"k": "first_race", "xp": 100}]}');
  perform public.admin_save_correction(c76, jsonb_build_array(jsonb_build_object('user_id', z, 'status', 'finished', 'place', 1),
    jsonb_build_object('user_id', z2, 'status', 'finished', 'place', 2)));
  o := o || jsonb_build_object('46_P76_correzione_prima_gara', (select jsonb_object_agg(p.username, q.xp_lines @> '[{"k": "first_race"}]'::jsonb)
    from public.admin_correction_preview(c76) q join public.athlete_profiles p on p.user_id = q.user_id));

  -- ══ 12. Avviso di assenza (P77): v non parte, poi si annulla, si ripubblica e si corregge in «arrivato».
  insert into public.events (title, discipline, starts_at, status, capacity) values ('Prova 44 · assenza', 'run', now() - interval '2 days', 'published', 10) returning id into ev77;
  insert into public.registrations (event_id, user_id, status, league_snapshot) values (ev77, v, 'confirmed', 'collina');
  perform public.admin_save_results(ev77, jsonb_build_array(jsonb_build_object('user_id', v, 'status', 'dns')));
  perform public.admin_publish_results(ev77, false);
  o := o || jsonb_build_object('47_P77_dopo_la_pubblicazione', (select count(*) from public.notifications where user_id = v and event_id = ev77 and kind in ('absence_warning', 'absence_pause')));
  perform public.admin_unpublish_results(ev77);
  o := o || jsonb_build_object('48_P77_dopo_l_annullamento', (select count(*) from public.notifications where user_id = v and event_id = ev77 and kind in ('absence_warning', 'absence_pause')));
  perform public.admin_publish_results(ev77, false);
  o := o || jsonb_build_object('49_P77_ripubblicata', (select count(*) from public.notifications where user_id = v and event_id = ev77 and kind in ('absence_warning', 'absence_pause')));
  perform public.admin_save_correction(ev77, jsonb_build_array(jsonb_build_object('user_id', v, 'status', 'finished', 'place', 1)));
  perform public.admin_publish_correction(ev77);
  o := o || jsonb_build_object('50_P77_dopo_la_correzione', (select count(*) || ' · ' || (select status from public.registrations where event_id = ev77 and user_id = v)
    from public.notifications where user_id = v and event_id = ev77 and kind in ('absence_warning', 'absence_pause')));

  -- ══ 13. Gara creata già «Pubblicata» dal pannello (P78): con il ruolo dei siti no, in bozza sì; dall'editor SQL sì.
  perform set_config('role', 'authenticated', true);
  begin insert into public.events (title, discipline, starts_at, status, capacity) values ('Prova 44 · pubblicata dal pannello', 'run', now() + interval '30 days', 'published', 20);
    o := o || '{"51_P78_creata_pubblicata_dal_sito":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('51_P78_creata_pubblicata_dal_sito', sqlerrm); end;
  insert into public.events (title, discipline, starts_at, status, capacity) values ('Prova 44 · bozza dal pannello', 'run', now() + interval '30 days', 'draft', 20) returning id into ev78;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('52_P78_bozza_dal_sito', (select status from public.events where id = ev78));
  insert into public.events (title, discipline, starts_at, status) values ('Prova 44 · pubblicata da SQL', 'run', now() + interval '30 days', 'published') returning id into ev78;
  o := o || jsonb_build_object('53_P78_da_sql', (select status from public.events where id = ev78));

  -- ══ 14. Permessi e gara pilota.
  o := o || jsonb_build_object(
    '54_funzioni_interne_non_chiamabili', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('peaq_cron_new_races', 'peaq_waitlist_offer', 'peaq_close_registration', 'peaq_invite_reward', 'peaq_compute_core')
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
    '55_funzioni_admin_e_atleta_non_per_anon', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('admin_set_payment', 'admin_set_registration', 'admin_unpublish_results', 'admin_results_history', 'admin_publish_correction',
        'register_for_event', 'cancel_registration', 'event_registration', 'my_notifications')
      and has_function_privilege('anon', p.oid, 'execute')),
    '56_pilota_intatta', (select md5(to_jsonb(e)::text) = pil0 from public.events e where e.id = pilota)
      and (select count(*) from public.notifications where event_id = pilota) = piln0);

  raise exception 'ESITO %', o;
end $$;

-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI
--  00_colonne_forfeited_at                    3
--  00_lavoro_nuove_gare                       1
--  00_avvisi_prematuri                        0                        (dati veri: tolti dallo script)
--  01_P00_lontana_subito                      0                        (iscrizioni aperte tra 32 giorni: niente avviso)
--  02_P00_vicina_subito                       4                        (aperte da 18 giorni: tutti e quattro, anche nw)
--  03_P00_tappa3_subito                       ["prova44_t3"]           (aperta un giorno prima dalla Tappa 3)
--  04_P00_conferma_subito                     4                        (conferma gratuita: come prima)
--  05_P00_lontana_dopo_il_lavoro              ["prova44_o1", "prova44_o2", "prova44_t3"]  (nw si è registrato dopo l'apertura)
--  06_P00_tappa3_dopo_il_lavoro               1                        (per gli altri non è ancora aperta)
--  07_P00_seconda_volta                       3                        (nessun avviso doppio)
--  08_P00_registro                            true
--  09_P27_tipi_visti_da_o1                    ["lobby_open", "new_follower", "new_race", "race_result"]  (interruttori spenti, avvisi visibili)
--  10_P02_iscritto_e_annullato                "pending_payment / cancelled · pagamento failed"
--  11_P02_arrivato_dopo                       "to_refund · cancelled_by_user"
--  12_P02_registro                            "true"
--  13_P02_rimborsato                          "refunded"
--  14_P02_pagato_da_rimborsato                "invalid_status"
--  15_P03_percorso                            "confirmed / waiting / cancelled"
--  16_P03_offerta                             ["offered", 6, true]     (6 ore, fino alla chiusura delle iscrizioni, non 12)
--  17_P69_w1_in_pausa                         true
--  18_P69_w2_sospeso                          true
--  19_P69_stati                               {"prova44_w1": "waiting", "prova44_w2": "waiting", "prova44_w3": "offered"}
--  20_P69_avvisi_offerta                      ["prova44_w3"]
--  21_P08_aggiungi_con_chi_deve_pagare        "full"
--  22_P08_conferma_chi_deve_pagare            "confirmed"              (il suo posto non conta due volte)
--  23_P08_rimetti_in_gara_con_offerta         "full"
--  24_P08_conferma_chi_ha_l_offerta           "confirmed"
--  25_P65_iscrizioni                          "pending_payment / waiting / waiting"
--  26_P65_tolto_chi_deve_pagare               ["cancelled_by_admin", "failed", "offered"]  (il posto passa a g2)
--  27_P65_tolti_in_attesa_e_con_offerta       ["cancelled_by_admin", "cancelled_by_admin"]
--  28_P65_registro                            ["pending_payment", "waiting", "offered"]
--  29_P13_prima_iscrizione                    "pending_payment / no_refund"
--  30_P13_dopo_il_primo_annullamento          ["paid", true, true]     (pagamento e credito restano spesi e segnati)
--  31_P13_nuova_iscrizione                    "pending_payment · 2000" (il credito non torna: prezzo pieno)
--  32_P13_vista_dall_app                      ["pending", null]
--  33_P13_secondo_annullamento                "cancelled"              (non «refund»)
--  34_P13_dopo_il_secondo                     ["paid", true, 0]        (il primo pagamento non diventa «da rimborsare»)
--  35_P13_codice_percorso                     "pending_payment · 1800 / no_refund / pending_payment · codice nessuno / cancelled"
--  36_P13_codice_resta_usato                  [true, true]
--  37_P13_codice_di_nuovo                     "used"
--  38_P13_pagamento_del_codice                "paid"
--  39_P32_blocco_dei_crediti_tenuto           true
--  40_P32_prezzi                              [500, 1000]
--  41_P30_avviso_dall_invito                  {"xp": null, "event": null, "stage": 2}
--  42_P30_variabile_pulita                    ""
--  43_P30_avviso_dalla_gara                   {"xp": 250, "stage": 3, "event_giusta": true}
--  44_P76_annullare_con_bici_dopo             "later_results"
--  45_P76_pannello                            1
--  46_P76_correzione_prima_gara               {"prova44_z": false, "prova44_z2": true}
--  47_P77_dopo_la_pubblicazione               1
--  48_P77_dopo_l_annullamento                 0
--  49_P77_ripubblicata                        1
--  50_P77_dopo_la_correzione                  "0 · finished"
--  51_P78_creata_pubblicata_dal_sito          "publish_incomplete: starts"
--  52_P78_bozza_dal_sito                      "draft"
--  53_P78_da_sql                              "published"
--  54_funzioni_interne_non_chiamabili         0
--  55_funzioni_admin_e_atleta_non_per_anon    0
--  56_pilota_intatta                          true
