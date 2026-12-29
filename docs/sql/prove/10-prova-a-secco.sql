-- PROVA A SECCO del blocco 10. Crea tre atleti finti e una gara finta, prova tutto, poi solleva un errore apposta:
-- l'errore annulla ogni cosa e il risultato si legge nel testo dell'errore («ESITO {...}»).
-- Si puo' eseguire da sola (dopo il blocco 10) oppure in coda al blocco 10 senza il suo «commit» finale: in quel caso
-- viene annullato anche il blocco 10, ed e' il modo per provarlo prima di eseguirlo davvero.
do $$
declare adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); ev uuid; o jsonb := '{}'::jsonb; n integer;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid'), (b, 'prova-b@peaq.invalid'), (c, 'prova-c@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', 'it-padova', 'run', 9001, now()), (b, 'prova_b', 'IT', 'it-padova', 'run', 9002, now()), (c, 'prova_c', 'IT', 'it-padova', 'run', 9003, now());
  insert into public.athlete_details (user_id, first_name, last_name, emergency_contact_name, emergency_contact_phone) values (a, 'Anna', 'Prova', 'Mamma', '+39 000');

  -- Admin: crea una gara con 2 posti, conferme chiuse, tre partenze.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, capacity, status, invite_only, date_tbd, signup_mode, signup_open, format, lap_m)
  values ('Gara di prova', 'run', now() + interval '30 days', 2, 'published', true, true, 'choose_league', false, 'elimination', 700) returning id into ev;
  perform public.admin_set_event_waves(ev, '[{"leagues":["valle"]},{"leagues":["collina"],"starts_at":"2027-01-30T19:50:00Z"},{"leagues":["passo"]}]'::jsonb);

  -- Atleta A: conferme chiuse, niente funzioni admin, non puo' aprirle da solo.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin perform public.confirm_presence(ev, 'valle'); o := o || '{"01_conferma_a_chiuse":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('01_conferma_a_chiuse', sqlerrm); end;
  begin perform public.admin_set_event_waves(ev, '[]'::jsonb); o := o || '{"02_atleta_cambia_partenze":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('02_atleta_cambia_partenze', sqlerrm); end;
  begin perform public.admin_list_registrations(ev); o := o || '{"03_atleta_legge_iscritti":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('03_atleta_legge_iscritti', sqlerrm); end;
  begin perform public.admin_athlete_detail(b); o := o || '{"04_atleta_legge_scheda":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('04_atleta_legge_scheda', sqlerrm); end;
  begin perform public.admin_set_registration(ev, a, 'confirmed', 'valle'); o := o || '{"05_atleta_si_aggiunge":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('05_atleta_si_aggiunge', sqlerrm); end;
  update public.events set signup_open = true where id = ev;
  o := o || jsonb_build_object('06_atleta_apre_da_solo', (select signup_open from public.events where id = ev),
    '07_atleta_vede_partenze', (select count(*) from public.event_waves where event_id = ev));

  -- Admin apre le conferme.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  update public.events set signup_open = true where id = ev;

  -- A conferma, sbaglia lega, cambia; B conferma; C trova pieno.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.confirm_presence(ev, 'valle');
  o := o || jsonb_build_object('08_a_confermato', (select row_to_json(x) from public.event_signup(ev) x));
  begin perform public.confirm_presence(ev, 'cresta'); o := o || '{"09_lega_non_prevista":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('09_lega_non_prevista', sqlerrm); end;
  perform public.confirm_presence(ev, 'collina');
  o := o || jsonb_build_object('10_a_cambia', (select my_league from public.event_signup(ev)),
    '11_a_legge_solo_la_sua', (select count(*) from public.registrations));
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.confirm_presence(ev, 'passo');
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  begin perform public.confirm_presence(ev, 'valle'); o := o || '{"12_c_trova_pieno":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('12_c_trova_pieno', sqlerrm); end;

  -- B annulla, C entra, B non rientra.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.cancel_presence(ev);
  o := o || jsonb_build_object('13_b_annulla', (select row_to_json(x) from public.event_signup(ev) x));
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform public.confirm_presence(ev, 'valle');
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin perform public.confirm_presence(ev, 'passo'); o := o || '{"14_b_rientra_pieno":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('14_b_rientra_pieno', sqlerrm); end;

  -- Admin: aggiunge B (pieno, poi alza i posti), check-in di A, toglie C.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin perform public.admin_set_registration(ev, b, 'confirmed', 'passo'); o := o || '{"15_admin_aggiunge_pieno":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('15_admin_aggiunge_pieno', sqlerrm); end;
  update public.events set capacity = 3 where id = ev;
  perform public.admin_set_registration(ev, b, 'confirmed', 'passo');
  perform public.admin_set_registration(ev, a, 'checked_in');
  perform public.admin_set_registration(ev, c, 'cancelled_by_admin');
  begin perform public.admin_set_registration(ev, a, 'finished'); o := o || '{"16_stato_non_ammesso":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('16_stato_non_ammesso', sqlerrm); end;

  -- A dopo il check-in e C dopo essere stato tolto non cambiano piu' da soli.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin perform public.confirm_presence(ev, 'valle'); o := o || '{"17_a_cambia_dopo_checkin":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('17_a_cambia_dopo_checkin', sqlerrm); end;
  perform public.cancel_presence(ev);
  o := o || jsonb_build_object('18_a_annulla_dopo_checkin', (select my_status from public.event_signup(ev)));
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  begin perform public.confirm_presence(ev, 'valle'); o := o || '{"19_c_rientra_dopo_tolto":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('19_c_rientra_dopo_tolto', sqlerrm); end;

  -- Admin: elenchi, conteggi, scheda, partenze rifatte, gara con iscritti non cancellabile.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '20_iscritti', (select json_agg(json_build_object('u', username, 'lega', league, 'stato', status, 'da', source, 'nome', first_name, 'sos', emergency_contact_name)) from public.admin_list_registrations(ev)),
    '21_conteggi', (select row_to_json(x) from public.admin_registration_counts() x where x.event_id = ev),
    '22_panoramica', (select row_to_json(x) from public.admin_overview() x),
    '23_scheda_a', (select jsonb_build_object('nome', d->>'first_name', 'sos', d->>'emergency_contact_phone', 'gare', d->'registrations', 'rating', jsonb_array_length(d->'ratings'), 'admin', d->'is_admin') from public.admin_athlete_detail(a) d));
  perform public.admin_set_registration(ev, a, 'confirmed');
  perform public.admin_set_event_waves(ev, '[{"leagues":["valle","collina"]},{"leagues":["passo"]}]'::jsonb);
  begin perform public.admin_set_event_waves(ev, '[{"leagues":["valle"]},{"leagues":["valle","passo"]}]'::jsonb); o := o || '{"24_lega_due_volte":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('24_lega_due_volte', sqlerrm); end;
  begin delete from public.events where id = ev; o := o || '{"26_cancella_gara_con_iscritti":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('26_cancella_gara_con_iscritti', left(sqlerrm, 60)); end;
  update public.events set status = 'draft' where id = ev;

  -- Visitatore senza accesso.
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
  select count(*) into n from public.events;
  o := o || jsonb_build_object('27_visitatore_vede_gare', n);
  begin perform public.event_signup(ev); o := o || '{"28_visitatore_funzione":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('28_visitatore_funzione', left(sqlerrm, 40)); end;

  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '25_partenze_rifatte', (select json_agg(json_build_object('n', v.number, 'leghe', v.leagues, 'iscritti', (select count(*) from public.registrations r where r.wave_id = v.id)) order by v.number) from public.event_waves v where v.event_id = ev),
    '29_registro', (select json_agg(l.action order by l.id) from public.activity_log l where l.created_at >= now() - interval '1 minute'),
    '30_tabella_vecchia', to_regclass('public.pilot_confirmations'),
    '31_cartella_foto', (select public from storage.buckets where id = 'event-images'));
  raise exception 'ESITO %', o;
end $$;
