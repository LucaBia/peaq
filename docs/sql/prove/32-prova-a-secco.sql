-- PROVA A SECCO del blocco 32 (sicurezza). Si esegue in coda al blocco 32 senza il suo «commit» finale: prova con i ruoli
-- veri (senza accesso, atleta, admin) che resti possibile tutto quello che fanno i due siti (`main` e `Giometto`) e niente
-- di più, poi solleva un errore apposta che annulla ogni cosa, blocco 32 compreso («ESITO {...}»).
-- Atleti finti `…@peaq.invalid`, gara finta. I valori attesi sono in fondo al file.
do $$
declare
  adm uuid; u uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); ev uuid; doc uuid; n integer; ok boolean; o jsonb := '{}'::jsonb;
  -- Una prova che deve riuscire scrive «ok» (o il numero letto), una che deve fallire scrive il messaggio d'errore.
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email, created_at) values (u, 'prova32-a@peaq.invalid', now()), (u2, 'prova32-b@peaq.invalid', now());

  -- ══ 1. SENZA ACCESSO (anon)
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin select count(*) into n from public.cities; o := o || jsonb_build_object('01_anon_legge_le_citta', n > 0); exception when others then o := o || jsonb_build_object('01_anon_legge_le_citta', sqlerrm); end;
  begin insert into public.waitlist (email, discipline, locale, consent) values ('prova32@peaq.invalid', 'running', 'it', true); o := o || '{"02_anon_lista_d_attesa":"ok"}'; exception when others then o := o || jsonb_build_object('02_anon_lista_d_attesa', sqlerrm); end;
  begin select count(*) into n from public.events; o := o || jsonb_build_object('03_anon_legge_le_gare', 'LEGGE ' || n || ' (male)'); exception when others then o := o || jsonb_build_object('03_anon_legge_le_gare', sqlerrm); end;
  begin perform public.has_role(adm, 'admin'); o := o || '{"04_anon_chiede_chi_e_admin":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('04_anon_chiede_chi_e_admin', sqlerrm); end;
  begin select count(*) into n from public.athlete_profiles; o := o || jsonb_build_object('05_anon_legge_i_profili', 'LEGGE ' || n || ' (male)'); exception when others then o := o || jsonb_build_object('05_anon_legge_i_profili', sqlerrm); end;
  begin select count(*) into n from public.waitlist; o := o || jsonb_build_object('06_anon_legge_la_lista', 'LEGGE ' || n || ' (male)'); exception when others then o := o || jsonb_build_object('06_anon_legge_la_lista', sqlerrm); end;
  begin update public.cities set name = name where false; o := o || '{"07_anon_scrive_le_citta":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('07_anon_scrive_le_citta', sqlerrm); end;
  -- La pagina pubblica del club (l'unica chiamata senza accesso della versione nuova): deve rispondere, anche se il club non c'è.
  begin perform public.public_club('club-che-non-esiste-prova32', null); o := o || '{"08_anon_pagina_pubblica_del_club":"ok"}';
  exception when others then o := o || jsonb_build_object('08_anon_pagina_pubblica_del_club', case when sqlerrm like 'permission denied%' then sqlerrm else 'ok (' || sqlerrm || ')' end); end;

  -- ══ 2. ATLETA (u), con l'accesso
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  begin ok := public.has_role(u, 'admin'); o := o || jsonb_build_object('09_atleta_has_role_su_di_se', ok); exception when others then o := o || jsonb_build_object('09_atleta_has_role_su_di_se', sqlerrm); end;
  begin select count(*) into n from public.athlete_profiles; o := o || jsonb_build_object('10_atleta_legge_i_profili', n); exception when others then o := o || jsonb_build_object('10_atleta_legge_i_profili', sqlerrm); end;
  begin select count(*) into n from public.user_roles; o := o || jsonb_build_object('11_atleta_legge_i_suoi_ruoli', n); exception when others then o := o || jsonb_build_object('11_atleta_legge_i_suoi_ruoli', sqlerrm); end;
  begin select count(*) into n from public.events where status = 'published'; o := o || jsonb_build_object('12_atleta_legge_le_gare', n > 0); exception when others then o := o || jsonb_build_object('12_atleta_legge_le_gare', sqlerrm); end;
  begin select count(*) into n from public.cities; o := o || jsonb_build_object('13_atleta_legge_le_citta', n > 0); exception when others then o := o || jsonb_build_object('13_atleta_legge_le_citta', sqlerrm); end;
  -- Salvataggio automatico della registrazione e preferenze delle notifiche (scrivono i due siti).
  begin insert into public.onboarding_progress (user_id, current_step, draft) values (u, 1, '{}'::jsonb);
        update public.onboarding_progress set current_step = 2 where user_id = u; o := o || '{"14_atleta_salva_la_registrazione":"ok"}';
  exception when others then o := o || jsonb_build_object('14_atleta_salva_la_registrazione', sqlerrm); end;
  begin delete from public.onboarding_progress where user_id = u; o := o || '{"15_atleta_cancella_la_registrazione":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('15_atleta_cancella_la_registrazione', sqlerrm); end;
  begin insert into public.notification_preferences (user_id, results) values (u, true);
        update public.notification_preferences set results = false where user_id = u; o := o || '{"16_atleta_salva_le_notifiche":"ok"}';
  exception when others then o := o || jsonb_build_object('16_atleta_salva_le_notifiche', sqlerrm); end;
  begin delete from public.notification_preferences where user_id = u; o := o || '{"17_atleta_cancella_le_notifiche":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('17_atleta_cancella_le_notifiche', sqlerrm); end;
  -- Documenti: caricare (con RETURNING, come i due siti) e togliere un documento in attesa; cambiarlo no.
  begin insert into public.athlete_documents (user_id, doc_type, status) values (u, 'medical_certificate', 'pending') returning id into doc; o := o || '{"18_atleta_carica_un_documento":"ok"}';
  exception when others then o := o || jsonb_build_object('18_atleta_carica_un_documento', sqlerrm); end;
  begin update public.athlete_documents set expires_on = current_date where id = doc; o := o || '{"19_atleta_cambia_un_documento":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('19_atleta_cambia_un_documento', sqlerrm); end;
  begin delete from public.athlete_documents where id = doc returning id into doc; o := o || jsonb_build_object('20_atleta_toglie_il_documento', case when doc is null then 'niente tolto' else 'ok' end);
  exception when others then o := o || jsonb_build_object('20_atleta_toglie_il_documento', sqlerrm); end;
  -- Quello che nessun sito fa direttamente (passa dalle funzioni del database).
  begin update public.athlete_profiles set username = username where user_id = u; o := o || '{"21_atleta_scrive_il_profilo":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('21_atleta_scrive_il_profilo', sqlerrm); end;
  begin insert into public.user_roles (user_id, role) values (u, 'admin'); o := o || '{"22_atleta_si_fa_admin":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('22_atleta_si_fa_admin', sqlerrm); end;
  begin truncate public.waitlist; o := o || '{"23_atleta_svuota_la_lista":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('23_atleta_svuota_la_lista', sqlerrm); end;
  begin insert into public.events (title, discipline, status, date_tbd, capacity, signup_mode) values ('Gara pirata prova32', 'run', 'draft', true, 5, 'none'); o := o || '{"24_atleta_crea_una_gara":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('24_atleta_crea_una_gara', sqlerrm); end;
  begin insert into public.waitlist (email, discipline, locale, consent) values ('prova32-b@peaq.invalid', 'cycling', 'en', true); o := o || '{"25_atleta_lista_d_attesa":"ok"}'; exception when others then o := o || jsonb_build_object('25_atleta_lista_d_attesa', sqlerrm); end;
  -- Le funzioni dell'app non cambiano: una per tutte, la conferma della gara pilota letta dall'atleta.
  begin select count(*) into n from public.event_signup('431dd231-6d5a-4d22-99e7-b68c03f0eb5f'); o := o || jsonb_build_object('26_atleta_usa_le_funzioni_dell_app', 'ok ' || n); exception when others then o := o || jsonb_build_object('26_atleta_usa_le_funzioni_dell_app', sqlerrm); end;

  -- ══ 3. ADMIN (giometto): il pannello crea, cambia, legge (anche created_by) e cancella una gara.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin
    insert into public.events (title, discipline, starts_at, capacity, status, invite_only, date_tbd, signup_mode, signup_open, format, lap_m)
    values ('Gara di prova 32', 'run', now() + interval '30 days', 5, 'draft', false, true, 'none', false, 'classic', 1000) returning id into ev;
    update public.events set title = 'Gara di prova 32 bis' where id = ev;
    select count(*) into n from public.events where id = ev and created_by = adm;
    delete from public.events where id = ev;
    o := o || jsonb_build_object('27_admin_crea_cambia_legge_cancella_una_gara', 'ok · created_by ' || n);
  exception when others then o := o || jsonb_build_object('27_admin_crea_cambia_legge_cancella_una_gara', sqlerrm); end;
  begin ok := public.has_role(adm, 'admin'); o := o || jsonb_build_object('28_admin_has_role', ok); exception when others then o := o || jsonb_build_object('28_admin_has_role', sqlerrm); end;

  -- ══ 4. STRUTTURA (come proprietario)
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '29_permessi_anon', (select jsonb_object_agg(t, p) from (select table_name t, string_agg(privilege_type, ',' order by privilege_type) p from information_schema.role_table_grants
       where table_schema = 'public' and grantee = 'anon' group by table_name) x),
    '30_permessi_authenticated_12_tabelle', (select jsonb_object_agg(t, p) from (select table_name t, string_agg(privilege_type, ',' order by privilege_type) p from information_schema.role_table_grants
       where table_schema = 'public' and grantee = 'authenticated' and table_name in ('cities','events','waitlist','user_roles','athlete_private','athlete_ratings','athlete_profiles',
         'athlete_documents','athlete_performance','athlete_progression','onboarding_progress','notification_preferences') group by table_name) x),
    '31_has_role', (select 'anon ' || has_function_privilege('anon', p.oid, 'execute') || ' · authenticated ' || has_function_privilege('authenticated', p.oid, 'execute') from pg_proc p where p.proname = 'has_role'),
    '32_search_path', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('peaq_code_price','peaq_lobby_opens','peaq_lobby_closes','peaq_signup_closes','peaq_week_start')
       and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c = 'search_path=public')));
  -- Chiavi esterne: una riga per un account che non esiste viene rifiutata; cancellando un account spariscono le sue righe.
  begin insert into public.onboarding_progress (user_id, current_step, draft) values (gen_random_uuid(), 1, '{}'::jsonb); o := o || '{"33_riga_senza_account":"ACCETTATA (male)"}';
  exception when others then o := o || jsonb_build_object('33_riga_senza_account', sqlerrm); end;
  insert into public.onboarding_progress (user_id, current_step, draft) values (u2, 1, '{}'::jsonb);
  insert into public.notification_preferences (user_id, results) values (u2, true);
  insert into public.athlete_documents (user_id, doc_type, status) values (u2, 'membership_card', 'pending');
  delete from auth.users where id = u2;
  o := o || jsonb_build_object('34_account_cancellato_righe_rimaste',
    (select count(*) from public.onboarding_progress where user_id = u2) + (select count(*) from public.notification_preferences where user_id = u2) + (select count(*) from public.athlete_documents where user_id = u2));
  o := o || jsonb_build_object('35_gara_pilota_intatta', (select status || ' · ' || coalesce(signup_open::text, '-') from public.events where id = '431dd231-6d5a-4d22-99e7-b68c03f0eb5f'));

  raise exception 'ESITO %', o;
