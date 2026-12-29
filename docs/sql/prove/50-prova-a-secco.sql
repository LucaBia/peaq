-- PROVA A SECCO del blocco 50 (dopo la pubblicazione: consenso per i documenti, nome e cognome, lista d'attesa della
-- landing). Si esegue in coda al blocco 50 senza il suo «commit» finale. Un atleta finto («prova50…»); alla fine un
-- errore apposta annulla ogni cosa, blocco 50 compreso («ESITO {...}»). Valori attesi in fondo.
do $$
declare
  adm uuid; pilota uuid := '431dd231-6d5a-4d22-99e7-b68c03f0eb5f'; pil0 text; pilr0 text;
  atl uuid := gen_random_uuid(); wl0 integer; doc0 integer;
  esito text; esito2 text; esito3 text; esito4 text; esito5 text; o jsonb := '{}'::jsonb;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  select md5(to_jsonb(e)::text) into pil0 from public.events e where e.id = pilota;
  select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) into pilr0 from public.registrations r where r.event_id = pilota;
  select count(*) into wl0 from public.waitlist;
  select count(*) into doc0 from public.athlete_documents;

  -- ══ 0. Dati veri, solo da sapere: chi ha già un posto in una gara futura senza nome e cognome (non perde il posto,
  --       ma dovrà scriverli alla prossima iscrizione) e i documenti già caricati senza consenso (restano come sono).
  o := o || jsonb_build_object(
    '00_posti_futuri_senza_nome_e_cognome', (select count(distinct r.user_id) from public.registrations r
      join public.events e on e.id = r.event_id
      left join public.athlete_details d on d.user_id = r.user_id
      where r.status in ('confirmed', 'pending_payment', 'waiting', 'offered') and (e.starts_at is null or e.starts_at > now())
        and (nullif(btrim(coalesce(d.first_name, '')), '') is null or nullif(btrim(coalesce(d.last_name, '')), '') is null)),
    '00_documenti_gia_caricati_senza_consenso', (select count(*) from public.athlete_documents where consent_at is null),
    '00_email_nella_lista_d_attesa', wl0);

  -- Atleta finto con la registrazione finita, senza nome e cognome.
  insert into auth.users (id, email) values (atl, 'prova50-atl@peaq.invalid');
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at)
    values (atl, 'prova50_atl', 'it-padova', 'run', now() - interval '30 days');
  insert into public.athlete_progression (user_id) values (atl) on conflict do nothing;

  -- ══ 1. Nome e cognome: senza, il controllo prima di prendere un posto rifiuta; con, passa.
  begin perform public.peaq_signup_checks(atl); esito := 'PERMESSO (male)'; exception when others then esito := sqlerrm; end;
  insert into public.athlete_details (user_id, first_name) values (atl, 'Prova') on conflict (user_id) do update set first_name = 'Prova';
  begin perform public.peaq_signup_checks(atl); esito2 := 'PERMESSO (male)'; exception when others then esito2 := sqlerrm; end;
  update public.athlete_details set last_name = 'Cinquanta' where user_id = atl;
  begin perform public.peaq_signup_checks(atl); esito3 := 'passa'; exception when others then esito3 := sqlerrm; end;
  o := o || jsonb_build_object('01_nome_e_cognome', jsonb_build_array(public.peaq_name_required(), esito, esito2, esito3));

  -- ══ 2. Documenti: l'atleta (ruolo «authenticated», come dall'app) non carica senza consenso; con il consenso sì.
  perform set_config('request.jwt.claims', json_build_object('sub', atl, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    insert into public.athlete_documents (user_id, doc_type, expires_on, sport) values (atl, 'medical_certificate', current_date + 200, 'run');
    esito := 'CARICATO (male)';
  exception when insufficient_privilege then esito := 'rifiutato'; when others then esito := sqlerrm; end;
  begin
    insert into public.athlete_documents (user_id, doc_type, expires_on, sport, consent_at) values (atl, 'medical_certificate', current_date + 200, 'run', now());
    esito2 := 'caricato';
  exception when insufficient_privilege then esito2 := 'RIFIUTATO (male)'; when others then esito2 := sqlerrm; end;
  -- Con il consenso ma per un altro atleta, o già «approvato»: sempre rifiutato (il resto della regola non è cambiato).
  begin
    insert into public.athlete_documents (user_id, doc_type, expires_on, sport, consent_at) values (adm, 'medical_certificate', current_date + 200, 'run', now());
    esito3 := 'CARICATO (male)';
  exception when insufficient_privilege then esito3 := 'rifiutato'; when others then esito3 := sqlerrm; end;
  begin
    insert into public.athlete_documents (user_id, doc_type, expires_on, sport, consent_at, status) values (atl, 'medical_certificate', current_date + 200, 'run', now(), 'approved');
    esito4 := 'CARICATO (male)';
  exception when insufficient_privilege then esito4 := 'rifiutato'; when others then esito4 := sqlerrm; end;
  -- Con il consenso ma senza scadenza: rifiutato (aggiunto l'11 dicembre).
  begin
    insert into public.athlete_documents (user_id, doc_type, sport, consent_at) values (atl, 'medical_certificate', 'run', now());
    esito5 := 'CARICATO (male)';
  exception when insufficient_privilege then esito5 := 'rifiutato'; when others then esito5 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('02_documenti', jsonb_build_array(esito, esito2, esito3, esito4, esito5,
    (select count(*) from public.athlete_documents where user_id = atl), (select count(*) from public.athlete_documents) - doc0));

  -- ══ 3. Lista d'attesa della landing: nessuno ci scrive più, né senza accesso né con l'accesso.
  perform set_config('role', 'anon', true);
  begin insert into public.waitlist (email, consent) values ('prova50-anon@peaq.invalid', true); esito := 'SCRITTA (male)';
  exception when insufficient_privilege then esito := 'permesso negato'; when others then esito := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  perform set_config('role', 'authenticated', true);
  begin insert into public.waitlist (email, consent) values ('prova50-atl@peaq.invalid', true); esito2 := 'SCRITTA (male)';
  exception when insufficient_privilege then esito2 := 'permesso negato'; when others then esito2 := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '03_lista_d_attesa', jsonb_build_array(esito, esito2,
      has_table_privilege('anon', 'public.waitlist', 'insert'), has_table_privilege('authenticated', 'public.waitlist', 'insert'),
      (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = 'waitlist'),
      (select count(*) from public.waitlist) = wl0),
    -- ══ 4. Com'è scritto nel database.
    '04_regola_dei_documenti_con_il_consenso', (select p.with_check like '%consent_at IS NOT NULL%' and p.with_check like '%expires_on IS NOT NULL%' from pg_policies p
      where p.schemaname = 'public' and p.tablename = 'athlete_documents' and p.policyname = 'Athletes add pending documents'),
    '05_interruttore_non_chiamabile_dall_app', jsonb_build_array(
      has_function_privilege('anon', 'public.peaq_name_required()', 'execute'),
      has_function_privilege('authenticated', 'public.peaq_name_required()', 'execute')),
    -- ══ 5. La gara pilota non è stata toccata.
    '06_pilota_intatta', (select md5(to_jsonb(e)::text) from public.events e where e.id = pilota) = pil0
      and (select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) from public.registrations r where r.event_id = pilota) = pilr0);

  raise exception 'ESITO %', o;
end $$;

-- VALORI ATTESI
--  00_…                                      numeri veri di oggi, solo da sapere (vedi sopra)
--  01_nome_e_cognome                         [true, "name_required", "name_required", "passa"]
--  02_documenti                              ["rifiutato", "caricato", "rifiutato", "rifiutato", "rifiutato", 1, 1]
--  03_lista_d_attesa                         ["permesso negato", "permesso negato", false, false, 0, true]
--  04_regola_dei_documenti_con_il_consenso   true
--  05_interruttore_non_chiamabile_dall_app   [false, false]
--  06_pilota_intatta                         true
