-- PROVA A SECCO del blocco 56 (accende le sfide). Si esegue in coda al blocco 56 senza il suo «commit» finale: alla fine
-- un errore apposta annulla ogni cosa, blocco 56 compreso («ESITO {...}»). Non scrive dati finti: legge soltanto. Le
-- funzioni degli atleti sono chiamate con il ruolo «authenticated» e l'utente giometto, come dall'app (così si provano
-- anche i permessi); le letture di controllo con il ruolo «postgres». Valori attesi in fondo.
do $$
declare
  adm uuid; jadm text; pilota uuid := '431dd231-6d5a-4d22-99e7-b68c03f0eb5f';
  pil0 text; pilr0 text; pil1 text; pilr1 text; f record; st jsonb; mine jsonb; aperte jsonb; o jsonb := '{}'::jsonb;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  if adm is null then raise exception 'manca l''admin giometto'; end if;
  jadm := json_build_object('sub', adm, 'role', 'authenticated')::text;
  select md5(to_jsonb(e)::text) into pil0 from public.events e where e.id = pilota;
  select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) into pilr0 from public.registrations r where r.event_id = pilota;

  -- 1. L'interruttore.
  o := o || jsonb_build_object('01_interruttore_acceso', public.peaq_challenges_on());

  -- 2. La funzione resta com'era nel blocco 55: stable, security definer, search_path public, una sola versione, chiusa
  --    all'app (create or replace tiene i permessi di prima).
  select p.provolatile, p.prosecdef, p.proconfig into f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'peaq_challenges_on';
  o := o || jsonb_build_object(
    '02_stable_definer_search_path', f.provolatile = 's' and f.prosecdef and f.proconfig @> array['search_path=public'],
    '03_una_sola_versione', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = 'peaq_challenges_on'),
    '04_chiusa_all_app', jsonb_build_array(has_function_privilege('anon', 'public.peaq_challenges_on()', 'execute'),
      has_function_privilege('authenticated', 'public.peaq_challenges_on()', 'execute')));

  -- 3. Il registro attività: una riga scritta da questo blocco, senza autore.
  o := o || jsonb_build_object('05_registro', (select jsonb_agg(jsonb_build_object('on', a.details->'on', 'senza_autore', a.actor_id is null))
    from public.activity_log a where a.action = 'system.challenges_switch' and a.created_at = now()));

  -- 4. Come dall'app, con l'utente giometto: le sfide rispondono e dicono «accese», con i numeri della versione 5.
  perform set_config('request.jwt.claims', jadm, true); perform set_config('role', 'authenticated', true);
  st := public.my_challenge_status();
  mine := public.my_challenges();
  aperte := public.open_challenges();
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '06_stato_per_giometto', jsonb_build_array(st->'on', st->'rules'->'k', st->'rules'->'min_counted', st->'rules'->'band',
      st->'rules'->'xp_finished', st->'can_create'),
    '07_le_sue_sfide_e_quelle_aperte', jsonb_build_array(jsonb_typeof(mine), jsonb_typeof(aperte)));

  -- 5. Regole di gioco: sempre la versione 5, una sola attiva.
  o := o || jsonb_build_object('08_regole', (select jsonb_build_array(max(g.version) filter (where g.active), count(*) filter (where g.active))
    from public.game_rules g));

  -- 6. Gara pilota intatta.
  select md5(to_jsonb(e)::text) into pil1 from public.events e where e.id = pilota;
  select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) into pilr1 from public.registrations r where r.event_id = pilota;
  o := o || jsonb_build_object('09_pilota_intatta', pil0 = pil1 and pilr0 = pilr1);

  raise exception 'ESITO %', o;
end $$;

-- Valori attesi:
--  01_interruttore_acceso            true
--  02_stable_definer_search_path     true
--  03_una_sola_versione              1
--  04_chiusa_all_app                 [false, false]
--  05_registro                       [{"on": true, "senza_autore": true}]
--  06_stato_per_giometto             [true, 30, 5, 50, 50, true]   (accese; K 30, almeno 5, ±50, 50 XP; giometto ha il pettorale)
--  07_le_sue_sfide_e_quelle_aperte   ["array", "array"]   (oggi nel database non ci sono sfide: due elenchi vuoti)
--  08_regole                         [5, 1]
--  09_pilota_intatta                 true
