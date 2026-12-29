-- PROVA A SECCO del blocco 22 (club). Atleti, club e gare finti; alla fine un errore apposta annulla tutto («ESITO {...}»).
-- Da sola (dopo il blocco 22) o in coda al blocco 22 senza «commit».
-- I club finti stanno a Zagabria, dove non ci sono club veri: così posizioni e punteggi sono sempre gli stessi.
-- A capitano del club Uno (corsa, aperto) con B e C; D capitano del club Due (corsa e bici, su richiesta) con E e F; H guarda da fuori; G non ha finito la registrazione.
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); d uuid := gen_random_uuid();
  e uuid := gen_random_uuid(); f uuid := gen_random_uuid(); g uuid := gen_random_uuid(); h uuid := gen_random_uuid();
  k1 uuid; k2 uuid; ev uuid; ev_old uuid; ev_new uuid; p1 uuid; p2 uuid; p3 uuid; rq uuid; rq2 uuid; code text; x text; j jsonb; rep uuid;
  o jsonb := '{}'::jsonb; city text := 'hr-zagreb';
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid'), (b, 'prova-b@peaq.invalid'), (c, 'prova-c@peaq.invalid'), (d, 'prova-d@peaq.invalid'),
    (e, 'prova-e@peaq.invalid'), (f, 'prova-f@peaq.invalid'), (g, 'prova-g@peaq.invalid'), (h, 'prova-h@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', city, 'run', 9001, now()), (b, 'prova_b', 'IT', city, 'run', 9002, now()), (c, 'prova_c', 'IT', city, 'run', 9003, now()),
         (d, 'prova_d', 'IT', city, 'run', 9004, now()), (e, 'prova_e', 'IT', city, 'run', 9005, now()), (f, 'prova_f', 'IT', city, 'run', 9006, now()),
         (g, 'prova_g', 'IT', city, 'run', 9007, null), (h, 'prova_h', 'IT', city, 'run', 9008, now());
  insert into public.athlete_ratings (user_id, discipline) values (a, 'run'), (b, 'run'), (c, 'run'), (d, 'run'), (e, 'run'), (f, 'run');
  update public.athlete_ratings set rating = 600, league = 'cresta' where user_id = a;
  update public.athlete_ratings set rating = 500, league = 'cresta' where user_id = b;
  update public.athlete_ratings set rating = 400, league = 'passo' where user_id = c;
  update public.athlete_ratings set rating = 300, league = 'collina' where user_id = d;
  update public.athlete_ratings set rating = 200, league = 'collina' where user_id = e;
  update public.athlete_ratings set rating = 100, league = 'valle' where user_id = f;

  -- Tre gare di corsa: una di 10 giorni fa, una di 7 mesi fa (fuori dai 6 mesi), una di 5 giorni fa con risultati solo in anteprima.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Prova club 5K', 'run', now() - interval '10 days', 'published', 5000) returning id into ev;
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Prova club vecchia', 'run', now() - interval '7 months', 'published', 5000) returning id into ev_old;
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Prova club anteprima', 'run', now() - interval '5 days', 'published', 5000) returning id into ev_new;

  -- 1. Creare un club.
  perform set_config('request.jwt.claims', json_build_object('sub', g, 'role', 'authenticated')::text, true);
  begin perform public.create_club('Prova Club Zero', city, 'run', 'open', 'blue'); o := o || '{"01_senza_registrazione":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('01_senza_registrazione', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  k1 := public.create_club('  Prova   Club Uno ', city, 'run', 'open', 'blue', 'https://chat.whatsapp.com/AbC123', 'https://instagram.com/prova.club', null);
  o := o || jsonb_build_object('02_club_creato', (select name || ' · ' || slug || ' · ' || status from public.clubs where id = k1),
    '03_capitano', (select role from public.my_club()));
  begin perform public.create_club('Prova Club Bis', city, 'run', 'open', 'blue'); o := o || '{"04_secondo_club":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('04_secondo_club', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  begin perform public.create_club('prova club UNO', city, 'run', 'open', 'blue'); o := o || '{"05_nome_gia_preso":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('05_nome_gia_preso', sqlerrm); end;
  begin perform public.create_club('Prova Club Due', city, 'both', 'request', 'green', null, 'http://instagram.com/x', null); o := o || '{"06_link_non_valido":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('06_link_non_valido', sqlerrm); end;

  -- 2. Club aperto: B e C entrano. Sotto i 3 membri niente classifica; da 3 sì.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  x := public.join_club(k1);
  o := o || jsonb_build_object('07_B_entra', x);
  j := public.club_detail(k1);
  o := o || jsonb_build_object('08_in_due', jsonb_build_array(j->'members', j->'score', j->'rank'), '09_whatsapp_per_i_membri', j->>'whatsapp_url', '10_codice_invito_solo_a_chi_gestisce', j->'invite_code');
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  x := public.join_club(k1);
  j := public.club_detail(k1);
  o := o || jsonb_build_object('11_in_tre', jsonb_build_array(j->'members', j->'best', j->'finishes', j->'score', j->'rank'));

  -- 3. Gare finite: conta solo chi era nel club quel giorno (B, entrato «30 giorni fa»), negli ultimi 6 mesi, con risultato pubblicato.
  perform set_config('role', 'postgres', true);
  update public.club_members set joined_at = now() - interval '30 days' where user_id in (a, b);
  insert into public.results (event_id, user_id, discipline, status, position_wave, state, published_at) values
    (ev, b, 'run', 'finished', 1, 'published', now()),      -- conta
    (ev, c, 'run', 'finished', 2, 'published', now()),      -- C è entrato oggi, dopo la gara: non conta
    (ev, d, 'run', 'finished', 3, 'published', now()),      -- D non è nel club
    (ev, a, 'run', 'dnf', null, 'published', now()),        -- ritirato: non conta
    (ev_old, b, 'run', 'finished', 1, 'published', now()),  -- 7 mesi fa: non conta
    (ev_new, b, 'run', 'finished', 1, 'preview', null);     -- non pubblicato: non conta
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  j := public.club_detail(k1);
  o := o || jsonb_build_object('12_con_una_gara_finita', jsonb_build_array(j->'best', j->'finishes', j->'score', j->'rank', j->'my_place'), '13_codice_invito_al_capitano', (j->>'invite_code') ~ '^[a-z0-9]{10}$');

  -- 4. Club su richiesta: E e F chiedono; decide il capitano; con il link di invito si entra subito.
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  k2 := public.create_club('Prova Club Due', city, 'both', 'request', 'green');
  code := public.club_detail(k2)->>'invite_code';
  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  x := public.join_club(k2);
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  x := x || ' / ' || public.join_club(k2);
  o := o || jsonb_build_object('14_E_e_F_chiedono', x, '15_bacheca_chiusa_a_chi_non_e_dentro', public.club_detail(k2)->'board_open');
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('16_richieste_viste_dal_capitano', (select jsonb_agg(jsonb_build_array(r.username, r.league, r.rating) order by r.username) from public.club_requests(k2) r));
  select r.id into rq from public.club_requests(k2) r where r.user_id = e;
  select r.id into rq2 from public.club_requests(k2) r where r.user_id = f;
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  begin perform public.decide_club_request(rq, true); o := o || '{"17_decide_chi_non_gestisce":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('17_decide_chi_non_gestisce', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  x := public.decide_club_request(rq, true);
  x := x || ' / ' || public.decide_club_request(rq2, false);
  o := o || jsonb_build_object('18_accetta_E_rifiuta_F', x);
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  x := public.join_club(k2, upper(code));
  o := o || jsonb_build_object('19_F_entra_con_il_link', x);
  begin perform public.join_club(k1); o := o || '{"20_due_club_insieme":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('20_due_club_insieme', sqlerrm); end;

  -- 5. Classifiche: corsa (Uno 1510, Due 600) e bici (solo Due, che è «corsa e bici»: nessun rating di bici, 0 punti).
  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '21_classifica_corsa', (select jsonb_agg(jsonb_build_array(r.name, r.rank, r.score, r.members, r.mine) order by r.rank) from public.club_ranking('run', city) r),
    '22_classifica_bici', (select jsonb_agg(jsonb_build_array(r.name, r.rank, r.score)) from public.club_ranking('bike', city) r));
  j := public.club_detail(k2);
  o := o || jsonb_build_object('23_da_superare', j->'above', '24_il_mio_posto_nel_club', j->'my_place', '25_vantaggio_del_primo', public.club_detail(k1)->'lead');

  -- 6. Solo su invito: senza link non si entra.
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  perform public.update_club(k2, 'Prova Club Due', city, 'invite', 'wine', null, null, 'https://www.strava.com/clubs/prova-due');
  perform set_config('request.jwt.claims', json_build_object('sub', h, 'role', 'authenticated')::text, true);
  begin perform public.join_club(k2); o := o || '{"26_solo_su_invito":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('26_solo_su_invito', sqlerrm); end;
  o := o || jsonb_build_object('27_invito_letto_dal_codice', public.club_by_invite(code)->>'name', '28_codice_sbagliato', public.club_by_invite('0000000000'));
  begin perform public.update_club(k2, 'Prova Club Tre', city, 'open', 'blue'); o := o || '{"29_modifica_chi_non_e_capitano":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('29_modifica_chi_non_e_capitano', sqlerrm); end;

  -- 7. Ruoli e bacheca: scrivono capitano e vice; un solo vice; un solo post fissato.
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  perform public.set_club_role(e, 'vice');
  begin perform public.set_club_role(f, 'vice'); o := o || '{"30_secondo_vice":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('30_secondo_vice', sqlerrm); end;
  perform public.set_club_role(f, 'og');
  p1 := public.post_to_club('Primo post del capitano', true);
  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  p2 := public.post_to_club('  Post del vice, fissato  ', true);
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  begin perform public.post_to_club('Post di un membro'); o := o || '{"31_scrive_un_membro":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('31_scrive_un_membro', sqlerrm); end;
  o := o || jsonb_build_object('32_bacheca_vista_da_un_membro', (select jsonb_agg(jsonb_build_array(p.author_username, p.author_role, p.body, p.pinned, p.can_delete) order by p.pinned desc, p.created_at desc, p.body) from public.club_board(k2) p));
  begin perform public.delete_club_post(p1); o := o || '{"33_cancella_il_post_di_un_altro":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('33_cancella_il_post_di_un_altro', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  p3 := public.post_to_club('Post del club aperto');
  perform set_config('request.jwt.claims', json_build_object('sub', h, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('34_da_fuori_bacheca_del_club_su_invito', (select count(*) from public.club_board(k2)), '35_da_fuori_bacheca_del_club_aperto', (select count(*) from public.club_board(k1)),
    '36_da_fuori_niente_whatsapp', public.club_detail(k1)->'whatsapp_url', '37_da_fuori_instagram', public.club_detail(k1)->>'instagram_url');

  -- 8. Segnalare e nascondere.
  perform public.report_club_content('club', k1, 'spam', 'Prova');
  perform public.report_club_content('club', k1, 'fake');
  perform public.report_club_content('club_post', p3, 'offensive');
  begin perform public.report_club_content('club', k1, 'boh'); o := o || '{"38_motivo_sbagliato":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('38_motivo_sbagliato', sqlerrm); end;
  begin perform public.report_club_content('club_post', p1, 'spam'); o := o || '{"39_segnala_un_post_che_non_vede":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('39_segnala_un_post_che_non_vede', sqlerrm); end;
  perform public.hide_club_content('club', k1);
  perform public.hide_club_content('club_post', p3);
  o := o || jsonb_build_object('40_club_nascosto_fuori_dall_elenco', (select count(*) from public.club_ranking('run', city) r where r.club_id = k1),
    '41_club_nascosti', (select jsonb_agg(n.name) from public.my_hidden_clubs() n), '42_post_nascosto', (select count(*) from public.club_board(k1)));
  perform public.hide_club_content('club', k1, false);
  o := o || jsonb_build_object('43_di_nuovo_in_elenco', (select count(*) from public.club_ranking('run', city) r where r.club_id = k1));
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin perform public.hide_club_content('club', k1); o := o || '{"44_nascondere_il_proprio_club":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('44_nascondere_il_proprio_club', sqlerrm); end;

  -- 9. Elenco dei membri: B ha il profilo non pubblico. Da fuori non si vede; il capitano lo vede.
  perform set_config('role', 'postgres', true);
  insert into public.athlete_settings (user_id, public_profile) values (b, false) on conflict (user_id) do update set public_profile = false;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', h, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('45_membri_visti_da_fuori', (select jsonb_agg(jsonb_build_array(m.username, m.role, m.rating, m.rank) order by m.rank) from public.club_member_ranking(k1) m));
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('46_membri_visti_dal_capitano', (select count(*) from public.club_member_ranking(k1)), '47_punteggio_conta_anche_B', public.club_detail(k1)->'score');

  -- 10. Uscire: il capitano passa prima il ruolo; i punti fatti restano al club; senza capitano subentra il vice; l'ultimo che esce chiude il club.
  begin perform public.leave_club(); o := o || '{"48_capitano_esce_senza_passare_il_ruolo":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('48_capitano_esce_senza_passare_il_ruolo', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform public.leave_club();
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  j := public.club_detail(k1);
  o := o || jsonb_build_object('49_dopo_l_uscita_di_B', jsonb_build_array(j->'members', j->'finishes', j->'score', j->'rank'));
  perform public.transfer_club_captain(c);
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('50_ruoli_dopo_il_passaggio', (select jsonb_object_agg(pr.username, m.role) from public.club_members m join public.athlete_profiles pr on pr.user_id = m.user_id where m.club_id = k1));
  delete from public.club_members where club_id = k2 and user_id = d;   -- come quando il capitano elimina l'account
  o := o || jsonb_build_object('51_subentra_il_vice', (select jsonb_object_agg(pr.username, m.role) from public.club_members m join public.athlete_profiles pr on pr.user_id = m.user_id where m.club_id = k2));
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  perform public.remove_club_member(f);
  perform public.leave_club();
  o := o || jsonb_build_object('52_non_si_vede_piu', public.club_detail(k2));
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('53_club_rimasto_vuoto', (select status from public.clubs where id = k2));

  -- 11. Pagina web pubblica: senza accesso si leggono solo i numeri del club; le altre funzioni no.
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
  j := public.public_club('prova-club-uno');
  o := o || jsonb_build_object('54_pagina_pubblica_campi', (select jsonb_agg(k order by k) from jsonb_object_keys(j) k),
    '55_pagina_pubblica', jsonb_build_array(j->'name', j->'city', j->'members', j->'scores', j->'invited'),
    '56_club_chiuso', public.public_club('prova-club-due'));
  begin perform public.club_detail(k1); o := o || '{"57_senza_accesso":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('57_senza_accesso', sqlerrm); end;
  begin perform (select count(*) from public.club_private); o := o || '{"58_codici_di_invito_letti_da_fuori":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('58_codici_di_invito_letti_da_fuori', sqlerrm); end;

  -- 12. Admin: elenco, sospendere con un motivo, nascondere un post, segnalazioni.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', h, 'role', 'authenticated')::text, true);
  begin perform public.admin_clubs(); o := o || '{"59_elenco_admin_a_un_atleta":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('59_elenco_admin_a_un_atleta', sqlerrm); end;
  begin perform (select count(*) from public.club_private); o := o || '{"60_codici_di_invito_letti_da_un_atleta":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('60_codici_di_invito_letti_da_un_atleta', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('61_elenco_admin', (select jsonb_agg(jsonb_build_array(r.name, r.status, r.captain_username, r.members, r.score, r.open_reports) order by r.name) from public.admin_clubs() r where r.name like 'Prova Club%'));
  j := public.admin_club_detail(k1);
  o := o || jsonb_build_object('62_scheda_admin', jsonb_build_array(jsonb_array_length(j->'members'), jsonb_array_length(j->'posts'), jsonb_array_length(j->'reports'), j->'scores'->0->'score'));
  begin perform public.admin_set_club_status(k1, 'hidden', ' '); o := o || '{"63_sospendere_senza_motivo":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('63_sospendere_senza_motivo', sqlerrm); end;
  perform public.admin_set_club_post_hidden(p3, true, 'Prova a secco');
  select (r->>'id')::uuid into rep from jsonb_array_elements(j->'reports') r where r->>'target_type' = 'club' limit 1;
  perform public.admin_review_content_report(rep, 'reviewed');
  perform public.admin_set_club_status(k1, 'hidden', 'Prova a secco');
  perform set_config('request.jwt.claims', json_build_object('sub', h, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('64_club_sospeso_visto_da_fuori', public.club_detail(k1), '65_fuori_dalla_classifica', (select count(*) from public.club_ranking('run', city)));
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('66_club_sospeso_visto_da_un_membro', public.club_detail(k1) - 'id');
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_club_status(k1, 'active', 'Fine della prova');
  perform public.admin_rename_club(k1, 'Prova Club Uno Bis', 'Prova a secco');
  perform public.admin_set_club_captain(k1, a, 'Prova a secco');
  o := o || jsonb_build_object('67_post_nascosto_dall_admin', (select count(*) from public.club_board(k1)),
    '68_segnalazioni_aperte', (select count(*) from public.content_reports where status = 'open' and target_id in (k1, p3)));

  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('69_dopo_admin', (select name || ' · ' || slug || ' · ' || status from public.clubs where id = k1),
    '70_capitano_messo_dall_admin', (select pr.username from public.club_members m join public.athlete_profiles pr on pr.user_id = m.user_id where m.club_id = k1 and m.role = 'captain'),
    '71_storico_uscite', (select count(*) from public.club_member_history where club_id in (k1, k2)),
    '72_registro', (select count(*) from public.activity_log where (action like 'club.%' or action like 'content%') and (target_id in (k1::text, k2::text, p3::text, rep::text))));
  raise exception 'ESITO %', o;
end $$;
