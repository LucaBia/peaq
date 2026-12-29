-- PEAQ Race · blocco 47 · casi limite trovati dalla rilettura indipendente del 9 dicembre 2026, tutti fuori dalla gara
-- pilota: gare con la «data da definire», «Rimetti in gara» con uno sconto, conservazione delle sospensioni, segnalazioni
-- su un post cancellato. Prova: docs/sql/prove/47-prova-a-secco.sql.
-- Solo funzioni ricreate con la stessa firma e le stesse colonne, partendo dalla loro ultima versione (indicata accanto a
-- ognuna). Nessuna tabella, nessuna colonna e nessun dato cambia. Il sito pubblicato da main non chiama nessuna di queste
-- funzioni. La gara pilota non cambia: ha la data fissata ed è a conferma gratuita (niente pagamenti, crediti, codici,
-- lista d'attesa).
--
-- Cosa cambia e perché, un punto per correzione:
--  1. Gara con la «data da definire» (events.date_tbd): annullare un'iscrizione confermata. Il termine del rimborso si
--     calcolava sulla data indicativa (starts_at, che l'app non mostra): se era a meno di 48 ore, o già passata, chi
--     annullava perdeva i soldi (e il credito o il codice usati). Ora con la data da definire cancel_registration rimborsa
--     sempre, ed event_registration restituisce refund_until = null (stessa chiave, senza valore: non c'è un termine).
--  2. Gara con la «data da definire»: lista d'attesa. peaq_waitlist_offer offriva il posto liberato al primo in fila, che
--     non poteva accettarlo (register_for_event risponde «closed»): un avviso inutile, 12 ore perse a testa, e chi lasciava
--     scadere l'offerta usciva dalla fila. Ora con la data da definire non si offre niente e chi aspetta resta in fila al
--     suo posto. Le offerte già scadute si chiudono comunque prima, come oggi. Quando la data viene fissata i posti liberi
--     si offrono alla prima azione sulla gara (un'iscrizione, un annullamento), come sempre.
--  3. «Rimetti in gara» (admin_set_registration con 'confirmed' o 'checked_in' su un'iscrizione chiusa) con uno sconto che
--     non c'è più. Se l'iscrizione aveva uno sconto (il suo prezzo è minore del prezzo della gara) e il credito o il codice
--     che lo giustificava non si può legare di nuovo (già usato per un'altra gara, o sparito), l'atleta tornava in gara al
--     prezzo scontato senza più averne diritto. Ora la funzione rifiuta con «discount_gone» e non cambia niente.
--     Un'iscrizione senza prezzo (aggiunta a mano dal pannello, o mai uscita dalla lista d'attesa) non ha sconti da
--     controllare. In più, quando l'iscrizione era chiusa, il registro scrive sempre «from», «payment», «credits» e
--     «codes», anche a 0 (prima solo se c'era un pagamento, un credito o un codice).
--  4. Conservazione (peaq_cron_retention, lavoro «peaq-conservazione»): si cancellano anche le sospensioni rimaste senza
--     utente e mai chiuse, 2 anni dopo l'inizio. delete_my_account le chiude da sola (blocco 43); restano aperte solo se
--     l'account sparisce in un altro modo (per esempio cancellato da Supabase). Prima restavano per sempre. La
--     sospensione ancora in corso di un account che esiste non si tocca; quelle chiuse seguono la regola di prima (2 anni
--     dalla chiusura).
--  5. delete_club_post: quando un post viene cancellato (da chi l'ha scritto o dal capitano), le segnalazioni ancora aperte
--     su quel post si archiviano («dismissed»), come fa già delete_my_account (blocco 43). Prima restavano aperte in
--     «Da sistemare», su un post che non esiste più, fino alla cancellazione dopo 2 anni. Il registro
--     («club.post_delete») dice quante (reports_closed), solo se ce ne sono.
--
-- Non toccati: i dati di oggi (la prova conta, nei controlli «00», le offerte già fatte in gare con la data da definire,
-- le segnalazioni già aperte su post cancellati e le sospensioni già rimaste senza utente).
--
-- Si può rieseguire (solo «create or replace» e permessi). Tutto o niente.
begin;

-- ══ 1. Annullare con la data da definire (correzione 1). Ultima versione: blocco 44. Cambia solo «refund».
create or replace function public.cancel_registration(_event_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); e public.events%rowtype; r public.registrations%rowtype; refund boolean; paid boolean; o text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  select * into e from public.events where id = _event_id;
  if e.id is null then raise exception 'not_found'; end if;
  select * into r from public.registrations where event_id = _event_id and user_id = uid;
  if r.id is null or r.status not in ('pending_payment','confirmed','waiting','offered') then raise exception 'locked'; end if;
  -- A gara partita non si annulla più: chi non si presenta resta un'assenza.
  if not e.date_tbd and e.starts_at <= now() then raise exception 'closed'; end if;
  -- Blocco 47: con la data da definire non c'è un termine (starts_at è solo indicativa): si rimborsa sempre.
  refund := r.status <> 'confirmed' or e.date_tbd or now() <= public.peaq_refund_until(e, uid);
  paid := exists (select 1 from public.payments p where p.registration_id = r.id and p.status = 'paid' and p.forfeited_at is null);
  update public.registrations set status = 'cancelled_by_user', cancelled_at = now(), offered_until = null, updated_at = now() where id = r.id;
  perform public.peaq_close_registration(r.id, refund);
  o := case when paid and refund then 'refund' when paid then 'no_refund' else 'cancelled' end;
  perform public.log_activity('registration.cancel', 'event', _event_id::text, jsonb_build_object('outcome', o));
  perform public.peaq_waitlist_offer(_event_id);
  return o;
end $$;
revoke execute on function public.cancel_registration(uuid) from public, anon;
grant execute on function public.cancel_registration(uuid) to authenticated;

-- Atleta: cosa vedo di una gara con iscrizione (correzione 1). Ultima versione: blocco 44. Cambia solo «refund_until»:
-- stessa chiave, null con la data da definire.
create or replace function public.event_registration(_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); e public.events%rowtype; r public.registrations%rowtype; st text; half integer; free integer; pay public.payments%rowtype; prio boolean;
  used_code text; used_cents integer;
begin
  if uid is null then return null; end if;
  prio := coalesce((select g.level from public.athlete_progression g where g.user_id = uid), 1) >= 5;
  select * into e from public.events where id = _event_id and status = 'published';
  if e.id is null then return null; end if;
  select * into r from public.registrations where event_id = _event_id and user_id = uid;
  st := case when r.status = 'offered' and r.offered_until <= now() then 'expired' else r.status end;
  select count(*) filter (where c.kind = 'half_price'), count(*) filter (where c.kind = 'free') into half, free
    from public.race_credits c where c.user_id = uid and c.used_registration_id is null and (c.expires_at is null or c.expires_at > now());
  select * into pay from public.payments p where p.registration_id = r.id and p.forfeited_at is null order by p.created_at desc limit 1;
  select d.code, u.discount_cents into used_code, used_cents from public.discount_redemptions u join public.discount_codes d on d.id = u.code_id
    where u.registration_id = r.id and u.released_at is null and u.forfeited_at is null order by u.created_at desc limit 1;
  return jsonb_build_object(
    'status', st, 'league', r.league_snapshot, 'taken', public.peaq_taken(_event_id), 'capacity', e.capacity,
    'price_cents', e.price_cents, 'my_price_cents', r.price_cents,
    'half_credits', half, 'free_credits', free,
    'opens_at', public.peaq_signup_opens(e, uid), 'closes_at', public.peaq_signup_closes(e),
    -- Blocco 47: con la data da definire non c'è un termine per il rimborso (cancel_registration rimborsa sempre).
    'refund_until', case when e.date_tbd then null else public.peaq_refund_until(e, uid) end,
    'offered_until', case when st = 'offered' then r.offered_until end,
    'waiting_position', case when st = 'waiting' then (select count(*) from public.registrations w
        left join public.athlete_progression g on g.user_id = w.user_id
        where w.event_id = _event_id and w.status = 'waiting'
          and ((coalesce(g.level, 1) >= 5 and not prio) or ((coalesce(g.level, 1) >= 5) = prio and (w.updated_at, w.created_at) <= (r.updated_at, r.created_at)))) end,
    'payment_status', pay.status,
    'payment_url', case when st = 'pending_payment' then e.payment_url end,
    'emergency_name', r.emergency_contact_name, 'emergency_phone', r.emergency_contact_phone,
    'code', used_code, 'code_cents', used_cents);
end $$;
revoke execute on function public.event_registration(uuid) from public, anon;
grant execute on function public.event_registration(uuid) to authenticated;

-- ══ 2. Lista d'attesa con la data da definire (correzione 2). Ultima versione: blocco 44. Cambia solo la condizione di
-- uscita, dopo aver chiuso le offerte scadute.
create or replace function public.peaq_waitlist_offer(_event_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; nxt uuid; who uuid;
begin
  select * into e from public.events where id = _event_id;
  if e.id is null then return; end if;
  update public.registrations set status = 'expired', offered_until = null, updated_at = now()
    where event_id = _event_id and status = 'offered' and offered_until <= now();
  -- Blocco 47: con la data da definire nessuno può accettare un posto (register_for_event risponde «closed»): niente offerte.
  if e.status <> 'published' or e.signup_mode <> 'register' or not e.signup_open or e.date_tbd or now() >= public.peaq_signup_closes(e) then return; end if;
  while e.capacity is null or public.peaq_taken(_event_id) < e.capacity loop
    -- Blocco 44 (P69): chi è in pausa per le assenze o sospeso non potrebbe accettare; resta in fila al suo posto.
    select r.id, r.user_id into nxt, who from public.registrations r
      left join public.athlete_progression g on g.user_id = r.user_id
      where r.event_id = _event_id and r.status = 'waiting'
        and (public.peaq_absences(r.user_id)->>'pause_until') is null and not public.peaq_suspended(r.user_id)
      order by (coalesce(g.level, 1) >= 5) desc, r.updated_at, r.created_at limit 1;
    exit when nxt is null;
    -- Blocco 44 (P03): 12 ore, ma mai oltre la chiusura delle iscrizioni, perché dopo l'offerta non si può più accettare.
    update public.registrations set status = 'offered', offered_until = least(now() + interval '12 hours', public.peaq_signup_closes(e)), updated_at = now()
      where id = nxt;
    insert into public.notifications (user_id, kind, event_id) values (who, 'waitlist_offer', _event_id);
    nxt := null;
  end loop;
end $$;
revoke execute on function public.peaq_waitlist_offer(uuid) from public, anon, authenticated;

-- ══ 3. Pannello: «Rimetti in gara» con uno sconto che non c'è più (correzione 3). Ultima versione: blocco 45. Cambiano
-- solo il rifiuto «discount_gone» dopo il tentativo di legare di nuovo credito e codice, e il registro (sempre «from»,
-- «payment», «credits», «codes» quando l'iscrizione era chiusa). Errori: forbidden, invalid_status, not_found, locked,
-- not_onboarded, invalid_league, full, discount_gone (nuovo).
create or replace function public.admin_set_registration(_event_id uuid, _user_id uuid, _status text, _league text default null)
returns void language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; had public.registrations%rowtype; l text; w uuid; taken integer; what text;
  st text := _status; pay public.payments%rowtype; closed_at timestamptz; money text; credits integer := 0; codes integer := 0;
  reopened boolean := false;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if _status is null or _status not in ('confirmed','checked_in','cancelled_by_admin') then raise exception 'invalid_status'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  select * into e from public.events where id = _event_id;
  if e.id is null then raise exception 'not_found'; end if;
  if not exists (select 1 from public.athlete_profiles p where p.user_id = _user_id) then raise exception 'not_found'; end if;
  select * into had from public.registrations where event_id = _event_id and user_id = _user_id;
  -- Chi ha già un risultato (salvato in anteprima o pubblicato, squalificati compresi) non si tocca:
  -- prima si salvano i risultati senza di lui o si annulla la pubblicazione.
  if had.status in ('finished','dnf','dns')
    or exists (select 1 from public.results x where x.event_id = _event_id and x.user_id = _user_id) then raise exception 'locked'; end if;
  l := coalesce(_league, had.league_snapshot);

  if _status = 'cancelled_by_admin' then
    -- Blocco 44 (P65, deciso da Giovanni il 9 dicembre): «Togli dalla gara» chiude anche chi deve pagare, chi è in lista
    -- d'attesa e chi ha un'offerta. Pagamenti, crediti e codici si chiudono con il rimborso (trigger registrations_closed).
    if had.id is null or had.status not in ('confirmed','checked_in','pending_payment','waiting','offered') then return; end if;
    update public.registrations set status = 'cancelled_by_admin', cancelled_at = now(), offered_until = null, updated_at = now() where id = had.id;
    what := 'registration.cancel';
  else
    if had.id is null and not exists (select 1 from public.athlete_profiles p where p.user_id = _user_id and p.onboarding_completed_at is not null) then
      raise exception 'not_onboarded';
    end if;
    if l is not null and l not in ('valle','collina','passo','cresta','vetta','peaq') then raise exception 'invalid_league'; end if;
    if exists (select 1 from public.event_waves v where v.event_id = _event_id) then
      select v.id into w from public.event_waves v where v.event_id = _event_id and l = any(v.leagues) order by v.number limit 1;
      if w is null then raise exception 'invalid_league'; end if;
    end if;
    if had.id is null or had.status not in ('confirmed','checked_in') then
      -- Blocco 44 (P08): i posti presi come li conta l'atleta (peaq_taken: anche chi deve pagare e le offerte ancora valide),
      -- tolto il posto che questo atleta tiene già (da pagare, o un'offerta valida). Nella conferma gratuita è lo stesso conto di prima.
      taken := public.peaq_taken(_event_id)
        - case when had.status = 'pending_payment' or coalesce(had.status = 'offered' and had.offered_until > now(), false) then 1 else 0 end;
      if e.capacity is not null and taken >= e.capacity then raise exception 'full'; end if;
    end if;
    -- Blocco 45 (P09, deciso da Giovanni il 9 dicembre): un'iscrizione chiusa torna in gara con i suoi soldi.
    if had.status in ('cancelled_by_user','cancelled_by_admin','expired','cancelled_event') then
      reopened := true;
      -- L'ultima chiusura: tutte le funzioni che chiudono scrivono cancelled_at (o, per «scaduta», updated_at) nella stessa
      -- transazione di peaq_close_registration, quindi con la stessa ora dei codici liberati e delle cose perse.
      closed_at := coalesce(had.cancelled_at, had.updated_at);
      -- Il pagamento dell'ultimo tentativo (l'ultimo creato). Solo se quel tentativo aveva un prezzo: con una gara gratis
      -- da credito, o aggiunto a mano senza prezzo, un pagamento vecchio non conta.
      select * into pay from public.payments p where p.registration_id = had.id order by p.created_at desc limit 1;
      if pay.id is not null and coalesce(had.price_cents, 0) > 0 then
        if pay.status in ('paid','to_refund') then
          -- I soldi sono a PEAQ: «da rimborsare» torna «pagato» (e un pagamento perso con un annullamento in ritardo torna valido).
          update public.payments set status = 'paid', forfeited_at = null, updated_at = now() where id = pay.id;
          money := 'paid';
        elsif pay.status = 'pending' then
          st := 'pending_payment'; money := 'to_pay';
        else
          -- Già rimborsato o mai arrivato: si paga di nuovo, lo stesso importo, con il link della gara.
          insert into public.payments (user_id, registration_id, provider, provider_ref, amount_cents, status)
          values (_user_id, had.id, 'link', gen_random_uuid()::text, pay.amount_cents, 'pending');
          st := 'pending_payment'; money := 'to_pay';
        end if;
      end if;
      -- Il credito liberato (o perso) dall'ultima chiusura, se non è stato usato per un'altra gara.
      update public.race_credits c set used_registration_id = had.id, used_at = now(), released_registration_id = null, forfeited_at = null
        where c.user_id = _user_id
          and ((c.released_registration_id = had.id and c.used_registration_id is null)
            or (c.used_registration_id = had.id and c.forfeited_at = closed_at));
      get diagnostics credits = row_count;
      -- Il codice sconto liberato (o perso) dall'ultima chiusura, se l'atleta non l'ha già usato di nuovo in un'altra gara.
      update public.discount_redemptions u set released_at = null, forfeited_at = null
        where u.registration_id = had.id and (u.released_at = closed_at or u.forfeited_at = closed_at)
          and not exists (select 1 from public.discount_redemptions o where o.code_id = u.code_id and o.user_id = u.user_id
                          and o.released_at is null and o.id <> u.id);
      get diagnostics codes = row_count;
      -- Blocco 47: l'iscrizione aveva uno sconto (pagava meno del prezzo della gara) ma né il credito né il codice che lo
      -- giustificava si sono potuti legare di nuovo (usati nel frattempo per un'altra gara, o spariti): si rifiuta, e
      -- l'errore annulla anche il pagamento appena toccato qui sopra. Senza prezzo (aggiunta a mano, lista d'attesa) non
      -- c'è nessuno sconto da controllare.
      if had.price_cents is not null and had.price_cents < e.price_cents and credits = 0 and codes = 0 then
        raise exception 'discount_gone';
      end if;
    end if;
    insert into public.registrations (event_id, user_id, status, source, league_snapshot, wave_id, checked_in_at)
    values (_event_id, _user_id, st, 'admin', l, w, case when st = 'checked_in' then now() end)
    on conflict (event_id, user_id) do update
      set status = excluded.status, league_snapshot = excluded.league_snapshot, wave_id = excluded.wave_id, cancelled_at = null,
          checked_in_at = case when excluded.status = 'checked_in' then coalesce(public.registrations.checked_in_at, now()) end, updated_at = now();
    what := 'registration.' || case
      when had.status in ('confirmed','checked_in') and had.league_snapshot is distinct from l then 'change_start'
      when _status = 'checked_in' and had.status is distinct from 'checked_in' and st = 'checked_in' then 'check_in'
      when _status = 'confirmed' and had.status = 'checked_in' then 'undo_check_in'
      when had.status in ('confirmed','checked_in') then 'change_start'
      else 'add' end;
  end if;
  perform public.log_activity(what, 'athlete', _user_id::text, jsonb_build_object('event', e.title, 'start', l)
    || case when _status = 'cancelled_by_admin' then jsonb_build_object('from', had.status) else '{}'::jsonb end
    -- Blocco 45 (P09): cosa è successo ai soldi tornando in gara. Blocco 47: sempre, quando l'iscrizione era chiusa,
    -- anche senza pagamento e con i contatori a 0.
    || case when reopened
         then jsonb_build_object('from', had.status, 'payment', money, 'credits', credits, 'codes', codes) else '{}'::jsonb end);
  -- Blocco 44 (P65): il posto liberato passa al primo della lista d'attesa (solo nelle gare con iscrizione completa).
  if _status = 'cancelled_by_admin' then perform public.peaq_waitlist_offer(_event_id); end if;
end $$;
revoke execute on function public.admin_set_registration(uuid, uuid, text, text) from public, anon;
grant execute on function public.admin_set_registration(uuid, uuid, text, text) to authenticated;

-- ══ 4. Conservazione: sospensioni senza utente e mai chiuse (correzione 4). Ultima versione: blocco 43. Il lavoro
-- «peaq-conservazione» (ogni notte alle 02:30 UTC) chiama la funzione per nome: non va riprogrammato.
create or replace function public.peaq_cron_retention()
returns jsonb language plpgsql security definer set search_path = public as $$
declare a integer; c integer; s integer; l integer; m integer; k integer;
begin
  delete from public.athlete_reports where created_at < now() - interval '2 years';
  get diagnostics a = row_count;
  delete from public.content_reports where created_at < now() - interval '2 years';
  get diagnostics c = row_count;
  -- Blocco 47: anche le sospensioni rimaste senza utente e mai chiuse (account sparito senza passare da delete_my_account,
  -- che le chiude), 2 anni dopo l'inizio. La sospensione ancora in corso di un account che esiste non si tocca.
  delete from public.account_suspensions
    where (lifted_at is not null and lifted_at < now() - interval '2 years')
       or (user_id is null and lifted_at is null and suspended_at < now() - interval '2 years');
  get diagnostics s = row_count;
  delete from public.activity_log where created_at < now() - interval '24 months';
  get diagnostics l = row_count;
  -- Blocco 43: la chat di una gara 30 giorni dopo la chiusura della lobby (peaq_lobby_closes: 24 ore dopo il via; null con
  -- la data da definire, quindi quei messaggi restano). Le segnalazioni ancora aperte su quei messaggi si archiviano.
  with gone as (
    delete from public.lobby_messages x using public.events e
    where e.id = x.event_id and public.peaq_lobby_closes(e) < now() - interval '30 days'
    returning x.id),
  closed as (
    update public.content_reports r set status = 'dismissed', reviewed_at = now()
    from gone where r.target_type = 'lobby_message' and r.target_id = gone.id and r.status = 'open'
    returning r.id)
  select (select count(*)::int from gone), (select count(*)::int from closed) into m, k;
  if a + c + s + l + m > 0 then
    perform public.log_activity('system.retention', null, null, jsonb_build_object('athlete_reports', a, 'content_reports', c, 'suspensions', s,
      'activity_log', l, 'lobby_messages', m, 'lobby_reports_closed', k));
  end if;
  return jsonb_build_object('athlete_reports', a, 'content_reports', c, 'suspensions', s, 'activity_log', l, 'lobby_messages', m, 'lobby_reports_closed', k);
end $$;
revoke execute on function public.peaq_cron_retention() from public, anon, authenticated;

-- ══ 5. Post cancellato: segnalazioni aperte archiviate (correzione 5). Ultima versione: blocco 22 (i permessi erano
-- nell'elenco in fondo a quel blocco: qui sono ripetuti per questa funzione). Chi l'ha scritto, oppure il capitano del club.
create or replace function public.delete_club_post(_post_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); p public.club_posts%rowtype; nrep integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into p from public.club_posts where id = _post_id;
  if p.id is null then raise exception 'not_found'; end if;
  if not coalesce(p.author_id = uid or public.peaq_club_role(p.club_id, uid) = 'captain', false) then raise exception 'forbidden'; end if;
  delete from public.club_posts where id = _post_id;
  -- Blocco 47: le segnalazioni ancora aperte su questo post si archiviano (non c'è più niente da guardare), come in
  -- delete_my_account (blocco 43). Quelle già guardate restano come sono.
  update public.content_reports c set status = 'dismissed', reviewed_at = now()
    where c.target_type = 'club_post' and c.target_id = _post_id and c.status = 'open';
  get diagnostics nrep = row_count;
  perform public.log_activity('club.post_delete', 'club', p.club_id::text, jsonb_build_object('post', _post_id, 'author', p.author_id)
    || case when nrep > 0 then jsonb_build_object('reports_closed', nrep) else '{}'::jsonb end);
end $$;
revoke execute on function public.delete_club_post(uuid) from public, anon;
grant execute on function public.delete_club_post(uuid) to authenticated;

commit;
