-- PROVA A SECCO del blocco 53 («I numeri del club», riepiloghi delle gare in bacheca, «Chi viene?»). Si esegue in coda al
-- blocco 53 senza il suo «commit» finale. Atleti, club, gare, iscrizioni e risultati finti («prova53…»); alla fine un
-- errore apposta annulla ogni cosa, blocco 53 compreso («ESITO {...}»). Le tre funzioni sono chiamate con il ruolo
-- «authenticated» (come dall'app: così si provano anche i permessi); i dati finti e le letture di controllo con il ruolo
-- «postgres». I risultati finti sono scritti direttamente nelle tabelle (come nella prova 26): la pubblicazione vera non
-- viene chiamata. Valori attesi in fondo.
do $$
declare
  adm uuid; pilota uuid := '431dd231-6d5a-4d22-99e7-b68c03f0eb5f'; pil0 text; pilr0 text; piln0 integer; pilx0 integer;
  -- cap capitano; vic vice (ha spento «Mostrami nelle classifiche»); soc membro (ha bloccato blo); pri membro con il
  -- profilo non pubblico; nas membro che ha spento «Mostra la mia prossima gara» (entrato oggi); blo membro bloccato da
  -- soc; ex è stato nel club fino a 5 giorni fa; est non è nel club.
  cap uuid := gen_random_uuid(); vic uuid := gen_random_uuid(); soc uuid := gen_random_uuid(); pri uuid := gen_random_uuid();
  nas uuid := gen_random_uuid(); blo uuid := gen_random_uuid(); ex uuid := gen_random_uuid(); est uuid := gen_random_uuid();
  ids uuid[]; nomi_atleti text[];
  kc uuid; ev1 uuid; ev2 uuid; ev0 uuid; evf uuid; evs uuid; wf uuid;
  esito text; esito2 text; esito3 text; j jsonb; j2 jsonb; j3 jsonb; o jsonb := '{}'::jsonb;
  nomi constant text[] := array['club_numbers', 'club_race_recaps', 'club_next_race_members'];
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  select md5(to_jsonb(e)::text) into pil0 from public.events e where e.id = pilota;
  select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) into pilr0 from public.registrations r where r.event_id = pilota;
  select count(*) into piln0 from public.notifications where event_id = pilota;
  select count(*) into pilx0 from public.results where event_id = pilota;

  -- ══ 0. Atleti finti a Padova, tutti con la registrazione finita e un rating di corsa.
  ids := array[cap, vic, soc, pri, nas, blo, ex, est];
  nomi_atleti := array['cap', 'vic', 'soc', 'pri', 'nas', 'blo', 'ex', 'est'];
  insert into auth.users (id, email) select t.u, 'prova53-' || t.nm || '@peaq.invalid' from unnest(ids, nomi_atleti) as t(u, nm);
  -- Solo cap e blo hanno già un pettorale (9531 e 9532).
  insert into public.athlete_profiles (user_id, username, city_id, discipline, bib_number, onboarding_completed_at)
    select t.u, 'prova53_' || t.nm, 'it-padova', 'run', t.pett, now() - interval '90 days'
    from unnest(ids, nomi_atleti, array[9531, null, null, null, null, 9532, null, null]::integer[]) as t(u, nm, pett);
  insert into public.athlete_progression (user_id) select u from unnest(ids) u on conflict do nothing;
  insert into public.athlete_ratings (user_id, discipline, rating, league, start_rating, rated_races, protection_left)
  select t.u, 'run', t.rt, public.peaq_league_for(t.rt, public.peaq_rules()), t.rt, 1, 0
  from unnest(ids, array[412, 395, 292, 340, 250, 330, 300, 450]) as t(u, rt);
  insert into public.athlete_settings (user_id, public_profile) values (pri, false) on conflict (user_id) do update set public_profile = false;
  insert into public.athlete_settings (user_id, show_next_race) values (nas, false) on conflict (user_id) do update set show_next_race = false;
  insert into public.athlete_settings (user_id, show_in_rankings) values (vic, false) on conflict (user_id) do update set show_in_rankings = false;
  insert into public.athlete_blocks (blocker_id, blocked_id) values (soc, blo);

  -- Il club (su richiesta), creato dal capitano con la funzione di sempre. Tutti dentro da 60 giorni, tranne nas (oggi).
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin kc := public.create_club('Prova 53 Club', 'it-padova', 'run', 'request', 'green', null, null, null); esito := 'creato';
  exception when others then esito := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.club_members (club_id, user_id, role) values (kc, vic, 'vice'), (kc, soc, 'member'), (kc, pri, 'member'), (kc, nas, 'member'), (kc, blo, 'member');
  update public.club_members set joined_at = now() - interval '60 days' where club_id = kc and user_id <> nas;
  insert into public.club_member_history (club_id, user_id, role, joined_at, left_at) values (kc, ex, 'member', now() - interval '60 days', now() - interval '5 days');
  o := o || jsonb_build_object('00_club_di_prova', jsonb_build_array(esito, (select count(*) from public.club_members m where m.club_id = kc)));

  -- ══ 1. Senza gare: numeri a zero, nessun riepilogo, nessuna prossima gara.
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  j := public.club_numbers(kc); j2 := public.club_race_recaps(kc); j3 := public.club_next_race_members(kc);
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('01_senza_gare', jsonb_build_array(j->'races', j->'km', j->'podiums', j->'rising' = 'null'::jsonb, j2, j3 is null));

  -- ══ 2. Le gare finte. Recente (20 giorni fa, 10 km), senza distanza (40 giorni fa), vecchia (7 mesi fa, 5 km),
  -- futura con le conferme aperte (tra 10 giorni) e una futura più vicina con un solo membro (tra 5 giorni).
  insert into public.events (title, discipline, starts_at, status, capacity, distance_m) values ('Prova 53 · gara recente', 'run', now() - interval '20 days', 'published', 30, 10000) returning id into ev1;
  insert into public.events (title, discipline, starts_at, status, capacity) values ('Prova 53 · senza distanza', 'run', now() - interval '40 days', 'published', 30) returning id into ev2;
  insert into public.events (title, discipline, starts_at, status, capacity, distance_m) values ('Prova 53 · gara vecchia', 'run', now() - interval '7 months', 'published', 30, 5000) returning id into ev0;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, distance_m) values ('Prova 53 · gara futura', 'run', now() + interval '10 days', 'published', 'choose_league', true, 30, 5000) returning id into evf;
  insert into public.event_waves (event_id, number, leagues, published_at) values (evf, 1, array['collina', 'passo'], now()) returning id into wf;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, distance_m) values ('Prova 53 · futura da solo', 'run', now() + interval '5 days', 'published', 'choose_league', true, 30, 5000) returning id into evs;
  -- Risultati pubblicati, scritti a mano. Gara recente: cap 1°, blo 2°, pri 3°, vic 4°, ex 5° (era nel club quel giorno),
  -- est 6° (mai nel club), soc ritirato, nas non partito.
  insert into public.results (event_id, user_id, discipline, status, position_wave, state, published_at, rating_before, rating_after) values
    (ev1, cap, 'run', 'finished', 1, 'published', now() - interval '20 days', 400, 412),
    (ev1, blo, 'run', 'finished', 2, 'published', now() - interval '20 days', 300, 330),
    (ev1, pri, 'run', 'finished', 3, 'published', now() - interval '20 days', 300, 340),
    (ev1, vic, 'run', 'finished', 4, 'published', now() - interval '20 days', 360, 395),
    (ev1, ex,  'run', 'finished', 5, 'published', now() - interval '20 days', 300, 300),
    (ev1, est, 'run', 'finished', 6, 'published', now() - interval '20 days', 400, 450),
    (ev1, soc, 'run', 'dnf', null, 'published', now() - interval '20 days', 300, 292),
    (ev1, nas, 'run', 'dns', null, 'published', now() - interval '20 days', null, null),
    -- senza distanza: cap 1°, vic 7°
    (ev2, cap, 'run', 'finished', 1, 'published', now() - interval '40 days', 380, 400),
    (ev2, vic, 'run', 'finished', 7, 'published', now() - interval '40 days', 360, 360),
    -- vecchia (fuori dai 6 mesi): cap 1°, soc 2°
    (ev0, cap, 'run', 'finished', 1, 'published', now() - interval '7 months', 370, 380),
    (ev0, soc, 'run', 'finished', 2, 'published', now() - interval '7 months', 290, 300);
  -- Storico del rating: negli ultimi 30 giorni cap +12, blo +30, pri +40, vic +35, soc −8, est +50; cap +20 è di 40 giorni fa.
  insert into public.rating_history (user_id, discipline, event_id, rating_before, rating_after, reason, created_at) values
    (cap, 'run', ev1, 400, 412, 'race', now() - interval '20 days'),
    (blo, 'run', ev1, 300, 330, 'race', now() - interval '20 days'),
    (pri, 'run', ev1, 300, 340, 'race', now() - interval '20 days'),
    (vic, 'run', ev1, 360, 395, 'race', now() - interval '20 days'),
    (soc, 'run', ev1, 300, 292, 'race', now() - interval '20 days'),
    (est, 'run', ev1, 400, 450, 'race', now() - interval '20 days'),
    (cap, 'run', ev2, 380, 400, 'race', now() - interval '40 days');
  -- Iscrizioni alla gara futura: cap, pri, nas e blo confermati, vic deve ancora pagare, est (fuori dal club) confermato.
  -- Alla futura più vicina solo cap.
  insert into public.registrations (event_id, user_id, status, league_snapshot, wave_id) values
    (evf, cap, 'confirmed', 'passo', wf), (evf, pri, 'confirmed', 'collina', wf), (evf, nas, 'confirmed', 'collina', wf),
    (evf, blo, 'confirmed', 'collina', wf), (evf, vic, 'pending_payment', 'passo', wf), (evf, est, 'confirmed', 'passo', wf);
  insert into public.registrations (event_id, user_id, status, league_snapshot) values (evs, cap, 'confirmed', 'passo');

  -- ══ 3. «I numeri del club». Capitano: 6 gare finite, 40 km, 4 podi; in salita blo (+30): pri ha il profilo non
  -- pubblico, vic ha spento le classifiche.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  j := public.club_numbers(kc);
  o := o || jsonb_build_object('10_numeri_dal_capitano', jsonb_build_array(j->'races', j->'km', j->'podiums', j->'rising'->>'username', j->'rising'->'gain', j->'window_months', j->>'discipline',
    (j->'rising'->>'user_id') = blo::text));
  -- soc ha bloccato blo: per lui in salita è cap. pri e vic si vedono da soli. est (non membro) vede come un membro qualunque.
  perform set_config('request.jwt.claims', json_build_object('sub', soc, 'role', 'authenticated')::text, true);
  j := public.club_numbers(kc);
  perform set_config('request.jwt.claims', json_build_object('sub', pri, 'role', 'authenticated')::text, true);
  j2 := public.club_numbers(kc);
  perform set_config('request.jwt.claims', json_build_object('sub', vic, 'role', 'authenticated')::text, true);
  j3 := public.club_numbers(kc);
  o := o || jsonb_build_object('11_in_salita_secondo_chi_guarda', jsonb_build_array(
    j->'rising'->>'username', j->'rising'->'gain', j2->'rising'->>'username', j2->'rising'->'gain', j3->'rising'->>'username', j3->'rising'->'gain',
    j->'races', j2->'races', j3->'races'));
  perform set_config('request.jwt.claims', json_build_object('sub', est, 'role', 'authenticated')::text, true);
  j := public.club_numbers(kc); j2 := public.club_numbers(kc, 'bike'); j3 := public.club_numbers(gen_random_uuid());
  o := o || jsonb_build_object('12_numeri_da_fuori', jsonb_build_array(j->'races', j->'km', j->'podiums', j->'rising'->>'username',
    j2->>'discipline', j3 is null, j::text ilike '%time%'));

  -- ══ 4. I riepiloghi in bacheca. Capitano: due gare (la vecchia è fuori dai 6 mesi), la più recente prima.
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  j := public.club_race_recaps(kc);
  o := o || jsonb_build_object(
    '20_riepiloghi_dal_capitano', jsonb_build_array(jsonb_array_length(j), j->0->>'title', j->0->'finishers', j->0->'podiums', j->0->'points',
      (select jsonb_agg((x->>'username') || ' ' || (x->>'place')) from jsonb_array_elements(j->0->'podium') x),
      j->1->>'title', j->1->'finishers', j->1->'podiums', j->1->'points',
      (select jsonb_agg((x->>'username') || ' ' || (x->>'place')) from jsonb_array_elements(j->1->'podium') x)),
    '21_riepilogo_chiavi_e_gara', jsonb_build_array((select jsonb_agg(c.chiave order by c.chiave) from jsonb_object_keys(j->0) as c(chiave)),
      (j->0->>'event_id') = ev1::text, j->0->>'discipline', j::text ilike '%time%', j::text ilike '%prova53\_soc%' or j::text ilike '%prova53\_nas%' or j::text ilike '%prova53\_vic%'));
  -- soc (ha bloccato blo) vede sul podio solo cap; pri si vede da solo; i conti restano uguali.
  perform set_config('request.jwt.claims', json_build_object('sub', soc, 'role', 'authenticated')::text, true);
  j := public.club_race_recaps(kc);
  perform set_config('request.jwt.claims', json_build_object('sub', pri, 'role', 'authenticated')::text, true);
  j2 := public.club_race_recaps(kc);
  o := o || jsonb_build_object('22_podio_secondo_chi_guarda', jsonb_build_array(
    (select jsonb_agg((x->>'username') || ' ' || (x->>'place')) from jsonb_array_elements(j->0->'podium') x), j->0->'podiums', j->0->'finishers',
    (select jsonb_agg((x->>'username') || ' ' || (x->>'place')) from jsonb_array_elements(j2->0->'podium') x)));
  -- Solo uno sport: la bici non ha gare. Chi non è nel club (su richiesta) non legge la bacheca: niente riepiloghi.
  perform set_config('request.jwt.claims', json_build_object('sub', est, 'role', 'authenticated')::text, true);
  j := public.club_race_recaps(kc);
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  j2 := public.club_race_recaps(kc, 'bike'); j3 := public.club_race_recaps(kc, 'run');
  o := o || jsonb_build_object('23_da_fuori_e_per_sport', jsonb_build_array(j is null, j2, jsonb_array_length(j3), public.club_race_recaps(gen_random_uuid()) is null));
  -- Club aperto: chi non è membro legge i riepiloghi come legge la bacheca.
  perform set_config('role', 'postgres', true);
  update public.clubs set entry_mode = 'open' where id = kc;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', est, 'role', 'authenticated')::text, true);
  j := public.club_race_recaps(kc);
  o := o || jsonb_build_object('24_club_aperto_da_fuori', jsonb_build_array(jsonb_array_length(j), j->0->'finishers', j->0->'points',
    (select jsonb_agg((x->>'username') || ' ' || (x->>'place')) from jsonb_array_elements(j->0->'podium') x)));

  -- ══ 5. «Chi viene?». La gara è quella tra 10 giorni (a quella tra 5 c'è un solo membro). Contano 4 membri (cap, vic,
  -- pri, blo: nas l'ha nascosta). soc non è iscritto: vede cap (blo è bloccato, pri non è pubblico, vic deve pagare).
  perform set_config('request.jwt.claims', json_build_object('sub', soc, 'role', 'authenticated')::text, true);
  j := public.club_next_race_members(kc); j2 := public.club_next_race(kc);
  o := o || jsonb_build_object('30_chi_viene_per_soc', jsonb_build_array(j->>'title', j->'members', j->'me_in', j->'signup_open',
    (select jsonb_agg(x->>'username') from jsonb_array_elements(j->'people') x),
    (j->>'event_id') = evf::text, (j2->>'event_id') = (j->>'event_id'), j2->'members' = j->'members', j2 ? 'people'));
  -- cap è iscritto: lui per primo, poi blo; con pettorale e lega.
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  j := public.club_next_race_members(kc);
  o := o || jsonb_build_object('31_chi_viene_per_cap', jsonb_build_array(j->'me_in',
    (select jsonb_agg((x->>'username') || ' · ' || coalesce(x->>'bib', '–') || ' · ' || coalesce(x->>'league', '–') || ' · ' || (x->>'is_me')) from jsonb_array_elements(j->'people') x),
    (select jsonb_agg(c.chiave order by c.chiave) from jsonb_object_keys(j->'people'->0) as c(chiave))));
  -- nas ha nascosto la sua prossima gara: «ci sei» ma non è nell'elenco. pri (non pubblico) nel suo elenco c'è.
  perform set_config('request.jwt.claims', json_build_object('sub', nas, 'role', 'authenticated')::text, true);
  j := public.club_next_race_members(kc);
  perform set_config('request.jwt.claims', json_build_object('sub', pri, 'role', 'authenticated')::text, true);
  j2 := public.club_next_race_members(kc);
  o := o || jsonb_build_object('32_chi_viene_per_nas_e_pri', jsonb_build_array(j->'me_in', (select jsonb_agg(x->>'username') from jsonb_array_elements(j->'people') x),
    j2->'me_in', (select jsonb_agg(x->>'username') from jsonb_array_elements(j2->'people') x)));
  -- Chi non è membro: niente elenco (anche con il club aperto); il numero di sempre resta.
  perform set_config('request.jwt.claims', json_build_object('sub', est, 'role', 'authenticated')::text, true);
  j := public.club_next_race_members(kc); j2 := public.club_next_race(kc);
  o := o || jsonb_build_object('33_chi_viene_da_fuori', jsonb_build_array(j is null, j2->'members', j2->'me_in', public.club_next_race_members(gen_random_uuid()) is null));
  -- Conferme chiuse: «Vengo anch'io» non serve più.
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  update public.events set signup_open = false where id = evf;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', soc, 'role', 'authenticated')::text, true);
  j := public.club_next_race_members(kc);
  o := o || jsonb_build_object('34_conferme_chiuse', jsonb_build_array(j->'signup_open', j->'members'));

  -- ══ 6. Un membro sospeso (blo) sparisce dai nomi; i conti non cambiano.
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.account_suspensions (user_id, reason, suspended_by) values (blo, 'Prova 53', adm);
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  j := public.club_numbers(kc); j2 := public.club_race_recaps(kc); j3 := public.club_next_race_members(kc);
  o := o || jsonb_build_object('40_sospeso', jsonb_build_array(j->'rising'->>'username', j->'rising'->'gain', j->'races', j->'podiums',
    (select jsonb_agg((x->>'username') || ' ' || (x->>'place')) from jsonb_array_elements(j2->0->'podium') x), j2->0->'podiums',
    (select jsonb_agg(x->>'username') from jsonb_array_elements(j3->'people') x), j3->'members'));

  -- ══ 7. Al massimo 10 riepiloghi: altre 11 gare (da 51 a 61 giorni fa) finite dal capitano.
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status, capacity, distance_m)
    select 'Prova 53 · serie ' || lpad(n::text, 2, '0'), 'run', now() - make_interval(days => 50 + n), 'published', 30, 5000 from generate_series(1, 11) n;
  insert into public.results (event_id, user_id, discipline, status, position_wave, state, published_at)
    select e.id, cap, 'run', 'finished', 8, 'published', e.starts_at from public.events e where e.title like 'Prova 53 · serie %';
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  j := public.club_race_recaps(kc); j2 := public.club_numbers(kc);
  o := o || jsonb_build_object('50_al_massimo_dieci', jsonb_build_array(jsonb_array_length(j), j->0->>'title', j->1->>'title', j->2->>'title', j->9->>'title',
    j2->'races', j2->'km', j2->'podiums'));

  -- ══ 8. Con meno di 2 membri iscritti non c'è una prossima gara insieme; un club sospeso non dà niente.
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  delete from public.registrations where event_id = evf and user_id <> cap;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  j := public.club_next_race_members(kc); j2 := public.club_next_race(kc);
  o := o || jsonb_build_object('55_un_solo_iscritto', jsonb_build_array(j is null, j2 is null));
  perform set_config('role', 'postgres', true);
  update public.clubs set status = 'hidden' where id = kc;
  perform set_config('role', 'authenticated', true);
  o := o || jsonb_build_object('56_club_sospeso', jsonb_build_array(public.club_numbers(kc) is null, public.club_race_recaps(kc) is null, public.club_next_race_members(kc) is null));
  perform set_config('role', 'postgres', true);
  update public.clubs set status = 'active' where id = kc;

  -- ══ 9. Senza accesso: le tre funzioni non si possono chiamare.
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('role', 'anon', true);
  begin perform public.club_numbers(kc); esito := 'LETTA (male)'; exception when insufficient_privilege then esito := 'permesso negato'; when others then esito := sqlerrm; end;
  begin perform public.club_race_recaps(kc); esito2 := 'LETTA (male)'; exception when insufficient_privilege then esito2 := 'permesso negato'; when others then esito2 := sqlerrm; end;
  begin perform public.club_next_race_members(kc); esito3 := 'LETTA (male)'; exception when insufficient_privilege then esito3 := 'permesso negato'; when others then esito3 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('60_senza_accesso', jsonb_build_array(esito, esito2, esito3));

  -- ══ Permessi, nessuna funzione esistente cambiata, niente scritto, gara pilota.
  -- 65: le funzioni create o sostituite in questa transazione (cioè dal blocco 53 eseguito qui sopra) devono essere solo le tre nuove.
  begin
    select jsonb_agg(p.proname order by p.proname) into j from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.xmin::text = (pg_current_xact_id()::xid)::text;
  exception when others then j := to_jsonb(sqlerrm); end;
  o := o || jsonb_build_object(
    '61_funzioni_non_per_anon', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (nomi) and has_function_privilege('anon', p.oid, 'execute')),
    '62_funzioni_per_app', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (nomi) and has_function_privilege('authenticated', p.oid, 'execute')),
    '63_security_definer_search_path_e_sola_lettura', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (nomi) and p.prosecdef and p.proconfig @> array['search_path=public'] and p.provolatile = 's'),
    '64_una_sola_versione_per_funzione', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname = any (nomi || array['club_next_race', 'club_board', 'club_detail', 'club_member_ranking', 'event_my_club', 'peaq_club_scores'])),
    '65_funzioni_toccate_in_questa_transazione', j,
    '66_la_lettura_non_scrive', jsonb_build_array(
      (select count(*) from public.club_posts po where po.club_id = kc),
      (select count(*) from public.activity_log l where l.target_type = 'club' and l.target_id = kc::text and l.action <> 'club.create')),
    '67_pilota_pubblicata_con_le_conferme_chiuse', (select e.status = 'published' and not e.signup_open from public.events e where e.id = pilota),
    '68_pilota_intatta', (select md5(to_jsonb(e)::text) = pil0 from public.events e where e.id = pilota)
      and (select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) from public.registrations r where r.event_id = pilota) = pilr0
      and (select count(*) from public.notifications where event_id = pilota) = piln0
      and (select count(*) from public.results where event_id = pilota) = pilx0);

  raise exception 'ESITO %', o;
