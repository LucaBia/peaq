-- PROVA A SECCO del blocco 45 (decisioni del 9 dicembre dopo il controllo: P17, P75, P14, P09). Si esegue in coda al
-- blocco 45 senza il suo «commit» finale. Atleti e gare finti; alla fine un errore apposta annulla ogni cosa, blocco 45
-- compreso («ESITO {...}»). Nella prova tutto succede nello stesso istante (una sola transazione): ogni gara e ogni atleta
-- ha un solo tentativo, così le ore uguali non confondono niente. Valori attesi in fondo.
do $$
declare
  adm uuid; pilota uuid := '431dd231-6d5a-4d22-99e7-b68c03f0eb5f'; pil0 text; pilr0 text; piln0 integer; pilx0 integer;
  -- P17 e P75: gara A (6 classificati, lega scelta), gara B (4 classificati)
  a1 uuid := gen_random_uuid(); a2 uuid := gen_random_uuid(); a3 uuid := gen_random_uuid(); a4 uuid := gen_random_uuid(); a5 uuid := gen_random_uuid(); a6 uuid := gen_random_uuid();
  b1 uuid := gen_random_uuid(); b2 uuid := gen_random_uuid(); b3 uuid := gen_random_uuid(); b4 uuid := gen_random_uuid(); b5 uuid := gen_random_uuid();
  -- P14: gara C, c3 elimina l'account
  c1 uuid := gen_random_uuid(); c2 uuid := gen_random_uuid(); c3 uuid := gen_random_uuid(); c4 uuid := gen_random_uuid(); c5 uuid := gen_random_uuid(); c6 uuid := gen_random_uuid();
  -- P09: gare D (via tra 10 giorni) e D2 (via tra 40 ore: annullare è in ritardo), gara E a conferma gratuita
  q1 uuid := gen_random_uuid(); q2 uuid := gen_random_uuid(); q3 uuid := gen_random_uuid(); q4 uuid := gen_random_uuid(); q5 uuid := gen_random_uuid(); q6 uuid := gen_random_uuid();
  ids uuid[]; names text[];
  ea uuid; eb uuid; ec uuid; ed uuid; ed2 uuid; ee uuid; wa uuid; wb uuid; we uuid;
  pay uuid; cr uuid; rid uuid; x text; n integer; orig jsonb; ra jsonb; anon0 jsonb; o jsonb := '{}'::jsonb;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  select md5(to_jsonb(e)::text) into pil0 from public.events e where e.id = pilota;
  select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) into pilr0 from public.registrations r where r.event_id = pilota;
  select count(*) into piln0 from public.notifications where event_id = pilota;
  select count(*) into pilx0 from public.results where event_id = pilota;

  -- ══ 0. Lo script, e i dati veri: gare già pubblicate con la lega scelta prima del blocco 45 (annullate, lascerebbero gli
  --       atleti al rating del calcolo) e risultati senza nome già in anteprima (annullati prima del blocco 45, senza rating).
  o := o || jsonb_build_object(
    '00_colonna_released_registration_id', (select count(*) from information_schema.columns
      where table_schema = 'public' and table_name = 'race_credits' and column_name = 'released_registration_id'),
    '00_gare_pubblicate_con_lega_scelta', (select count(distinct r.event_id) from public.results r where r.state = 'published'
      and exists (select 1 from public.activity_log l where l.action = 'results.publish' and l.target_id = r.event_id::text
                  and coalesce((l.details->>'start_from_league')::boolean, false))),
    '00_senza_nome_in_anteprima', (select count(*) from public.results r where r.user_id is null and r.state = 'preview'));

  -- Atleti finti, tutti corsa, a Padova, registrati da 30 giorni, con nome e cognome.
  ids := array[a1, a2, a3, a4, a5, a6, b1, b2, b3, b4, b5, c1, c2, c3, c4, c5, c6, q1, q2, q3, q4, q5, q6];
  names := array['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'b1', 'b2', 'b3', 'b4', 'b5', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'q1', 'q2', 'q3', 'q4', 'q5', 'q6'];
  insert into auth.users (id, email) select t.u, 'prova45-' || t.nm || '@peaq.invalid' from unnest(ids, names) as t(u, nm);
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at)
    select t.u, 'prova45_' || t.nm, 'it-padova', 'run', now() - interval '30 days' from unnest(ids, names) as t(u, nm);
  insert into public.athlete_details (user_id, first_name, last_name) select u, 'Prova', 'Quarantacinque' from unnest(ids) u
    on conflict (user_id) do update set first_name = excluded.first_name, last_name = excluded.last_name;
  insert into public.athlete_progression (user_id) select u from unnest(ids) u on conflict do nothing;
  -- Il rating di partenza dal tempo dichiarato, ancora senza gare con rating (come i 25 della pilota).
  insert into public.athlete_ratings (user_id, discipline, rating, league, start_rating, rated_races, protection_left)
  select t.u, 'run', t.r, public.peaq_league_for(t.r, public.peaq_rules()), t.r, 0, 0
  from unnest(array[a1, a2, a3, a4, a5, a6, b1, b2, b3, b4, b5, c1, c2, c3, c4, c5, c6],
              array[593, 480, 335, 218, 150, 400, 310, 420, 280, 200, 260, 400, 380, 360, 340, 320, 300]) as t(u, r);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);

  -- ══ 1. P17: gara A a conferma gratuita, una partenza (Collina), tutti scelgono Collina; 6 arrivati, pubblicata con
  --       «rating dalla lega scelta» (tutti da 250), poi annullata, ripubblicata e corretta.
  insert into public.events (title, discipline, starts_at, status, signup_mode, capacity) values ('Prova 45 · lega scelta', 'run', now() - interval '1 day', 'published', 'choose_league', 30) returning id into ea;
  insert into public.event_waves (event_id, number, leagues, published_at) values (ea, 1, array['collina'], now()) returning id into wa;
  insert into public.registrations (event_id, user_id, status, league_snapshot, wave_id) select ea, u, 'confirmed', 'collina', wa from unnest(array[a1, a2, a3, a4, a5, a6]) u;
  perform public.admin_save_results(ea, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
    from unnest(array[a1, a2, a3, a4, a5, a6], array[1, 2, 3, 4, 5, 6]) as t(u, p)));
  n := public.admin_publish_results(ea, true);
  o := o || jsonb_build_object('01_P17_pubblicata', (select jsonb_build_array(n, x.rating_before, x.details->'before'->>'rating', x.details->'before'->>'league',
      x.details->'before'->>'calc_rating', x.details->'before'->>'calc_league')
    from public.results x where x.event_id = ea and x.user_id = a1 and x.state = 'published'));
  perform public.admin_unpublish_results(ea);
  o := o || jsonb_build_object('02_P17_annullata', (select jsonb_object_agg(p.username, r.rating || ' ' || r.league || ' ' || r.start_rating || ' · ' || r.rated_races)
    from public.athlete_ratings r join public.athlete_profiles p on p.user_id = r.user_id where r.user_id in (a1, a2, a3, a4, a5, a6) and r.discipline = 'run'));
  n := public.admin_publish_results(ea, true);
  o := o || jsonb_build_object('03_P17_ripubblicata_da_250', (select bool_and(x.rating_before = 250) || ' · ' || count(*)
    from public.results x where x.event_id = ea and x.state = 'published'));
  -- Correzione: a1 da arrivato diventa «non partito» (gli altri 5 restano classificati: la lega scelta vale ancora).
  perform public.admin_save_correction(ea, jsonb_build_array(jsonb_build_object('user_id', a1, 'status', 'dns'))
    || (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p)) from unnest(array[a2, a3, a4, a5, a6], array[1, 2, 3, 4, 5]) as t(u, p)));
  perform public.admin_publish_correction(ea, 'Prova 45');
  o := o || jsonb_build_object(
    '04_P17_correzione_a1_torna_com_era', (select r.rating || ' ' || r.league || ' ' || r.start_rating || ' · ' || r.rated_races from public.athlete_ratings r where r.user_id = a1 and r.discipline = 'run'),
    '05_P17_correzione_ricalcola_da_250', (select bool_and(x.rating_before = 250) || ' · ' || count(*) from public.results x
      where x.event_id = ea and x.state = 'published' and x.user_id in (a2, a3, a4, a5, a6)));

  -- ══ 2. P75 nella correzione: anche a2 e a3 diventano «non partiti», restano 3 classificati: la gara non muove il rating e
  --       la lega scelta non vale più. Tutti tornano al rating di prima (a4, a5, a6 prendono solo gli XP).
  perform public.admin_save_correction(ea, (select jsonb_agg(jsonb_build_object('user_id', u, 'status', 'dns')) from unnest(array[a1, a2, a3]) u)
    || (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p)) from unnest(array[a4, a5, a6], array[1, 2, 3]) as t(u, p)));
  perform public.admin_publish_correction(ea);
  o := o || jsonb_build_object(
    '06_P75_correzione_sotto_i_5', (select jsonb_object_agg(p.username, r.rating || ' ' || r.league || ' ' || r.start_rating || ' · ' || r.rated_races)
      from public.athlete_ratings r join public.athlete_profiles p on p.user_id = r.user_id where r.user_id in (a1, a2, a3, a4, a5, a6) and r.discipline = 'run'),
    '07_P75_correzione_xp_si', (select x.xp_earned > 0 and not (x.details->>'rated')::boolean from public.results x where x.event_id = ea and x.user_id = a4 and x.state = 'published'));

  -- ══ 3. P75 alla pubblicazione: gara B con 4 classificati (b5 non parte), pubblicata con la lega scelta. b1 ha 310.
  insert into public.events (title, discipline, starts_at, status, signup_mode, capacity) values ('Prova 45 · quattro', 'run', now() - interval '1 day', 'published', 'choose_league', 30) returning id into eb;
  insert into public.event_waves (event_id, number, leagues, published_at) values (eb, 1, array['collina'], now()) returning id into wb;
  insert into public.registrations (event_id, user_id, status, league_snapshot, wave_id) select eb, u, 'confirmed', 'collina', wb from unnest(array[b1, b2, b3, b4, b5]) u;
  perform public.admin_save_results(eb, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
    from unnest(array[b1, b2, b3, b4], array[1, 2, 3, 4]) as t(u, p)) || jsonb_build_array(jsonb_build_object('user_id', b5, 'status', 'dns')));
  n := public.admin_publish_results(eb, true);
  o := o || jsonb_build_object('08_P75_sotto_i_5', (select jsonb_build_array(
      (select r.rating || ' ' || r.league || ' ' || r.start_rating || ' · ' || r.rated_races from public.athlete_ratings r where r.user_id = b1 and r.discipline = 'run'),
      x.rating_before, (x.details->>'rated')::boolean, (x.details->'before') ? 'calc_rating', x.xp_earned > 0)
    from public.results x where x.event_id = eb and x.user_id = b1 and x.state = 'published'));

  -- ══ 4. P14: gara C (senza lega scelta), 6 arrivati, pubblicata; poi c3 elimina l'account.
  insert into public.events (title, discipline, starts_at, status, capacity) values ('Prova 45 · account eliminato', 'run', now() - interval '2 days', 'published', 30) returning id into ec;
  insert into public.registrations (event_id, user_id, status, league_snapshot) select ec, u, 'confirmed', 'passo' from unnest(array[c1, c2, c3, c4, c5, c6]) u;
  perform public.admin_save_results(ec, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
    from unnest(array[c1, c2, c3, c4, c5, c6], array[1, 2, 3, 4, 5, 6]) as t(u, p)));
  perform public.admin_publish_results(ec, false);
  select jsonb_object_agg(x.user_id::text, x.rating_after) into orig from public.results x where x.event_id = ec and x.state = 'published' and x.user_id <> c3;
  perform set_config('request.jwt.claims', json_build_object('sub', c3, 'role', 'authenticated')::text, true);
  perform public.delete_my_account();
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('09_P14_riga_senza_nome', (select jsonb_build_array(count(*), max(x.position_wave), max(x.rating_before), max(x.state))
    from public.results x where x.event_id = ec and x.user_id is null));
  select to_jsonb(rr) - 'published_at' into anon0 from public.results rr where rr.event_id = ec and rr.user_id is null;
  -- Una correzione con gli stessi posti non cambia niente: l'avversario senza nome conta ancora, con il suo rating.
  perform public.admin_save_correction(ec, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
    from unnest(array[c1, c2, c4, c5, c6], array[1, 2, 4, 5, 6]) as t(u, p)));
  o := o || jsonb_build_object('10_P14_correzione_identica', (select count(*) || ' atleti · ' || count(*) filter (where q.rating_after <> q.old_rating_after or q.xp <> q.old_xp) || ' cambiati'
    from public.admin_correction_preview(ec) q));
  perform public.admin_discard_correction(ec);
  -- Correzione vera: c1 e c2 si scambiano il posto.
  perform public.admin_save_correction(ec, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
    from unnest(array[c1, c2, c4, c5, c6], array[2, 1, 4, 5, 6]) as t(u, p)));
  n := public.admin_publish_correction(ec, 'Prova 45');
  o := o || jsonb_build_object('11_P14_correzione_pubblicata', (select jsonb_build_array(n,
      (select to_jsonb(rr) - 'published_at' = anon0 from public.results rr where rr.event_id = ec and rr.user_id is null),
      (select x.rating_after < (orig->>c1::text)::int from public.results x where x.event_id = ec and x.user_id = c1 and x.state = 'published'),
      (select x.rating_after > (orig->>c2::text)::int from public.results x where x.event_id = ec and x.user_id = c2 and x.state = 'published'))));
  -- Annullare, salvare di nuovo i risultati di prima dal pannello (senza c3, che non c'è più) e ripubblicare.
  n := public.admin_unpublish_results(ec);
  o := o || jsonb_build_object('12_P14_annullata', (select jsonb_build_array(n, x.state, x.position_wave, x.rating_before,
      (select r.rating from public.athlete_ratings r where r.user_id = c1 and r.discipline = 'run'))
    from public.results x where x.event_id = ec and x.user_id is null));
  perform public.admin_save_results(ec, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
    from unnest(array[c1, c2, c4, c5, c6], array[1, 2, 4, 5, 6]) as t(u, p)));
  o := o || jsonb_build_object('13_P14_risalvati', (select count(*) || ' in anteprima, ' || count(*) filter (where x.user_id is null) || ' senza nome'
    from public.results x where x.event_id = ec and x.state = 'preview'));
  n := public.admin_publish_results(ec, false);
  select jsonb_object_agg(x.user_id::text, x.rating_after) into ra from public.results x where x.event_id = ec and x.state = 'published' and x.user_id is not null;
  o := o || jsonb_build_object('14_P14_ripubblicata_come_prima', jsonb_build_array(n,
    (select count(*) from public.results x where x.event_id = ec and x.state = 'published'), ra = orig));

  -- ══ 5. P09: «Rimetti in gara» in una gara a pagamento (20 €).
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, price_cents, payment_url)
    values ('Prova 45 · a pagamento', 'run', now() + interval '10 days', 'published', 'register', true, 10, 2000, 'https://pagamenti.example/prova45') returning id into ed;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, price_cents, payment_url)
    values ('Prova 45 · tra 40 ore', 'run', now() + interval '40 hours', 'published', 'register', true, 10, 2000, 'https://pagamenti.example/prova45') returning id into ed2;
  perform public.admin_create_discount_code('PROVA45Q', 10, null, ed);
  insert into public.race_credits (user_id, source, kind, expires_at) values
    (q1, 'invited_first_race', 'half_price', now() + interval '1 year'), (q4, 'invited_first_race', 'half_price', now() + interval '1 year'),
    (q5, 'invite', 'free', now() + interval '1 year');

  -- q1: metà prezzo, paga, annulla in tempo (da rimborsare), l'admin lo rimette in gara.
  perform set_config('request.jwt.claims', json_build_object('sub', q1, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ed, 'collina', 'Mamma', '+39 333 1234567');
  select r.id into rid from public.registrations r where r.event_id = ed and r.user_id = q1;
  select p.id into pay from public.payments p where p.registration_id = rid;
  select c.id into cr from public.race_credits c where c.user_id = q1;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_payment(pay, 'paid');
  perform set_config('request.jwt.claims', json_build_object('sub', q1, 'role', 'authenticated')::text, true);
  -- In due istruzioni: una lettura nella stessa istruzione dell'annullamento vedrebbe lo stato di prima.
  x := x || ' / ' || public.cancel_registration(ed);
  x := x || ' · ' || (select status from public.payments where id = pay)
    || ' · credito segnato ' || (select (c.used_registration_id is null and c.released_registration_id = rid)::text from public.race_credits c where c.id = cr);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_registration(ed, q1, 'confirmed', 'collina');
  o := o || jsonb_build_object('15_P09_da_rimborsare', jsonb_build_array(x,
    (select status from public.registrations where id = rid), (select status from public.payments where id = pay),
    (select c.used_registration_id = rid and c.released_registration_id is null from public.race_credits c where c.id = cr),
    (select count(*) from public.payments where registration_id = rid)),
    '16_P09_registro', (select l.details - 'event' - 'start' from public.activity_log l where l.action = 'registration.add' and l.target_id = q1::text order by l.id desc limit 1));

  -- q2: codice del 10 %, paga, l'admin lo toglie (da rimborsare), il rimborso è fatto; rimesso in gara torna «da pagare».
  perform set_config('request.jwt.claims', json_build_object('sub', q2, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ed, 'collina', 'Papà', '+39 333 7654321', false, 'PROVA45Q');
  select r.id into rid from public.registrations r where r.event_id = ed and r.user_id = q2;
  select p.id into pay from public.payments p where p.registration_id = rid;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_payment(pay, 'paid');
  perform public.admin_set_registration(ed, q2, 'cancelled_by_admin');
  perform public.admin_set_payment(pay, 'refunded');
  x := x || ' · ' || (select status from public.payments where id = pay) || ' · codice liberato '
    || (select (u.released_at is not null)::text from public.discount_redemptions u where u.registration_id = rid);
  perform public.admin_set_registration(ed, q2, 'confirmed', 'collina');
  perform set_config('request.jwt.claims', json_build_object('sub', q2, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('17_P09_rimborsato', jsonb_build_array(x,
    (select status from public.registrations where id = rid),
    (select jsonb_agg(p.status || ' ' || p.amount_cents order by p.status) from public.payments p where p.registration_id = rid),
    (select u.released_at is null from public.discount_redemptions u where u.registration_id = rid),
    public.event_registration(ed)->>'payment_url', public.event_registration(ed)->>'code'));

  -- q3: non paga e annulla (pagamento «non arrivato»); rimesso in gara torna «da pagare», 20 €.
  perform set_config('request.jwt.claims', json_build_object('sub', q3, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ed, 'collina', 'Mamma', '+39 333 1234567') || ' / ' || public.cancel_registration(ed);
  select r.id into rid from public.registrations r where r.event_id = ed and r.user_id = q3;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_registration(ed, q3, 'confirmed', 'collina');
  o := o || jsonb_build_object('18_P09_mai_arrivato', jsonb_build_array(x, (select status from public.registrations where id = rid),
    (select jsonb_agg(p.status || ' ' || p.amount_cents order by p.status) from public.payments p where p.registration_id = rid)));

  -- q4: metà prezzo, paga, annulla in ritardo (pagamento e credito persi); rimesso in gara: pagato, credito di nuovo suo.
  perform set_config('request.jwt.claims', json_build_object('sub', q4, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ed2, 'collina', 'Mamma', '+39 333 1234567');
  select r.id into rid from public.registrations r where r.event_id = ed2 and r.user_id = q4;
  select p.id into pay from public.payments p where p.registration_id = rid;
  select c.id into cr from public.race_credits c where c.user_id = q4;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_payment(pay, 'paid');
  perform set_config('request.jwt.claims', json_build_object('sub', q4, 'role', 'authenticated')::text, true);
  x := x || ' / ' || public.cancel_registration(ed2);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_registration(ed2, q4, 'confirmed', 'collina');
  o := o || jsonb_build_object('19_P09_perso', jsonb_build_array(x, (select status from public.registrations where id = rid),
    (select p.status || ' · perso ' || (p.forfeited_at is not null)::text from public.payments p where p.id = pay),
    (select c.used_registration_id = rid and c.forfeited_at is null from public.race_credits c where c.id = cr)));

  -- q5: gara gratis da credito (nessun pagamento), annulla in tempo; rimesso in gara: confermato, credito di nuovo usato.
  perform set_config('request.jwt.claims', json_build_object('sub', q5, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ed, 'collina', 'Mamma', '+39 333 1234567', true) || ' / ' || public.cancel_registration(ed);
  select r.id into rid from public.registrations r where r.event_id = ed and r.user_id = q5;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_registration(ed, q5, 'confirmed', 'collina');
  o := o || jsonb_build_object('20_P09_gara_gratis', jsonb_build_array(x, (select status from public.registrations where id = rid),
    (select count(*) from public.race_credits c where c.user_id = q5 and c.used_registration_id = rid),
    (select count(*) from public.payments where registration_id = rid)));

  -- q6: gara E a conferma gratuita (come la pilota): «Rimetti in gara» come prima, senza pagamenti.
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity) values ('Prova 45 · conferma', 'run', now() + interval '10 days', 'published', 'choose_league', true, 30) returning id into ee;
  insert into public.event_waves (event_id, number, leagues, published_at) values (ee, 1, array['collina'], now()) returning id into we;
  insert into public.registrations (event_id, user_id, status, league_snapshot, wave_id, cancelled_at) values (ee, q6, 'cancelled_by_user', 'collina', we, now());
  perform public.admin_set_registration(ee, q6, 'confirmed', 'collina');
  o := o || jsonb_build_object('21_P09_gara_a_conferma', jsonb_build_array((select status from public.registrations where event_id = ee and user_id = q6),
    (select count(*) from public.payments p join public.registrations r on r.id = p.registration_id where r.event_id = ee),
    (select l.details ? 'payment' from public.activity_log l where l.action = 'registration.add' and l.target_id = q6::text order by l.id desc limit 1)));

  -- ══ 6. Permessi e gara pilota.
  o := o || jsonb_build_object(
    '22_funzioni_interne_non_chiamabili', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('peaq_compute_core', 'peaq_correction_plan', 'peaq_close_registration')
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
    '23_funzioni_admin_non_per_anon', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('admin_set_registration', 'admin_publish_results', 'admin_unpublish_results', 'admin_save_results',
        'admin_save_correction', 'admin_publish_correction')
      and has_function_privilege('anon', p.oid, 'execute')),
    '24_funzioni_admin_per_il_pannello', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('admin_set_registration', 'admin_publish_results', 'admin_unpublish_results', 'admin_save_results',
        'admin_save_correction', 'admin_publish_correction')
      and has_function_privilege('authenticated', p.oid, 'execute')),
    '25_pilota_intatta', (select md5(to_jsonb(e)::text) = pil0 from public.events e where e.id = pilota)
      and (select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) from public.registrations r where r.event_id = pilota) = pilr0
      and (select count(*) from public.notifications where event_id = pilota) = piln0
      and (select count(*) from public.results where event_id = pilota) = pilx0);

  raise exception 'ESITO %', o;
end $$;

-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI
--  00_colonna_released_registration_id   1
--  00_gare_pubblicate_con_lega_scelta    0     (dati veri; se è più di 0, annullare quelle gare lascia gli atleti al rating
--                                               del calcolo, come prima del blocco 45: dirlo a Giovanni)
--  00_senza_nome_in_anteprima            0     (dati veri)
--  01_P17_pubblicata                     [6, 250, "593", "cresta", "250", "collina"]   (stato vero e, a parte, quello del calcolo)
--  02_P17_annullata                      {"prova45_a1": "593 cresta 593 · 0", "prova45_a2": "480 passo 480 · 0", "prova45_a3": "335 collina 335 · 0",
--                                         "prova45_a4": "218 collina 218 · 0", "prova45_a5": "150 valle 150 · 0", "prova45_a6": "400 passo 400 · 0"}
--  03_P17_ripubblicata_da_250            "true · 6"
--  04_P17_correzione_a1_torna_com_era    "593 cresta 593 · 0"
--  05_P17_correzione_ricalcola_da_250    "true · 5"
--  06_P75_correzione_sotto_i_5           uguale a 02 (tutti al rating di prima, nessuna gara con rating)
--  07_P75_correzione_xp_si               true
--  08_P75_sotto_i_5                      ["310 collina 310 · 0", 310, false, false, true]   (prima del blocco 45: «250 collina 250 · 0»)
--  09_P14_riga_senza_nome                [1, 3, 360, "published"]
--  10_P14_correzione_identica            "5 atleti · 0 cambiati"   (prima del blocco 45: errore missing_athletes)
--  11_P14_correzione_pubblicata          [5, true, true, true]   (la riga senza nome non cambia in niente; c1 scende, c2 sale)
--  12_P14_annullata                      [6, "preview", 3, 360, 400]
--  13_P14_risalvati                      "6 in anteprima, 1 senza nome"
--  14_P14_ripubblicata_come_prima        [6, 6, true]   (prima del blocco 45: errore alla ripubblicazione)
--  15_P09_da_rimborsare                  ["pending_payment / refund · to_refund · credito segnato true", "confirmed", "paid", true, 1]
--  16_P09_registro                       {"from": "cancelled_by_user", "codes": 0, "credits": 1, "payment": "paid"}
--  17_P09_rimborsato                     ["pending_payment · refunded · codice liberato true", "pending_payment", ["pending 1800", "refunded 1800"], true,
--                                         "https://pagamenti.example/prova45", "PROVA45Q"]
--  18_P09_mai_arrivato                   ["pending_payment / cancelled", "pending_payment", ["failed 2000", "pending 2000"]]
--  19_P09_perso                          ["pending_payment / no_refund", "confirmed", "paid · perso false", true]
--  20_P09_gara_gratis                    ["confirmed / cancelled", "confirmed", 1, 0]
--  21_P09_gara_a_conferma                ["confirmed", 0, true]   (dal blocco 47 il registro ha «payment» anche senza soldi, con null)
--  22_funzioni_interne_non_chiamabili    0
--  23_funzioni_admin_non_per_anon        0
--  24_funzioni_admin_per_il_pannello     6
--  25_pilota_intatta                     true
