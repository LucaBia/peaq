-- PEAQ Race · blocco 25 · pannello admin: correzioni, cose da sistemare, scheda atleta, ricerca, numeri 1–100, messaggio agli iscritti.
-- Cosa fa (solo aggiunte: nessun dato cambiato, nessuna funzione esistente toccata):
--  1. admin_results_history: se la pubblicazione dei risultati di una gara si può annullare (non si può quando un atleta
--     ha già un'altra gara pubblicata dopo), quali gare lo impediscono, e la storia presa dal registro attività.
--  2. admin_attention: le «cose da sistemare» della Panoramica (Figma F0). Sono regole calcolate a ogni apertura, non notifiche:
--     pagamenti da incassare e da rimborsare, documenti da controllare e da cancellare, segnalazioni aperte (profili, lobby, club),
--     e per le gare: iscrizioni chiuse a meno di 30 giorni dal via, sotto il minimo a meno di 48 ore, atleti senza partenza,
--     risultati da inserire o da pubblicare.
--  3. admin_athlete_extra: per la scheda atleta (Figma F8b) risultati, pagamenti, crediti, inviti e risposte alla registrazione.
--  4. admin_search: una sola ricerca su atleti (nome utente, pettorale, email, nome e cognome), gare (titolo, luogo) e pagamenti.
--     «#236» cerca il pettorale esatto. Al massimo 8 risultati per gruppo.
--  5. Numeri da 1 a 100 (Figma F8c): admin_reserved_numbers li elenca con chi li ha e la nota; admin_note_number scrive la nota
--     («tenuto per…»). La nota è un promemoria per il team: a chi dare questi numeri resta da decidere.
--  6. Messaggio agli iscritti di una gara (Figma F10b): tipo di notifica 'event_message' con il testo (colonna body),
--     admin_notify_event lo manda a chi ha un posto nella gara, admin_event_messages elenca quelli mandati,
--     my_event_messages dà all'atleta il testo dei suoi. Solo dentro l'app: push ed email non ci sono.
-- Tutto o niente.
begin;

-- ── 1. Storia dei risultati di una gara e se la pubblicazione si può annullare.
create or replace function public.admin_results_history(_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'published', exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'published'),
    'published_at', (select max(x.published_at) from public.results x where x.event_id = _event_id and x.state = 'published'),
    'athletes', (select count(*)::int from public.results x where x.event_id = _event_id and x.state = 'published'),
    -- Lo stesso controllo di admin_unpublish_results (errore later_results).
    'blocked_athletes', (select count(distinct r.user_id)::int from public.results r
      join public.results l on l.user_id = r.user_id and l.discipline = r.discipline and l.state = 'published'
        and l.event_id <> r.event_id and l.published_at > r.published_at
      where r.event_id = _event_id and r.state = 'published'),
    'blocking', coalesce((select jsonb_agg(jsonb_build_object('event_id', s.id, 'title', s.title, 'athletes', s.n) order by s.title)
      from (select ev.id, ev.title, count(distinct l.user_id)::int as n from public.results r
        join public.results l on l.user_id = r.user_id and l.discipline = r.discipline and l.state = 'published'
          and l.event_id <> r.event_id and l.published_at > r.published_at
        join public.events ev on ev.id = l.event_id
        where r.event_id = _event_id and r.state = 'published' group by ev.id, ev.title) s), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object('at', h.created_at, 'actor', h.username, 'action', h.action, 'details', h.details) order by h.id desc)
      from (select l.id, l.created_at, a.username, l.action, l.details from public.activity_log l
        left join public.athlete_profiles a on a.user_id = l.actor_id
        where l.target_type = 'event' and l.target_id = _event_id::text and l.action like 'results.%'
        order by l.id desc limit 50) h), '[]'::jsonb));
end $$;
revoke execute on function public.admin_results_history(uuid) from public, anon;
grant execute on function public.admin_results_history(uuid) to authenticated;

