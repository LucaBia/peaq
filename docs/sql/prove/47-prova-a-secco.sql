-- PROVA A SECCO del blocco 47 (casi limite della rilettura: gare con la data da definire, «Rimetti in gara» con uno sconto,
-- conservazione delle sospensioni, segnalazioni su un post cancellato). Si esegue in coda al blocco 47 senza il suo
-- «commit» finale. Atleti, gare e club finti («prova47…»); alla fine un errore apposta annulla ogni cosa, blocco 47
-- compreso («ESITO {...}»). Nella prova tutto succede nello stesso istante (una sola transazione): ogni atleta ha un solo
-- tentativo per gara, così le ore uguali non confondono niente. Sul database vero i trigger delle gare e il lavoro di
-- conservazione toccano anche dati veri (avvisi «nuova gara», righe più vecchie di 2 anni): tutto annullato dall'errore
-- finale; per questo i controlli guardano solo le righe finte. Valori attesi in fondo.
do $$
declare
  adm uuid; pilota uuid := '431dd231-6d5a-4d22-99e7-b68c03f0eb5f'; pil0 text; pilr0 text;
  -- 1. Annullare: d1 nella gara che passa a «data da definire», d2 a 40 ore dal via, d3 a 10 giorni dal via
  d1 uuid := gen_random_uuid(); d2 uuid := gen_random_uuid(); d3 uuid := gen_random_uuid();
  -- 2. Lista d'attesa: x1 lascia il posto, y1 aspetta, z1 ha un'offerta scaduta; x2 e y2 nella gara con la data fissata
  x1 uuid := gen_random_uuid(); y1 uuid := gen_random_uuid(); z1 uuid := gen_random_uuid(); x2 uuid := gen_random_uuid(); y2 uuid := gen_random_uuid();
  -- 3. «Rimetti in gara»: q1 credito usato altrove, q2 codice usato altrove, q3 credito ancora libero, q4 prezzo pieno,
  --    q5 aggiunto a mano, q6 e q7 nella gara a conferma gratuita
  q1 uuid := gen_random_uuid(); q2 uuid := gen_random_uuid(); q3 uuid := gen_random_uuid(); q4 uuid := gen_random_uuid();
  q5 uuid := gen_random_uuid(); q6 uuid := gen_random_uuid(); q7 uuid := gen_random_uuid();
  -- 4. Conservazione: s1 è sospeso da 3 anni e ha ancora l'account
  s1 uuid := gen_random_uuid();
  -- 5. Club: cap capitano, m1 scrive i post, m2 li segnala
  cap uuid := gen_random_uuid(); m1 uuid := gen_random_uuid(); m2 uuid := gen_random_uuid();
  ids uuid[]; names text[];
  et uuid; en uuid; ei uuid; ew uuid; ew2 uuid; ed uuid; ed2 uuid; ee uuid; we uuid; kc uuid;
  po1 uuid; po2 uuid; po3 uuid; rp1 uuid; rp2 uuid; rp3 uuid;
  su1 uuid; su2 uuid; su3 uuid; su4 uuid; su5 uuid;
  pay uuid; cr uuid; rid uuid; rid2 uuid; x text; j jsonb; o jsonb := '{}'::jsonb;
