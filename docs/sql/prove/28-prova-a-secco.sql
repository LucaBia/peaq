-- PROVA A SECCO del blocco 28 (tessera PEAQ, certificato per sport, interruttori delle notifiche). Atleti finti;
-- alla fine un errore apposta annulla tutto («ESITO {...}»). Da sola (dopo il blocco 28) o in coda al blocco 28 senza «commit».
-- A chiede la tessera e la ottiene; C la chiede e viene rifiutato; B non ha la data di nascita. L'admin è giometto.
-- Valori attesi in fondo al file.
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  ra uuid; rc uuid; o jsonb := '{}'::jsonb; x text;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid'), (b, 'prova-b@peaq.invalid'), (c, 'prova-c@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', 'it-padova', 'both', 9001, now()), (b, 'prova_b', 'IT', 'it-padova', 'run', 9002, null), (c, 'prova_c', 'IT', 'it-padova', 'run', 9003, now());
  insert into public.athlete_private (user_id, date_of_birth, gender) values (a, '1990-05-14', 'female'), (c, '1985-01-01', 'male');
  insert into public.notification_preferences (user_id, new_events, lobby_opening, results) values (a, true, true, true);

  -- 1. Notifiche: i due interruttori nuovi partono spenti; l'atleta li accende dalla tabella, come gli altri.
  o := o || jsonb_build_object('01_nuovi_interruttori_spenti', (select chat_messages or club_posts from public.notification_preferences where user_id = a));
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  update public.notification_preferences set chat_messages = true where user_id = a;
  o := o || jsonb_build_object('02_chat_accesa_da_A', (select chat_messages::text || ' · club ' || club_posts::text from public.notification_preferences where user_id = a));

  -- 2. Certificati per sport.
  insert into public.athlete_documents (user_id, doc_type, sport, expires_on, consent_at) values (a, 'medical_certificate', 'bike', current_date + 200, now());
  o := o || jsonb_build_object('03_certificato_ciclismo', (select doc_type || ' · ' || sport || ' · ' || status from public.athlete_documents where user_id = a));
  begin
    insert into public.athlete_documents (user_id, doc_type, sport, organization, card_number, consent_at) values (a, 'membership_card', 'run', 'UISP', '123', now());
    o := o || '{"04_tessera_con_sport":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('04_tessera_con_sport', sqlerrm); end;
  begin
    insert into public.athlete_documents (user_id, doc_type, organization, card_number, consent_at) values (a, 'membership_card', 'PEAQ', 'FINTA', now());
    o := o || '{"05_tessera_PEAQ_caricata_da_A":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('05_tessera_PEAQ_caricata_da_A', sqlerrm); end;

  -- 3. A chiede la tessera.
  begin perform public.request_membership('Ada Provetta', 'Padova', 'RSSMRA80A01H501U', 'Via Roma 1, 35100 Padova', true, false); o := o || '{"06_senza_consenso_privacy":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('06_senza_consenso_privacy', sqlerrm); end;
  begin perform public.request_membership('Ada Provetta', 'Padova', 'RSSMRA80A01H50', 'Via Roma 1, 35100 Padova', true, true); o := o || '{"07_codice_fiscale_corto":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('07_codice_fiscale_corto', sqlerrm); end;
  begin perform public.request_membership('Ada Provetta', ' ', 'RSSMRA80A01H501U', 'Via Roma 1, 35100 Padova', true, true); o := o || '{"08_luogo_vuoto":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('08_luogo_vuoto', sqlerrm); end;
  ra := public.request_membership('  Ada   Provetta ', 'Padova', 'rssmra 80a01 h501u', ' Via Roma 1,  35100 Padova ', true, true);
  o := o || jsonb_build_object('09_richiesta_di_A', (select r.status || ' · ' || r.full_name || ' · ' || r.tax_code || ' · ' || r.address || ' · nata ' || r.date_of_birth
      || ' · consensi ' || (r.terms_consent_at is not null and r.privacy_consent_at is not null)::text from public.membership_requests r where r.id = ra));
  begin perform public.request_membership('Ada Provetta', 'Padova', 'RSSMRA80A01H501U', 'Via Roma 1, 35100 Padova', true, true); o := o || '{"10_seconda_richiesta":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('10_seconda_richiesta', sqlerrm); end;
  begin update public.membership_requests set status = 'done', card_number = 'MIA' where id = ra; o := o || '{"11_A_scrive_nella_tabella":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('11_A_scrive_nella_tabella', sqlerrm); end;
  begin perform count(*) from public.admin_list_membership_requests(); o := o || '{"12_A_chiama_admin_list":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('12_A_chiama_admin_list', sqlerrm); end;
  begin perform public.admin_handle_membership_request(ra, 'done', 'X1'); o := o || '{"13_A_chiama_admin_handle":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('13_A_chiama_admin_handle', sqlerrm); end;
  -- Ritira e chiede di nuovo.
  perform public.withdraw_membership_request();
  o := o || jsonb_build_object('14_dopo_il_ritiro', (select count(*) from public.membership_requests where user_id = a));
  begin perform public.withdraw_membership_request(); o := o || '{"15_ritiro_senza_richiesta":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('15_ritiro_senza_richiesta', sqlerrm); end;
  ra := public.request_membership('Ada Provetta', 'Padova', 'RSSMRA80A01H501U', 'Via Roma 1, 35100 Padova', true, true);

  -- B non ha la data di nascita; C chiede anche lui. A non vede la richiesta di C.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin perform public.request_membership('Bruno Prova', 'Milano', 'RSSMRA80A01H501U', 'Via Po 2, 20100 Milano', true, true); o := o || '{"16_B_senza_data_di_nascita":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('16_B_senza_data_di_nascita', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  rc := public.request_membership('Carlo Prova', 'Verona', 'VRDGPP85A01L781X', 'Via Po 2, 37100 Verona', true, true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('17_A_vede_solo_la_sua', (select count(*) || ' · ' || min(full_name) from public.membership_requests));

  -- 4. L'admin.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('18_aperte_nel_pannello', (select string_agg(l.username || ' · ' || l.email || ' · ' || l.tax_code, ', ' order by l.username)
      from public.admin_list_membership_requests('received') l where l.user_id in (a, b, c)));
  begin perform public.admin_handle_membership_request(ra, 'done', '   '); o := o || '{"19_fatta_senza_numero":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('19_fatta_senza_numero', sqlerrm); end;
  begin perform public.admin_handle_membership_request(ra, 'done', 'PQ-1', current_date); o := o || '{"20_scadenza_oggi":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('20_scadenza_oggi', sqlerrm); end;
  begin perform public.admin_handle_membership_request(ra, 'approved', 'PQ-1'); o := o || '{"21_stato_sbagliato":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('21_stato_sbagliato', sqlerrm); end;
  perform public.admin_handle_membership_request(ra, 'done', '  PQ-0001 ');
  -- Righe lette da postgres: dalla tabella un admin legge solo le proprie richieste (le altre passano da admin_list_membership_requests).
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '22_richiesta_fatta', (select r.status || ' · ' || r.card_number || ' · documento ' || (r.document_id is not null)::text || ' · da giometto ' || (r.handled_by = adm)::text from public.membership_requests r where r.id = ra),
    '23_documento_nato', (select d.doc_type || ' · ' || d.organization || ' · ' || d.card_number || ' · ' || d.status || ' · scade tra un anno ' || (d.expires_on = (current_date + interval '1 year')::date)::text
      || ' · consenso ' || (d.consent_at is not null)::text from public.athlete_documents d where d.user_id = a and d.doc_type = 'membership_card'));
  perform set_config('role', 'authenticated', true);
  begin perform public.admin_handle_membership_request(ra, 'rejected', null, null, 'tardi'); o := o || '{"24_chiusa_due_volte":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('24_chiusa_due_volte', sqlerrm); end;
  begin perform public.admin_handle_membership_request(rc, 'rejected', null, null, '  '); o := o || '{"25_rifiuto_senza_motivo":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('25_rifiuto_senza_motivo', sqlerrm); end;
  perform public.admin_handle_membership_request(rc, 'rejected', null, null, ' Il codice fiscale non corrisponde al nome. ');
  o := o || jsonb_build_object('26_tutte_nel_pannello', (select string_agg(l.username || ' · ' || l.status || coalesce(' · ' || l.card_number, '') || coalesce(' · ' || l.reject_reason, '') || ' · da ' || coalesce(l.handled_by_username, 'nessuno'), ', ' order by l.username)
      from public.admin_list_membership_requests() l where l.user_id in (a, b, c)));
  begin perform public.admin_handle_membership_request(gen_random_uuid(), 'done', 'PQ-2'); o := o || '{"27_richiesta_che_non_esiste":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('27_richiesta_che_non_esiste', sqlerrm); end;

  -- 5. A vede la tessera tra i suoi documenti e non può chiederne un'altra; C legge il motivo e può chiedere di nuovo.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('28_documenti_di_A', (select string_agg(d.doc_type || ' · ' || coalesce(d.organization, d.sport) || ' · ' || d.status, ', ' order by d.doc_type) from public.athlete_documents d where d.user_id = a));
  begin perform public.request_membership('Ada Provetta', 'Padova', 'RSSMRA80A01H501U', 'Via Roma 1, 35100 Padova', true, true); o := o || '{"29_A_chiede_ancora":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('29_A_chiede_ancora', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('30_C_legge_il_motivo', (select r.status || ' · ' || r.reject_reason from public.membership_requests r where r.id = rc));
  perform public.request_membership('Carlo Prova', 'Verona', 'VRDGPP85A01L781X', 'Via Po 3, 37100 Verona', true, true);

  -- 6. Elimina account: il primo passo (forget_my_documents) toglie anche le richieste.
  perform public.forget_my_documents();
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('31_richieste_di_C_dopo_forget', (select count(*) from public.membership_requests where user_id = c));
  o := o || jsonb_build_object('32_registro', (select jsonb_object_agg(s.action, s.n) from (
    select l.action, count(*) as n from public.activity_log l
    where l.created_at = now() and (l.action like 'membership.%' or (l.action = 'document.forget' and l.target_id = c::text)) group by l.action) s));
  o := o || jsonb_build_object('33_registro_senza_dati', (select count(*) from public.activity_log l where l.created_at = now() and l.action like 'membership.%'
      and (l.details::text ilike '%RSSMRA%' or l.details::text ilike '%Padova%' or l.details::text ilike '%Provetta%')));
  raise exception 'ESITO %', o;
