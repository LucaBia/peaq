-- PROVA A SECCO · GARA PILOTA (dopo i blocchi 01–45; rieseguita il 9 dicembre con la regola unica del rating di partenza). La «prova generale» della staffetta del 31 gennaio 2027 alle Chiuse di
-- Padova (docs/05-gara-pilota.md) con le funzioni vere dell'app e del pannello, dall'invito ai risultati del giorno dopo e a
-- una correzione. Atleti, città e gara finti; alla fine un errore apposta annulla tutto («ESITO {...}»).
-- Non scrive niente nel database: nessun «commit». I valori attesi, con i calcoli, sono in fondo al file.
--
-- La gara vera (events 431dd231-…) si legge e basta. La prova ne fa una copia con le stesse impostazioni (distanza, giri,
-- posti, prezzo, partenze, «su invito», modo di iscrizione) ma con titolo finto, nella «Città di prova pilota» e con il via
-- tra 10 ore, così conferme, lobby e check-in sono aperti (nella prova now() non cambia). Se la gara vera non è come dice
-- docs/05 (corsa, 25 posti, gratis, conferma dall'app, una sola partenza Collina) la copia viene sistemata e la chiave 02
-- dice cosa è stato cambiato. Le impostazioni lette dalla gara vera sono nella chiave 01.
--
-- La storia:
--   26 atleti (prova_p01 … prova_p26) si registrano come nell'app: dati personali e Termini, corsa, pettorale (numeri liberi
--   tra 900 e 999), tempo dichiarato (da 17' a 35' sui 5 km; p03 e p07 lo danno sui 10 km; p23 e p24 «Non lo so»; p25
--   salta), notifiche (p21–p26 «per ora no»), nome, cognome e contatto di emergenza (p25 lascia vuoto il nome: glielo chiede
--   la conferma). p10 manda il suo link a p17. L'admin apre le conferme; p01–p25 confermano la partenza unica (anche chi per
--   il tempo dichiarato sarebbe in Cresta o in Valle); i dispari danno il consenso alle foto; p26 trova la gara piena.
--   Check-in con il QR per 24: p20 non si presenta. Il giorno dopo: posti dai tempi del giro (p07 e p08 a pari tempo),
--   anteprima con «rating di partenza dalla lega scelta» (che il pannello non usa più) e con il rating del profilo,
--   pubblicazione con il rating del profilo (regola unica del 9 dicembre). Controlli su rating, leghe, XP, Tappe, crediti, premio dell'invito, non partito, classifiche, notifiche.
--   Poi la correzione di una sola gara: il terzo (p02) e il quarto (p04) erano invertiti al traguardo.
--
-- Nella prova nome e cognome sono obbligatori alla prima conferma, come sarà dopo il merge su main (docs/00, «Da fare» 5):
-- la prima istruzione accende il controllo. Nel database vero resta spento, perché la prova annulla tutto.
do $$
declare
  vera constant uuid := '431dd231-6d5a-4d22-99e7-b68c03f0eb5f';
  city_p constant text := 'it-prova-pilota';
  adm uuid; ev uuid; e0 public.events%rowtype; snap_vera jsonb; iscritti_vera integer;
  ids uuid[]; nomi text[]; pett integer[];
  -- Tempo dichiarato: distanza (5 o 10 km) e secondi. «Non lo so»: fascia dei km a settimana (1–4). Niente: ha saltato.
  d_km integer[] := array[5, 5, 10, 5, 5, 5, 10, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, null, null, null, 5]::integer[];
  d_sec integer[] := array[1020, 1065, 2260, 1110, 1155, 1210, 2580, 1260, 1300, 1340, 1380, 1425, 1470, 1515, 1560, 1620, 1680, 1740,
    1800, 1890, 1980, 2100, null, null, null, 1320]::integer[];
  d_fascia integer[] := array[null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null,
    null, null, null, null, 3, 1, null, null]::integer[];
  -- Tempo del giro (2,37 km) di p01…p25, in secondi; null = non partito (p20). p26 non entra in gara.
  giro integer[] := array[483, 501, 478, 524, 552, 550, 580, 580, 602, 630, 652, 670, 691, 722, 778, 760, 800, 824, 855, null,
    930, 1000, 615, 890, 715]::integer[];
  fix jsonb := '{}'::jsonb; diversa text[] := '{}'::text[]; ond jsonb; nw integer; solo_collina boolean; modo text; ok25 boolean;
  inv text; qr text; x text; j jsonb; j1 jsonb; got jsonb; prima jsonb; righe jsonb;
  km_g numeric; km_xp integer; cnt integer; i integer; r05 integer; r20 integer;
  o jsonb := '{}'::jsonb;