-- ── 2. Cose da sistemare.
create or replace function public.admin_attention()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'payments_pending', (select jsonb_build_object('n', count(*)::int, 'cents', coalesce(sum(p.amount_cents), 0)::int) from public.payments p where p.status = 'pending'),
    'payments_to_refund', (select jsonb_build_object('n', count(*)::int, 'cents', coalesce(sum(p.amount_cents - p.refunded_cents), 0)::int) from public.payments p where p.status = 'to_refund'),
    -- Incassato nel mese in corso (ora italiana): pagamenti segnati come arrivati.
    'collected_month_cents', (select coalesce(sum(p.amount_cents), 0)::int from public.payments p
      where p.status = 'paid' and p.updated_at >= (date_trunc('month', now() at time zone 'Europe/Rome') at time zone 'Europe/Rome')),
    'documents_pending', (select jsonb_build_object('n', count(*)::int, 'oldest', min(d.created_at)) from public.athlete_documents d where d.status = 'pending'),
    -- Le stesse righe di admin_documents_to_delete.
    'documents_to_delete', (select count(*)::int from public.athlete_documents d
      where (d.status = 'rejected' and d.reviewed_at < now() - interval '30 days') or (d.expires_on is not null and d.expires_on < current_date - 30)),
    'reports_athletes', (select count(*)::int from public.athlete_reports r where r.status = 'open'),
    'reports_lobby', (select count(distinct c.target_id)::int from public.content_reports c where c.status = 'open' and c.target_type = 'lobby_message'),
    'reports_clubs', (select count(*)::int from public.content_reports c where c.status = 'open' and c.target_type in ('club','club_post')),
    'events', coalesce((
      with ev as (
        select e.id, e.title, e.starts_at, e.date_tbd, e.signup_mode, e.signup_open, e.capacity, e.min_participants,
          coalesce(e.registration_closes_at, e.starts_at - interval '24 hours') as closes_at,
          public.peaq_taken(e.id) as taken,
          (select count(*)::int from public.registrations r where r.event_id = e.id and r.status in ('confirmed','checked_in')) as waiting_result,
          (select count(*)::int from public.registrations r where r.event_id = e.id and r.status in ('confirmed','checked_in') and r.wave_id is null) as no_start,
          exists (select 1 from public.event_waves v where v.event_id = e.id) as has_waves,
          exists (select 1 from public.results x where x.event_id = e.id and x.state = 'published') as has_published,
          exists (select 1 from public.results x where x.event_id = e.id and x.state = 'preview') as has_preview
        from public.events e where e.status = 'published'
      ), lines as (
        -- Dall'app ci si iscrive, la gara è entro 30 giorni, ci sono posti, ma conferme o iscrizioni sono chiuse.
        select ev.id, ev.title, ev.starts_at, 'signup_closed' as kind, null::int as n, null::int as of_n from ev
          where not ev.date_tbd and ev.starts_at > now() and ev.starts_at < now() + interval '30 days'
            and ev.signup_mode in ('choose_league','register') and not ev.signup_open
            and (ev.signup_mode = 'choose_league' or now() < ev.closes_at)
            and (ev.capacity is null or ev.taken < ev.capacity)
        union all
        -- Sotto il minimo di partecipanti a meno di 48 ore dal via (niente lo controlla da solo).
        select ev.id, ev.title, ev.starts_at, 'below_min', ev.taken, ev.min_participants from ev
          where not ev.date_tbd and ev.starts_at > now() and ev.starts_at < now() + interval '48 hours'
            and ev.min_participants is not null and ev.taken < ev.min_participants
        union all
        -- Atleti in gara senza una partenza (la loro lega non è tra le partenze).
        select ev.id, ev.title, ev.starts_at, 'no_start', ev.no_start, null::int from ev
          where (ev.date_tbd or ev.starts_at > now()) and ev.has_waves and ev.no_start > 0
        union all
        -- Gara corsa (negli ultimi 90 giorni) con atleti in gara e risultati non pubblicati: da inserire o da pubblicare.
        select ev.id, ev.title, ev.starts_at, case when ev.has_preview then 'results_preview' else 'results_missing' end, ev.waiting_result, null::int from ev
          where not ev.date_tbd and ev.starts_at < now() and ev.starts_at > now() - interval '90 days'
            and not ev.has_published and ev.waiting_result > 0
      )
      select jsonb_agg(jsonb_build_object('event_id', s.id, 'title', s.title, 'starts_at', s.starts_at, 'kind', s.kind, 'n', s.n, 'of', s.of_n) order by s.starts_at, s.kind)
      from (select * from lines order by lines.starts_at limit 30) s), '[]'::jsonb));
