-- PROVA A SECCO del blocco 54 («Scopri i club» e la ricerca dei club per nome). Si esegue in coda al blocco 54 senza il
-- suo «commit» finale. Città, atleti e club finti («prova54…»: due città inventate, così i club veri non entrano nei
-- conti); alla fine un errore apposta annulla ogni cosa, blocco 54 compreso («ESITO {...}»). La funzione è chiamata con
-- il ruolo «authenticated» (come dall'app: così si provano anche i permessi); i dati finti e le letture di controllo con
-- il ruolo «postgres». I club finti sono scritti direttamente nelle tabelle (come nelle prove 31, 36 e 39): create_club
-- non viene chiamata. Valori attesi in fondo.
do $$
declare
  adm uuid; pilota uuid := '431dd231-6d5a-4d22-99e7-b68c03f0eb5f'; pil0 text; pilr0 text; piln0 integer; pilx0 integer;
  -- cap, vic e soc sono nel club Alfa (capitano, vice, membro); bik nel club di bici; gam nel club «corsa e bici»;
  -- iot nel club Iota; est ha finito la registrazione ma non è in nessun club: è lui che «scopre» e cerca.
  cap uuid := gen_random_uuid(); vic uuid := gen_random_uuid(); soc uuid := gen_random_uuid(); bik uuid := gen_random_uuid();
  gam uuid := gen_random_uuid(); iot uuid := gen_random_uuid(); est uuid := gen_random_uuid();
  ids uuid[]; nomi_atleti text[];
  -- Nella città di est (qui): ka Alfa (corsa, aperto, 3 membri, con descrizione e copertina), kb Bèta (bici, aperto),
  -- kg Gamma (corsa e bici, solo su invito, nascosto da est), kd Delta (sospeso), ki Iota (corsa, su richiesta: est ha
  -- chiesto di entrare). Nell'altra città (altrove): kj «Alfa Due» e quattro club con «%» e «_» nel nome.
  qui constant text := 'it-prova54'; altrove constant text := 'it-prova54b';
  ka uuid; kb uuid; kg uuid; kd uuid; ki uuid; kj uuid;
  esito text; j jsonb; j2 jsonb; j3 jsonb; j4 jsonb; o jsonb := '{}'::jsonb;
  nomi constant text[] := array['discover_clubs'];
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  select md5(to_jsonb(e)::text) into pil0 from public.events e where e.id = pilota;
  select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) into pilr0 from public.registrations r where r.event_id = pilota;
  select count(*) into piln0 from public.notifications where event_id = pilota;
  select count(*) into pilx0 from public.results where event_id = pilota;

  -- ══ 0. Due città finte, sette atleti finti nella prima, tutti con la registrazione finita e un rating di corsa.
  insert into public.cities (id, name, region, country_code) values (qui, 'Prova54 Città', 'Prova54', 'IT'), (altrove, 'Prova54 Altrove', 'Prova54', 'IT');
  ids := array[cap, vic, soc, bik, gam, iot, est];
  nomi_atleti := array['cap', 'vic', 'soc', 'bik', 'gam', 'iot', 'est'];
  insert into auth.users (id, email) select t.u, 'prova54-' || t.nm || '@peaq.invalid' from unnest(ids, nomi_atleti) as t(u, nm);
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at)
    select t.u, 'prova54_' || t.nm, qui, 'run', now() - interval '90 days' from unnest(ids, nomi_atleti) as t(u, nm);
  insert into public.athlete_progression (user_id) select u from unnest(ids) u on conflict do nothing;
  insert into public.athlete_ratings (user_id, discipline, rating, league, start_rating, rated_races, protection_left)
  select t.u, 'run', t.rt, public.peaq_league_for(t.rt, public.peaq_rules()), t.rt, 1, 0
  from unnest(ids, array[412, 395, 292, 300, 300, 300, 450]) as t(u, rt);

  -- I club, scritti direttamente. Alfa ha 3 membri con una gara con rating: 412 + 395 + 292 = 1099 punti, primo in città.
  insert into public.clubs (name, city_id, slug, sport, entry_mode, color, description, cover_path)
    values ('Prova54 Alfa Runners', qui, 'prova54-alfa-runners', 'run', 'open', 'green', 'Prova54: ci alleniamo il giovedì sera.', 'prova54/cover-alfa.webp') returning id into ka;
  insert into public.clubs (name, city_id, sport, entry_mode, color) values ('Prova54 Bèta Bike', qui, 'bike', 'open', 'teal') returning id into kb;
  insert into public.clubs (name, city_id, sport, entry_mode, color) values ('Prova54 Gamma', qui, 'both', 'invite', 'wine') returning id into kg;
  insert into public.clubs (name, city_id, sport, entry_mode, status) values ('Prova54 Delta', qui, 'run', 'open', 'hidden') returning id into kd;
  insert into public.clubs (name, city_id, sport, entry_mode) values ('Prova54 Iota', qui, 'run', 'request') returning id into ki;
  insert into public.clubs (name, city_id, sport, entry_mode) values ('Prova54 Alfa Due', altrove, 'run', 'open') returning id into kj;
  insert into public.clubs (name, city_id, sport, entry_mode) values
    ('Prova54 Sconto 100% Oggi', altrove, 'run', 'open'), ('Prova54 Sconto 1000 Oggi', altrove, 'run', 'open'),
    ('Prova54 Tratto a_b', altrove, 'run', 'open'), ('Prova54 Tratto axb', altrove, 'run', 'open');
  insert into public.club_members (club_id, user_id, role) values
    (ka, cap, 'captain'), (ka, vic, 'vice'), (ka, soc, 'member'), (kb, bik, 'captain'), (kg, gam, 'captain'), (ki, iot, 'captain');
  -- est ha nascosto Gamma e ha chiesto di entrare in Iota.
  insert into public.content_hides (user_id, target_type, target_id) values (est, 'club', kg);
  insert into public.club_join_requests (club_id, user_id) values (ki, est);
  o := o || jsonb_build_object('00_dati_di_prova', jsonb_build_array(
    (select count(*) from public.clubs c where c.city_id in (qui, altrove)), (select count(*) from public.club_members m where m.club_id in (ka, kb, kg, ki)),
    (public.peaq_club_rules()->>'min_members')::int));

  -- ══ 1. «Scopri i club» senza cercare: i club della città per uno sport. est (corsa): Alfa in classifica, poi Iota;
  -- Gamma l'ha nascosto, Delta è sospeso, Bèta è solo bici.
  perform set_config('request.jwt.claims', json_build_object('sub', est, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  j := public.discover_clubs('run', qui);
  o := o || jsonb_build_object(
    '10_scopri_da_est', jsonb_build_array(jsonb_array_length(j), (select jsonb_agg(x->>'name') from jsonb_array_elements(j) x),
      j->0->'rank', j->0->'score', j->0->'members', j->0->>'city', j->0->>'city_id', j->0->>'description', j->0->>'cover_path', j->0->>'entry_mode', j->0->>'slug',
      j->0->'mine', j->0->'requested', j->1->'rank', j->1->'score', j->1->'requested', j->1->>'entry_mode', j->1->'description' = 'null'::jsonb),
    '11_chiavi_di_un_club', (select jsonb_agg(c.chiave order by c.chiave) from jsonb_object_keys(j->0) as c(chiave)),
    -- Gli stessi club, con gli stessi numeri, di club_ranking (che non cambia).
    '12_come_club_ranking', (select jsonb_object_agg(x->>'club_id', jsonb_build_array(x->'members', x->'score', x->'rank', x->'mine', x->'requested', x->>'entry_mode')) from jsonb_array_elements(j) x)
      = (select jsonb_object_agg(r.club_id::text, jsonb_build_array(r.members, r.score, r.rank, r.mine, r.requested, r.entry_mode)) from public.club_ranking('run', qui) r),
    -- Testo vuoto o di soli spazi = nessuna ricerca; uno sport che non esiste = elenco vuoto.
    '13_vuoto_spazi_e_sport_sbagliato', jsonb_build_array(public.discover_clubs('run', qui, '') = j, public.discover_clubs('run', qui, '   ') = j,
      public.discover_clubs('nuoto', qui), public.discover_clubs('run', 'it-prova54-nessuna')));
  -- Il capitano di Alfa (corsa): il suo club con «mine», poi Gamma e Iota (un membro a testa, in ordine di nome). In
  -- bici: Bèta e Gamma, con lo sport della classifica guardata.
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  j := public.discover_clubs('run', qui); j2 := public.discover_clubs('bike', qui);
  o := o || jsonb_build_object('14_scopri_dal_capitano', jsonb_build_array(
    (select jsonb_agg(x->>'name') from jsonb_array_elements(j) x), j->0->'mine', j->1->'mine', j->1->>'entry_mode', j->1->>'discipline',
    (select jsonb_agg(x->>'name') from jsonb_array_elements(j2) x), j2->1->>'discipline', j2->0->'members', j2->0->'rank' = 'null'::jsonb));

  -- ══ 2. La ricerca per nome, da est. «prova54»: i suoi tre club visibili della sua città per primi, poi gli altri.
  perform set_config('request.jwt.claims', json_build_object('sub', est, 'role', 'authenticated')::text, true);
  j := public.discover_clubs('run', qui, 'prova54');
  o := o || jsonb_build_object('20_cerca_prova54', jsonb_build_array(jsonb_array_length(j),
    j->0->>'name', j->1->>'name', j->2->>'name', j->3->>'name',
    (select count(*) from jsonb_array_elements(j) x where x->>'city' = 'Prova54 Città'), (select count(*) from jsonb_array_elements(j) x where x->>'city' = 'Prova54 Altrove'),
    j::text ilike '%gamma%' or j::text ilike '%delta%'));
  -- Maiuscole, accenti e spazi in più non contano; ogni club porta la sua città.
  j := public.discover_clubs('run', qui, 'ALFA'); j2 := public.discover_clubs('run', qui, 'beta'); j3 := public.discover_clubs('run', qui, ' BÈTA  bike ');
  j4 := public.discover_clubs('run', qui, 'alfa   runners');
  o := o || jsonb_build_object(
    '21_maiuscole_accenti_spazi', jsonb_build_array((select jsonb_agg((x->>'name') || ' · ' || (x->>'city')) from jsonb_array_elements(j) x),
      (select jsonb_agg(x->>'name') from jsonb_array_elements(j2) x), (select jsonb_agg(x->>'name') from jsonb_array_elements(j3) x),
      (select jsonb_agg(x->>'name') from jsonb_array_elements(j4) x)),
    -- Nella ricerca: Alfa con i numeri della classifica della sua città; un club di sola bici resta «bike» anche se si
    -- cerca dalla corsa, senza punteggio (un solo membro).
    '22_numeri_nella_ricerca', jsonb_build_array(j4->0->>'discipline', j4->0->'members', j4->0->'score', j4->0->'rank', j4->0->>'description', j4->0->>'cover_path',
      j4->0->'mine', j2->0->>'discipline', j2->0->'members', j2->0->'score' = 'null'::jsonb, j2->0->'rank' = 'null'::jsonb,
      (select jsonb_agg(c.chiave order by c.chiave) from jsonb_object_keys(j4->0) as c(chiave)) = (select jsonb_agg(c.chiave order by c.chiave) from jsonb_object_keys(j2->0) as c(chiave))));
  -- «%», «_» e «\» sono caratteri normali: «100%» non trova «1000», «a_b» non trova «axb».
  j := public.discover_clubs('run', qui, '100%'); j2 := public.discover_clubs('run', qui, 'a_b'); j3 := public.discover_clubs('run', qui, 'a\b');
  j4 := public.discover_clubs('run', qui, '%%');
  o := o || jsonb_build_object('23_caratteri_speciali', jsonb_build_array((select jsonb_agg(x->>'name') from jsonb_array_elements(j) x),
    (select jsonb_agg(x->>'name') from jsonb_array_elements(j2) x), j3, j4));
  -- Meno di 2 caratteri: niente. Un club nascosto da chi guarda o sospeso non si trova; «requested» c'è anche qui.
  j := public.discover_clubs('run', qui, 'iota');
  o := o || jsonb_build_object('24_corto_nascosto_sospeso', jsonb_build_array(public.discover_clubs('run', qui, 'p'), public.discover_clubs('run', qui, '  p  '),
    public.discover_clubs('run', qui, 'gamma'), public.discover_clubs('run', qui, 'delta'), j->0->'requested', j->0->>'entry_mode'));
  -- Il capitano non ha nascosto Gamma: lo trova, «solo su invito», con lo sport chiesto (è un club «corsa e bici»).
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  j := public.discover_clubs('bike', qui, 'gamma'); j2 := public.discover_clubs('run', qui, 'gamma'); j3 := public.discover_clubs('run', altrove, 'alfa');
  o := o || jsonb_build_object('25_dal_capitano', jsonb_build_array(j->0->>'name', j->0->>'entry_mode', j->0->>'discipline', j2->0->>'discipline', j->0->'members',
    -- Da un'altra città l'ordine cambia: prima il club di quella città.
    (select jsonb_agg(x->>'name') from jsonb_array_elements(j3) x), j3->1->'mine'));

  -- ══ 3. Al massimo 30 risultati: altri 35 club nell'altra città.
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.clubs (name, city_id, sport, entry_mode) select 'Prova54 Serie ' || lpad(g.i::text, 2, '0'), altrove, 'run', 'open' from generate_series(1, 35) as g(i);
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', est, 'role', 'authenticated')::text, true);
  j := public.discover_clubs('run', qui, 'serie'); j2 := public.discover_clubs('run', qui, 'prova54'); j3 := public.discover_clubs('run', altrove);
  o := o || jsonb_build_object('30_al_massimo_trenta', jsonb_build_array(jsonb_array_length(j), jsonb_array_length(j2), j2->0->>'name', jsonb_array_length(j3)));

  -- ══ 4. Senza accesso: con il ruolo dell'app ma senza utente la risposta è null; «anon» non può chiamarla.
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated')::text, true);
  j := public.discover_clubs('run', qui); j2 := public.discover_clubs('run', qui, 'alfa');
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('role', 'anon', true);
  begin perform public.discover_clubs('run', qui); esito := 'LETTA (male)'; exception when insufficient_privilege then esito := 'permesso negato'; when others then esito := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('40_senza_accesso', jsonb_build_array(j is null, j2 is null, esito));

  -- ══ Permessi, nessuna funzione esistente cambiata, niente scritto, gara pilota.
  -- 55: le funzioni create o sostituite in questa transazione (cioè dal blocco 54 eseguito qui sopra) devono essere solo quella nuova.
  begin
    select jsonb_agg(p.proname order by p.proname) into j from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.xmin::text = (pg_current_xact_id()::xid)::text;
  exception when others then j := to_jsonb(sqlerrm); end;
  o := o || jsonb_build_object(
    '51_funzione_non_per_anon', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (nomi) and has_function_privilege('anon', p.oid, 'execute')),
    '52_funzione_per_app', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (nomi) and has_function_privilege('authenticated', p.oid, 'execute')),
    '53_security_definer_search_path_e_sola_lettura', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (nomi) and p.prosecdef and p.proconfig @> array['search_path=public'] and p.provolatile = 's'),
    '54_una_sola_versione_per_funzione', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (nomi || array['club_ranking', 'peaq_club_scores', 'club_detail', 'my_club', 'my_hidden_clubs', 'peaq_text_fold'])),
    '55_funzioni_toccate_in_questa_transazione', j,
    '56_la_lettura_non_scrive', jsonb_build_array(
      (select count(*) from public.activity_log l where l.actor_id = any (ids)),
      (select count(*) from public.content_hides h where h.user_id = any (ids)),
      (select count(*) from public.club_join_requests jr where jr.user_id = any (ids)),
      (select count(*) from public.club_members m where m.user_id = any (ids))),
    '57_pilota_pubblicata_con_le_conferme_chiuse', (select e.status = 'published' and not e.signup_open from public.events e where e.id = pilota),
    '58_pilota_intatta', (select md5(to_jsonb(e)::text) = pil0 from public.events e where e.id = pilota)
      and (select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) from public.registrations r where r.event_id = pilota) = pilr0
      and (select count(*) from public.notifications where event_id = pilota) = piln0
      and (select count(*) from public.results where event_id = pilota) = pilx0);

  raise exception 'ESITO %', o;
