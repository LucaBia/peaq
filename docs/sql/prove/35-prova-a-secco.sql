-- PROVA A SECCO del blocco 35 (eliminare l'account con gare in programma). Si esegue in coda al blocco 35 senza il suo
-- «commit» finale. Atleti, gare e pagamenti finti; ognuno prova a eliminare l'account e si guarda cosa resta.
-- Alla fine un errore apposta annulla ogni cosa, blocco 35 compreso («ESITO {...}»). Valori attesi in fondo.
do $$
declare
  a uuid := gen_random_uuid();  -- confermato in una gara futura (poi annulla)
  b uuid := gen_random_uuid();  -- in lista d'attesa
  c uuid := gen_random_uuid();  -- solo gare passate: una con il risultato pubblicato, una senza risultati
  d uuid := gen_random_uuid();  -- nessuna gara
  e uuid := gen_random_uuid();  -- gara pagata, annullata in tempo: rimborso da fare
  f uuid := gen_random_uuid();  -- gara con la data da definire (data scritta nel passato: è solo indicativa)
  g uuid := gen_random_uuid();  -- gara annullata dall'admin e offerta della lista d'attesa già scaduta
  h uuid := gen_random_uuid();  -- gara futura ritirata dal pannello (tornata bozza)
  i uuid := gen_random_uuid();  -- check-in fatto, la gara parte tra un'ora
  x uuid := gen_random_uuid();  -- admin finto
  fut uuid; piena uuid; passata uuid; corsa uuid; pagata uuid; tbd uuid; annullata uuid; bozza uuid; presto uuid;
  reg_e uuid; pay uuid; k integer; esito text; o jsonb := '{}'::jsonb;
  chi uuid[]; nomi text[];
begin
  -- ══ Atleti, gare, iscrizioni e un pagamento finti.
  insert into auth.users (id, email, created_at) values
    (a, 'prova35-a@peaq.invalid', now()), (b, 'prova35-b@peaq.invalid', now()), (c, 'prova35-c@peaq.invalid', now()),
    (d, 'prova35-d@peaq.invalid', now()), (e, 'prova35-e@peaq.invalid', now()), (f, 'prova35-f@peaq.invalid', now()),
    (g, 'prova35-g@peaq.invalid', now()), (h, 'prova35-h@peaq.invalid', now()), (i, 'prova35-i@peaq.invalid', now()),
    (x, 'prova35-x@peaq.invalid', now());
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at) values
    (a, 'prova35_a', 'it-padova', 'run', now()), (b, 'prova35_b', 'it-padova', 'run', now()), (c, 'prova35_c', 'it-padova', 'run', now()),
    (d, 'prova35_d', 'it-padova', 'run', now()), (e, 'prova35_e', 'it-padova', 'run', now()), (f, 'prova35_f', 'it-padova', 'run', now()),
    (g, 'prova35_g', 'it-padova', 'run', now()), (h, 'prova35_h', 'it-padova', 'run', now()), (i, 'prova35_i', 'it-padova', 'run', now()),
    (x, 'prova35_x', 'it-padova', 'run', now());
  insert into public.user_roles (user_id, role) values (x, 'admin');

  insert into public.events (title, discipline, starts_at, status, signup_mode) values ('Prova 35 · gara futura', 'run', now() + interval '10 days', 'published', 'register') returning id into fut;
  insert into public.events (title, discipline, starts_at, status, signup_mode, capacity) values ('Prova 35 · gara piena', 'run', now() + interval '12 days', 'published', 'register', 1) returning id into piena;
  insert into public.events (title, discipline, starts_at, status) values ('Prova 35 · passata senza risultati', 'run', now() - interval '3 days', 'published') returning id into passata;
  insert into public.events (title, discipline, starts_at, status) values ('Prova 35 · passata con risultati', 'run', now() - interval '20 days', 'published') returning id into corsa;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, price_cents) values ('Prova 35 · gara pagata', 'run', now() + interval '10 days', 'published', 'register', true, 1500) returning id into pagata;
  insert into public.events (title, discipline, starts_at, status, date_tbd) values ('Prova 35 · data da definire', 'run', now() - interval '30 days', 'published', true) returning id into tbd;
  insert into public.events (title, discipline, starts_at, status) values ('Prova 35 · gara annullata', 'run', now() + interval '10 days', 'published') returning id into annullata;
  insert into public.events (title, discipline, starts_at, status) values ('Prova 35 · gara ritirata', 'run', now() + interval '10 days', 'draft') returning id into bozza;
  insert into public.events (title, discipline, starts_at, status) values ('Prova 35 · parte tra un''ora', 'run', now() + interval '1 hour', 'published') returning id into presto;

  insert into public.registrations (event_id, user_id, status) values
    (fut, a, 'confirmed'), (piena, b, 'waiting'), (passata, c, 'confirmed'), (corsa, c, 'finished'),
    (tbd, f, 'confirmed'), (annullata, g, 'confirmed'), (bozza, h, 'confirmed');
  insert into public.registrations (event_id, user_id, status, offered_until) values (piena, g, 'offered', now() - interval '1 hour');
  insert into public.registrations (event_id, user_id, status, checked_in_at) values (presto, i, 'checked_in', now());
  insert into public.registrations (event_id, user_id, status, price_cents) values (pagata, e, 'confirmed', 1500) returning id into reg_e;
  insert into public.payments (user_id, registration_id, provider, provider_ref, amount_cents, status)
    values (e, reg_e, 'link', gen_random_uuid()::text, 1500, 'paid') returning id into pay;
  insert into public.results (event_id, user_id, discipline, status, position_wave, version, state) values (corsa, c, 'run', 'finished', 1, 1, 'published');
  insert into public.athlete_documents (user_id, doc_type, storage_path) values (a, 'medical_certificate', a::text || '/prova35.pdf');
  -- La gara di G viene annullata dall'admin: la sua iscrizione passa a «gara annullata» (trigger del blocco 19).
  update public.events set status = 'cancelled' where id = annullata;

  -- ══ 1. Ognuno prova a eliminare l'account.
  chi := array[a, b, c, d, e, f, g, h, i, x];
  nomi := array['01_a_gara_futura_confermata', '02_b_lista_d_attesa', '03_c_solo_gare_passate', '04_d_senza_gare',
    '05_e_gara_pagata', '06_f_data_da_definire', '07_g_gara_annullata_e_offerta_scaduta', '08_h_gara_ritirata_in_bozza',
    '09_i_check_in_prima_del_via', '10_admin_senza_gare'];
  perform set_config('role', 'authenticated', true);
  for k in 1 .. array_length(chi, 1) loop
    perform set_config('request.jwt.claims', json_build_object('sub', chi[k], 'role', 'authenticated')::text, true);
    begin perform public.delete_my_account(); esito := 'eliminato';
    exception when others then esito := sqlerrm; end;
    o := o || jsonb_build_object(nomi[k], esito);
  end loop;

  -- ══ 2. A: anche il primo passo (togliere i documenti) è rifiutato e non tocca niente; dopo l'annullamento si elimina.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin perform public.forget_my_documents(); esito := 'documenti tolti (male)';
  exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('11_a_primo_passo', esito);
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('12_a_resta', jsonb_build_object(
    'account', (select count(*) from auth.users where id = a),
    'iscrizione', (select status from public.registrations where event_id = fut and user_id = a),
    'documenti', (select count(*) from public.athlete_documents where user_id = a)));
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('13_a_annulla', public.cancel_registration(fut));
  begin perform public.delete_my_account(); esito := 'eliminato';
  exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('14_a_dopo_l_annullamento', esito);

  -- ══ 3. E: annulla in tempo la gara pagata (rimborso da fare), aspetta il rimborso, poi elimina.
  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('15_e_annulla_in_tempo', public.cancel_registration(pagata));
  begin perform public.delete_my_account(); esito := 'eliminato';
  exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('16_e_con_il_rimborso_da_fare', esito);
  perform set_config('request.jwt.claims', json_build_object('sub', x, 'role', 'authenticated')::text, true);
  perform public.admin_set_payment(pay, 'refunded');
  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  begin perform public.delete_my_account(); esito := 'eliminato';
  exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('17_e_dopo_il_rimborso', esito);

  -- ══ 4. L'admin, anche con una gara futura, ha sempre il suo errore.
  perform set_config('role', 'postgres', true);
  insert into public.registrations (event_id, user_id, status) values (fut, x, 'confirmed');
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', x, 'role', 'authenticated')::text, true);
  begin perform public.delete_my_account(); esito := 'eliminato (male)';
  exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('18_admin_con_gara_futura', esito);

  -- ══ 5. Cosa resta.
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '19_e_pagamento', (select p.status || ' · ' || coalesce(p.user_id::text, 'senza atleta') from public.payments p where p.id = pay),
    '20_account_rimasti', (select jsonb_agg(p.username order by p.username) from public.athlete_profiles p where p.user_id = any(chi)),
    '21_c_risultato_senza_nome', (select count(*) from public.results where event_id = corsa and state = 'published' and user_id is null),
    '22_registro', jsonb_build_object(
      'eliminati', (select count(*) from public.activity_log where action = 'account.delete' and target_id in (a::text, c::text, d::text, e::text, g::text)),
      'rifiutati', (select count(*) from public.activity_log where action = 'account.delete' and target_id in (b::text, f::text, h::text, i::text, x::text))),
    '23_permessi', jsonb_build_object(
      'blocker_dai_client', has_function_privilege('authenticated', 'public.peaq_delete_blocker(uuid)', 'execute')
        or has_function_privilege('anon', 'public.peaq_delete_blocker(uuid)', 'execute'),
      'elimina_atleti', has_function_privilege('authenticated', 'public.delete_my_account()', 'execute'),
      'elimina_anon', has_function_privilege('anon', 'public.delete_my_account()', 'execute'),
      'documenti_atleti', has_function_privilege('authenticated', 'public.forget_my_documents()', 'execute'),
      'documenti_anon', has_function_privilege('anon', 'public.forget_my_documents()', 'execute')));
  raise exception 'ESITO %', o;