end $$;
revoke execute on function public.admin_attention() from public, anon;
grant execute on function public.admin_attention() to authenticated;

-- ── 3. Scheda atleta: quello che manca ad admin_athlete_detail.
create or replace function public.admin_athlete_extra(_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.athlete_profiles p where p.user_id = _user_id) then raise exception 'not_found'; end if;
  return jsonb_build_object(
    'results', coalesce((select jsonb_agg(jsonb_build_object('event_id', x.event_id, 'discipline', x.discipline, 'status', x.status, 'place', x.position_wave,
        'rating_before', x.rating_before, 'rating_after', x.rating_after, 'xp', x.xp_earned, 'published_at', x.published_at) order by x.published_at desc)
      from public.results x where x.user_id = _user_id and x.state = 'published'), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'event_id', s.event_id, 'event_title', s.title, 'amount_cents', s.amount_cents,
        'refunded_cents', s.refunded_cents, 'status', s.status, 'method_label', s.method_label, 'created_at', s.created_at) order by s.created_at desc)
      from (select p.id, r.event_id, ev.title, p.amount_cents, p.refunded_cents, p.status, p.method_label, p.created_at from public.payments p
        left join public.registrations r on r.id = p.registration_id left join public.events ev on ev.id = r.event_id
        where p.user_id = _user_id order by p.created_at desc limit 50) s), '[]'::jsonb),
    'credits', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'source', c.source, 'stage', c.stage, 'created_at', c.created_at,
        'expires_at', c.expires_at, 'used_at', c.used_at, 'used_event', ev.title) order by c.created_at desc)
      from public.race_credits c left join public.registrations r on r.id = c.used_registration_id left join public.events ev on ev.id = r.event_id
      where c.user_id = _user_id), '[]'::jsonb),
    'invite', jsonb_build_object(
      'code', (select i.code from public.invite_codes i where i.user_id = _user_id),
      'invited_by', (select p.username from public.invites i join public.athlete_profiles p on p.user_id = i.inviter_id where i.invited_user_id = _user_id),
      'invited', coalesce((select jsonb_agg(jsonb_build_object('user_id', i.invited_user_id, 'username', p.username, 'status', i.status, 'created_at', i.created_at) order by i.created_at desc)
        from public.invites i join public.athlete_profiles p on p.user_id = i.invited_user_id where i.inviter_id = _user_id), '[]'::jsonb)),
    'answers', (select jsonb_build_object('run_distance_km', f.run_distance_km, 'run_time_seconds', f.run_time_seconds, 'bike_wkg', f.bike_wkg,
        'run_weekly_band', f.run_weekly_band, 'bike_weekly_band', f.bike_weekly_band)
      from public.athlete_performance f where f.user_id = _user_id),
    'start_ratings', coalesce((select jsonb_object_agg(r.discipline, r.start_rating) from public.athlete_ratings r where r.user_id = _user_id), '{}'::jsonb));
end $$;
revoke execute on function public.admin_athlete_extra(uuid) from public, anon;
grant execute on function public.admin_athlete_extra(uuid) to authenticated;

