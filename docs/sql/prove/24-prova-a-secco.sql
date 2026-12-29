-- PROVA A SECCO del blocco 24 (numeri e date delle gare per la scheda Eventi). Atleti e gare finti; alla fine un errore
-- apposta annulla tutto («ESITO {...}»). Da sola (dopo il blocco 24) o in coda al blocco 24 senza «commit».
-- A e C sono alla Tappa 1, B alla Tappa 3 (iscrizione un giorno prima). C resta in lista d'attesa.
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  ev uuid; ev2 uuid; ev3 uuid; ev4 uuid; ev5 uuid; o jsonb := '{}'::jsonb; x text;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid'), (b, 'prova-b@peaq.invalid'), (c, 'prova-c@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', 'it-padova', 'run', 9001, now()), (b, 'prova_b', 'IT', 'it-padova', 'run', 9002, now()),
         (c, 'prova_c', 'IT', 'it-padova', 'run', 9003, now());
  insert into public.athlete_progression (user_id) values (a), (b), (c) on conflict do nothing;
  update public.athlete_progression set level = 3 where user_id = b;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity)
  values ('Gara con due posti', 'run', now() + interval '10 days', 'published', 'register', true, 2) returning id into ev;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open)
  values ('Gara tra 40 giorni', 'run', now() + interval '40 days', 'published', 'register', true) returning id into ev2;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity)
  values ('Gara con conferma gratuita', 'run', now() + interval '10 days', 'published', 'choose_league', true, 25) returning id into ev3;
  insert into public.events (title, discipline, starts_at, date_tbd, status, signup_mode, signup_open)
  values ('Gara con data da definire', 'run', now() + interval '300 days', true, 'published', 'register', true) returning id into ev4;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open)
  values ('Gara in bozza', 'run', now() + interval '10 days', 'draft', 'register', true) returning id into ev5;

  -- 1. A e B prendono i due posti (gara gratuita: confermati subito), C va in lista d'attesa.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ev, null, 'Mamma', '3331234567');
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  x := x || ' / ' || public.register_for_event(ev, null, 'Papà', '3331234567');
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  x := x || ' / ' || public.register_for_event(ev, null, 'Zia', '3331234567');
  o := o || jsonb_build_object('01_A_B_C', x);
  -- Una presenza segnata a mano nella gara con conferma gratuita (come farebbe un admin dal pannello).
  perform set_config('role', 'postgres', true);
  insert into public.registrations (event_id, user_id, status, source) values (ev3, a, 'confirmed', 'admin');
  perform set_config('role', 'authenticated', true);

  -- 2. Cosa vede C (Tappa 1): posti presi e lista d'attesa; le date solo dove c'è l'iscrizione completa e una data.
  --    (Le scritture sono finite sopra: da qui in poi solo letture, ognuna vede tutto.)
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '02_gara_piena', (select s.taken || ' presi · ' || s.waiting || ' in attesa' from public.events_summary() s where s.event_id = ev),
    '03_chiude_24_ore_prima', (select coalesce(s.closes_at = e.starts_at - interval '24 hours', false) from public.events_summary() s join public.events e on e.id = s.event_id where s.event_id = ev2),
    '04_Tappa_1_nessun_anticipo', (select (s.opens_at_all - s.opens_at)::text from public.events_summary() s where s.event_id = ev2),
    '05_apre_28_giorni_prima', (select coalesce(s.opens_at_all = e.starts_at - interval '28 days', false) from public.events_summary() s join public.events e on e.id = s.event_id where s.event_id = ev2),
    '06_conferma_gratuita', (select s.taken || ' presi · date ' || coalesce(s.opens_at::text, 'nessuna') from public.events_summary() s where s.event_id = ev3),
    '07_data_da_definire', (select coalesce(s.opens_at::text, 'nessuna') || ' / ' || coalesce(s.closes_at::text, 'nessuna') from public.events_summary() s where s.event_id = ev4),
    '08_gara_in_bozza', (select count(*) from public.events_summary() s where s.event_id = ev5));
  -- 3. B (Tappa 3) vede la sua apertura un giorno prima di quella per tutti, uguale a quella di event_registration.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '09_Tappa_3_anticipo', (select (s.opens_at_all - s.opens_at)::text from public.events_summary() s where s.event_id = ev2),
    '10_stessa_data_di_event_registration', (select coalesce(s.opens_at = (public.event_registration(ev2)->>'opens_at')::timestamptz, false) from public.events_summary() s where s.event_id = ev2));
  -- 4. Senza accesso la funzione non si può chiamare.
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin perform count(*) from public.events_summary(); o := o || '{"11_senza_accesso":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('11_senza_accesso', sqlerrm); end;
  perform set_config('role', 'postgres', true);
  raise exception 'ESITO %', o;
end $$;
