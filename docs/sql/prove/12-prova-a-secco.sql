-- PROVA A SECCO del blocco 12 (correzioni dopo la rilettura). Atleti e gare finti; alla fine un errore apposta annulla tutto
-- e il risultato si legge nel testo dell'errore («ESITO {...}»). Da sola (dopo il blocco 12) o in coda al blocco 12 senza «commit».
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  ev uuid; ev2 uuid; o jsonb := '{}'::jsonb; code_a text; code_b text; n integer; rid uuid;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid'), (b, 'prova-b@peaq.invalid'), (c, 'prova-c@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', 'it-padova', 'run', 9001, now()), (b, 'prova_b', 'IT', 'it-padova', 'run', 9002, now()), (c, 'prova_c', 'IT', 'it-padova', 'run', 9003, null);
  insert into public.athlete_ratings (user_id, discipline) values (a, 'run'), (b, 'run');

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  -- 1. Una bozza non può avere le conferme aperte.
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open) values ('Bozza di prova', 'run', now() + interval '10 days', 'draft', 'choose_league', true) returning id into ev2;
  o := o || jsonb_build_object('01_bozza_con_conferme_aperte', (select signup_open from public.events where id = ev2));
  insert into public.events (title, discipline, starts_at, capacity, status, invite_only, signup_mode, signup_open, format, lap_m)
  values ('Gara di prova', 'run', now() + interval '10 days', 10, 'published', true, 'choose_league', true, 'elimination', 700) returning id into ev;
  perform public.admin_set_event_waves(ev, '[{"leagues":["valle"]},{"leagues":["collina"]}]'::jsonb);
  perform public.admin_set_event_waves(ev2, '[{"leagues":["valle"]}]'::jsonb);
  begin perform public.admin_set_registration(ev, c, 'confirmed', 'valle'); o := o || '{"02_aggiunge_chi_non_ha_finito":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('02_aggiunge_chi_non_ha_finito', sqlerrm); end;

  -- 2. Atleta A: conferma due volte la stessa lega (una sola riga nel registro); non vede le partenze della bozza.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.confirm_presence(ev, 'valle');
  perform public.confirm_presence(ev, 'valle');
  o := o || jsonb_build_object('03_partenze_visibili', jsonb_build_array((select count(*) from public.event_waves where event_id = ev), (select count(*) from public.event_waves where event_id = ev2)));

  -- 3. Admin: non può togliere una lega con atleti; gara a pagamento o già partita = conferme chiuse.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin perform public.admin_set_event_waves(ev, '[{"leagues":["collina"]}]'::jsonb); o := o || '{"04_toglie_lega_con_atleti":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('04_toglie_lega_con_atleti', sqlerrm); end;
  update public.events set price_cents = 500 where id = ev;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin perform public.confirm_presence(ev, 'valle'); o := o || '{"05_conferma_gara_a_pagamento":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('05_conferma_gara_a_pagamento', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  update public.events set price_cents = 0, starts_at = now() - interval '1 hour' where id = ev;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin perform public.confirm_presence(ev, 'valle'); o := o || '{"06_conferma_gara_gia_partita":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('06_conferma_gara_gia_partita', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin perform public.cancel_presence(ev); o := o || '{"07_annulla_a_gara_partita":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('07_annulla_a_gara_partita', sqlerrm); end;

  -- 4. Ritirare la gara chiude le conferme; ripubblicarla non le riapre da sola.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  update public.events set status = 'draft' where id = ev;
  update public.events set status = 'published', starts_at = now() + interval '10 days' where id = ev;
  o := o || jsonb_build_object('08_conferme_dopo_ritiro_e_ripubblicazione', (select signup_open from public.events where id = ev));

  -- 5. Dopo i risultati: le partenze non cambiano più e chi ha un risultato non si tocca.
  perform public.admin_save_results(ev, jsonb_build_array(jsonb_build_object('user_id', a, 'status', 'finished', 'place', 1)));
  begin perform public.admin_set_event_waves(ev, '[{"leagues":["valle"]}]'::jsonb); o := o || '{"09_partenze_dopo_i_risultati":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('09_partenze_dopo_i_risultati', sqlerrm); end;
  perform public.admin_publish_results(ev);
  begin perform public.admin_set_registration(ev, a, 'cancelled_by_admin'); o := o || '{"10_toglie_chi_ha_un_risultato":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('10_toglie_chi_ha_un_risultato', sqlerrm); end;

  -- 6. Inviti: codice con lettera iniziale; niente inviti incrociati; niente invito a chi ha già finito una gara.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  code_a := public.my_invite_code();
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  code_b := public.my_invite_code();
  o := o || jsonb_build_object('11_codici_con_lettera', code_a ~ '^[g-z][a-z0-9]{7}$' and code_b ~ '^[g-z][a-z0-9]{7}$', '12_b_invitato_da_a', public.accept_invite(code_a));
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('13_a_invitato_da_b_incrociato', public.accept_invite(code_b));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  code_b := public.my_invite_code();
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('14_invito_a_chi_ha_gia_corso', public.accept_invite(code_b));

  -- 7. Dati personali: coppie complete e telefono plausibile.
  begin perform public.save_details('Anna', '', '', ''); o := o || '{"15_solo_nome":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('15_solo_nome', sqlerrm); end;
  begin perform public.save_details('Anna', 'Prova', 'Mamma', ''); o := o || '{"16_contatto_senza_telefono":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('16_contatto_senza_telefono', sqlerrm); end;
  begin perform public.save_details('Anna', 'Prova', 'Mamma', 'abc'); o := o || '{"17_telefono_finto":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('17_telefono_finto', sqlerrm); end;
  perform public.save_details(' Anna ', 'Prova', 'Mamma', '+39 333 1234567');
  o := o || jsonb_build_object('18_dati_salvati', (select row_to_json(x) from public.my_details() x));

  -- 8. Notifiche: una per follower anche dopo segui / smetti / segui; segnalazione riaperta con un'altra già aperta.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.follow_athlete(a); perform public.unfollow_athlete(a); perform public.follow_athlete(a);
  perform public.report_athlete(a);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  select id into rid from public.admin_list_reports() where reported_username = 'prova_a' limit 1;
  perform public.admin_review_report(rid, 'reviewed');
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.report_athlete(a);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin perform public.admin_review_report(rid, 'open'); o := o || '{"19_riapre_con_altra_aperta":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('19_riapre_con_altra_aperta', sqlerrm); end;
  begin perform public.admin_review_report(gen_random_uuid(), 'reviewed'); o := o || '{"19_segnalazione_inesistente":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('19_segnalazione_inesistente', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('20_notifiche_di_a', (select jsonb_agg(jsonb_build_array(kind, coalesce(actor_username, event_title), unread) order by kind) from public.my_notifications()));
  perform public.block_athlete(b);
  o := o || jsonb_build_object('21_notifiche_dopo_il_blocco', (select jsonb_agg(kind) from public.my_notifications()));

  -- 9. Elimina account: B aveva un numero riservato e aveva creato una gara.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_bib(b, 50);
  perform set_config('role', 'postgres', true);
  update public.events set created_by = b where id = ev2;
  o := o || jsonb_build_object('22_registro_conferme_di_a', (select count(*) from public.activity_log where actor_id = a and action like 'presence.%'),
    '23_iscritti_con_consenso_foto', (select jsonb_agg(jsonb_build_array(username, status, photo_consent)) from public.admin_list_registrations(ev)));
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.delete_my_account();
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('24_dopo_elimina_account', jsonb_build_array((select count(*) from auth.users where id = b), (select status from public.reserved_numbers where number = 50),
    (select created_by is null from public.events where id = ev2), (select count(*) from public.invites where invited_user_id = b)));
  raise exception 'ESITO %', o;
end $$;
