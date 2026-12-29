-- PROVA A SECCO del blocco 37 (avvisi «Nuova Tappa» con XP e gara, «Lobby aperta», «Nuove gare»). Si esegue in coda al
-- blocco 37 senza il suo «commit» finale. Atleti e gare finti; alla fine un errore apposta annulla tutto («ESITO {...}»).
-- Attenzione: sul database vero i lavori toccano anche gli atleti veri (avvisi che poi si annullano con l'errore finale);
-- per questo i controlli contano solo gli avvisi dei tre atleti finti. Valori attesi in fondo.
do $$
declare
  a uuid := gen_random_uuid();  -- corsa, ha un posto nella gara tra 20 ore
  b uuid := gen_random_uuid();  -- bici
  c uuid := gen_random_uuid();  -- corsa, spegne «Nuove gare» e «Apertura lobby»
  ev_a uuid; ev_b uuid; lobby uuid; lontana uuid; bozza uuid; su_invito uuid; sport_bici uuid; futura uuid;
  o jsonb := '{}'::jsonb; n integer;
begin
  insert into auth.users (id, email) values (a, 'prova37-a@peaq.invalid'), (b, 'prova37-b@peaq.invalid'), (c, 'prova37-c@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at) values
    (a, 'prova37_a', 'it-padova', 'run', now()), (b, 'prova37_b', 'it-padova', 'bike', now()), (c, 'prova37_c', 'it-padova', 'run', now());
  insert into public.athlete_progression (user_id) values (a), (b), (c) on conflict do nothing;

  -- ══ 1. «Nuova Tappa» con XP e gara.
  insert into public.events (title, discipline, starts_at, status) values ('Prova 37 · gara A', 'run', now() - interval '2 days', 'published') returning id into ev_a;
  insert into public.events (title, discipline, starts_at, status) values ('Prova 37 · gara B', 'run', now() - interval '1 day', 'published') returning id into ev_b;
  insert into public.results (event_id, user_id, discipline, status, position_wave, version, state) values (ev_a, a, 'run', 'finished', 1, 1, 'preview');
  insert into public.results (event_id, user_id, discipline, status, position_wave, version, state) values (ev_b, a, 'run', 'finished', 1, 1, 'preview');
  -- Senza il blocco della gara, con due gare in anteprima: non è chiaro quale, la gara e gli XP non si scrivono.
  update public.athlete_progression set xp = 252, level = 2 where user_id = a;
  o := o || jsonb_build_object('01_senza_blocco', (select jsonb_build_object('stage', stage, 'event', event_id, 'xp', xp_gained) from public.notifications where user_id = a and kind = 'new_stage' and stage = 2));
  -- Con il blocco della gara A (come fa admin_publish_results): gara A e XP presi (252 -> 500 = 248).
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || ev_a::text));
  update public.athlete_progression set xp = 500, level = 3 where user_id = a;
  o := o || jsonb_build_object('02_con_blocco', (select jsonb_build_object('stage', stage, 'event_e_A', event_id = ev_a, 'xp', xp_gained) from public.notifications where user_id = a and kind = 'new_stage' and stage = 3));
  -- Senza gare in anteprima (B): niente gara e niente XP, ma l'avviso c'è.
  update public.athlete_progression set xp = 300, level = 2 where user_id = b;
  o := o || jsonb_build_object('03_senza_gara', (select jsonb_build_object('stage', stage, 'event', event_id, 'xp', xp_gained) from public.notifications where user_id = b and kind = 'new_stage'));
  -- Una Tappa che scende toglie l'avviso (come prima).
  update public.athlete_progression set level = 2 where user_id = a;
  o := o || jsonb_build_object('04_scesa_a_2', (select jsonb_agg(stage order by stage) from public.notifications where user_id = a and kind = 'new_stage'));

  -- ══ 2. «Lobby aperta».
  insert into public.events (title, discipline, starts_at, status) values ('Prova 37 · lobby aperta', 'run', now() + interval '20 hours', 'published') returning id into lobby;
  insert into public.events (title, discipline, starts_at, status) values ('Prova 37 · lobby lontana', 'run', now() + interval '3 days', 'published') returning id into lontana;
  insert into public.registrations (event_id, user_id, status) values (lobby, a, 'confirmed'), (lontana, a, 'confirmed'), (lobby, c, 'waiting');
  n := public.peaq_cron_lobby_open();
  o := o || jsonb_build_object('05_avvisi_dei_tre_finti', (select count(*) from public.notifications where kind = 'lobby_open' and user_id in (a, b, c)),
    '06_solo_a_per_la_gara_con_lobby_aperta', (select jsonb_agg(user_id = a and event_id = lobby) from public.notifications where kind = 'lobby_open' and user_id in (a, b, c)));
  n := public.peaq_cron_lobby_open();
  o := o || jsonb_build_object('07_seconda_volta_per_i_finti', (select count(*) from public.notifications where kind = 'lobby_open' and user_id in (a, b, c)),
    '08_registro_scritto', (select count(*) >= 1 from public.activity_log where action = 'system.lobby_open'));

  -- ══ 3. «Nuove gare».
  -- Posti e una partenza: senza, la lista di controllo del blocco 29 non lascia pubblicare (publish_incomplete).
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity) values ('Prova 37 · bozza', 'run', now() + interval '30 days', 'draft', 'register', false, 30) returning id into bozza;
  insert into public.event_waves (event_id, number, leagues, starts_at) values (bozza, 1, array['valle','collina','passo','cresta','vetta','peaq'], now() + interval '30 days');
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, invite_only) values ('Prova 37 · su invito', 'run', now() + interval '30 days', 'published', 'register', true, true) returning id into su_invito;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open) values ('Prova 37 · bici', 'bike', now() + interval '30 days', 'published', 'register', true) returning id into sport_bici;
  o := o || jsonb_build_object('09_bozza_e_su_invito_niente', (select count(*) from public.notifications where kind = 'new_race' and event_id in (bozza, su_invito)),
    '10_bici_solo_a_B', (select jsonb_agg(p.username order by p.username) from public.notifications n join public.athlete_profiles p on p.user_id = n.user_id where n.kind = 'new_race' and n.event_id = sport_bici and n.user_id in (a, b, c)));
  -- Pubblicata dopo (bozza -> pubblicata con le iscrizioni aperte): A e C, non B. Chiudere e riaprire non ripete.
  update public.events set status = 'published', signup_open = true where id = bozza;
  update public.events set title = 'Prova 37 · bozza uscita' where id = bozza;
  update public.events set signup_open = false where id = bozza;
  update public.events set signup_open = true where id = bozza;
  o := o || jsonb_build_object('11_corsa_a_A_e_C', (select jsonb_agg(p.username order by p.username) from public.notifications n join public.athlete_profiles p on p.user_id = n.user_id where n.kind = 'new_race' and n.event_id = bozza and n.user_id in (a, b, c)),
    '12_una_sola_volta', (select max(k) from (select count(*) k from public.notifications where kind = 'new_race' and event_id = bozza group by user_id) x));
  -- Chi ha già un posto non riceve l'avviso.
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity) values ('Prova 37 · futura', 'run', now() + interval '40 days', 'draft', 'register', true, 30) returning id into futura;
  insert into public.event_waves (event_id, number, leagues, starts_at) values (futura, 1, array['valle','collina','passo','cresta','vetta','peaq'], now() + interval '40 days');
  insert into public.registrations (event_id, user_id, status) values (futura, a, 'confirmed');
  -- In bozza le iscrizioni sono sempre chiuse (events_guard, blocco 29): si aprono pubblicando, come fa il pannello.
  update public.events set status = 'published', signup_open = true where id = futura;
  o := o || jsonb_build_object('13_chi_ha_gia_un_posto', (select jsonb_agg(p.username order by p.username) from public.notifications n join public.athlete_profiles p on p.user_id = n.user_id where n.kind = 'new_race' and n.event_id = futura and n.user_id in (a, b, c)));

  -- ══ 4. Gli interruttori valgono nell'elenco; i tipi sono nell'elenco chiuso.
  insert into public.notifications (user_id, kind, event_id) values (c, 'lobby_open', lobby);
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('14_C_senza_scelte_vede', (select jsonb_agg(m.kind order by m.kind) from public.my_notifications() m where m.kind in ('lobby_open', 'new_race')));
  perform set_config('role', 'postgres', true);
  insert into public.notification_preferences (user_id, new_events, lobby_opening, results) values (c, false, false, false);
  o := o || jsonb_build_object('15_new_races_acceso_in_partenza', (select new_races from public.notification_preferences where user_id = c));
  perform set_config('role', 'authenticated', true);
  o := o || jsonb_build_object('16_C_lobby_spenta', (select jsonb_agg(m.kind order by m.kind) from public.my_notifications() m where m.kind in ('lobby_open', 'new_race')));
  perform set_config('role', 'postgres', true);
  update public.notification_preferences set new_races = false where user_id = c;
  perform set_config('role', 'authenticated', true);
  o := o || jsonb_build_object('17_C_tutto_spento', (select count(*) from public.my_notifications() m where m.kind in ('lobby_open', 'new_race')));
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('18_permessi', jsonb_build_object(
    'cron_lobby_atleti', has_function_privilege('authenticated', 'public.peaq_cron_lobby_open()', 'execute'),
    'lavoro_programmato', (select schedule from cron.job where jobname = 'peaq-lobby-aperta'),
    'tipi', (select pg_get_constraintdef(k.oid) like '%lobby_open%' and pg_get_constraintdef(k.oid) like '%new_race%' and pg_get_constraintdef(k.oid) like '%new_stage%' and pg_get_constraintdef(k.oid) like '%event_message%' from pg_constraint k where k.conrelid = 'public.notifications'::regclass and k.conname = 'notifications_kind_check')));
  raise exception 'ESITO %', o;
