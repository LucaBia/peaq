-- PEAQ Race · blocco 21 · lobby della gara e check-in con il QR (7 dicembre 2026). Nessun dato cambiato.
-- La lobby di una gara è aperta da 24 ore prima del via a 24 ore dopo, solo per chi ha un posto
-- (iscrizione confermata, check-in fatto, arrivato o ritirato). Con la data ancora da fissare non apre.
--  · lobby_state: cosa vedo della lobby (prima dell'apertura, aperta, chiusa, gara annullata) e il mio codice per il check-in;
--  · lobby_read: i messaggi (quello fissato per primo); mai quelli nascosti, di chi ho bloccato o mi ha bloccato,
--    di chi ha il profilo non pubblico;
--  · lobby_send: scrivere (al massimo 500 caratteri, 5 messaggi al minuto; chi ha il profilo non pubblico non scrive,
--    perché gli altri non lo vedrebbero);
--  · lobby_report: segnalare un messaggio (content_reports); gli annunci dell'organizzatore non si segnalano;
--  · lobby_grids: chi parte con chi, partenza per partenza (nome utente, pettorale, rating; solo atleti visibili);
--  · admin: elenco dei messaggi con le segnalazioni, annuncio, fissa (uno solo alla volta), nascondi, archivia le segnalazioni;
--  · check-in: il codice del QR è l'id dell'iscrizione (casuale, lo conosce solo l'atleta). admin_check_in_code lo
--    riconosce e fa il check-in con admin_set_registration (blocco 15), che resta l'unico punto in cui si scrive.
-- I messaggi non si leggono più dalla tabella: solo dalle funzioni (come follows e athlete_blocks).
begin;

-- ── 1. Tabella: lettura diretta solo per gli admin, un solo messaggio fissato per gara.
drop policy "Registered athletes read the lobby" on public.lobby_messages;
create policy "Admins read the lobby" on public.lobby_messages for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create unique index lobby_messages_one_pinned on public.lobby_messages (event_id) where pinned;
create index content_reports_target_idx on public.content_reports (target_type, target_id);

-- ── 2. Interne: quando apre e chiude la lobby, chi ha un posto, in che momento è la lobby per un atleta.
create or replace function public.peaq_lobby_opens(_e public.events)
returns timestamptz language sql stable as $$ select case when _e.date_tbd then null else _e.starts_at - interval '24 hours' end; $$;
create or replace function public.peaq_lobby_closes(_e public.events)
returns timestamptz language sql stable as $$ select case when _e.date_tbd then null else _e.starts_at + interval '24 hours' end; $$;

create or replace function public.peaq_in_lobby(_event_id uuid, _user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.registrations r
    where r.event_id = _event_id and r.user_id = _user_id and r.status in ('confirmed','checked_in','finished','dnf'));
$$;

-- null = la gara non si vede (bozza, o annullata per chi non era iscritto);
-- cancelled = gara annullata e io ero iscritto; not_registered = non ho un posto; before / open / closed = prima, durante, dopo.
create or replace function public.peaq_lobby_phase(_e public.events, _user_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when _e.id is null then null
    when _e.status = 'cancelled' then case when exists (select 1 from public.registrations r
      where r.event_id = _e.id and r.user_id = _user_id and r.status in ('confirmed','checked_in','cancelled_event')) then 'cancelled' end
    when _e.status <> 'published' then null
    when not public.peaq_in_lobby(_e.id, _user_id) then 'not_registered'
    when _e.date_tbd or now() < public.peaq_lobby_opens(_e) then 'before'
    when now() < public.peaq_lobby_closes(_e) then 'open'
    else 'closed' end;
$$;
revoke execute on function public.peaq_lobby_opens(public.events), public.peaq_lobby_closes(public.events),
  public.peaq_in_lobby(uuid, uuid), public.peaq_lobby_phase(public.events, uuid) from public, anon, authenticated;

-- ── 3. Atleta: lo stato della lobby. «code» (per il QR del check-in) c'è solo a lobby aperta e finché non ho un risultato.
create or replace function public.lobby_state(_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); e public.events%rowtype; r public.registrations%rowtype; ph text;
begin
  if uid is null then return null; end if;
  select * into e from public.events ev where ev.id = _event_id;
  ph := public.peaq_lobby_phase(e, uid);
  if ph is null then return null; end if;
  select * into r from public.registrations g where g.event_id = _event_id and g.user_id = uid;
  return jsonb_build_object(
    'phase', ph, 'title', e.title, 'discipline', e.discipline,
    'starts_at', case when not e.date_tbd then e.starts_at end,
    'location', e.location, 'city', (select c.name from public.cities c where c.id = e.city_id), 'meeting_point', e.meeting_point,
    'opens_at', public.peaq_lobby_opens(e), 'closes_at', public.peaq_lobby_closes(e),
    'capacity', e.capacity,
    'taken', (select count(*) from public.registrations t where t.event_id = _event_id and t.status in ('confirmed','checked_in','finished','dnf')),
    -- Gara annullata: true se c'è un pagamento da rimborsare o già rimborsato (blocco 19).
    'refund', exists (select 1 from public.payments p where p.registration_id = r.id and p.status in ('to_refund','refunded')),
    'my', case when ph <> 'not_registered' then jsonb_build_object(
      'status', r.status, 'league', r.league_snapshot, 'checked_in_at', r.checked_in_at,
      'start_at', (select v.starts_at from public.event_waves v where v.id = r.wave_id),
      'code', case when ph = 'open' and r.status in ('confirmed','checked_in') then r.id end) end);
end $$;

-- ── 4. Atleta: i messaggi, il fissato per primo e poi dal più vecchio al più nuovo (gli ultimi 200). Vuoto se la lobby non è aperta per me.
-- Degli annunci non si dice chi li ha scritti: sono dell'organizzatore.
create or replace function public.lobby_read(_event_id uuid)
returns table (id uuid, author_id uuid, username text, bib_number integer, league text, body text, is_announcement boolean,
  pinned boolean, created_at timestamptz, mine boolean, reported boolean)
language sql stable security definer set search_path = public as $$
  select m.id, case when m.is_announcement then null else m.author_id end, case when m.is_announcement then null else p.username end,
    case when m.is_announcement then null else p.bib_number end, case when m.is_announcement then null else r.league_snapshot end,
    m.body, m.is_announcement, m.pinned, m.created_at,
    not m.is_announcement and m.author_id = auth.uid(),
    exists (select 1 from public.content_reports c where c.reporter_id = auth.uid() and c.target_type = 'lobby_message' and c.target_id = m.id and c.status = 'open')
  from (
    select x.* from public.lobby_messages x
    where x.event_id = _event_id and not x.hidden
      and (x.is_announcement or x.author_id = auth.uid() or (x.author_id is not null and public.athlete_visible(x.author_id)))
    order by x.pinned desc, x.created_at desc limit 200
  ) m
  left join public.athlete_profiles p on p.user_id = m.author_id
  left join public.registrations r on r.event_id = m.event_id and r.user_id = m.author_id
  where auth.uid() is not null
    and public.peaq_lobby_phase((select ev from public.events ev where ev.id = _event_id), auth.uid()) = 'open'
  order by m.pinned desc, m.created_at, m.id;
$$;

-- ── 5. Atleta: scrivere. Errori: not_found, not_registered, closed, empty, too_long, private_profile, too_fast.
create or replace function public.lobby_send(_event_id uuid, _body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); e public.events%rowtype; ph text; txt text := btrim(coalesce(_body, '')); mid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into e from public.events ev where ev.id = _event_id;
  ph := public.peaq_lobby_phase(e, uid);
  if ph is null then raise exception 'not_found'; end if;
  if ph = 'not_registered' then raise exception 'not_registered'; end if;
  if ph <> 'open' then raise exception 'closed'; end if;
  if char_length(txt) = 0 then raise exception 'empty'; end if;
  if char_length(txt) > 500 then raise exception 'too_long'; end if;
  -- Con il profilo non pubblico gli altri non vedrebbero i messaggi: meglio dirlo che farli sparire.
  if not coalesce((select s.public_profile from public.athlete_settings s where s.user_id = uid), true) then raise exception 'private_profile'; end if;
  -- Al massimo 5 messaggi al minuto per atleta (uno alla volta, così due invii insieme non passano entrambi).
  perform pg_advisory_xact_lock(hashtext('peaq_lobby_' || uid::text));
  if (select count(*) from public.lobby_messages m where m.author_id = uid and not m.is_announcement and m.created_at > now() - interval '1 minute') >= 5 then
    raise exception 'too_fast';
  end if;
  insert into public.lobby_messages (event_id, author_id, body) values (_event_id, uid, txt) returning lobby_messages.id into mid;
  perform public.log_activity('lobby.message', 'event', _event_id::text, jsonb_build_object('event', e.title, 'message', mid));
  return mid;
end $$;

-- ── 6. Atleta: segnalare un messaggio (una segnalazione aperta per atleta e messaggio). Errori: not_found, not_registered, announcement, own_message.
create or replace function public.lobby_report(_message_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); m public.lobby_messages%rowtype;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into m from public.lobby_messages x where x.id = _message_id;
  if m.id is null or m.hidden then raise exception 'not_found'; end if;
  if not public.peaq_in_lobby(m.event_id, uid) then raise exception 'not_registered'; end if;
  if m.is_announcement then raise exception 'announcement'; end if;
  if m.author_id = uid then raise exception 'own_message'; end if;
  insert into public.content_reports (reporter_id, target_type, target_id) values (uid, 'lobby_message', m.id) on conflict do nothing;
  if found then perform public.log_activity('lobby.report', 'lobby_message', m.id::text, jsonb_build_object('event_id', m.event_id)); end if;
end $$;

-- ── 7. Atleta: le griglie. Un elemento per partenza: numero, leghe, orario, quanti partono e gli atleti che posso vedere,
-- dal rating più alto (quello dello sport della gara; per una gara corsa e bici quello della lega con cui si parte).
-- Chi è in gara senza una partenza (aggiunto a mano senza lega) finisce in un gruppo con numero 0. null se la lobby non è aperta per me.
create or replace function public.lobby_grids(_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); e public.events%rowtype;
begin
  if uid is null then return null; end if;
  select * into e from public.events ev where ev.id = _event_id;
  if public.peaq_lobby_phase(e, uid) is distinct from 'open' then return null; end if;
  return coalesce((
    with starts as (
      select v.id as wave_id, v.number::int as number, v.leagues, v.starts_at from public.event_waves v where v.event_id = _event_id
      union all
      select null::uuid, 0, '{}'::text[], null::timestamptz
      where exists (select 1 from public.registrations r where r.event_id = _event_id and r.wave_id is null and r.status in ('confirmed','checked_in','finished','dnf'))
    ), people as (
      select r.wave_id, r.user_id, r.league_snapshot, p.username, p.bib_number,
        (select ar.rating from public.athlete_ratings ar
          where ar.user_id = r.user_id and (e.discipline = 'both' or ar.discipline = e.discipline)
          order by (ar.league = r.league_snapshot) desc, ar.rating desc limit 1) as rating
      from public.registrations r join public.athlete_profiles p on p.user_id = r.user_id
      where r.event_id = _event_id and r.status in ('confirmed','checked_in','finished','dnf')
    )
    select jsonb_agg(jsonb_build_object(
      'number', g.number, 'leagues', to_jsonb(g.leagues), 'starts_at', g.starts_at,
      'total', (select count(*) from people q where q.wave_id is not distinct from g.wave_id),
      'athletes', coalesce((
        select jsonb_agg(jsonb_build_object('user_id', q.user_id, 'username', q.username, 'bib_number', q.bib_number, 'league', q.league_snapshot,
            'rating', q.rating, 'me', q.user_id = uid,
            'following', exists (select 1 from public.follows f where f.follower_id = uid and f.followed_id = q.user_id))
          order by q.rating desc nulls last, q.bib_number, q.username)
        from people q
        where q.wave_id is not distinct from g.wave_id and (q.user_id = uid or public.athlete_visible(q.user_id))), '[]'::jsonb)
    ) order by g.number)
    from starts g), '[]'::jsonb);
end $$;

revoke execute on function public.lobby_state(uuid), public.lobby_read(uuid), public.lobby_send(uuid, text), public.lobby_report(uuid), public.lobby_grids(uuid) from public, anon;
grant execute on function public.lobby_state(uuid), public.lobby_read(uuid), public.lobby_send(uuid, text), public.lobby_report(uuid), public.lobby_grids(uuid) to authenticated;

-- ── 8. Admin: i messaggi di una gara (i più nuovi prima, nascosti compresi) con le segnalazioni.
-- Senza gara: solo i messaggi con una segnalazione aperta, di tutte le gare (per la pagina Moderazione).
create or replace function public.admin_lobby(_event_id uuid default null)
returns table (id uuid, event_id uuid, event_title text, author_id uuid, username text, bib_number integer, body text, is_announcement boolean,
  pinned boolean, hidden boolean, created_at timestamptz, reports_open integer, reports_total integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select m.id, m.event_id, ev.title, m.author_id, p.username, p.bib_number, m.body, m.is_announcement, m.pinned, m.hidden, m.created_at,
      (select count(*)::int from public.content_reports c where c.target_type = 'lobby_message' and c.target_id = m.id and c.status = 'open'),
      (select count(*)::int from public.content_reports c where c.target_type = 'lobby_message' and c.target_id = m.id)
    from public.lobby_messages m
    join public.events ev on ev.id = m.event_id
    left join public.athlete_profiles p on p.user_id = m.author_id
    where case when _event_id is not null then m.event_id = _event_id
      else exists (select 1 from public.content_reports c where c.target_type = 'lobby_message' and c.target_id = m.id and c.status = 'open') end
    order by m.created_at desc
    limit 500;
end $$;

-- Annuncio dell'organizzatore, in qualsiasi momento (anche prima che la lobby apra). Al massimo 1000 caratteri.
-- Fissandolo si toglie il fissato di prima. Errori: not_found, empty, too_long.
create or replace function public.admin_lobby_announce(_event_id uuid, _body text, _pin boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; txt text := btrim(coalesce(_body, '')); mid uuid;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  select * into e from public.events ev where ev.id = _event_id;
  if e.id is null then raise exception 'not_found'; end if;
  if char_length(txt) = 0 then raise exception 'empty'; end if;
  if char_length(txt) > 1000 then raise exception 'too_long'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_lobby_event_' || _event_id::text));
  if coalesce(_pin, false) then update public.lobby_messages x set pinned = false where x.event_id = _event_id and x.pinned; end if;
  -- L'autore resta scritto solo se l'admin ha anche un profilo da atleta (la colonna punta ai profili).
  insert into public.lobby_messages (event_id, author_id, body, is_announcement, pinned)
  values (_event_id, (select p.user_id from public.athlete_profiles p where p.user_id = auth.uid()), txt, true, coalesce(_pin, false))
  returning lobby_messages.id into mid;
  perform public.log_activity('lobby.announce', 'event', _event_id::text, jsonb_build_object('event', e.title, 'message', mid, 'pinned', coalesce(_pin, false)));
  return mid;
end $$;

-- Fissa o toglie il fissato. Si fissano solo gli annunci, uno alla volta. Errori: not_found, not_announcement, hidden.
create or replace function public.admin_lobby_pin(_message_id uuid, _pinned boolean)
returns void language plpgsql security definer set search_path = public as $$
declare m public.lobby_messages%rowtype;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  select * into m from public.lobby_messages x where x.id = _message_id;
  if m.id is null then raise exception 'not_found'; end if;
  if coalesce(_pinned, false) then
    if not m.is_announcement then raise exception 'not_announcement'; end if;
    if m.hidden then raise exception 'hidden'; end if;
    perform pg_advisory_xact_lock(hashtext('peaq_lobby_event_' || m.event_id::text));
    update public.lobby_messages x set pinned = false where x.event_id = m.event_id and x.pinned and x.id <> m.id;
  end if;
  update public.lobby_messages x set pinned = coalesce(_pinned, false) where x.id = m.id;
  perform public.log_activity(case when coalesce(_pinned, false) then 'lobby.pin' else 'lobby.unpin' end, 'lobby_message', m.id::text, jsonb_build_object('event_id', m.event_id));
end $$;

-- Nasconde un messaggio (o lo rimette). Nasconderlo toglie il fissato e chiude come «gestite» le sue segnalazioni aperte.
create or replace function public.admin_lobby_hide(_message_id uuid, _hidden boolean)
returns void language plpgsql security definer set search_path = public as $$
declare m public.lobby_messages%rowtype;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  select * into m from public.lobby_messages x where x.id = _message_id;
  if m.id is null then raise exception 'not_found'; end if;
  update public.lobby_messages x set hidden = coalesce(_hidden, false), pinned = case when coalesce(_hidden, false) then false else x.pinned end where x.id = m.id;
  if coalesce(_hidden, false) then
    update public.content_reports c set status = 'reviewed', reviewed_by = auth.uid(), reviewed_at = now()
      where c.target_type = 'lobby_message' and c.target_id = m.id and c.status = 'open';
  end if;
  perform public.log_activity(case when coalesce(_hidden, false) then 'lobby.hide' else 'lobby.unhide' end, 'lobby_message', m.id::text,
    jsonb_build_object('event_id', m.event_id, 'author', m.author_id));
end $$;

-- Il messaggio va bene così: le sue segnalazioni aperte si archiviano e il messaggio resta.
create or replace function public.admin_lobby_dismiss_reports(_message_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.lobby_messages x where x.id = _message_id) then raise exception 'not_found'; end if;
  update public.content_reports c set status = 'dismissed', reviewed_by = auth.uid(), reviewed_at = now()
    where c.target_type = 'lobby_message' and c.target_id = _message_id and c.status = 'open';
  get diagnostics n = row_count;
  if n > 0 then perform public.log_activity('lobby.reports_dismissed', 'lobby_message', _message_id::text, jsonb_build_object('reports', n)); end if;
end $$;

-- ── 9. Admin: check-in dal codice del QR. Il doppio check-in non è un errore («already» lo dice).
-- Errori: invalid_code (non è un codice PEAQ), other_event (è di un'altra gara), not_in_race (iscrizione annullata o in attesa),
-- locked (c'è già un risultato), più quelli di admin_set_registration (invalid_league: atleta senza una partenza).
create or replace function public.admin_check_in_code(_event_id uuid, _code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.registrations%rowtype; p public.athlete_profiles%rowtype; rid uuid; was text;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if btrim(coalesce(_code, '')) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'invalid_code'; end if;
  rid := btrim(_code)::uuid;
  select * into r from public.registrations g where g.id = rid;
  if r.id is null then raise exception 'invalid_code'; end if;
  if r.event_id <> _event_id then raise exception 'other_event'; end if;
  if r.status in ('finished','dnf','dns') then raise exception 'locked'; end if;
  if r.status not in ('confirmed','checked_in') then raise exception 'not_in_race'; end if;
  was := r.status;
  if was = 'confirmed' then
    perform public.admin_set_registration(_event_id, r.user_id, 'checked_in');
    select * into r from public.registrations g where g.id = rid;
  end if;
  select * into p from public.athlete_profiles a where a.user_id = r.user_id;
  return jsonb_build_object('user_id', r.user_id, 'username', p.username, 'bib_number', p.bib_number, 'league', r.league_snapshot,
    'start_at', (select v.starts_at from public.event_waves v where v.id = r.wave_id),
    'checked_in_at', r.checked_in_at, 'already', was = 'checked_in');
end $$;

revoke execute on function public.admin_lobby(uuid), public.admin_lobby_announce(uuid, text, boolean), public.admin_lobby_pin(uuid, boolean),
  public.admin_lobby_hide(uuid, boolean), public.admin_lobby_dismiss_reports(uuid), public.admin_check_in_code(uuid, text) from public, anon;
grant execute on function public.admin_lobby(uuid), public.admin_lobby_announce(uuid, text, boolean), public.admin_lobby_pin(uuid, boolean),
  public.admin_lobby_hide(uuid, boolean), public.admin_lobby_dismiss_reports(uuid), public.admin_check_in_code(uuid, text) to authenticated;

commit;
