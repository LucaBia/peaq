-- PROVA A SECCO del blocco 18. Atleti e gare finti; alla fine un errore apposta annulla tutto («ESITO {...}»).
do $$
declare
  adm uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); n uuid := gen_random_uuid(); ev uuid; ev1 uuid; o jsonb := '{}'::jsonb; code text;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  insert into auth.users (id, email, created_at) values (a, 'prova-a@peaq.invalid', now() - interval '30 days'), (b, 'prova-b@peaq.invalid', now() - interval '30 days'), (n, 'prova-n@peaq.invalid', now());
  insert into public.athlete_profiles (user_id, username, nationality, city_id, discipline, bib_number, onboarding_completed_at)
  values (a, 'prova_a', 'IT', 'it-padova', 'run', 9001, now()), (b, 'prova_b', 'IT', 'it-padova', 'run', 9002, now()), (n, 'prova_n', 'IT', 'it-padova', 'run', 9003, now());
  insert into public.athlete_ratings (user_id, discipline) values (a, 'run') on conflict do nothing;
  update public.athlete_ratings set rating = 420, league = 'passo' where user_id = a and discipline = 'run';

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open) values ('Tre partenze', 'run', now() + interval '10 days', 'published', 'choose_league', true) returning id into ev;
  perform public.admin_set_event_waves(ev, '[{"leagues":["collina"]},{"leagues":["passo"]},{"leagues":["cresta"]}]'::jsonb);
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open) values ('Una partenza', 'run', now() + interval '10 days', 'published', 'choose_league', true) returning id into ev1;
  perform public.admin_set_event_waves(ev1, '[{"leagues":["collina"]}]'::jsonb);
  update public.events set signup_open = true where id in (ev, ev1);

  -- 1. Atleta Passo: Collina no, Cresta no, Passo sì; nella gara con una sola partenza (Collina) sì.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  begin perform public.confirm_presence(ev, 'collina'); o := o || '{"01_passo_parte_in_collina":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('01_passo_parte_in_collina', sqlerrm); end;
  begin perform public.confirm_presence(ev, 'cresta'); o := o || '{"02_passo_parte_in_cresta":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('02_passo_parte_in_cresta', sqlerrm); end;
  perform public.confirm_presence(ev, 'passo');
  perform public.confirm_presence(ev1, 'collina');
  o := o || jsonb_build_object('03_confermate', (select count(*) from public.registrations where user_id = a and status = 'confirmed'));
  -- 2. Senza rating di corsa: parte in Collina.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('role', 'postgres', true);
  delete from public.athlete_ratings where user_id = b;
  perform set_config('role', 'authenticated', true);
  perform public.confirm_presence(ev, 'collina');
  o := o || jsonb_build_object('04_senza_rating_collina', (select league_snapshot from public.registrations where user_id = b and event_id = ev));

  -- 3. Inviti: account di 30 giorni no, account nuovo sì.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  code := public.my_invite_code();
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('05_invito_account_vecchio', public.accept_invite(code));
  perform set_config('request.jwt.claims', json_build_object('sub', n, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('06_invito_account_nuovo', public.accept_invite(code));
  perform set_config('role', 'postgres', true);
  raise exception 'ESITO %', o;
end $$;
