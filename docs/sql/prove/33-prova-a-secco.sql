-- PROVA A SECCO del blocco 33 (lavori automatici). Si esegue in coda al blocco 33 senza il suo «commit» finale: controlla
-- che pg_cron sia acceso e i tre lavori programmati, poi fa girare a mano le tre funzioni su dati finti e guarda cosa
-- cambiano. Alla fine un errore apposta annulla ogni cosa, blocco 33 compreso («ESITO {...}»). Valori attesi in fondo.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); ev uuid; n integer; j jsonb; o jsonb := '{}'::jsonb;
  w date := public.peaq_week_start(); runs_prima integer;
begin
  -- ══ 1. I LAVORI PROGRAMMATI
  o := o || jsonb_build_object(
    '01_pg_cron', (select coalesce(installed_version, 'non installato') from pg_available_extensions where name = 'pg_cron'),
    '02_lavori', (select jsonb_object_agg(jobname, schedule || ' · ' || command || ' · attivo ' || active) from cron.job where jobname like 'peaq-%'),
    '03_funzioni_chiamabili_dai_client', (select count(*) from pg_proc p where p.proname in ('peaq_cron_waitlist','peaq_cron_club_weeks','peaq_cron_retention')
       and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))));

  -- Tre atleti finti.
  insert into auth.users (id, email, created_at) values (a, 'prova33-a@peaq.invalid', now()), (b, 'prova33-b@peaq.invalid', now()), (c, 'prova33-c@peaq.invalid', now());
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at)
  values (a, 'prova33_a', 'it-padova', 'run', now()), (b, 'prova33_b', 'it-padova', 'run', now()), (c, 'prova33_c', 'it-padova', 'run', now());

  -- ══ 2. LISTA D'ATTESA: una gara con 1 posto; A aveva l'offerta, scaduta da 5 minuti; B aspetta.
  insert into public.events (title, discipline, starts_at, capacity, status, invite_only, date_tbd, signup_mode, signup_open, format, lap_m, price_cents)
  values ('Gara di prova 33', 'run', now() + interval '10 days', 1, 'draft', false, false, 'register', false, 'classic', 1000, 0) returning id into ev;
  insert into public.event_waves (event_id, number, leagues, starts_at) values (ev, 1, array['valle','collina','passo','cresta','vetta','peaq'], now() + interval '10 days');
  update public.events set status = 'published', signup_open = true where id = ev;
  insert into public.registrations (event_id, user_id, status, offered_until, updated_at) values (ev, a, 'offered', now() - interval '5 minutes', now() - interval '13 hours');
  insert into public.registrations (event_id, user_id, status, updated_at) values (ev, b, 'waiting', now() - interval '1 day');
  n := public.peaq_cron_waitlist();
  o := o || jsonb_build_object(
    '04_lista_gare_sistemate', n,
    '05_lista_stati', (select jsonb_object_agg(p.username, r.status || case when r.offered_until is not null then ' · scade tra ' || round(extract(epoch from r.offered_until - now()) / 3600) || ' ore' else '' end)
       from public.registrations r join public.athlete_profiles p on p.user_id = r.user_id where r.event_id = ev),
    '06_lista_avviso_a_b', (select count(*) from public.notifications where user_id = b and kind = 'waitlist_offer' and event_id = ev),
    '07_lista_registro', (select count(*) from public.activity_log where action = 'system.waitlist_expired' and target_id = ev::text));
  n := public.peaq_cron_waitlist();
  o := o || jsonb_build_object('08_lista_seconda_volta', n);

  -- ══ 3. CLASSIFICA DEI CLUB DELLA SETTIMANA
  select count(*) into runs_prima from public.club_rank_week_runs where week = w;
  n := public.peaq_cron_club_weeks();
  o := o || jsonb_build_object(
    '09_club_settimane_salvate', (select count(*) from public.club_rank_week_runs where week = w) - runs_prima,
    '10_club_chiavi', (select jsonb_agg(discipline || ':' || city_key order by discipline, city_key) from public.club_rank_week_runs where week = w));
  n := public.peaq_cron_club_weeks();
  o := o || jsonb_build_object('11_club_seconda_volta', n);
  o := o || jsonb_build_object('12_club_settimane_dopo_due_giri', (select count(*) from public.club_rank_week_runs where week = w) - runs_prima);

  -- ══ 4. CONSERVAZIONE: segnalazioni e sospensioni vecchie e recenti.
  insert into public.athlete_reports (reporter_id, reported_id, created_at) values (a, b, now() - interval '3 years'), (a, c, now() - interval '1 year');
  insert into public.content_reports (reporter_id, target_type, target_id, created_at) values (a, 'club', gen_random_uuid(), now() - interval '25 months'), (b, 'club', gen_random_uuid(), now() - interval '2 days');
  insert into public.account_suspensions (user_id, reason, suspended_at, lifted_at) values
    (b, 'prova vecchia', now() - interval '4 years', now() - interval '3 years'),
    (b, 'prova recente', now() - interval '6 months', now() - interval '5 months'),
    (c, 'prova in corso', now() - interval '3 years', null);
  j := public.peaq_cron_retention();
  o := o || jsonb_build_object(
    '13_conservazione_cancellate', j,
    '14_conservazione_restano', jsonb_build_object(
       'segnalazioni_atleti', (select count(*) from public.athlete_reports where reporter_id = a),
       'segnalazioni_contenuti', (select count(*) from public.content_reports where reporter_id in (a, b)),
       'sospensioni', (select jsonb_agg(reason order by reason) from public.account_suspensions where user_id in (b, c))),
    '15_conservazione_registro', (select count(*) from public.activity_log where action = 'system.retention' and created_at = now()),
    '16_conservazione_seconda_volta', public.peaq_cron_retention());

  raise exception 'ESITO %', o;
end $$;

-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI
--  01_pg_cron                          "1.6.4"            (la versione di Supabase)
--  02_lavori                           peaq-lista-attesa «*/15 * * * *», peaq-club-settimana «5 23 * * 0», peaq-conservazione «30 2 * * *», tutti attivo true
--  03_funzioni_chiamabili_dai_client   0
--  04_lista_gare_sistemate             1
--  05_lista_stati                      {"prova33_a": "expired", "prova33_b": "offered · scade tra 12 ore"}
--  06_lista_avviso_a_b                 1
--  07_lista_registro                   1
--  08_lista_seconda_volta              0                  (niente più offerte scadute)
--  09_club_settimane_salvate           2                  (Italia, corsa e bici: oggi non ci sono club attivi; 0 se la settimana era già salvata)
--  10_club_chiavi                      ["bike:", "run:"]  (più quelle salvate prima dall'app, se ce ne sono)
--  11_club_seconda_volta               0                  (la seconda volta non salva di nuovo)
--  12_club_settimane_dopo_due_giri     2
--  13_conservazione_cancellate         {"athlete_reports": 1, "content_reports": 1, "suspensions": 1}   (con il blocco 40 eseguito c'è anche "activity_log": 0)
--  14_conservazione_restano            {"segnalazioni_atleti": 1, "segnalazioni_contenuti": 1, "sospensioni": ["prova in corso", "prova recente"]}
--  15_conservazione_registro           1
--  16_conservazione_seconda_volta      {"athlete_reports": 0, "content_reports": 0, "suspensions": 0}   (con il blocco 40: anche "activity_log": 0)
