-- PROVA A SECCO del blocco 52 (identità dei club: descrizione, sito, copertina; scheda «Eventi»). Si esegue in coda al
-- blocco 52 senza il suo «commit» finale. Atleti, club, uscite e file finti («prova52…»); alla fine un errore apposta
-- annulla ogni cosa, blocco 52 compreso («ESITO {...}»). Le funzioni degli atleti e del pannello sono chiamate con il
-- ruolo «authenticated» (come dall'app: così si provano anche i permessi), la pagina web pubblica con il ruolo «anon»;
-- le letture di controllo e i dati finti con il ruolo «postgres». Valori attesi in fondo.
do $$
declare
  adm uuid; pilota uuid := '431dd231-6d5a-4d22-99e7-b68c03f0eb5f'; pil0 text; pilr0 text; piln0 integer; pilx0 integer;
  -- cap crea il club e ne è il capitano; vic è il vice; soc un membro; est ha finito la registrazione ma non è nel club
  cap uuid := gen_random_uuid(); vic uuid := gen_random_uuid(); soc uuid := gen_random_uuid(); est uuid := gen_random_uuid();
  kc uuid; altro uuid; uscita uuid; indirizzo text; f_cover text; f_cover2 text; f_logo text; f_altro text;
  n integer; esito text; esito2 text; esito3 text; esito4 text; esito5 text; esito6 text; d jsonb; ev jsonb; o jsonb := '{}'::jsonb;
  nomi constant text[] := array['save_club_identity', 'set_club_cover', 'admin_remove_club_cover', 'club_detail', 'admin_club_detail', 'club_events', 'peaq_club_website_ok'];
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  select md5(to_jsonb(e)::text) into pil0 from public.events e where e.id = pilota;
  select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) into pilr0 from public.registrations r where r.event_id = pilota;
  select count(*) into piln0 from public.notifications where event_id = pilota;
  select count(*) into pilx0 from public.results where event_id = pilota;

  -- ══ 0. Colonne nuove vuote sui club veri; la tabella resta di sola lettura per i client.
  o := o || jsonb_build_object(
    '00_club_veri_con_i_campi_nuovi_pieni', (select count(*) from public.clubs c where c.description is not null or c.website_url is not null or c.cover_path is not null),
    '01_tabella_solo_lettura', jsonb_build_array(has_table_privilege('authenticated', 'public.clubs', 'select'), has_table_privilege('authenticated', 'public.clubs', 'update'),
      has_table_privilege('authenticated', 'public.clubs', 'insert')));

  -- ══ 1. Il controllo del sito web da solo.
  o := o || jsonb_build_object(
    '02_siti_buoni', jsonb_build_array(public.peaq_club_website_ok('https://whyrun.it'), public.peaq_club_website_ok('https://www.whyrun-milano.com/chi-siamo'),
      public.peaq_club_website_ok('https://club.example.co.uk/'), public.peaq_club_website_ok(null)),
    '03_siti_rifiutati', jsonb_build_array(public.peaq_club_website_ok('http://whyrun.it'), public.peaq_club_website_ok('https://whyrun'),
      public.peaq_club_website_ok('https://peaqrace.com@evil.example'), public.peaq_club_website_ok('https://192.168.1.1/x'),
      public.peaq_club_website_ok('https://whyrun.it:8080'), public.peaq_club_website_ok('https://whyrun.it/?a=1'),
      public.peaq_club_website_ok('javascript:alert(1)'), public.peaq_club_website_ok('https://whyrun.it/' || repeat('a', 200)), public.peaq_club_website_ok('')));

  -- Atleti finti a Padova, tutti con la registrazione finita.
  insert into auth.users (id, email) values (cap, 'prova52-cap@peaq.invalid'), (vic, 'prova52-vic@peaq.invalid'), (soc, 'prova52-soc@peaq.invalid'), (est, 'prova52-est@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at)
    values (cap, 'prova52_cap', 'it-padova', 'run', now() - interval '30 days'), (vic, 'prova52_vic', 'it-padova', 'run', now() - interval '30 days'),
      (soc, 'prova52_soc', 'it-padova', 'run', now() - interval '30 days'), (est, 'prova52_est', 'it-padova', 'run', now() - interval '30 days');
  insert into public.athlete_progression (user_id) values (cap), (vic), (soc), (est) on conflict do nothing;

  -- Il club (su richiesta, con un gruppo WhatsApp e Instagram), creato dal capitano con la funzione di sempre.
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin kc := public.create_club('Prova 52 Club', 'it-padova', 'run', 'request', 'green', 'https://chat.whatsapp.com/prova52gruppo', 'https://instagram.com/prova52club', null); esito := 'creato';
  exception when others then esito := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  insert into public.club_members (club_id, user_id, role) values (kc, vic, 'vice'), (kc, soc, 'member');
  insert into public.clubs (name, city_id) values ('Prova 52 Altro Club', 'it-padova') returning id into altro;
  select c.slug into indirizzo from public.clubs c where c.id = kc;
  o := o || jsonb_build_object('05_club_creato_con_create_club_di_sempre', jsonb_build_array(esito,
    (select c.description is null and c.website_url is null and c.cover_path is null from public.clubs c where c.id = kc)));

  -- ══ 2. Descrizione e sito: solo il capitano.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', est, 'role', 'authenticated')::text, true);
  begin perform public.save_club_identity(kc, 'Prova 52 da fuori', null); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  perform set_config('request.jwt.claims', json_build_object('sub', vic, 'role', 'authenticated')::text, true);
  begin perform public.save_club_identity(kc, 'Prova 52 dal vice', null); esito2 := 'PERMESSO (male)'; exception when others then esito2 := sqlerrm; end;
  perform set_config('request.jwt.claims', json_build_object('sub', soc, 'role', 'authenticated')::text, true);
  begin perform public.save_club_identity(kc, 'Prova 52 da un membro', null); esito3 := 'PERMESSO (male)'; exception when others then esito3 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('10_chi_non_e_capitano', jsonb_build_array(esito, esito2, esito3, (select c.description is null from public.clubs c where c.id = kc)));

  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin perform public.save_club_identity(kc, 'Corriamo insieme, e chi manca è uno stronzo.', null); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  begin perform public.save_club_identity(kc, repeat('a', 301), null); esito2 := 'PERMESSO (male)'; exception when others then esito2 := sqlerrm; end;
  begin perform public.save_club_identity(kc, 'Prova 52', 'http://prova52.example'); esito3 := 'PERMESSO (male)'; exception when others then esito3 := sqlerrm; end;
  begin perform public.save_club_identity(kc, 'Prova 52', 'https://peaqrace.com@evil.example'); esito4 := 'PERMESSO (male)'; exception when others then esito4 := sqlerrm; end;
  begin perform public.save_club_identity(altro, 'Prova 52', null); esito5 := 'PERMESSO (male)'; exception when others then esito5 := sqlerrm; end;
  begin perform public.save_club_identity(kc, E'  Prova 52: corriamo   il giovedì\n\nsugli argini,  poi spaghetti alla puttanesca. ', ' https://prova52.example/chi-siamo '); esito6 := 'salvato'; exception when others then esito6 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '11_rifiuti_al_capitano', jsonb_build_array(esito, esito2, esito3, esito4, esito5),
    '12_salvato_pulito', jsonb_build_array(esito6, (select c.description from public.clubs c where c.id = kc), (select c.website_url from public.clubs c where c.id = kc)),
    '13_registro_identita', (select count(*) from public.activity_log l where l.action = 'club.identity_save' and l.target_type = 'club' and l.target_id = kc::text and l.actor_id = cap));
  -- 300 caratteri esatti passano; salvare due volte la stessa cosa non scrive un'altra riga nel registro.
  perform set_config('role', 'authenticated', true);
  begin perform public.save_club_identity(kc, repeat('b', 300), 'https://prova52.example/chi-siamo'); esito := 'salvato'; exception when others then esito := sqlerrm; end;
  begin perform public.save_club_identity(kc, repeat('b', 300), 'https://prova52.example/chi-siamo'); esito2 := 'salvato'; exception when others then esito2 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('14_trecento_caratteri_e_niente_doppioni', jsonb_build_array(esito, esito2,
    (select char_length(c.description) from public.clubs c where c.id = kc),
    (select count(*) from public.activity_log l where l.action = 'club.identity_save' and l.target_id = kc::text)));
  -- Una descrizione scritta prima dell'elenco resta (messa qui a mano): cambiare solo il sito non è fermato; un'altra
  -- descrizione con una parola dell'elenco sì.
  update public.clubs set description = 'Prova 52 merda club' where id = kc;
  perform set_config('role', 'authenticated', true);
  begin perform public.save_club_identity(kc, 'Prova 52 merda club', 'https://prova52.example'); esito := 'salvato'; exception when others then esito := sqlerrm; end;
  begin perform public.save_club_identity(kc, 'Prova 52 merde club', 'https://prova52.example'); esito2 := 'PERMESSO (male)'; exception when others then esito2 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('15_descrizione_di_prima_resta', jsonb_build_array(esito, esito2,
    (select c.description || ' · ' || c.website_url from public.clubs c where c.id = kc)));
  -- Vuoto toglie tutti e due; poi si rimettono per le letture.
  perform set_config('role', 'authenticated', true);
  begin perform public.save_club_identity(kc, '   ', null); esito := 'salvato'; exception when others then esito := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('16_vuoto_toglie', jsonb_build_array(esito, (select c.description is null and c.website_url is null from public.clubs c where c.id = kc)));
  perform set_config('role', 'authenticated', true);
  perform public.save_club_identity(kc, 'Prova 52: corriamo il giovedì sugli argini.', 'https://prova52.example');
  perform set_config('role', 'postgres', true);

  -- ══ 3. Copertina: file finti nello storage (uno buono, uno che non è una copertina, uno nella cartella di un altro club).
  f_cover := kc::text || '/cover-prova52a.webp'; f_cover2 := kc::text || '/cover-prova52b.jpg';
  f_logo := kc::text || '/prova52logo.webp'; f_altro := altro::text || '/cover-prova52x.webp';
  insert into storage.objects (bucket_id, name, owner) values ('club-logos', f_cover, cap), ('club-logos', f_cover2, cap), ('club-logos', f_logo, cap), ('club-logos', f_altro, cap);
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', vic, 'role', 'authenticated')::text, true);
  begin perform public.set_club_cover(kc, f_cover); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  perform set_config('request.jwt.claims', json_build_object('sub', est, 'role', 'authenticated')::text, true);
  begin perform public.set_club_cover(kc, f_cover); esito2 := 'PERMESSO (male)'; exception when others then esito2 := sqlerrm; end;
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  begin perform public.set_club_cover(kc, f_logo); esito3 := 'PERMESSO (male)'; exception when others then esito3 := sqlerrm; end;
  begin perform public.set_club_cover(kc, f_altro); esito4 := 'PERMESSO (male)'; exception when others then esito4 := sqlerrm; end;
  begin perform public.set_club_cover(kc, kc::text || '/cover-nonesiste.webp'); esito5 := 'PERMESSO (male)'; exception when others then esito5 := sqlerrm; end;
  begin perform public.set_club_cover(kc, f_cover); esito6 := 'salvata'; exception when others then esito6 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '20_copertina_rifiuti', jsonb_build_array(esito, esito2, esito3, esito4, esito5),
    '21_copertina_salvata', jsonb_build_array(esito6, (select c.cover_path = f_cover from public.clubs c where c.id = kc),
      (select c.logo_path is null from public.clubs c where c.id = kc),
      (select count(*) from public.activity_log l where l.action = 'club.cover_set' and l.target_id = kc::text and l.actor_id = cap)));
  -- Il capitano la cambia e poi la toglie.
  perform set_config('role', 'authenticated', true);
  begin perform public.set_club_cover(kc, f_cover2); esito := 'cambiata'; exception when others then esito := sqlerrm; end;
  begin perform public.set_club_cover(kc, null); esito2 := 'tolta'; exception when others then esito2 := sqlerrm; end;
  begin perform public.set_club_cover(kc, f_cover); esito3 := 'rimessa'; exception when others then esito3 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('22_copertina_cambia_e_toglie', jsonb_build_array(esito, esito2, esito3,
    (select count(*) from public.activity_log l where l.action = 'club.cover_set' and l.target_id = kc::text),
    (select count(*) from public.activity_log l where l.action = 'club.cover_remove' and l.target_id = kc::text)));

  -- ══ 4. Letture. La pagina del club: chi non è membro vede descrizione, sito e copertina, non il gruppo WhatsApp.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', est, 'role', 'authenticated')::text, true);
  d := public.club_detail(kc);
  o := o || jsonb_build_object('30_pagina_da_fuori', jsonb_build_array(d->>'description', d->>'website_url', d->>'cover_path' = f_cover,
    d->'whatsapp_url' = 'null'::jsonb, d->>'instagram_url', d->'my_role' = 'null'::jsonb,
    d ?& array['id', 'name', 'slug', 'color', 'sport', 'entry_mode', 'status', 'city', 'discipline', 'members', 'score', 'rank', 'ranked_clubs', 'min_members', 'above', 'lead', 'my_place', 'board_open', 'invite_code', 'pending_requests']));
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  d := public.club_detail(kc);
  o := o || jsonb_build_object('31_pagina_dal_capitano', jsonb_build_array(d->>'description', d->>'my_role', d->>'whatsapp_url', (d->>'members')::int, d->>'invite_code' is not null));
  -- La pagina web pubblica, senza accesso: copertina, descrizione, sito, Instagram e Strava; mai WhatsApp né i nomi dei membri.
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('role', 'anon', true);
  begin d := public.public_club(indirizzo); esito := 'letta'; exception when others then esito := sqlerrm; d := null; end;
  begin ev := public.club_events(kc); esito2 := 'LETTA (male)'; exception when insufficient_privilege then esito2 := 'permesso negato'; when others then esito2 := sqlerrm; end;
  begin perform public.save_club_identity(kc, 'x', null); esito3 := 'PERMESSO (male)'; exception when insufficient_privilege then esito3 := 'permesso negato'; when others then esito3 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '32_pagina_web_pubblica', jsonb_build_array(esito, d->>'description', d->>'website_url', d->>'cover_path' = f_cover, d->>'instagram_url', d->'strava_url' = 'null'::jsonb,
      (d->>'members')::int, d ?& array['id', 'name', 'slug', 'color', 'sport', 'city', 'members', 'min_members', 'scores', 'invited']),
    '33_pagina_web_mai_whatsapp_ne_nomi', jsonb_build_array(d::text ilike '%whatsapp%', d::text ilike '%prova52\_%'),
    '34_senza_accesso_eventi_e_scritture', jsonb_build_array(esito2, esito3));
  -- Il pannello.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  d := public.admin_club_detail(kc);
  o := o || jsonb_build_object('35_pannello', jsonb_build_array(d->>'description', d->>'website_url', d->>'cover_path' = f_cover, d->'logo_path' = 'null'::jsonb,
    d->>'whatsapp_url', jsonb_array_length(d->'members'), d ?& array['posts', 'reports', 'scores', 'pending_requests', 'created_by']));
  perform set_config('request.jwt.claims', json_build_object('sub', est, 'role', 'authenticated')::text, true);
  begin perform public.admin_club_detail(kc); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('36_pannello_da_un_atleta', esito);
  perform set_config('role', 'postgres', true);

  -- ══ 5. Eventi. Una uscita tra 3 giorni creata dal capitano (con percorso), una annullata tra 5 giorni e 12 passate messe a mano.
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin uscita := public.create_club_outing('Prova 52 giro del sabato', now() + interval '3 days', 'Ponte Molino segreto', 'Ritmo tranquillo, 10 km', null, 'https://www.komoot.com/tour/123456'); esito := 'creata';
  exception when others then esito := sqlerrm; end;
  perform set_config('request.jwt.claims', json_build_object('sub', soc, 'role', 'authenticated')::text, true);
  begin perform public.set_outing_going(uscita, true); esito2 := 'ci sono'; exception when others then esito2 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  insert into public.club_outings (club_id, created_by, title, starts_at, meeting_point, sport, status, cancelled_at)
    values (kc, cap, 'Prova 52 annullata', now() + interval '5 days', 'Ponte Molino segreto', 'run', 'cancelled', now());
  insert into public.club_outings (club_id, created_by, title, starts_at, meeting_point, details, sport)
    select kc, cap, 'Prova 52 passata ' || g, now() - (g || ' days')::interval, 'Ponte Molino segreto', 'Lungo di ' || g || ' km', 'run' from generate_series(1, 12) g;
  -- Una cominciata da un'ora: è ancora tra quelle «in programma» (come in club_outing_list), ma non si cambia più.
  insert into public.club_outings (club_id, created_by, title, starts_at, meeting_point, sport)
    values (kc, cap, 'Prova 52 in corso', now() - interval '1 hour', 'Ponte Molino segreto', 'run');
  o := o || jsonb_build_object('40_uscite_di_prova', jsonb_build_array(esito, esito2, (select count(*) from public.club_outings u where u.club_id = kc)));

  -- Un membro: tutto, con ritrovo, quanti partecipano e il suo «ci sono».
  perform set_config('role', 'authenticated', true);
  ev := public.club_events(kc);
  o := o || jsonb_build_object('41_eventi_per_un_membro', jsonb_build_array(ev->'member', ev->'can_create', jsonb_array_length(ev->'upcoming'), jsonb_array_length(ev->'past'),
    (select jsonb_agg(u->>'title') from jsonb_array_elements(ev->'upcoming') u),
    (select u->>'meeting_point' || ' · ' || (u->>'going') || ' · ' || (u->>'me_going') || ' · ' || (u->>'can_manage') || ' · ' || (u->>'route_url') from jsonb_array_elements(ev->'upcoming') u where u->>'id' = uscita::text),
    ev->'past'->0->>'title', ev->'past'->9->>'title', ev->'past'->0->>'meeting_point'));
  -- Il capitano e il vice possono creare; il capitano gestisce quella in programma, non quella annullata né quella cominciata.
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  ev := public.club_events(kc);
  o := o || jsonb_build_object('42_eventi_per_il_capitano', jsonb_build_array(ev->'member', ev->'can_create',
    (select jsonb_agg((u->>'can_manage')::boolean) from jsonb_array_elements(ev->'upcoming') u),
    (select bool_or((u->>'can_manage')::boolean) from jsonb_array_elements(ev->'past') u),
    (select u->>'me_going' from jsonb_array_elements(ev->'upcoming') u where u->>'id' = uscita::text)));
  -- Chi non è membro: titolo, data, sport, dettagli, percorso e stato; mai il ritrovo, né quanti partecipano, né «ci sono».
  perform set_config('request.jwt.claims', json_build_object('sub', est, 'role', 'authenticated')::text, true);
  ev := public.club_events(kc);
  begin perform public.set_outing_going(uscita, true); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object(
    '43_eventi_da_fuori', jsonb_build_array(ev->'member', ev->'can_create', jsonb_array_length(ev->'upcoming'), jsonb_array_length(ev->'past'),
      (select u->>'title' || ' · ' || (u->>'details') || ' · ' || (u->>'sport') || ' · ' || (u->>'route_url') || ' · ' || (u->>'status') || ' · ' || ((u->>'starts_at') is not null)::text
        from jsonb_array_elements(ev->'upcoming') u where u->>'id' = uscita::text),
      (select jsonb_agg(u->>'status') from jsonb_array_elements(ev->'upcoming') u)),
    '44_da_fuori_mai_ritrovo_ne_partecipanti', jsonb_build_array(
      (select count(*) from jsonb_array_elements((ev->'upcoming') || (ev->'past')) u where u->'meeting_point' <> 'null'::jsonb or u->'going' <> 'null'::jsonb or (u->>'me_going')::boolean or (u->>'can_manage')::boolean),
      ev::text ilike '%Ponte Molino%', ev::text ilike '%prova52\_%'),
    '45_da_fuori_le_regole_del_blocco_26_restano', jsonb_build_array(esito, public.club_outing_detail(uscita) is null,
      (select count(*) from public.club_outing_list(kc))));
  -- Chi non ha fatto l'accesso dalla funzione (uid vuoto) e un club sospeso: niente.
  perform set_config('role', 'postgres', true);
  update public.clubs set status = 'hidden' where id = kc;
  perform set_config('request.jwt.claims', json_build_object('sub', soc, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  ev := public.club_events(kc);
  begin perform public.save_club_identity(kc, 'Prova 52 da sospeso', null); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  begin perform public.save_club_identity(kc, 'Prova 52 da sospeso', null); esito2 := 'PERMESSO (male)'; exception when others then esito2 := sqlerrm; end;
  begin perform public.set_club_cover(kc, null); esito3 := 'PERMESSO (male)'; exception when others then esito3 := sqlerrm; end;
  d := public.club_detail(kc);
  o := o || jsonb_build_object('46_club_sospeso', jsonb_build_array(ev is null, esito, esito2, esito3, d ? 'description', d->>'status',
    public.club_events(gen_random_uuid()) is null));

  -- ══ 6. Il pannello toglie la copertina, anche a un club sospeso; serve un motivo; un atleta non può.
  begin perform public.admin_remove_club_cover(kc, 'Prova 52: da un atleta'); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin perform public.admin_remove_club_cover(kc, '  '); esito2 := 'PERMESSO (male)'; exception when others then esito2 := sqlerrm; end;
  begin perform public.admin_remove_club_cover(gen_random_uuid(), 'Prova 52: club che non esiste'); esito3 := 'PERMESSO (male)'; exception when others then esito3 := sqlerrm; end;
  begin perform public.admin_remove_club_cover(kc, 'Prova 52: immagine non adatta'); esito4 := 'tolta'; exception when others then esito4 := sqlerrm; end;
  begin perform public.admin_remove_club_cover(kc, 'Prova 52: una seconda volta'); esito5 := 'niente da fare'; exception when others then esito5 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('50_admin_toglie_la_copertina', jsonb_build_array(esito, esito2, esito3, esito4, esito5,
    (select c.cover_path is null and c.description is not null from public.clubs c where c.id = kc),
    (select count(*) from public.activity_log l where l.action = 'club.cover_remove' and l.target_id = kc::text and l.actor_id = adm
      and l.details->>'by_admin' = 'true' and l.details->>'reason' = 'Prova 52: immagine non adatta')));
  update public.clubs set status = 'active' where id = kc;

  -- ══ 7. I vincoli delle colonne fermano anche una scrittura diretta sbagliata.
  begin update public.clubs set description = repeat('c', 301) where id = kc; esito := 'SCRITTA (male)'; exception when check_violation then esito := 'vincolo'; when others then esito := sqlerrm; end;
  begin update public.clubs set website_url = 'http://prova52.example' where id = kc; esito2 := 'SCRITTO (male)'; exception when check_violation then esito2 := 'vincolo'; when others then esito2 := sqlerrm; end;
  begin update public.clubs set description = '' where id = kc; esito3 := 'SCRITTA (male)'; exception when check_violation then esito3 := 'vincolo'; when others then esito3 := sqlerrm; end;
  o := o || jsonb_build_object('55_vincoli', jsonb_build_array(esito, esito2, esito3));

  -- ══ Permessi delle funzioni, regole dello storage e gara pilota.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '60_funzioni_non_per_anon', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (nomi) and has_function_privilege('anon', p.oid, 'execute')),
    '61_funzioni_per_app_e_pannello', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (nomi) and has_function_privilege('authenticated', p.oid, 'execute')),
    '62_pagina_web_anche_senza_accesso', jsonb_build_array(has_function_privilege('anon', 'public.public_club(text, text)', 'execute'),
      has_function_privilege('authenticated', 'public.public_club(text, text)', 'execute')),
    '63_security_definer_e_search_path', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (nomi || array['public_club']) and p.proname <> 'peaq_club_website_ok' and p.prosecdef and p.proconfig @> array['search_path=public']),
    '64_una_sola_versione_per_funzione', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (nomi || array['public_club', 'create_club', 'update_club', 'set_club_logo', 'club_outing_list', 'club_outing_detail'])),
    '65_regole_dello_storage_come_prima', (select jsonb_agg(p.policyname order by p.policyname) from pg_policies p
      where p.schemaname = 'storage' and p.tablename = 'objects' and p.policyname ilike 'Club staff%'),
    '66_cartella_come_prima', (select jsonb_build_object('pubblica', b.public, 'max', b.file_size_limit) from storage.buckets b where b.id = 'club-logos'),
    '67_pilota_pubblicata_con_le_conferme_chiuse', (select e.status = 'published' and not e.signup_open from public.events e where e.id = pilota),
    '68_pilota_intatta', (select md5(to_jsonb(e)::text) = pil0 from public.events e where e.id = pilota)
      and (select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) from public.registrations r where r.event_id = pilota) = pilr0
      and (select count(*) from public.notifications where event_id = pilota) = piln0
      and (select count(*) from public.results where event_id = pilota) = pilx0);

  raise exception 'ESITO %', o;
