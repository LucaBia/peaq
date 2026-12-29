-- PROVA A SECCO del blocco 13 (statistiche pubbliche di un atleta). Atleti e gare finti; alla fine un errore apposta annulla tutto
-- e il risultato si legge nel testo dell'errore («ESITO {...}»). Da sola (dopo il blocco 13) o in coda al blocco 13 senza «commit».
-- A guarda, B è l'atleta guardato (tre gare vere, una in anteprima, una da squalificato), C blocca B, D non ha finito la registrazione.
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); d uuid := gen_random_uuid();
  e1 uuid; e2 uuid; e3 uuid; e4 uuid; e5 uuid; o jsonb := '{}'::jsonb; s jsonb;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid'), (b, 'prova-b@peaq.invalid'), (c, 'prova-c@peaq.invalid'), (d, 'prova-d@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', 'it-padova', 'run', 9001, now()), (b, 'prova_b', 'IT', 'it-padova', 'run', 9002, now()),
         (c, 'prova_c', 'IT', 'it-padova', 'run', 9003, now()), (d, 'prova_d', 'IT', 'it-padova', 'run', 9004, null);
  insert into public.athlete_ratings (user_id, discipline) values (a, 'run'), (b, 'run'), (c, 'run');
  -- In classifica a Padova: A primo, B secondo (rating più alti di chiunque), C senza gare e quindi fuori.
  update public.athlete_ratings set rating = 999, league = 'peaq', placement_races_completed = 1 where user_id = a;
  update public.athlete_ratings set rating = 998, league = 'peaq', placement_races_completed = 2 where user_id = b;
  insert into public.follows (follower_id, followed_id) values (b, a);

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Prova 5K', 'run', now() - interval '30 days', 'published', 5000) returning id into e1;
  insert into public.events (title, discipline, starts_at, status, format, lap_m) values ('Prova a eliminazione', 'run', now() - interval '20 days', 'published', 'elimination', 700) returning id into e2;
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Prova ritiro', 'run', now() - interval '10 days', 'published', 10000) returning id into e3;
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Prova in anteprima', 'run', now() - interval '5 days', 'published', 5000) returning id into e4;
  insert into public.events (title, discipline, starts_at, status, distance_m) values ('Prova squalifica', 'run', now() - interval '3 days', 'published', 5000) returning id into e5;

  perform set_config('role', 'postgres', true);
  insert into public.results (event_id, user_id, discipline, status, position_wave, km, rating_before, rating_after, state, published_at) values
    (e1, b, 'run', 'finished', 1, null, 400, 430, 'published', now()),
    (e2, b, 'run', 'finished', 4, 3.5, 430, 420, 'published', now()),
    (e3, b, 'run', 'dnf', null, 2, null, null, 'published', now()),
    (e4, b, 'run', 'finished', 1, null, 420, 480, 'preview', null),
    (e5, b, 'run', 'dsq', null, null, null, null, 'published', now());
  insert into public.rating_history (user_id, discipline, event_id, rating_before, rating_after, reason, created_at) values
    (b, 'run', e1, 400, 430, 'race', now() - interval '30 days'),
    (b, 'run', e2, 430, 420, 'race', now() - interval '20 days'),
    (b, 'run', null, 420, 998, 'manual', now() - interval '1 day');

  -- 1. A guarda B: tutto quello che serve alla pagina, e niente di più.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  s := public.athlete_stats(b);
  o := o || jsonb_build_object(
    '01_campi', (select jsonb_agg(k order by k) from jsonb_object_keys(s) k),
    '02_ti_segue', s->'follows_me',
    '03_posizione_in_citta', s->'city_rank',
    '04_iscritto_dal_presente', s->>'member_since' is not null,
    '05_andamento', (select jsonb_agg(jsonb_build_array(p->'rating', p->'delta', p->'event_title')) from jsonb_array_elements(s->'points') p),
    '06_gare', (select jsonb_agg(jsonb_build_array(r->'event_title', r->'status', r->'position', r->'km', r->'delta')) from jsonb_array_elements(s->'results') r),
    '07_campi_di_una_gara', (select jsonb_agg(k order by k) from jsonb_object_keys(s->'results'->0) k));
  -- 2. Chi non c'è: D non ha finito la registrazione; A guarda sé stesso; C (senza gare) non è in classifica.
  o := o || jsonb_build_object('08_non_registrato', public.athlete_stats(d), '09_se_stesso', public.athlete_stats(a)->'city_rank',
    '10_senza_gare', jsonb_build_array(public.athlete_stats(c)->'city_rank', public.athlete_stats(c)->'results', public.athlete_stats(c)->'follows_me'));

  -- 3. Blocco: né chi blocca né chi è bloccato vede le statistiche dell'altro.
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform public.block_athlete(b);
  o := o || jsonb_build_object('11_c_ha_bloccato_b', public.athlete_stats(b));
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('12_b_bloccato_da_c', public.athlete_stats(c));

  -- 4. Profilo non pubblico: gli altri non vedono niente, l'atleta vede il suo.
  perform set_config('role', 'postgres', true);
  insert into public.athlete_settings (user_id, public_profile) values (b, false) on conflict (user_id) do update set public_profile = false;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('13_profilo_non_pubblico', public.athlete_stats(b));
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('14_il_proprio_profilo_non_pubblico', jsonb_array_length(public.athlete_stats(b)->'results'));

  -- 5. Senza accesso: la funzione non si può nemmeno chiamare.
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
  begin perform public.athlete_stats(b); o := o || '{"15_senza_accesso":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('15_senza_accesso', sqlerrm); end;
  perform set_config('role', 'postgres', true);
  raise exception 'ESITO %', o;
end $$;