-- ── 4. Ricerca unica. Meno di 2 caratteri (e non un numero): niente. «#12» = solo il pettorale 12.
create or replace function public.admin_search(_q text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare q text := btrim(coalesce(_q, '')); bib integer; exact boolean; pat text;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  exact := q like '#%';
  q := ltrim(q, '#@');
  if q ~ '^[0-9]{1,4}$' then bib := q::integer; end if;
  if (exact and bib is null) or (bib is null and char_length(q) < 2) then
    return jsonb_build_object('athletes', '[]'::jsonb, 'events', '[]'::jsonb, 'payments', '[]'::jsonb);
  end if;
  -- % e _ scritti nella ricerca sono caratteri normali, non jolly.
  pat := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return jsonb_build_object(
    'athletes', coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'username', s.username, 'bib_number', s.bib_number, 'email', s.email,
        'first_name', s.first_name, 'last_name', s.last_name, 'city', s.city, 'onboarded', s.onboarded) order by s.ord)
      from (select p.user_id, p.username, p.bib_number, u.email::text as email, d.first_name, d.last_name, c.name as city,
          p.onboarding_completed_at is not null as onboarded,
          row_number() over (order by (p.bib_number is not distinct from bib) desc, p.username nulls last) as ord
        from public.athlete_profiles p
        join auth.users u on u.id = p.user_id
        left join public.athlete_details d on d.user_id = p.user_id
        left join public.cities c on c.id = p.city_id
        where p.bib_number = bib or (not exact and (p.username ilike pat or u.email ilike pat
          or (coalesce(d.first_name, '') || ' ' || coalesce(d.last_name, '')) ilike pat))
        order by ord limit 8) s), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('event_id', s.id, 'title', s.title, 'starts_at', s.starts_at, 'date_tbd', s.date_tbd,
        'status', s.status, 'location', s.location) order by s.ord)
      from (select e.id, e.title, e.starts_at, e.date_tbd, e.status, e.location, row_number() over (order by e.starts_at desc) as ord
        from public.events e
        where not exact and char_length(q) >= 2 and (e.title ilike pat or e.location ilike pat)
        order by ord limit 8) s), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'event_id', s.event_id, 'event_title', s.title, 'user_id', s.user_id, 'username', s.username,
        'bib_number', s.bib_number, 'amount_cents', s.amount_cents, 'status', s.status, 'method_label', s.method_label, 'created_at', s.created_at) order by s.ord)
      from (select p.id, r.event_id, ev.title, p.user_id, a.username, a.bib_number, p.amount_cents, p.status, p.method_label, p.created_at,
          row_number() over (order by p.created_at desc) as ord
        from public.payments p
        left join public.registrations r on r.id = p.registration_id
        left join public.events ev on ev.id = r.event_id
        left join public.athlete_profiles a on a.user_id = p.user_id
        left join auth.users u on u.id = p.user_id
        where a.bib_number = bib or (not exact and char_length(q) >= 2 and (a.username ilike pat or u.email ilike pat or ev.title ilike pat or p.provider_ref ilike pat))
        order by ord limit 8) s), '[]'::jsonb));
end $$;
revoke execute on function public.admin_search(text) from public, anon;
grant execute on function public.admin_search(text) to authenticated;

