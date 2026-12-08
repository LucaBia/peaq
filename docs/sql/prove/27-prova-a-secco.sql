-- PROVA A SECCO del blocco 27 (codici sconto). Atleti, gare e codici finti; alla fine un errore apposta annulla tutto («ESITO {...}»).
-- Da sola (dopo il blocco 27) o in coda al blocco 27 senza «commit». Valori attesi in fondo al file.
-- A paga con il 10%; B ha il credito a metà prezzo, che conviene più del codice da 5 €; C usa il codice da 5 € (un solo uso);
-- D trova il codice finito, entra in lista d'attesa e prende il posto di A con il 10% che A ha liberato annullando.
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); d uuid := gen_random_uuid();
  ev uuid; ev2 uuid; k10 uuid; k5 uuid; koff uuid; kold uuid; pay uuid; x text; j jsonb; o jsonb := '{}'::jsonb;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid'), (b, 'prova-b@peaq.invalid'), (c, 'prova-c@peaq.invalid'), (d, 'prova-d@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', 'it-padova', 'run', 9001, now()), (b, 'prova_b', 'IT', 'it-padova', 'run', 9002, now()),
         (c, 'prova_c', 'IT', 'it-padova', 'run', 9003, now()), (d, 'prova_d', 'IT', 'it-padova', 'run', 9004, now());
  insert into public.athlete_progression (user_id) values (a), (b), (c), (d) on conflict do nothing;
  update public.athlete_progression set level = 2 where user_id = b;   -- credito a metà prezzo

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, price_cents, payment_url)
  values ('Prova 27 gara', 'run', now() + interval '10 days', 'published', 'register', true, 3, 2000, 'https://pagamenti.example/gara') returning id into ev;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, price_cents)
  values ('Prova 27 altra gara', 'run', now() + interval '10 days', 'published', 'register', true, 1000) returning id into ev2;

  -- 1. L'admin crea i codici (il codice si scrive in maiuscolo) e prova quelli sbagliati.
  k10 := public.admin_create_discount_code(' prova27-10 ', 10, null);
  k5 := public.admin_create_discount_code('PROVA27-5E', null, 500, ev, null, 1, 'Solo per la prova');
  koff := public.admin_create_discount_code('PROVA27-OFF', 50, null);
  perform public.admin_set_discount_code_active(koff, false);
  perform public.admin_set_discount_code_active(koff, false);   -- già spento: niente nel registro
  kold := public.admin_create_discount_code('PROVA27-OLD', 20, null, null, now() + interval '1 day');
  begin perform public.admin_create_discount_code('PROVA27-X', 0, null); o := o || '{"01_percentuale_zero":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('01_percentuale_zero', sqlerrm); end;
  begin perform public.admin_create_discount_code('PROVA27-X', 10, 100); o := o || '{"02_tutti_e_due":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('02_tutti_e_due', sqlerrm); end;
  begin perform public.admin_create_discount_code('PROVA27-X', null, null); o := o || '{"03_nessuno_sconto":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('03_nessuno_sconto', sqlerrm); end;
  begin perform public.admin_create_discount_code('PROVA 27', 10, null); o := o || '{"04_codice_con_lo_spazio":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('04_codice_con_lo_spazio', sqlerrm); end;
  begin perform public.admin_create_discount_code('prova27-10', 5, null); o := o || '{"05_doppione":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('05_doppione', sqlerrm); end;
  begin perform public.admin_create_discount_code('PROVA27-Y', 10, null, null, now() - interval '1 hour'); o := o || '{"06_scadenza_passata":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('06_scadenza_passata', sqlerrm); end;
  begin perform public.admin_create_discount_code('PROVA27-Z', 10, null, gen_random_uuid()); o := o || '{"07_gara_che_non_esiste":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('07_gara_che_non_esiste', sqlerrm); end;
  -- Il codice OLD scade (scritto a mano: l'admin non può dare una scadenza già passata).
  perform set_config('role', 'postgres', true);
  update public.discount_codes set expires_at = now() - interval '1 minute' where id = kold;
  perform set_config('role', 'authenticated', true);

  -- 2. A controlla i codici, poi si iscrive con il 10%.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  j := public.check_discount_code(ev, '  prova27-10 ');
  o := o || jsonb_build_object('08_A_controlla_il_10', (j->>'status') || ' · ' || (j->>'code_cents') || ' · ' || (j->>'final_cents') || ' · ' || (j->>'applied'),
    '09_sconosciuto', public.check_discount_code(ev, 'NONESISTE')->>'status',
    '10_spento', public.check_discount_code(ev, 'PROVA27-OFF')->>'status',
    '11_scaduto', public.check_discount_code(ev, 'PROVA27-OLD')->>'status',
    '12_da_5_su_un_altra_gara', public.check_discount_code(ev2, 'PROVA27-5E')->>'status');
  x := public.register_for_event(ev, null, 'Mamma', '+39 333 1234567', false, 'prova27-10');
  j := public.event_registration(ev);   -- in un'istruzione a parte: la lettura deve vedere l'iscrizione
  o := o || jsonb_build_object('13_A_iscritto_con_il_10', x || ' · ' || (j->>'my_price_cents') || ' · ' || (j->>'code') || ' · ' || (j->>'code_cents'),
    '14_A_il_10_su_un_altra_gara', public.check_discount_code(ev2, 'PROVA27-10')->>'status');
  begin perform public.register_for_event(ev2, null, 'Mamma', '3331234567', false, 'PROVA27-10'); o := o || '{"15_A_lo_usa_due_volte":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('15_A_lo_usa_due_volte', sqlerrm); end;

  -- 3. B: il credito a metà prezzo (10 €) conviene più del codice da 5 € (15 €): il codice resta libero.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  j := public.check_discount_code(ev, 'PROVA27-5E');
  o := o || jsonb_build_object('16_B_controlla_il_5', (j->>'status') || ' · ' || (j->>'code_cents') || ' · ' || (j->>'final_cents') || ' · ' || (j->>'applied'));
  x := public.register_for_event(ev, null, 'Papà', '3331234567', false, 'PROVA27-5E');
  j := public.event_registration(ev);
  o := o || jsonb_build_object('17_B_iscritto', x || ' · ' || (j->>'my_price_cents') || ' · ' || coalesce(j->>'code', 'nessun codice') || ' · crediti a metà ' || (j->>'half_credits'));

  -- 4. C usa il codice da 5 € (un solo uso in tutto); D lo trova finito ed entra in lista d'attesa (gara piena: il codice non conta).
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ev, null, 'Zia', '3331234567', false, 'PROVA27-5E');
  j := public.event_registration(ev);
  o := o || jsonb_build_object('18_C_iscritto_con_il_5', x || ' · ' || (j->>'my_price_cents') || ' · ' || (j->>'code'));
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('19_D_il_5_e_finito', public.check_discount_code(ev, 'PROVA27-5E')->>'status');
  o := o || jsonb_build_object('20_D_in_lista_con_il_codice', public.register_for_event(ev, null, 'Zio', '3331234567', false, 'PROVA27-5E'));

  -- 5. A annulla prima di pagare: il 10% torna usabile e il posto va a D, che lo prende con il 10%.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('21_A_annulla', public.cancel_registration(ev));
  o := o || jsonb_build_object('22_A_il_10_di_nuovo_libero', public.check_discount_code(ev2, 'PROVA27-10')->>'status');
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('23_D_ha_l_offerta', public.event_registration(ev)->>'status');
  x := public.register_for_event(ev, null, 'Zio', '3331234567', false, 'PROVA27-10');
  o := o || jsonb_build_object('24_D_accetta_con_il_10', x || ' · ' || (public.event_registration(ev)->>'my_price_cents'));

  -- 6. C paga e poi annulla in tempo: rimborso, e il codice da 5 € torna libero.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  select id into pay from public.admin_list_payments(ev) p where p.user_id = c;
  perform public.admin_set_payment(pay, 'paid');
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('25_C_annulla_pagato', public.cancel_registration(ev));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '26_codici_e_usi', (select string_agg(g.code || ':' || g.uses || case when g.active then '' else ' spento' end, ', ' order by g.code) from public.admin_discount_codes() g where g.code like 'PROVA27%'),
    '27_usi_del_5', (select string_agg(u.username || ' ' || u.discount_cents || ' ' || u.registration_status || ' ' || case when u.released_at is null then 'conta' else 'tornato' end, ', ' order by u.username) from public.admin_discount_uses(k5) u),
    '28_usi_del_10', (select string_agg(u.username || ' ' || u.discount_cents || ' ' || u.registration_status || ' ' || case when u.released_at is null then 'conta' else 'tornato' end, ', ' order by u.username) from public.admin_discount_uses(k10) u));

  -- 7. La gara gratis chiesta vince sempre: il codice non si usa. La chiamata vecchia (per nome, senza _code) funziona ancora.
  perform set_config('role', 'postgres', true);
  update public.athlete_progression set level = 12 where user_id = c;   -- gara gratis
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  j := public.check_discount_code(ev2, 'PROVA27-10', true);
  o := o || jsonb_build_object('29_C_controlla_con_la_gara_gratis', (j->>'status') || ' · ' || (j->>'code_cents') || ' · ' || (j->>'final_cents') || ' · ' || (j->>'applied'));
  x := public.register_for_event(ev2, null, 'Zia', '3331234567', true, 'PROVA27-10');
  j := public.event_registration(ev2);
  o := o || jsonb_build_object('30_C_gara_gratis', x || ' · ' || (j->>'my_price_cents') || ' · ' || coalesce(j->>'code', 'nessun codice'));
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('31_chiamata_vecchia_per_nome', public.register_for_event(_event_id => ev2, _league => null, _emergency_name => 'Mamma', _emergency_phone => '3331234567', _use_free => false),
    '32_funzioni_register_for_event', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'register_for_event'));

  -- 8. Gli atleti non leggono i codici e non chiamano le funzioni admin; leggono solo i propri usi.
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('33_D_legge_i_codici', (select count(*) from public.discount_codes), '34_D_legge_gli_usi', (select count(*) from public.discount_redemptions));
  begin perform count(*) from public.admin_discount_codes(); o := o || '{"35_atleta_elenco":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('35_atleta_elenco', sqlerrm); end;
  begin perform public.admin_create_discount_code('PROVA27-MIO', 100, null); o := o || '{"36_atleta_crea":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('36_atleta_crea', sqlerrm); end;
  begin perform public.admin_set_discount_code_active(koff, true); o := o || '{"37_atleta_accende":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('37_atleta_accende', sqlerrm); end;
  begin perform count(*) from public.admin_discount_uses(k10); o := o || '{"38_atleta_usi":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('38_atleta_usi', sqlerrm); end;

  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '39_pagamento_di_D', (select string_agg(p.amount_cents || ' ' || p.status, ', ') from public.payments p where p.user_id = d),
    '40_registro_codici', (select jsonb_object_agg(s.action, s.n) from (select l.action, count(*) as n from public.activity_log l
      where l.created_at = now() and l.action like 'discount.%' group by l.action) s),
    '41_iscrizioni_con_codice', (select count(*) from public.activity_log l where l.created_at = now() and l.action = 'registration.signup' and l.details ? 'code'));
  raise exception 'ESITO %', o;
