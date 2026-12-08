-- PEAQ Race · blocco 26 · uscite di club e «Il mio club» nella classifica della gara (8 dicembre 2026). Nessun dato cambiato.
-- Serve alle schermate di Figma G14 (nuova uscita), G15 (uscita di club), G3/G6 (bacheca: «prossima uscita» e
-- «prossima gara insieme») ed E3 «Il mio club» (classifica della gara con solo i membri del mio club).
-- Solo aggiunte: due tabelle nuove, funzioni nuove. Nessuna funzione esistente toccata (event_ranking resta com'è).
--
-- Regole (docs/01, sezione «Club»: «Uscite riservate ai membri, che non contano per il rating»):
--  · un'uscita la creano capitano e vice di un club attivo (non sospeso, non chiuso); la possono modificare e annullare
--    finché non è cominciata. Un'uscita annullata resta visibile con il segno «annullata» e non si riapre;
--  · campi come in Figma G14: cosa (3–60 caratteri), quando (nel futuro, al massimo tra 90 giorni), ritrovo (3–120),
--    distanza e passo (facoltativo, fino a 200), più lo sport (quello del club; per un club «corsa e bici» si sceglie)
--    e un giro Komoot facoltativo (stesso controllo delle gare, blocco 14);
--  · al massimo 10 uscite in programma per club nello stesso momento (contro lo spam);
--  · la vedono solo i membri del club; i membri dicono «Ci sono» o lo tolgono finché l'uscita non è cominciata;
--  · chi partecipa: lo vedono solo i membri, con le regole dell'elenco dei membri (blocco 22): gli altri membri non vedono
--    chi ha il profilo non pubblico o ha un blocco con loro; capitano e vice vedono tutti. Il numero conta tutti;
--  · chi esce dal club non conta più tra chi partecipa (la riga resta ma non si legge);
--  · niente rating, niente XP. Ogni scrittura finisce nel registro attività.
-- «Prossima gara insieme»: la prima gara pubblicata, con la data, non ancora partita, dello sport del club, dove almeno
--  2 membri hanno un posto (da pagare, confermato o presente). Solo il numero, mai i nomi. La vede chi legge la bacheca.
-- «Il mio club» nella classifica della gara (event_my_club): quali atleti della classifica sono nel mio club, quanti membri
--  hanno corso e quanti punti club ha dato la gara. Gli atleti sono solo quelli che event_ranking mostra a chi guarda
--  (me, e chi è visibile: mai profili non pubblici o blocchi); il numero dei membri in gara conta tutti, senza nomi.
-- Tutto o niente.
begin;

-- ── 1. Tabelle. Il client le legge soltanto (e solo i membri del club): si scrive con le funzioni qui sotto.
create table public.club_outings (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  created_by uuid references public.athlete_profiles(user_id) on delete set null,
  title text not null check (char_length(title) between 3 and 60),
  starts_at timestamptz not null,
  meeting_point text not null check (char_length(meeting_point) between 3 and 120),
  details text check (char_length(details) between 1 and 200),
  sport text not null check (sport in ('run','bike')),
  route_url text check (route_url is null or (char_length(route_url) <= 500
    and route_url ~ '^https://(www\.)?komoot\.(com|de)/([a-z]{2}-[a-z]{2}/)?tour/[0-9]+([/?#].*)?$')),
  status text not null default 'scheduled' check (status in ('scheduled','cancelled')),
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index club_outings_club_idx on public.club_outings (club_id, starts_at);
comment on table public.club_outings is 'Uscite di club (Figma G14, G15): solo per i membri, non contano per il rating. Si scrivono solo con le funzioni del blocco 26';
comment on column public.club_outings.status is 'scheduled = in programma; cancelled = annullata da capitano o vice (resta visibile, non si riapre)';

create table public.club_outing_participants (
  outing_id uuid not null references public.club_outings(id) on delete cascade,
  user_id uuid not null references public.athlete_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (outing_id, user_id)
);
create index club_outing_participants_user_idx on public.club_outing_participants (user_id);

revoke all on public.club_outings, public.club_outing_participants from anon, authenticated;
grant all on public.club_outings, public.club_outing_participants to service_role;
grant select on public.club_outings, public.club_outing_participants to authenticated;
alter table public.club_outings enable row level security;
alter table public.club_outing_participants enable row level security;
create policy "Members read club outings" on public.club_outings for select to authenticated
  using (exists (select 1 from public.club_members m where m.club_id = club_outings.club_id and m.user_id = auth.uid()) or public.has_role(auth.uid(),'admin'));
create policy "Members read outing participants" on public.club_outing_participants for select to authenticated
  using (exists (select 1 from public.club_outings o join public.club_members m on m.club_id = o.club_id
    where o.id = club_outing_participants.outing_id and m.user_id = auth.uid()) or public.has_role(auth.uid(),'admin'));

-- ── 2. Controllo dei campi (interno): restituisce il codice dell'errore, o null se va tutto bene.
create or replace function public.peaq_outing_check(_title text, _starts_at timestamptz, _meeting_point text, _details text, _route_url text)
returns text language sql stable set search_path = public as $$
  select case
    when char_length(coalesce(_title, '')) not between 3 and 60 then 'invalid_title'
    when _starts_at is null or _starts_at <= now() or _starts_at > now() + interval '90 days' then 'invalid_time'
    when char_length(coalesce(_meeting_point, '')) not between 3 and 120 then 'invalid_place'
    when char_length(_details) > 200 then 'invalid_details'
    when _route_url is not null and (char_length(_route_url) > 500
      or _route_url !~ '^https://(www\.)?komoot\.(com|de)/([a-z]{2}-[a-z]{2}/)?tour/[0-9]+([/?#].*)?$') then 'invalid_route'
  end;
$$;
revoke execute on function public.peaq_outing_check(text, timestamptz, text, text, text) from public, anon, authenticated;

-- ── 3. Capitano e vice: creare, modificare, annullare.
-- Errori: not_authenticated, forbidden, club_not_active, invalid_title, invalid_time, invalid_place, invalid_details,
-- invalid_route, invalid_sport, too_many. Lo sport vuoto prende quello del club (corsa, per un club «corsa e bici»).
create or replace function public.create_club_outing(_title text, _starts_at timestamptz, _meeting_point text,
  _details text default null, _sport text default null, _route_url text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); m public.club_members%rowtype; c public.clubs%rowtype; new_id uuid;
  ti text := regexp_replace(btrim(coalesce(_title, '')), '\s+', ' ', 'g'); mp text := regexp_replace(btrim(coalesce(_meeting_point, '')), '\s+', ' ', 'g');
  de text := nullif(btrim(coalesce(_details, '')), ''); ro text := nullif(btrim(coalesce(_route_url, '')), ''); sp text; err text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into m from public.club_members where user_id = uid;
  if m.club_id is null or m.role not in ('captain','vice') then raise exception 'forbidden'; end if;
  select * into c from public.clubs where id = m.club_id;
  if c.status <> 'active' then raise exception 'club_not_active'; end if;
  err := public.peaq_outing_check(ti, _starts_at, mp, de, ro);
  if err is not null then raise exception '%', err; end if;
  sp := coalesce(nullif(btrim(coalesce(_sport, '')), ''), case when c.sport = 'both' then 'run' else c.sport end);
  if sp not in ('run','bike') or c.sport not in (sp, 'both') then raise exception 'invalid_sport'; end if;
  perform pg_advisory_xact_lock(hashtextextended('peaq_club_outing:' || c.id::text, 0));
  if (select count(*) from public.club_outings o where o.club_id = c.id and o.status = 'scheduled' and o.starts_at > now()) >= 10 then raise exception 'too_many'; end if;
  insert into public.club_outings (club_id, created_by, title, starts_at, meeting_point, details, sport, route_url)
  values (c.id, uid, ti, _starts_at, mp, de, sp, ro) returning id into new_id;
  perform public.log_activity('club.outing_create', 'club', c.id::text, jsonb_build_object('outing', new_id, 'title', ti, 'starts_at', _starts_at));
  return new_id;
end $$;

-- Capitano o vice del club dell'uscita, finché è in programma e non è cominciata. Errori in più: not_found, outing_closed.
create or replace function public.update_club_outing(_outing_id uuid, _title text, _starts_at timestamptz, _meeting_point text,
  _details text default null, _sport text default null, _route_url text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); o public.club_outings%rowtype; c public.clubs%rowtype;
  ti text := regexp_replace(btrim(coalesce(_title, '')), '\s+', ' ', 'g'); mp text := regexp_replace(btrim(coalesce(_meeting_point, '')), '\s+', ' ', 'g');
  de text := nullif(btrim(coalesce(_details, '')), ''); ro text := nullif(btrim(coalesce(_route_url, '')), ''); sp text; err text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into o from public.club_outings where id = _outing_id;
  if o.id is null then raise exception 'not_found'; end if;
  if coalesce(public.peaq_club_role(o.club_id, uid) not in ('captain','vice'), true) then raise exception 'forbidden'; end if;
  select * into c from public.clubs where id = o.club_id;
  if c.status <> 'active' then raise exception 'club_not_active'; end if;
  if o.status <> 'scheduled' or o.starts_at <= now() then raise exception 'outing_closed'; end if;
  err := public.peaq_outing_check(ti, _starts_at, mp, de, ro);
  if err is not null then raise exception '%', err; end if;
  sp := coalesce(nullif(btrim(coalesce(_sport, '')), ''), o.sport);
  if sp not in ('run','bike') or c.sport not in (sp, 'both') then raise exception 'invalid_sport'; end if;
  update public.club_outings set title = ti, starts_at = _starts_at, meeting_point = mp, details = de, sport = sp, route_url = ro, updated_at = now() where id = o.id;
  perform public.log_activity('club.outing_update', 'club', o.club_id::text, jsonb_build_object('outing', o.id, 'title', ti, 'before', o.title, 'starts_at', _starts_at));
end $$;

create or replace function public.cancel_club_outing(_outing_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); o public.club_outings%rowtype;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into o from public.club_outings where id = _outing_id;
  if o.id is null then raise exception 'not_found'; end if;
  if coalesce(public.peaq_club_role(o.club_id, uid) not in ('captain','vice'), true) then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.clubs c where c.id = o.club_id and c.status = 'active') then raise exception 'club_not_active'; end if;
  if o.status <> 'scheduled' or o.starts_at <= now() then raise exception 'outing_closed'; end if;
  update public.club_outings set status = 'cancelled', cancelled_at = now(), updated_at = now() where id = o.id;
  perform public.log_activity('club.outing_cancel', 'club', o.club_id::text, jsonb_build_object('outing', o.id, 'title', o.title));
end $$;

-- ── 4. Membri: «Ci sono» (true) o toglierlo (false). Errori: not_found (anche per chi non è nel club), club_not_active, outing_closed.
create or replace function public.set_outing_going(_outing_id uuid, _going boolean)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); o public.club_outings%rowtype; want boolean := coalesce(_going, true); changed boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into o from public.club_outings where id = _outing_id;
  if o.id is null or public.peaq_club_role(o.club_id, uid) is null then raise exception 'not_found'; end if;
  if not exists (select 1 from public.clubs c where c.id = o.club_id and c.status = 'active') then raise exception 'club_not_active'; end if;
  if o.status <> 'scheduled' or o.starts_at <= now() then raise exception 'outing_closed'; end if;
  if want then
    insert into public.club_outing_participants (outing_id, user_id) values (o.id, uid) on conflict do nothing;
  else
    delete from public.club_outing_participants where outing_id = o.id and user_id = uid;
  end if;
  changed := found;
  if changed then
    perform public.log_activity(case when want then 'club.outing_join' else 'club.outing_leave' end, 'club', o.club_id::text, jsonb_build_object('outing', o.id));
  end if;
