-- PROVA A SECCO del blocco 49 (parole vietate: elenco, controllo dei testi degli atleti, funzioni del pannello). Si esegue
-- in coda al blocco 49 senza il suo «commit» finale. Atleti, gara e club finti («prova49…»); alla fine un errore apposta
-- annulla ogni cosa, blocco 49 compreso («ESITO {...}»). Le funzioni degli atleti e del pannello sono chiamate con il
-- ruolo «authenticated» (come dall'app: così si provano anche i permessi); le letture di controllo e i dati finti con il
-- ruolo «postgres». Le parole dell'elenco usate nei testi di prova servono a vedere il rifiuto. Valori attesi in fondo.
do $$
declare
  adm uuid; pilota uuid := '431dd231-6d5a-4d22-99e7-b68c03f0eb5f'; pil0 text; pilr0 text; piln0 integer; pilx0 integer;
  -- cap crea il club e ne è il capitano; atl ha un posto nella gara finta (lobby aperta); nu si registra da zero
  cap uuid := gen_random_uuid(); atl uuid := gen_random_uuid(); nu uuid := gen_random_uuid();
  gara uuid; partenza uuid; kc uuid; uscita uuid; mid uuid; pid uuid;
  n integer; esito text; esito2 text; esito3 text; esito4 text; o jsonb := '{}'::jsonb;
  nomi constant text[] := array['lobby_send', 'post_to_club', 'create_club', 'update_club', 'create_club_outing', 'update_club_outing',
    'save_personal_info', 'admin_blocked_words', 'admin_add_blocked_word', 'admin_remove_blocked_word'];
  interne constant text[] := array['peaq_text_blocked', 'peaq_text_fold'];
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  select md5(to_jsonb(e)::text) into pil0 from public.events e where e.id = pilota;
  select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) into pilr0 from public.registrations r where r.event_id = pilota;
  select count(*) into piln0 from public.notifications where event_id = pilota;
  select count(*) into pilx0 from public.results where event_id = pilota;

  -- ══ 0. Dati veri che lo script non tocca (solo da sapere): testi già scritti che contengono una parola dell'elenco.
  --       Restano come sono (il filtro guarda solo i testi nuovi o cambiati): se non è 0, guardarli dal pannello.
  o := o || jsonb_build_object(
    '00_nomi_utente_con_una_parola_vietata', (select count(*) from public.athlete_profiles p where public.peaq_text_blocked(p.username)),
    '00_club_con_una_parola_vietata', (select count(*) from public.clubs c where public.peaq_text_blocked(c.name)),
    '00_post_con_una_parola_vietata', (select count(*) from public.club_posts p where public.peaq_text_blocked(p.body)),
    '00_uscite_con_una_parola_vietata', (select count(*) from public.club_outings u where public.peaq_text_blocked(concat_ws(' · ', u.title, u.meeting_point, u.details))),
    '00_messaggi_della_lobby_con_una_parola_vietata', (select count(*) from public.lobby_messages m where not m.is_announcement and public.peaq_text_blocked(m.body)));

  -- ══ 1. Il controllo da solo (funzione interna, chiamata qui con il ruolo «postgres»).
  o := o || jsonb_build_object(
    '01_parola_intera', jsonb_build_array(public.peaq_text_blocked('stronzo'), public.peaq_text_blocked('Sei proprio uno stronzo'),
      public.peaq_text_blocked('che merda, ragazzi'), public.peaq_text_blocked('What the fuck?')),
    -- Parole normali che contengono una parola dell'elenco solo come pezzo (puttane, cazzo, cunt), e una frase qualunque.
    '02_pezzo_di_una_parola_normale', jsonb_build_array(public.peaq_text_blocked('Spaghetti alla puttanesca per tutti'),
      public.peaq_text_blocked('Il signor Cazzola arriva alle 9'), public.peaq_text_blocked('Scunthorpe United'),
      public.peaq_text_blocked('Ci vediamo sabato al Passo, classifica alla mano')),
    '03_maiuscole_e_accenti', jsonb_build_array(public.peaq_text_blocked('STRONZO'), public.peaq_text_blocked('Mèrda'),
      public.peaq_text_blocked('MÈRDA!!!'), public.peaq_text_blocked('vaffanculó')),
    '04_punteggiatura_numeri_e_trattini', jsonb_build_array(public.peaq_text_blocked('stronzo99'), public.peaq_text_blocked('il_coglione'),
      public.peaq_text_blocked('(merda)'), public.peaq_text_blocked('2fuck2')),
    '05_vuoto_e_senza_testo', jsonb_build_array(public.peaq_text_blocked(''), public.peaq_text_blocked(null)));

  -- Atleti finti: cap e atl hanno finito la registrazione a Padova; nu ha solo l'account.
  insert into auth.users (id, email) values (cap, 'prova49-cap@peaq.invalid'), (atl, 'prova49-atl@peaq.invalid'), (nu, 'prova49-nu@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at)
    values (cap, 'prova49_cap', 'it-padova', 'run', now() - interval '30 days'), (atl, 'prova49_atl', 'it-padova', 'run', now() - interval '30 days');
  insert into public.athlete_progression (user_id) values (cap), (atl) on conflict do nothing;
  -- Gara finta pubblicata, via tra 10 ore (lobby aperta da 24 ore prima), una partenza; atl ha un posto.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status, signup_mode, capacity)
    values ('Prova 49 · lobby', 'run', now() + interval '10 hours', 'published', 'choose_league', 30) returning id into gara;
  insert into public.event_waves (event_id, number, leagues, published_at) values (gara, 1, array['collina'], now()) returning id into partenza;
  insert into public.registrations (event_id, user_id, status, league_snapshot, wave_id) values (gara, atl, 'confirmed', 'collina', partenza);

  -- ══ 2. Club: creare e modificare (cap).
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin kc := public.create_club('Prova 49 Stronzi Club', 'it-padova', 'run', 'open', 'blue'); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  begin kc := public.create_club('Prova 49 Puttanesca Club', 'it-padova', 'run', 'open', 'blue'); esito2 := 'creato'; exception when others then esito2 := sqlerrm; end;
  begin perform public.update_club(kc, 'Prova 49 Coglioni', 'it-padova', 'open', 'blue'); esito3 := 'PERMESSO (male)'; exception when others then esito3 := sqlerrm; end;
  begin perform public.update_club(kc, 'Prova 49 Scunthorpe Club', 'it-padova', 'request', 'green'); esito4 := 'salvato'; exception when others then esito4 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '10_club_crea', jsonb_build_array(esito, esito2),
    '11_club_modifica', jsonb_build_array(esito3, esito4, (select c.name || ' · ' || c.entry_mode || ' · ' || c.color from public.clubs c where c.id = kc)));
  -- Un nome scritto prima dell'elenco resta: qui lo mette la prova a mano. Il capitano cambia solo il colore (non è
  -- fermato); un altro nome con una parola dell'elenco sì.
  update public.clubs set name = 'Prova 49 Merda Club' where id = kc;
  perform set_config('role', 'authenticated', true);
  begin perform public.update_club(kc, 'Prova 49 Merda Club', 'it-padova', 'request', 'pink'); esito := 'salvato'; exception when others then esito := sqlerrm; end;
  begin perform public.update_club(kc, 'Prova 49 Merde Club', 'it-padova', 'request', 'pink'); esito2 := 'PERMESSO (male)'; exception when others then esito2 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('12_club_nome_di_prima_resta', jsonb_build_array(esito, esito2,
    (select c.name || ' · ' || c.color from public.clubs c where c.id = kc)));
  update public.clubs set name = 'Prova 49 Scunthorpe Club' where id = kc;

  -- ══ 3. Bacheca (cap è il capitano).
  perform set_config('role', 'authenticated', true);
  begin pid := public.post_to_club('Sabato giro lungo: chi manca è uno STRONZO.'); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  begin pid := public.post_to_club('Sabato giro lungo, poi spaghetti alla puttanesca.'); esito2 := 'pubblicato'; exception when others then esito2 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('13_post', jsonb_build_array(esito, esito2, (select count(*) from public.club_posts p where p.club_id = kc)));

  -- ══ 4. Uscite di club: creare (titolo, ritrovo, dettagli) e modificare.
  perform set_config('role', 'authenticated', true);
  begin uscita := public.create_club_outing('Prova 49 giro dei coglioni', now() + interval '3 days', 'Ponte Molino'); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  begin uscita := public.create_club_outing('Prova 49 giro del sabato', now() + interval '3 days', 'Bar dello stronzo'); esito2 := 'PERMESSO (male)'; exception when others then esito2 := sqlerrm; end;
  begin uscita := public.create_club_outing('Prova 49 giro del sabato', now() + interval '3 days', 'Ponte Molino', 'Che merda di salita'); esito3 := 'PERMESSO (male)'; exception when others then esito3 := sqlerrm; end;
  begin uscita := public.create_club_outing('Prova 49 giro del sabato', now() + interval '3 days', 'Ponte Molino', 'Ritmo tranquillo, 10 km'); esito4 := 'creata'; exception when others then esito4 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('14_uscita_crea', jsonb_build_array(esito, esito2, esito3, esito4, (select count(*) from public.club_outings u where u.club_id = kc)));
  perform set_config('role', 'authenticated', true);
  begin perform public.update_club_outing(uscita, 'Prova 49 giro dei froci', now() + interval '4 days', 'Ponte Molino', 'Ritmo tranquillo, 10 km'); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  begin perform public.update_club_outing(uscita, 'Prova 49 giro della domenica', now() + interval '4 days', 'Ponte Molino', 'Ritmo tranquillo, 12 km'); esito2 := 'salvata'; exception when others then esito2 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  -- Un ritrovo scritto prima dell'elenco resta (messo qui a mano): spostare solo l'orario non è fermato; cambiare i
  -- dettagli con una parola dell'elenco sì.
  update public.club_outings set meeting_point = 'Bar dello stronzo' where id = uscita;
  perform set_config('role', 'authenticated', true);
  begin perform public.update_club_outing(uscita, 'Prova 49 giro della domenica', now() + interval '5 days', 'Bar dello stronzo', 'Ritmo tranquillo, 12 km'); esito3 := 'salvata'; exception when others then esito3 := sqlerrm; end;
  begin perform public.update_club_outing(uscita, 'Prova 49 giro della domenica', now() + interval '5 days', 'Bar dello stronzo', 'Chi non viene è una merda'); esito4 := 'PERMESSO (male)'; exception when others then esito4 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('15_uscita_modifica', jsonb_build_array(esito, esito2, esito3, esito4,
    (select u.title || ' · ' || u.details || ' · ' || (u.starts_at = now() + interval '5 days')::text from public.club_outings u where u.id = uscita)));

  -- ══ 5. Chat della lobby (atl ha un posto, la lobby è aperta). L'annuncio di un admin non è filtrato.
  perform set_config('request.jwt.claims', json_build_object('sub', atl, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin mid := public.lobby_send(gara, 'Chi arriva ultimo è un coglione!'); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  begin mid := public.lobby_send(gara, 'Qualcuno parte da Padova? Dopo, pasta alla puttanesca.'); esito2 := 'inviato'; exception when others then esito2 := sqlerrm; end;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin mid := public.admin_lobby_announce(gara, 'Prova 49: in chat niente «stronzo» e simili, grazie.'); esito3 := 'mandato'; exception when others then esito3 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '16_lobby', jsonb_build_array(esito, esito2, (select count(*) from public.lobby_messages m where m.event_id = gara and m.author_id = atl and not m.is_announcement)),
    '17_annuncio_di_un_admin_non_filtrato', jsonb_build_array(esito3, (select count(*) from public.lobby_messages m where m.event_id = gara and m.is_announcement)));

  -- ══ 6. Nome utente alla registrazione (nu parte da zero).
  perform set_config('request.jwt.claims', json_build_object('sub', nu, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin perform public.save_personal_info('prova49.stronzo', date '1990-05-01', 'female', '', 'it-padova'); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  begin perform public.save_personal_info('Stronzo_49', date '1990-05-01', 'female', '', 'it-padova'); esito2 := 'PERMESSO (male)'; exception when others then esito2 := sqlerrm; end;
  begin perform public.save_personal_info('prova49_cazzola', date '1990-05-01', 'female', '', 'it-padova'); esito3 := 'salvato'; exception when others then esito3 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('18_nome_utente', jsonb_build_array(esito, esito2, esito3, (select p.username from public.athlete_profiles p where p.user_id = nu)));
  -- Un nome preso prima dell'elenco resta (messo qui a mano): salvare di nuovo i dati con lo stesso nome non è fermato;
  -- cambiarlo con un altro nome con una parola dell'elenco sì.
  update public.athlete_profiles set username = 'prova49_merda' where user_id = nu;
  perform set_config('role', 'authenticated', true);
  begin perform public.save_personal_info('prova49_merda', date '1991-06-02', 'female', '', 'it-padova'); esito := 'salvato'; exception when others then esito := sqlerrm; end;
  begin perform public.save_personal_info('prova49_fanculo', date '1991-06-02', 'female', '', 'it-padova'); esito2 := 'PERMESSO (male)'; exception when others then esito2 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('19_nome_utente_di_prima_resta', jsonb_build_array(esito, esito2, (select p.username from public.athlete_profiles p where p.user_id = nu)));

  -- ══ 7. Pannello: elenco, aggiungere, togliere (admin, con il ruolo «authenticated»).
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  o := o || jsonb_build_object('20_elenco', (select jsonb_build_array(count(*), count(*) filter (where q.created_by_username is null),
      array_agg(q.word order by q.ord) = array_agg(q.word order by q.word), min(q.word), bool_and(q.created_at is not null))
    from public.admin_blocked_words() with ordinality as q(word, created_at, created_by_username, ord)));
  -- Spazi intorno e maiuscole puliti; la seconda volta c'è già e non succede niente.
  begin esito := public.admin_add_blocked_word('  Prova49Così ')::text; exception when others then esito := sqlerrm; end;
  begin esito2 := public.admin_add_blocked_word('PROVA49così')::text; exception when others then esito2 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('21_admin_aggiunge', jsonb_build_array(esito, esito2,
    (select count(*) from public.blocked_words w where w.word = 'prova49così' and w.created_by = adm),
    public.peaq_text_blocked('Una prova49cosi qui'), public.peaq_text_blocked('PROVA49COSÌ!'), public.peaq_text_blocked('prova49cosina'),
    (select count(*) from public.activity_log l where l.action = 'blocked_word.add' and l.actor_id = adm and l.details->>'word' = 'prova49così')));
  -- Parole rifiutate: meno di 3 caratteri, con uno spazio dentro, vuota, senza testo, più di 40 caratteri.
  perform set_config('role', 'authenticated', true);
  begin perform public.admin_add_blocked_word('ab'); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  begin perform public.admin_add_blocked_word('due parole'); esito2 := 'PERMESSO (male)'; exception when others then esito2 := sqlerrm; end;
  begin perform public.admin_add_blocked_word('   '); esito3 := 'PERMESSO (male)'; exception when others then esito3 := sqlerrm; end;
  begin perform public.admin_add_blocked_word(null); esito4 := 'PERMESSO (male)'; exception when others then esito4 := sqlerrm; end;
  o := o || jsonb_build_object('22_parole_rifiutate', jsonb_build_array(esito, esito2, esito3, esito4));
  begin perform public.admin_add_blocked_word(repeat('x', 41)); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('22b_parola_troppo_lunga', esito);
  -- La parola appena aggiunta ferma un messaggio di atl; tolta, lo stesso testo passa.
  perform set_config('request.jwt.claims', json_build_object('sub', atl, 'role', 'authenticated')::text, true);
  begin mid := public.lobby_send(gara, 'Che PROVA49COSÌ!'); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin esito2 := public.admin_remove_blocked_word(' Prova49così ')::text; exception when others then esito2 := sqlerrm; end;
  begin esito3 := public.admin_remove_blocked_word('prova49così')::text; exception when others then esito3 := sqlerrm; end;
  perform set_config('request.jwt.claims', json_build_object('sub', atl, 'role', 'authenticated')::text, true);
  begin mid := public.lobby_send(gara, 'Che PROVA49COSÌ!'); esito4 := 'inviato'; exception when others then esito4 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('23_admin_toglie', jsonb_build_array(esito, esito2, esito3, esito4,
    (select count(*) from public.blocked_words w where w.word = 'prova49così'),
    (select count(*) from public.activity_log l where l.action = 'blocked_word.remove' and l.actor_id = adm and l.details->>'word' = 'prova49così')));

  -- ══ 8. Solo admin: un atleta riceve «forbidden» dalle tre funzioni del pannello, e niente cambia.
  select count(*) into n from public.blocked_words;
  perform set_config('request.jwt.claims', json_build_object('sub', atl, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin perform count(*) from public.admin_blocked_words(); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  begin perform public.admin_add_blocked_word('prova49altra'); esito2 := 'PERMESSO (male)'; exception when others then esito2 := sqlerrm; end;
  begin perform public.admin_remove_blocked_word('stronzo'); esito3 := 'PERMESSO (male)'; exception when others then esito3 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('24_atleta_sulle_funzioni_del_pannello', jsonb_build_array(esito, esito2, esito3,
    (select count(*) from public.blocked_words) = n));

  -- ══ 9. La tabella non si legge né da «authenticated» né da «anon»; la funzione interna non si chiama dall'app.
  perform set_config('role', 'authenticated', true);
  begin select count(*) into n from public.blocked_words; esito := 'LETTA (male)'; exception when insufficient_privilege then esito := 'permesso negato'; when others then esito := sqlerrm; end;
  begin perform public.peaq_text_blocked('ciao'); esito3 := 'CHIAMATA (male)'; exception when insufficient_privilege then esito3 := 'permesso negato'; when others then esito3 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  perform set_config('role', 'anon', true);
  begin select count(*) into n from public.blocked_words; esito2 := 'LETTA (male)'; exception when insufficient_privilege then esito2 := 'permesso negato'; when others then esito2 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '25_tabella_da_authenticated_e_da_anon', jsonb_build_array(esito, esito2),
    '26_funzione_interna_dall_app', esito3,
    '27_tabella_permessi_e_rls', jsonb_build_array(
      (select c.relrowsecurity from pg_class c where c.oid = 'public.blocked_words'::regclass),
      (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = 'blocked_words'),
      has_table_privilege('authenticated', 'public.blocked_words', 'select'), has_table_privilege('authenticated', 'public.blocked_words', 'insert'),
      has_table_privilege('authenticated', 'public.blocked_words', 'delete'), has_table_privilege('anon', 'public.blocked_words', 'select')));

  -- ══ Permessi delle funzioni e gara pilota.
  o := o || jsonb_build_object(
    '30_funzioni_non_per_anon', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (nomi || interne) and has_function_privilege('anon', p.oid, 'execute')),
    '31_funzioni_per_app_e_pannello', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (nomi) and has_function_privilege('authenticated', p.oid, 'execute')),
    '32_interne_non_per_authenticated', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (interne) and has_function_privilege('authenticated', p.oid, 'execute')),
    '33_security_definer_e_search_path', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (nomi || array['peaq_text_blocked']) and p.prosecdef and p.proconfig @> array['search_path=public']),
    '34_una_sola_versione_per_funzione', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (nomi || interne)),
    '35_elenco_di_base', (select jsonb_build_array(count(*), count(*) filter (where w.word <> lower(w.word) or w.word ~ '\s' or char_length(w.word) < 3))
      from public.blocked_words w where w.created_by is null),
    '36_pilota_pubblicata_con_le_conferme_chiuse', (select e.status = 'published' and not e.signup_open from public.events e where e.id = pilota),
    '37_pilota_intatta', (select md5(to_jsonb(e)::text) = pil0 from public.events e where e.id = pilota)
      and (select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) from public.registrations r where r.event_id = pilota) = pilr0
      and (select count(*) from public.notifications where event_id = pilota) = piln0
      and (select count(*) from public.results where event_id = pilota) = pilx0);

  raise exception 'ESITO %', o;