end $$;

-- Valori attesi:
--  01_nuovi_interruttori_spenti        false
--  02_chat_accesa_da_A                 "true · club false"
--  03_certificato_ciclismo             "medical_certificate · bike · pending"
--  04_tessera_con_sport                new row for relation "athlete_documents" violates check constraint "athlete_documents_sport_only_medical"
--  05_tessera_PEAQ_caricata_da_A       new row violates row-level security policy for table "athlete_documents"
--  06_senza_consenso_privacy           "consent_required"
--  07_codice_fiscale_corto             "invalid_tax_code"
--  08_luogo_vuoto                      "invalid_place"
--  09_richiesta_di_A                   "received · Ada Provetta · RSSMRA80A01H501U · Via Roma 1, 35100 Padova · nata 1990-05-14 · consensi true"
--  10_seconda_richiesta                "already_requested"
--  11_A_scrive_nella_tabella           "permission denied for table membership_requests"
--  12_A_chiama_admin_list              "forbidden"
--  13_A_chiama_admin_handle            "forbidden"
--  14_dopo_il_ritiro                   0
--  15_ritiro_senza_richiesta           "not_found"
--  16_B_senza_data_di_nascita          "dob_missing"
--  17_A_vede_solo_la_sua               "1 · Ada Provetta"
--  18_aperte_nel_pannello              "prova_a · prova-a@peaq.invalid · RSSMRA80A01H501U, prova_c · prova-c@peaq.invalid · VRDGPP85A01L781X"
--  19_fatta_senza_numero               "invalid_card_number"
--  20_scadenza_oggi                    "invalid_expiry"
--  21_stato_sbagliato                  "invalid_status"
--  22_richiesta_fatta                  "done · PQ-0001 · documento true · da giometto true"
--  23_documento_nato                   "membership_card · PEAQ · PQ-0001 · approved · scade tra un anno true · consenso true"
--  24_chiusa_due_volte                 "not_pending"
--  25_rifiuto_senza_motivo             "invalid_reason"
--  26_tutte_nel_pannello               "prova_a · done · PQ-0001 · da giometto, prova_c · rejected · Il codice fiscale non corrisponde al nome. · da giometto"
--  27_richiesta_che_non_esiste         "not_found"
--  28_documenti_di_A                   "medical_certificate · bike · pending, membership_card · PEAQ · approved"
--  29_A_chiede_ancora                  "already_active"
--  30_C_legge_il_motivo                "rejected · Il codice fiscale non corrisponde al nome."
--  31_richieste_di_C_dopo_forget       0
--  32_registro                         {"document.forget": 1, "membership.done": 1, "membership.request": 4, "membership.rejected": 1, "membership.withdraw": 1}
--  33_registro_senza_dati              0
-- Note: 04 e 05 sono i messaggi di Postgres (in inglese): conta che ci siano, il testo esatto può cambiare con la versione.
--       11: l'atleta ha solo la lettura della tabella; il messaggio può dire «permission denied for table membership_requests».
--       32: «membership.request» 4 = A due volte (prima e dopo il ritiro), C due volte (la prima rifiutata, poi di nuovo).