end $$;

-- ── 5. Letture per i membri.
-- Le uscite del club da adesso in poi (anche quelle cominciate da meno di 3 ore, e quelle annullate), in ordine di data.
create or replace function public.club_outing_list(_club_id uuid)
returns table (id uuid, title text, starts_at timestamptz, meeting_point text, details text, sport text, route_url text, status text,
  going integer, me_going boolean, can_manage boolean)
language sql stable security definer set search_path = public as $$
  select o.id, o.title, o.starts_at, o.meeting_point, o.details, o.sport, o.route_url, o.status,
    (select count(*)::int from public.club_outing_participants p join public.club_members x on x.club_id = o.club_id and x.user_id = p.user_id where p.outing_id = o.id),
    exists (select 1 from public.club_outing_participants p where p.outing_id = o.id and p.user_id = auth.uid()),
    me.role in ('captain','vice') and o.status = 'scheduled' and o.starts_at > now()
  from public.clubs c
  join public.club_members me on me.club_id = c.id and me.user_id = auth.uid()
  join public.club_outings o on o.club_id = c.id
  where auth.uid() is not null and c.id = _club_id and c.status = 'active' and o.starts_at > now() - interval '3 hours'
  order by o.starts_at, o.id
  limit 20;
$$;

-- Una uscita (anche passata). null se non esiste, se chi guarda non è nel club, o se il club non è attivo.
create or replace function public.club_outing_detail(_outing_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', o.id, 'club_id', c.id, 'club_name', c.name, 'club_color', c.color, 'club_sport', c.sport,
    'title', o.title, 'starts_at', o.starts_at, 'meeting_point', o.meeting_point, 'details', o.details, 'sport', o.sport,
    'route_url', o.route_url, 'status', o.status, 'my_role', me.role,
    'created_by', case when o.created_by = auth.uid() or public.athlete_visible(o.created_by) then (select p.username from public.athlete_profiles p where p.user_id = o.created_by) end,
    'open', o.status = 'scheduled' and o.starts_at > now(),
    'can_manage', me.role in ('captain','vice') and o.status = 'scheduled' and o.starts_at > now(),
    'going', (select count(*)::int from public.club_outing_participants p join public.club_members x on x.club_id = c.id and x.user_id = p.user_id where p.outing_id = o.id),
    'me_going', exists (select 1 from public.club_outing_participants p where p.outing_id = o.id and p.user_id = auth.uid()),
    'participants', coalesce((select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'username', a.username, 'role', x.role, 'league', r.league, 'rating', r.rating)
        order by (p.user_id = auth.uid()) desc, p.created_at, a.username)
      from public.club_outing_participants p
      join public.club_members x on x.club_id = c.id and x.user_id = p.user_id
      join public.athlete_profiles a on a.user_id = p.user_id
      left join public.athlete_ratings r on r.user_id = p.user_id and r.discipline = o.sport
      where p.outing_id = o.id
        and (p.user_id = auth.uid() or me.role in ('captain','vice') or public.athlete_visible(p.user_id))), '[]'::jsonb))
  from public.club_outings o
  join public.clubs c on c.id = o.club_id
  join public.club_members me on me.club_id = c.id and me.user_id = auth.uid()
  where auth.uid() is not null and o.id = _outing_id and c.status = 'active';