end $$;

-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI
--  01_senza_blocco                         {"stage": 2, "event": null, "xp": null}   (due gare in anteprima, nessun blocco: non è chiaro)
--  02_con_blocco                           {"stage": 3, "event_e_A": true, "xp": 248} (500 - 252)
--  03_senza_gara                           {"stage": 2, "event": null, "xp": null}
--  04_scesa_a_2                            [2]
--  05_avvisi_dei_tre_finti                 1   (solo A: gara con lobby aperta; la gara tra 3 giorni no; C in lista d'attesa no)
--  06_solo_a_per_la_gara_con_lobby_aperta  [true]
--  07_seconda_volta_per_i_finti            1   (invariato)
--  08_registro_scritto                     true
--  09_bozza_e_su_invito_niente             0
--  10_bici_solo_a_B                        ["prova37_b"]
--  11_corsa_a_A_e_C                        ["prova37_a", "prova37_c"]
--  12_una_sola_volta                       1
--  13_chi_ha_gia_un_posto                  ["prova37_c"]
--  14_C_senza_scelte_vede                  ["lobby_open", "new_race", "new_race"]   (bozza uscita e futura, più la lobby aggiunta a mano)
--  15_new_races_acceso_in_partenza         true
--  16_C_lobby_spenta                       ["new_race", "new_race"]
--  17_C_tutto_spento                       0
--  18_permessi                             {"cron_lobby_atleti": false, "lavoro_programmato": "*/15 * * * *", "tipi": true}