end $$;

-- ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI
--  00_club_di_prova                          ["creato", 6]
--  01_senza_gare                             [0, 0.0, 0, true, [], true]   (numeri a zero, nessuno in salita, bacheca senza riepiloghi,
--                                             nessuna prossima gara insieme)
--  10_numeri_dal_capitano                    [6, 40.0, 4, "prova53_blo", 30, 6, "run", true]
--                                             (gara recente: 4 arrivati × 10 km e 3 podi; senza distanza: 2 arrivati, 0 km, 1 podio;
--                                             la gara di 7 mesi fa, il ritirato, il non partito, ex ed est non contano.
--                                             In salita: pri +40 non è pubblico, vic +35 ha spento le classifiche → blo +30)
--  11_in_salita_secondo_chi_guarda           ["prova53_cap", 12, "prova53_pri", 40, "prova53_vic", 35, 6, 6, 6]
--                                             (soc ha bloccato blo → cap +12, perché il +20 di 40 giorni fa è fuori dai 30 giorni;
--                                             pri e vic si vedono da soli; i numeri sono uguali per tutti)
--  12_numeri_da_fuori                        [6, 40.0, 4, "prova53_blo", "run", true, false]
--                                             (un club solo corsa resta «run» anche se si chiede la bici; club che non esiste: null;
--                                             nessun tempo)
--  20_riepiloghi_dal_capitano                [2, "Prova 53 · gara recente", 4, 3, 50, ["prova53_cap 1", "prova53_blo 2"],
--                                             "Prova 53 · senza distanza", 2, 1, 20, ["prova53_cap 1"]]
--                                             (punti: i 4 membri arrivati più ex, che quel giorno era nel club = 5 × 10; pri è 3° ma il
--                                             suo profilo non è pubblico: conta nei podi, il nome non c'è)
--  21_riepilogo_chiavi_e_gara                [["discipline", "event_id", "finishers", "podium", "podiums", "points", "starts_at", "title"],
--                                             true, "run", false, false]   (mai tempi; mai i nomi di chi non è sul podio)
--  22_podio_secondo_chi_guarda               [["prova53_cap 1"], 3, 4, ["prova53_cap 1", "prova53_blo 2", "prova53_pri 3"]]
--  23_da_fuori_e_per_sport                   [true, [], 2, true]
--  24_club_aperto_da_fuori                   [2, 4, 50, ["prova53_cap 1", "prova53_blo 2"]]
--  30_chi_viene_per_soc                      ["Prova 53 · gara futura", 4, false, true, ["prova53_cap"], true, true, true, false]
--                                             (stessa gara e stesso numero di club_next_race, che resta senza elenco)
--  31_chi_viene_per_cap                      [true, ["prova53_cap · 9531 · passo · true", "prova53_blo · 9532 · collina · false"],
--                                             ["bib", "is_me", "league", "user_id", "username"]]
--  32_chi_viene_per_nas_e_pri                [true, ["prova53_blo", "prova53_cap"], true, ["prova53_pri", "prova53_blo", "prova53_cap"]]
--  33_chi_viene_da_fuori                     [true, 4, true, true]   (est è iscritto alla gara ma non è nel club: solo il numero)
--  34_conferme_chiuse                        [false, 4]
--  40_sospeso                                ["prova53_cap", 12, 6, 4, ["prova53_cap 1"], 3, ["prova53_cap"], 4]
--  50_al_massimo_dieci                       [10, "Prova 53 · gara recente", "Prova 53 · senza distanza", "Prova 53 · serie 01",
--                                             "Prova 53 · serie 08", 17, 95.0, 4]   (6 + 11 gare; 40 + 11 × 5 km)
--  55_un_solo_iscritto                       [true, true]
--  56_club_sospeso                           [true, true, true]
--  60_senza_accesso                          ["permesso negato", "permesso negato", "permesso negato"]
--  61_funzioni_non_per_anon                  0
--  62_funzioni_per_app                       3
--  63_security_definer_search_path_e_sola_lettura  3
--  64_una_sola_versione_per_funzione         9     (nessuna firma nuova accanto a quelle di prima)
--  65_funzioni_toccate_in_questa_transazione ["club_next_race_members", "club_numbers", "club_race_recaps"]
--                                             (vale se la prova è eseguita in coda al blocco 53, nella stessa transazione)
--  66_la_lettura_non_scrive                  [0, 0]   (nessun post creato, niente nel registro attività del club oltre alla sua creazione)
--  67_pilota_pubblicata_con_le_conferme_chiuse  true
--  68_pilota_intatta                         true
