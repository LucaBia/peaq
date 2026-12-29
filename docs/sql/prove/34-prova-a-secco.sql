-- PROVA A SECCO del blocco 34 («Le mie gare»: my_races). Si esegue in coda al blocco 34 senza il suo «commit» finale.
-- Sette atleti finti (prova34_a … prova34_g), nessuno con un rating: partono tutti da 250, il valore di chi non dichiara un
-- tempo. Due gare finte già corse:
--   · «Prova 34 corsa», 5 km, 20 giorni fa, una partenza: A, B, C, D arrivati in quest'ordine, E ritirato, F non partito.
--     5 classificati (arrivati + ritirati): il rating si muove;
--   · «Prova 34 bici», 20 km, 10 giorni fa: A, B, C arrivati. Solo 3 classificati: il rating non si muove, solo XP.
--   G non ha gare.
-- I risultati si salvano e si pubblicano con le funzioni vere del pannello (come l'admin giometto); poi ogni atleta chiama
-- my_races(). Poi una correzione della corsa (A e B invertiti), prima salvata e poi pubblicata, e una gara che torna «data
-- da definire». Alla fine un errore apposta annulla ogni cosa, blocco 34 compreso («ESITO {...}»).
-- Valori attesi in fondo, con i calcoli (regole versione 4).
do $$
declare
  adm uuid; ids uuid[] := array(select gen_random_uuid() from generate_series(1, 7));
  nomi text[] := array['prova34_a', 'prova34_b', 'prova34_c', 'prova34_d', 'prova34_e', 'prova34_f', 'prova34_g'];
  ev_run uuid; ev_bike uuid; n integer; somma integer; j jsonb; o jsonb := '{}'::jsonb;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  if adm is null then raise exception 'manca l''admin giometto'; end if;
  if exists (select 1 from public.athlete_profiles p where lower(p.username) = any(nomi)) then raise exception 'i nomi utente prova34_a … prova34_g esistono già'; end if;

  -- ══ 1. LA FUNZIONE: chi la può chiamare, che colonne dà (mai un tempo), sola lettura.
  o := o || jsonb_build_object(
    '01_chi_la_chiama', jsonb_build_object('anon', has_function_privilege('anon', 'public.my_races()', 'execute'),
                                           'authenticated', has_function_privilege('authenticated', 'public.my_races()', 'execute')),
    '02_colonne', (select to_jsonb(p.proargnames) from pg_proc p where p.oid = 'public.my_races()'::regprocedure),
    '03_sola_lettura', (select p.provolatile = 's' and p.prosecdef from pg_proc p where p.oid = 'public.my_races()'::regprocedure));

  -- ══ 2. ATLETI E GARE FINTI.
  insert into auth.users (id, email, created_at) select ids[k], 'prova34-' || k || '@peaq.invalid', now() from generate_series(1, 7) k;
  insert into public.athlete_profiles (user_id, username, discipline, onboarding_completed_at) select ids[k], nomi[k], 'both', now() from generate_series(1, 7) k;
  insert into public.events (title, discipline, starts_at, status, capacity, distance_m)
  values ('Prova 34 corsa', 'run', now() - interval '20 days', 'published', 30, 5000) returning id into ev_run;
  insert into public.events (title, discipline, starts_at, status, capacity, distance_m)
  values ('Prova 34 bici', 'bike', now() - interval '10 days', 'published', 30, 20000) returning id into ev_bike;
  insert into public.registrations (event_id, user_id, status, league_snapshot) select ev_run, ids[k], 'confirmed', 'collina' from generate_series(1, 6) k;
  insert into public.registrations (event_id, user_id, status, league_snapshot) select ev_bike, ids[k], 'confirmed', 'collina' from generate_series(1, 3) k;

  -- ══ 3. RISULTATI, salvati e pubblicati dal pannello (admin giometto), prima la corsa e poi la bici.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_save_results(ev_run, jsonb_build_array(
    jsonb_build_object('user_id', ids[1], 'status', 'finished', 'place', 1),
    jsonb_build_object('user_id', ids[2], 'status', 'finished', 'place', 2),
    jsonb_build_object('user_id', ids[3], 'status', 'finished', 'place', 3),
    jsonb_build_object('user_id', ids[4], 'status', 'finished', 'place', 4),
    jsonb_build_object('user_id', ids[5], 'status', 'dnf'),
    jsonb_build_object('user_id', ids[6], 'status', 'dns')));
  n := public.admin_publish_results(ev_run, false);
  perform public.admin_save_results(ev_bike, jsonb_build_array(
    jsonb_build_object('user_id', ids[1], 'status', 'finished', 'place', 1),
    jsonb_build_object('user_id', ids[2], 'status', 'finished', 'place', 2),
    jsonb_build_object('user_id', ids[3], 'status', 'finished', 'place', 3)));
  n := n + public.admin_publish_results(ev_bike, false);
  o := o || jsonb_build_object('04_pubblicati', n);

  -- ══ 4. OGNI ATLETA CHIAMA my_races(): titolo, sport, esito, posto, rating mosso, rating prima e dopo, lega prima e dopo,
  --        promozione, XP, km. Dalla gara più recente.
  for i in 1..7 loop
    perform set_config('request.jwt.claims', json_build_object('sub', ids[i], 'role', 'authenticated')::text, true);
    select coalesce(jsonb_agg(jsonb_build_array(r.title, r.discipline, r.status, r.place, r.rated, r.rating_before, r.rating_after,
        r.league_before, r.league_after, r.promoted, r.xp, r.km) order by r.starts_at desc), '[]'::jsonb) into j
      from public.my_races() r;
    o := o || jsonb_build_object('05_' || nomi[i], j);
  end loop;

  -- Gli XP di A sono tutti delle due gare: la somma è il suo totale. Il rating della corsa è quello dello storico; la bici non
  -- ha mosso il rating, quindi non è nello storico.
  perform set_config('request.jwt.claims', json_build_object('sub', ids[1], 'role', 'authenticated')::text, true);
  select coalesce(sum(r.xp), 0) into somma from public.my_races() r;
  perform set_config('role', 'postgres', true);   -- per leggere progressione e storico senza le regole di accesso
  o := o || jsonb_build_object(
    '06_A_xp_somma_e_totale', jsonb_build_array(somma, (select g.xp from public.athlete_progression g where g.user_id = ids[1])),
    '07_A_storico_del_rating', (select jsonb_agg(jsonb_build_array(h.discipline, h.rating_before, h.rating_after) order by h.discipline)
      from public.rating_history h where h.user_id = ids[1]));

  -- ══ 5. CHI NON DEVE VEDERE: l'admin chiama per sé (le gare finte non sono sue); senza accesso non si chiama.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('08_admin_vede_le_gare_finte', (select count(*) from public.my_races() r where r.event_id in (ev_run, ev_bike)));
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin
    perform public.my_races();
    o := o || '{"09_senza_accesso":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('09_senza_accesso', sqlerrm);
  end;

  -- ══ 6. CORREZIONE DELLA CORSA: A e B erano invertiti. Salvata e non pubblicata non cambia niente per l'atleta; pubblicata,
  --        my_races dà i numeri nuovi e gli XP restano uguali al totale.
  perform set_config('role', 'authenticated', true);
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
    perform public.admin_save_correction(ev_run, jsonb_build_array(
      jsonb_build_object('user_id', ids[2], 'status', 'finished', 'place', 1),
      jsonb_build_object('user_id', ids[1], 'status', 'finished', 'place', 2),
      jsonb_build_object('user_id', ids[3], 'status', 'finished', 'place', 3),
      jsonb_build_object('user_id', ids[4], 'status', 'finished', 'place', 4),
      jsonb_build_object('user_id', ids[5], 'status', 'dnf'),
      jsonb_build_object('user_id', ids[6], 'status', 'dns')));
    perform set_config('request.jwt.claims', json_build_object('sub', ids[1], 'role', 'authenticated')::text, true);
    o := o || jsonb_build_object('10_correzione_salvata_A', (select jsonb_agg(jsonb_build_array(r.title, r.place, r.rating_after, r.xp) order by r.starts_at desc)
      from public.my_races() r));
    perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
    perform public.admin_publish_correction(ev_run, 'Prova 34: primo e secondo invertiti');
    for i in 1..2 loop
      perform set_config('request.jwt.claims', json_build_object('sub', ids[i], 'role', 'authenticated')::text, true);
      select coalesce(sum(r.xp), 0), jsonb_agg(jsonb_build_array(r.title, r.place, r.rating_before, r.rating_after, r.xp) order by r.starts_at desc)
        into somma, j from public.my_races() r;
      perform set_config('role', 'postgres', true);
      o := o || jsonb_build_object('11_corretta_' || nomi[i], jsonb_build_object('gare', j,
        'xp_somma_e_totale', jsonb_build_array(somma, (select g.xp from public.athlete_progression g where g.user_id = ids[i]))));
      perform set_config('role', 'authenticated', true);
    end loop;
  exception when others then o := o || jsonb_build_object('10_correzione', 'ERRORE: ' || sqlerrm);
  end;

  -- ══ 7. UNA GARA CHE TORNA «DATA DA DEFINIRE»: niente data (quella scritta è solo un segnaposto).
  perform set_config('role', 'postgres', true);
  update public.events set date_tbd = true where id = ev_bike;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', ids[1], 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('12_data_da_definire', (select jsonb_agg(jsonb_build_array(r.title, r.starts_at is null) order by r.title) from public.my_races() r));

  raise exception 'ESITO %', o;
end $$;

-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI (regole versione 4)
--  01_chi_la_chiama               {"anon": false, "authenticated": true}
--  02_colonne                     ["event_id", "discipline", "title", "starts_at", "status", "place", "rated", "rating_before",
--                                  "rating_after", "league_before", "league_after", "promoted", "xp", "km"]   (nessun tempo)
--  03_sola_lettura                true
--  04_pubblicati                  9   (6 nella corsa, 3 nella bici)
--  05_prova34_a                   [["Prova 34 bici", "bike", "finished", 1, false, 250, 250, "collina", "collina", false, 180, 20.00],
--                                  ["Prova 34 corsa", "run", "finished", 1, true, 250, 315, "collina", "collina", false, 335, 5.00]]
--  05_prova34_b                   [["Prova 34 bici", "bike", "finished", 2, false, 250, 250, "collina", "collina", false, 160, 20.00],
--                                  ["Prova 34 corsa", "run", "finished", 2, true, 250, 285, "collina", "collina", false, 300, 5.00]]
--  05_prova34_c                   [["Prova 34 bici", "bike", "finished", 3, false, 250, 250, "collina", "collina", false, 145, 20.00],
--                                  ["Prova 34 corsa", "run", "finished", 3, true, 250, 255, "collina", "collina", false, 255, 5.00]]
--  05_prova34_d                   [["Prova 34 corsa", "run", "finished", 4, true, 250, 225, "collina", "collina", false, 225, 5.00]]
--  05_prova34_e                   [["Prova 34 corsa", "run", "dnf", null, true, 250, 190, "collina", "collina", false, 30, 0.00]]
--  05_prova34_f                   [["Prova 34 corsa", "run", "dns", null, false, null, null, "collina", null, false, 0, 0.00]]
--  05_prova34_g                   []
--  06_A_xp_somma_e_totale         [515, 515]
--  07_A_storico_del_rating        [["run", 250, 315]]
--  08_admin_vede_le_gare_finte    0
--  09_senza_accesso               "permission denied for function my_races"
--  10_correzione_salvata_A        [["Prova 34 bici", 1, 250, 180], ["Prova 34 corsa", 1, 315, 335]]   (come prima: la correzione non è pubblicata)
--  11_corretta_prova34_a          {"gare": [["Prova 34 bici", 1, 250, 250, 180], ["Prova 34 corsa", 2, 250, 285, 300]], "xp_somma_e_totale": [480, 480]}
--  11_corretta_prova34_b          {"gare": [["Prova 34 bici", 2, 250, 250, 160], ["Prova 34 corsa", 1, 250, 315, 335]], "xp_somma_e_totale": [495, 495]}
--  12_data_da_definire            [["Prova 34 bici", true], ["Prova 34 corsa", false]]
-- Se compare «10_correzione» con un errore, la parte 6 non è andata: il resto vale lo stesso.
--
-- CALCOLI. Corsa: tutti partono da 250 (nessun rating, nessun tempo dichiarato), prime gare con rating: K = 120.
--   Classificati 5 (A, B, C, D arrivati; E ritirato, ultimo; F non partito non conta). Rating atteso di ognuno: 4 avversari
--   alla pari = 4 × 0,5 = 2. Punti veri: A 4, B 3, C 2, D 1, E 0. Variazione = 120 / 4 × (veri − 2), arrotondata: A +60, B +30,
--   C 0, D −30, E −60; +5 di benvenuto a chi arriva (prime 5 gare con rating): A 315, B 285, C 255, D 225, E 190. E resta in
--   Collina (si retrocede solo sotto 200 − 50 = 150). F non partito: niente rating (null), niente XP.
--   XP: arrivato 100 + km 5 × 5 = 25 + podio (60 / 40 / 25) + 1 per punto guadagnato (massimo 50) + prima gara 100:
--   A 100 + 25 + 60 + 50 + 100 = 335 · B 100 + 25 + 40 + 35 + 100 = 300 · C 100 + 25 + 25 + 5 + 100 = 255 · D 100 + 25 + 100 = 225.
--   Ritirato: 30 (i km di chi si ritira contano solo se scritti a mano o con i giri: qui 0).
-- Bici: 3 classificati, sotto i 5: rating fermo a 250 (non entra nello storico). XP: 100 + 20 km × 1 + podio; niente prima gara
--   (la corsa l'hanno già finita): A 180, B 160, C 145. A in tutto 335 + 180 = 515.
-- Correzione: B primo e A secondo, ognuno ricalcolato dallo stato che aveva prima della corsa: B prende i numeri che aveva A
--   (250 → 315, 335 XP) e A quelli che aveva B (250 → 285, 300 XP). La bici è un altro sport: non cambia. Totali: A 515 − 335
--   + 300 = 480; B 300 + 160 − 300 + 335 = 495.