begin
  select user_id into adm from public.athlete_profiles where username = 'giometto';
  select md5(to_jsonb(e)::text) into pil0 from public.events e where e.id = pilota;
  select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) into pilr0 from public.registrations r where r.event_id = pilota;

  -- ══ 0. Dati veri che lo script non tocca (solo da sapere): offerte già fatte in gare con la data da definire,
  --       segnalazioni aperte su post già cancellati, sospensioni rimaste senza utente e mai chiuse.
  o := o || jsonb_build_object(
    '00_offerte_in_gare_con_data_da_definire', (select count(*) from public.registrations r join public.events e on e.id = r.event_id
      where e.date_tbd and r.status = 'offered'),
    '00_segnalazioni_aperte_su_post_cancellati', (select count(*) from public.content_reports c where c.target_type = 'club_post' and c.status = 'open'
      and not exists (select 1 from public.club_posts p where p.id = c.target_id)),
    '00_sospensioni_senza_utente_mai_chiuse', (select count(*) from public.account_suspensions ss where ss.user_id is null and ss.lifted_at is null));

  -- Atleti finti, tutti corsa, a Padova, registrati da 30 giorni, con nome e cognome.
  ids := array[d1, d2, d3, x1, y1, z1, x2, y2, q1, q2, q3, q4, q5, q6, q7, s1, cap, m1, m2];
  names := array['d1', 'd2', 'd3', 'x1', 'y1', 'z1', 'x2', 'y2', 'q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 's1', 'cap', 'm1', 'm2'];
  insert into auth.users (id, email) select t.u, 'prova47-' || t.nm || '@peaq.invalid' from unnest(ids, names) as t(u, nm);
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at)
    select t.u, 'prova47_' || t.nm, 'it-padova', 'run', now() - interval '30 days' from unnest(ids, names) as t(u, nm);
  insert into public.athlete_details (user_id, first_name, last_name) select u, 'Prova', 'Quarantasette' from unnest(ids) u
    on conflict (user_id) do update set first_name = excluded.first_name, last_name = excluded.last_name;
  insert into public.athlete_progression (user_id) select u from unnest(ids) u on conflict do nothing;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);

  -- ══ 1. Annullare un'iscrizione confermata e pagata (correzione 1). Tre gare da 20 €.
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, price_cents, payment_url)
    values ('Prova 47 · data da definire', 'run', now() + interval '10 days', 'published', 'register', true, 10, 2000, 'https://pagamenti.example/prova47') returning id into et;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, price_cents, payment_url)
    values ('Prova 47 · tra 40 ore', 'run', now() + interval '40 hours', 'published', 'register', true, 10, 2000, 'https://pagamenti.example/prova47') returning id into en;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, price_cents, payment_url)
    values ('Prova 47 · tra 10 giorni', 'run', now() + interval '10 days', 'published', 'register', true, 10, 2000, 'https://pagamenti.example/prova47') returning id into ei;

  -- d1 si iscrive e paga quando la gara ha la data; poi la data diventa «da definire» (quella indicativa è tra 30 ore:
  -- con la regola di prima il termine del rimborso sarebbe già passato da 18 ore, quindi niente rimborso).
  perform set_config('request.jwt.claims', json_build_object('sub', d1, 'role', 'authenticated')::text, true);
  x := public.register_for_event(et, 'collina', 'Mamma', '+39 333 1234567');
  select r.id into rid from public.registrations r where r.event_id = et and r.user_id = d1;
  select p.id into pay from public.payments p where p.registration_id = rid;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_payment(pay, 'paid');
  update public.events set date_tbd = true, starts_at = now() + interval '30 hours' where id = et;
  perform set_config('request.jwt.claims', json_build_object('sub', d1, 'role', 'authenticated')::text, true);
  j := public.event_registration(et);
  -- In due istruzioni: una lettura nella stessa istruzione dell'annullamento vedrebbe lo stato di prima.
  x := x || ' / ' || public.cancel_registration(et);
  o := o || jsonb_build_object('01_data_da_definire_annulla', jsonb_build_array(x, j->>'status', j ? 'refund_until', j->'refund_until',
    (select p.status from public.payments p where p.id = pay), (select p.forfeited_at is null from public.payments p where p.id = pay)));

  -- d2: data fissata, via tra 40 ore (termine del rimborso passato da 8 ore): come prima, niente rimborso.
  perform set_config('request.jwt.claims', json_build_object('sub', d2, 'role', 'authenticated')::text, true);
  x := public.register_for_event(en, 'collina', 'Mamma', '+39 333 1234567');
  select r.id into rid from public.registrations r where r.event_id = en and r.user_id = d2;
  select p.id into pay from public.payments p where p.registration_id = rid;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_payment(pay, 'paid');
  perform set_config('request.jwt.claims', json_build_object('sub', d2, 'role', 'authenticated')::text, true);
  j := public.event_registration(en);
  x := x || ' / ' || public.cancel_registration(en);
  o := o || jsonb_build_object('02_data_fissata_annulla_in_ritardo', jsonb_build_array(x,
    (j->>'refund_until')::timestamptz = (select e.starts_at - interval '48 hours' from public.events e where e.id = en),
    (select p.status from public.payments p where p.id = pay), (select p.forfeited_at is not null from public.payments p where p.id = pay)));

  -- d3: data fissata, via tra 10 giorni: come prima, rimborso.
  perform set_config('request.jwt.claims', json_build_object('sub', d3, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ei, 'collina', 'Mamma', '+39 333 1234567');
  select r.id into rid from public.registrations r where r.event_id = ei and r.user_id = d3;
  select p.id into pay from public.payments p where p.registration_id = rid;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_payment(pay, 'paid');
  perform set_config('request.jwt.claims', json_build_object('sub', d3, 'role', 'authenticated')::text, true);
  j := public.event_registration(ei);
  x := x || ' / ' || public.cancel_registration(ei);
  o := o || jsonb_build_object('03_data_fissata_annulla_in_tempo', jsonb_build_array(x, (j->>'refund_until') is not null,
    (select p.status from public.payments p where p.id = pay)));

  -- ══ 2. Lista d'attesa (correzione 2). Due gare gratuite con iscrizione completa, un posto solo.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity)
    values ('Prova 47 · attesa senza data', 'run', now() + interval '10 days', 'published', 'register', true, 1) returning id into ew;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity)
    values ('Prova 47 · attesa con la data', 'run', now() + interval '10 days', 'published', 'register', true, 1) returning id into ew2;

  -- Gara ew: x1 ha il posto, y1 aspetta, z1 aveva un'offerta scaduta un'ora fa. Poi la data diventa «da definire» e x1 annulla.
  perform set_config('request.jwt.claims', json_build_object('sub', x1, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ew, 'collina', 'Mamma', '+39 333 1234567');
  perform set_config('request.jwt.claims', json_build_object('sub', y1, 'role', 'authenticated')::text, true);
  x := x || ' / ' || public.register_for_event(ew, 'collina', 'Mamma', '+39 333 1234567');
  insert into public.registrations (event_id, user_id, status, league_snapshot, offered_until) values (ew, z1, 'offered', 'collina', now() - interval '1 hour');
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  update public.events set date_tbd = true where id = ew;
  perform set_config('request.jwt.claims', json_build_object('sub', x1, 'role', 'authenticated')::text, true);
  x := x || ' / ' || public.cancel_registration(ew);
  o := o || jsonb_build_object('04_data_da_definire_nessuna_offerta', jsonb_build_array(x,
    (select jsonb_object_agg(p.username, r.status) from public.registrations r join public.athlete_profiles p on p.user_id = r.user_id
      where r.event_id = ew and r.user_id in (y1, z1)),
    (select count(*) from public.notifications nn where nn.kind = 'waitlist_offer' and nn.event_id = ew)));

  -- Gara ew2, con la data fissata: come prima, il posto lasciato da x2 viene offerto a y2 per 12 ore.
  perform set_config('request.jwt.claims', json_build_object('sub', x2, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ew2, 'collina', 'Mamma', '+39 333 1234567');
  perform set_config('request.jwt.claims', json_build_object('sub', y2, 'role', 'authenticated')::text, true);
  x := x || ' / ' || public.register_for_event(ew2, 'collina', 'Mamma', '+39 333 1234567');
  perform set_config('request.jwt.claims', json_build_object('sub', x2, 'role', 'authenticated')::text, true);
  x := x || ' / ' || public.cancel_registration(ew2);
  o := o || jsonb_build_object('05_data_fissata_offerta', jsonb_build_array(x,
    (select r.status from public.registrations r where r.event_id = ew2 and r.user_id = y2),
    (select round(extract(epoch from r.offered_until - now()) / 3600) from public.registrations r where r.event_id = ew2 and r.user_id = y2),
    (select count(*) from public.notifications nn where nn.kind = 'waitlist_offer' and nn.event_id = ew2)));

  -- Quando la gara ew ha di nuovo la data, alla prima azione sulla gara il posto libero va a y1 (che non ha perso la fila).
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  update public.events set date_tbd = false where id = ew;
  perform public.peaq_waitlist_offer(ew);
  o := o || jsonb_build_object('06_data_fissata_di_nuovo', jsonb_build_array(
    (select r.status from public.registrations r where r.event_id = ew and r.user_id = y1),
    (select count(*) from public.notifications nn where nn.kind = 'waitlist_offer' and nn.event_id = ew)));

  -- ══ 3. «Rimetti in gara» (correzione 3). Due gare da 20 €, un codice del 10 % valido per tutte le gare, una gara a
  --       conferma gratuita (come la pilota).
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, price_cents, payment_url)
    values ('Prova 47 · a pagamento', 'run', now() + interval '10 days', 'published', 'register', true, 10, 2000, 'https://pagamenti.example/prova47') returning id into ed;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity, price_cents, payment_url)
    values ('Prova 47 · altra gara', 'run', now() + interval '12 days', 'published', 'register', true, 10, 2000, 'https://pagamenti.example/prova47') returning id into ed2;
  insert into public.events (title, discipline, starts_at, status, signup_mode, signup_open, capacity)
    values ('Prova 47 · conferma', 'run', now() + interval '10 days', 'published', 'choose_league', true, 30) returning id into ee;
  insert into public.event_waves (event_id, number, leagues, published_at) values (ee, 1, array['collina'], now()) returning id into we;
  perform public.admin_create_discount_code('PROVA47Q', 10, null);
  insert into public.race_credits (user_id, source, kind, expires_at) values
    (q1, 'invited_first_race', 'half_price', now() + interval '1 year'), (q3, 'invited_first_race', 'half_price', now() + interval '1 year');

  -- q1: metà prezzo (10 €), annulla prima di pagare (il credito torna libero), poi usa lo stesso credito per l'altra gara.
  -- «Rimetti in gara» nella prima: lo sconto non ha più un credito. Prima del blocco 47 tornava «da pagare» a 10 €.
  perform set_config('request.jwt.claims', json_build_object('sub', q1, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ed, 'collina', 'Mamma', '+39 333 1234567');
  x := x || ' / ' || public.cancel_registration(ed);
  x := x || ' / ' || public.register_for_event(ed2, 'collina', 'Mamma', '+39 333 1234567');
  select r.id into rid from public.registrations r where r.event_id = ed and r.user_id = q1;
  select r.id into rid2 from public.registrations r where r.event_id = ed2 and r.user_id = q1;
  select c.id into cr from public.race_credits c where c.user_id = q1;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin perform public.admin_set_registration(ed, q1, 'confirmed', 'collina'); x := x || ' / PERMESSO (male)';
  exception when others then x := x || ' / ' || sqlerrm; end;
  o := o || jsonb_build_object('07_credito_usato_per_un_altra_gara', jsonb_build_array(x,
    (select r.status || ' · ' || r.price_cents from public.registrations r where r.id = rid),
    (select jsonb_agg(p.status || ' ' || p.amount_cents order by p.status) from public.payments p where p.registration_id = rid),
    (select c.used_registration_id = rid2 from public.race_credits c where c.id = cr),
    (select count(*) from public.activity_log l where l.action = 'registration.add' and l.target_id = q1::text)));

  -- q2: codice del 10 % (18 €), annulla prima di pagare (il codice torna usabile), poi lo usa per l'altra gara.
  perform set_config('request.jwt.claims', json_build_object('sub', q2, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ed, 'collina', 'Papà', '+39 333 7654321', false, 'PROVA47Q');
  x := x || ' / ' || public.cancel_registration(ed);
  x := x || ' / ' || public.register_for_event(ed2, 'collina', 'Papà', '+39 333 7654321', false, 'PROVA47Q');
  select r.id into rid from public.registrations r where r.event_id = ed and r.user_id = q2;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin perform public.admin_set_registration(ed, q2, 'confirmed', 'collina'); x := x || ' / PERMESSO (male)';
  exception when others then x := x || ' / ' || sqlerrm; end;
  o := o || jsonb_build_object('08_codice_usato_per_un_altra_gara', jsonb_build_array(x,
    (select r.status || ' · ' || r.price_cents from public.registrations r where r.id = rid),
    (select jsonb_agg(p.status || ' ' || p.amount_cents order by p.status) from public.payments p where p.registration_id = rid),
    (select u.released_at is not null from public.discount_redemptions u where u.registration_id = rid),
    (select count(*) from public.discount_redemptions u where u.user_id = q2 and u.released_at is null)));

  -- q3: metà prezzo, annulla prima di pagare, il credito resta libero: «Rimetti in gara» come nel blocco 45.
  perform set_config('request.jwt.claims', json_build_object('sub', q3, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ed, 'collina', 'Mamma', '+39 333 1234567');
  x := x || ' / ' || public.cancel_registration(ed);
  select r.id into rid from public.registrations r where r.event_id = ed and r.user_id = q3;
  select c.id into cr from public.race_credits c where c.user_id = q3;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_registration(ed, q3, 'confirmed', 'collina');
  o := o || jsonb_build_object('09_credito_ancora_libero', jsonb_build_array(x,
    (select r.status from public.registrations r where r.id = rid),
    (select jsonb_agg(p.status || ' ' || p.amount_cents order by p.status) from public.payments p where p.registration_id = rid),
    (select c.used_registration_id = rid and c.released_registration_id is null from public.race_credits c where c.id = cr),
    (select l.details - 'event' - 'start' from public.activity_log l where l.action = 'registration.add' and l.target_id = q3::text order by l.id desc limit 1)));

  -- q4: prezzo pieno, annulla prima di pagare: nessuno sconto da controllare, torna «da pagare» a 20 €.
  perform set_config('request.jwt.claims', json_build_object('sub', q4, 'role', 'authenticated')::text, true);
  x := public.register_for_event(ed, 'collina', 'Mamma', '+39 333 1234567');
  x := x || ' / ' || public.cancel_registration(ed);
  select r.id into rid from public.registrations r where r.event_id = ed and r.user_id = q4;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_registration(ed, q4, 'confirmed', 'collina');
  o := o || jsonb_build_object('10_prezzo_pieno', jsonb_build_array(x,
    (select r.status from public.registrations r where r.id = rid),
    (select jsonb_agg(p.status || ' ' || p.amount_cents order by p.status) from public.payments p where p.registration_id = rid),
    (select l.details - 'event' - 'start' from public.activity_log l where l.action = 'registration.add' and l.target_id = q4::text order by l.id desc limit 1)));

  -- q5: aggiunto a mano dal pannello (iscrizione senza prezzo), tolto e rimesso: non è uno sconto, torna in gara.
  -- Il registro ora ha i contatori anche a 0 (prima del blocco 47 non scriveva niente sui soldi).
  perform public.admin_set_registration(ed, q5, 'confirmed', 'collina');
  perform public.admin_set_registration(ed, q5, 'cancelled_by_admin');
  begin perform public.admin_set_registration(ed, q5, 'confirmed', 'collina'); x := 'ok';
  exception when others then x := sqlerrm; end;
  o := o || jsonb_build_object('11_aggiunto_a_mano_senza_prezzo', jsonb_build_array(x,
    (select r.status from public.registrations r where r.event_id = ed and r.user_id = q5),
    (select l.details - 'event' - 'start' from public.activity_log l where l.action = 'registration.add' and l.target_id = q5::text order by l.id desc limit 1)));

  -- q6: gara a conferma gratuita, aveva annullato: torna in gara come prima, con i contatori a 0 nel registro.
  -- q7: mai iscritto, aggiunto per la prima volta: nel registro niente «credits» (non era un'iscrizione chiusa).
  insert into public.registrations (event_id, user_id, status, league_snapshot, wave_id, cancelled_at) values (ee, q6, 'cancelled_by_user', 'collina', we, now());
  perform public.admin_set_registration(ee, q6, 'confirmed', 'collina');
  perform public.admin_set_registration(ee, q7, 'confirmed', 'collina');
  o := o || jsonb_build_object('12_gara_a_conferma', jsonb_build_array(
    (select r.status from public.registrations r where r.event_id = ee and r.user_id = q6),
    (select l.details - 'event' - 'start' from public.activity_log l where l.action = 'registration.add' and l.target_id = q6::text order by l.id desc limit 1),
    (select l.details ? 'credits' from public.activity_log l where l.action = 'registration.add' and l.target_id = q7::text order by l.id desc limit 1),
    (select count(*) from public.payments p join public.registrations r on r.id = p.registration_id where r.event_id = ee)));

  -- ══ 4. Conservazione (correzione 4). Cinque sospensioni finte: senza utente e mai chiusa da 3 anni (si cancella: è il
  --       caso nuovo) e da 1 anno (resta); account ancora sospeso da 3 anni (resta: l'account esiste); senza utente chiusa
  --       da 3 anni (si cancella, come prima) e chiusa da 1 anno (resta, come prima).
  insert into public.account_suspensions (user_id, reason, suspended_by, suspended_at) values (null, 'Prova 47 · senza utente, aperta da 3 anni', adm, now() - interval '3 years') returning id into su1;
  insert into public.account_suspensions (user_id, reason, suspended_by, suspended_at) values (null, 'Prova 47 · senza utente, aperta da 1 anno', adm, now() - interval '1 year') returning id into su2;
  insert into public.account_suspensions (user_id, reason, suspended_by, suspended_at) values (s1, 'Prova 47 · account sospeso da 3 anni', adm, now() - interval '3 years') returning id into su3;
  insert into public.account_suspensions (user_id, reason, suspended_by, suspended_at, lifted_at, lift_note)
    values (null, 'Prova 47 · senza utente, chiusa da 3 anni', adm, now() - interval '4 years', now() - interval '3 years', 'account eliminato') returning id into su4;
  insert into public.account_suspensions (user_id, reason, suspended_by, suspended_at, lifted_at, lift_note)
    values (null, 'Prova 47 · senza utente, chiusa da 1 anno', adm, now() - interval '3 years', now() - interval '1 year', 'account eliminato') returning id into su5;
  j := public.peaq_cron_retention();
  o := o || jsonb_build_object(
    '13_conservazione_sospensioni_rimaste', (select jsonb_agg(t.nm order by t.nm)
      from unnest(array[su1, su2, su3, su4, su5], array['1_senza_utente_aperta_da_3_anni', '2_senza_utente_aperta_da_1_anno', '3_account_sospeso_da_3_anni',
        '4_senza_utente_chiusa_da_3_anni', '5_senza_utente_chiusa_da_1_anno']) as t(u, nm)
      where exists (select 1 from public.account_suspensions ss where ss.id = t.u)),
    '14_conservazione_contate_e_nel_registro', jsonb_build_array((j->>'suspensions')::int >= 2,
      (select (l.details->>'suspensions')::int = (j->>'suspensions')::int from public.activity_log l
        where l.action = 'system.retention' and l.created_at = now() order by l.id desc limit 1)),
    '15_account_ancora_sospeso', public.peaq_suspended(s1));

  -- ══ 5. Post cancellato (correzione 5). Club finto: m1 scrive due post, il capitano uno. Sul primo post di m1 una
  --       segnalazione aperta (di m2) e una già guardata (del capitano); sul secondo una aperta (di m2).
  insert into public.clubs (name, city_id) values ('Prova 47 Club', 'it-padova') returning id into kc;
  insert into public.club_members (club_id, user_id, role) values (kc, cap, 'captain'), (kc, m1, 'member'), (kc, m2, 'member');
  insert into public.club_posts (club_id, author_id, body) values (kc, m1, 'Prova 47 · post da cancellare') returning id into po1;
  insert into public.club_posts (club_id, author_id, body) values (kc, m1, 'Prova 47 · secondo post') returning id into po2;
  insert into public.club_posts (club_id, author_id, body) values (kc, cap, 'Prova 47 · post del capitano') returning id into po3;
  insert into public.content_reports (reporter_id, target_type, target_id, reason) values (m2, 'club_post', po1, 'spam') returning id into rp1;
  insert into public.content_reports (reporter_id, target_type, target_id, reason, status, reviewed_by, reviewed_at)
    values (cap, 'club_post', po1, 'other', 'reviewed', adm, now()) returning id into rp2;
  insert into public.content_reports (reporter_id, target_type, target_id, reason) values (m2, 'club_post', po2, 'spam') returning id into rp3;
  -- m2 non può cancellare il post di un altro (come prima): niente cambia. Poi m1 cancella il suo primo post.
  perform set_config('request.jwt.claims', json_build_object('sub', m2, 'role', 'authenticated')::text, true);
  begin perform public.delete_club_post(po2); x := 'PERMESSO (male)'; exception when others then x := sqlerrm; end;
  perform set_config('request.jwt.claims', json_build_object('sub', m1, 'role', 'authenticated')::text, true);
  perform public.delete_club_post(po1);
  o := o || jsonb_build_object('16_post_cancellato_da_chi_l_ha_scritto', jsonb_build_array(x,
    (select count(*) from public.club_posts p where p.id in (po1, po2)),
    (select c.status || ' · ' || (c.reviewed_at is not null)::text from public.content_reports c where c.id = rp1),
    (select c.status from public.content_reports c where c.id = rp2),
    (select c.status from public.content_reports c where c.id = rp3),
    (select l.details->'reports_closed' from public.activity_log l where l.action = 'club.post_delete' and l.details->>'post' = po1::text order by l.id desc limit 1)));
  -- Il capitano cancella il secondo post di m1 (una segnalazione aperta) e il suo (nessuna segnalazione: registro come prima).
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  perform public.delete_club_post(po2);
  perform public.delete_club_post(po3);
  o := o || jsonb_build_object('17_capitano_e_post_senza_segnalazioni', jsonb_build_array(
    (select count(*) from public.club_posts p where p.club_id = kc),
    (select c.status from public.content_reports c where c.id = rp3),
    (select l.details ? 'reports_closed' from public.activity_log l where l.action = 'club.post_delete' and l.details->>'post' = po3::text order by l.id desc limit 1)));

  -- ══ 6. Permessi delle funzioni toccate e gara pilota.
  o := o || jsonb_build_object(
    '18_funzioni_interne_non_chiamabili', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('peaq_waitlist_offer', 'peaq_cron_retention')
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
    '19_funzioni_non_per_anon', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('cancel_registration', 'event_registration', 'admin_set_registration', 'delete_club_post')
      and has_function_privilege('anon', p.oid, 'execute')),
    '20_funzioni_per_chi_ha_fatto_l_accesso', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('cancel_registration', 'event_registration', 'admin_set_registration', 'delete_club_post')
      and has_function_privilege('authenticated', p.oid, 'execute')),
    '21_security_definer_e_search_path', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('cancel_registration', 'event_registration', 'admin_set_registration', 'delete_club_post', 'peaq_waitlist_offer', 'peaq_cron_retention')
      and p.prosecdef and p.proconfig @> array['search_path=public']),
    '22_una_sola_versione_per_funzione', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('cancel_registration', 'event_registration', 'admin_set_registration', 'delete_club_post', 'peaq_waitlist_offer', 'peaq_cron_retention')),
    '23_pilota_pubblicata_con_le_conferme_chiuse', (select e.status = 'published' and not e.signup_open from public.events e where e.id = pilota),
    '24_pilota_intatta', (select md5(to_jsonb(e)::text) = pil0 from public.events e where e.id = pilota)
      and (select md5(coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]')::text) from public.registrations r where r.event_id = pilota) = pilr0);

  raise exception 'ESITO %', o;
end $$;

-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- VALORI ATTESI
--  00_offerte_in_gare_con_data_da_definire     0     (dati veri; se è più di 0: quelle offerte non si possono accettare,
--                                                     scadono da sole e chi le aveva esce dalla fila: dirlo a Giovanni)
--  00_segnalazioni_aperte_su_post_cancellati   0     (dati veri; se è più di 0 vanno archiviate a mano dal pannello)
--  00_sospensioni_senza_utente_mai_chiuse      0     (dati veri; se è più di 0 le cancella il lavoro notturno dopo 2 anni)
--  01_data_da_definire_annulla                 ["pending_payment / refund", "confirmed", true, null, "to_refund", true]
--                                                    (prima del blocco 47: «no_refund», refund_until con una data, pagamento
--                                                     «paid» e perso)
--  02_data_fissata_annulla_in_ritardo          ["pending_payment / no_refund", true, "paid", true]   (come prima)
--  03_data_fissata_annulla_in_tempo            ["pending_payment / refund", true, "to_refund"]       (come prima)
--  04_data_da_definire_nessuna_offerta         ["confirmed / waiting / cancelled", {"prova47_y1": "waiting", "prova47_z1": "expired"}, 0]
--                                                    (prima del blocco 47: y1 «offered» e 1 avviso; l'offerta scaduta di z1
--                                                     si chiude comunque)
--  05_data_fissata_offerta                     ["confirmed / waiting / cancelled", "offered", 12, 1]  (come prima)
--  06_data_fissata_di_nuovo                    ["offered", 1]
--  07_credito_usato_per_un_altra_gara          ["pending_payment / cancelled / pending_payment / discount_gone", "cancelled_by_user · 1000",
--                                               ["failed 1000"], true, 0]
--                                                    (niente cambia: iscrizione chiusa, nessun pagamento nuovo, credito sull'altra
--                                                     gara, niente nel registro; prima del blocco 47: «da pagare» a 10 € senza credito)
--  08_codice_usato_per_un_altra_gara           ["pending_payment / cancelled / pending_payment / discount_gone", "cancelled_by_user · 1800",
--                                               ["failed 1800"], true, 1]
--                                                    (il codice resta liberato per questa gara e usato una volta sola, nell'altra)
--  09_credito_ancora_libero                    ["pending_payment / cancelled", "pending_payment", ["failed 1000", "pending 1000"], true,
--                                               {"from": "cancelled_by_user", "codes": 0, "credits": 1, "payment": "to_pay"}]   (come prima)
--  10_prezzo_pieno                             ["pending_payment / cancelled", "pending_payment", ["failed 2000", "pending 2000"],
--                                               {"from": "cancelled_by_user", "codes": 0, "credits": 0, "payment": "to_pay"}]   (come prima)
--  11_aggiunto_a_mano_senza_prezzo             ["ok", "confirmed", {"from": "cancelled_by_admin", "codes": 0, "credits": 0, "payment": null}]
--                                                    (prima del blocco 47 il registro aveva {} : niente sui soldi)
--  12_gara_a_conferma                          ["confirmed", {"from": "cancelled_by_user", "codes": 0, "credits": 0, "payment": null}, false, 0]
--  13_conservazione_sospensioni_rimaste        ["2_senza_utente_aperta_da_1_anno", "3_account_sospeso_da_3_anni", "5_senza_utente_chiusa_da_1_anno"]
--                                                    (prima del blocco 47 restava anche «1_senza_utente_aperta_da_3_anni»)
--  14_conservazione_contate_e_nel_registro     [true, true]
--  15_account_ancora_sospeso                   true
--  16_post_cancellato_da_chi_l_ha_scritto      ["forbidden", 1, "dismissed · true", "reviewed", "open", 1]
--                                                    (prima del blocco 47 la terza voce era «open · false»)
--  17_capitano_e_post_senza_segnalazioni       [0, "dismissed", false]
--  18_funzioni_interne_non_chiamabili          0
--  19_funzioni_non_per_anon                    0
--  20_funzioni_per_chi_ha_fatto_l_accesso      4
--  21_security_definer_e_search_path           6
--  22_una_sola_versione_per_funzione           6     (nessuna firma nuova accanto a quelle di prima)
--  23_pilota_pubblicata_con_le_conferme_chiuse true
--  24_pilota_intatta                           true
--
-- Dopo il blocco 47 cambia un valore atteso della prova del blocco 45: «21_P09_gara_a_conferma» diventa
-- ["confirmed", 0, true] (il registro ora ha «payment» anche senza soldi, con null).
