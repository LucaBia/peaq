-- PROVA A SECCO · PERCORSO COMPLETO (dopo i blocchi 01–25). Una storia sola, dall'inizio alla fine, con le funzioni vere
-- che usano l'app e il pannello. Atleti, città, gare e club finti; alla fine un errore apposta annulla tutto («ESITO {...}»).
-- Non scrive niente nel database: nessun «commit». I valori attesi, con i calcoli, sono in fondo al file.
--
-- La storia:
--   Otto atleti (perc_a … perc_h) si registrano nella «Città di prova» (finta, così classifiche e club veri restano fuori).
--   A, B, E, G dichiarano un tempo; C, F, H rispondono «Non lo so»; D salta. H fa corsa e bici. A invita B.
--   L'admin (giometto) crea due gare: una gratuita con due partenze (Valle e Collina insieme, poi Passo) e una a pagamento con 2 posti.
--   Tutti confermano la gara gratuita con la propria lega; lobby, check-in con il QR, risultati (D ritirato, F non partito).
--   Con la Tappa 2 arriva il credito a metà prezzo: A lo usa nella gara a pagamento; lista d'attesa, offerta di 12 ore, rimborso.
--   Poi club, seguire / bloccare / segnalare, i numeri degli Eventi, annullamento della pubblicazione, D elimina l'account.
--
-- Due cose da sapere:
--   · nella prova tutto succede nello stesso istante (now() non cambia): la gara gratuita «parte tra 10 ore», così conferme,
--     lobby e check-in sono aperti; i risultati si inseriscono lo stesso perché il pannello non guarda l'orario;
--   · l'iscrizione a pagamento viene dopo i risultati della prima gara, perché il credito a metà prezzo nasce con la Tappa 2.
do $$
declare
  adm uuid; ua uuid := gen_random_uuid(); ub uuid := gen_random_uuid(); uc uuid := gen_random_uuid(); ud uuid := gen_random_uuid();
  ue uuid := gen_random_uuid(); uf uuid := gen_random_uuid(); ug uuid := gen_random_uuid(); uh uuid := gen_random_uuid();
  ids uuid[]; names text[] := array['Perc_A', 'perc_b', 'perc_c', 'perc_d', 'perc_e', 'perc_f', 'perc_g', 'perc_h'];
  city_p text := 'it-prova'; i integer; cnt integer;
  ev1 uuid; ev2 uuid; k1 uuid; k2 uuid; pay uuid; rq uuid; m_a uuid; ann uuid;
  inv_a text; inv_b text; qr text; x text; j jsonb; snap jsonb; got jsonb; o jsonb := '{}'::jsonb;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  ids := array[ua, ub, uc, ud, ue, uf, ug, uh];
  insert into public.cities (id, name, region, country_code) values (city_p, 'Città di prova', 'Prova', 'IT');
  -- created_at va scritto a mano (lo mette il servizio di accesso): serve all'invito, che vale per account di meno di 7 giorni.
  insert into auth.users (id, email, created_at)
  select ids[s], 'percorso-' || chr(96 + s) || '@peaq.invalid', now() from generate_series(1, 8) s;

  -- ══ 1. REGISTRAZIONE. Ogni atleta fa i passi dell'app: dati personali, sport, pettorale, nome e contatto di emergenza.
  perform set_config('role', 'authenticated', true);
  for i in 1..8 loop
    perform set_config('request.jwt.claims', json_build_object('sub', ids[i], 'role', 'authenticated')::text, true);
    if i = 2 then   -- B prova prima le cose che non si possono fare
      begin perform public.save_personal_info('perc_a', date '1990-05-10', 'female', 'IT', city_p); o := o || '{"02_nome_utente_gia_preso":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('02_nome_utente_gia_preso', sqlerrm); end;
      begin perform public.save_personal_info('perc_b', (current_date - interval '17 years')::date, 'female', 'IT', city_p); o := o || '{"03_meno_di_18_anni":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('03_meno_di_18_anni', sqlerrm); end;
    end if;
    -- «Perc_A» diventa «perc_a»; H lascia vuota la nazionalità (facoltativa dal 2 dicembre).
    perform public.save_personal_info(names[i], date '1990-05-10', 'undisclosed', case when i = 8 then '' else 'IT' end, city_p);
    perform public.set_discipline(case when i = 8 then 'both' else 'run' end);
    if i = 2 then
      begin perform public.complete_onboarding(); o := o || '{"04_fine_senza_pettorale":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('04_fine_senza_pettorale', sqlerrm); end;
      begin perform public.claim_bib(50); o := o || '{"05_pettorale_da_1_a_100":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('05_pettorale_da_1_a_100', sqlerrm); end;
      begin perform public.claim_bib(9801); o := o || '{"06_pettorale_di_A":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('06_pettorale_di_A', sqlerrm); end;
      begin perform public.save_details('Prova', 'Percorso', 'Solo il nome', ''); o := o || '{"07_contatto_senza_telefono":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('07_contatto_senza_telefono', sqlerrm); end;
    end if;
    perform public.claim_bib(9800 + i);
    perform public.save_details('Prova', 'Percorso ' || i, 'Contatto di prova', '+39 333 1234567');
  end loop;

  -- Tempo dichiarato, W/kg o «Non lo so» (fasce dei km a settimana). D non risponde.
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  perform public.save_performance(10, 52 * 60, null);          -- 10 km in 52' -> 345
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  perform public.save_performance(5, 27 * 60, null);           -- 5 km in 27' -> 281
  perform set_config('request.jwt.claims', json_build_object('sub', uc, 'role', 'authenticated')::text, true);
  perform public.save_weekly_volume(3, null);                  -- 25–50 km a settimana -> 350
  o := o || jsonb_build_object('09_C_non_lo_so_fascia_3', (select t.rating || ' ' || t.league from public.athlete_ratings t where t.user_id = uc and t.discipline = 'run'));
  perform public.save_weekly_volume(2, null);                  -- ci ripensa: 10–25 km -> 250
  perform set_config('request.jwt.claims', json_build_object('sub', ue, 'role', 'authenticated')::text, true);
  perform public.save_performance(10, 55 * 60, null);          -- 10 km in 55' -> 300
  perform set_config('request.jwt.claims', json_build_object('sub', uf, 'role', 'authenticated')::text, true);
  perform public.save_weekly_volume(1, null);                  -- meno di 10 km -> 150 (Valle)
  perform set_config('request.jwt.claims', json_build_object('sub', ug, 'role', 'authenticated')::text, true);
  perform public.save_performance(10, 45 * 60, null);          -- 10 km in 45' -> 450
  perform set_config('request.jwt.claims', json_build_object('sub', uh, 'role', 'authenticated')::text, true);
  perform public.save_weekly_volume(4, null);                  -- corsa: più di 50 km -> 450 (il tetto senza un tempo è 499)
  perform public.save_performance(null, null, 3.2);            -- bici: 3,2 W/kg -> 366

  -- Fine della registrazione e Termini e Privacy (versione di src/lib/app/legalVersion.ts).
  for i in 1..8 loop
    perform set_config('request.jwt.claims', json_build_object('sub', ids[i], 'role', 'authenticated')::text, true);
    perform public.complete_onboarding();
    if i = 1 then
      begin perform public.accept_legal('v1'); o := o || '{"11_termini_versione_sbagliata":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('11_termini_versione_sbagliata', sqlerrm); end;
    end if;
    perform public.accept_legal('2026-12-02');
  end loop;

  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '01_profili', (select count(*) || ' · ' || min(t.username) || ' · pettorali ' || min(t.bib_number) || '–' || max(t.bib_number) || ' · senza nazionalità ' || count(*) filter (where t.nationality is null)
      from public.athlete_profiles t where t.user_id = any(ids) and t.onboarding_completed_at is not null),
    '08_rating_di_partenza_corsa', (select jsonb_object_agg(q.username, t.rating || ' ' || t.league) from public.athlete_ratings t join public.athlete_profiles q on q.user_id = t.user_id
      where t.user_id = any(ids) and t.discipline = 'run'),
    '10_H_bici', (select t.rating || ' ' || t.league from public.athlete_ratings t where t.user_id = uh and t.discipline = 'bike'),
    '12_termini_accettati', (select count(*) from public.athlete_settings t where t.user_id = any(ids) and t.legal_version = '2026-12-02' and t.legal_accepted_at is not null),
    '13_dati_personali', (select count(*) from public.athlete_details t where t.user_id = any(ids) and t.last_name is not null and t.emergency_contact_phone is not null));
  perform set_config('role', 'authenticated', true);

  -- ══ 2. INVITO. A manda il suo link a B: vale una volta; l'invito incrociato (B invita A) no.
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  inv_a := public.my_invite_code();
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  x := public.accept_invite(upper(inv_a))::text;
  x := x || ' / ' || public.accept_invite(inv_a)::text;
  inv_b := public.my_invite_code();
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  x := x || ' / ' || public.accept_invite(inv_b)::text;
  o := o || jsonb_build_object('14_invito_primo_secondo_incrociato', x, '15_codice_invito', inv_a ~ '^[g-z][a-f0-9]{7}$');

  -- ══ 3. L'ADMIN CREA LE GARE. La gratuita nasce in bozza (gli atleti non la vedono), poi viene pubblicata con le conferme aperte.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status, signup_mode, distance_m, city_id, location, capacity)
  values ('Percorso · gara gratuita', 'run', now() + interval '10 hours', 'draft', 'choose_league', 5000, city_p, 'Argine di prova', 40) returning id into ev1;
  perform public.admin_set_event_waves(ev1, jsonb_build_array(
    jsonb_build_object('leagues', jsonb_build_array('valle', 'collina'), 'starts_at', now() + interval '10 hours'),
    jsonb_build_object('leagues', jsonb_build_array('passo'), 'starts_at', now() + interval '10 hours 5 minutes')));
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('16_bozza_vista_da_un_atleta', (select count(*) from public.events t where t.id = ev1));
  begin perform public.confirm_presence(ev1, 'collina'); o := o || '{"17_conferma_di_una_bozza":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('17_conferma_di_una_bozza', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  update public.events set status = 'published', signup_open = true where id = ev1;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, price_cents, payment_url, distance_m, city_id)
  values ('Percorso · gara a pagamento', 'run', now() + interval '10 days', 'published', 'register', true, 2, 2000, 'https://pagamenti.example/percorso', 10000, city_p) returning id into ev2;
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('18_gare_pubblicate_viste_da_un_atleta', (select count(*) from public.events t where t.id in (ev1, ev2) and t.signup_open));

  -- ══ 4. CONFERMA DELLA GARA GRATUITA: solo con la propria lega. A dà anche il consenso alle foto.
  perform public.confirm_presence(ev1, 'collina');
  perform public.set_photo_consent(true);
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  perform public.confirm_presence(ev1, 'collina');
  perform public.cancel_presence(ev1);            -- B ci ripensa…
  perform public.confirm_presence(ev1, 'collina');   -- …e riconferma
  perform set_config('request.jwt.claims', json_build_object('sub', uc, 'role', 'authenticated')::text, true);
  perform public.confirm_presence(ev1, 'collina');
  perform set_config('request.jwt.claims', json_build_object('sub', ud, 'role', 'authenticated')::text, true);
  perform public.confirm_presence(ev1, 'collina');
  perform set_config('request.jwt.claims', json_build_object('sub', ue, 'role', 'authenticated')::text, true);
  perform public.confirm_presence(ev1, 'collina');
  perform set_config('request.jwt.claims', json_build_object('sub', uf, 'role', 'authenticated')::text, true);
  begin perform public.confirm_presence(ev1, 'cresta'); o := o || '{"19_lega_senza_partenza":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('19_lega_senza_partenza', sqlerrm); end;
  perform public.confirm_presence(ev1, 'valle');
  perform set_config('request.jwt.claims', json_build_object('sub', ug, 'role', 'authenticated')::text, true);
  begin perform public.confirm_presence(ev1, 'collina'); o := o || '{"20_G_di_Passo_parte_in_Collina":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('20_G_di_Passo_parte_in_Collina', sqlerrm); end;
  perform public.confirm_presence(ev1, 'passo');
  perform set_config('request.jwt.claims', json_build_object('sub', uh, 'role', 'authenticated')::text, true);
  perform public.confirm_presence(ev1, 'passo');
  o := o || jsonb_build_object('21_H_vede_la_sua_conferma', (select s.my_status || ' · ' || s.my_league || ' · presi ' || s.taken from public.event_signup(ev1) s));

  -- ══ 5. LOBBY (aperta da 24 ore prima): messaggio, segnalazione, annuncio fissato, griglie.
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  j := public.lobby_state(ev1);
  o := o || jsonb_build_object('22_lobby_di_A', (j->>'phase') || ' · ' || (j->'my'->>'league') || case when (j->'my'->>'code') is not null then ' · con codice' else ' · senza codice' end || ' · presi ' || (j->>'taken'));
  qr := j->'my'->>'code';
  m_a := public.lobby_send(ev1, '  Qualcuno parte da Padova?  ');
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  perform public.lobby_report(m_a);
  o := o || jsonb_build_object('23_B_legge_e_ha_segnalato', (select count(*) || ' · ' || min(t.body) || ' · di ' || min(t.username) || ' · segnalato ' || bool_and(t.reported)::text from public.lobby_read(ev1) t));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  ann := public.admin_lobby_announce(ev1, 'Ritrovo alle 15:30 al ponte.', true);
  o := o || jsonb_build_object('24_admin_vede_la_segnalazione', (select t.reports_open from public.admin_lobby(ev1) t where t.id = m_a));
  perform set_config('request.jwt.claims', json_build_object('sub', ug, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '25_primo_messaggio_per_G', (select t.body || ' · autore ' || coalesce(t.username, 'nessuno') || ' · fissato ' || t.pinned::text from public.lobby_read(ev1) t limit 1),
    '26_griglie', (select jsonb_agg((w->>'number') || ' · partono ' || (w->>'total') || ' · visibili ' || jsonb_array_length(w->'athletes')) from jsonb_array_elements(public.lobby_grids(ev1)) w),
    '27_prima_partenza_dal_rating_piu_alto', (select jsonb_agg((w->>'username') || ' ' || (w->>'rating')) from jsonb_array_elements(public.lobby_grids(ev1)->0->'athletes') w));

  -- ══ 6. CHECK-IN con il codice del QR di A: lo fa solo lo staff.
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  begin perform public.admin_check_in_code(ev1, qr); o := o || '{"28_atleta_fa_il_check_in":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('28_atleta_fa_il_check_in', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  j := public.admin_check_in_code(ev1, qr);
  o := o || jsonb_build_object('29_check_in', (j->>'username') || ' · pettorale ' || (j->>'bib_number') || ' · ' || (j->>'league') || ' · già fatto ' || (j->>'already'));
  j := public.admin_check_in_code(ev1, qr);
  o := o || jsonb_build_object('30_secondo_check_in', 'già fatto ' || (j->>'already'),
    '31_iscritti_dopo_il_check_in', (select jsonb_object_agg(s.status, s.n) from (select t.status, count(*) as n from public.admin_list_registrations(ev1) t group by t.status) s));

  -- Com'erano gli atleti prima della gara: serve in fondo, per vedere che annullare la pubblicazione rimette tutto a posto.
  perform set_config('role', 'postgres', true);
  select jsonb_object_agg(q.username, jsonb_build_array(t.rating, t.league, t.rated_races, t.protection_left, s.xp, s.level, s.events_completed)) into snap
  from public.athlete_ratings t join public.athlete_profiles q on q.user_id = t.user_id join public.athlete_progression s on s.user_id = t.user_id
  where t.user_id = any(ids) and t.discipline = 'run';
  perform set_config('role', 'authenticated', true);

  -- ══ 7. RISULTATI. Partenza 1: C, A, E, B; D ritirato dopo 2 km; F non partito. Partenza 2: G, H.
  begin perform public.admin_publish_results(ev1); o := o || '{"32_pubblica_senza_risultati":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('32_pubblica_senza_risultati', sqlerrm); end;
  begin perform public.admin_save_results(ev1, jsonb_build_array(jsonb_build_object('user_id', uc, 'status', 'finished', 'place', 9))); o := o || '{"33_posto_9_con_un_solo_arrivato":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('33_posto_9_con_un_solo_arrivato', sqlerrm); end;
  perform public.admin_save_results(ev1, jsonb_build_array(
    jsonb_build_object('user_id', uc, 'status', 'finished', 'place', 1), jsonb_build_object('user_id', ua, 'status', 'finished', 'place', 2),
    jsonb_build_object('user_id', ue, 'status', 'finished', 'place', 3), jsonb_build_object('user_id', ub, 'status', 'finished', 'place', 4),
    jsonb_build_object('user_id', ud, 'status', 'dnf', 'km', 2), jsonb_build_object('user_id', uf, 'status', 'dns'),
    jsonb_build_object('user_id', ug, 'status', 'finished', 'place', 1), jsonb_build_object('user_id', uh, 'status', 'finished', 'place', 2)));
  select jsonb_object_agg(t.username, jsonb_build_array(t.place, t.rating_before, t.rating_after, t.league_after, t.promoted, t.xp, t.stage_after)) into got from public.admin_results(ev1) t;
  o := o || jsonb_build_object('34_anteprima_come_attesa', got = '{
    "perc_a": [2, 345, 356, "passo", true, 426, 2],
    "perc_b": [4, 281, 258, "collina", false, 225, 2],
    "perc_c": [1, 250, 329, "collina", false, 335, 2],
    "perc_d": [5, 250, 204, "collina", false, 40, 1],
    "perc_e": [3, 300, 299, "collina", false, 250, 2],
    "perc_f": [null, 150, 150, "valle", false, 0, 1],
    "perc_g": [1, 450, 450, "passo", false, 285, 2],
    "perc_h": [2, 450, 450, "passo", false, 265, 2]}'::jsonb, '35_anteprima', got);
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('36_anteprima_non_si_vede_e_non_scrive', (select count(*) from public.results t where t.event_id = ev1) || ' · ' || (select t.rating from public.athlete_ratings t where t.user_id = ua and t.discipline = 'run'));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  cnt := public.admin_publish_results(ev1, false);
  o := o || jsonb_build_object('37_pubblicati', cnt);

  -- ══ 8. DOPO LA GARA: rating, lega, XP, Tappa, credito della Tappa 2.
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '38_dopo_la_gara', (select jsonb_object_agg(q.username, jsonb_build_array(t.rating, t.league, t.rated_races, t.protection_left, s.xp, s.level, s.events_completed))
      from public.athlete_ratings t join public.athlete_profiles q on q.user_id = t.user_id join public.athlete_progression s on s.user_id = t.user_id
      where t.user_id = any(ids) and t.discipline = 'run'),
    '39_righe_degli_XP_di_A', (select string_agg((w.value->>'k') || ' ' || (w.value->>'xp'), ', ' order by w.ordinality) from public.results t, jsonb_array_elements(t.details->'xp_lines') with ordinality w where t.event_id = ev1 and t.user_id = ua),
    '40_iscrizioni_dopo_la_gara', (select jsonb_object_agg(s.status, s.n) from (select t.status, count(*) as n from public.registrations t where t.event_id = ev1 group by t.status) s),
    '41_storico_e_versione_delle_regole', (select count(*) from public.rating_history t where t.event_id = ev1) || ' · ' || (select t.rules_version from public.events t where t.id = ev1),
    '42_crediti_della_Tappa_2', (select count(*) from public.race_credits t where t.user_id = any(ids) and t.source = 'stage_reward' and t.kind = 'half_price' and t.stage = 2));
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', uc, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('43_credito_di_C', (select jsonb_agg(t.kind || ' · ' || t.source || ' · Tappa ' || t.stage || ' · scade tra 12 mesi ' || coalesce(t.expires_at = now() + interval '12 months', false)::text) from public.my_credits() t),
    '44_C_legge_solo_il_suo_risultato', (select count(*) || ' · ' || min(t.status) || ' · posto ' || min(t.position_wave) || ' · XP ' || min(t.xp_earned) from public.results t where t.event_id = ev1));

  -- ══ 9. CLASSIFICA DELLA GARA, CLASSIFICA DELLA CITTÀ, MESSAGGIO AGLI ISCRITTI, NOTIFICHE.
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('45_classifica_della_gara_vista_da_B', (select jsonb_agg(jsonb_build_array(t.wave_number, t.place, t.username, t.status, t.league, t.delta, t.is_me) order by t.ordinality)
      from public.event_ranking(ev1) with ordinality t));
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  j := public.event_city_move(ev1);
  o := o || jsonb_build_object(
    '46_classifica_della_citta', (select jsonb_agg(t.rank || ' ' || t.username || ' ' || t.rating order by t.rank) from public.city_ranking('run', city_p) t),
    '47_posizione_di_A_prima_dopo_totale', jsonb_build_array(j->'rank_before', j->'rank_after', j->'total_after'));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  cnt := public.admin_notify_event(ev1, '  Classifiche pubblicate: guardate la vostra.  ');
  o := o || jsonb_build_object('48_messaggio_agli_iscritti_destinatari', cnt);
  perform set_config('request.jwt.claims', json_build_object('sub', uc, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '49_notifiche_di_C', (select jsonb_object_agg(s.kind, s.n) from (select t.kind, count(*) as n from public.my_notifications() t group by t.kind) s),
    '50_C_legge_il_messaggio', (select count(*) || ' · ' || min(t.body) from public.my_event_messages() t),
    '51_C_da_leggere', (select count(*) from public.my_notifications() t where t.unread));
  perform public.mark_notifications_read();
  o := o || jsonb_build_object('52_C_dopo_segna_tutto_letto', (select count(*) from public.my_notifications() t where t.unread));
  perform set_config('request.jwt.claims', json_build_object('sub', uf, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('53_notifiche_di_F_non_partito', (select jsonb_object_agg(s.kind, s.n) from (select t.kind, count(*) as n from public.my_notifications() t group by t.kind) s));

  -- ══ 10. GARA A PAGAMENTO (20 €, 2 posti). A paga metà con il credito; D paga intero; F resta in lista d'attesa.
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  begin perform public.register_for_event(ev2, null, 'Mamma', ''); o := o || '{"54_senza_contatto_di_emergenza":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('54_senza_contatto_di_emergenza', sqlerrm); end;
  x := public.register_for_event(ev2, null, 'Mamma', '+39 333 1234567');
  j := public.event_registration(ev2);
  o := o || jsonb_build_object('55_A_iscritto_con_il_credito', x || ' · ' || (j->>'my_price_cents') || ' cent · crediti rimasti ' || (j->>'half_credits') || ' · link ' || (j->>'payment_url'));
  begin perform public.register_for_event(ev2, null, 'Mamma', '+39 333 1234567'); o := o || '{"56_A_si_iscrive_due_volte":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('56_A_si_iscrive_due_volte', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', ud, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ev2, null, 'Papà', '3331234567');
  o := o || jsonb_build_object('57_D_iscritto_a_prezzo_pieno', x || ' · ' || (public.event_registration(ev2)->>'my_price_cents'));
  perform set_config('request.jwt.claims', json_build_object('sub', uf, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ev2, null, 'Zio', '3331234567');
  o := o || jsonb_build_object('58_F_in_lista_d_attesa', x || ' · posto in fila ' || (public.event_registration(ev2)->>'waiting_position'));
  perform set_config('request.jwt.claims', json_build_object('sub', ue, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('59_numeri_della_gara_piena', (select t.taken || ' presi · ' || t.waiting || ' in attesa' from public.events_summary() t where t.event_id = ev2));

  -- L'admin segna pagato A. D annulla prima di pagare: il posto viene offerto a F per 12 ore, con un avviso.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  select q.id into pay from public.admin_list_payments(ev2) q where q.user_id = ua;
  perform public.admin_set_payment(pay, 'paid', 'bonifico');
  o := o || jsonb_build_object('60_pagamenti_della_gara', (select jsonb_object_agg(q.username, q.status || ' ' || q.amount_cents || ' · ' || q.registration_status) from public.admin_list_payments(ev2) q));
  perform set_config('request.jwt.claims', json_build_object('sub', ud, 'role', 'authenticated')::text, true);
  x := public.cancel_registration(ev2);
  o := o || jsonb_build_object('61_D_annulla_prima_di_pagare', x);
  perform set_config('request.jwt.claims', json_build_object('sub', uf, 'role', 'authenticated')::text, true);
  j := public.event_registration(ev2);
  o := o || jsonb_build_object('62_F_ha_l_offerta', (j->>'status') || ' · per 12 ore ' || coalesce((j->>'offered_until')::timestamptz = now() + interval '12 hours', false)::text,
    '63_avviso_a_F', (select count(*) from public.my_notifications() t where t.kind = 'waitlist_offer' and t.unread));
  x := public.register_for_event(ev2, null, 'Zio', '3331234567');
  o := o || jsonb_build_object('64_F_accetta', x || ' · ' || (public.event_registration(ev2)->>'my_price_cents'));

  -- A (che ha pagato) annulla 10 giorni prima: rimborso, e il credito a metà prezzo torna.
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  x := public.cancel_registration(ev2);
  j := public.event_registration(ev2);
  o := o || jsonb_build_object('65_A_annulla_in_tempo', x || ' · ' || (j->>'status') || ' · crediti ' || (j->>'half_credits'));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('66_pagamento_di_A', (select q.status from public.admin_list_payments(ev2) q where q.id = pay));
  perform public.admin_set_payment(pay, 'refunded');
  o := o || jsonb_build_object('67_dopo_il_rimborso', (select q.status || ' · ' || q.refunded_cents from public.admin_list_payments(ev2) q where q.id = pay));

  -- ══ 11. CLUB. A crea il club Uno (aperto): entrano B e C, e con 3 membri il club entra in classifica.
  --        G crea il club Due (su richiesta): H chiede, G accetta. In due niente classifica.
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  k1 := public.create_club('  Prova  Percorso Uno ', city_p, 'run', 'open', 'blue');
  perform public.post_to_club('  Domenica giro lungo alle 9.  ', true);
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  x := public.join_club(k1);
  j := public.club_detail(k1);
  o := o || jsonb_build_object('68_B_entra_in_due_niente_classifica', jsonb_build_array(x, j->'members', j->'score', j->'rank'));
  perform set_config('request.jwt.claims', json_build_object('sub', uc, 'role', 'authenticated')::text, true);
  x := public.join_club(k1);
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  j := public.club_detail(k1);
  o := o || jsonb_build_object(
    '69_club_in_tre', jsonb_build_array(j->'name', j->'slug', j->'members', j->'best', j->'finishes', j->'score', j->'rank', j->'my_place'),
    '70_bacheca_vista_da_B', (select jsonb_agg(jsonb_build_array(t.author_username, t.author_role, t.body, t.pinned, t.can_delete)) from public.club_board(k1) t));
  begin perform public.post_to_club('Scrivo anch''io'); o := o || '{"71_un_membro_scrive_in_bacheca":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('71_un_membro_scrive_in_bacheca', sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', ug, 'role', 'authenticated')::text, true);
  k2 := public.create_club('Prova Percorso Due', city_p, 'run', 'request', 'green');
  perform set_config('request.jwt.claims', json_build_object('sub', uh, 'role', 'authenticated')::text, true);
  x := public.join_club(k2);
  perform set_config('request.jwt.claims', json_build_object('sub', ug, 'role', 'authenticated')::text, true);
  select t.id into rq from public.club_requests(k2) t where t.user_id = uh;
  x := x || ' / ' || public.decide_club_request(rq, true);
  o := o || jsonb_build_object('72_H_chiede_G_accetta', x);
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('73_classifica_dei_club', (select jsonb_agg(jsonb_build_array(t.name, t.rank, t.score, t.members, t.mine) order by t.rank nulls last, t.name) from public.club_ranking('run', city_p) t));
  begin perform public.join_club(k2); o := o || '{"74_due_club_insieme":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('74_due_club_insieme', sqlerrm); end;

  -- ══ 12. SEGUIRE, BLOCCARE, SEGNALARE.
  perform set_config('request.jwt.claims', json_build_object('sub', ue, 'role', 'authenticated')::text, true);
  perform public.follow_athlete(ua);
  perform public.follow_athlete(ua);   -- due volte: resta un solo «segui» e un solo avviso
  j := public.athlete_stats(ua);
  o := o || jsonb_build_object(
    '75_E_segue_A', (select t.followers from public.follow_counts(ua) t),
    '76_classifica_dei_seguiti_di_E', (select string_agg(t.rank || ' ' || t.username || ' ' || t.rating, ' · ' order by t.rank) from public.following_ranking('run') t),
    '77_profilo_di_A_visto_da_E', 'in città ' || (j->'city_rank'->>'run') || ' · variazione ' || (j->'points'->0->>'delta') || ' · posto ' || (j->'results'->0->>'position') || ' · gare ' || jsonb_array_length(j->'results'));
  perform public.report_athlete(ug);
  perform public.report_athlete(ug);
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('78_avviso_a_A', (select jsonb_agg(t.kind || ' · ' || t.actor_username) from public.my_notifications() t where t.kind = 'new_follower'));
  perform set_config('request.jwt.claims', json_build_object('sub', uc, 'role', 'authenticated')::text, true);
  perform public.block_athlete(ud);
  o := o || jsonb_build_object('79_C_ha_bloccato_D_classifica_della_citta', (select count(*) from public.city_ranking('run', city_p)),
    '80_e_classifica_della_gara', (select count(*) from public.event_ranking(ev1)));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('81_segnalazione_vista_dall_admin', (select count(*) || ' · ' || min(t.status) || ' · da ' || min(t.reporter_username) from public.admin_list_reports() t where t.reported_username = 'perc_g'));

  -- ══ 13. I NUMERI DEGLI EVENTI (events_summary), visti da E.
  perform set_config('request.jwt.claims', json_build_object('sub', ue, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '82_eventi_gara_gratuita', (select t.taken || ' presi · ' || t.waiting || ' in attesa · date ' || coalesce(t.opens_at::text, 'nessuna') from public.events_summary() t where t.event_id = ev1),
    '83_eventi_gara_a_pagamento', (select t.taken || ' presi · ' || t.waiting || ' in attesa · apre 28 giorni prima ' || coalesce(t.opens_at = now() + interval '10 days' - interval '28 days', false)::text
      || ' · chiude 24 ore prima ' || coalesce(t.closes_at = now() + interval '10 days' - interval '24 hours', false)::text from public.events_summary() t where t.event_id = ev2));

  -- ══ 14. ANNULLARE LA PUBBLICAZIONE: tutti tornano com'erano prima della gara; via avvisi e crediti della Tappa 2.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin update public.events set status = 'cancelled' where id = ev1; o := o || '{"84_annullare_una_gara_con_risultati":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('84_annullare_una_gara_con_risultati', sqlerrm); end;
  cnt := public.admin_unpublish_results(ev1);
  o := o || jsonb_build_object('85_pubblicazione_annullata', cnt);
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '86_tutti_come_prima_della_gara', (select jsonb_object_agg(q.username, jsonb_build_array(t.rating, t.league, t.rated_races, t.protection_left, s.xp, s.level, s.events_completed))
      from public.athlete_ratings t join public.athlete_profiles q on q.user_id = t.user_id join public.athlete_progression s on s.user_id = t.user_id
      where t.user_id = any(ids) and t.discipline = 'run') = snap,
    '87_A_dopo_l_annullamento', snap->'perc_a',
    '88_resti', jsonb_build_array(
      (select count(*) from public.rating_history t where t.event_id = ev1),
      (select count(*) from public.notifications t where t.user_id = any(ids) and t.kind in ('race_result', 'new_stage')),
      (select count(*) from public.race_credits t where t.user_id = any(ids)),
      (select count(*) from public.results t where t.event_id = ev1 and t.state = 'published'),
      (select count(*) from public.results t where t.event_id = ev1 and t.state = 'preview')),
    '89_iscrizioni_tornate', (select jsonb_object_agg(s.status, s.n) from (select t.status, count(*) as n from public.registrations t where t.event_id = ev1 group by t.status) s));
  perform set_config('role', 'authenticated', true);

  -- ══ 15. ELIMINA ACCOUNT. D carica un certificato, poi elimina l'account: l'app toglie prima i documenti, poi tutto il resto.
  perform set_config('request.jwt.claims', json_build_object('sub', ud, 'role', 'authenticated')::text, true);
  insert into public.athlete_documents (doc_type, organization, expires_on, consent_at) values ('medical_certificate', 'UISP', current_date + 300, now());
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('90_pettorale_di_D_prima', public.bib_status(9804));
  perform set_config('request.jwt.claims', json_build_object('sub', ud, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('91_documenti_di_D_prima', (select count(*) from public.athlete_documents t where t.user_id = ud));
  perform public.forget_my_documents();
  o := o || jsonb_build_object('92_documenti_di_D_dimenticati', (select count(*) from public.athlete_documents t where t.user_id = ud));
  perform public.delete_my_account();
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('93_pettorale_di_D_dopo', public.bib_status(9804));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin perform public.delete_my_account(); o := o || '{"94_un_admin_elimina_il_suo_account":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('94_un_admin_elimina_il_suo_account', sqlerrm); end;

  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '95_di_D_resta', jsonb_build_array(
      (select count(*) from auth.users t where t.id = ud),
      (select count(*) from public.athlete_profiles t where t.user_id = ud),
      (select count(*) from public.registrations t where t.user_id = ud),
      (select count(*) from public.results t where t.event_id = ev1),
      (select count(*) from public.athlete_blocks t where t.blocked_id = ud)),
    '96_registro', (select jsonb_object_agg(s.action, s.n) from (
      select t.action, count(*) as n from public.activity_log t
      where t.created_at = now() and t.action in ('legal.accept', 'invite.accept', 'presence.confirm', 'presence.cancel', 'registration.check_in', 'results.publish',
        'results.unpublish', 'event.message', 'registration.signup', 'registration.wait', 'registration.cancel', 'payment.paid', 'payment.refunded',
        'club.create', 'club.join', 'athlete.follow', 'athlete.block', 'athlete.report', 'document.forget', 'account.delete')
      group by t.action) s));
  raise exception 'ESITO %', o;
end $$;

-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI (chiave → valore). Nell'«ESITO» le chiavi escono nell'ordine di jsonb (prima le più corte): contano i numeri davanti.
--
-- Registrazione
--  01_profili                              "8 · perc_a · pettorali 9801–9808 · senza nazionalità 1"
--  02_nome_utente_gia_preso                "username_taken"
--  03_meno_di_18_anni                      "underage"
--  04_fine_senza_pettorale                 "incomplete_profile"
--  05_pettorale_da_1_a_100                 "reserved"
--  06_pettorale_di_A                       "taken"
--  07_contatto_senza_telefono              "invalid_contact"
--  08_rating_di_partenza_corsa             {"perc_a": "345 collina", "perc_b": "281 collina", "perc_c": "250 collina", "perc_d": "250 collina",
--                                           "perc_e": "300 collina", "perc_f": "150 valle", "perc_g": "450 passo", "perc_h": "450 passo"}
--        Regola (docs/01): 10 km in 35' = 600, 15 punti in meno al minuto; un tempo sui 5 km si moltiplica per 2,085.
--        A: 600 − 15 × (52 − 35) = 345.   E: 600 − 15 × 20 = 300.   G: 600 − 15 × 10 = 450.
--        B: 27' × 2,085 = 56,295' → 600 − 15 × 21,295 = 280,575 → 281.
--        «Non lo so»: fasce 150 / 250 / 350 / 450 → C fascia 2 = 250, F fascia 1 = 150, H fascia 4 = 450. D salta = 250.
--  09_C_non_lo_so_fascia_3                 "350 passo"
--  10_H_bici                               "366 passo"            (150 + 180 × (3,2 − 2,0) = 366)
--  11_termini_versione_sbagliata           "invalid_version"
--  12_termini_accettati                    8
--  13_dati_personali                       8
--
-- Invito
--  14_invito_primo_secondo_incrociato      "true / false / false"
--  15_codice_invito                        true
--
-- Gare create dall'admin e conferma
--  16_bozza_vista_da_un_atleta             0
--  17_conferma_di_una_bozza                "not_found"
--  18_gare_pubblicate_viste_da_un_atleta   2
--  19_lega_senza_partenza                  "invalid_league"
--  20_G_di_Passo_parte_in_Collina          "not_your_league"
--  21_H_vede_la_sua_conferma               "confirmed · passo · presi 8"
--
-- Lobby e check-in
--  22_lobby_di_A                           "open · collina · con codice · presi 8"
--  23_B_legge_e_ha_segnalato               "1 · Qualcuno parte da Padova? · di perc_a · segnalato true"
--  24_admin_vede_la_segnalazione           1
--  25_primo_messaggio_per_G                "Ritrovo alle 15:30 al ponte. · autore nessuno · fissato true"
--  26_griglie                              ["1 · partono 6 · visibili 6", "2 · partono 2 · visibili 2"]
--  27_prima_partenza_dal_rating_piu_alto   ["perc_a 345", "perc_e 300", "perc_b 281", "perc_c 250", "perc_d 250", "perc_f 150"]
--  28_atleta_fa_il_check_in                "forbidden"
--  29_check_in                             "perc_a · pettorale 9801 · collina · già fatto false"
--  30_secondo_check_in                     "già fatto true"
--  31_iscritti_dopo_il_check_in            {"confirmed": 7, "checked_in": 1}
--
-- Risultati
--  32_pubblica_senza_risultati             "no_results"
--  33_posto_9_con_un_solo_arrivato         "invalid_places"
--  34_anteprima_come_attesa                true
--  35_anteprima                            (la tabella scritta nella prova: posto, rating prima, rating dopo, lega dopo, promosso, XP, Tappa)
--        Partenza 1, cinque classificati (C, A, E, B arrivati; D ritirato, ultimo). Prima gara per tutti: K = 120, N − 1 = 4,
--        quindi variazione = 30 × (reale − atteso), arrotondata; +5 di benvenuto a chi arriva. Atteso = somma di 1 / (1 + 10^((altro − mio) / 200)).
--          C 250, 1°: reale 4, atteso 1,5226 → +74 → +5 = 329
--          A 345, 2°: reale 3, atteso 2,8012 →  +6 → +5 = 356  → Passo (promosso, 3 gare protette)
--          E 300, 3°: reale 2, atteso 2,2079 →  −6 → +5 = 299
--          B 281, 4°: reale 1, atteso 1,9458 → −28 → +5 = 258
--          D 250, ritirato: reale 0, atteso 1,5226 → −46 (niente benvenuto) = 204
--        F non partito: non cambia niente. Partenza 2 (G, H): due classificati, meno di 5 → solo XP.
--        XP (docs/01): 100 a gara finita + 5 per km (5 km = 25) + podio 60 / 40 / 25 + 2 per punto guadagnato (massimo 100) + 100 prima gara + 150 promozione.
--          C: 100 + 25 + 60 + 50 (79 punti × 1, tetto 50: regole versione 4) + 100 = 335
--          A: 100 + 25 + 40 + 11 (11 punti × 1) + 100 + 150 (promozione) = 426
--          E: 100 + 25 + 25 + 0 + 100 = 250        B: 100 + 25 + 0 + 0 + 100 = 225
--          D: 30 (ritirato) + 10 (2 km) = 40        G: 100 + 25 + 60 + 100 = 285        H: 100 + 25 + 40 + 100 = 265
--        Tappa 2 da 200 XP (la 3 a 450): tutti quelli arrivati sono alla Tappa 2, D resta alla 1.
--  36_anteprima_non_si_vede_e_non_scrive   "0 · 345"
--  37_pubblicati                           8
--  38_dopo_la_gara                         {"perc_a": [356, "passo", 1, 3, 526, 3, 1], "perc_b": [258, "collina", 1, 0, 225, 2, 1], "perc_c": [329, "collina", 1, 0, 335, 2, 1],
--                                           "perc_d": [204, "collina", 1, 0, 40, 1, 0], "perc_e": [299, "collina", 1, 0, 250, 2, 1], "perc_f": [150, "valle", 0, 0, 0, 1, 0],
--                                           "perc_g": [450, "passo", 0, 0, 285, 2, 1], "perc_h": [450, "passo", 0, 0, 265, 2, 1]}
--                                          (rating, lega, gare con rating, gare protette, XP, Tappa, gare finite)
--  39_righe_degli_XP_di_A                  "finished 100, km 25, podium 40, rating 11, first_race 100, promotion 150"
--  40_iscrizioni_dopo_la_gara              {"dnf": 1, "dns": 1, "finished": 6}
--  41_storico_e_versione_delle_regole      "5 · 4"
--  42_crediti_della_Tappa_2                6
--  43_credito_di_C                         ["half_price · stage_reward · Tappa 2 · scade tra 12 mesi true"]
--  44_C_legge_solo_il_suo_risultato        "1 · finished · posto 1 · XP 335"
--
-- Classifiche, messaggio, notifiche
--  45_classifica_della_gara_vista_da_B     [[1, 1, "perc_c", "finished", "collina", 79, false], [1, 2, "perc_a", "finished", "collina", 11, false],
--                                           [1, 3, "perc_e", "finished", "collina", -1, false], [1, 4, "perc_b", "finished", "collina", -23, true],
--                                           [1, null, "perc_d", "dnf", "collina", -46, false], [2, 1, "perc_g", "finished", "passo", null, false],
--                                           [2, 2, "perc_h", "finished", "passo", null, false]]
--  46_classifica_della_citta               ["1 perc_a 356", "2 perc_c 329", "3 perc_e 299", "4 perc_b 258", "5 perc_d 204"]   (G e H non hanno ancora una gara con rating)
--  47_posizione_di_A_prima_dopo_totale     [null, 1, 5]
--  48_messaggio_agli_iscritti_destinatari  8
--  49_notifiche_di_C                       {"new_stage": 1, "race_result": 1, "event_message": 1}
--  50_C_legge_il_messaggio                 "1 · Classifiche pubblicate: guardate la vostra."
--  51_C_da_leggere                         3
--  52_C_dopo_segna_tutto_letto             0
--  53_notifiche_di_F_non_partito           {"event_message": 1, "absence_warning": 1}   (avviso dopo la prima gara saltata, blocco 30)
--
-- Gara a pagamento
--  54_senza_contatto_di_emergenza          "emergency_required"
--  55_A_iscritto_con_il_credito            "pending_payment · 1000 cent · crediti rimasti 0 · link https://pagamenti.example/percorso"
--  56_A_si_iscrive_due_volte               "already"
--  57_D_iscritto_a_prezzo_pieno            "pending_payment · 2000"
--  58_F_in_lista_d_attesa                  "waiting · posto in fila 1"
--  59_numeri_della_gara_piena              "2 presi · 1 in attesa"
--  60_pagamenti_della_gara                 {"perc_a": "paid 1000 · confirmed", "perc_d": "pending 2000 · pending_payment"}
--  61_D_annulla_prima_di_pagare            "cancelled"
--  62_F_ha_l_offerta                       "offered · per 12 ore true"
--  63_avviso_a_F                           1
--  64_F_accetta                            "pending_payment · 2000"
--  65_A_annulla_in_tempo                   "refund · cancelled_by_user · crediti 1"
--  66_pagamento_di_A                       "to_refund"
--  67_dopo_il_rimborso                     "refunded · 1000"
--
-- Club
--  68_B_entra_in_due_niente_classifica     ["joined", 2, null, null]
--  69_club_in_tre                          ["Prova Percorso Uno", "prova-percorso-uno", 3, 943, 3, 973, 1, 3]
--        Punteggio (docs/01): migliori 5 rating (356 + 329 + 258 = 943) + 10 punti per ogni gara finita da un membro (A, B, C: 30) = 973.
--        B è terzo nel club per rating.
--  70_bacheca_vista_da_B                   [["perc_a", "captain", "Domenica giro lungo alle 9.", true, false]]
--  71_un_membro_scrive_in_bacheca          "forbidden"
--  72_H_chiede_G_accetta                   "requested / accepted"
--  73_classifica_dei_club                  [["Prova Percorso Uno", 1, 973, 3, true], ["Prova Percorso Due", null, null, 2, false]]
--  74_due_club_insieme                     "already_in_club"
--
-- Seguire, bloccare, segnalare
--  75_E_segue_A                            1
--  76_classifica_dei_seguiti_di_E          "1 perc_a 356 · 2 perc_e 299"
--  77_profilo_di_A_visto_da_E              "in città 1 · variazione 11 · posto 2 · gare 1"
--  78_avviso_a_A                           ["new_follower · perc_e"]
--  79_C_ha_bloccato_D_classifica_della_citta  4
--  80_e_classifica_della_gara              6
--  81_segnalazione_vista_dall_admin        "1 · open · da perc_e"
--
-- Eventi
--  82_eventi_gara_gratuita                 "7 presi · 0 in attesa · date nessuna"      (6 arrivati e 1 ritirato; il non partito non conta)
--  83_eventi_gara_a_pagamento              "1 presi · 0 in attesa · apre 28 giorni prima true · chiude 24 ore prima true"
--
-- Annullare la pubblicazione
--  84_annullare_una_gara_con_risultati     "has_published_results"
--  85_pubblicazione_annullata              8
--  86_tutti_come_prima_della_gara          false   (tutti come prima tranne A, che tiene i 100 XP del premio dell'invito: il premio non si toglie, blocco 29)
--  87_A_dopo_l_annullamento                [345, "collina", 0, 0, 0, 1, 0]
--  88_resti                                [0, 0, 2, 0, 8]     (storico, avvisi di risultato e di Tappa, crediti, risultati pubblicati, risultati in anteprima; i 2 crediti sono i premi dell'invito, che restano)
--  89_iscrizioni_tornate                   {"confirmed": 7, "checked_in": 1}
--
-- Elimina account
--  90_pettorale_di_D_prima                 "taken"
--  91_documenti_di_D_prima                 1
--  92_documenti_di_D_dimenticati           0
--  93_pettorale_di_D_dopo                  "available"
--  94_un_admin_elimina_il_suo_account      "admin_cannot_delete"
--  95_di_D_resta                           [0, 0, 0, 7, 0]     (utente, profilo, iscrizioni, risultati della gara rimasti, blocchi)
--  96_registro                             {"club.join": 2, "club.create": 2, "payment.paid": 1, "legal.accept": 8, "account.delete": 1, "athlete.block": 1,
--                                           "event.message": 1, "invite.accept": 1, "athlete.follow": 1, "athlete.report": 1, "document.forget": 1,
--                                           "presence.cancel": 1, "results.publish": 1, "payment.refunded": 1, "presence.confirm": 9,
--                                           "results.unpublish": 1, "registration.wait": 1, "registration.cancel": 2, "registration.signup": 3,
--                                           "registration.check_in": 1}
--
-- Meno sicuri (se non tornano, guardare prima qui):
--  · 34/35/38: i numeri del rating sono calcolati a mano; quello più vicino a un arrotondamento è A (+5,97 → +6).
--  · 44: gli atleti leggono la tabella results con le proprie regole di lettura; se la colonna xp_earned non fosse leggibile cambierebbe solo questa riga.
--  · 49/53: my_notifications mostra tutti i tipi; se un interruttore delle notifiche nascondesse un tipo, il conto cambierebbe.
--  · 80: dopo il blocco C non vede più D nella classifica della gara (7 − 1 = 6).
--  · 88: il terzo numero è 0 solo se nessun credito è rimasto «usato»: quello di A era tornato libero con il rimborso.
--  · 95: dopo l'annullamento i risultati sono in anteprima, quindi quello di D viene cancellato con l'account (8 − 1 = 7).
--  · 96: «presence.confirm» è 9 perché B annulla e riconferma; «club.join» è 2 (B e C: H entra con «club.request_accepted»).
