-- PROVA A SECCO del blocco 55 (Sfide tra atleti). Si esegue in coda al blocco 55 senza il suo «commit» finale, nella
-- stessa transazione. Atleti, gare, risultati e sfide finti («prova55…»); alla fine un errore apposta annulla ogni cosa,
-- blocco 55 compreso («ESITO {...}»). Le funzioni sono chiamate con il ruolo «authenticated» (come dall'app e dal
-- pannello: così si provano anche i permessi); i dati finti, gli spostamenti nel tempo e le letture di controllo con il
-- ruolo «postgres». Le sfide si accendono solo dentro la prova: l'annullamento finale le rispegne.
-- Il tempo: dentro una transazione now() non cambia. Per «arrivare» al giorno della sfida la prova sposta l'ora del via
-- direttamente nella tabella, e il lavoro automatico si chiama a mano.
-- Da non eseguire il primo giorno del mese tra mezzanotte e le 00:35 (ora italiana): alcune sfide finte cadrebbero nel
-- mese prima. Il promemoria del giorno prima parte solo dalle 18: il numero atteso dipende dall'ora, e la prova lo scrive
-- accanto a quello vero (31). Valori attesi in fondo.
do $$
declare
  adm uuid; jadm text; pilota uuid := '431dd231-6d5a-4d22-99e7-b68c03f0eb5f'; pil0 text; pilr0 text; piln0 integer; pilx0 integer;
  -- a crea le sfide (Passo 400, una gara PEAQ); b, c, d, e, f hanno una gara PEAQ (e ha già 2 sfide con rating in questo
  -- mese, c ha già avuto gli XP di 2 sfide); p non ha gare PEAQ (180 XP: con una sfida passa alla Tappa 2); g ha il profilo
  -- non pubblico e nessuna gara; h è bloccato da a; s è sospeso; n non ha il pettorale; x è di Milano; y è di Padova con un
  -- rating vicino a quello di a e nessuna gara; k crea una sfida e poi elimina l'account; u1, u2, u3 (senza pettorale)
  -- perdono sempre con e nelle sue sfide finte (avviso del pannello).
  ua uuid := gen_random_uuid(); ub uuid := gen_random_uuid(); uc uuid := gen_random_uuid(); ud uuid := gen_random_uuid();
  ue uuid := gen_random_uuid(); uf uuid := gen_random_uuid(); up uuid := gen_random_uuid(); ug uuid := gen_random_uuid();
  uh uuid := gen_random_uuid(); us uuid := gen_random_uuid(); un uuid := gen_random_uuid(); ux uuid := gen_random_uuid();
  uy uuid := gen_random_uuid(); uk uuid := gen_random_uuid(); u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid();
  u3 uuid := gen_random_uuid();
  ja text := json_build_object('sub', ua, 'role', 'authenticated')::text; jb text := json_build_object('sub', ub, 'role', 'authenticated')::text;
  jc text := json_build_object('sub', uc, 'role', 'authenticated')::text; jd text := json_build_object('sub', ud, 'role', 'authenticated')::text;
  je text := json_build_object('sub', ue, 'role', 'authenticated')::text; jf text := json_build_object('sub', uf, 'role', 'authenticated')::text;
  jp text := json_build_object('sub', up, 'role', 'authenticated')::text; jg text := json_build_object('sub', ug, 'role', 'authenticated')::text;
  jh text := json_build_object('sub', uh, 'role', 'authenticated')::text; js text := json_build_object('sub', us, 'role', 'authenticated')::text;
  jx text := json_build_object('sub', ux, 'role', 'authenticated')::text; jy text := json_build_object('sub', uy, 'role', 'authenticated')::text;
  jk text := json_build_object('sub', uk, 'role', 'authenticated')::text;
  ids uuid[]; nomi_atleti text[];
  ev0 uuid; ev1 uuid;
  t0 timestamptz := now() - interval '31 minutes';
  tR timestamptz := date_trunc('minute', now()) + interval '4 days'; tX timestamptz := date_trunc('minute', now()) + interval '5 days';
  kR uuid; kF1 uuid; kR2 uuid; kX uuid; kM1 uuid; kE1 uuid; kN1 uuid; kQ uuid; kC4 uuid; kFR1 uuid; kFR2 uuid; kFR3 uuid;
  linkR text; linkR2 text; qrR jsonb; qrR2 jsonb; qrF1 jsonb;
  ok_checks jsonb := '{"day": true, "early": true, "place": true, "route": true, "texts": true}';
  msgR text := 'Due giri dell''argine, poi un caffè.'; routeR text := 'https://www.komoot.com/it-it/tour/3397426263';
  ordR jsonb; casi jsonb; caso jsonb; uu uuid; chi text;
  esito text; er jsonb; n1 integer; n2 integer; j jsonb; j2 jsonb; j3 jsonb; j4 jsonb; j5 jsonb; o jsonb := '{}'::jsonb;
  interni constant text[] := array['peaq_challenges_on', 'peaq_challenge_text', 'peaq_has_peaq_race', 'peaq_challenge_anchor',
    'peaq_challenge_month', 'peaq_challenge_actor', 'peaq_challenge_blocked', 'peaq_challenge_near', 'peaq_challenge_access',
    'peaq_challenge_code', 'peaq_challenge_candidates', 'peaq_challenge_check', 'peaq_challenge_notify', 'peaq_challenge_stake',
    'peaq_challenge_set_order', 'peaq_challenge_apply', 'peaq_challenge_alerts', 'peaq_cron_challenges', 'peaq_challenge_creator_gone'];
  perapp constant text[] := array['my_challenge_status', 'create_challenge', 'update_challenge', 'cancel_challenge',
    'challenge_invite_candidates', 'invite_to_challenge', 'challenge_detail', 'accept_challenge', 'leave_challenge',
    'challenge_check_in', 'challenge_undo_check_in', 'challenge_write_order', 'confirm_challenge_order', 'dispute_challenge_order',
    'my_challenges', 'open_challenges', 'my_challenge_notices', 'report_challenge', 'hide_challenge',
    'admin_challenges', 'admin_challenge_detail', 'admin_approve_challenge', 'admin_reject_challenge', 'admin_cancel_challenge',
    'admin_resolve_challenge', 'admin_challenge_alerts'];
  ricreate constant text[] := array['my_notifications', 'peaq_stage_notice', 'admin_attention', 'peaq_correction_plan',
    'admin_unpublish_results', 'admin_results_history'];
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  if adm is null then raise exception 'manca l''admin giometto'; end if;
  jadm := json_build_object('sub', adm, 'role', 'authenticated')::text;
  if exists (select 1 from public.athlete_profiles ap where ap.bib_number between 9551 and 9563) then
    raise exception 'i pettorali da 9551 a 9563 sono già usati: cambiare i numeri della prova';
  end if;
  select md5(to_jsonb(e)::text) into pil0 from public.events e where e.id = pilota;
  select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) into pilr0 from public.registrations r where r.event_id = pilota;
  select count(*) into piln0 from public.notifications where event_id = pilota;
  select count(*) into pilx0 from public.results where event_id = pilota;
  perform set_config('request.jwt.claims', jadm, true);

  -- ══ 0. Dati finti: atleti (corsa), due gare PEAQ con i risultati pubblicati e tre sfide con rating già fatte da e.
  ids := array[ua, ub, uc, ud, ue, uf, up, ug, uh, us, un, ux, uy, uk, u1, u2, u3];
  nomi_atleti := array['a', 'b', 'c', 'd', 'e', 'f', 'p', 'g', 'h', 's', 'n', 'x', 'y', 'k', 'u1', 'u2', 'u3'];
  insert into auth.users (id, email) select t.u, 'prova55-' || t.nm || '@peaq.invalid' from unnest(ids, nomi_atleti) as t(u, nm);
  insert into public.athlete_profiles (user_id, username, city_id, discipline, bib_number, onboarding_completed_at)
    select t.u, 'prova55_' || t.nm, case when t.nm = 'x' then 'it-milano' else 'it-padova' end, 'run', t.pett, now() - interval '90 days'
    from unnest(ids, nomi_atleti,
      array[9551, 9552, 9553, 9554, 9555, 9556, 9557, 9558, 9559, 9560, null, 9561, 9562, 9563, null, null, null]::integer[]) as t(u, nm, pett);
  insert into public.athlete_progression (user_id) select t.u from unnest(ids) as t(u) on conflict do nothing;
  update public.athlete_progression set xp = 180 where user_id = up;
  insert into public.athlete_ratings (user_id, discipline, rating, league, start_rating, rated_races, protection_left)
    select t.u, 'run', t.rt, public.peaq_league_for(t.rt, public.peaq_rules()), t.st, t.races, t.prot
    from unnest(array[ua, ub, uc, ud, ue, uf, up, ug, ux, uy],
      array[400, 345, 420, 352, 450, 348, 380, 380, 400, 430], array[400, 345, 420, 450, 450, 300, 380, 380, 400, 430],
      array[2, 1, 3, 4, 3, 2, 0, 0, 1, 0], array[0, 0, 2, 0, 0, 0, 0, 0, 0, 0]) as t(u, rt, st, races, prot);
  insert into public.athlete_settings (user_id, public_profile) values (ug, false) on conflict (user_id) do update set public_profile = false;
  insert into public.follows (follower_id, followed_id) select ua, t.u from unnest(array[ub, uc, ud, ue, uf, ug, uh, us, un]) as t(u);
  insert into public.follows (follower_id, followed_id) values (ub, uc), (uk, ub);
  insert into public.athlete_blocks (blocker_id, blocked_id) values (ua, uh);
  insert into public.account_suspensions (user_id, reason, suspended_by) values (us, 'Prova 55', adm);
  -- La gara di 20 giorni fa (a, b, c, d, f) e quella di 60 giorni fa (e): il rating dopo l'ultima gara PEAQ.
  insert into public.events (title, discipline, starts_at, status, capacity, distance_m)
    values ('Prova 55 · gara', 'run', now() - interval '20 days', 'published', 30, 5000) returning id into ev1;
  insert into public.events (title, discipline, starts_at, status, capacity, distance_m)
    values ('Prova 55 · gara di due mesi fa', 'run', now() - interval '60 days', 'published', 30, 5000) returning id into ev0;
  insert into public.results (event_id, user_id, discipline, status, position_wave, state, published_at, rating_before, rating_after)
    select ev1, t.u, 'run', 'finished', t.pl, 'published', now() - interval '19 days', t.ra, t.ra
    from unnest(array[ua, ub, uc, ud, uf], array[1, 2, 3, 4, 5], array[400, 345, 420, 352, 300]) as t(u, pl, ra);
  insert into public.results (event_id, user_id, discipline, status, position_wave, state, published_at, rating_before, rating_after)
    values (ev0, ue, 'run', 'finished', 1, 'published', now() - interval '59 days', 420, 420);
  -- Una correzione della gara in corso per a (anteprima, versione 2): serve a peaq_correction_plan («gare dopo»).
  insert into public.results (event_id, user_id, discipline, status, position_wave, version, state)
    values (ev1, ua, 'run', 'finished', 1, 2, 'preview');
  -- Le sfide con rating già fatte da e: due in questo mese, una 40 giorni fa. u1, u2, u3 sempre dietro di lui; c (che conta
  -- per il rating solo da poco) arriva quinto nelle due di questo mese e prende i 50 XP.
  insert into public.challenges (creator_id, kind, title, city_id, meeting_place, distance_m, starts_at, places, center_rating,
      invite_code, status, approved_at, applied_at, rated, counted, rules_version)
    select ue, 'rated', 'Prova 55 · finta ' || t.n, 'it-padova', 'Argine, Padova', 5000, t.st, 6, 420,
      substr(md5(gen_random_uuid()::text), 1, 12), 'done', t.st - interval '3 days', t.ap, true, 4, (public.peaq_rules()->>'version')::int
    from unnest(array[1, 2, 3], array[t0, t0, t0 - interval '40 days'],
      array[now() - interval '20 minutes', now() - interval '10 minutes', t0 - interval '40 days' + interval '1 hour']) as t(n, st, ap);
  select cx.id into kFR1 from public.challenges cx where cx.title = 'Prova 55 · finta 1';
  select cx.id into kFR2 from public.challenges cx where cx.title = 'Prova 55 · finta 2';
  select cx.id into kFR3 from public.challenges cx where cx.title = 'Prova 55 · finta 3';
  insert into public.challenge_participants (challenge_id, user_id, status, via, responded_at, rules_accepted_at, checked_in_at,
      outcome, place, confirmed_at, counted, rated, capped, rating_before, rating_after, xp)
    select t.ch, t.u, 'accepted', case when t.u = ue then 'creator' else 'invite' end, cx.starts_at - interval '3 days',
      cx.starts_at - interval '3 days', cx.starts_at, 'finished', t.pl, cx.starts_at, t.cnt, t.cnt, false, t.rb, t.ra, 50
    from unnest(
      array[kFR1, kFR1, kFR1, kFR1, kFR1, kFR2, kFR2, kFR2, kFR2, kFR2, kFR3, kFR3, kFR3, kFR3],
      array[ue, u1, u2, u3, uc, ue, u1, u2, u3, uc, ue, u1, u2, u3],
      array[1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2, 3, 4],
      array[true, true, true, true, false, true, true, true, true, false, true, true, true, true],
      array[430, 300, 300, 300, null, 440, 295, 295, 295, null, 420, 305, 305, 305]::integer[],
      array[440, 295, 295, 295, null, 450, 290, 290, 290, null, 430, 300, 300, 300]::integer[]) as t(ch, u, pl, cnt, rb, ra)
    join public.challenges cx on cx.id = t.ch;
  o := o || jsonb_build_object('00_dati_finti', jsonb_build_array(
    (select count(*) from public.athlete_profiles ap where ap.username like 'prova55\_%'),
    (select count(*) from public.challenges), (select count(*) from public.challenge_participants)));

  -- ══ 1. Spente: l'app non vede le sfide e nessuno le crea; il pannello e il lavoro automatico funzionano lo stesso.
  perform set_config('request.jwt.claims', ja, true); perform set_config('role', 'authenticated', true);
  j := public.my_challenge_status();
  er := '[]';
  begin perform public.create_challenge('friendly', 'Prova 55 · spenta', tR, 'Argine, Padova', 3000, 2, false, true);
    er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.my_challenges(); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', jadm, true);
  j2 := public.admin_challenges('to_review'); j3 := public.admin_challenge_alerts();
  perform set_config('role', 'postgres', true);
  n1 := public.peaq_cron_challenges();
  o := o || jsonb_build_object('01_spente', jsonb_build_array(j, er, j2, jsonb_array_length(j3), n1));
  -- Accese, solo dentro la prova (la riga di docs/sql/55, in testa).
  create or replace function public.peaq_challenges_on() returns boolean language sql stable security definer set search_path = public as $f$ select true $f$;

  -- ══ 2. Regole versione 5: per le gare uguali alla 4, più le sfide.
  o := o || jsonb_build_object('02_regole', (select jsonb_build_array(g.version, (select count(*) from public.game_rules g2 where g2.active),
      (g.rules - 'challenges') = (select g3.rules from public.game_rules g3 where g3.version = g.version - 1),
      g.rules->'challenges'->'k', g.rules->'challenges'->'min_counted', g.rules->'challenges'->'rated_per_month',
      g.rules->'challenges'->'band', g.rules->'challenges'->'xp_finished', g.rules->'challenges'->'xp_per_month',
      g.rules->'challenges'->'places', g.rules->'challenges'->'days_ahead')
    from public.game_rules g where g.active));

  -- ══ 3. Chi non può creare una sfida, e i controlli dei campi (un caso alla volta).
  casi := jsonb_build_array(
    jsonb_build_object('u', un, 'kind', 'friendly', 'title', 'Prova 55 · senza pettorale'),
    jsonb_build_object('u', us, 'kind', 'friendly', 'title', 'Prova 55 · sospeso'),
    jsonb_build_object('u', ua, 'kind', 'friendly', 'title', 'Prova 55 · senza regolamento', 'rules', false),
    jsonb_build_object('u', up, 'kind', 'rated', 'title', 'Prova 55 · senza gara PEAQ', 'places', 5),
    jsonb_build_object('u', ua, 'kind', 'friendly', 'title', 'Prova 55 · troppo presto', 'days', 1),
    jsonb_build_object('u', ua, 'kind', 'friendly', 'title', 'Prova 55 · troppo lontana', 'days', 100),
    jsonb_build_object('u', ua, 'kind', 'friendly', 'title', 'Corsa da stronzo'),
    jsonb_build_object('u', ua, 'kind', 'rated', 'title', 'Prova 55 · pochi posti', 'places', 4),
    jsonb_build_object('u', ua, 'kind', 'friendly', 'title', 'Prova 55 · percorso', 'route', 'https://www.strava.com/routes/123'),
    jsonb_build_object('u', ua, 'kind', 'friendly', 'title', 'Prova 55 · corta', 'distance', 500),
    jsonb_build_object('u', ua, 'kind', 'duel', 'title', 'Prova 55 · uno contro uno'),
    jsonb_build_object('u', uk, 'kind', 'friendly', 'title', 'Prova 55 · città senza rating', 'open', true),
    jsonb_build_object('u', ua, 'kind', 'friendly', 'title', 'ab'),
    jsonb_build_object('u', ua, 'kind', 'friendly', 'title', 'Prova 55 · giri', 'laps', 0));
  er := '[]';
  perform set_config('role', 'authenticated', true);
  for caso in select x.value from jsonb_array_elements(casi) x loop
    perform set_config('request.jwt.claims', json_build_object('sub', caso->>'u', 'role', 'authenticated')::text, true);
    begin
      perform public.create_challenge(caso->>'kind', caso->>'title', date_trunc('minute', now()) + make_interval(days => coalesce((caso->>'days')::int, 4)),
        'Argine, Padova', coalesce((caso->>'distance')::int, 3000), coalesce((caso->>'places')::int, 2), coalesce((caso->>'open')::boolean, false),
        coalesce((caso->>'rules')::boolean, true), null, caso->>'route', (caso->>'laps')::int);
      er := er || to_jsonb('riuscita (male)'::text);
    exception when others then er := er || to_jsonb(sqlerrm); end;
  end loop;
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated')::text, true);
  begin perform public.create_challenge('friendly', 'Prova 55 · senza accesso', tR, 'Argine, Padova', 3000, 2, false, true);
    er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  j := public.my_challenge_status();
  perform set_config('request.jwt.claims', js, true);
  j2 := public.my_challenges();
  begin perform public.open_challenges(); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  j3 := public.my_challenge_status();
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('03_chi_non_puo_creare', er,
    '04_senza_accesso_e_sospeso', jsonb_build_array(j, j2, j3->'can_create', j3->'on', (select count(*) from public.challenges cx where cx.status <> 'done')));

  -- ══ 4. Le sfide della prova. a: R (con rating, aperta alla città), F1 (amichevole), R2 (con rating); la quarta in
  -- programma no. b: X (sarà rifiutata) e M1. d: E1 (mai guardata). f: N1 (senza ordine d'arrivo). k: Q (poi se ne va).
  perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', ja, true);
  kR := public.create_challenge('rated', 'Prova 55 · sfida con rating', tR, 'Le Chiuse, Padova', 2370, 8, true, true, msgR, routeR, 2);
  kF1 := public.create_challenge('friendly', 'Prova 55 · amichevole', tR, 'Parco Iris, Padova', 5000, 2, false, true);
  kR2 := public.create_challenge('rated', 'Prova 55 · seconda con rating', tR, 'Prato della Valle, Padova', 4000, 5, false, true);
  begin perform public.create_challenge('friendly', 'Prova 55 · quarta', tR, 'Argine, Padova', 3000, 2, false, true);
    esito := 'riuscita (male)'; exception when others then esito := sqlerrm; end;
  perform set_config('request.jwt.claims', jb, true);
  kX := public.create_challenge('friendly', 'Prova 55 · da rifiutare', tX, 'Via Venezia, Padova', 5000, 4, false, true);
  kM1 := public.create_challenge('friendly', 'Prova 55 · domani', tX, 'Parco Treves, Padova', 5000, 3, false, true);
  perform set_config('request.jwt.claims', jd, true);
  kE1 := public.create_challenge('friendly', 'Prova 55 · mai guardata', tR, 'Argine, Padova', 3000, 2, false, true);
  perform set_config('request.jwt.claims', jf, true);
  kN1 := public.create_challenge('friendly', 'Prova 55 · senza ordine', tR, 'Argine, Padova', 3000, 2, false, true);
  perform set_config('request.jwt.claims', jk, true);
  kQ := public.create_challenge('friendly', 'Prova 55 · di chi se ne va', tR, 'Argine, Padova', 3000, 2, false, true);
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  select cx.invite_code into linkR from public.challenges cx where cx.id = kR;
  select cx.invite_code into linkR2 from public.challenges cx where cx.id = kR2;
  o := o || jsonb_build_object('05_creazione', jsonb_build_array(esito,
    (select jsonb_build_array(cx.kind, cx.status, cx.revision, cx.places, cx.open_city, cx.city_id, cx.center_rating, cx.distance_m, cx.laps,
        cx.route_url = routeR, cx.message, cx.invite_code ~ '^[0-9a-f]{12}$', cx.discipline) from public.challenges cx where cx.id = kR),
    (select count(*) from public.challenge_participants q where q.challenge_id = kR and q.user_id = ua and q.status = 'accepted'
      and q.via = 'creator' and q.rules_accepted_at is not null),
    (select count(*) from public.challenges cx where cx.status = 'pending'),
    (select count(*) from public.activity_log l where l.action = 'challenge.create' and l.target_type = 'challenge')));

  -- ══ 5. Il pannello: «Da guardare» e «Da sistemare». Solo per gli admin.
  perform set_config('role', 'authenticated', true);
  j := public.admin_challenges('to_review'); j2 := public.admin_attention()->'challenges';
  er := '[]';
  begin perform public.admin_challenges('tutte'); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', ja, true);
  begin perform public.admin_challenges('to_review'); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.admin_attention(); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  o := o || jsonb_build_object('06_pannello_da_guardare', jsonb_build_array(jsonb_array_length(j), j2->'to_review'->'n', j2->'disputed',
    j2->'reports', j2->'alerts', er));

  -- ══ 6. Inviti: chi segui (non chi è bloccato, sospeso o senza pettorale), anche prima dell'approvazione.
  j := public.challenge_invite_candidates(kR);
  n1 := public.invite_to_challenge(kR, array[ub, uc, ud, ue, uf, ug]);
  er := '[]';
  begin perform public.invite_to_challenge(kR, array[uh]); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.invite_to_challenge(kR, array[ux]); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  n2 := public.invite_to_challenge(kR, array[ub]);
  perform public.invite_to_challenge(kF1, array[ud, ub]);
  perform public.invite_to_challenge(kR2, array[ub, uc]);
  perform set_config('request.jwt.claims', jb, true);
  begin perform public.invite_to_challenge(kR, array[uc]); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.challenge_invite_candidates(kR); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform public.invite_to_challenge(kX, array[uc]);
  perform public.invite_to_challenge(kM1, array[uc]);
  perform set_config('request.jwt.claims', jk, true);
  perform public.invite_to_challenge(kQ, array[ub]);
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('07_inviti', jsonb_build_array(
    (select jsonb_agg(substr(x.value->>'username', 9) order by x.ordinality) from jsonb_array_elements(j) with ordinality x),
    (select jsonb_agg(distinct x.value->>'source') from jsonb_array_elements(j) x),
    n1, n2, er,
    (select count(*) from public.notifications nt where nt.challenge_id = kR and nt.kind = 'challenge_invite' and nt.actor_id = ua),
    (select count(*) from public.challenge_participants q where q.challenge_id = kR and q.status = 'invited' and q.via = 'invite')));

  -- ══ 7. La pagina della sfida: invitato, chi ha il link (anche in maiuscolo), bloccato, sconosciuto, chi l'ha creata.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jb, true); j := public.challenge_detail(kR);
  perform set_config('request.jwt.claims', jp, true); j2 := public.challenge_detail(kR, upper(linkR));
  er := '[]';
  perform set_config('request.jwt.claims', jh, true);
  begin perform public.challenge_detail(kR, linkR); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', jx, true);
  begin perform public.challenge_detail(kR); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.challenge_detail(kR, 'abcdefabcdef'); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', ja, true); j3 := public.challenge_detail(kR);
  o := o || jsonb_build_object('08_pagina_della_sfida', jsonb_build_array(
    j->>'access', j->>'status', j->'me'->>'status', j->'me'->'code', j->'me'->'counts', j->'invite_code', j->'revision',
    jsonb_array_length(j->'participants'), j->'stake'->'group', j->'stake'->'rated_now',
    j2->>'access', j2->'stake', er,
    j3->>'access', j3->>'invite_code' = linkR, j3->'revision', jsonb_array_length(j3->'participants'),
    j3->'rating_from', j3->'rating_to', j3->>'city', j3->>'discipline'));

  -- ══ 8. Accetta: il regolamento ogni volta, invitati e link; la sfida piena.
  perform set_config('request.jwt.claims', jb, true);
  er := '[]';
  begin perform public.accept_challenge(kR); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  j := '[]';
  foreach uu in array array[ub, uc, ud, ue, uf, ug] loop
    perform set_config('request.jwt.claims', json_build_object('sub', uu, 'role', 'authenticated')::text, true);
    j := j || jsonb_build_array(public.accept_challenge(kR, null, true)->'already');
  end loop;
  perform set_config('request.jwt.claims', jp, true);
  j := j || jsonb_build_array(public.accept_challenge(kR, linkR, true)->'already');
  perform set_config('request.jwt.claims', jb, true);
  j2 := public.accept_challenge(kR, null, true);
  perform set_config('request.jwt.claims', jx, true);
  begin perform public.accept_challenge(kR, linkR, true); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('09_accetta', jsonb_build_array(er, j, j2,
    (select count(*) from public.challenge_participants q where q.challenge_id = kR and q.status = 'accepted'),
    (select q.via from public.challenge_participants q where q.challenge_id = kR and q.user_id = up),
    (select count(*) from public.notifications nt where nt.challenge_id = kR and nt.kind = 'challenge_accepted' and nt.user_id = ua),
    (select count(*) from public.challenge_participants q where q.challenge_id = kR and q.status = 'accepted' and q.rules_accepted_at is not null)));

  -- ══ 9. Cambiare prima dell'approvazione: non meno posti di chi ha accettato; senza cambi resta com'è; solo chi l'ha creata.
  perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', ja, true);
  er := '[]';
  begin perform public.update_challenge(kR, 'rated', 'Prova 55 · sfida con rating', tR, 'Le Chiuse, Padova', 2370, 7, true, msgR, routeR, 2);
    er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  j := public.update_challenge(kR, 'rated', 'Prova 55 · sfida con rating', tR, 'Le Chiuse, Padova', 2370, 8, true, msgR, routeR, 2);
  perform set_config('request.jwt.claims', jb, true);
  begin perform public.update_challenge(kR, 'rated', 'Prova 55 · sfida con rating', tR, 'Le Chiuse, Padova', 2370, 8, true, msgR, routeR, 2);
    er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('10_cambia_senza_cambiare', jsonb_build_array(er, j,
    (select cx.revision from public.challenges cx where cx.id = kR),
    (select count(*) from public.notifications nt where nt.challenge_id = kR and nt.kind = 'challenge_updated')));

  -- ══ 10. Le altre sfide si riempiono (F1 piena con d; in R2 p e y entrano con il link).
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jd, true); perform public.accept_challenge(kF1, null, true);
  perform set_config('request.jwt.claims', jb, true);
  begin perform public.accept_challenge(kF1, null, true); esito := 'riuscita (male)'; exception when others then esito := sqlerrm; end;
  perform public.accept_challenge(kR2, null, true); perform public.accept_challenge(kQ, null, true);
  perform set_config('request.jwt.claims', jc, true);
  perform public.accept_challenge(kR2, null, true); perform public.accept_challenge(kX, null, true); perform public.accept_challenge(kM1, null, true);
  perform set_config('request.jwt.claims', jp, true); perform public.accept_challenge(kR2, linkR2, true);
  perform set_config('request.jwt.claims', jy, true); perform public.accept_challenge(kR2, linkR2, true);
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('11_altre_sfide', jsonb_build_array(esito,
    (select jsonb_agg(jsonb_build_array(cx.title, (select count(*) from public.challenge_participants q where q.challenge_id = cx.id and q.status = 'accepted'))
       order by cx.title collate "C") from public.challenges cx where cx.id in (kF1, kR2, kX, kM1, kQ))));

  -- ══ 11. Rifiuto: il motivo lo vede solo chi l'ha creata; per gli altri la sfida è ancora «In attesa di PEAQ».
  perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', jadm, true);
  er := '[]';
  j := public.admin_reject_challenge(kX, 1, 'place', 'Ritrovo su una strada trafficata: scegli un parco.');
  begin perform public.admin_approve_challenge(kX, 1, ok_checks); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.admin_reject_challenge(kX, 1, 'meteo', 'Pioggia.'); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.admin_reject_challenge(kX, 1, 'place', '   '); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', jc, true);
  j2 := public.challenge_detail(kX);
  esito := (select x.value->>'status' from jsonb_array_elements(public.my_challenges()) x where x.value->>'id' = kX::text);
  perform set_config('request.jwt.claims', jb, true);
  j3 := public.challenge_detail(kX);
  o := o || jsonb_build_object('12_primo_rifiuto', jsonb_build_array(j, er, j2->>'status', j2->'last_rejection', esito,
    j3->>'status', j3->'rejections', j3->'last_rejection'->>'reason', j3->'last_rejection'->>'note'));
  -- Rimandata senza cambi (versione 2): PEAQ non può rifiutare la versione vecchia. Poi cambia il ritrovo: avviso a c.
  j := public.update_challenge(kX, 'friendly', 'Prova 55 · da rifiutare', tX, 'Via Venezia, Padova', 5000, 4, false);
  perform set_config('request.jwt.claims', jadm, true);
  er := '[]';
  begin perform public.admin_reject_challenge(kX, 1, 'time', 'Troppo presto: scegli dopo le 8.'); er := er || to_jsonb('riuscita (male)'::text);
  exception when others then er := er || to_jsonb(sqlerrm); end;
  j2 := public.admin_reject_challenge(kX, 2, 'time', 'Troppo presto: scegli dopo le 8.');
  perform set_config('request.jwt.claims', jb, true);
  j3 := public.update_challenge(kX, 'friendly', 'Prova 55 · da rifiutare', tX, 'Parco Europa, Padova', 5000, 4, false);
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('13_rimandata', jsonb_build_array(j, er, j2, j3,
    (select jsonb_build_array(cx.revision, cx.status, cx.rejections, cx.meeting_place) from public.challenges cx where cx.id = kX),
    (select jsonb_agg(nt.body) from public.notifications nt where nt.challenge_id = kX and nt.kind = 'challenge_updated' and nt.user_id = uc)));
  -- Terzo rifiuto: la sfida si annulla e non si cambia più. Ogni avviso di rifiuto porta il suo motivo.
  perform set_config('role', 'authenticated', true);
  j := public.admin_reject_challenge(kX, 3, 'other', 'Percorso non sicuro.');
  perform set_config('request.jwt.claims', jb, true);
  begin perform public.update_challenge(kX, 'friendly', 'Prova 55 · da rifiutare', tX, 'Parco Europa, Padova', 5000, 4, false);
    esito := 'riuscita (male)'; exception when others then esito := sqlerrm; end;
  j2 := (select jsonb_agg(m.reason order by m.body collate "C") from public.my_challenge_notices() m where m.challenge_id = kX and m.reason is not null);
  j3 := public.challenge_detail(kX);
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('14_terzo_rifiuto', jsonb_build_array(j, esito, j2, j3->>'status', j3->>'cancel_reason', j3->'rejections',
    j3->'last_rejection'->>'reason',
    (select jsonb_agg(nt.body) from public.notifications nt where nt.challenge_id = kX and nt.kind = 'challenge_cancelled'),
    (select count(*) from public.notifications nt where nt.challenge_id = kX and nt.kind = 'challenge_rejected' and nt.user_id = ub),
    (select count(*) from public.challenge_reviews rv where rv.challenge_id = kX and rv.decision = 'rejected')));

  -- ══ 12. Approvazione: i cinque controlli, la versione guardata, solo gli admin.
  perform set_config('role', 'authenticated', true);
  er := '[]';
  begin perform public.admin_approve_challenge(kR, 1, '{"day": true, "early": true}'::jsonb); er := er || to_jsonb('riuscita (male)'::text);
  exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.admin_approve_challenge(kR, 1, (ok_checks - 'texts') || '{"texts": false}'::jsonb); er := er || to_jsonb('riuscita (male)'::text);
  exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.admin_approve_challenge(kR, 2, ok_checks); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform public.admin_approve_challenge(kR, 1, ok_checks);
  begin perform public.admin_approve_challenge(kR, 1, ok_checks); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform public.admin_approve_challenge(kF1, 1, ok_checks);
  perform public.admin_approve_challenge(kR2, 1, ok_checks);
  perform public.admin_approve_challenge(kM1, 1, ok_checks);
  perform public.admin_approve_challenge(kN1, 1, ok_checks);
  perform set_config('request.jwt.claims', ja, true);
  begin perform public.admin_approve_challenge(kE1, 1, ok_checks); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('15_approvazione', jsonb_build_array(er,
    (select jsonb_agg(jsonb_build_array(cx.title, cx.status) order by cx.title collate "C") from public.challenges cx
      where cx.id in (kR, kF1, kR2, kM1, kN1, kE1)),
    (select count(*) from public.notifications nt where nt.challenge_id = kR and nt.kind = 'challenge_approved'),
    (select jsonb_agg(jsonb_build_array(rv.decision, rv.revision, rv.checks = ok_checks, rv.admin_id = adm)) from public.challenge_reviews rv
      where rv.challenge_id = kR)));

  -- ══ 13. Aperta alla città: y (Padova, 430) la vede in Eventi, la nasconde e la rivede; è piena; g rinuncia; y entra.
  perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', jy, true);
  j := public.open_challenges();
  perform public.hide_challenge(kR);
  j2 := public.open_challenges();
  perform public.hide_challenge(kR, false);
  j3 := public.open_challenges();
  er := '[]';
  begin perform public.accept_challenge(kR, null, true); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', jg, true); perform public.leave_challenge(kR);
  perform set_config('request.jwt.claims', jy, true);
  j4 := public.accept_challenge(kR, null, true);
  j5 := public.challenge_detail(kR);
  esito := jsonb_array_length(public.open_challenges())::text;
  o := o || jsonb_build_object('16_aperta_alla_citta', jsonb_build_array(
    (select jsonb_agg(jsonb_build_array(x.value->>'title', x.value->>'creator_username', x.value->'accepted', x.value->'places'))
      from jsonb_array_elements(j) x),
    j2, jsonb_array_length(j3), er, j4, j5->'me'->>'via', j5->>'access', esito));
  perform set_config('request.jwt.claims', jx, true);
  j := public.open_challenges();
  perform set_config('request.jwt.claims', ja, true);
  er := '[]';
  begin perform public.hide_challenge(kR); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.leave_challenge(kR); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('17_altri_casi_della_citta', jsonb_build_array(j, er,
    (select q.status from public.challenge_participants q where q.challenge_id = kR and q.user_id = ug),
    (select count(*) from public.notifications nt where nt.challenge_id = kR and nt.kind = 'challenge_left' and nt.user_id = ua and nt.actor_id = ug),
    (select count(*) from public.content_hides h where h.target_type = 'challenge')));

  -- ══ 14. k elimina l'account: la sua sfida in programma si annulla e b riceve l'avviso.
  perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', jk, true);
  begin perform public.delete_my_account(); esito := 'eliminato'; exception when others then esito := sqlerrm; end;
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('18_chi_ha_creato_elimina_l_account', jsonb_build_array(esito,
    (select jsonb_build_array(cx.status, cx.cancel_reason, cx.creator_id is null, cx.cancelled_at = now()) from public.challenges cx where cx.id = kQ),
    (select jsonb_agg(jsonb_build_array(substr(ap.username, 9), nt.body, nt.actor_id)) from public.notifications nt
      join public.athlete_profiles ap on ap.user_id = nt.user_id where nt.challenge_id = kQ and nt.kind = 'challenge_cancelled'),
    (select count(*) from public.challenge_participants q where q.challenge_id = kQ)));

  -- ══ 15. Prima della sfida la gara di 20 giorni fa si può ancora annullare (prova e torna indietro) e non ha «gare dopo».
  perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', jadm, true);
  begin n1 := public.admin_unpublish_results(ev1); raise exception 'ROLLBACK_OK %', n1; exception when others then esito := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  begin select to_jsonb(cp.later) into j from public.peaq_correction_plan(ev1) cp where cp.user_id = ua;
  exception when others then j := to_jsonb(sqlerrm); end;
  o := o || jsonb_build_object('19_la_gara_prima_della_sfida', jsonb_build_array(esito, j));

  -- ══ 16. Il giorno della sfida R (si sposta il via): check-in non ancora aperto; «In palio per te»; check-in.
  update public.challenges set starts_at = now() + interval '2 hours' where id = kR;
  select jsonb_object_agg(substr(ap.username, 9), q.id) into qrR from public.challenge_participants q
    join public.athlete_profiles ap on ap.user_id = q.user_id where q.challenge_id = kR;
  select jsonb_object_agg(substr(ap.username, 9), q.id) into qrF1 from public.challenge_participants q
    join public.athlete_profiles ap on ap.user_id = q.user_id where q.challenge_id = kF1;
  perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', ja, true);
  er := '[]';
  begin perform public.challenge_check_in(kR, qrR->>'a'); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true);
  update public.challenges set starts_at = now() - interval '1 minute' where id = kR;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jb, true); j := public.challenge_detail(kR);
  perform set_config('request.jwt.claims', je, true); j2 := public.challenge_detail(kR);
  perform set_config('request.jwt.claims', jp, true); j3 := public.challenge_detail(kR);
  perform set_config('request.jwt.claims', jg, true); j4 := public.challenge_detail(kR);
  o := o || jsonb_build_object('20_in_palio_per_te', jsonb_build_array(
    jsonb_build_array(j->'stake'->'counts', j->'stake'->'capped', j->'stake'->'group', j->'stake'->'rated_now',
      (select jsonb_agg((x.value->>'delta')::int order by (x.value->>'place')::int) from jsonb_array_elements(j->'stake'->'places') x)),
    j->'me'->>'code' = qrR->>'b', j->'counting', j->'accepted',
    j2->'stake', j3->'stake', j4->'me'->>'status', j4->'me'->'code', er));
  perform set_config('request.jwt.claims', ja, true);
  j := '[]';
  foreach chi in array array['a', 'b', 'c', 'd', 'e', 'f', 'p'] loop
    j := j || jsonb_build_array(public.challenge_check_in(kR, qrR->>chi)->'already');
  end loop;
  j2 := public.challenge_check_in(kR, upper(qrR->>'b'));
  er := '[]';
  begin perform public.challenge_check_in(kR, 'abc'); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.challenge_check_in(kR, gen_random_uuid()::text); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.challenge_check_in(kR, qrF1->>'a'); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.challenge_check_in(kR, qrR->>'g'); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform public.challenge_undo_check_in(kR, up);
  begin perform public.challenge_undo_check_in(kR, up); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  j3 := public.challenge_check_in(kR, qrR->>'p');
  perform set_config('request.jwt.claims', jb, true);
  begin perform public.challenge_check_in(kR, qrR->>'c'); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', jd, true);
  begin perform public.challenge_check_in(kE1, qrR->>'d'); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true);
  update public.challenges set starts_at = t0 where id = kR;
  perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', ja, true);
  begin perform public.challenge_check_in(kR, qrR->>'y'); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('21_check_in', jsonb_build_array(j, j2->>'username', j2->'bib_number', j2->'already', er, j3->'already',
    (select count(*) from public.challenge_participants q where q.challenge_id = kR and q.checked_in_at is not null),
    (select count(*) from public.activity_log l where l.action = 'challenge.check_in' and l.target_id = kR::text)));

  -- ══ 17. L'ordine d'arrivo (chi l'ha creata, dopo il via, tutti e solo quelli con il check-in, posti da 1 senza pari merito).
  ordR := jsonb_build_array(
    jsonb_build_object('user_id', uf, 'outcome', 'finished', 'place', 1), jsonb_build_object('user_id', ub, 'outcome', 'finished', 'place', 2),
    jsonb_build_object('user_id', uc, 'outcome', 'finished', 'place', 3), jsonb_build_object('user_id', ua, 'outcome', 'finished', 'place', 4),
    jsonb_build_object('user_id', up, 'outcome', 'finished', 'place', 5), jsonb_build_object('user_id', ud, 'outcome', 'finished', 'place', 6),
    jsonb_build_object('user_id', ue, 'outcome', 'dnf'));
  perform set_config('role', 'authenticated', true);
  er := '[]';
  perform set_config('request.jwt.claims', jb, true);
  begin perform public.challenge_write_order(kR, ordR); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', ja, true);
  begin perform public.challenge_write_order(kR, '[]'::jsonb); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.challenge_write_order(kR, ordR || jsonb_build_array(jsonb_build_object('user_id', ua, 'outcome', 'dns')));
    er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.challenge_write_order(kR, (select jsonb_agg(x.value) from jsonb_array_elements(ordR) x where x.value->>'user_id' <> up::text));
    er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.challenge_write_order(kR, ordR || jsonb_build_array(jsonb_build_object('user_id', uy, 'outcome', 'dns')));
    er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.challenge_write_order(kR, jsonb_set(ordR, '{1,place}', '1'));
    er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.challenge_write_order(kR, (select jsonb_agg(case when x.value->>'user_id' = ua::text
        then jsonb_build_object('user_id', ua, 'outcome', 'finished', 'place', 1)
        else jsonb_build_object('user_id', x.value->'user_id', 'outcome', 'dns') end) from jsonb_array_elements(ordR) x));
    er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.challenge_write_order(kR, jsonb_set(ordR, '{6,outcome}', '"ritirato"'));
    er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  n1 := public.challenge_write_order(kR, ordR);
  n2 := public.challenge_write_order(kR, ordR);
  perform set_config('request.jwt.claims', jb, true); j := public.my_challenge_status();
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('22_ordine_d_arrivo', jsonb_build_array(er, n1, n2,
    (select jsonb_build_array(cx.status, (cx.confirm_until - now())::text, cx.order_at = now()) from public.challenges cx where cx.id = kR),
    (select jsonb_agg(substr(ap.username, 9) order by ap.username) from public.challenge_participants q
      join public.athlete_profiles ap on ap.user_id = q.user_id where q.challenge_id = kR and q.confirmed_at is not null),
    (select count(*) from public.notifications nt where nt.challenge_id = kR and nt.kind = 'challenge_order'),
    j->'to_confirm',
    (select jsonb_agg(l.details->'rewritten' order by l.id) from public.activity_log l where l.action = 'challenge.order' and l.target_id = kR::text)));

  -- ══ 18. Le conferme: quando tutti hanno confermato il risultato vale subito.
  perform set_config('role', 'authenticated', true);
  er := '[]';
  perform set_config('request.jwt.claims', ja, true);
  begin perform public.dispute_challenge_order(kR, 'place'); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', jy, true);
  begin perform public.confirm_challenge_order(kR); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.dispute_challenge_order(kR, 'meteo'); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.dispute_challenge_order(kR, 'missing', repeat('x', 301)); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', jh, true);
  begin perform public.dispute_challenge_order(kR, 'place'); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  j := '[]';
  foreach uu in array array[ub, uc, ud, ue, uf, up] loop
    perform set_config('request.jwt.claims', json_build_object('sub', uu, 'role', 'authenticated')::text, true);
    j := j || jsonb_build_array(public.confirm_challenge_order(kR)->'applied');
  end loop;
  perform set_config('request.jwt.claims', jb, true);
  begin perform public.confirm_challenge_order(kR); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('23_conferme', jsonb_build_array(er, j));

  -- ══ 19. Il risultato di R: 6 contano (p no: nessuna gara PEAQ), e ha già 2 sfide con rating nel mese (resta fermo).
  o := o || jsonb_build_object('24_risultato', (select jsonb_build_array(cx.status, cx.rated, cx.counted, cx.rules_version, cx.applied_at = now())
      from public.challenges cx where cx.id = kR));
  o := o || jsonb_build_object('25_partecipanti', (select jsonb_agg(jsonb_build_array(substr(ap.username, 9), q.outcome, q.place, q.counted, q.rated,
        q.capped, q.rating_before, q.rating_after, q.league_after, q.promoted, q.xp, q.details->'raw', q.details->'band') order by q.place nulls last, ap.username)
      from public.challenge_participants q join public.athlete_profiles ap on ap.user_id = q.user_id where q.challenge_id = kR and q.outcome is not null));
  o := o || jsonb_build_object('26_rating_dopo_la_sfida', (select jsonb_agg(jsonb_build_array(substr(ap.username, 9), ar.rating, ar.league,
        ar.protection_left, ar.rated_races) order by ap.username)
      from public.athlete_ratings ar join public.athlete_profiles ap on ap.user_id = ar.user_id
      where ar.user_id in (ua, ub, uc, ud, ue, uf, up) and ar.discipline = 'run'));
  o := o || jsonb_build_object('27_storico_xp_tappa_avvisi', jsonb_build_array(
    (select jsonb_agg(jsonb_build_array(substr(ap.username, 9), h.rating_before, h.rating_after) order by ap.username)
      from public.rating_history h join public.athlete_profiles ap on ap.user_id = h.user_id
      where h.challenge_id = kR and h.reason = 'challenge' and h.event_id is null),
    (select jsonb_agg(jsonb_build_array(substr(ap.username, 9), g.xp, g.level) order by ap.username)
      from public.athlete_progression g join public.athlete_profiles ap on ap.user_id = g.user_id where g.user_id in (ua, ub, uc, ud, ue, uf, up)),
    (select jsonb_agg(jsonb_build_array(nt.stage, nt.event_id, nt.xp_gained)) from public.notifications nt where nt.user_id = up and nt.kind = 'new_stage'),
    (select jsonb_agg(jsonb_build_array(rc.source, rc.kind, rc.stage)) from public.race_credits rc where rc.user_id = up),
    (select count(*) from public.notifications nt where nt.challenge_id = kR and nt.kind = 'challenge_result'),
    (select l.details from public.activity_log l where l.action = 'challenge.apply' and l.target_id = kR::text)));
  perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', jb, true);
  j := public.challenge_detail(kR);
  j2 := public.my_challenges();
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('28_la_sfida_vista_da_b', jsonb_build_array(
    (select jsonb_agg(substr(x.value->>'username', 9) order by x.ordinality) from jsonb_array_elements(j->'participants') with ordinality x),
    j->>'status', j->'rated', j->'counted', j->'stake', j->'me'->'rating_before', j->'me'->'rating_after', j->'me'->'xp', j->'me'->'confirmed',
    (select jsonb_build_array(x.value->>'status', x.value->'rating_after', x.value->'xp', x.value->'to_confirm') from jsonb_array_elements(j2) x
      where x.value->>'id' = kR::text)));

  -- ══ 20. Dopo la sfida la gara di 20 giorni fa non si annulla più (la sfida ha mosso il rating dei suoi atleti).
  perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', jadm, true);
  begin n1 := public.admin_unpublish_results(ev1); raise exception 'ROLLBACK_OK %', n1; exception when others then esito := sqlerrm; end;
  j := public.admin_results_history(ev1);
  perform set_config('role', 'postgres', true);
  begin select to_jsonb(cp.later) into j2 from public.peaq_correction_plan(ev1) cp where cp.user_id = ua;
  exception when others then j2 := to_jsonb(sqlerrm); end;
  o := o || jsonb_build_object('29_la_gara_dopo_la_sfida', jsonb_build_array(esito, j->'blocked_athletes', j->'blocking', j2));

  -- ══ 21. R2: solo 3 con una gara PEAQ, vale come amichevole; nessuno conferma in tempo e il lavoro automatico la chiude.
  -- Nello stesso giro: E1 mai guardata (scaduta), N1 approvata senza ordine dopo 48 ore, M1 domani (promemoria dalle 18).
  update public.challenges set starts_at = now() - interval '1 minute' where id = kR2;
  select jsonb_object_agg(substr(ap.username, 9), q.id) into qrR2 from public.challenge_participants q
    join public.athlete_profiles ap on ap.user_id = q.user_id where q.challenge_id = kR2;
  perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', ja, true);
  foreach chi in array array['a', 'b', 'c', 'p', 'y'] loop perform public.challenge_check_in(kR2, qrR2->>chi); end loop;
  n1 := public.challenge_write_order(kR2, jsonb_build_array(
    jsonb_build_object('user_id', ua, 'outcome', 'finished', 'place', 1), jsonb_build_object('user_id', ub, 'outcome', 'finished', 'place', 2),
    jsonb_build_object('user_id', uc, 'outcome', 'finished', 'place', 3), jsonb_build_object('user_id', up, 'outcome', 'finished', 'place', 4),
    jsonb_build_object('user_id', uy, 'outcome', 'dnf')));
  perform set_config('request.jwt.claims', jb, true);
  j := public.confirm_challenge_order(kR2);
  perform set_config('role', 'postgres', true);
  update public.challenges set confirm_until = now() - interval '1 second' where id = kR2;
  perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', jc, true);
  er := '[]';
  begin perform public.confirm_challenge_order(kR2); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.dispute_challenge_order(kR2, 'place'); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true);
  update public.challenges set starts_at = now() - interval '1 minute' where id = kE1;
  update public.challenges set starts_at = now() - interval '49 hours' where id = kN1;
  update public.challenges set starts_at = (((now() at time zone 'Europe/Rome')::date + 1) + time '12:00') at time zone 'Europe/Rome' where id = kM1;
  perform set_config('request.jwt.claims', '{}', true);
  n2 := public.peaq_cron_challenges();
  perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('30_seconda_sfida', jsonb_build_array(n1, j, er,
    (select jsonb_agg(jsonb_build_array(substr(ap.username, 9), q.outcome, q.place, q.counted, q.rated, q.xp) order by q.place nulls last, ap.username)
      from public.challenge_participants q join public.athlete_profiles ap on ap.user_id = q.user_id where q.challenge_id = kR2),
    (select jsonb_agg(ar.rating order by ap.username) from public.athlete_ratings ar join public.athlete_profiles ap on ap.user_id = ar.user_id
      where ar.user_id in (ua, ub, uc) and ar.discipline = 'run'),
    (select l.details->>'how' from public.activity_log l where l.action = 'challenge.apply' and l.target_id = kR2::text)));
  o := o || jsonb_build_object('31_lavoro_automatico', jsonb_build_array(n2,
    3 + case when extract(hour from now() at time zone 'Europe/Rome') >= 18 then 2 else 0 end,
    (select jsonb_agg(jsonb_build_array(cx.title, cx.status, cx.rated, cx.counted) order by cx.title collate "C") from public.challenges cx
      where cx.id in (kR2, kE1, kN1, kM1)),
    (select jsonb_agg(jsonb_build_array(substr(ap.username, 9), nt.body) order by ap.username) from public.notifications nt
      join public.athlete_profiles ap on ap.user_id = nt.user_id where nt.challenge_id in (kE1, kN1) and nt.kind = 'challenge_cancelled'),
    (select count(*) from public.notifications nt where nt.challenge_id = kM1 and nt.kind = 'challenge_reminder'),
    (select l.details from public.activity_log l where l.action = 'system.challenges'),
    (select cj.schedule || ' · ' || cj.command from cron.job cj where cj.jobname = 'peaq-sfide')));

  -- ══ 22. F1: d dice «Non è giusto», PEAQ riscrive l'ordine e decide. Un'amichevole non muove il rating.
  update public.challenges set starts_at = now() - interval '1 minute' where id = kF1;
  perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', ja, true);
  perform public.challenge_check_in(kF1, qrF1->>'a'); perform public.challenge_check_in(kF1, qrF1->>'d');
  n1 := public.challenge_write_order(kF1, jsonb_build_array(jsonb_build_object('user_id', ua, 'outcome', 'finished', 'place', 1),
    jsonb_build_object('user_id', ud, 'outcome', 'finished', 'place', 2)));
  perform set_config('request.jwt.claims', jd, true);
  perform public.dispute_challenge_order(kF1, 'place', 'Sono arrivato primo io.');
  er := '[]';
  begin perform public.confirm_challenge_order(kF1); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.admin_resolve_challenge(kF1); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', jadm, true);
  j := public.admin_attention()->'challenges';
  begin perform public.admin_resolve_challenge(kF1, null, repeat('x', 501)); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform public.admin_resolve_challenge(kF1, jsonb_build_array(jsonb_build_object('user_id', ud, 'outcome', 'finished', 'place', 1),
    jsonb_build_object('user_id', ua, 'outcome', 'finished', 'place', 2)), 'Visto il video: primo d.');
  begin perform public.admin_resolve_challenge(kF1); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('32_contestata_e_decisa_da_PEAQ', jsonb_build_array(n1, er, j->'disputed',
    (select jsonb_build_array(cx.status, cx.rated, cx.counted, cx.resolution_note) from public.challenges cx where cx.id = kF1),
    (select jsonb_agg(jsonb_build_array(substr(ap.username, 9), q.place, q.xp, q.dispute_reason, q.dispute_text) order by q.place)
      from public.challenge_participants q join public.athlete_profiles ap on ap.user_id = q.user_id where q.challenge_id = kF1 and q.outcome is not null),
    (select count(*) from public.notifications nt where nt.challenge_id = kF1 and nt.kind = 'challenge_disputed' and nt.user_id = ua),
    (select jsonb_agg(ar.rating order by ap.username) from public.athlete_ratings ar join public.athlete_profiles ap on ap.user_id = ar.user_id
      where ar.user_id in (ua, ud) and ar.discipline = 'run')));

  -- ══ 23. Annullate: da chi l'ha creata (C4) e da PEAQ (M1, con il motivo); una sfida finita non si annulla.
  perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', ja, true);
  kC4 := public.create_challenge('friendly', 'Prova 55 · annullata', tR, 'Argine, Padova', 3000, 2, false, true);
  perform public.invite_to_challenge(kC4, array[ub]);
  perform set_config('request.jwt.claims', jb, true); perform public.accept_challenge(kC4, null, true);
  perform set_config('request.jwt.claims', ja, true); perform public.cancel_challenge(kC4);
  er := '[]';
  begin perform public.cancel_challenge(kC4); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', jb, true);
  begin perform public.leave_challenge(kC4); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.cancel_challenge(kC4); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.accept_challenge(kC4, null, true); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', jadm, true);
  begin perform public.admin_cancel_challenge(kM1, '  '); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform public.admin_cancel_challenge(kM1, 'Prova: annullata da PEAQ.');
  begin perform public.admin_cancel_challenge(kR, 'Prova.'); er := er || to_jsonb('riuscita (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('33_annullate', jsonb_build_array(er,
    (select jsonb_agg(jsonb_build_array(cx.title, cx.status, cx.cancel_reason, cx.resolution_note) order by cx.title collate "C") from public.challenges cx
      where cx.id in (kC4, kM1)),
    (select jsonb_agg(jsonb_build_array(substr(ap.username, 9), nt.body) order by ap.username, nt.body) from public.notifications nt
      join public.athlete_profiles ap on ap.user_id = nt.user_id where nt.challenge_id in (kC4, kM1) and nt.kind = 'challenge_cancelled')));

  -- ══ 24. Segnalazioni: chi può aprire la sfida (non chi l'ha creata); una uguale ancora aperta non si ripete.
  perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', jy, true);
  er := '[]';
  begin perform public.report_challenge(kR, 'spam', 'Prova 55'); er := er || to_jsonb('ok'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.report_challenge(kR, 'spam'); er := er || to_jsonb('ok'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.report_challenge(kR, 'boh'); er := er || to_jsonb('ok (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.report_challenge(kR, 'other', repeat('x', 501)); er := er || to_jsonb('ok (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', ja, true);
  begin perform public.report_challenge(kR, 'spam'); er := er || to_jsonb('ok (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', jx, true);
  begin perform public.report_challenge(kR, 'spam'); er := er || to_jsonb('ok (male)'::text); exception when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', jadm, true);
  j := public.admin_attention()->'challenges';
  j2 := public.admin_challenge_detail(kR);
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('34_segnalazioni', jsonb_build_array(er, j->'reports', jsonb_array_length(j2->'reports'),
    j2->'reports'->0->>'reason', j2->'reports'->0->>'reporter', (select count(*) from public.content_reports cr2 where cr2.target_type = 'challenge')));

  -- ══ 25. Gli avvisi di a (anche da g, che ha il profilo non pubblico) e lo stato del mese.
  perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', ja, true);
  j := (select jsonb_agg(jsonb_build_array(m.kind, m.actor_username) order by m.kind) from public.my_notifications() m where m.actor_id = ug);
  j2 := public.my_challenge_status();
  j3 := public.my_challenges();
  perform set_config('request.jwt.claims', je, true); j4 := public.my_challenge_status();
  perform set_config('request.jwt.claims', jp, true); j5 := public.my_challenge_status();
  perform set_config('request.jwt.claims', jb, true);
  esito := jsonb_array_length(public.my_challenges())::text;
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('35_avvisi_e_stato_del_mese', jsonb_build_array(j,
    jsonb_build_array(j2->'rated_this_month', j2->'xp_this_month', j2->'open_created', j2->'to_confirm', j2->'invites', j2->'can_create', j2->'can_create_rated'),
    jsonb_array_length(j3), esito,
    jsonb_build_array(j4->'rated_this_month', j4->'xp_this_month'),
    jsonb_build_array(j5->'can_create', j5->'can_create_rated', j5->'rated_this_month', j5->'xp_this_month')));

  -- ══ 26. L'avviso del pannello (e ha battuto u1, u2, u3 tre volte ciascuno) e la scheda di una sfida.
  perform set_config('role', 'authenticated', true);
  j := public.admin_challenge_alerts();
  j2 := public.admin_challenge_detail(kR);
  j3 := jsonb_build_array(jsonb_array_length(public.admin_challenges('past')), jsonb_array_length(public.admin_challenges('all')),
    jsonb_array_length(public.admin_challenges('to_review')), jsonb_array_length(public.admin_challenges('results')),
    jsonb_array_length(public.admin_challenges('upcoming')));
  j4 := public.admin_attention()->'challenges';
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('36_avviso_del_pannello', jsonb_build_array(jsonb_array_length(j), j->0->>'username',
    (select jsonb_agg(jsonb_build_array(x.value->>'username', x.value->'wins')) from jsonb_array_elements(j->0->'opponents') x),
    j->0->'challenges', j->0->'gain', j4->'alerts'));
  o := o || jsonb_build_object('37_scheda_del_pannello', jsonb_build_array(j2->'creator'->'challenges', j2->'creator'->'peaq_races', j2->'alerts',
    jsonb_array_length(j2->'participants'), jsonb_array_length(j2->'reviews'), j2 ? 'invite_code', j2->>'status', j3));

  -- ══ 27. Permessi: l'app non legge le tabelle e non chiama le funzioni interne; senza accesso niente.
  er := '[]';
  perform set_config('request.jwt.claims', jb, true); perform set_config('role', 'authenticated', true);
  begin perform count(*) from public.challenges; er := er || to_jsonb('letta (male)'::text);
  exception when insufficient_privilege then er := er || to_jsonb('permesso negato'::text); when others then er := er || to_jsonb(sqlerrm); end;
  begin perform count(*) from public.challenge_participants; er := er || to_jsonb('letta (male)'::text);
  exception when insufficient_privilege then er := er || to_jsonb('permesso negato'::text); when others then er := er || to_jsonb(sqlerrm); end;
  begin perform count(*) from public.challenge_reviews; er := er || to_jsonb('letta (male)'::text);
  exception when insufficient_privilege then er := er || to_jsonb('permesso negato'::text); when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.peaq_challenge_apply(kR, 'admin'); er := er || to_jsonb('chiamata (male)'::text);
  exception when insufficient_privilege then er := er || to_jsonb('permesso negato'::text); when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.peaq_cron_challenges(); er := er || to_jsonb('chiamata (male)'::text);
  exception when insufficient_privilege then er := er || to_jsonb('permesso negato'::text); when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true); perform set_config('role', 'anon', true);
  begin perform count(*) from public.challenges; er := er || to_jsonb('letta (male)'::text);
  exception when insufficient_privilege then er := er || to_jsonb('permesso negato'::text); when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.my_challenge_status(); er := er || to_jsonb('chiamata (male)'::text);
  exception when insufficient_privilege then er := er || to_jsonb('permesso negato'::text); when others then er := er || to_jsonb(sqlerrm); end;
  begin perform public.admin_challenges('all'); er := er || to_jsonb('chiamata (male)'::text);
  exception when insufficient_privilege then er := er || to_jsonb('permesso negato'::text); when others then er := er || to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', jadm, true);
  o := o || jsonb_build_object('38_senza_permessi', er);
  -- 43: le funzioni create o sostituite in questa transazione (cioè dal blocco 55 eseguito qui sopra, più l'interruttore acceso).
  begin
    select jsonb_build_array(count(*), jsonb_agg(p.proname order by p.proname) filter (where p.proname not like '%challenge%')) into j
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.xmin::text = (pg_current_xact_id()::xid)::text;
  exception when others then j := to_jsonb(sqlerrm); end;
  o := o || jsonb_build_object(
    '39_funzioni_interne_chiuse', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any (interni)
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
    '40_funzioni_per_app_e_pannello', (select jsonb_build_array(count(*) filter (where has_function_privilege('authenticated', p.oid, 'execute')),
        count(*) filter (where has_function_privilege('anon', p.oid, 'execute')))
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any (perapp)),
    '41_definer_e_search_path', (select jsonb_build_array(count(*), count(*) filter (where p.prosecdef),
        count(*) filter (where p.proconfig @> array['search_path=public']))
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any (interni || perapp)),
    '42_tabelle_chiuse', (select jsonb_build_array(count(*) filter (where c.relrowsecurity),
        count(*) filter (where has_table_privilege('authenticated', c.oid, 'select') or has_table_privilege('anon', c.oid, 'select')))
      from pg_class c where c.oid in ('public.challenges'::regclass, 'public.challenge_participants'::regclass, 'public.challenge_reviews'::regclass)),
    '43_funzioni_toccate_in_questa_transazione', j,
    '44_una_sola_versione_per_funzione', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (interni || perapp || ricreate)),
    '45_ricreate_con_i_permessi_di_prima', (select jsonb_agg(jsonb_build_array(p.proname, has_function_privilege('authenticated', p.oid, 'execute'),
        has_function_privilege('anon', p.oid, 'execute')) order by p.proname)
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any (ricreate)),
    '46_registro_attivita', jsonb_build_array(
      (select jsonb_agg(s.action order by s.action collate "C") from (select distinct l.action from public.activity_log l where l.target_type = 'challenge') s),
      (select count(*) from public.activity_log l where l.action = 'system.challenge_apply_failed')),
    '47_pilota_intatta', (select md5(to_jsonb(e)::text) = pil0 from public.events e where e.id = pilota)
      and (select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) from public.registrations r where r.event_id = pilota) = pilr0
      and (select count(*) from public.notifications where event_id = pilota) = piln0
      and (select count(*) from public.results where event_id = pilota) = pilx0);

  raise exception 'ESITO %', o;
end $$;

-- VALORI ATTESI (l'ESITO elenca le chiavi in un altro ordine: prima le più corte)
--  00_dati_finti                     [17, 3, 14]
--  01_spente                         [{"on": false}, ["challenges_off", "challenges_off"], [], 1, 0]
--                                     (l'app non vede niente; il pannello e il lavoro automatico funzionano: l'avviso su e
--                                     c'è già, dalle sue sfide finte)
--  02_regole                         [5, 1, true, 30, 5, 2, 50, 50, 2, {"rated": [5, 20], "friendly": [2, 20]}, 3]
--                                     (versione 5 attiva, una sola; per le gare uguale alla 4)
--  03_chi_non_puo_creare             ["no_bib", "suspended", "rules_not_accepted", "no_peaq_race", "too_soon", "too_far",
--                                     "blocked_word", "invalid_places", "invalid_route", "invalid_distance", "invalid_kind",
--                                     "no_rating", "invalid_title", "invalid_laps", "not_authenticated", "suspended"]
--  04_senza_accesso_e_sospeso        [null, [], false, true, 0]   (il sospeso vede le sue sfide, non quelle della città)
--  05_creazione                      ["too_many_open", ["rated", "pending", 1, 8, true, "it-padova", 400, 2370, 2, true,
--                                     "Due giri dell'argine, poi un caffè.", true, "run"], 1, 8, 8]
--  06_pannello_da_guardare           [8, 8, 0, 0, 1, ["invalid_filter", "forbidden", "forbidden"]]
--  07_inviti                         [["b", "c", "d", "e", "f", "g"], ["following"], 6, 0,
--                                     ["not_invitable", "not_invitable", "not_found", "not_found"], 6, 6]
--                                     (h bloccato, s sospeso, n senza pettorale, x non seguito; b non è chi l'ha creata)
--  08_pagina_della_sfida             ["participant", "pending", "invited", null, true, null, null, 1, 2, false,
--                                     "link", {"counts": false}, ["not_found", "not_found", "not_found"],
--                                     "creator", true, 1, 7, 340, 460, "Padova", "run"]
--  09_accetta                        [["rules_not_accepted", "full"], [false, false, false, false, false, false, false],
--                                     {"status": "accepted", "already": true}, 8, "link", 7, 8]
--  10_cambia_senza_cambiare          [["places_below_accepted", "not_found"], {"status": "pending", "changed": []}, 1, 0]
--  11_altre_sfide                    ["full", [["Prova 55 · amichevole", 2], ["Prova 55 · da rifiutare", 2],
--                                     ["Prova 55 · di chi se ne va", 2], ["Prova 55 · domani", 2], ["Prova 55 · seconda con rating", 5]]]
--  12_primo_rifiuto                  [{"final": false, "rejections": 1}, ["not_pending", "invalid_reason", "invalid_note"],
--                                     "pending", null, "pending", "rejected", 1, "place",
--                                     "Ritrovo su una strada trafficata: scegli un parco."]
--  13_rimandata                      [{"status": "pending", "changed": []}, ["changed"], {"final": false, "rejections": 2},
--                                     {"status": "pending", "changed": ["meeting_place"]}, [3, "pending", 2, "Parco Europa, Padova"],
--                                     ["meeting_place"]]
--  14_terzo_rifiuto                  [{"final": true, "rejections": 3}, "not_editable", ["other", "place", "time"], "cancelled",
--                                     "rejected", 3, "other", ["rejected"], 3, 3]
--  15_approvazione                   [["checks_missing", "checks_missing", "changed", "not_pending", "forbidden"],
--                                     [["Prova 55 · amichevole", "approved"], ["Prova 55 · domani", "approved"],
--                                      ["Prova 55 · mai guardata", "pending"], ["Prova 55 · seconda con rating", "approved"],
--                                      ["Prova 55 · senza ordine", "approved"], ["Prova 55 · sfida con rating", "approved"]],
--                                     8, [["approved", 1, true, true]]]
--  16_aperta_alla_citta              [[["Prova 55 · sfida con rating", "prova55_a", 8, 8]], [], 1, ["full"],
--                                     {"status": "accepted", "already": false}, "city", "participant", "0"]
--  17_altri_casi_della_citta         [[], ["own_challenge", "creator"], "left", 1, 0]
--  18_chi_ha_creato_elimina_l_account ["eliminato", ["cancelled", "account_deleted", true, true], [["b", "account_deleted", null]], 1]
--  19_la_gara_prima_della_sfida      ["ROLLBACK_OK 5", false]
--  20_in_palio_per_te                [[true, false, 6, true, [19, 13, 7, 1, -5, -11]], true, 6, 8,
--                                     {"capped": true, "counts": true}, {"counts": false}, "left", null, ["too_early"]]
--                                     (b: atteso 1,845 contro a 400, c 420, d 352, e 450, f 348; e ha già 2 sfide con rating nel
--                                     mese; p non ha gare PEAQ; g ha rinunciato e non ha più il QR)
--  21_check_in                       [[false, false, false, false, false, false, false], "prova55_b", 9552, true,
--                                     ["invalid_code", "invalid_code", "other_challenge", "not_accepted", "not_checked_in",
--                                      "not_found", "not_approved", "too_late"], false, 7, 8]
--  22_ordine_d_arrivo                [["not_found", "invalid_order", "invalid_order", "missing_participants", "not_checked_in",
--                                      "invalid_places", "too_few", "invalid_outcome"], 7, 7, ["order", "1 day", true], ["a"], 6, 1,
--                                     [false, true]]
--                                     (24 ore per confermare: Postgres scrive la differenza tra due orari come «1 day»)
--  23_conferme                       [["creator", "not_found", "invalid_reason", "invalid_text", "not_found", "not_open"],
--                                     [false, false, false, false, false, true]]
--  24_risultato                      ["done", true, 6, 5, true]
--  25_partecipanti                   [["f", "finished", 1, true, true, false, 348, 350, "passo", true, 50, 19, [250, 350]],
--                                     ["b", "finished", 2, true, true, false, 345, 358, "passo", true, 50, 13, [295, 395]],
--                                     ["c", "finished", 3, true, true, false, 420, 420, "passo", false, 0, 0, [370, 470]],
--                                     ["a", "finished", 4, true, true, false, 400, 396, "passo", false, 50, -4, [350, 450]],
--                                     ["p", "finished", 5, false, false, false, null, null, null, false, 50, null, null],
--                                     ["d", "finished", 6, true, true, false, 352, 350, "passo", false, 50, -6, [302, 402]],
--                                     ["e", "dnf", null, true, false, true, 450, 450, "passo", false, 0, null, null]]
--                                     (f +19 si ferma a +50 dal rating dopo la sua ultima gara PEAQ, 300 → 350, e passa in Passo
--                                     senza i +150 XP; b +13 passa in Passo; d −6 si ferma al pavimento 350, partenza 450 − 100;
--                                     c ha già avuto gli XP di 2 sfide nel mese; e si è ritirato: niente XP)
--  26_rating_dopo_la_sfida           [["a", 396, "passo", 0, 2], ["b", 358, "passo", 3, 1], ["c", 420, "passo", 1, 3],
--                                     ["d", 350, "passo", 0, 4], ["e", 450, "passo", 0, 3], ["f", 350, "passo", 3, 2],
--                                     ["p", 380, "passo", 0, 0]]
--                                     (gare con rating invariate: la sfida non è una delle «prime 3»; c consuma una gara protetta)
--  27_storico_xp_tappa_avvisi        [[["a", 400, 396], ["b", 345, 358], ["c", 420, 420], ["d", 352, 350], ["f", 348, 350]],
--                                     [["a", 50, 1], ["b", 50, 1], ["c", 0, 1], ["d", 50, 1], ["e", 0, 1], ["f", 50, 1], ["p", 230, 2]],
--                                     [[2, null, null]], [["stage_reward", "half_price", 2]], 7,
--                                     {"xp": 5, "how": "confirmed", "moved": 5, "rated": true, "rules": 5, "capped": 1, "counted": 6}]
--                                     (p arriva alla Tappa 2 con la sfida: l'avviso «Nuova Tappa» non indica una gara)
--  28_la_sfida_vista_da_b            [["f", "b", "c", "a", "p", "d", "e", "y"], "done", true, 6, null, 345, 358, 50, true,
--                                     ["done", 358, 50, false]]
--  29_la_gara_dopo_la_sfida          ["later_results", 5, [{"title": "Sfida: Prova 55 · sfida con rating", "athletes": 5,
--                                     "event_id": null}], true]
--  30_seconda_sfida                  [5, {"applied": false}, ["not_open", "not_open"],
--                                     [["a", "finished", 1, true, false, 50], ["b", "finished", 2, true, false, 50],
--                                      ["c", "finished", 3, true, false, 0], ["p", "finished", 4, false, false, 50],
--                                      ["y", "dnf", null, false, false, 0]], [396, 358, 420], "time"]
--  31_lavoro_automatico              [N, N, [["Prova 55 · domani", "approved", null, null], ["Prova 55 · mai guardata", "expired", null, null],
--                                      ["Prova 55 · seconda con rating", "done", false, 3], ["Prova 55 · senza ordine", "no_result", null, null]],
--                                     [["d", "expired"], ["f", "no_result"]], R,
--                                     {"applied": 1, "expired": 1, "no_result": 1, "reminders": R},
--                                     "*/10 * * * * · select public.peaq_cron_challenges()"]
--                                     (dalle 18 ora italiana N = 5 e R = 2: promemoria a b e c per la sfida di domani; prima N = 3
--                                     e R = 0. Il secondo numero è quello atteso, calcolato dalla prova: devono essere uguali)
--  32_contestata_e_decisa_da_PEAQ    [2, ["not_open", "forbidden", "invalid_note", "not_open"], 1,
--                                     ["done", false, 2, "Visto il video: primo d."],
--                                     [["d", 1, 50, "place", "Sono arrivato primo io."], ["a", 2, 0, null, null]], 1, [396, 350]]
--                                     (a ha già gli XP di 2 sfide nel mese; un'amichevole non muove il rating)
--  33_annullate                      [["not_cancellable", "closed", "not_found", "closed", "invalid_note", "not_cancellable"],
--                                     [["Prova 55 · annullata", "cancelled", "creator", null],
--                                      ["Prova 55 · domani", "cancelled", "admin", "Prova: annullata da PEAQ."]],
--                                     [["b", "admin"], ["b", "creator"], ["c", "admin"]]]
--  34_segnalazioni                   [["ok", "ok", "invalid_reason", "invalid_details", "own_challenge", "not_found"], 1, 1, "spam",
--                                     "prova55_y", 1]
--  35_avvisi_e_stato_del_mese        [[["challenge_accepted", "prova55_g"], ["challenge_left", "prova55_g"]],
--                                     [1, 2, 0, 0, 0, true, true], 4, "6", [2, 2], [true, false, 0, 2]]
--  36_avviso_del_pannello            [1, "prova55_e", [["prova55_u1", 3], ["prova55_u2", 3], ["prova55_u3", 3]], 3, 30, 1]
--  37_scheda_del_pannello            [{"created": 4, "approved": 3, "cancelled": 1, "rejections": 0}, 1, [], 9, 1, false, "done",
--                                     [12, 12, 0, 0, 0]]
--  38_senza_permessi                 ["permesso negato", "permesso negato", "permesso negato", "permesso negato", "permesso negato",
--                                     "permesso negato", "permesso negato", "permesso negato"]
--  39_funzioni_interne_chiuse        0
--  40_funzioni_per_app_e_pannello    [26, 0]
--  41_definer_e_search_path          [45, 44, 45]   (peaq_challenge_text non ha bisogno di security definer)
--  42_tabelle_chiuse                 [3, 0]
--  43_funzioni_toccate_in_questa_transazione  [51, ["admin_attention", "admin_results_history", "admin_unpublish_results",
--                                     "my_notifications", "peaq_correction_plan", "peaq_has_peaq_race", "peaq_stage_notice"]]
--                                     (19 interne + 26 per app e pannello + 6 ricreate; vale se la prova è eseguita in coda al
--                                     blocco 55, nella stessa transazione)
--  44_una_sola_versione_per_funzione 51   (nessuna firma nuova accanto a quelle di prima)
--  45_ricreate_con_i_permessi_di_prima  [["admin_attention", true, false], ["admin_results_history", true, false],
--                                     ["admin_unpublish_results", true, false], ["my_notifications", true, false],
--                                     ["peaq_correction_plan", false, false], ["peaq_stage_notice", false, false]]
--  46_registro_attivita              [["challenge.accept", "challenge.admin_cancel", "challenge.apply", "challenge.approve",
--                                      "challenge.cancel", "challenge.check_in", "challenge.confirm", "challenge.create",
--                                      "challenge.dispute", "challenge.invite", "challenge.leave", "challenge.order",
--                                      "challenge.reject", "challenge.resolve", "challenge.undo_check_in", "challenge.update",
--                                      "content.hide", "content.report", "content.unhide"], 0]
--  47_pilota_intatta                 true
