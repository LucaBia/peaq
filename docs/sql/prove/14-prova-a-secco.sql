-- PROVA A SECCO del blocco 14 (percorso Komoot). Una gara finta; alla fine un errore apposta annulla tutto
-- e il risultato si legge nel testo dell'errore («ESITO {...}»). Da sola (dopo il blocco 14) o in coda al blocco 14 senza «commit».
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); ev uuid; o jsonb := '{}'::jsonb; bad text;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email) values (a, 'prova-a@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', 'it-padova', 'run', 9001, now());

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  -- 1. Link validi: semplice, con lingua, condiviso con link, komoot.de.
  insert into public.events (title, discipline, starts_at, status, route_url)
  values ('Gara di prova', 'run', now() + interval '10 days', 'published', 'https://www.komoot.com/tour/123456789') returning id into ev;
  update public.events set route_url = 'https://www.komoot.com/it-it/tour/123456789?share_token=abcDEF123&ref=wtd' where id = ev;
  update public.events set route_url = 'https://komoot.de/tour/42' where id = ev;
  update public.events set route_url = null where id = ev;
  update public.events set route_url = 'https://www.komoot.com/tour/123456789/embed?profile=1' where id = ev;
  o := o || jsonb_build_object('01_link_validi', (select route_url from public.events where id = ev));

  -- 2. Link rifiutati: http, altro sito, non un giro, troppo lungo.
  foreach bad in array array['http://www.komoot.com/tour/1', 'https://www.strava.com/routes/1', 'https://www.komoot.com/user/123',
    'https://evil.com/?x=https://www.komoot.com/tour/1', 'https://www.komoot.com.evil.com/tour/1', 'javascript:alert(1)',
    'https://www.komoot.com/tour/1?x=' || repeat('a', 500)] loop
    begin
      update public.events set route_url = bad where id = ev;
      o := o || jsonb_build_object('02_rifiutato_' || left(bad, 40), 'PERMESSO (male)');
    exception when check_violation then o := o || jsonb_build_object('02_rifiutato_' || left(bad, 40), 'rifiutato');
    end;
  end loop;

  -- 3. Nel registro: un «event.update» per ogni cambio andato a buon fine.
  o := o || jsonb_build_object('03_registro', (select count(*) from public.activity_log where target_id = ev::text and action = 'event.update'));

  -- 4. Un atleta lo legge sulla gara pubblicata ma non lo può cambiare.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('04_atleta_legge', (select route_url from public.events where id = ev));
  update public.events set route_url = 'https://www.komoot.com/tour/1' where id = ev;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('05_atleta_non_cambia', (select route_url from public.events where id = ev));

  -- 5. Un visitatore senza accesso lo legge solo se la gara è pubblicata.
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
  o := o || jsonb_build_object('06_visitatore_gara_pubblicata', (select route_url from public.events where id = ev));
  perform set_config('role', 'postgres', true);
  update public.events set status = 'draft' where id = ev;
  perform set_config('role', 'anon', true);
  o := o || jsonb_build_object('07_visitatore_bozza', (select count(*) from public.events where id = ev));
  perform set_config('role', 'postgres', true);
  raise exception 'ESITO %', o;
end $$;
