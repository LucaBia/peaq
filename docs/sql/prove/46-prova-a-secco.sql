-- PROVA A SECCO del blocco 46 (km a settimana degli iscritti). Si esegue in coda al blocco 46 senza il suo «commit»
-- finale. Atleti e gara finti; alla fine un errore apposta annulla ogni cosa («ESITO {...}»). Valori attesi in fondo.
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); fuori uuid := gen_random_uuid();
  e1 uuid; o jsonb := '{}'::jsonb;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);

  insert into auth.users (id, email) values (a, 'prova46-a@peaq.invalid'), (b, 'prova46-b@peaq.invalid'), (c, 'prova46-c@peaq.invalid'), (fuori, 'prova46-f@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova46_a', 'it-padova', 'run', 9461, now()), (b, 'prova46_b', 'it-padova', 'run', 9462, now()),
         (c, 'prova46_c', 'it-padova', 'run', 9463, now()), (fuori, 'prova46_f', 'it-padova', 'run', 9464, now());
  -- A: «Non lo so», 10–25 km di corsa. B: tempo dichiarato. C: ha saltato la domanda (nessuna riga). Fuori: non iscritto.
  insert into public.athlete_performance (user_id, run_weekly_band, bike_weekly_band) values (a, 2, 4), (fuori, 3, null)
    on conflict (user_id) do update set run_weekly_band = excluded.run_weekly_band, bike_weekly_band = excluded.bike_weekly_band;
  insert into public.athlete_performance (user_id, run_distance_km, run_time_seconds) values (b, 5, 1500)
    on conflict (user_id) do update set run_distance_km = 5, run_time_seconds = 1500, run_weekly_band = null, bike_weekly_band = null;
  delete from public.athlete_performance where user_id = c;

  insert into public.events (title, discipline, starts_at, status) values ('Prova 46 · gara', 'run', now() + interval '10 days', 'draft') returning id into e1;
  insert into public.registrations (event_id, user_id, status) values (e1, a, 'confirmed'), (e1, b, 'confirmed'), (e1, c, 'waiting');

  o := o || jsonb_build_object(
    '01_righe', (select count(*) from public.admin_event_weekly(e1)),
    '02_fasce', (select jsonb_object_agg(p.username, jsonb_build_array(w.run_weekly_band, w.bike_weekly_band))
      from public.admin_event_weekly(e1) w join public.athlete_profiles p on p.user_id = w.user_id),
    '03_non_iscritto_assente', (select count(*) from public.admin_event_weekly(e1) w where w.user_id = fuori));

  -- Solo gli admin.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin perform count(*) from public.admin_event_weekly(e1); o := o || '{"04_atleta":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('04_atleta', sqlerrm); end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '05_permesso_anon', has_function_privilege('anon', 'public.admin_event_weekly(uuid)', 'execute'),
    '06_pilota_intatta', (select status = 'published' and not signup_open from public.events where id = '431dd231-6d5a-4d22-99e7-b68c03f0eb5f'));

  raise exception 'ESITO %', o;
end $$;

-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI
--  01_righe                  3
--  02_fasce                  {"prova46_a": [2, 4], "prova46_b": [null, null], "prova46_c": [null, null]}
--  03_non_iscritto_assente   0
--  04_atleta                 "forbidden"
--  05_permesso_anon          false
--  06_pilota_intatta         true