end $$;

-- ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI
--  00_dati_di_prova                          [10, 6, 3]   (5 club nella città di prova e 5 nell'altra; 6 membri; un club entra in
--                                             classifica da 3 membri: se questo numero è diverso, cambiano anche 10, 12 e 22)
--  10_scopri_da_est                          [2, ["Prova54 Alfa Runners", "Prova54 Iota"],
--                                             1, 1099, 3, "Prova54 Città", "it-prova54", "Prova54: ci alleniamo il giovedì sera.",
--                                             "prova54/cover-alfa.webp", "open", "prova54-alfa-runners", false, false,
--                                             null, null, true, "request", true]
--                                             (Alfa: 412 + 395 + 292 = 1099 punti, primo; Iota ha un membro: niente posizione, e est
--                                             ha una richiesta in attesa. Gamma è nascosto da est, Delta è sospeso, Bèta è di bici)
--  11_chiavi_di_un_club                      ["city", "city_id", "club_id", "color", "cover_path", "description", "discipline", "entry_mode",
--                                             "members", "mine", "name", "rank", "requested", "score", "slug", "sport"]
--  12_come_club_ranking                      true
--  13_vuoto_spazi_e_sport_sbagliato          [true, true, [], []]
--  14_scopri_dal_capitano                    [["Prova54 Alfa Runners", "Prova54 Gamma", "Prova54 Iota"], true, false, "invite", "run",
--                                             ["Prova54 Bèta Bike", "Prova54 Gamma"], "bike", 1, true]
--  20_cerca_prova54                          [8, "Prova54 Alfa Runners", "Prova54 Bèta Bike", "Prova54 Iota", "Prova54 Alfa Due", 3, 5, false]
--                                             (prima i 3 della città di est, poi i 5 dell'altra; mai Gamma né Delta)
--  21_maiuscole_accenti_spazi                [["Prova54 Alfa Runners · Prova54 Città", "Prova54 Alfa Due · Prova54 Altrove"],
--                                             ["Prova54 Bèta Bike"], ["Prova54 Bèta Bike"], ["Prova54 Alfa Runners"]]
--  22_numeri_nella_ricerca                   ["run", 3, 1099, 1, "Prova54: ci alleniamo il giovedì sera.", "prova54/cover-alfa.webp", false,
--                                             "bike", 1, true, true, true]
--  23_caratteri_speciali                     [["Prova54 Sconto 100% Oggi"], ["Prova54 Tratto a_b"], [], []]
--                                             («%%» cerca due segni di percentuale di fila: nessun club li ha)
--  24_corto_nascosto_sospeso                 [[], [], [], [], true, "request"]
--  25_dal_capitano                           ["Prova54 Gamma", "invite", "bike", "run", 1, ["Prova54 Alfa Due", "Prova54 Alfa Runners"], true]
--  30_al_massimo_trenta                      [30, 30, "Prova54 Alfa Runners", 40]
--                                             (35 club «Serie» e 43 club «prova54» visibili a est: sempre 30, con quelli della sua città
--                                             per primi. Senza cercare, l'altra città li mostra tutti e 40: 5 + 35, sotto il massimo di 200)
--  40_senza_accesso                          [true, true, "permesso negato"]
--  51_funzione_non_per_anon                  0
--  52_funzione_per_app                       1
--  53_security_definer_search_path_e_sola_lettura  1
--  54_una_sola_versione_per_funzione         7     (nessuna firma nuova accanto a quelle di prima)
--  55_funzioni_toccate_in_questa_transazione ["discover_clubs"]
--                                             (vale se la prova è eseguita in coda al blocco 54, nella stessa transazione)
--  56_la_lettura_non_scrive                  [0, 1, 1, 6]   (niente nel registro attività; il club nascosto, la richiesta e i membri
--                                             sono quelli scritti dalla prova)
--  57_pilota_pubblicata_con_le_conferme_chiuse  true
--  58_pilota_intatta                         true
