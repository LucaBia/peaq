-- PROVA A SECCO del blocco 51 (telefoni per le notifiche push). Si esegue in coda al blocco 51 senza il suo «commit»
-- finale. Due atleti finti («prova51…»); alla fine un errore apposta annulla ogni cosa, blocco 51 compreso
-- («ESITO {...}»). Le funzioni sono chiamate con il ruolo «authenticated», come dall'app. Valori attesi in fondo.
do $$
declare
  adm uuid; pilota uuid := '431dd231-6d5a-4d22-99e7-b68c03f0eb5f'; pil0 text;
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  t1 constant text := 'prova51-' || repeat('a', 56); t2 constant text := 'prova51-' || repeat('b', 56);
  log0 integer; n integer; i integer; esito text; esito2 text; esito3 text; esito4 text; ok boolean; ok2 boolean; o jsonb := '{}'::jsonb;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  select md5(to_jsonb(e)::text) into pil0 from public.events e where e.id = pilota;
  insert into auth.users (id, email) values (a, 'prova51-a@peaq.invalid'), (b, 'prova51-b@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at)
    values (a, 'prova51_a', 'it-padova', 'run', now() - interval '30 days'), (b, 'prova51_b', 'it-padova', 'run', now() - interval '30 days');
  select count(*) into log0 from public.activity_log;

  -- ══ 1. Senza accesso e con dati sbagliati: rifiutato.
  perform set_config('request.jwt.claims', '{}', true);
  perform set_config('role', 'authenticated', true);
  begin perform public.register_push_device(t1, 'ios', 'it'); esito := 'REGISTRATO (male)'; exception when others then esito := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin perform public.register_push_device('corto', 'ios', 'it'); esito2 := 'REGISTRATO (male)'; exception when others then esito2 := sqlerrm; end;
  begin perform public.register_push_device(repeat('a', 20) || ' ' || repeat('b', 20), 'ios', 'it'); esito3 := 'REGISTRATO (male)'; exception when others then esito3 := sqlerrm; end;
  begin perform public.register_push_device(t1, 'windows', 'it'); esito4 := 'REGISTRATO (male)'; exception when others then esito4 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('01_rifiuti', jsonb_build_array(esito, esito2, esito3, esito4, (select count(*) from public.push_devices where token like 'prova51-%')));

  -- ══ 2. L'atleta a registra il telefono, due volte: una riga sola, una voce sola nel registro, mai il token.
  perform set_config('role', 'authenticated', true);
  perform public.register_push_device(t1, 'ios', 'it');
  perform public.register_push_device('  ' || t1 || '  ', 'IOS', 'en-GB');
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('02_registra_due_volte', jsonb_build_array(
    (select count(*) from public.push_devices where token = t1),
    (select d.platform || ' · ' || d.locale || ' · ' || (d.user_id = a) from public.push_devices d where d.token = t1),
    (select count(*) from public.activity_log l where l.action = 'push.register' and l.target_id = a::text),
    (select count(*) from public.activity_log l where l.action like 'push.%' and l.details::text like '%prova51-%')));

  -- ══ 3. Lo stesso telefono passa all'atleta b: la riga cambia padrone, a non può toglierla, b sì.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  perform public.register_push_device(t1, 'ios', null);
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('03_cambia_account', jsonb_build_array(
    (select count(*) from public.push_devices where token = t1),
    (select d.user_id = b from public.push_devices d where d.token = t1),
    (select d.locale from public.push_devices d where d.token = t1)));
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  ok := public.unregister_push_device(t1);
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  ok2 := public.unregister_push_device(t1);
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('04_togli', jsonb_build_array(ok, ok2, (select count(*) from public.push_devices where token = t1)));

  -- ══ 4. Al massimo 10 telefoni: l'undicesimo fa uscire il più vecchio.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  for i in 1..11 loop
    perform set_config('role', 'authenticated', true);
    perform public.register_push_device('prova51-tel-' || lpad(i::text, 2, '0') || repeat('c', 40), 'ios', 'it');
    perform set_config('role', 'postgres', true);
    update public.push_devices set last_seen_at = now() - make_interval(mins => 20 - i) where token like 'prova51-tel-' || lpad(i::text, 2, '0') || '%';
  end loop;
  o := o || jsonb_build_object('05_massimo_dieci', jsonb_build_array(
    (select count(*) from public.push_devices where user_id = a),
    (select count(*) from public.push_devices where token like 'prova51-tel-01%'),
    (select count(*) from public.push_devices where token like 'prova51-tel-11%')));

  -- ══ 5. La tabella non si legge dall'app; con l'account spariscono i suoi telefoni.
  perform set_config('role', 'authenticated', true);
  begin select count(*) into n from public.push_devices; esito := 'LETTA (male)'; exception when insufficient_privilege then esito := 'permesso negato'; when others then esito := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  perform set_config('role', 'anon', true);
  begin select count(*) into n from public.push_devices; esito2 := 'LETTA (male)'; exception when insufficient_privilege then esito2 := 'permesso negato'; when others then esito2 := sqlerrm; end;
  begin perform public.register_push_device(t2, 'ios', 'it'); esito3 := 'REGISTRATO (male)'; exception when insufficient_privilege then esito3 := 'permesso negato'; when others then esito3 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  delete from public.athlete_profiles where user_id = a;
  delete from auth.users where id = a;
  o := o || jsonb_build_object(
    '06_permessi', jsonb_build_array(esito, esito2, esito3,
      (select c.relrowsecurity from pg_class c where c.oid = 'public.push_devices'::regclass),
      (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = 'push_devices')),
    '07_con_l_account_spariscono', (select count(*) from public.push_devices where user_id = a),
    '08_registro', jsonb_build_object(
      'push.register', (select count(*) from public.activity_log l where l.action = 'push.register' and l.target_id in (a::text, b::text)),
      'push.unregister', (select count(*) from public.activity_log l where l.action = 'push.unregister' and l.target_id in (a::text, b::text)),
      'token_nel_registro', (select count(*) from public.activity_log l where l.details::text like '%prova51-%')),
    '09_pilota_intatta', (select md5(to_jsonb(e)::text) from public.events e where e.id = pilota) = pil0);

  raise exception 'ESITO %', o;
end $$;

-- VALORI ATTESI
--  01_rifiuti                    ["not_authenticated", "invalid_token", "invalid_token", "invalid_platform", 0]
--  02_registra_due_volte         [1, "ios · en · true", 1, 0]   (una riga, una voce nel registro, mai il token)
--  03_cambia_account             [1, true, "en"]   (la lingua resta quella di prima se chi registra non la dice)
--  04_togli                      [false, true, 0]
--  05_massimo_dieci              [10, 0, 1]
--  06_permessi                   ["permesso negato", "permesso negato", "permesso negato", true, 0]
--  07_con_l_account_spariscono   0
--  08_registro                   {"push.register": 13, "push.unregister": 1, "token_nel_registro": 0}
--                                (a registra il primo telefono, b lo prende, poi a ne registra altri 11)
--  09_pilota_intatta             true