end $$;

-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI
--  01_anon_legge_le_citta                     true
--  02_anon_lista_d_attesa                     "ok"                 (modulo della landing di main)
--  03_anon_legge_le_gare                      "permission denied for table events"
--  04_anon_chiede_chi_e_admin                 "permission denied for function has_role"
--  05_anon_legge_i_profili                    "permission denied for table athlete_profiles"
--  06_anon_legge_la_lista                     "permission denied for table waitlist"
--  07_anon_scrive_le_citta                    "permission denied for table cities"
--  08_anon_pagina_pubblica_del_club           "ok" oppure "ok (…)" con l'errore del club che non c'è, mai «permission denied»
--  09_atleta_has_role_su_di_se                false
--  10_atleta_legge_i_profili                  0                    (solo il proprio, che l'atleta finto non ha)
--  11_atleta_legge_i_suoi_ruoli               0
--  12_atleta_legge_le_gare                    true
--  13_atleta_legge_le_citta                   true
--  14_atleta_salva_la_registrazione           "ok"
--  15_atleta_cancella_la_registrazione        "permission denied for table onboarding_progress"
--  16_atleta_salva_le_notifiche               "ok"
--  17_atleta_cancella_le_notifiche            "permission denied for table notification_preferences"
--  18_atleta_carica_un_documento              "ok"
--  19_atleta_cambia_un_documento              "permission denied for table athlete_documents"
--  20_atleta_toglie_il_documento              "ok"
--  21_atleta_scrive_il_profilo                "permission denied for table athlete_profiles"
--  22_atleta_si_fa_admin                      "permission denied for table user_roles"
--  23_atleta_svuota_la_lista                  "permission denied for table waitlist"
--  24_atleta_crea_una_gara                    "new row violates row-level security policy for table \"events\""   (permesso c'è, la regola lo ferma)
--  25_atleta_lista_d_attesa                   "ok"
--  26_atleta_usa_le_funzioni_dell_app         "ok 1"
--  27_admin_crea_cambia_legge_cancella_una_gara  "ok · created_by 1"
--  28_admin_has_role                          true
--  29_permessi_anon                           {"cities": "SELECT", "waitlist": "INSERT"}
--  30_permessi_authenticated_12_tabelle       cities SELECT · events DELETE,INSERT,SELECT,UPDATE · waitlist INSERT · user_roles e le cinque athlete_* SELECT ·
--                                             athlete_documents DELETE,INSERT,SELECT · onboarding_progress e notification_preferences INSERT,SELECT,UPDATE
--  31_has_role                                "anon false · authenticated true"
--  32_search_path                             5
--  33_riga_senza_account                      «insert or update on table "onboarding_progress" violates foreign key constraint …»
--  34_account_cancellato_righe_rimaste        0
--  35_gara_pilota_intatta                     "published · false"
