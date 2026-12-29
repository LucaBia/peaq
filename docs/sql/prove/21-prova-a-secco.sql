-- PROVA A SECCO del blocco 21 (lobby e check-in). Atleti e gare finti; alla fine un errore apposta annulla tutto («ESITO {...}»).
-- Valori attesi in fondo al file.
do $$
declare
  adm uuid; ua uuid := gen_random_uuid(); ub uuid := gen_random_uuid(); uc uuid := gen_random_uuid(); ud uuid := gen_random_uuid();
  ev uuid; ev2 uuid; ev3 uuid; o jsonb := '{}'::jsonb; m_a uuid; m_b uuid; ann uuid; code text; res jsonb;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email) values (ua, 'prova-a@peaq.invalid'), (ub, 'prova-b@peaq.invalid'), (uc, 'prova-c@peaq.invalid'), (ud, 'prova-d@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (ua, 'prova_a', 'IT', 'it-padova', 'run', 9001, now()), (ub, 'prova_b', 'IT', 'it-padova', 'run', 9002, now()),
         (uc, 'prova_c', 'IT', 'it-padova', 'run', 9003, now()), (ud, 'prova_d', 'IT', 'it-padova', 'run', 9004, now());
  insert into public.athlete_ratings (user_id, discipline) values (ua, 'run'), (ub, 'run'), (uc, 'run') on conflict do nothing;
  update public.athlete_ratings set rating = 250, league = 'collina' where user_id = ua and discipline = 'run';
  update public.athlete_ratings set rating = 420, league = 'passo' where user_id = ub and discipline = 'run';
  update public.athlete_ratings set rating = 380, league = 'passo' where user_id = uc and discipline = 'run';

  -- Tre gare: una stasera (lobby aperta), una tra tre giorni (lobby non ancora aperta), una di 30 ore fa (lobby chiusa).
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status) values ('Gara di stasera', 'run', now() + interval '10 hours', 'published') returning id into ev;
  perform public.admin_set_event_waves(ev, jsonb_build_array(
    jsonb_build_object('leagues', jsonb_build_array('collina'), 'starts_at', now() + interval '10 hours'),
    jsonb_build_object('leagues', jsonb_build_array('passo'), 'starts_at', now() + interval '10 hours 2 minutes')));
  insert into public.events (title, discipline, starts_at, status) values ('Gara tra tre giorni', 'run', now() + interval '3 days', 'published') returning id into ev2;
  perform public.admin_set_event_waves(ev2, '[{"leagues":["collina"]}]'::jsonb);
  insert into public.events (title, discipline, starts_at, status) values ('Gara di ieri', 'run', now() - interval '30 hours', 'published') returning id into ev3;
  perform public.admin_set_event_waves(ev3, '[{"leagues":["collina"]}]'::jsonb);
  perform public.admin_set_registration(ev, ua, 'confirmed', 'collina');
  perform public.admin_set_registration(ev, ub, 'confirmed', 'passo');
  perform public.admin_set_registration(ev, uc, 'confirmed', 'passo');
  perform public.admin_set_registration(ev2, ua, 'confirmed', 'collina');
  perform public.admin_set_registration(ev3, ua, 'confirmed', 'collina');

  -- 1. Lo stato della lobby: aperta con il codice per A, niente per D (senza posto), non ancora aperta, chiusa.
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('01_A_stasera', (public.lobby_state(ev)->>'phase') || case when (public.lobby_state(ev)->'my'->>'code') is not null then ' · con codice' else ' · senza codice' end,
    '03_A_tra_tre_giorni', (public.lobby_state(ev2)->>'phase') || case when (public.lobby_state(ev2)->'my'->>'code') is not null then ' · con codice' else ' · senza codice' end,
    '04_A_gara_di_ieri', public.lobby_state(ev3)->>'phase');
  perform set_config('request.jwt.claims', json_build_object('sub', ud, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('02_D_senza_posto', (public.lobby_state(ev)->>'phase') || ' · my ' || (public.lobby_state(ev)->'my')::text);

  -- 2. Scrivere: solo chi ha un posto, solo a lobby aperta, non vuoto, non troppo lungo, al massimo 5 al minuto.
  begin perform public.lobby_send(ev, 'ciao'); o := o || '{"05_D_scrive":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('05_D_scrive', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  begin perform public.lobby_send(ev2, 'ciao'); o := o || '{"06_A_scrive_prima_dell_apertura":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('06_A_scrive_prima_dell_apertura', sqlerrm); end;
  begin perform public.lobby_send(ev, '   '); o := o || '{"07_messaggio_vuoto":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('07_messaggio_vuoto', sqlerrm); end;
  begin perform public.lobby_send(ev, repeat('x', 501)); o := o || '{"08_messaggio_troppo_lungo":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('08_messaggio_troppo_lungo', sqlerrm); end;
  m_a := public.lobby_send(ev, 'Qualcuno viene da Padova?');
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  m_b := public.lobby_send(ev, 'Io, ho due posti liberi.');
  o := o || jsonb_build_object('09_B_legge', (select count(*) from public.lobby_read(ev)));
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  perform public.lobby_send(ev, 'due'); perform public.lobby_send(ev, 'tre'); perform public.lobby_send(ev, 'quattro'); perform public.lobby_send(ev, 'cinque');
  begin perform public.lobby_send(ev, 'sei'); o := o || '{"10_sesto_messaggio_in_un_minuto":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('10_sesto_messaggio_in_un_minuto', sqlerrm); end;

  -- 3. Blocchi e profilo non pubblico: C blocca A e non lo legge più; B nasconde il profilo, non può scrivere e A non lo legge più.
  perform set_config('request.jwt.claims', json_build_object('sub', uc, 'role', 'authenticated')::text, true);
  perform public.block_athlete(ua);
  o := o || jsonb_build_object('11_C_che_ha_bloccato_A_legge', (select count(*) from public.lobby_read(ev)));
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('12_A_legge', (select count(*) from public.lobby_read(ev)));
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  perform public.save_privacy(false, true, true, false);
  begin perform public.lobby_send(ev, 'ci sono'); o := o || '{"13_B_con_profilo_non_pubblico_scrive":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('13_B_con_profilo_non_pubblico_scrive', sqlerrm); end;
  o := o || jsonb_build_object('15_B_legge_ancora_il_suo', (select count(*) from public.lobby_read(ev)));
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('14_A_non_legge_piu_B', (select count(*) from public.lobby_read(ev)));
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  perform public.save_privacy(true, true, true, false);

  -- 4. Segnalazioni: C segnala due volte il messaggio di B (ne resta una), B non segnala il suo, D non ha un posto.
  begin perform public.lobby_report(m_b); o := o || '{"16_B_segnala_il_suo":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('16_B_segnala_il_suo', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', ud, 'role', 'authenticated')::text, true);
  begin perform public.lobby_report(m_b); o := o || '{"17_D_segnala":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('17_D_segnala', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', uc, 'role', 'authenticated')::text, true);
  perform public.lobby_report(m_b);
  perform public.lobby_report(m_b);
  o := o || jsonb_build_object('18_C_lo_vede_segnalato', (select m.reported from public.lobby_read(ev) m where m.id = m_b));

  -- 5. Admin: due annunci fissati (ne resta fissato uno), segnalazioni, nascondere un messaggio.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  ann := public.admin_lobby_announce(ev, 'Pettorali dalle 15:30 al ritrovo.', true);
  ann := public.admin_lobby_announce(ev, 'Via alle 16:05.', true);
  o := o || jsonb_build_object('19_messaggi_fissati', (select count(*) from public.lobby_messages m where m.event_id = ev and m.pinned),
    '20_segnalazioni_aperte_sul_messaggio_di_B', (select m.reports_open from public.admin_lobby(ev) m where m.id = m_b),
    '21_da_moderare_in_tutte_le_gare', (select count(*) from public.admin_lobby()));
  begin perform public.admin_lobby_pin(m_a, true); o := o || '{"24_fissare_il_messaggio_di_un_atleta":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('24_fissare_il_messaggio_di_un_atleta', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('22_primo_messaggio_per_A', (select m.body || ' · autore ' || coalesce(m.username, 'nessuno') || ' · fissato ' || m.pinned::text from public.lobby_read(ev) m limit 1));
  begin perform public.lobby_report(ann); o := o || '{"23_segnalare_un_annuncio":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('23_segnalare_un_annuncio', sqlerrm); end;
  begin perform count(*) from public.admin_lobby(ev); o := o || '{"27_atleta_chiama_admin_lobby":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('27_atleta_chiama_admin_lobby', sqlerrm); end;
  o := o || jsonb_build_object('28_tabella_letta_direttamente_da_A', (select count(*) from public.lobby_messages));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_lobby_hide(m_b, true);
  o := o || jsonb_build_object('25_dopo_averlo_nascosto', (select 'nascosto ' || m.hidden::text || ' · aperte ' || m.reports_open || ' · totali ' || m.reports_total from public.admin_lobby(ev) m where m.id = m_b));
  perform set_config('request.jwt.claims', json_build_object('sub', uc, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('26_C_legge_solo_gli_annunci', (select count(*) from public.lobby_read(ev)));

  -- 6. Griglie: A non vede C (che lo ha bloccato) ma il totale della partenza resta 2; B vede la sua partenza dal rating più alto.
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('29_griglie_viste_da_A', (select jsonb_agg((w->>'number') || ' · partono ' || (w->>'total') || ' · visibili ' || jsonb_array_length(w->'athletes')) from jsonb_array_elements(public.lobby_grids(ev)) w));
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('30_partenza_di_B', (select jsonb_agg((w->>'username') || ' ' || (w->>'rating') || case when (w->>'me')::boolean then ' (io)' else '' end) from jsonb_array_elements(public.lobby_grids(ev)->1->'athletes') w));
  perform set_config('request.jwt.claims', json_build_object('sub', ud, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('31_griglie_per_D', public.lobby_grids(ev));

  -- 7. Check-in con il codice del QR di A: la prima volta lo fa, la seconda dice «già fatto»; codici sbagliati; solo admin.
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  code := public.lobby_state(ev)->'my'->>'code';
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  begin perform public.admin_check_in_code(ev, code); o := o || '{"38_atleta_fa_il_check_in":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('38_atleta_fa_il_check_in', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  res := public.admin_check_in_code(ev, code);
  o := o || jsonb_build_object('32_check_in', (res->>'username') || ' · pettorale ' || (res->>'bib_number') || ' · ' || (res->>'league') || ' · già fatto ' || (res->>'already'));
  res := public.admin_check_in_code(ev, code);
  o := o || jsonb_build_object('33_secondo_check_in', 'già fatto ' || (res->>'already'),
    '34_iscrizione_di_A', (select r.status || case when r.checked_in_at is not null then ' con orario' else ' senza orario' end from public.registrations r where r.event_id = ev and r.user_id = ua));
  begin perform public.admin_check_in_code(ev2, code); o := o || '{"35_codice_di_un_altra_gara":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('35_codice_di_un_altra_gara', sqlerrm); end;
  begin perform public.admin_check_in_code(ev, gen_random_uuid()::text); o := o || '{"36_codice_inesistente":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('36_codice_inesistente', sqlerrm); end;
  begin perform public.admin_check_in_code(ev, 'https://example.com'); o := o || '{"37_un_altro_qr":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('37_un_altro_qr', sqlerrm); end;

  -- 8. Gara annullata: chi era iscritto lo legge nella lobby, gli altri non vedono niente.
  update public.events set status = 'cancelled' where id = ev2;
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('39_gara_annullata_per_A', public.lobby_state(ev2)->>'phase');
  perform set_config('request.jwt.claims', json_build_object('sub', ud, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('40_gara_annullata_per_D', public.lobby_state(ev2));

  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('41_registro', (select jsonb_object_agg(s.action, s.n) from (
    select l.action, count(*) as n from public.activity_log l
    where l.created_at = now() and (l.action like 'lobby.%' or l.action = 'registration.check_in') group by l.action) s));
  raise exception 'ESITO %', o;
end $$;

-- Valori attesi:
--  01_A_stasera                          "open · con codice"
--  02_D_senza_posto                      "not_registered · my null"
--  03_A_tra_tre_giorni                   "before · senza codice"
--  04_A_gara_di_ieri                     "closed"
--  05_D_scrive                           "not_registered"
--  06_A_scrive_prima_dell_apertura       "closed"
--  07_messaggio_vuoto                    "empty"
--  08_messaggio_troppo_lungo             "too_long"
--  09_B_legge                            2
--  10_sesto_messaggio_in_un_minuto       "too_fast"
--  11_C_che_ha_bloccato_A_legge          1      (solo il messaggio di B)
--  12_A_legge                            6      (i suoi 5 e quello di B)
--  13_B_con_profilo_non_pubblico_scrive  "private_profile"
--  14_A_non_legge_piu_B                  5
--  15_B_legge_ancora_il_suo              6
--  16_B_segnala_il_suo                   "own_message"
--  17_D_segnala                          "not_registered"
--  18_C_lo_vede_segnalato                true
--  19_messaggi_fissati                   1
--  20_segnalazioni_aperte_sul_messaggio_di_B  1
--  21_da_moderare_in_tutte_le_gare       1      (di più se nel database vero ci sono già messaggi segnalati)
--  22_primo_messaggio_per_A              "Via alle 16:05. · autore nessuno · fissato true"
--  23_segnalare_un_annuncio              "announcement"
--  24_fissare_il_messaggio_di_un_atleta  "not_announcement"
--  25_dopo_averlo_nascosto               "nascosto true · aperte 0 · totali 1"
--  26_C_legge_solo_gli_annunci           2
--  27_atleta_chiama_admin_lobby          "forbidden"
--  28_tabella_letta_direttamente_da_A    0
--  29_griglie_viste_da_A                 ["1 · partono 1 · visibili 1", "2 · partono 2 · visibili 1"]
--  30_partenza_di_B                      ["prova_b 420 (io)", "prova_c 380"]
--  31_griglie_per_D                      null
--  32_check_in                           "prova_a · pettorale 9001 · collina · già fatto false"
--  33_secondo_check_in                   "già fatto true"
--  34_iscrizione_di_A                    "checked_in con orario"
--  35_codice_di_un_altra_gara            "other_event"
--  36_codice_inesistente                 "invalid_code"
--  37_un_altro_qr                        "invalid_code"
--  38_atleta_fa_il_check_in              "forbidden"
--  39_gara_annullata_per_A               "cancelled"
--  40_gara_annullata_per_D               null
--  41_registro                           {"lobby.hide": 1, "lobby.report": 1, "lobby.message": 6, "lobby.announce": 2, "registration.check_in": 1}
