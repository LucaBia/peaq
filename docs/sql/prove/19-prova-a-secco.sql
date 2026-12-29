-- PROVA A SECCO del blocco 19 (iscrizione a pagamento). Atleti e gare finti; alla fine un errore apposta annulla tutto («ESITO {...}»).
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); d uuid := gen_random_uuid();
  ev uuid; ev2 uuid; ev3 uuid; o jsonb := '{}'::jsonb; pay uuid; x text;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid'), (b, 'prova-b@peaq.invalid'), (c, 'prova-c@peaq.invalid'), (d, 'prova-d@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', 'it-padova', 'run', 9001, now()), (b, 'prova_b', 'IT', 'it-padova', 'run', 9002, now()),
         (c, 'prova_c', 'IT', 'it-padova', 'run', 9003, now()), (d, 'prova_d', 'IT', 'it-padova', 'run', 9004, now());
  insert into public.athlete_progression (user_id) values (a), (b), (c), (d) on conflict do nothing;
  update public.athlete_progression set level = 2 where user_id = a;   -- credito a metà prezzo
  update public.athlete_progression set level = 5 where user_id = d;   -- priorità in lista d'attesa (e un credito a metà prezzo)
  o := o || jsonb_build_object('01_crediti_dopo_la_tappa_2', (select count(*) from public.race_credits where user_id = a and kind = 'half_price'));

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, price_cents, payment_url)
  values ('Gara a pagamento', 'run', now() + interval '10 days', 'published', 'register', true, 2, 2000, 'https://pagamenti.example/gara') returning id into ev;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open)
  values ('Gara tra un mese', 'run', now() + interval '28 days 12 hours', 'published', 'register', true) returning id into ev2;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, price_cents)
  values ('Gara tra 30 ore', 'run', now() + interval '30 hours', 'published', 'register', true, 2000) returning id into ev3;

  -- 1. A: senza contatto di emergenza no; poi paga metà grazie al credito.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin perform public.register_for_event(ev, null, '', ''); o := o || '{"02_senza_contatto":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('02_senza_contatto', sqlerrm); end;
  x := public.register_for_event(ev, null, 'Mamma', '+39 333 1234567');
  o := o || jsonb_build_object('03_A_iscritto', x || ' · ' || (public.event_registration(ev)->>'my_price_cents') || ' cent · link ' || (public.event_registration(ev)->>'payment_url'));
  begin perform public.register_for_event(ev2, null, 'Mamma', '+39 333 1234567'); o := o || '{"04_iscrizioni_non_ancora_aperte":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('04_iscrizioni_non_ancora_aperte', sqlerrm); end;
  -- 2. B paga intero; C e D in lista d'attesa, D davanti perché è alla Tappa 5.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ev, null, 'Papà', '3331234567');
  o := o || jsonb_build_object('05_B_iscritto', x || ' · ' || (public.event_registration(ev)->>'my_price_cents'));
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ev, null, 'Zia', '3331234567');
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  x := x || ' / ' || public.register_for_event(ev, null, 'Zio', '3331234567');
  o := o || jsonb_build_object('06_C_e_D', x, '07_posto_in_fila_di_D', public.event_registration(ev)->'waiting_position');
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('08_posto_in_fila_di_C', public.event_registration(ev)->'waiting_position');

  -- 3. L'admin segna pagato A; B annulla prima di pagare: il posto va a D per 12 ore, con un avviso.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  select id into pay from public.admin_list_payments(ev) p where p.user_id = a;
  perform public.admin_set_payment(pay, 'paid', 'bonifico');
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('09_B_annulla_prima_di_pagare', public.cancel_registration(ev));
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('10_D_ha_l_offerta', public.event_registration(ev)->>'status',
    '11_avviso_a_D', (select count(*) from public.my_notifications() n where n.kind = 'waitlist_offer'));
  x := public.register_for_event(ev, null, 'Zio', '3331234567');
  o := o || jsonb_build_object('12_D_accetta', x || ' · ' || (public.event_registration(ev)->>'my_price_cents'));

  -- 4. A (pagato) annulla 10 giorni prima: rimborso, il credito torna, il posto va a C.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  x := public.cancel_registration(ev);   -- in un'istruzione a parte: la lettura sotto deve vedere il dopo
  o := o || jsonb_build_object('13_A_annulla_in_tempo', x, '14_credito_tornato', public.event_registration(ev)->'half_credits');
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('15_C_ha_l_offerta', public.event_registration(ev)->>'status');
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('16_pagamento_di_A', (select status from public.admin_list_payments(ev) p where p.id = pay));
  perform public.admin_set_payment(pay, 'refunded');

  -- 5. Tappa 3: iscrizione un giorno prima degli altri (gara gratis: confermata subito).
  perform set_config('role', 'postgres', true);
  update public.athlete_progression set level = 3 where user_id = a;
  update public.athlete_progression set level = 12 where user_id = c;   -- gara gratis
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('17_Tappa_3_un_giorno_prima', public.register_for_event(ev2, null, 'Mamma', '3331234567'));

  -- 6. Annullare a meno di 48 ore: niente rimborso. Gara gratis con il credito della Tappa 12.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.register_for_event(ev3, null, 'Papà', '3331234567');
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  select id into pay from public.admin_list_payments(ev3) p where p.user_id = b;
  perform public.admin_set_payment(pay, 'paid');
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('18_B_annulla_tardi', public.cancel_registration(ev3));
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ev3, null, 'Zia', '3331234567', true);
  o := o || jsonb_build_object('19_C_usa_la_gara_gratis', x || ' · ' || (public.event_registration(ev3)->>'my_price_cents'));

  -- 7. Gara annullata: iscrizioni chiuse, pagamento di D non più atteso; i pagamenti restano privati.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  update public.events set status = 'cancelled' where id = ev;
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('20_pagamenti_visti_da_D', (select count(*) from public.payments), '21_di_cui_suoi', (select count(*) from public.payments where user_id = d));
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('22_dopo_gara_annullata', (select jsonb_object_agg(pr.username, r.status) from public.registrations r join public.athlete_profiles pr on pr.user_id = r.user_id where r.event_id = ev),
    '23_pagamento_di_D', (select status from public.payments where user_id = d),
    '24_registro', (select count(*) from public.activity_log where action like 'registration.%' or action like 'payment.%'));
  raise exception 'ESITO %', o;
end $$;