$$;

-- «Prossima gara insieme» (Figma G3, G6): la legge chi legge la bacheca (i membri; tutti, se il club è aperto). null se non c'è.
create or replace function public.club_next_race(_club_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('event_id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'discipline', e.discipline, 'members', n.cnt,
    'me_in', exists (select 1 from public.registrations r where r.event_id = e.id and r.user_id = auth.uid() and r.status in ('pending_payment','confirmed','checked_in')))
  from public.clubs c
  left join public.club_members me on me.club_id = c.id and me.user_id = auth.uid()
  cross join lateral (
    select ev.id, count(*)::int as cnt
    from public.events ev
    join public.registrations r on r.event_id = ev.id and r.status in ('pending_payment','confirmed','checked_in')
    join public.club_members m on m.club_id = c.id and m.user_id = r.user_id
    where ev.status = 'published' and not coalesce(ev.date_tbd, false) and ev.starts_at > now()
      and (c.sport = 'both' or ev.discipline in (c.sport, 'both'))
    group by ev.id
    having count(*) >= 2
    order by ev.starts_at, ev.id
    limit 1) n
  join public.events e on e.id = n.id
  where auth.uid() is not null and c.id = _club_id and c.status = 'active' and (me.user_id is not null or c.entry_mode = 'open');
$$;

-- ── 6. Classifica della gara · «Il mio club» (Figma E3). null se non sono in un club attivo o la gara non si legge.
--  · user_ids: i membri di adesso che compaiono in classifica (arrivati o ritirati, pubblicati) e che event_ranking mostra a me;
--  · in_race: quanti membri di adesso hanno corso (arrivati o ritirati), anche quelli che non vedo; members: quanti siamo;
--  · counted: quante gare finite hanno dato punti al club (chi era nel club quel giorno, come in peaq_club_scores),
--    null se la gara è di uno sport che non conta per il club; finish_points: i punti di ognuna.
create or replace function public.event_my_club(_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); c public.clubs%rowtype; e public.events%rowtype;
begin
  if uid is null then return null; end if;
  select cl.* into c from public.club_members m join public.clubs cl on cl.id = m.club_id where m.user_id = uid and cl.status = 'active';
  if c.id is null then return null; end if;
  select * into e from public.events ev where ev.id = _event_id and (ev.status = 'published' or public.has_role(uid, 'admin'));
  if e.id is null then return null; end if;
  return jsonb_build_object(
    'club_id', c.id, 'name', c.name, 'color', c.color, 'sport', c.sport,
    'members', (select count(*)::int from public.club_members x where x.club_id = c.id),
    'in_race', (select count(distinct x.user_id)::int from public.results x join public.club_members m on m.club_id = c.id and m.user_id = x.user_id
      where x.event_id = e.id and x.state = 'published' and x.status in ('finished','dnf')),
    'counted', case when c.sport = 'both' or e.discipline in (c.sport, 'both') then (select count(*)::int from public.results rs
      where rs.event_id = e.id and rs.status = 'finished' and rs.state = 'published' and c.sport in (rs.discipline, 'both')
        and (exists (select 1 from public.club_members x where x.club_id = c.id and x.user_id = rs.user_id and x.joined_at <= e.starts_at)
          or exists (select 1 from public.club_member_history h where h.club_id = c.id and h.user_id = rs.user_id and h.joined_at <= e.starts_at and e.starts_at < h.left_at))) end,
    'finish_points', (public.peaq_club_rules()->>'finish_points')::int,
    'user_ids', coalesce((select jsonb_agg(distinct x.user_id) from public.results x join public.club_members m on m.club_id = c.id and m.user_id = x.user_id
      where x.event_id = e.id and x.state = 'published' and x.status in ('finished','dnf') and (x.user_id = uid or public.athlete_visible(x.user_id))), '[]'::jsonb));
end $$;

-- ── 7. Admin: le uscite di un club (le più nuove prima), per la scheda del club nel pannello.
create or replace function public.admin_club_outings(_club_id uuid)
returns table (id uuid, title text, starts_at timestamptz, meeting_point text, sport text, status text, going integer, created_by text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select o.id, o.title, o.starts_at, o.meeting_point, o.sport, o.status,
      (select count(*)::int from public.club_outing_participants p join public.club_members x on x.club_id = o.club_id and x.user_id = p.user_id where p.outing_id = o.id),
      (select a.username from public.athlete_profiles a where a.user_id = o.created_by), o.created_at
    from public.club_outings o where o.club_id = _club_id
    order by o.starts_at desc
    limit 100;
end $$;

-- ── 8. Permessi: tutto solo per chi ha fatto l'accesso.
revoke execute on function
  public.create_club_outing(text, timestamptz, text, text, text, text), public.update_club_outing(uuid, text, timestamptz, text, text, text, text),
  public.cancel_club_outing(uuid), public.set_outing_going(uuid, boolean), public.club_outing_list(uuid), public.club_outing_detail(uuid),
  public.club_next_race(uuid), public.event_my_club(uuid), public.admin_club_outings(uuid)
  from public, anon;
grant execute on function
  public.create_club_outing(text, timestamptz, text, text, text, text), public.update_club_outing(uuid, text, timestamptz, text, text, text, text),
  public.cancel_club_outing(uuid), public.set_outing_going(uuid, boolean), public.club_outing_list(uuid), public.club_outing_detail(uuid),
  public.club_next_race(uuid), public.event_my_club(uuid), public.admin_club_outings(uuid)
  to authenticated;

commit;