end $$;

-- ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI
--  00_nomi_utente_con_una_parola_vietata           0     (dati veri; se è più di 0 quei nomi restano: guardarli da Admin › Utenti)
--  00_club_con_una_parola_vietata                  0     (dati veri; se è più di 0: «Rinomina» dalla scheda del club)
--  00_post_con_una_parola_vietata                  0     (dati veri; se è più di 0: «Nascondi» dalla scheda del club)
--  00_uscite_con_una_parola_vietata                0     (dati veri)
--  00_messaggi_della_lobby_con_una_parola_vietata  0     (dati veri; se è più di 0: «Nascondi» dalla lobby nel pannello)
--  01_parola_intera                                [true, true, true, true]
--  02_pezzo_di_una_parola_normale                  [false, false, false, false]
--  03_maiuscole_e_accenti                          [true, true, true, true]
--  04_punteggiatura_numeri_e_trattini              [true, true, true, true]
--  05_vuoto_e_senza_testo                          [false, false]
--  10_club_crea                                    ["blocked_word", "creato"]
--  11_club_modifica                                ["blocked_word", "salvato", "Prova 49 Scunthorpe Club · request · green"]
--  12_club_nome_di_prima_resta                     ["salvato", "blocked_word", "Prova 49 Merda Club · pink"]
--  13_post                                         ["blocked_word", "pubblicato", 1]
--  14_uscita_crea                                  ["blocked_word", "blocked_word", "blocked_word", "creata", 1]
--  15_uscita_modifica                              ["blocked_word", "salvata", "salvata", "blocked_word",
--                                                   "Prova 49 giro della domenica · Ritmo tranquillo, 12 km · true"]
--  16_lobby                                        ["blocked_word", "inviato", 1]
--  17_annuncio_di_un_admin_non_filtrato            ["mandato", 1]
--  18_nome_utente                                  ["blocked_word", "blocked_word", "salvato", "prova49_cazzola"]
--  19_nome_utente_di_prima_resta                   ["salvato", "blocked_word", "prova49_merda"]
--  20_elenco                                       [47, 47, true, "asshole", true]   (47 parole, tutte dell'elenco di base, in ordine
--                                                   alfabetico; di più se un admin ne ha già aggiunte e lo script viene rieseguito)
--  21_admin_aggiunge                               ["true", "false", 1, true, true, false, 1]   (aggiunta una volta sola, con chi
--                                                   l'ha aggiunta; ferma «prova49cosi» e «PROVA49COSÌ!», non «prova49cosina»; una
--                                                   riga nel registro)
--  22_parole_rifiutate                             ["invalid_word", "invalid_word", "invalid_word", "invalid_word"]
--  22b_parola_troppo_lunga                         "invalid_word"
--  23_admin_toglie                                 ["blocked_word", "true", "false", "inviato", 0, 1]
--  24_atleta_sulle_funzioni_del_pannello           ["forbidden", "forbidden", "forbidden", true]
--  25_tabella_da_authenticated_e_da_anon           ["permesso negato", "permesso negato"]
--  26_funzione_interna_dall_app                    "permesso negato"
--  27_tabella_permessi_e_rls                       [true, 0, false, false, false, false]
--  30_funzioni_non_per_anon                        0
--  31_funzioni_per_app_e_pannello                  10
--  32_interne_non_per_authenticated                0
--  33_security_definer_e_search_path               11
--  34_una_sola_versione_per_funzione               12    (nessuna firma nuova accanto a quelle di prima)
--  35_elenco_di_base                               [47, 0]
--  36_pilota_pubblicata_con_le_conferme_chiuse     true
--  37_pilota_intatta                               true
