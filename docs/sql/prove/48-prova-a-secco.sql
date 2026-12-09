-- PROVA A SECCO del blocco 48 (tre limiti rari: il +100 della prima gara dopo una correzione, il risultato di un account
-- eliminato nel pannello, il logo di un club sospeso o chiuso). Si esegue in coda al blocco 48 senza il suo «commit»
-- finale. Atleti, gare e club finti («prova48…»); alla fine un errore apposta annulla ogni cosa, blocco 48 compreso
-- («ESITO {...}»). Nella prova tutto succede nello stesso istante (una sola transazione): per avere gare «pubblicate
-- dopo» la data di pubblicazione delle gare B e C viene spostata avanti a mano di uno e due minuti. Valori attesi in fondo.
do $$
declare
  adm uuid; pilota uuid := '431dd231-6d5a-4d22-99e7-b68c03f0eb5f'; pil0 text; pilr0 text; piln0 integer; pilx0 integer;
  -- A. Tre gare di corsa una dopo l'altra (ra, rb, rc): a1…a6 le corrono tutte, a7 solo l'ultima
  a1 uuid := gen_random_uuid(); a2 uuid := gen_random_uuid(); a3 uuid := gen_random_uuid(); a4 uuid := gen_random_uuid();
  a5 uuid := gen_random_uuid(); a6 uuid := gen_random_uuid(); a7 uuid := gen_random_uuid();
  -- B. Gara eg con una partenza: g3 elimina l'account. Gara eh con due partenze: h2 elimina l'account
  g1 uuid := gen_random_uuid(); g2 uuid := gen_random_uuid(); g3 uuid := gen_random_uuid(); g4 uuid := gen_random_uuid();
  g5 uuid := gen_random_uuid(); g6 uuid := gen_random_uuid();
  h1 uuid := gen_random_uuid(); h2 uuid := gen_random_uuid(); h3 uuid := gen_random_uuid(); h4 uuid := gen_random_uuid();
  h5 uuid := gen_random_uuid(); h6 uuid := gen_random_uuid();
  ids uuid[]; names text[];
  ra uuid; rb uuid; rc uuid; eg uuid; eh uuid; wra uuid; wrb uuid; wrc uuid; wg uuid; wh1 uuid; wh2 uuid;
  -- C. Due club: k1 con il logo, k2 senza
  k1 uuid; k2 uuid; lp text;
  xa0 integer; xb0 integer; xp0 integer; n integer; esito text; esito2 text; j jsonb; o jsonb := '{}'::jsonb;
  fr constant jsonb := '[{"k": "first_race"}]'::jsonb;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  select md5(to_jsonb(e)::text) into pil0 from public.events e where e.id = pilota;
  select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) into pilr0 from public.registrations r where r.event_id = pilota;
  select count(*) into piln0 from public.notifications where event_id = pilota;
  select count(*) into pilx0 from public.results where event_id = pilota;

  -- ══ 0. Dati veri che lo script non tocca (solo da sapere): atleti con gare finite pubblicate ma senza il +100 della prima
  --       gara in nessuna, risultati senza nome già presenti, club non attivi che hanno ancora un logo.
  o := o || jsonb_build_object(
    '00_atleti_con_gare_finite_senza_il_100', (select count(*) from (
        select r.user_id from public.results r where r.state = 'published' and r.user_id is not null group by r.user_id
        having bool_or(r.status = 'finished') and not bool_or(coalesce(r.details->'xp_lines' @> fr, false))) s),
    '00_risultati_senza_nome', (select count(*) from public.results r where r.user_id is null),
    '00_club_non_attivi_con_logo', (select count(*) from public.clubs c where c.status <> 'active' and c.logo_path is not null));

  -- Atleti finti, tutti corsa, a Padova, registrati da 30 giorni, con nome e cognome e un rating di partenza (senza gare).
  ids := array[a1, a2, a3, a4, a5, a6, a7, g1, g2, g3, g4, g5, g6, h1, h2, h3, h4, h5, h6];
  names := array['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
  insert into auth.users (id, email) select t.u, 'prova48-' || t.nm || '@peaq.invalid' from unnest(ids, names) as t(u, nm);
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at)
    select t.u, 'prova48_' || t.nm, 'it-padova', 'run', now() - interval '30 days' from unnest(ids, names) as t(u, nm);
  insert into public.athlete_details (user_id, first_name, last_name) select u, 'Prova', 'Quarantotto' from unnest(ids) u
    on conflict (user_id) do update set first_name = excluded.first_name, last_name = excluded.last_name;
  insert into public.athlete_progression (user_id) select u from unnest(ids) u on conflict do nothing;
  insert into public.athlete_ratings (user_id, discipline, rating, league, start_rating, rated_races, protection_left)
  select t.u, 'run', t.rt, public.peaq_league_for(t.rt, public.peaq_rules()), t.rt, 0, 0
  from unnest(ids, array[400, 380, 360, 340, 320, 300, 280, 400, 380, 360, 340, 320, 300, 300, 290, 280, 400, 390, 380]) as t(u, rt);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);

  -- ══ A. Il +100 della prima gara. Tre gare di corsa con una partenza (Collina), pubblicate una dopo l'altra.
  insert into public.events (title, discipline, starts_at, status, signup_mode, capacity) values ('Prova 48 · gara A', 'run', now() - interval '3 days', 'published', 'choose_league', 30) returning id into ra;
  insert into public.events (title, discipline, starts_at, status, signup_mode, capacity) values ('Prova 48 · gara B', 'run', now() - interval '2 days', 'published', 'choose_league', 30) returning id into rb;
  insert into public.events (title, discipline, starts_at, status, signup_mode, capacity) values ('Prova 48 · gara C', 'run', now() - interval '1 day', 'published', 'choose_league', 30) returning id into rc;
  insert into public.event_waves (event_id, number, leagues, published_at) values (ra, 1, array['collina'], now()) returning id into wra;
  insert into public.event_waves (event_id, number, leagues, published_at) values (rb, 1, array['collina'], now()) returning id into wrb;
  insert into public.event_waves (event_id, number, leagues, published_at) values (rc, 1, array['collina'], now()) returning id into wrc;
  insert into public.registrations (event_id, user_id, status, league_snapshot, wave_id) select ra, u, 'confirmed', 'collina', wra from unnest(array[a1, a2, a3, a4, a5, a6]) u;
  insert into public.registrations (event_id, user_id, status, league_snapshot, wave_id) select rb, u, 'confirmed', 'collina', wrb from unnest(array[a1, a2, a3, a4, a5, a6]) u;
  insert into public.registrations (event_id, user_id, status, league_snapshot, wave_id) select rc, u, 'confirmed', 'collina', wrc from unnest(array[a1, a2, a3, a4, a5, a6, a7]) u;
  perform public.admin_save_results(ra, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
    from unnest(array[a1, a2, a3, a4, a5, a6], array[1, 2, 3, 4, 5, 6]) as t(u, p)));
  n := public.admin_publish_results(ra, false);
  perform public.admin_save_results(rb, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
    from unnest(array[a1, a2, a3, a4, a5, a6], array[1, 2, 3, 4, 5, 6]) as t(u, p)));
  n := public.admin_publish_results(rb, false);
  update public.results set published_at = published_at + interval '1 minute' where event_id = rb;
  perform public.admin_save_results(rc, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
    from unnest(array[a1, a2, a3, a4, a5, a6, a7], array[1, 2, 3, 4, 5, 6, 7]) as t(u, p)));
  n := public.admin_publish_results(rc, false);
  update public.results set published_at = published_at + interval '2 minutes' where event_id = rc;

  select x.xp_earned into xa0 from public.results x where x.event_id = ra and x.user_id = a1 and x.state = 'published';
  select x.xp_earned into xb0 from public.results x where x.event_id = rb and x.user_id = a1 and x.state = 'published';
  select g.xp into xp0 from public.athlete_progression g where g.user_id = a1;
  o := o || jsonb_build_object('01_A_prima', jsonb_build_array(
    (select x.details->'xp_lines' @> fr from public.results x where x.event_id = ra and x.user_id = a1 and x.state = 'published'),
    (select x.details->'xp_lines' @> fr from public.results x where x.event_id = rb and x.user_id = a1 and x.state = 'published'),
    (select x.details->'xp_lines' @> fr from public.results x where x.event_id = rc and x.user_id = a1 and x.state = 'published'),
    xp0 = (select sum(x.xp_earned) from public.results x where x.user_id = a1 and x.state = 'published')));

  -- Correzione della gara A: a1 da arrivato diventa «non partito»; gli altri 5 salgono di un posto.
  perform public.admin_save_correction(ra, jsonb_build_array(jsonb_build_object('user_id', a1, 'status', 'dns'))
    || (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p)) from unnest(array[a2, a3, a4, a5, a6], array[1, 2, 3, 4, 5]) as t(u, p)));
  n := public.admin_publish_correction(ra, 'Prova 48');
  o := o || jsonb_build_object(
    '02_A_il_100_passa_alla_gara_dopo', jsonb_build_array(
      (select x.details->'xp_lines' @> fr from public.results x where x.event_id = ra and x.user_id = a1 and x.state = 'published'),
      (select x.details->'xp_lines' @> fr from public.results x where x.event_id = rb and x.user_id = a1 and x.state = 'published'),
      (select x.details->'xp_lines' @> fr from public.results x where x.event_id = rc and x.user_id = a1 and x.state = 'published'),
      (select x.xp_earned - xb0 from public.results x where x.event_id = rb and x.user_id = a1 and x.state = 'published'),
      (select (x.details->>'first_race')::boolean from public.results x where x.event_id = rb and x.user_id = a1 and x.state = 'published'),
      (select x.xp_earned from public.results x where x.event_id = ra and x.user_id = a1 and x.state = 'published')),
    '03_A_totale_e_tappa', (select jsonb_build_array(
        g.xp = (select sum(x.xp_earned) from public.results x where x.user_id = a1 and x.state = 'published'),
        xp0 - g.xp = xa0 - 100, g.events_completed, g.level = public.peaq_stage_for_xp(g.xp, public.peaq_rules()))
      from public.athlete_progression g where g.user_id = a1),
    '04_A_gare_dopo', jsonb_build_array(
      (select (x.details->'before'->>'xp')::int from public.results x where x.event_id = rb and x.user_id = a1 and x.state = 'published'),
      (select (x.details->'before'->>'events_completed')::int from public.results x where x.event_id = rb and x.user_id = a1 and x.state = 'published'),
      (select (x.details->'before'->>'xp')::int from public.results x where x.event_id = rc and x.user_id = a1 and x.state = 'published')
        = (select x.xp_earned from public.results x where x.event_id = rb and x.user_id = a1 and x.state = 'published'),
      (select (x.details->'before'->>'events_completed')::int from public.results x where x.event_id = rc and x.user_id = a1 and x.state = 'published'),
      (select (x.details->>'stage_after')::int = public.peaq_stage_for_xp((x.details->'before'->>'xp')::int + x.xp_earned, public.peaq_rules())
        from public.results x where x.event_id = rb and x.user_id = a1 and x.state = 'published')),
    '05_A_registro', (select l.details->'first_race_moved' from public.activity_log l
      where l.action = 'results.correct' and l.target_id = ra::text order by l.id desc limit 1),
    -- Caso normale: a2 resta arrivato (da 2° a 1°): il suo +100 resta nella gara A.
    '06_A_chi_resta_arrivato', jsonb_build_array(
      (select x.details->'xp_lines' @> fr from public.results x where x.event_id = ra and x.user_id = a2 and x.state = 'published'),
      (select x.details->'xp_lines' @> fr from public.results x where x.event_id = rb and x.user_id = a2 and x.state = 'published'),
      (select g.xp = (select sum(x.xp_earned) from public.results x where x.user_id = a2 and x.state = 'published') from public.athlete_progression g where g.user_id = a2),
      (select g.events_completed from public.athlete_progression g where g.user_id = a2)));

  -- Una correzione della gara B, dopo: il calcolo ridà ad a1 la riga della prima gara (e non la dà ad a2). Poi si butta.
  perform public.admin_save_correction(rb, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
    from unnest(array[a1, a2, a3, a4, a5, a6], array[1, 2, 3, 4, 5, 6]) as t(u, p)));
  o := o || jsonb_build_object('07_A_correggere_la_gara_dopo_non_lo_toglie', (select jsonb_object_agg(p.username, q.xp_lines @> fr)
    from public.admin_correction_preview(rb) q join public.athlete_profiles p on p.user_id = q.user_id where q.user_id in (a1, a2)));
  perform public.admin_discard_correction(rb);

  -- Senza una gara finita dopo non c'è dove spostarlo. Correzione della gara C (l'ultima): a3 e a7 «non partiti».
  -- a3 aveva il +100 nella gara A (resta lì); a7 l'aveva in questa, la sua unica gara: lo perde, come prima.
  perform public.admin_save_correction(rc, (select jsonb_agg(jsonb_build_object('user_id', u, 'status', 'dns')) from unnest(array[a3, a7]) u)
    || (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p)) from unnest(array[a1, a2, a4, a5, a6], array[1, 2, 3, 4, 5]) as t(u, p)));
  n := public.admin_publish_correction(rc, 'Prova 48');
  o := o || jsonb_build_object('08_A_senza_gara_finita_dopo', jsonb_build_array(
    (select l.details ? 'first_race_moved' from public.activity_log l where l.action = 'results.correct' and l.target_id = rc::text order by l.id desc limit 1),
    (select x.details->'xp_lines' @> fr from public.results x where x.event_id = ra and x.user_id = a3 and x.state = 'published'),
    (select g.xp = (select sum(x.xp_earned) from public.results x where x.user_id = a3 and x.state = 'published') from public.athlete_progression g where g.user_id = a3),
    (select g.events_completed from public.athlete_progression g where g.user_id = a3),
    (select g.xp from public.athlete_progression g where g.user_id = a7),
    (select g.events_completed from public.athlete_progression g where g.user_id = a7)));

  -- ══ B. Risultato di un account eliminato. Gara eg: una partenza, 6 arrivati, pubblicata; poi g3 (3°) elimina l'account.
  insert into public.events (title, discipline, starts_at, status, signup_mode, capacity) values ('Prova 48 · account eliminato', 'run', now() - interval '2 days', 'published', 'choose_league', 30) returning id into eg;
  insert into public.event_waves (event_id, number, leagues, published_at) values (eg, 1, array['collina'], now()) returning id into wg;
  insert into public.registrations (event_id, user_id, status, league_snapshot, wave_id) select eg, u, 'confirmed', 'collina', wg from unnest(array[g1, g2, g3, g4, g5, g6]) u;
  perform public.admin_save_results(eg, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
    from unnest(array[g1, g2, g3, g4, g5, g6], array[1, 2, 3, 4, 5, 6]) as t(u, p)));
  n := public.admin_publish_results(eg, false);
  perform set_config('request.jwt.claims', json_build_object('sub', g3, 'role', 'authenticated')::text, true);
  perform public.delete_my_account();
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  -- Il pannello: 6 righe, una senza nome, l'ultima della partenza, con il posto e il rating che aveva.
  o := o || jsonb_build_object('10_B_pannello_riga_senza_nome', (select jsonb_build_array(count(*), count(*) filter (where q.user_id is null),
      max(q.status) filter (where q.user_id is null), max(q.entered_place) filter (where q.user_id is null), max(q.place) filter (where q.user_id is null),
      max(q.rating_before) filter (where q.user_id is null), bool_and(q.published),
      bool_and(q.username is null and q.bib_number is null and q.start_league is null and q.registration_status is null and q.wave_number = 1) filter (where q.user_id is null),
      bool_and(q.rating_after is not null and q.xp > 0 and jsonb_array_length(q.xp_lines) > 0) filter (where q.user_id is null),
      bool_and(q.ordinality = 6) filter (where q.user_id is null))
    from public.admin_results(eg, false) with ordinality q));
  -- Correzione che dà a g2 il 3° posto, quello dell'account eliminato: rifiutata, e non resta niente in anteprima.
  begin
    perform public.admin_save_correction(eg, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
      from unnest(array[g1, g2, g4, g5, g6], array[1, 3, 4, 5, 6]) as t(u, p)));
    esito := 'PERMESSO (male)';
  exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('11_B_correzione_con_il_suo_posto', jsonb_build_array(esito,
    (select count(*) from public.results x where x.event_id = eg and x.state = 'preview')));
  -- Caso normale: g1 e g2 si scambiano il posto, il 3° resta dell'account eliminato. Salvata e pubblicata.
  perform public.admin_save_correction(eg, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
    from unnest(array[g1, g2, g4, g5, g6], array[2, 1, 4, 5, 6]) as t(u, p)));
  select count(*) into xp0 from public.admin_correction_preview(eg);
  n := public.admin_publish_correction(eg, 'Prova 48');
  o := o || jsonb_build_object('12_B_correzione_normale', jsonb_build_array(xp0, n,
    (select l.details ? 'first_race_moved' from public.activity_log l where l.action = 'results.correct' and l.target_id = eg::text order by l.id desc limit 1)));
  -- Annullata la pubblicazione, la riga senza nome è in anteprima: il pannello la mostra ancora, com'era.
  n := public.admin_unpublish_results(eg);
  o := o || jsonb_build_object('13_B_annullata_riga_in_anteprima', (select jsonb_build_array(n, count(*), count(*) filter (where q.user_id is null),
      max(q.entered_place) filter (where q.user_id is null), max(q.place) filter (where q.user_id is null),
      max(q.rating_before) filter (where q.user_id is null), bool_or(q.published))
    from public.admin_results(eg, false) q));
  -- Salvare i risultati dando a g2 il 3° posto: rifiutato, e l'anteprima di prima resta.
  begin
    perform public.admin_save_results(eg, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
      from unnest(array[g1, g2, g4, g5, g6], array[1, 3, 4, 5, 6]) as t(u, p)));
    esito := 'PERMESSO (male)';
  exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('14_B_risultati_con_il_suo_posto', jsonb_build_array(esito,
    (select count(*) from public.results x where x.event_id = eg and x.state = 'preview')));
  -- Caso normale: i posti 1, 2, 4, 5, 6 si salvano e si pubblicano; la riga senza nome torna pubblicata.
  perform public.admin_save_results(eg, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
    from unnest(array[g1, g2, g4, g5, g6], array[1, 2, 4, 5, 6]) as t(u, p)));
  select count(*) || ' in anteprima, ' || count(*) filter (where x.user_id is null) || ' senza nome' into esito
    from public.results x where x.event_id = eg and x.state = 'preview';
  n := public.admin_publish_results(eg, false);
  o := o || jsonb_build_object('15_B_risultati_normali', (select jsonb_build_array(esito, n, count(*), count(*) filter (where q.user_id is null), bool_and(q.published))
    from public.admin_results(eg, false) q));

  -- Due partenze (gara eh): h2, 2° della partenza 1, elimina l'account. Il 2° posto della partenza 2 resta di h5; nella
  -- partenza 1 non si può più dare.
  insert into public.events (title, discipline, starts_at, status, signup_mode, capacity) values ('Prova 48 · due partenze', 'run', now() - interval '2 days', 'published', 'choose_league', 30) returning id into eh;
  insert into public.event_waves (event_id, number, leagues, published_at) values (eh, 1, array['collina'], now()) returning id into wh1;
  insert into public.event_waves (event_id, number, leagues, published_at) values (eh, 2, array['passo'], now()) returning id into wh2;
  insert into public.registrations (event_id, user_id, status, league_snapshot, wave_id) select eh, u, 'confirmed', 'collina', wh1 from unnest(array[h1, h2, h3]) u;
  insert into public.registrations (event_id, user_id, status, league_snapshot, wave_id) select eh, u, 'confirmed', 'passo', wh2 from unnest(array[h4, h5, h6]) u;
  perform public.admin_save_results(eh, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
    from unnest(array[h1, h2, h3, h4, h5, h6], array[1, 2, 3, 1, 2, 3]) as t(u, p)));
  n := public.admin_publish_results(eh, false);
  perform set_config('request.jwt.claims', json_build_object('sub', h2, 'role', 'authenticated')::text, true);
  perform public.delete_my_account();
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin
    perform public.admin_save_correction(eh, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
      from unnest(array[h1, h3, h4, h5, h6], array[1, 3, 1, 2, 3]) as t(u, p)));
    perform public.admin_discard_correction(eh);
    esito := 'salvata';
  exception when others then esito := sqlerrm; end;
  begin
    perform public.admin_save_correction(eh, (select jsonb_agg(jsonb_build_object('user_id', t.u, 'status', 'finished', 'place', t.p))
      from unnest(array[h1, h3, h4, h5, h6], array[1, 2, 1, 2, 3]) as t(u, p)));
    esito2 := 'PERMESSO (male)';
  exception when others then esito2 := sqlerrm; end;
  o := o || jsonb_build_object('16_B_due_partenze', jsonb_build_array(esito, esito2,
    (select max(q.wave_number) from public.admin_results(eh, false) q where q.user_id is null)));

  -- ══ C. Logo di un club sospeso o chiuso. k1 ha un logo, k2 no.
  insert into public.clubs (name, city_id) values ('Prova 48 Club', 'it-padova') returning id into k1;
  insert into public.clubs (name, city_id) values ('Prova 48 Senza Logo', 'it-padova') returning id into k2;
  lp := k1::text || '/logo.png';
  update public.clubs set logo_path = lp where id = k1;
  j := public.admin_club_detail(k1);
  o := o || jsonb_build_object('20_C_club_attivo', jsonb_build_array(j->>'logo_path' = lp, (select count(*) from public.club_logos() c where c.club_id = k1)));
  perform public.admin_set_club_status(k1, 'hidden', 'Prova 48');
  j := public.admin_club_detail(k1);
  o := o || jsonb_build_object('21_C_club_sospeso', jsonb_build_array(j->>'status', j->>'logo_path' = lp, (select count(*) from public.club_logos() c where c.club_id = k1)));
  perform public.admin_set_club_status(k1, 'closed', 'Prova 48');
  j := public.admin_club_detail(k1);
  o := o || jsonb_build_object('22_C_club_chiuso', jsonb_build_array(j->>'status', j->>'logo_path' = lp, (select count(*) from public.club_logos() c where c.club_id = k1)));
  -- L'admin toglie il logo del club chiuso (la funzione del blocco 39 lo permetteva già: mancava solo il pulsante).
  perform public.admin_remove_club_logo(k1, 'Prova 48');
  j := public.admin_club_detail(k1);
  o := o || jsonb_build_object('23_C_logo_tolto_da_chiuso', jsonb_build_array(j ? 'logo_path', j->'logo_path', (select c.logo_path is null from public.clubs c where c.id = k1)));
  -- Caso normale: un club attivo senza logo ha la chiave vuota e tutte le chiavi di sempre.
  j := public.admin_club_detail(k2);
  o := o || jsonb_build_object('24_C_club_senza_logo_e_chiavi_di_sempre', jsonb_build_array(j ? 'logo_path', j->'logo_path',
    j ?& array['id', 'name', 'slug', 'color', 'sport', 'entry_mode', 'status', 'city', 'created_at', 'created_by', 'instagram_url', 'strava_url',
      'whatsapp_url', 'min_members', 'finish_points', 'pending_requests', 'members', 'scores', 'posts', 'reports'],
    (select count(*) from jsonb_object_keys(j))));
  -- Solo un admin: un atleta riceve «forbidden».
  perform set_config('request.jwt.claims', json_build_object('sub', a2, 'role', 'authenticated')::text, true);
  begin j := public.admin_club_detail(k1); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  begin perform public.admin_results(eg, false); esito2 := 'PERMESSO (male)'; exception when others then esito2 := sqlerrm; end;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('25_solo_admin', jsonb_build_array(esito, esito2));

  -- ══ Permessi delle funzioni toccate e gara pilota.
  o := o || jsonb_build_object(
    '30_funzioni_non_per_anon', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('admin_publish_correction', 'admin_results', 'admin_save_results', 'admin_save_correction', 'admin_club_detail')
      and has_function_privilege('anon', p.oid, 'execute')),
    '31_funzioni_per_il_pannello', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('admin_publish_correction', 'admin_results', 'admin_save_results', 'admin_save_correction', 'admin_club_detail')
      and has_function_privilege('authenticated', p.oid, 'execute')),
    '32_security_definer_e_search_path', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('admin_publish_correction', 'admin_results', 'admin_save_results', 'admin_save_correction', 'admin_club_detail')
      and p.prosecdef and p.proconfig @> array['search_path=public']),
    '33_una_sola_versione_per_funzione', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('admin_publish_correction', 'admin_results', 'admin_save_results', 'admin_save_correction', 'admin_club_detail')),
    '34_pilota_pubblicata_con_le_conferme_chiuse', (select e.status = 'published' and not e.signup_open from public.events e where e.id = pilota),
    '35_pilota_intatta', (select md5(to_jsonb(e)::text) = pil0 from public.events e where e.id = pilota)
      and (select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) from public.registrations r where r.event_id = pilota) = pilr0
      and (select count(*) from public.notifications where event_id = pilota) = piln0
      and (select count(*) from public.results where event_id = pilota) = pilx0);

  raise exception 'ESITO %', o;