end $$;

-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI
--  01_a_gara_futura_confermata             "future_registrations"
--  02_b_lista_d_attesa                     "future_registrations"
--  03_c_solo_gare_passate                  "eliminato"              (anche la gara passata senza risultati non blocca)
--  04_d_senza_gare                         "eliminato"
--  05_e_gara_pagata                        "future_registrations"
--  06_f_data_da_definire                   "future_registrations"
--  07_g_gara_annullata_e_offerta_scaduta   "eliminato"
--  08_h_gara_ritirata_in_bozza             "future_registrations"
--  09_i_check_in_prima_del_via             "future_registrations"
--  10_admin_senza_gare                     "admin_cannot_delete"    (come oggi)
--  11_a_primo_passo                        "future_registrations"   (forget_my_documents rifiuta anche lui)
--  12_a_resta                              {"account": 1, "documenti": 1, "iscrizione": "confirmed"}
--  13_a_annulla                            "cancelled"              (gara gratuita: niente da rimborsare)
--  14_a_dopo_l_annullamento                "eliminato"
--  15_e_annulla_in_tempo                   "refund"
--  16_e_con_il_rimborso_da_fare            "refund_pending"
--  17_e_dopo_il_rimborso                   "eliminato"
--  18_admin_con_gara_futura                "admin_cannot_delete"    (il controllo degli admin viene prima)
--  19_e_pagamento                          "refunded · senza atleta" (il pagamento resta, già rimborsato)
--  20_account_rimasti                      ["prova35_b", "prova35_f", "prova35_h", "prova35_i", "prova35_x"]
--  21_c_risultato_senza_nome               1
--  22_registro                             {"eliminati": 5, "rifiutati": 0}
--  23_permessi                             {"blocker_dai_client": false, "elimina_anon": false, "elimina_atleti": true,
--                                           "documenti_anon": false, "documenti_atleti": true}