end $$;

-- Valori attesi:
--  01_percentuale_zero                  "invalid_discount"
--  02_tutti_e_due                       "invalid_discount"
--  03_nessuno_sconto                    "invalid_discount"
--  04_codice_con_lo_spazio              "invalid_code"
--  05_doppione                          "duplicate"
--  06_scadenza_passata                  "invalid_expiry"
--  07_gara_che_non_esiste               "event_not_found"
--  08_A_controlla_il_10                 "ok · 1800 · 1800 · code"
--  09_sconosciuto                       "not_found"
--  10_spento                            "not_found"
--  11_scaduto                           "expired"
--  12_da_5_su_un_altra_gara             "other_event"
--  13_A_iscritto_con_il_10              "pending_payment · 1800 · PROVA27-10 · 200"
--  14_A_il_10_su_un_altra_gara          "used"
--  15_A_lo_usa_due_volte                "code_used"
--  16_B_controlla_il_5                  "ok · 1500 · 1000 · half_price"
--  17_B_iscritto                        "pending_payment · 1000 · nessun codice · crediti a metà 0"
--  18_C_iscritto_con_il_5               "pending_payment · 1500 · PROVA27-5E"
--  19_D_il_5_e_finito                   "exhausted"
--  20_D_in_lista_con_il_codice          "waiting"
--  21_A_annulla                         "cancelled"
--  22_A_il_10_di_nuovo_libero           "ok"
--  23_D_ha_l_offerta                    "offered"
--  24_D_accetta_con_il_10               "pending_payment · 1800"
--  25_C_annulla_pagato                  "refund"
--  26_codici_e_usi                      "PROVA27-10:1, PROVA27-5E:0, PROVA27-OFF:0 spento, PROVA27-OLD:0"
--  27_usi_del_5                         "prova_c 500 cancelled_by_user tornato"
--  28_usi_del_10                        "prova_a 200 cancelled_by_user tornato, prova_d 200 pending_payment conta"
--  29_C_controlla_con_la_gara_gratis    "ok · 900 · 0 · free"
--  30_C_gara_gratis                     "confirmed · 0 · nessun codice"
--  31_chiamata_vecchia_per_nome         "pending_payment"
--  32_funzioni_register_for_event       1
--  33_D_legge_i_codici                  0
--  34_D_legge_gli_usi                   1
--  35_… 38_atleta_…                     "forbidden" (tutte e quattro)
--  39_pagamento_di_D                    "1800 pending"
--  40_registro_codici                   {"discount.off": 1, "discount.create": 4}
--  41_iscrizioni_con_codice             3
-- Note: 17, B ha usato il suo unico credito a metà prezzo (quello della Tappa 2): ne restano 0.
--       28 è in ordine di nome utente: A ha annullato (codice tornato), D lo usa adesso.
--       39 conta i pagamenti di D: solo quello della gara con il 10% (in lista d'attesa non si paga).