end $$;

-- ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI
--  00_atleti_con_gare_finite_senza_il_100        0     (dati veri; se è più di 0: quegli atleti hanno già perso il +100 con
--                                                       una correzione di prima; il blocco non lo ridà: dirlo a Giovanni)
--  00_risultati_senza_nome                       0     (dati veri; se è più di 0 il pannello ora li mostra come righe
--                                                       «Account eliminato»)
--  00_club_non_attivi_con_logo                   0     (dati veri; se è più di 0 ora il pannello mostra «Togli il logo»)
--  01_A_prima                                    [true, false, false, true]   (il +100 è nella gara A; XP = somma delle gare)
--  02_A_il_100_passa_alla_gara_dopo              [false, true, false, 100, true, 0]
--                                                      (prima del blocco 48: [false, false, false, 0, false, 0], cioè gare
--                                                       finite e nessun +100)
--  03_A_totale_e_tappa                           [true, true, 2, true]   (XP = somma delle gare; persi solo gli altri XP
--                                                       della gara A; 2 gare finite; Tappa ricalcolata dagli XP)
--  04_A_gare_dopo                                [0, 0, true, 1, true]   (la gara B parte da 0 XP e 0 gare finite; la gara C
--                                                       dagli XP della gara B con il +100, e da 1 gara finita)
--  05_A_registro                                 1
--  06_A_chi_resta_arrivato                       [true, false, true, 3]   (come prima)
--  07_A_correggere_la_gara_dopo_non_lo_toglie    {"prova48_a1": true, "prova48_a2": false}
--  08_A_senza_gara_finita_dopo                   [false, true, true, 2, 0, 0]   (come prima: niente spostato; a7 non ha più
--                                                       gare finite e torna a 0 XP)
--  10_B_pannello_riga_senza_nome                 [6, 1, "finished", 3, 3, 360, true, true, true, true]
--                                                      (prima del blocco 48: 5 righe, nessuna senza nome)
--  11_B_correzione_con_il_suo_posto              ["place_taken_by_deleted", 0]   (prima del blocco 48: salvata)
--  12_B_correzione_normale                       [5, 5, false]
--  13_B_annullata_riga_in_anteprima              [6, 6, 1, 3, 3, 360, false]
--  14_B_risultati_con_il_suo_posto               ["place_taken_by_deleted", 6]   (prima del blocco 48: salvati)
--  15_B_risultati_normali                        ["6 in anteprima, 1 senza nome", 6, 6, 1, true]
--  16_B_due_partenze                             ["salvata", "place_taken_by_deleted", 1]
--  20_C_club_attivo                              [true, 1]
--  21_C_club_sospeso                             ["hidden", true, 0]   (prima del blocco 48 la chiave non c'era: null)
--  22_C_club_chiuso                              ["closed", true, 0]
--  23_C_logo_tolto_da_chiuso                     [true, null, true]
--  24_C_club_senza_logo_e_chiavi_di_sempre       [true, null, true, 21]
--  25_solo_admin                                 ["forbidden", "forbidden"]
--  30_funzioni_non_per_anon                      0
--  31_funzioni_per_il_pannello                   5
--  32_security_definer_e_search_path             5
--  33_una_sola_versione_per_funzione             5     (nessuna firma nuova accanto a quelle di prima)
--  34_pilota_pubblicata_con_le_conferme_chiuse   true
--  35_pilota_intatta                             true