-- ── 5. Numeri da 1 a 100: chi li ha (dai profili) e la nota scritta dal team.
create or replace function public.admin_reserved_numbers()
returns table (num integer, user_id uuid, username text, reason text, noted_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select g.n, p.user_id, p.username, rn.reason, rn.updated_at
    from generate_series(1, 100) as g(n)
    left join public.athlete_profiles p on p.bib_number = g.n
    left join public.reserved_numbers rn on rn.number = g.n
    order by g.n;
end $$;
revoke execute on function public.admin_reserved_numbers() from public, anon;
grant execute on function public.admin_reserved_numbers() to authenticated;

-- Scrive (o toglie, con un testo vuoto) la nota di un numero. Lo stato segue i fatti: 'given' se un atleta ha il numero,
-- 'held' se c'è solo la nota, 'free' altrimenti. Dare il numero a un atleta resta admin_set_bib. Errori: invalid, too_long.
create or replace function public.admin_note_number(_number integer, _reason text)
returns void language plpgsql security definer set search_path = public as $$
declare txt text := nullif(btrim(coalesce(_reason, '')), ''); holder uuid; st text;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if _number is null or _number < 1 or _number > 100 then raise exception 'invalid'; end if;
  if char_length(txt) > 200 then raise exception 'too_long'; end if;
  select p.user_id into holder from public.athlete_profiles p where p.bib_number = _number;
  st := case when holder is not null then 'given' when txt is not null then 'held' else 'free' end;
  update public.reserved_numbers rn set status = st, user_id = holder, reason = txt, updated_at = now() where rn.number = _number;
  if not found then
    insert into public.reserved_numbers (number, status, user_id, reason) values (_number, st, holder, txt);
  end if;
  perform public.log_activity('number.note', 'number', _number::text, jsonb_build_object('reason', txt));
end $$;
revoke execute on function public.admin_note_number(integer, text) from public, anon;
grant execute on function public.admin_note_number(integer, text) to authenticated;

-- ── 6. Messaggio agli iscritti di una gara, come notifica dentro l'app.
-- Il tipo nuovo si aggiunge all'elenco chiuso senza togliere quelli messi da altri blocchi (come nel blocco 23).
do $$
declare def text;
begin
  select pg_get_constraintdef(c.oid) into def from pg_constraint c where c.conrelid = 'public.notifications'::regclass and c.conname = 'notifications_kind_check';
  if def is null or position('ARRAY[' in def) = 0 then raise exception 'notifications_kind_check_not_found'; end if;
  if position('''event_message''' in def) = 0 then
    alter table public.notifications drop constraint notifications_kind_check;
    execute 'alter table public.notifications add constraint notifications_kind_check ' || replace(def, 'ARRAY[', 'ARRAY[''event_message''::text, ');
  end if;
end $$;
alter table public.notifications add column body text check (char_length(body) between 1 and 500);
comment on column public.notifications.body is 'testo scritto da un admin (kind = event_message); vuoto per gli altri tipi';

-- Manda il messaggio a chi ha un posto nella gara (in attesa di pagamento, confermati, presenti, e chi ha già un risultato).
-- Non a chi è in lista d'attesa o ha annullato. Un messaggio mandato non si ritira. Errori: not_found, empty, too_long, no_recipients.
create or replace function public.admin_notify_event(_event_id uuid, _body text)
returns integer language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; txt text := btrim(coalesce(_body, '')); n integer;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  select * into e from public.events ev where ev.id = _event_id;
  if e.id is null then raise exception 'not_found'; end if;
  if char_length(txt) = 0 then raise exception 'empty'; end if;
  if char_length(txt) > 500 then raise exception 'too_long'; end if;
  insert into public.notifications (user_id, kind, event_id, body)
    select r.user_id, 'event_message', _event_id, txt from public.registrations r
    where r.event_id = _event_id and r.status in ('pending_payment','confirmed','checked_in','finished','dnf','dns');
  get diagnostics n = row_count;
  if n = 0 then raise exception 'no_recipients'; end if;
  perform public.log_activity('event.message', 'event', _event_id::text, jsonb_build_object('event', e.title, 'recipients', n, 'body', txt));
  return n;
end $$;
revoke execute on function public.admin_notify_event(uuid, text) from public, anon;
grant execute on function public.admin_notify_event(uuid, text) to authenticated;

-- I messaggi mandati (dal registro attività), i più nuovi prima.
create or replace function public.admin_event_messages(_limit integer default 50)
returns table (id bigint, created_at timestamptz, actor_username text, event_id uuid, event_title text, body text, recipients integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select l.id, l.created_at, a.username, ev.id, coalesce(ev.title, l.details->>'event'), l.details->>'body', (l.details->>'recipients')::integer
    from public.activity_log l
    left join public.athlete_profiles a on a.user_id = l.actor_id
    left join public.events ev on ev.id::text = l.target_id
    where l.action = 'event.message'
    order by l.id desc
    limit least(greatest(coalesce(_limit, 50), 1), 200);
end $$;
revoke execute on function public.admin_event_messages(integer) from public, anon;
grant execute on function public.admin_event_messages(integer) to authenticated;

-- Per l'atleta: il testo dei messaggi ricevuti (my_notifications resta com'è e dà già tipo, gara e «da leggere»).
create or replace function public.my_event_messages()
returns table (id uuid, body text)
language sql stable security definer set search_path = public as $$
  select n.id, n.body from public.notifications n
  where n.user_id = auth.uid() and n.kind = 'event_message'
  order by n.created_at desc limit 50;
$$;
revoke execute on function public.my_event_messages() from public, anon;
grant execute on function public.my_event_messages() to authenticated;

commit;
