-- PROVA A SECCO del blocco 43 (privacy, foto e loghi, club e uscite, segui, elimina account, chat dopo 30 giorni, registro
-- della registrazione). Si esegue in coda al blocco 43 senza il suo «commit» finale. Atleti, club, gare e file finti
-- (tutti «prova43…»); alla fine un errore apposta annulla ogni cosa, blocco 43 compreso («ESITO {...}»).
-- Valori attesi in fondo.
do $$
declare
  adm uuid := gen_random_uuid();                                                 -- admin finto
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); v uuid := gen_random_uuid();  -- club 1: a blocca b; v vice
  d uuid := gen_random_uuid(); q uuid := gen_random_uuid();                      -- club 4: d capitano (poi elimina l'account), q membro
  r uuid := gen_random_uuid(); s uuid := gen_random_uuid();                      -- r segnala e poi elimina; s sospeso e poi elimina
  f uuid := gen_random_uuid();                                                   -- segue 50 atleti
  nu uuid := gen_random_uuid();                                                  -- si registra da zero
  cs uuid := gen_random_uuid(); vs uuid := gen_random_uuid(); ss uuid := gen_random_uuid();  -- club 9: cs capitano sospeso, vs vice; ss sospeso senza club
  g uuid[]; h uuid[]; t uuid[];                                                  -- club 7 (7 membri), club 8 (3 membri), 51 atleti da seguire
  k1 uuid; k4 uuid; k7 uuid; k8 uuid; k9 uuid; o1 uuid; o9 uuid;
  ev_f uuid; ev_l uuid; ev_old uuid; ev_new uuid; ev_tbd uuid; ev8 uuid;
  md1 uuid; mq uuid; mo1 uuid; pd uuid; rep_md1 uuid; rep_pd uuid; rep_mq uuid; rep_mo1 uuid; sus_s uuid;
  p1 uuid; foto text; orfana text; logo text; bib integer; cty text; w date; j jsonb; n integer; i integer;
  esito text; o jsonb := '{}'::jsonb;
begin
  select array_agg(gen_random_uuid()) into g from generate_series(1, 7);
  select array_agg(gen_random_uuid()) into h from generate_series(1, 3);
  select array_agg(gen_random_uuid()) into t from generate_series(1, 51);

  -- ══ Atleti finti (nu senza profilo: lo crea la registrazione).
  insert into auth.users (id, email, created_at)
  select x, 'prova43-' || k || '@peaq.invalid', now()
  from unnest(array[adm, a, b, v, d, q, r, s, f, nu, cs, vs, ss] || g || h || t) with ordinality as u(x, k);
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at) values
    (adm, 'prova43_adm', 'it-padova', 'run', now()), (a, 'prova43_a', 'it-padova', 'run', now()), (b, 'prova43_b', 'it-padova', 'run', now()),
    (v, 'prova43_v', 'it-padova', 'run', now()), (d, 'prova43_d', 'it-padova', 'run', now()), (q, 'prova43_q', 'it-padova', 'run', now()),
    (r, 'prova43_r', 'it-padova', 'run', now()), (s, 'prova43_s', 'it-padova', 'run', now()), (f, 'prova43_f', 'it-padova', 'run', now()),
    (cs, 'prova43_cs', 'it-padova', 'run', now()), (vs, 'prova43_vs', 'it-padova', 'run', now()), (ss, 'prova43_ss', 'it-padova', 'run', now());
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at)
  select x, 'prova43_g' || k, 'it-padova', 'run', now() from unnest(g) with ordinality as u(x, k);
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at)
  select x, 'prova43_h' || k, 'it-padova', 'run', now() from unnest(h) with ordinality as u(x, k);
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at)
  select x, 'prova43_t' || lpad(k::text, 2, '0'), 'it-padova', 'run', now() from unnest(t) with ordinality as u(x, k);
  insert into public.user_roles (user_id, role) values (adm, 'admin');

  -- ══ 1. Tabelle dei club lette direttamente (P06, P11, P70). Club 1: v vice, a e b membri; a blocca b.
  insert into public.clubs (name, city_id) values ('Prova 43 Club Uno', 'it-padova') returning id into k1;
  insert into public.club_members (club_id, user_id, role) values (k1, v, 'vice'), (k1, a, 'member'), (k1, b, 'member');
  insert into public.athlete_blocks (blocker_id, blocked_id) values (a, b);
  insert into public.club_outings (club_id, created_by, title, starts_at, meeting_point, sport)
    values (k1, v, 'Prova 43 uscita', now() + interval '2 days', 'Prato della Valle', 'run') returning id into o1;
  insert into public.club_outing_participants (outing_id, user_id) values (o1, a), (o1, b);
  insert into public.club_posts (club_id, author_id, body) values (k1, v, 'Prova 43 post del vice');

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '01_b_legge_il_club_di_a', (select count(*) from public.club_members where user_id = a),
    '02_b_legge_i_membri_del_suo_club', (select count(*) from public.club_members where club_id = k1),
    '03_b_legge_i_partecipanti', (select count(*) from public.club_outing_participants where outing_id = o1),
    '04_b_legge_i_post', (select count(*) from public.club_posts where club_id = k1),
    '05_b_legge_le_uscite', (select count(*) from public.club_outings where club_id = k1),
    '06_b_elenco_dei_membri', (select count(*) from public.club_member_ranking(k1)),
    '07_b_dettaglio_uscita', (select jsonb_build_object('going', (x->>'going')::int, 'nomi', jsonb_array_length(x->'participants')) from public.club_outing_detail(o1) x));
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('08_v_legge_i_suoi_post', (select count(*) from public.club_posts where club_id = k1));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('09_admin_legge_i_membri', (select count(*) from public.club_members where club_id = k1));
  perform set_config('role', 'postgres', true);

  -- ══ 2. Foto della gara (P12, P05, P66). a ha corso la gara, b no. Un file con la sua riga, uno senza (orfano).
  insert into public.events (title, discipline, starts_at, status) values ('Prova 43 · gara con foto', 'run', now() - interval '2 days', 'published') returning id into ev_f;
  insert into public.registrations (event_id, user_id, status) values (ev_f, a, 'confirmed');
  foto := ev_f::text || '/uno.jpg'; orfana := ev_f::text || '/orfana.jpg';
  insert into storage.objects (bucket_id, name, owner) values ('race-photos', foto, adm), ('race-photos', orfana, adm);
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  p1 := public.add_race_photo(ev_f, foto);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('10_a_vede_i_file', (select count(*) from storage.objects where bucket_id = 'race-photos' and name in (foto, orfana)));
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('11_b_vede_i_file', (select count(*) from storage.objects where bucket_id = 'race-photos' and name in (foto, orfana)));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('12_admin_vede_i_file', (select count(*) from storage.objects where bucket_id = 'race-photos' and name in (foto, orfana)));
  -- L'admin cancella la foto: prima la riga (delete_race_photo), poi il file. Il file si vede ancora, quindi si toglie.
  perform public.delete_race_photo(p1);
  o := o || jsonb_build_object('13_admin_vede_il_file_dopo_la_riga', (select count(*) from storage.objects where bucket_id = 'race-photos' and name = foto));
  begin
    perform set_config('storage.allow_delete_query', 'true', true);
    with del as (delete from storage.objects where bucket_id = 'race-photos' and name = foto returning 1) select count(*) into n from del;
    esito := n::text;
  exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('14_admin_toglie_il_file', esito);

  -- ══ 3. Loghi dei club (P40, P62, P67): v (vice del club 1) e l'admin vedono il file; a (membro) no.
  perform set_config('role', 'postgres', true);
  logo := k1::text || '/logo43.png';
  insert into storage.objects (bucket_id, name, owner) values ('club-logos', logo, v);
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('15_vice_vede_il_logo', (select count(*) from storage.objects where bucket_id = 'club-logos' and name = logo));
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('16_membro_vede_il_logo', (select count(*) from storage.objects where bucket_id = 'club-logos' and name = logo));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('17_admin_vede_il_logo', (select count(*) from storage.objects where bucket_id = 'club-logos' and name = logo));
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated')::text, true);
  begin
    perform set_config('storage.allow_delete_query', 'true', true);
    with del as (delete from storage.objects where bucket_id = 'club-logos' and name = logo returning 1) select count(*) into n from del;
    esito := n::text;
  exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('18_vice_toglie_il_logo', esito);
  perform set_config('role', 'postgres', true);

  -- ══ 4. Elimina account (P01, P60). d scrive due messaggi nella lobby e un post nel suo club; q (membro) scrive un
  --       messaggio e segnala un messaggio e il post di d; r segnala il messaggio di q; s è sospeso.
  insert into public.events (title, discipline, starts_at, status) values ('Prova 43 · lobby', 'run', now() - interval '2 days', 'published') returning id into ev_l;
  insert into public.lobby_messages (event_id, author_id, body) values (ev_l, d, 'Prova 43: il mio numero è…') returning id into md1;
  insert into public.lobby_messages (event_id, author_id, body) values (ev_l, d, 'Prova 43: ci vediamo al ritrovo');
  insert into public.lobby_messages (event_id, author_id, body) values (ev_l, q, 'Prova 43: messaggio di q') returning id into mq;
  insert into public.clubs (name, city_id) values ('Prova 43 Club Quattro', 'it-padova') returning id into k4;
  insert into public.club_members (club_id, user_id, role) values (k4, d, 'captain'), (k4, q, 'member');
  insert into public.club_posts (club_id, author_id, body) values (k4, d, 'Prova 43 post di d') returning id into pd;
  insert into public.content_reports (reporter_id, target_type, target_id, reason) values (q, 'lobby_message', md1, 'other') returning id into rep_md1;
  insert into public.content_reports (reporter_id, target_type, target_id, reason) values (q, 'club_post', pd, 'other') returning id into rep_pd;
  insert into public.content_reports (reporter_id, target_type, target_id, reason) values (r, 'lobby_message', mq, 'spam') returning id into rep_mq;
  insert into public.account_suspensions (user_id, reason, suspended_by) values (s, 'Prova 43', adm) returning id into sus_s;
  o := o || jsonb_build_object('19_chiavi_esterne', (select jsonb_agg(jsonb_build_object('tabella', c.conrelid::regclass::text, 'colonna', att.attname,
      'alla_cancellazione', c.confdeltype, 'obbligatoria', att.attnotnull) order by c.conrelid::regclass::text)
    from pg_constraint c join pg_attribute att on att.attrelid = c.conrelid and att.attnum = any (c.conkey)
    where c.contype = 'f' and ((c.conrelid = 'public.content_reports'::regclass and att.attname = 'reporter_id')
                            or (c.conrelid = 'public.account_suspensions'::regclass and att.attname = 'user_id'))));

  perform set_config('role', 'authenticated', true);
  foreach i in array array[1, 2, 3] loop
    perform set_config('request.jwt.claims', json_build_object('sub', (array[d, r, s])[i], 'role', 'authenticated')::text, true);
    begin perform public.delete_my_account(); esito := 'eliminato'; exception when others then esito := sqlerrm; end;
    o := o || jsonb_build_object('20_elimina_' || (array['d', 'r', 's'])[i], esito);
  end loop;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '21_d_messaggi_e_post', jsonb_build_object('messaggi', (select count(*) from public.lobby_messages where id = md1 or (event_id = ev_l and author_id is null)),
                                               'post', (select count(*) from public.club_posts where id = pd)),
    '22_messaggio_di_q_resta', (select count(*) from public.lobby_messages where id = mq),
    '23_segnalazioni_su_d', (select jsonb_agg(c.status order by c.target_type) from public.content_reports c where c.id in (rep_md1, rep_pd)),
    '24_segnalazione_di_r', (select jsonb_build_object('reporter', c.reporter_id, 'stato', c.status) from public.content_reports c where c.id = rep_mq),
    '25_sospensione_di_s', (select jsonb_build_object('utente', x.user_id, 'chiusa', x.lifted_at is not null, 'nota', x.lift_note) from public.account_suspensions x where x.id = sus_s),
    '26_nuovo_capitano_del_club_4', (select m.role from public.club_members m where m.club_id = k4 and m.user_id = q));

  -- ══ 5. Chat dopo 30 giorni (P10). Gara di 40 giorni fa (lobby chiusa da 39), di 10 giorni fa, con la data da definire.
  --      Torna l'admin: l'ultimo atleta della sezione 4 ha eliminato l'account (created_by deve esistere).
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status) values ('Prova 43 · 40 giorni fa', 'run', now() - interval '40 days', 'published') returning id into ev_old;
  insert into public.events (title, discipline, starts_at, status) values ('Prova 43 · 10 giorni fa', 'run', now() - interval '10 days', 'published') returning id into ev_new;
  insert into public.events (title, discipline, starts_at, status, date_tbd) values ('Prova 43 · data da definire', 'run', now() - interval '100 days', 'published', true) returning id into ev_tbd;
  insert into public.lobby_messages (event_id, author_id, body) values (ev_old, q, 'Prova 43 vecchio 1') returning id into mo1;
  insert into public.lobby_messages (event_id, author_id, body, is_announcement) values (ev_old, adm, 'Prova 43 vecchio annuncio', true);
  insert into public.lobby_messages (event_id, author_id, body) values (ev_new, q, 'Prova 43 recente'), (ev_tbd, q, 'Prova 43 senza data');
  insert into public.content_reports (reporter_id, target_type, target_id, reason) values (a, 'lobby_message', mo1, 'other') returning id into rep_mo1;
  j := public.peaq_cron_retention();
  o := o || jsonb_build_object(
    '27_conservazione_messaggi_cancellati', j -> 'lobby_messages',
    '28_restano_per_gara', jsonb_build_object(
      'vecchia', (select count(*) from public.lobby_messages where event_id = ev_old),
      'recente', (select count(*) from public.lobby_messages where event_id = ev_new),
      'senza_data', (select count(*) from public.lobby_messages where event_id = ev_tbd),
      'lobby_di_2_giorni_fa', (select count(*) from public.lobby_messages where event_id = ev_l)),
    '29_segnalazione_sul_messaggio_vecchio', (select c.status from public.content_reports c where c.id = rep_mo1),
    '30_registro_conservazione', (select (l.details ->> 'lobby_messages')::int = (j ->> 'lobby_messages')::int
      from public.activity_log l where l.action = 'system.retention' and l.created_at = now() order by l.id desc limit 1));

  -- ══ 6. Limite dei «segui» (P41): f segue 50 atleti, smette di seguirne 10, poi prova a seguirne uno nuovo.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  esito := 'ok';
  begin for i in 1 .. 50 loop perform public.follow_athlete(t[i]); end loop;
  exception when others then esito := sqlerrm || ' (al segui numero ' || i || ')'; end;
  o := o || jsonb_build_object('31_segue_50', esito);
  for i in 1 .. 10 loop perform public.unfollow_athlete(t[i]); end loop;
  begin perform public.follow_athlete(t[11]); esito := 'ok'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('32_segue_di_nuovo_chi_segue_gia', esito);
  begin perform public.follow_athlete(t[51]); esito := 'ok (male)'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('33_dopo_aver_smesso_con_10', esito);
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('34_righe_di_f', (select count(*) from public.follows where follower_id = f));

  -- ══ 7. Punteggio e elenco dei membri (P39, P68, P45). Club 7, corsa: g1 ha solo il rating dichiarato (nessuna gara
  --       con rating), g2 ha spento «Mostrami nelle classifiche», g4 guarda.
  insert into public.clubs (name, city_id) values ('Prova 43 Club Sette', 'it-padova') returning id into k7;
  insert into public.club_members (club_id, user_id, role) select k7, x, case when k = 1 then 'captain' else 'member' end from unnest(g) with ordinality as u(x, k);
  insert into public.athlete_ratings (user_id, discipline, rating, start_rating, rated_races)
  values (g[1], 'run', 720, 720, 0), (g[2], 'run', 700, 400, 2), (g[3], 'run', 650, 600, 1), (g[4], 'run', 600, 580, 1),
         (g[5], 'run', 550, 500, 3), (g[6], 'run', 500, 480, 1), (g[7], 'run', 450, 450, 1)
  on conflict (user_id, discipline) do update set rating = excluded.rating, start_rating = excluded.start_rating, rated_races = excluded.rated_races;
  insert into public.athlete_settings (user_id, show_in_rankings) values (g[2], false)
  on conflict (user_id) do update set show_in_rankings = false;
  o := o || jsonb_build_object('35_migliori_5_del_club', (select x.best from public.peaq_club_scores('run', 'it-padova') x where x.club_id = k7));
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', g[4], 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '36_elenco_visto_da_g4', (select jsonb_agg(jsonb_build_array(x.username, x.rank) order by x.rating desc nulls last, x.username) from public.club_member_ranking(k7) x),
    '37_segnati_come_i_primi_5', (select count(*) from public.club_member_ranking(k7) x where x.rank <= 5),
    '38_sei_n_per_g4', public.club_detail(k7) -> 'my_place');
  perform set_config('request.jwt.claims', json_build_object('sub', g[1], 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('39_sei_n_per_g1', public.club_detail(k7) -> 'my_place');
  perform set_config('role', 'postgres', true);

  -- ══ 8. «Prossima gara insieme» (P46). Club 8: h1, h2, h3 iscritti alla stessa gara; h3 ha spento «Prossima gara».
  insert into public.clubs (name, city_id) values ('Prova 43 Club Otto', 'it-padova') returning id into k8;
  insert into public.club_members (club_id, user_id, role) select k8, x, case when k = 1 then 'captain' else 'member' end from unnest(h) with ordinality as u(x, k);
  insert into public.events (title, discipline, starts_at, status) values ('Prova 43 · gara insieme', 'run', now() + interval '20 days', 'published') returning id into ev8;
  insert into public.registrations (event_id, user_id, status) select ev8, x, 'confirmed' from unnest(h) x;
  insert into public.athlete_settings (user_id, show_next_race) values (h[3], false) on conflict (user_id) do update set show_next_race = false;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', h[1], 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('40_membri_iscritti', public.club_next_race(k8) -> 'members');
  perform set_config('role', 'postgres', true);
  insert into public.athlete_settings (user_id, show_next_race) values (h[2], false) on conflict (user_id) do update set show_next_race = false;
  perform set_config('role', 'authenticated', true);
  o := o || jsonb_build_object('41_con_due_interruttori_spenti', coalesce(public.club_next_race(k8), 'null'::jsonb));
  perform set_config('role', 'postgres', true);

  -- ══ 9. Account sospesi e contenuti del club (P63). Club 9: cs capitano sospeso, vs vice; ss sospeso senza club.
  insert into public.clubs (name, city_id) values ('Prova 43 Club Nove', 'it-padova') returning id into k9;
  insert into public.club_members (club_id, user_id, role) values (k9, cs, 'captain'), (k9, vs, 'vice');
  insert into public.club_outings (club_id, created_by, title, starts_at, meeting_point, sport)
    values (k9, cs, 'Prova 43 uscita nove', now() + interval '5 days', 'Ponte Molino', 'run') returning id into o9;
  insert into public.account_suspensions (user_id, reason, suspended_by) values (cs, 'Prova 43', adm), (ss, 'Prova 43', adm);
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', cs, 'role', 'authenticated')::text, true);
  begin perform public.update_club(k9, 'Prova 43 Club Nove Bis', 'it-padova', 'open', 'blue'); esito := 'ok (male)'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('42_sospeso_rinomina', esito);
  begin perform public.set_club_logo(k9, null); esito := 'ok (male)'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('43_sospeso_logo', esito);
  begin perform public.create_club_outing('Prova 43 giro', now() + interval '3 days', 'Piazza dei Signori'); esito := 'ok (male)'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('44_sospeso_crea_uscita', esito);
  begin perform public.update_club_outing(o9, 'Prova 43 giro cambiato', now() + interval '4 days', 'Piazza dei Signori'); esito := 'ok (male)'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('45_sospeso_cambia_uscita', esito);
  perform set_config('request.jwt.claims', json_build_object('sub', ss, 'role', 'authenticated')::text, true);
  begin perform public.create_club('Prova 43 Club Sospeso', 'it-padova', 'run', 'open', 'blue'); esito := 'ok (male)'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('46_sospeso_crea_club', esito);
  perform set_config('request.jwt.claims', json_build_object('sub', vs, 'role', 'authenticated')::text, true);
  begin perform public.create_club_outing('Prova 43 giro del vice', now() + interval '3 days', 'Piazza dei Signori'); esito := 'ok'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('47_vice_non_sospeso_crea_uscita', esito);
  perform set_config('role', 'postgres', true);

  -- ══ 10. Classifica della settimana (P64): una città inventata non scrive niente; una città vera sì.
  w := public.peaq_week_start();
  select c.id into cty from public.cities c
    where not exists (select 1 from public.club_rank_week_runs x where x.week = w and x.discipline = 'bike' and x.city_key = c.id) order by c.id limit 1;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('48_citta_inventata', public.save_club_week('run', 'prova43-non-esiste'));
  o := o || jsonb_build_object('49_citta_vera', public.save_club_week('bike', cty));
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('50_righe_della_citta_inventata', (select count(*) from public.club_rank_week_runs where city_key = 'prova43-non-esiste')
    + (select count(*) from public.activity_log where action = 'club.week_snapshot' and target_id = 'prova43-non-esiste'));

  -- ══ 11. Registro della registrazione (P20, P61): nu si registra da zero, cambia il tempo, finisce due volte.
  select x into bib from generate_series(9000, 9999) x where not exists (select 1 from public.athlete_profiles p where p.bib_number = x) order by x desc limit 1;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', nu, 'role', 'authenticated')::text, true);
  begin
    perform public.save_personal_info('prova43_nuovo', date '1990-05-01', 'female', '', 'it-padova');
    perform public.set_discipline('run');
    perform public.claim_bib(bib);
    perform public.save_performance(5, 1500, null);
    perform public.save_performance(5, 1440, null);
    perform public.complete_onboarding();
    perform public.complete_onboarding();
    esito := 'registrato';
  exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('51_registrazione', esito);
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '52_passi_nel_registro', (select jsonb_agg(l.details ->> 'what' order by l.id) from public.activity_log l where l.actor_id = nu and l.action = 'athlete.save_details'),
    '53_tempo_cambiato', (select jsonb_build_object('prima', l.details -> 'before' -> 'run_time_s', 'dopo', l.details -> 'run_time_s', 'rating_di_partenza', l.details -> 'start_rating' ? 'run')
      from public.activity_log l where l.actor_id = nu and l.action = 'athlete.save_details' and l.details ->> 'what' = 'performance' order by l.id desc limit 1),
    '54_data_di_nascita_nel_registro', (select count(*) from public.activity_log l where l.actor_id = nu and l.details::text like '%1990%'));

  -- ══ 12. Regole e permessi.
  o := o || jsonb_build_object(
    '55_regole_di_lettura_dei_club', (select jsonb_object_agg(p.tablename, p.policyname) from pg_policies p
      where p.schemaname = 'public' and p.tablename in ('club_members', 'club_outing_participants', 'club_posts') and p.cmd = 'SELECT'),
    '56_regole_dello_storage', (select count(*) from pg_policies p where p.schemaname = 'storage' and p.tablename = 'objects'
      and p.policyname in ('Athletes of the race read race photos', 'Admins list race photos', 'Club staff list logos')),
    '57_permessi', jsonb_build_object(
      'foto_anon', has_function_privilege('anon', 'public.peaq_can_read_race_photo(text)', 'execute'),
      'foto_atleti', has_function_privilege('authenticated', 'public.peaq_can_read_race_photo(text)', 'execute'),
      'conservazione_client', has_function_privilege('authenticated', 'public.peaq_cron_retention()', 'execute') or has_function_privilege('anon', 'public.peaq_cron_retention()', 'execute'),
      'punteggi_client', has_function_privilege('authenticated', 'public.peaq_club_scores(text, text)', 'execute'),
      'registrazione_anon', has_function_privilege('anon', 'public.save_performance(integer, integer, numeric)', 'execute'),
      'registrazione_atleti', has_function_privilege('authenticated', 'public.save_performance(integer, integer, numeric)', 'execute')));
  raise exception 'ESITO %', o;
end $$;

-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI
--  01_b_legge_il_club_di_a                 0                 (prima 1: la tabella si legge solo per le proprie righe)
--  02_b_legge_i_membri_del_suo_club        1                 (solo la sua riga; prima 3)
--  03_b_legge_i_partecipanti               1                 (solo la sua riga; prima 2, compreso a che l'ha bloccato)
--  04_b_legge_i_post                       0                 (il post è del vice; prima 1)
--  05_b_legge_le_uscite                    1                 (le uscite del proprio club si leggono come prima)
--  06_b_elenco_dei_membri                  2                 (b e v: a ha bloccato b; la funzione funziona come prima)
--  07_b_dettaglio_uscita                   {"going": 2, "nomi": 1}   (il numero conta tutti, i nomi no: come prima)
--  08_v_legge_i_suoi_post                  1
--  09_admin_legge_i_membri                 3
--  10_a_vede_i_file                        1                 (la sua foto sì, il file orfano no; prima 0: schede senza immagine)
--  11_b_vede_i_file                        0                 (non ha corso la gara)
--  12_admin_vede_i_file                    2                 (anche l'orfano)
--  13_admin_vede_il_file_dopo_la_riga      1                 (prima 0: remove() non toglieva niente)
--  14_admin_toglie_il_file                 "1"               (se compare «Direct deletion from storage tables is not allowed…» è la
--                                                             protezione di Supabase contro le DELETE scritte a mano: conta la 13)
--  15_vice_vede_il_logo                    1                 (prima 0)
--  16_membro_vede_il_logo                  0
--  17_admin_vede_il_logo                   1
--  18_vice_toglie_il_logo                  "1"               (stessa nota della 14)
--  19_chiavi_esterne                       [{"tabella": "account_suspensions", "colonna": "user_id", "alla_cancellazione": "n", "obbligatoria": false},
--                                           {"tabella": "content_reports", "colonna": "reporter_id", "alla_cancellazione": "n", "obbligatoria": false}]
--                                                            (una sola chiave per colonna; «n» = set null, prima «c» = cascade;
--                                                             il nome della tabella può comparire con «public.» davanti)
--  20_elimina_d / _r / _s                  "eliminato"       (il sospeso può ancora eliminare l'account: decisione aperta)
--  21_d_messaggi_e_post                    {"messaggi": 0, "post": 0}   (prima 2 messaggi e 1 post senza autore)
--  22_messaggio_di_q_resta                 1
--  23_segnalazioni_su_d                    ["dismissed", "dismissed"]   (archiviate: il contenuto non c'è più)
--  24_segnalazione_di_r                    {"reporter": null, "stato": "open"}   (prima spariva con l'account di r)
--  25_sospensione_di_s                     {"utente": null, "chiusa": true, "nota": "account eliminato"}   (prima spariva)
--  26_nuovo_capitano_del_club_4            "captain"         (come prima: il capitano passa al membro rimasto)
--  27_conservazione_messaggi_cancellati    2                 (di più solo se il database ha già chat chiuse da più di 30 giorni)
--  28_restano_per_gara                     {"vecchia": 0, "recente": 1, "senza_data": 1, "lobby_di_2_giorni_fa": 1}
--  29_segnalazione_sul_messaggio_vecchio   "dismissed"
--  30_registro_conservazione               true
--  31_segue_50                             "ok"
--  32_segue_di_nuovo_chi_segue_gia         "ok"
--  33_dopo_aver_smesso_con_10              "too_many_follows" (prima «ok (male)»: contavano solo le righe rimaste)
--  34_righe_di_f                           40
--  35_migliori_5_del_club                  3000              (700+650+600+550+500; g1 con il solo rating dichiarato non conta;
--                                                             con la regola di prima 3220)
--  36_elenco_visto_da_g4                   [["prova43_g1", null], ["prova43_g3", 2], ["prova43_g4", 3], ["prova43_g5", 4], ["prova43_g6", 5], ["prova43_g7", 6]]
--                                                            (g2 nascosto ma conta: è il 1°; g1 senza posto)
--  37_segnati_come_i_primi_5               4                 (g3–g6: con g2 nascosto sono i 5 che contano)
--  38_sei_n_per_g4                         3                 (uguale al numero nell'elenco)
--  39_sei_n_per_g1                         null              (nessuna gara che ha mosso il rating)
--  40_membri_iscritti                      2                 (h3 ha spento «Prossima gara»)
--  41_con_due_interruttori_spenti          null              (resta un solo membro contato: sotto i 2 non c'è la scheda)
--  42_sospeso_rinomina                     "account_suspended"
--  43_sospeso_logo                         "account_suspended"
--  44_sospeso_crea_uscita                  "account_suspended"
--  45_sospeso_cambia_uscita                "account_suspended"
--  46_sospeso_crea_club                    "account_suspended"
--  47_vice_non_sospeso_crea_uscita         "ok"
--  48_citta_inventata                      false
--  49_citta_vera                           true              (false solo se tutte le città hanno già la classifica bici di questa settimana)
--  50_righe_della_citta_inventata          0
--  51_registrazione                        "registrato"
--  52_passi_nel_registro                   ["personal_info", "discipline", "bib", "performance", "performance", "onboarding"]
--  53_tempo_cambiato                       {"prima": 1500, "dopo": 1440, "rating_di_partenza": true}
--  54_data_di_nascita_nel_registro         0
--  55_regole_di_lettura_dei_club           {"club_members": "Own club membership readable", "club_outing_participants": "Own outing participation readable",
--                                           "club_posts": "Own club posts readable"}
--  56_regole_dello_storage                 3
--  57_permessi                             {"foto_anon": false, "foto_atleti": true, "conservazione_client": false, "punteggi_client": false,
--                                           "registrazione_anon": false, "registrazione_atleti": true}