end $$;

-- ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI
--  00_club_veri_con_i_campi_nuovi_pieni         0     (dati veri: alla prima esecuzione nessun club ha ancora i campi nuovi)
--  01_tabella_solo_lettura                      [true, false, false]
--  02_siti_buoni                                [true, true, true, true]
--  03_siti_rifiutati                            [false, false, false, false, false, false, false, false, false]
--  05_club_creato_con_create_club_di_sempre     ["creato", true]
--  10_chi_non_e_capitano                        ["forbidden", "forbidden", "forbidden", true]   (esterno, vice, membro)
--  11_rifiuti_al_capitano                       ["blocked_word", "invalid_description", "invalid_link", "invalid_link", "forbidden"]
--                                                (l'ultimo: un club di cui non è capitano)
--  12_salvato_pulito                            ["salvato", "Prova 52: corriamo il giovedì sugli argini, poi spaghetti alla puttanesca.",
--                                                "https://prova52.example/chi-siamo"]   (spazi e a capo diventano uno spazio;
--                                                «puttanesca» non è una parola dell'elenco)
--  13_registro_identita                         1
--  14_trecento_caratteri_e_niente_doppioni      ["salvato", "salvato", 300, 2]
--  15_descrizione_di_prima_resta                ["salvato", "blocked_word", "Prova 52 merda club · https://prova52.example"]
--  16_vuoto_toglie                              ["salvato", true]
--  20_copertina_rifiuti                         ["forbidden", "forbidden", "invalid_cover", "invalid_cover", "cover_not_found"]
--                                                (vice, esterno, file che non è «cover-…», cartella di un altro club, file che non c'è)
--  21_copertina_salvata                         ["salvata", true, true, 1]   (il logo non cambia)
--  22_copertina_cambia_e_toglie                 ["cambiata", "tolta", "rimessa", 3, 1]
--  30_pagina_da_fuori                           ["Prova 52: corriamo il giovedì sugli argini.", "https://prova52.example", true, true,
--                                                "https://instagram.com/prova52club", true, true]
--  31_pagina_dal_capitano                       ["Prova 52: corriamo il giovedì sugli argini.", "captain",
--                                                "https://chat.whatsapp.com/prova52gruppo", 3, true]
--  32_pagina_web_pubblica                       ["letta", "Prova 52: corriamo il giovedì sugli argini.", "https://prova52.example", true,
--                                                "https://instagram.com/prova52club", true, 3, true]
--  33_pagina_web_mai_whatsapp_ne_nomi           [false, false]
--  34_senza_accesso_eventi_e_scritture          ["permesso negato", "permesso negato"]
--  35_pannello                                  ["Prova 52: corriamo il giovedì sugli argini.", "https://prova52.example", true, true,
--                                                "https://chat.whatsapp.com/prova52gruppo", 3, true]
--  36_pannello_da_un_atleta                     "forbidden"
--  40_uscite_di_prova                           ["creata", "ci sono", 15]
--  41_eventi_per_un_membro                      [true, false, 3, 10, ["Prova 52 in corso", "Prova 52 giro del sabato", "Prova 52 annullata"],
--                                                "Ponte Molino segreto · 1 · true · false · https://www.komoot.com/tour/123456",
--                                                "Prova 52 passata 1", "Prova 52 passata 10", "Ponte Molino segreto"]
--                                                (in programma in ordine di data; passate dalla più recente, solo le ultime 10 di 12)
--  42_eventi_per_il_capitano                    [true, true, [false, true, false], false, "false"]
--                                                (si gestisce solo quella in programma e non cominciata)
--  43_eventi_da_fuori                           [false, false, 3, 10,
--                                                "Prova 52 giro del sabato · Ritmo tranquillo, 10 km · run · https://www.komoot.com/tour/123456 · scheduled · true",
--                                                ["scheduled", "scheduled", "cancelled"]]
--  44_da_fuori_mai_ritrovo_ne_partecipanti      [0, false, false]
--  45_da_fuori_le_regole_del_blocco_26_restano  ["not_found", true, 0]
--  46_club_sospeso                              [true, "club_not_found", "club_not_found", "club_not_found", false, "hidden", true]
--  50_admin_toglie_la_copertina                 ["forbidden", "reason_required", "not_found", "tolta", "niente da fare", true, 1]
--  55_vincoli                                   ["vincolo", "vincolo", "vincolo"]
--  60_funzioni_non_per_anon                     0
--  61_funzioni_per_app_e_pannello               7
--  62_pagina_web_anche_senza_accesso            [true, true]
--  63_security_definer_e_search_path            7     (le 6 funzioni nuove o ricopiate, più public_club; il controllo del sito non è «definer»)
--  64_una_sola_versione_per_funzione            13    (nessuna firma nuova accanto a quelle di prima)
--  65_regole_dello_storage_come_prima           ["Club staff delete logos", "Club staff list logos", "Club staff upload logos"]
--  66_cartella_come_prima                       {"max": 1048576, "pubblica": true}
--  67_pilota_pubblicata_con_le_conferme_chiuse  true
--  68_pilota_intatta                            true