begin
  execute 'create or replace function public.peaq_name_required() returns boolean language sql immutable set search_path = public as $f$ select true $f$';
  select user_id into adm from public.athlete_profiles where username = 'giometto';

  -- ══ 0. LA GARA VERA: solo lettura.
  select * into e0 from public.events where id = vera;
  if e0.id is null then raise exception 'la gara vera % non c''è', vera; end if;
  snap_vera := to_jsonb(e0);
  select count(*) into iscritti_vera from public.registrations where event_id = vera;
  o := o || jsonb_build_object('01_gara_vera', jsonb_build_object(
    'titolo', e0.title, 'stato', e0.status, 'sport', e0.discipline, 'formato', e0.format,
    'via', to_char(e0.starts_at at time zone 'Europe/Rome', 'YYYY-MM-DD HH24:MI'), 'data_da_fissare', e0.date_tbd,
    'citta', e0.city_id, 'luogo', e0.location, 'posti', e0.capacity, 'minimo', e0.min_participants,
    'prezzo_cent', e0.price_cents, 'su_invito', e0.invite_only, 'iscrizione', e0.signup_mode, 'conferme_aperte', e0.signup_open,
    'distanza_m', e0.distance_m, 'giro_m', e0.lap_m, 'giri', e0.laps,
    'apre', e0.registration_opens_at, 'chiude', e0.registration_closes_at, 'regole', e0.rules_version,
    'partenze', (select jsonb_agg(jsonb_build_object('n', w.number, 'leghe', w.leagues, 'via', to_char(w.starts_at at time zone 'Europe/Rome', 'YYYY-MM-DD HH24:MI'))
        order by w.number) from public.event_waves w where w.event_id = vera),
    'iscritti', (select jsonb_object_agg(s.status, s.n) from (select r.status, count(*) as n from public.registrations r where r.event_id = vera group by r.status) s)));

  -- La copia: come la vera, salvo quello che docs/05 dice diverso (chiave 02).
  if e0.discipline is distinct from 'run' then diversa := diversa || ('sport ' || e0.discipline || ' → corsa'); fix := fix || '{"discipline": "run"}'; end if;
  if e0.capacity is distinct from 25 then diversa := diversa || ('posti ' || coalesce(e0.capacity::text, 'senza limite') || ' → 25'); fix := fix || '{"capacity": 25}'; end if;
  if e0.price_cents <> 0 then diversa := diversa || ('prezzo ' || e0.price_cents || ' cent → gratis'); fix := fix || '{"price_cents": 0}'; end if;
  modo := case when e0.signup_mode in ('choose_league', 'register') then e0.signup_mode else 'choose_league' end;
  if modo is distinct from e0.signup_mode then
    diversa := diversa || ('iscrizione «' || e0.signup_mode || '» → conferma gratuita'); fix := fix || '{"signup_mode": "choose_league"}';
  end if;
  -- Con l'iscrizione completa le iscrizioni chiudono 24 ore prima del via: nella copia (via tra 10 ore) chiudono tra 9.
  if modo = 'register' then fix := fix || jsonb_build_object('registration_closes_at', now() + interval '9 hours'); end if;
  select count(*), coalesce(bool_and(w.leagues = array['collina']), false) into nw, solo_collina from public.event_waves w where w.event_id = vera;
  if nw = 1 and solo_collina then
    select jsonb_agg(jsonb_build_object('leagues', to_jsonb(w.leagues), 'starts_at', w.starts_at + (now() + interval '10 hours' - e0.starts_at)) order by w.number)
      into ond from public.event_waves w where w.event_id = vera;
  else
    diversa := diversa || ('partenze «' || coalesce((select string_agg(array_to_string(w.leagues, '+'), ' / ' order by w.number)
      from public.event_waves w where w.event_id = vera), 'nessuna') || '» → una sola, Collina');
    ond := jsonb_build_array(jsonb_build_object('leagues', jsonb_build_array('collina'), 'starts_at', now() + interval '10 hours'));
  end if;
  o := o || jsonb_build_object('02_copia_diversa_dalla_vera', case when cardinality(diversa) = 0 then to_jsonb('nessuna differenza'::text) else to_jsonb(diversa) end);

  -- 26 pettorali liberi tra 900 e 999 (i numeri veri già presi restano fuori), nomi utente, utenti finti, città finta.
  pett := array(select s from generate_series(900, 999) s where not exists (select 1 from public.athlete_profiles p where p.bib_number = s) order by s limit 26);
  if cardinality(pett) < 26 then raise exception 'servono 26 pettorali liberi tra 900 e 999: ce ne sono %', cardinality(pett); end if;
  nomi := array(select 'prova_p' || lpad(s::text, 2, '0') from generate_series(1, 26) s);
  if exists (select 1 from public.athlete_profiles p where lower(p.username) = any(nomi)) then raise exception 'i nomi utente prova_p01 … prova_p26 esistono già'; end if;
  ids := array(select gen_random_uuid() from generate_series(1, 26));
  insert into public.cities (id, name, region, country_code) values (city_p, 'Città di prova pilota', 'Prova', 'IT');
  -- created_at va scritto a mano (lo mette il servizio di accesso): serve all'invito, che vale per account di meno di 7 giorni.
  insert into auth.users (id, email, created_at)
  select ids[s], 'gara-pilota-' || lpad(s::text, 2, '0') || '@peaq.invalid', now() from generate_series(1, 26) s;

  -- ══ 1. LA COPIA, come la crea il pannello: bozza, partenze, poi pubblicata con le conferme chiuse (com'è la vera oggi).
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  ev := gen_random_uuid();
  insert into public.events
  select * from jsonb_populate_record(null::public.events, to_jsonb(e0) || jsonb_build_object(
    'id', ev, 'title', 'Prova generale · staffetta pilota', 'city_id', city_p, 'starts_at', now() + interval '10 hours', 'date_tbd', false,
    'status', 'draft', 'signup_open', false, 'rules_version', null, 'created_by', adm, 'created_at', now(), 'updated_at', now(),
    'registration_opens_at', null, 'registration_closes_at', null) || fix);
  perform public.admin_set_event_waves(ev, ond);
  update public.events set status = 'published', updated_at = now() where id = ev;
  o := o || jsonb_build_object('03_copia', (select t.status || ' · conferme ' || case when t.signup_open then 'aperte' else 'chiuse' end || ' · posti ' || t.capacity
      || ' · via tra ' || round(extract(epoch from t.starts_at - now()) / 3600) || ' ore · partenze: '
      || (select string_agg(array_to_string(w.leagues, '+'), ' / ' order by w.number) from public.event_waves w where w.event_id = t.id)
    from public.events t where t.id = ev));

  -- ══ 2. REGISTRAZIONE, nell'ordine dell'app: dati personali e Termini, sport, pettorale, tempo dichiarato (o «Non lo so», o
  --        salta), fine, notifiche; poi nome e contatto di emergenza (Dati personali). p10 manda il suo link a p17.
  for i in 1..26 loop
    perform set_config('request.jwt.claims', json_build_object('sub', ids[i], 'role', 'authenticated')::text, true);
    perform public.save_personal_info(nomi[i], date '1990-05-10', 'undisclosed', 'IT', city_p);
    perform public.accept_legal('2026-12-08');
    perform public.set_discipline('run');
    if i = 2 then   -- p02 prova prima i numeri che non si possono prendere
      begin perform public.claim_bib(100); o := o || '{"04_pettorale_100":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('04_pettorale_100', sqlerrm); end;
      begin perform public.claim_bib(pett[1]); o := o || '{"05_pettorale_gia_preso":"PERMESSO (male)"}'; exception when others then o := o || jsonb_build_object('05_pettorale_gia_preso', sqlerrm); end;
    elsif i = 26 then
      -- 1000: l'app fa scegliere da 101 a 999. Se il database lo accetta, l'errore qui sotto annulla subito il pettorale.
      begin
        x := public.bib_status(1000);
        x := x || ' → ' || public.claim_bib(1000)::text;
        raise exception 'accettato (%)', x;
      exception when others then o := o || jsonb_build_object('06_pettorale_1000', sqlerrm);
      end;
    end if;
    perform public.claim_bib(pett[i]);
    if d_sec[i] is not null then
      perform public.save_performance(d_km[i], d_sec[i], null);
    elsif d_fascia[i] is not null then   -- «Non lo so»: l'app salva il passo vuoto e poi la fascia dei km a settimana
      perform public.save_performance(null, null, null);
      perform public.save_weekly_volume(d_fascia[i], null);
    end if;
    perform public.complete_onboarding();
    -- Passo «Notifiche» della registrazione: tutte o nessuna. Da p21 in poi «per ora no» (anche «Risultati» spento).
    insert into public.notification_preferences (user_id, new_events, lobby_opening, results) values (ids[i], i <= 20, i <= 20, i <= 20)
    on conflict (user_id) do update set new_events = excluded.new_events, lobby_opening = excluded.lobby_opening, results = excluded.results, decided_at = now();
    perform public.save_details(case when i = 25 then '' else 'Nome' end, case when i = 25 then '' else 'Pilota ' || lpad(i::text, 2, '0') end,
      'Contatto ' || i, '+39 333 12345' || lpad(i::text, 2, '0'));
    if i = 10 then inv := public.my_invite_code(); end if;
    if i = 17 then o := o || jsonb_build_object('07_p17_usa_il_link_di_p10', public.accept_invite(inv)); end if;
  end loop;

  perform set_config('role', 'postgres', true);   -- per leggere le righe degli altri (ognuno legge solo le sue)
  select jsonb_object_agg(p.username, r.rating || ' ' || r.league) into got
    from public.athlete_ratings r join public.athlete_profiles p on p.user_id = r.user_id where r.user_id = any(ids) and r.discipline = 'run';
  o := o || jsonb_build_object(
    '08_profili', (select count(*) || ' finiti · ' || count(*) filter (where p.bib_number between 900 and 999) || ' pettorali tra 900 e 999 · tutti diversi '
        || (count(distinct p.bib_number) = count(*))::text from public.athlete_profiles p where p.user_id = any(ids) and p.onboarding_completed_at is not null),
    '09_rating_di_partenza', case when got = '{"prova_p01": "593 cresta", "prova_p02": "570 cresta", "prova_p03": "560 cresta", "prova_p04": "546 cresta",
        "prova_p05": "523 cresta", "prova_p06": "494 passo", "prova_p07": "480 passo", "prova_p08": "468 passo", "prova_p09": "447 passo",
        "prova_p10": "427 passo", "prova_p11": "406 passo", "prova_p12": "382 passo", "prova_p13": "359 passo", "prova_p14": "335 collina",
        "prova_p15": "312 collina", "prova_p16": "281 collina", "prova_p17": "249 collina", "prova_p18": "218 collina", "prova_p19": "187 valle",
        "prova_p20": "150 valle", "prova_p21": "150 valle", "prova_p22": "150 valle", "prova_p23": "350 passo", "prova_p24": "150 valle",
        "prova_p25": "250 collina", "prova_p26": "437 passo"}'::jsonb then to_jsonb('come attesi'::text) else got end,
    '10_credito_di_p17_per_l_invito', (select string_agg(c.source || ' · ' || c.kind, ', ') from public.race_credits c where c.user_id = ids[17]),
    '11_consenso_foto_prima', (select count(*) filter (where s.photo_consent) || ' spuntati su ' || count(*) from public.athlete_settings s where s.user_id = any(ids)),
    '12_termini_nome_contatto', (select count(*) from public.athlete_settings s where s.user_id = any(ids) and s.legal_version = '2026-12-08') || ' Termini · '
      || (select count(*) from public.athlete_details d where d.user_id = any(ids) and d.first_name is not null and d.last_name is not null) || ' con nome e cognome · '
      || (select count(*) from public.athlete_details d where d.user_id = any(ids) and d.emergency_contact_phone is not null) || ' con contatto di emergenza');
  perform set_config('role', 'authenticated', true);

  -- ══ 3. CONFERME. A conferme chiuse non si conferma; senza accesso la gara su invito non si vede; l'admin apre le conferme
  --        (pannello › gara › interruttore); p01–p25 confermano l'unica partenza; p26 arriva a gara piena.
  perform set_config('request.jwt.claims', json_build_object('sub', ids[1], 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('13_gara_vista_da_un_atleta', (select count(*) from public.events t where t.id = ev));
  begin
    if modo = 'register' then x := public.register_for_event(ev, 'collina', 'Contatto 1', '+39 333 1234501'); else perform public.confirm_presence(ev, 'collina'); end if;
    o := o || '{"15_conferma_a_conferme_chiuse":"PERMESSO (male)"}';
  exception when others then o := o || jsonb_build_object('15_conferma_a_conferme_chiuse', sqlerrm);
  end;
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  -- Dal blocco 32 (sicurezza) chi non ha fatto l'accesso non legge più la tabella delle gare: il rifiuto conta come 0.
  begin o := o || jsonb_build_object('14_gara_vista_senza_accesso', (select count(*) from public.events t where t.id = ev));
  exception when insufficient_privilege then o := o || jsonb_build_object('14_gara_vista_senza_accesso', 0); end;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  update public.events set signup_open = true, updated_at = now() where id = ev;

  for i in 1..25 loop
    perform set_config('request.jwt.claims', json_build_object('sub', ids[i], 'role', 'authenticated')::text, true);
    ok25 := false;
    if i = 25 then   -- p25 non ha nome e cognome: la conferma li chiede, l'app li salva nei Dati personali e conferma di nuovo
      begin
        if modo = 'register' then x := public.register_for_event(ev, 'collina', 'Contatto 25', '+39 333 1234525'); else perform public.confirm_presence(ev, 'collina'); end if;
        ok25 := true;
        o := o || '{"16_p25_conferma_senza_nome":"PERMESSO (male)"}';
      exception when others then o := o || jsonb_build_object('16_p25_conferma_senza_nome', sqlerrm);
      end;
      perform public.save_details('Nome', 'Pilota 25', 'Contatto 25', '+39 333 1234525');
    end if;
    if not ok25 then
      if modo = 'register' then x := public.register_for_event(ev, 'collina', 'Contatto ' || i, '+39 333 12345' || lpad(i::text, 2, '0'));
      else perform public.confirm_presence(ev, 'collina'); end if;
    end if;
    -- Consenso alle foto: la casella non è mai già spuntata; la spuntano i dispari (l'app lo salva dopo la conferma).
    if i % 2 = 1 then perform public.set_photo_consent(true); end if;
  end loop;
  perform set_config('request.jwt.claims', json_build_object('sub', ids[26], 'role', 'authenticated')::text, true);
  begin
    if modo = 'register' then x := public.register_for_event(ev, 'collina', 'Contatto 26', '+39 333 1234526');
    else perform public.confirm_presence(ev, 'collina'); x := 'confirmed'; end if;
    o := o || jsonb_build_object('17_il_26_a_gara_piena', case when x = 'waiting' then 'in lista d''attesa' else 'PERMESSO (male): ' || x end);
  exception when others then o := o || jsonb_build_object('17_il_26_a_gara_piena', sqlerrm);
  end;
  o := o || jsonb_build_object('18_numeri_della_gara', (select t.taken || ' presi · ' || t.waiting || ' in attesa' from public.events_summary() t where t.event_id = ev));

  -- ══ 4. ELENCO DEGLI ISCRITTI (pannello › gara › Iscritti): i dati dei due CSV del giorno di gara (pettorali: numero, nome
  --        utente, tempo dichiarato, lega; completo per lo staff) e le 5 fasce da 5, in fila come il CSV dei pettorali (tempo sui
  --        5 km, un tempo sui 10 km diviso 2,085; chi non ha un tempo in fondo, per pettorale).
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object(
    '19_iscritti', (select jsonb_object_agg(s.status, s.n) from (select t.status, count(*) as n from public.admin_list_registrations(ev) t group by t.status) s),
    '20_dati_per_i_due_csv', (select jsonb_build_object('in_gara', count(*), 'pettorale', count(t.bib_number), 'nome_utente', count(t.username), 'email', count(t.email),
        'nome_e_cognome', count(*) filter (where t.first_name is not null and t.last_name is not null),
        'contatto_di_emergenza', count(*) filter (where t.emergency_contact_name is not null and t.emergency_contact_phone is not null),
        'tempo_dichiarato', count(t.run_time_seconds), 'leghe', string_agg(distinct t.league, ','), 'consenso_foto', count(*) filter (where t.photo_consent))
      from public.admin_list_registrations(ev) t where t.status in ('confirmed', 'checked_in', 'finished', 'dnf')),
    '21_fasce_dal_tempo_sui_5_km', (select jsonb_agg(f.atleti order by f.fascia) from (
        select (q.n - 1) / 5 + 1 as fascia,
          jsonb_agg(q.username || ' ' || coalesce((q.s5 / 60) || ':' || lpad((q.s5 % 60)::text, 2, '0'), 'senza tempo') order by q.n) as atleti
        from (select t.username, z.s5, row_number() over (order by z.s5 nulls last, t.bib_number) as n
              from public.admin_list_registrations(ev) t
              cross join lateral (select case when t.run_time_seconds is null then null
                when t.run_distance_km = 10 then round(t.run_time_seconds / 2.085)::int else t.run_time_seconds end as s5) z
              where t.status in ('confirmed', 'checked_in')) q
        group by 1) f));

  -- ══ 5. LOBBY E CHECK-IN con il codice del QR (lo legge lo staff dal telefono dell'atleta). p20 non si presenta.
  perform set_config('request.jwt.claims', json_build_object('sub', ids[1], 'role', 'authenticated')::text, true);
  j := public.lobby_state(ev);
  j1 := public.lobby_grids(ev);
  o := o || jsonb_build_object(
    '22_lobby_di_p01', (j->>'phase') || ' · ' || (j->'my'->>'league') || ' · con codice ' || ((j->'my'->>'code') is not null)::text || ' · presi ' || (j->>'taken'),
    '23_griglia', 'partenze ' || jsonb_array_length(j1) || ' · leghe ' || (j1->0->'leagues')::text || ' · partono ' || (j1->0->>'total')
      || ' · visibili ' || jsonb_array_length(j1->0->'athletes') || ' · posizioni ' || (j1->0->>'positions'));
  perform set_config('request.jwt.claims', json_build_object('sub', ids[26], 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('24_lobby_del_26', coalesce(public.lobby_state(ev)->>'phase', 'nessuna'));
  for i in 1..25 loop
    continue when i = 20;
    perform set_config('request.jwt.claims', json_build_object('sub', ids[i], 'role', 'authenticated')::text, true);
    qr := public.lobby_state(ev)->'my'->>'code';
    perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
    j := public.admin_check_in_code(ev, qr);
    if i = 1 then j1 := j; end if;
  end loop;
  j := public.admin_check_in_code(ev, qr);   -- lo stesso QR (p25) una seconda volta: non è un errore
  o := o || jsonb_build_object(
    '25_check_in_di_p01', (j1->>'username') || ' · pettorale ' || (j1->>'bib_number') || ' · ' || (j1->>'league') || ' · già fatto ' || (j1->>'already'),
    '26_secondo_check_in', (j->>'username') || ' · già fatto ' || (j->>'already'),
    '27_iscritti_dopo_il_check_in', (select jsonb_object_agg(s.status, s.n) from (select t.status, count(*) as n from public.admin_list_registrations(ev) t group by t.status) s));

  -- ══ 6. RISULTATI, il giorno dopo. Posti dai tempi del giro come fa il pannello con il file CSV (1 + quanti hanno un tempo
  --        minore: pari tempo, pari posto; i tempi non si salvano), p20 non partito. Anteprima con l'interruttore acceso e
  --        spento (XP confrontati senza la riga dei km, che dipende dalla gara vera: chiave 29), poi pubblicazione.
  select jsonb_agg(case when q.lap is null then jsonb_build_object('user_id', q.uid, 'status', 'dns')
      else jsonb_build_object('user_id', q.uid, 'status', 'finished', 'place', q.place) end order by q.n)
    into righe
    from (select t.uid, t.lap, t.n, 1 + (select count(*) from unnest(giro) g where g < t.lap) as place
          from unnest(ids[1:25], giro) with ordinality as t(uid, lap, n)) q;
  perform public.admin_save_results(ev, righe);
  select max(t.km) into km_g from public.admin_results(ev, true) t where t.status = 'finished';
  km_xp := floor(coalesce(km_g, 0) * 5 + 0.5)::int;
  o := o || jsonb_build_object(
    '28_posti_dai_tempi', (select jsonb_agg(t.entered_place || ' ' || t.username order by t.entered_place, t.username) from public.admin_results(ev, true) t where t.status = 'finished'),
    '29_km_per_gli_XP', coalesce(km_g, 0) || ' km a testa → ' || km_xp || ' XP · ' || case when km_g = 2.37 then 'giusto: un giro'
      when coalesce(km_g, 0) = 0 then 'PROBLEMA: la gara non ha né distanza né numero di giri, niente XP per i km'
      when km_g > 2.37 then 'PROBLEMA: più del giro di ognuno (la distanza della staffetta intera?)' else 'DA CONTROLLARE' end);
  -- Per ogni atleta: posto, rating prima, rating dopo, lega dopo, XP senza i km, Tappa.
  select jsonb_object_agg(t.username, jsonb_build_array(t.place, t.rating_before, t.rating_after, t.league_after,
      t.xp - case when t.status = 'finished' then km_xp else 0 end, t.stage_after)) into got from public.admin_results(ev, true) t;
  select jsonb_object_agg(t.username, jsonb_build_array(t.place, t.rating_before, t.rating_after, t.league_after,
      t.xp - case when t.status = 'finished' then km_xp else 0 end, t.stage_after)) into j from public.admin_results(ev, false) t;
  o := o || jsonb_build_object(
    '30_anteprima_acceso', case when got = '{
      "prova_p01": [2, 250, 310, "collina", 290, 2], "prova_p02": [3, 250, 305, "collina", 275, 2], "prova_p03": [1, 250, 315, "collina", 310, 2],
      "prova_p04": [4, 250, 299, "collina", 249, 2], "prova_p05": [6, 250, 289, "collina", 239, 2], "prova_p06": [5, 250, 294, "collina", 244, 2],
      "prova_p07": [7, 250, 281, "collina", 231, 2], "prova_p08": [7, 250, 281, "collina", 231, 2], "prova_p09": [9, 250, 273, "collina", 223, 2],
      "prova_p10": [11, 250, 263, "collina", 213, 2], "prova_p11": [12, 250, 258, "collina", 208, 2], "prova_p12": [13, 250, 252, "collina", 202, 2],
      "prova_p13": [14, 250, 247, "collina", 200, 2], "prova_p14": [16, 250, 237, "collina", 200, 2], "prova_p15": [18, 250, 226, "collina", 200, 2],
      "prova_p16": [17, 250, 232, "collina", 200, 2], "prova_p17": [19, 250, 221, "collina", 200, 2], "prova_p18": [20, 250, 216, "collina", 200, 2],
      "prova_p19": [21, 250, 211, "collina", 200, 2], "prova_p20": [null, 250, 250, "collina", 0, 1], "prova_p21": [23, 250, 200, "collina", 200, 2],
      "prova_p22": [24, 250, 195, "collina", 200, 2], "prova_p23": [10, 250, 268, "collina", 218, 2], "prova_p24": [22, 250, 205, "collina", 200, 2],
      "prova_p25": [15, 250, 242, "collina", 200, 2]}'::jsonb then to_jsonb('come attesa'::text) else got end,
    '31_acceso_tutti_da_250', (select count(*) filter (where t.rating_before = 250) || ' arrivati su ' || count(*) || ' partono da 250'
      from public.admin_results(ev, true) t where t.status = 'finished'),
    '32_anteprima_spento', case when j = '{
      "prova_p01": [2, 593, 608, "cresta", 255, 2], "prova_p02": [3, 570, 583, "cresta", 238, 2], "prova_p03": [1, 560, 586, "cresta", 286, 2],
      "prova_p04": [4, 546, 558, "cresta", 212, 2], "prova_p05": [6, 523, 529, "cresta", 206, 2], "prova_p06": [5, 494, 511, "cresta", 367, 2],
      "prova_p07": [7, 480, 487, "passo", 207, 2], "prova_p08": [7, 468, 478, "passo", 210, 2], "prova_p09": [9, 447, 453, "passo", 206, 2],
      "prova_p10": [11, 427, 427, "passo", 200, 2], "prova_p11": [12, 406, 406, "passo", 200, 2], "prova_p12": [13, 382, 382, "passo", 200, 2],
      "prova_p13": [14, 359, 359, "passo", 200, 2], "prova_p14": [16, 335, 330, "collina", 200, 2], "prova_p15": [18, 312, 302, "collina", 200, 2],
      "prova_p16": [17, 281, 283, "collina", 202, 2], "prova_p17": [19, 249, 247, "collina", 200, 2], "prova_p18": [20, 218, 217, "collina", 200, 2],
      "prova_p19": [21, 187, 186, "valle", 200, 2], "prova_p20": [null, 150, 150, "valle", 0, 1], "prova_p21": [23, 150, 144, "valle", 200, 2],
      "prova_p22": [24, 150, 139, "valle", 200, 2], "prova_p23": [10, 350, 373, "passo", 223, 2], "prova_p24": [22, 150, 149, "valle", 200, 2],
      "prova_p25": [15, 250, 269, "collina", 219, 2]}'::jsonb then to_jsonb('come attesa'::text) else j end,
    '33_se_ci_si_dimentica_l_interruttore', (select jsonb_build_object(
        'partono_da_250', count(*) filter (where t.rating_before = 250),
        'primo', min(t.username || ' ' || t.rating_before || '→' || t.rating_after) filter (where t.place = 1),
        'ultimo', min(t.username || ' ' || t.rating_before || '→' || t.rating_after) filter (where t.place = 24),
        'promossi', coalesce(jsonb_agg(t.username || ' in ' || t.league_after) filter (where t.promoted), '[]'::jsonb),
        'leghe_dopo', (select jsonb_object_agg(s.league_after, s.n) from (select u.league_after, count(*) as n from public.admin_results(ev, false) u
          where u.status = 'finished' group by 1) s))
      from public.admin_results(ev, false) t where t.status = 'finished'));
  perform set_config('request.jwt.claims', json_build_object('sub', ids[3], 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('34_anteprima_non_si_vede_e_non_scrive', (select count(*) from public.results t where t.event_id = ev) || ' · '
    || (select t.rating || ' ' || t.league from public.athlete_ratings t where t.user_id = ids[3] and t.discipline = 'run'));
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  -- Regola unica (9 dicembre): si pubblica con il rating del profilo, come in ogni gara (interruttore tolto dal pannello).
  cnt := public.admin_publish_results(ev, false);
  o := o || jsonb_build_object('35_pubblicati', cnt);

  -- ══ 7. DOPO LA PUBBLICAZIONE: rating, leghe, XP, Tappe, crediti, invito, non partito, tempo bloccato.
  perform set_config('role', 'postgres', true);
  select jsonb_object_agg(p.username, jsonb_build_array(r.rating, r.league, r.rated_races, r.protection_left, r.start_rating)) into got
    from public.athlete_ratings r join public.athlete_profiles p on p.user_id = r.user_id where r.user_id = any(ids[1:25]) and r.discipline = 'run';
  o := o || jsonb_build_object(
    '36_rating_e_leghe', case when got = '{
      "prova_p01": [310, "collina", 1, 0, 250], "prova_p02": [305, "collina", 1, 0, 250], "prova_p03": [315, "collina", 1, 0, 250], "prova_p04": [299, "collina", 1, 0, 250],
      "prova_p05": [289, "collina", 1, 0, 250], "prova_p06": [294, "collina", 1, 0, 250], "prova_p07": [281, "collina", 1, 0, 250], "prova_p08": [281, "collina", 1, 0, 250],
      "prova_p09": [273, "collina", 1, 0, 250], "prova_p10": [263, "collina", 1, 0, 250], "prova_p11": [258, "collina", 1, 0, 250], "prova_p12": [252, "collina", 1, 0, 250],
      "prova_p13": [247, "collina", 1, 0, 250], "prova_p14": [237, "collina", 1, 0, 250], "prova_p15": [226, "collina", 1, 0, 250], "prova_p16": [232, "collina", 1, 0, 250],
      "prova_p17": [221, "collina", 1, 0, 250], "prova_p18": [216, "collina", 1, 0, 250], "prova_p19": [211, "collina", 1, 0, 250], "prova_p20": [150, "valle", 0, 0, 150],
      "prova_p21": [200, "collina", 1, 0, 250], "prova_p22": [195, "collina", 1, 0, 250], "prova_p23": [268, "collina", 1, 0, 250], "prova_p24": [205, "collina", 1, 0, 250],
      "prova_p25": [242, "collina", 1, 0, 250]}'::jsonb then to_jsonb('come attesi'::text) else got end,
    '37_leghe_dopo', (select jsonb_object_agg(s.league, s.n) from (select r.league, count(*) as n from public.athlete_ratings r
        where r.user_id = any(ids[1:25]) and r.discipline = 'run' and r.rated_races > 0 group by 1) s),
    '38_primo_e_ultimo', (select string_agg(p.username || ' ' || rs.position_wave || '° ' || rs.rating_before || '→' || rs.rating_after || ' ('
        || case when rs.rating_after >= rs.rating_before then '+' else '' end || (rs.rating_after - rs.rating_before) || ') ' || rs.league_after, ' · ' order by rs.position_wave)
      from public.results rs join public.athlete_profiles p on p.user_id = rs.user_id where rs.event_id = ev and rs.state = 'published' and rs.position_wave in (1, 24)),
    '39_righe_XP', (select jsonb_object_agg(p.username, rs.position_wave || '° · ' || (select string_agg((w.value->>'k') || ' ' || (w.value->>'xp'), ', ' order by w.ordinality)
        from jsonb_array_elements(rs.details->'xp_lines') with ordinality w) || ' = ' || rs.xp_earned)
      from public.results rs join public.athlete_profiles p on p.user_id = rs.user_id
      where rs.event_id = ev and rs.state = 'published' and p.username in ('prova_p03', 'prova_p01', 'prova_p02', 'prova_p07', 'prova_p08', 'prova_p11', 'prova_p22')),
    '40_tappe_e_gare_finite', (select jsonb_object_agg(s.k, s.n) from (select 'Tappa ' || g.level || ' · finite ' || g.events_completed as k, count(*) as n
        from public.athlete_progression g where g.user_id = any(ids[1:25]) group by 1) s),
    '41_xp_uguali_ai_risultati', (select bool_and(g.xp = rs.xp_earned + case when rs.user_id = ids[10] then 100 else 0 end)
      from public.athlete_progression g join public.results rs on rs.user_id = g.user_id and rs.event_id = ev and rs.state = 'published' where g.user_id = any(ids[1:25])),
    '42_crediti_della_Tappa_2', (select count(*) from public.race_credits c where c.user_id = any(ids) and c.source = 'stage_reward' and c.kind = 'half_price' and c.stage = 2),
    '43_premio_dell_invito_a_p10', (select g.xp || ' XP (gara ' || rs.xp_earned || ' + invito 100) · Tappa ' || g.level
        from public.athlete_progression g join public.results rs on rs.user_id = g.user_id and rs.event_id = ev and rs.state = 'published' where g.user_id = ids[10])
      || ' · crediti: ' || (select string_agg(c.source || ' ' || c.kind, ', ' order by c.source) from public.race_credits c where c.user_id = ids[10])
      || ' · invito ' || (select v.status from public.invites v where v.invited_user_id = ids[17])
      || ' · registro ' || (select (l.details->>'free_race') || ' / ' || (l.details->>'xp') from public.activity_log l
        where l.action = 'invite.reward' and l.target_id = ids[10]::text and l.created_at = now()),
    '44_non_partito_p20', (select t.rating || ' ' || t.league || ' · gare con rating ' || t.rated_races || ' · XP ' || g.xp || ' · Tappa ' || g.level || ' · finite ' || g.events_completed
        from public.athlete_ratings t join public.athlete_progression g on g.user_id = t.user_id where t.user_id = ids[20] and t.discipline = 'run')
      || ' · iscrizione ' || (select rg.status from public.registrations rg where rg.event_id = ev and rg.user_id = ids[20])
      || ' · risultato ' || (select rs.status || ' (XP ' || rs.xp_earned || ')' from public.results rs where rs.event_id = ev and rs.user_id = ids[20])
      || ' · storico ' || (select count(*) from public.rating_history h where h.user_id = ids[20]),
    '45_storico_e_regole', (select count(*) from public.rating_history h where h.event_id = ev) || ' righe · regole versione ' || (select t.rules_version from public.events t where t.id = ev),
    '46_tempi_salvati', (select count(*) from public.results rs where rs.event_id = ev and rs.finish_time_ms is not null));

  -- Tempo dichiarato dopo la gara: p05 (arrivato) lo cambia e il rating non si muove più; p20 (non partito) lo cambia e il
  -- rating di partenza lo segue ancora, perché la sua prima gara corsa deve ancora venire (regole versione 4).
  select t.rating into r05 from public.athlete_ratings t where t.user_id = ids[5] and t.discipline = 'run';
  select t.rating into r20 from public.athlete_ratings t where t.user_id = ids[20] and t.discipline = 'run';
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', ids[5], 'role', 'authenticated')::text, true);
  perform public.save_performance(5, 1080, null);   -- 18' sui 5 km invece di 19'15"
  perform set_config('request.jwt.claims', json_build_object('sub', ids[20], 'role', 'authenticated')::text, true);
  perform public.save_performance(5, 1500, null);   -- 25' sui 5 km invece di 31'30"
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object(
    '47_p05_cambia_il_tempo_dopo_la_gara', r05 || ' → ' || (select t.rating || ' ' || t.league || ' (partenza ' || t.start_rating || ')'
      from public.athlete_ratings t where t.user_id = ids[5] and t.discipline = 'run'),
    '48_p20_non_partito_cambia_il_tempo', r20 || ' → ' || (select t.rating || ' ' || t.league from public.athlete_ratings t where t.user_id = ids[20] and t.discipline = 'run'));

  -- Quello che vedono gli atleti: classifica della gara (mai tempi, mai i non partiti), città, profilo, avvisi, crediti.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', ids[22], 'role', 'authenticated')::text, true);
  j := public.athlete_stats(ids[3]);
  o := o || jsonb_build_object(
    '49_classifica_della_gara_vista_da_p22', (select jsonb_agg(t.place || ' ' || t.username || ' ' || case when t.delta > 0 then '+' else '' end || t.delta
        || case when t.is_me then ' (io)' else '' end order by t.ordinality) from public.event_ranking(ev) with ordinality t),
    '50_nella_classifica_della_gara', (select count(*) || ' righe · non partiti ' || count(*) filter (where t.status not in ('finished', 'dnf')) || ' · classificati ' || min(t.classified)
      from public.event_ranking(ev) t),
    '52_classifica_della_citta', (select jsonb_agg(t.rank || ' ' || t.username || ' ' || t.rating order by t.rank, t.username) from public.city_ranking('run', city_p) t),
    '53_profilo_di_p03_visto_da_p22', 'in città ' || (j->'city_rank'->>'run') || ' · variazione ' || (j->'points'->0->>'delta') || ' · posto ' || (j->'results'->0->>'position')
      || ' · km ' || (j->'results'->0->>'km') || ' · gare ' || jsonb_array_length(j->'results'),
    '56_notifiche_di_p22_risultati_spenti', (select jsonb_object_agg(s.kind, s.n) from (select t.kind, count(*) as n from public.my_notifications() t group by t.kind) s));
  perform set_config('request.jwt.claims', json_build_object('sub', ids[3], 'role', 'authenticated')::text, true);
  j := public.event_city_move(ev);
  o := o || jsonb_build_object(
    '51_p03_legge_solo_il_suo_risultato', (select count(*) || ' · ' || min(t.status) || ' · posto ' || min(t.position_wave) || ' · ' || min(t.rating_before) || '→'
        || min(t.rating_after) || ' · XP ' || min(t.xp_earned) from public.results t where t.event_id = ev),
    '54_posizione_in_citta_di_p03', jsonb_build_array(j->'rank_before', j->'rank_after', j->'total_after'),
    '55_notifiche_di_p03', (select jsonb_object_agg(s.kind, s.n) from (select t.kind, count(*) as n from public.my_notifications() t group by t.kind) s));
  perform set_config('request.jwt.claims', json_build_object('sub', ids[20], 'role', 'authenticated')::text, true);
  j := public.my_absences();
  o := o || jsonb_build_object('57_p20_assenze_e_notifiche', 'assenze ' || (j->>'count') || ' · pausa ' || coalesce(j->>'pause_until', 'nessuna') || ' · '
    || coalesce((select string_agg(t.kind, ', ' order by t.kind) from public.my_notifications() t), 'nessuna notifica'));
  perform set_config('request.jwt.claims', json_build_object('sub', ids[17], 'role', 'authenticated')::text, true);
  o := o || jsonb_build_object('58_crediti_di_p17', (select jsonb_agg(t.kind || ' · ' || t.source || coalesce(' · Tappa ' || t.stage, '') order by t.source) from public.my_credits() t));
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('59_notifiche_scritte', (select jsonb_object_agg(s.kind, s.n) from (select t.kind, count(*) as n from public.notifications t
    where t.user_id = any(ids) group by t.kind) s));

  -- ══ 8. CORREZIONE DI UNA SOLA GARA (pannello › Risultati › «Correggi solo questa gara»): p02 e p04 si scambiano il 3° e il
  --        4° posto. Si salva la correzione con tutti gli atleti della gara, si guarda l'anteprima, si pubblica.
  select jsonb_object_agg(p.username, jsonb_build_array(r.rating, g.xp, g.level)) into prima
    from public.athlete_ratings r join public.athlete_progression g on g.user_id = r.user_id join public.athlete_profiles p on p.user_id = r.user_id
    where r.user_id = any(ids) and r.discipline = 'run';
  select jsonb_agg(case when rs.status = 'finished'
      then jsonb_build_object('user_id', rs.user_id, 'status', 'finished', 'place', case rs.position_wave when 3 then 4 when 4 then 3 else rs.position_wave end)
      else jsonb_build_object('user_id', rs.user_id, 'status', rs.status) end)
    into righe from public.results rs where rs.event_id = ev and rs.state = 'published';
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_save_correction(ev, righe);
  perform set_config('role', 'postgres', true);   -- per i nomi: l'admin legge dalla tabella dei profili solo il suo
  o := o || jsonb_build_object('60_anteprima_della_correzione', (select jsonb_agg(p.username || ' ' || v.old_place || '°→' || v.place || '° · ' || v.old_rating_after || '→' || v.rating_after
        || ' · ' || v.old_xp || '→' || v.xp || ' XP · adesso ' || v.rating_now || '→' || v.rating_now_after || case when v.later then ' · gare dopo' else '' end order by v.place)
      from public.admin_correction_preview(ev) v join public.athlete_profiles p on p.user_id = v.user_id
      where (v.status, v.place, v.rating_after, v.xp) is distinct from (v.old_status, v.old_place, v.old_rating_after, v.old_xp)));
  perform set_config('role', 'authenticated', true);
  cnt := public.admin_publish_correction(ev, 'Prova: terzo e quarto invertiti al traguardo');
  perform set_config('role', 'postgres', true);
  select jsonb_object_agg(p.username, jsonb_build_array(r.rating, g.xp, g.level)) into got
    from public.athlete_ratings r join public.athlete_progression g on g.user_id = r.user_id join public.athlete_profiles p on p.user_id = r.user_id
    where r.user_id = any(ids) and r.discipline = 'run';
  o := o || jsonb_build_object(
    '61_correzione_pubblicata', cnt,
    '62_p02_e_p04_dopo', (select jsonb_object_agg(p.username, rs.position_wave || '° · ' || rs.rating_before || '→' || rs.rating_after || ' · ' || rs.xp_earned
        || ' XP · versione ' || rs.version || ' · prima ' || (rs.details->'previous'->>'place') || '° ' || (rs.details->'previous'->>'xp') || ' XP · Tappa ' || g.level
        || ' · XP totali ' || g.xp)
      from public.results rs join public.athlete_profiles p on p.user_id = rs.user_id join public.athlete_progression g on g.user_id = rs.user_id
      where rs.event_id = ev and rs.state = 'published' and rs.user_id in (ids[2], ids[4])),
    '63_gli_altri_invariati', (select bool_and(got->(k.key) = k.value) from jsonb_each(prima) k where k.key not in ('prova_p02', 'prova_p04')),
    '64_registro_della_correzione', (select (l.details->>'athletes') || ' atleti · cambiati ' || (l.details->>'changed') || ' · con gare dopo ' || (l.details->>'later_unchanged')
        || ' · nota ' || (l.details->>'note') from public.activity_log l where l.action = 'results.correct' and l.target_id = ev::text order by l.id desc limit 1));

  -- ══ 9. REGISTRO ATTIVITÀ e gara vera intatta.
  o := o || jsonb_build_object(
    '65_registro', (select jsonb_object_agg(s.action, s.n) from (select l.action, count(*) as n from public.activity_log l
        where l.created_at = now() and l.action in ('legal.accept', 'athlete.weekly_volume', 'athlete.save_details', 'invite.accept', 'event.create', 'event.waves',
          'event.publish', 'event.signup_open', 'presence.confirm', 'registration.signup', 'registration.wait', 'athlete.photo_consent', 'registration.check_in',
          'results.save', 'results.publish', 'invite.reward', 'results.correction_save', 'results.correct') group by l.action) s),
    '66_gara_vera_intatta', coalesce((select to_jsonb(t) = snap_vera from public.events t where t.id = vera), false)
      and (select count(*) from public.registrations r where r.event_id = vera) = iscritti_vera
      and not exists (select 1 from public.results rs where rs.event_id = vera and rs.created_at = now()));
  raise exception 'ESITO %', o;
end $$;

-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI (chiave → valore). Nell'«ESITO» le chiavi escono nell'ordine di jsonb (prima le più corte): contano i
-- numeri davanti. «k» = XP dei km di chi arriva: 12 se la gara conta un giro da 2,37 km (2,37 × 5 = 11,85 → 12); vedi 29.
-- I valori qui sotto sono scritti con k = 12; se 29 dice altro, gli XP cambiano di (k − 12), i rating no.
--
-- La gara vera e la copia
--  01_gara_vera                      le impostazioni lette, da guardare a occhio. Come dovrebbero essere (docs/05): stato published, sport run,
--                                    formato classic, via 2027-01-31 16:05 (o il ritrovo delle 15:30), data_da_fissare false, posti 25, prezzo_cent 0,
--                                    su_invito true, iscrizione choose_league, conferme_aperte false (si aprono dopo gli inviti), una partenza
--                                    [{"n": 1, "leghe": ["collina"]}]. distanza_m / giro_m / giri: vedi 29.
--  02_copia_diversa_dalla_vera       "nessuna differenza"   (altrimenti l'elenco di cosa la copia ha dovuto cambiare: è un problema della gara vera)
--  03_copia                          "published · conferme chiuse · posti 25 · via tra 10 ore · partenze: collina"
--
-- Registrazione
--  04_pettorale_100                  "reserved"
--  05_pettorale_gia_preso            "taken"
--  06_pettorale_1000                 "accettato (available → 1000)"   Il database accetta 1000 (fino a 9999); solo l'app si ferma a 999. «taken» se
--                                    un atleta vero ha già il 1000. Il pettorale viene subito annullato.
--  07_p17_usa_il_link_di_p10         true
--  08_profili                        "26 finiti · 26 pettorali tra 900 e 999 · tutti diversi true"
--  09_rating_di_partenza             "come attesi". Regola (docs/01): 10 km in 35' = 600, 15 punti in meno al minuto, tra 150 e 600; un tempo sui
--                                    5 km × 2,085; «Non lo so» 150 / 250 / 350 / 450; chi salta 250.
--                                      p01 17'00" (5 km) → 35,445' sui 10 → 593 Cresta   p02 17'45" → 570 Cresta   p03 37'40" (10 km) → 560 Cresta
--                                      p04 18'30" → 546 Cresta   p05 19'15" → 523 Cresta   p06 20'10" → 494 Passo   p07 43'00" (10 km) → 480 Passo
--                                      p08 21'00" → 468   p09 21'40" → 447   p10 22'20" → 427   p11 23'00" → 406   p12 23'45" → 382   p13 24'30" → 359 (Passo)
--                                      p14 25'15" → 335   p15 26'00" → 312   p16 27'00" → 281   p17 28'00" → 249   p18 29'00" → 218 (Collina)
--                                      p19 30'00" → 187   p20 31'30", p21 33'00", p22 35'00" → 150 (il minimo) (Valle)
--                                      p23 «Non lo so» 25–50 km a settimana → 350 Passo   p24 «Non lo so» meno di 10 km → 150 Valle   p25 salta → 250 Collina
--                                      p26 22'00" → 437 Passo
--  10_credito_di_p17_per_l_invito    "invited_first_race · half_price"   (prima gara a metà prezzo per chi è invitato, blocco 29)
--  11_consenso_foto_prima            "0 spuntati su 26"     (nessuna casella già spuntata)
--  12_termini_nome_contatto          "26 Termini · 25 con nome e cognome · 26 con contatto di emergenza"   (p25 il nome lo darà alla conferma)
--
-- Conferme
--  13_gara_vista_da_un_atleta        1
--  14_gara_vista_senza_accesso       0   (dal blocco 32 senza accesso la tabella delle gare non si legge)
--  15_conferma_a_conferme_chiuse     "closed"
--  16_p25_conferma_senza_nome        "name_required"
--  17_il_26_a_gara_piena             "full"   La conferma gratuita non ha lista d'attesa: il 26° è rifiutato. (Con l'iscrizione completa,
--                                    «register»: "in lista d'attesa".)
--  18_numeri_della_gara              "25 presi · 0 in attesa"   (con «register»: "25 presi · 1 in attesa")
--
-- Iscritti e giorno di gara
--  19_iscritti                       {"confirmed": 25}          (con «register»: anche "waiting": 1)
--  20_dati_per_i_due_csv             {"in_gara": 25, "pettorale": 25, "nome_utente": 25, "email": 25, "nome_e_cognome": 25, "contatto_di_emergenza": 25,
--                                     "tempo_dichiarato": 22, "leghe": "collina", "consenso_foto": 13}
--                                    Tutti i dati dei due CSV ci sono. La colonna «lega» dice Collina per tutti (la lega con cui partono), non la
--                                    lega del tempo dichiarato. 3 senza tempo (p23 e p24 «Non lo so», p25 salta).
--  21_fasce_dal_tempo_sui_5_km       [["prova_p01 17:00", "prova_p02 17:45", "prova_p03 18:04", "prova_p04 18:30", "prova_p05 19:15"],
--                                     ["prova_p06 20:10", "prova_p07 20:37", "prova_p08 21:00", "prova_p09 21:40", "prova_p10 22:20"],
--                                     ["prova_p11 23:00", "prova_p12 23:45", "prova_p13 24:30", "prova_p14 25:15", "prova_p15 26:00"],
--                                     ["prova_p16 27:00", "prova_p17 28:00", "prova_p18 29:00", "prova_p19 30:00", "prova_p20 31:30"],
--                                     ["prova_p21 33:00", "prova_p22 35:00", "prova_p23 senza tempo", "prova_p24 senza tempo", "prova_p25 senza tempo"]]
--                                    p03 e p07 hanno dato il tempo sui 10 km: 37'40" / 2,085 = 18'04", 43'00" / 2,085 = 20'37" (come il CSV dei pettorali).
--                                    Chi non ha un tempo finisce nell'ultima fascia: p23 (25–50 km a settimana) poi arriva 10°.
--  22_lobby_di_p01                   "open · collina · con codice true · presi 25"
--  23_griglia                        "partenze 1 · leghe [\"collina\"] · partono 25 · visibili 25 · posizioni false"   (niente posizioni con una sola partenza)
--  24_lobby_del_26                   "not_registered"
--  25_check_in_di_p01                "prova_p01 · pettorale <il primo numero libero da 900> · collina · già fatto false"
--  26_secondo_check_in               "prova_p25 · già fatto true"
--  27_iscritti_dopo_il_check_in      {"checked_in": 24, "confirmed": 1}
--
-- Risultati. Ordine dei tempi del giro: p03 7'58", p01 8'03", p02 8'21", p04 8'44", p06 9'10", p05 9'12", p07 e p08 9'40", p09 10'02",
-- p23 10'15", p10 10'30", p11 10'52", p12 11'10", p13 11'31", p25 11'55", p14 12'02", p16 12'40", p15 12'58", p17 13'20", p18 13'44",
-- p19 14'15", p24 14'50", p21 15'30", p22 16'40"; p20 non partito.
--  28_posti_dai_tempi                ["1 prova_p03", "2 prova_p01", "3 prova_p02", "4 prova_p04", "5 prova_p06", "6 prova_p05", "7 prova_p07", "7 prova_p08",
--                                     "9 prova_p09", "10 prova_p23", "11 prova_p10", "12 prova_p11", "13 prova_p12", "14 prova_p13", "15 prova_p25",
--                                     "16 prova_p14", "17 prova_p16", "18 prova_p15", "19 prova_p17", "20 prova_p18", "21 prova_p19", "22 prova_p24",
--                                     "23 prova_p21", "24 prova_p22"]          (pari tempo, pari posto: 7, 7, poi 9)
--  29_km_per_gli_XP                  "2.37 km a testa → 12 XP · giusto: un giro"   se la gara vera ha distanza 2370 m, oppure giro 2370 m e giri 1.
--                                    Con il solo giro da 2370 m (giri vuoto, distanza vuota: com'è la gara d'esempio dell'app) → "0 km … PROBLEMA".
--                                    Con la staffetta intera (5 giri = 11,85 km → 59 XP; 25 giri = 59,25 km → 296 XP) → "PROBLEMA: più del giro".
--  30_anteprima_acceso               "come attesa". Una partenza, 24 classificati (p20 non partito non conta), tutti a 250 (lega scelta Collina),
--                                    prima gara: K = 120, N − 1 = 23 → 120 / 23 = 5,217. Atteso 11,5 confronti su 23 (tutti pari).
--                                    Variazione = 5,217 × (battuti + ½ pari − 11,5), arrotondata, +5 di benvenuto a chi arriva:
--                                      posto  1: +60 +5 = +65 → 315     2: +55 → 310     3: +50 → 305     4: +44 → 299     5: +39 → 294     6: +34 → 289
--                                      7 e 7 (pari, 16,5 su 23): +26 → 281 tutti e due     9: +18 → 273    10: +13 → 268    11: +8 → 263    12: +3 → 258
--                                      13: −3 → 252   14: −8 → 247   15: −13 → 242   16: −18 → 237   17: −23 → 232   18: −29 → 226   19: −34 → 221
--                                      20: −39 → 216  21: −44 → 211  22: −50 → 205   23: −55 → 200   24: −60 +5 = −55 → 195
--                                    XP senza km: 100 a gara + podio 60 / 40 / 25 + 1 per punto guadagnato (massimo 50) + 100 prima gara:
--                                      1° 310, 2° 290, 3° 275, 4° 249, 5° 244, 6° 239, 7° 231, 9° 223, 10° 218, 11° 213, 12° 208, 13° 202, dal 14° 200.
--                                    Nessuno arriva a 350 (Passo) o scende oltre 200 − 50: tutti in Collina. Tutti Tappa 2 (200 XP). p20: 250 → 250, 0 XP.
--  31_acceso_tutti_da_250            "24 arrivati su 24 partono da 250"
--  32_anteprima_spento               "come attesa": ognuno parte dal rating del tempo dichiarato (chiave 09), stessi K e benvenuto.
--  33_se_ci_si_dimentica_l_interruttore
--                                    {"partono_da_250": 1, "primo": "prova_p03 560→586", "ultimo": "prova_p22 150→139", "promossi": ["prova_p06 in cresta"],
--                                     "leghe_dopo": {"cresta": 6, "passo": 8, "collina": 6, "valle": 4}}
--                                    È la regola unica del 9 dicembre, quella con cui si pubblica: il primo +26, l'ultimo −11, p06 promosso in Cresta
--                                    (+150 XP), i 24 sparsi su 4 leghe. Le chiavi 30 e 31 mostrano com'era con «tutti da 250», che non si usa più.
--  34_anteprima_non_si_vede_e_non_scrive  "0 · 560 cresta"   (p03 non vede l'anteprima e il suo rating non cambia finché non si pubblica)
--  35_pubblicati                     25
--
-- Dopo la pubblicazione (regola unica del 9 dicembre: si pubblica con il rating del profilo, cioè i numeri di 32)
--  36_rating_e_leghe                 {"prova_p01": [608, "cresta", 1, 0, 593], "prova_p02": [583, "cresta", 1, 0, 570], "prova_p03": [586, "cresta", 1, 0, 560],
--                                     "prova_p04": [558, "cresta", 1, 0, 546], "prova_p05": [529, "cresta", 1, 0, 523], "prova_p06": [511, "cresta", 1, 3, 494],
--                                     "prova_p07": [487, "passo", 1, 0, 480], "prova_p08": [478, "passo", 1, 0, 468], "prova_p09": [453, "passo", 1, 0, 447],
--                                     "prova_p10": [427, "passo", 1, 0, 427], "prova_p11": [406, "passo", 1, 0, 406], "prova_p12": [382, "passo", 1, 0, 382],
--                                     "prova_p13": [359, "passo", 1, 0, 359], "prova_p14": [330, "collina", 1, 0, 335], "prova_p15": [302, "collina", 1, 0, 312],
--                                     "prova_p16": [283, "collina", 1, 0, 281], "prova_p17": [247, "collina", 1, 0, 249], "prova_p18": [217, "collina", 1, 0, 218],
--                                     "prova_p19": [186, "valle", 1, 0, 187], "prova_p20": [150, "valle", 0, 0, 150], "prova_p21": [144, "valle", 1, 0, 150],
--                                     "prova_p22": [139, "valle", 1, 0, 150], "prova_p23": [373, "passo", 1, 0, 350], "prova_p24": [149, "valle", 1, 0, 150],
--                                     "prova_p25": [269, "collina", 1, 0, 250]}
--                                    (rating, lega, gare con rating, gare protette, rating di partenza: quello del profilo. p06 promosso in Cresta ha
--                                    3 gare protette. Chi arriva dove dice il suo tempo dichiarato si muove poco o niente: p10–p13 restano fermi.)
--  37_leghe_dopo                     {"cresta": 6, "passo": 8, "collina": 6, "valle": 4}
--  38_primo_e_ultimo                 "prova_p03 1° 560→586 (+26) cresta · prova_p22 24° 150→139 (-11) valle"
--  39_righe_XP                       {"prova_p03": "1° · finished 100, km 12, podium 60, rating 26, first_race 100 = 298",
--                                     "prova_p01": "2° · finished 100, km 12, podium 40, rating 15, first_race 100 = 267",
--                                     "prova_p02": "3° · finished 100, km 12, podium 25, rating 13, first_race 100 = 250",
--                                     "prova_p07": "7° · finished 100, km 12, rating 7, first_race 100 = 219",
--                                     "prova_p08": "7° · finished 100, km 12, rating 10, first_race 100 = 222",
--                                     "prova_p11": "12° · finished 100, km 12, first_race 100 = 212",
--                                     "prova_p22": "24° · finished 100, km 12, first_race 100 = 212"}
--  40_tappe_e_gare_finite            {"Tappa 2 · finite 1": 24, "Tappa 1 · finite 0": 1}
--  41_xp_uguali_ai_risultati         true   (XP di ognuno = XP della gara; p10 + 100 dell'invito)
--  42_crediti_della_Tappa_2          24     (metà prezzo, validi 12 mesi)
--  43_premio_dell_invito_a_p10       "312 XP (gara 212 + invito 100) · Tappa 2 · crediti: invite free, stage_reward half_price · invito credited · registro true / 100"
--                                    (p10 11°, rating fermo: 100 + 12 + 100 = 212; p17 ha finito la sua prima gara: a p10 una gara gratis e 100 XP)
--  44_non_partito_p20                "150 valle · gare con rating 0 · XP 0 · Tappa 1 · finite 0 · iscrizione dns · risultato dns (XP 0) · storico 0"
--  45_storico_e_regole               "24 righe · regole versione 4"
--  46_tempi_salvati                  0
--  47_p05_cambia_il_tempo_dopo_la_gara  "529 → 529 cresta (partenza 523)"   (tempo bloccato dopo la prima gara corsa)
--  48_p20_non_partito_cambia_il_tempo   "150 → 343 collina"   (25' × 2,085 = 52,125' → 600 − 15 × 17,125 = 343: non ha ancora corso, il tempo conta)
--  49_classifica_della_gara_vista_da_p22
--                                    ["1 prova_p03 +26", "2 prova_p01 +15", "3 prova_p02 +13", "4 prova_p04 +12", "5 prova_p06 +17", "6 prova_p05 +6",
--                                     "7 prova_p07 +7", "7 prova_p08 +10", "9 prova_p09 +6", "10 prova_p23 +23", "11 prova_p10 0", "12 prova_p11 0",
--                                     "13 prova_p12 0", "14 prova_p13 0", "15 prova_p25 +19", "16 prova_p14 -5", "17 prova_p16 +2", "18 prova_p15 -10",
--                                     "19 prova_p17 -2", "20 prova_p18 -1", "21 prova_p19 -1", "22 prova_p24 -1", "23 prova_p21 -6", "24 prova_p22 -11 (io)"]
--  50_nella_classifica_della_gara    "24 righe · non partiti 0 · classificati 24"   (posti e variazioni, niente tempi, niente p20)
--  51_p03_legge_solo_il_suo_risultato  "1 · finished · posto 1 · 560→586 · XP 298"
--  52_classifica_della_citta         ["1 prova_p01 608", "2 prova_p03 586", "3 prova_p02 583", "4 prova_p04 558", "5 prova_p05 529", "6 prova_p06 511",
--                                     "7 prova_p07 487", "8 prova_p08 478", "9 prova_p09 453", "10 prova_p10 427", "11 prova_p11 406", "12 prova_p12 382",
--                                     "13 prova_p23 373", "14 prova_p13 359", "15 prova_p14 330", "16 prova_p15 302", "17 prova_p16 283", "18 prova_p25 269",
--                                     "19 prova_p17 247", "20 prova_p18 217", "21 prova_p19 186", "22 prova_p24 149", "23 prova_p21 144", "24 prova_p22 139"]
--                                    (p20 e p26 non ci sono: nessuna gara con rating)
--  53_profilo_di_p03_visto_da_p22    "in città 2 · variazione 26 · posto 1 · km 2.37 · gare 1"   (km come 29; in città il primo è p01, 608)
--  54_posizione_in_citta_di_p03      [null, 2, 24]
--  55_notifiche_di_p03               {"new_stage": 1, "race_result": 1}
--  56_notifiche_di_p22_risultati_spenti  {"new_stage": 1, "race_result": 1}   (dal blocco 44 gli avvisi dentro l'app si vedono sempre, anche con «per ora no»)
--  57_p20_assenze_e_notifiche        "assenze 1 · pausa nessuna · absence_warning"   (nella pilota vera chi non viene si toglie dalla gara prima dei risultati)
--  58_crediti_di_p17                 ["half_price · invited_first_race", "half_price · stage_reward · Tappa 2"]
--  59_notifiche_scritte              {"new_stage": 24, "race_result": 24, "absence_warning": 1}
--
-- Correzione (p02 e p04 si scambiano il 3° e il 4° posto; si ricalcola dalla situazione di prima della gara)
--  60_anteprima_della_correzione     ["prova_p04 4°→3° · 558→564 · 224→255 XP · adesso 558→564", "prova_p02 3°→4° · 583→578 · 250→220 XP · adesso 583→578"]
--  61_correzione_pubblicata          25
--  62_p02_e_p04_dopo                 {"prova_p02": "4° · 570→578 · 220 XP · versione 2 · prima 3° 250 XP · Tappa 2 · XP totali 220",
--                                     "prova_p04": "3° · 546→564 · 255 XP · versione 2 · prima 4° 224 XP · Tappa 2 · XP totali 255"}
--  63_gli_altri_invariati            true
--  64_registro_della_correzione      "25 atleti · cambiati 2 · con gare dopo 0 · nota Prova: terzo e quarto invertiti al traguardo"
--
-- Registro e gara vera
--  65_registro                       {"legal.accept": 26, "athlete.weekly_volume": 2, "athlete.save_details": 158, "invite.accept": 1, "event.create": 1,
--                                     "event.waves": 1, "event.publish": 1, "event.signup_open": 1, "presence.confirm": 25, "athlete.photo_consent": 13,
--                                     "registration.check_in": 24, "results.save": 1, "results.publish": 1, "invite.reward": 1,
--                                     "results.correction_save": 1, "results.correct": 1}
--                                    (save_details 158: dal blocco 43 ogni passo della registrazione scrive nel registro; con «register»:
--                                    "registration.signup": 25 e "registration.wait": 1 al posto di "presence.confirm")
--  66_gara_vera_intatta              true
--
-- Meno sicuri (se non tornano, guardare prima qui):
--  · la copia si fa con jsonb_populate_record su tutta la riga della gara vera: se events ha colonne aggiunte fuori da docs/sql
--    (da Lovable) con un vincolo di unicità, la copia si ferma con un errore che nomina la colonna;
--  · 06 dipende dal 1000 nel database vero (libero o già preso); 25 contiene un pettorale che si sceglie al momento;
--  · 16: se il controllo di nome e cognome acceso nella prima riga non valesse (piano già in memoria), viene «PERMESSO (male)»:
--    non è un problema della gara (nel database vero il controllo è spento fino al merge);
--  · 29 e tutti gli XP dipendono dalla distanza della gara vera; i rating no;
--  · 33: i numeri a interruttore spento sono calcolati con il motore della simulazione (scripts/simulazione-rating), che è lo
--    stesso calcolo; nessuno è vicino a un arrotondamento (il più vicino è p02, 8,46 → 8);
--  · 56 vale con le scelte di notifica scritte nella prova; 59 conta anche le notifiche di Tappa, che non hanno la gara.
