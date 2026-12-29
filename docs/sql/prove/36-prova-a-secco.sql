-- PROVA A SECCO del blocco 36 (il club di un altro atleta con il ruolo). Si esegue in coda al blocco 36 senza il suo
-- «commit» finale. Atleti e club finti; si guarda chi vede cosa. Alla fine un errore apposta annulla ogni cosa, blocco 36
-- compreso («ESITO {...}»). Valori attesi in fondo.
do $$
declare
  cap uuid := gen_random_uuid();   -- capitano del club
  vic uuid := gen_random_uuid();   -- vice
  mem uuid := gen_random_uuid();   -- membro semplice, in classifica
  nasc uuid := gen_random_uuid();  -- membro che ha spento «Mostrami nelle classifiche»
  priv uuid := gen_random_uuid();  -- membro con il profilo non pubblico
  est uuid := gen_random_uuid();   -- estraneo al club
  sen uuid := gen_random_uuid();   -- senza club
  blo uuid := gen_random_uuid();   -- ha bloccato «mem»
  k uuid; o jsonb := '{}'::jsonb;
  chi uuid[];
begin
  chi := array[cap, vic, mem, nasc, priv, est, sen, blo];
  insert into auth.users (id, email, created_at) select u, 'prova36-' || u || '@peaq.invalid', now() from unnest(chi) u;
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at)
    select u, 'prova36_' || substr(u::text, 1, 6), 'it-padova', 'run', now() from unnest(chi) u;
  insert into public.clubs (name, city_id, slug, sport, status) values ('Prova 36 Club', 'it-padova', 'prova-36-club', 'run', 'active') returning id into k;
  insert into public.club_members (club_id, user_id, role) values (k, cap, 'captain'), (k, vic, 'vice'), (k, mem, 'member'), (k, nasc, 'og'), (k, priv, 'member');
  insert into public.athlete_settings (user_id, show_in_rankings) values (nasc, false) on conflict (user_id) do update set show_in_rankings = false;
  insert into public.athlete_settings (user_id, public_profile) values (priv, false) on conflict (user_id) do update set public_profile = false;
  insert into public.athlete_blocks (blocker_id, blocked_id) values (blo, mem);

  perform set_config('role', 'authenticated', true);

  -- Un estraneo guarda.
  perform set_config('request.jwt.claims', json_build_object('sub', est, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '01_estraneo_vede_membro', public.athlete_club(mem)->>'name' || ' · ' || (public.athlete_club(mem)->>'role'),
    '02_estraneo_vede_vice', public.athlete_club(vic)->>'role',
    '03_estraneo_vede_capitano', public.athlete_club(cap)->>'role',
    '04_estraneo_e_membro_nascosto', coalesce(public.athlete_club(nasc)::text, 'null'),
    '05_estraneo_e_profilo_privato', coalesce(public.athlete_club(priv)::text, 'null'),
    '06_atleta_senza_club', coalesce(public.athlete_club(sen)::text, 'null'));
  -- Il vice guarda: vede anche chi ha spento la classifica (come nell'elenco dei membri), non chi ha il profilo privato.
  perform set_config('request.jwt.claims', json_build_object('sub', vic, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('07_vice_vede_nascosto', public.athlete_club(nasc)->>'role',
    '08_vice_e_profilo_privato', coalesce(public.athlete_club(priv)::text, 'null'));
  -- Un membro semplice non vede chi ha spento la classifica.
  perform set_config('request.jwt.claims', json_build_object('sub', mem, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('09_membro_vede_nascosto', coalesce(public.athlete_club(nasc)::text, 'null'),
    '10_membro_vede_se_stesso', public.athlete_club(mem)->>'role');
  -- Chi ha bloccato non vede.
  perform set_config('request.jwt.claims', json_build_object('sub', blo, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('11_bloccato', coalesce(public.athlete_club(mem)::text, 'null'));
  -- Club sospeso: sparisce.
  perform set_config('role', 'postgres', true);
  update public.clubs set status = 'hidden' where id = k;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', est, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('12_club_sospeso', coalesce(public.athlete_club(vic)::text, 'null'));
  -- Permessi.
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('13_permessi', jsonb_build_object(
    'atleti', has_function_privilege('authenticated', 'public.athlete_club(uuid)', 'execute'),
    'anon', has_function_privilege('anon', 'public.athlete_club(uuid)', 'execute')));
  raise exception 'ESITO %', o;
end $$;

-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI
--  01_estraneo_vede_membro        "Prova 36 Club · member"
--  02_estraneo_vede_vice          "vice"
--  03_estraneo_vede_capitano      "captain"
--  04_estraneo_e_membro_nascosto  "null"      (ha spento «Mostrami nelle classifiche»)
--  05_estraneo_e_profilo_privato  "null"
--  06_atleta_senza_club           "null"
--  07_vice_vede_nascosto          "og"        (capitano e vice vedono tutti i membri, come nell'elenco)
--  08_vice_e_profilo_privato      "null"      (il profilo non si apre: athlete_visible)
--  09_membro_vede_nascosto        "null"
--  10_membro_vede_se_stesso       "member"
--  11_bloccato                    "null"
--  12_club_sospeso                "null"
--  13_permessi                    {"anon": false, "atleti": true}
