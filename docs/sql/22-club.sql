-- PEAQ Race · blocco 22 · club (7 dicembre 2026). Nessun dato cambiato.
-- Le tabelle dei club esistono dal blocco 03 ma senza funzioni: qui arrivano le colonne che mancavano e tutte le funzioni.
-- Regole (docs/01, sezione «Club», e note gialle di Figma F19 / F19b):
--  · chiunque abbia finito la registrazione crea un club; si sta in un solo club alla volta; chi crea è il capitano;
--  · ruoli: capitano (uno), vice (uno), membro storico, membro. In bacheca scrivono solo capitano e vice;
--  · chi può entrare: «aperto» (entra chiunque), «su richiesta» (decidono capitano o vice), «solo su invito» (serve il link);
--    con il link di invito si entra subito in tutti e tre i casi;
--  · classifica per città e per sport: il club entra da 3 membri. Punteggio = somma dei migliori 5 rating dei membri in quello sport
--    + 10 punti per ogni gara finita (risultato «finished», pubblicato) negli ultimi 6 mesi da chi in quel giorno era nel club:
--    i nuovi membri contano dalla loro prossima gara, e i punti fatti restano al club anche se poi si esce;
--  · i numeri (3, 5, 10, 6 mesi, Tappa minima per creare) si leggono da game_rules → "club" se c'è, altrimenti valgono questi;
--  · elenco dei membri: gli altri atleti non vedono chi ha il profilo non pubblico, chi ha bloccato o è bloccato e chi ha spento
--    «mostrami nelle classifiche»; capitano e vice vedono tutti i membri del proprio club, per poterlo gestire;
--  · bacheca: la leggono i membri; se il club è «aperto» la legge chiunque abbia fatto l'accesso (come in Figma G6);
--  · segnalare (con motivo) e nascondere club e post; un admin sospende, riapre o chiude un club e nasconde un post, sempre con un motivo;
--  · pagina web pubblica del club: nome, città, colore, sport, numero di membri, posizione e punteggio. Mai i nomi dei membri.
-- Tutto o niente.
begin;

-- ── 1. Colonne e stati.
-- Controllo dei link: solo https e solo i tre siti previsti. Funzione senza segreti, usata anche dai vincoli delle tabelle.
create or replace function public.peaq_club_link_ok(_kind text, _url text)
returns boolean language sql immutable set search_path = public as $$
  select _url is null or (char_length(_url) <= 200 and case _kind
    when 'whatsapp' then _url ~ '^https://(chat\.whatsapp\.com|wa\.me)/[A-Za-z0-9_.?=&%+/-]+$'
    when 'instagram' then _url ~ '^https://(www\.)?instagram\.com/[A-Za-z0-9_.]+/?$'
    when 'strava' then _url ~ '^https://(www\.)?strava\.com/clubs/[A-Za-z0-9_-]+/?$'
    else false end);
$$;

alter table public.clubs
  add column slug text check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  add column sport text not null default 'run' check (sport in ('run','bike','both')),
  add column entry_mode text not null default 'open' check (entry_mode in ('open','request','invite')),
  add column color text not null default 'blue' check (color in ('blue','green','purple','pink','teal','wine','black')),
  add column instagram_url text check (public.peaq_club_link_ok('instagram', instagram_url)),
  add column strava_url text check (public.peaq_club_link_ok('strava', strava_url)),
  add column updated_at timestamptz not null default now();
create unique index clubs_slug_key on public.clubs (slug);
alter table public.clubs drop constraint clubs_status_check;
alter table public.clubs add constraint clubs_status_check check (status in ('active','hidden','closed'));
comment on column public.clubs.status is 'active = visibile; hidden = sospeso da un admin; closed = chiuso (da un admin, o perché è rimasto senza membri)';
comment on column public.clubs.entry_mode is 'open = entra chiunque; request = decide capitano o vice; invite = solo con il link di invito';
comment on column public.clubs.slug is 'indirizzo della pagina web pubblica: /club/<slug>. Nasce dal nome e non cambia più';

alter table public.club_posts add column pinned boolean not null default false;

alter table public.content_reports
  add column reason text check (reason in ('offensive','spam','harassment','fake','other')),
  add column details text check (char_length(details) <= 500);

-- Quello che del club non è pubblico: il codice del link di invito e il gruppo WhatsApp (solo per i membri).
-- Nessuno lo legge direttamente: solo le funzioni qui sotto.
create table public.club_private (
  club_id uuid primary key references public.clubs(id) on delete cascade,
  invite_code text not null unique check (invite_code ~ '^[a-z0-9]{10}$'),
  whatsapp_url text check (public.peaq_club_link_ok('whatsapp', whatsapp_url)),
  updated_at timestamptz not null default now()
);

-- Chi è stato in un club, e da quando a quando: serve perché le gare finite restino al club anche dopo l'uscita.
create table public.club_member_history (
  id bigint generated always as identity primary key,
  club_id uuid not null references public.clubs(id) on delete cascade,
  user_id uuid not null,
  role text not null check (role in ('captain','vice','og','member')),
  joined_at timestamptz not null,
  left_at timestamptz not null default now()
);
create index club_member_history_club_idx on public.club_member_history (club_id, user_id);

-- Club e post che un atleta ha scelto di non vedere più.
create table public.content_hides (
  user_id uuid not null references public.athlete_profiles(user_id) on delete cascade,
  target_type text not null check (target_type in ('club','club_post')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, target_type, target_id)
);

revoke all on public.club_private, public.club_member_history, public.content_hides from anon, authenticated;
grant all on public.club_private, public.club_member_history, public.content_hides to service_role;
grant select on public.club_member_history, public.content_hides to authenticated;
alter table public.club_private enable row level security;
alter table public.club_member_history enable row level security;
alter table public.content_hides enable row level security;
create policy "Admins read club history" on public.club_member_history for select to authenticated using (public.has_role(auth.uid(),'admin'));
create policy "Own hides read" on public.content_hides for select to authenticated using (user_id = auth.uid());

-- ── 2. Funzioni interne (non chiamabili dall'app).
-- I numeri dei club: quelli scritti qui, oppure quelli di game_rules → "club" quando una versione delle regole li porta.
create or replace function public.peaq_club_rules()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('min_members', 3, 'best_ratings', 5, 'finish_points', 10, 'window_months', 6, 'create_min_stage', 1)
    || coalesce((select g.rules->'club' from public.game_rules g where g.active and jsonb_typeof(g.rules->'club') = 'object' limit 1), '{}'::jsonb);
$$;

create or replace function public.peaq_club_role(_club_id uuid, _user_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select m.role from public.club_members m where m.club_id = _club_id and m.user_id = _user_id;
$$;

-- Indirizzo della pagina pubblica dal nome: «Whyrun Milano» → whyrun-milano (con -2, -3… se è già preso).
create or replace function public.peaq_club_slug(_name text)
returns text language plpgsql security definer set search_path = public as $$
declare base text; s text; n integer := 1;
begin
  base := btrim(regexp_replace(translate(lower(_name), 'àáâãäåèéêëìíîïòóôõöùúûüçñ', 'aaaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]+', '-', 'g'), '-');
  base := btrim(left(base, 50), '-');
  if base = '' then base := 'club'; end if;
  s := base;
  while exists (select 1 from public.clubs c where c.slug = s) loop n := n + 1; s := base || '-' || n; end loop;
  return s;
end $$;

create or replace function public.peaq_club_code()
returns text language plpgsql security definer set search_path = public as $$
declare c text;
begin
  loop
    c := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
    exit when not exists (select 1 from public.club_private p where p.invite_code = c);
  end loop;
  return c;
end $$;

-- Punteggio e posizione dei club attivi di una città in uno sport. Sotto il minimo di membri: niente punteggio né posizione.
create or replace function public.peaq_club_scores(_discipline text, _city_id text)
returns table (club_id uuid, members integer, best integer, finishes integer, score integer, rank bigint)
language sql stable security definer set search_path = public as $$
  with rules as (select public.peaq_club_rules() as r),
  m as (
    select c.id,
      (select count(*)::int from public.club_members x where x.club_id = c.id) as members,
      coalesce((select sum(t.rating)::int from (
        select a.rating from public.club_members x join public.athlete_ratings a on a.user_id = x.user_id and a.discipline = _discipline
        where x.club_id = c.id order by a.rating desc limit (select (r->>'best_ratings')::int from rules)) t), 0) as best,
      (select count(*)::int from public.results rs join public.events e on e.id = rs.event_id
        where rs.status = 'finished' and rs.state = 'published' and rs.discipline = _discipline
          and e.starts_at > now() - make_interval(months => (select (r->>'window_months')::int from rules))
          and (exists (select 1 from public.club_members x where x.club_id = c.id and x.user_id = rs.user_id and x.joined_at <= e.starts_at)
            or exists (select 1 from public.club_member_history h where h.club_id = c.id and h.user_id = rs.user_id and h.joined_at <= e.starts_at and e.starts_at < h.left_at))) as finishes
    from public.clubs c
    where c.status = 'active' and c.city_id is not distinct from _city_id and c.sport in (_discipline, 'both')),
  s as (
    select m.*, case when m.members >= (select (r->>'min_members')::int from rules)
      then m.best + m.finishes * (select (r->>'finish_points')::int from rules) end as score
    from m)
  select s.id, s.members, s.best, s.finishes, s.score,
    case when s.score is not null then rank() over (partition by (s.score is not null) order by s.score desc) end
  from s;
$$;

revoke execute on function public.peaq_club_rules(), public.peaq_club_role(uuid, uuid), public.peaq_club_slug(text), public.peaq_club_code(),
  public.peaq_club_scores(text, text) from public, anon, authenticated;

-- Quando una riga di club_members sparisce (uscita, rimozione, account eliminato):
--  · resta scritto da quando a quando quella persona è stata nel club (non se l'account è stato eliminato);
--  · se era il capitano, subentra il vice; senza vice, chi è nel club da più tempo; se non resta nessuno, il club si chiude.
create or replace function public.club_members_left() returns trigger language plpgsql security definer set search_path = public as $$
declare nxt uuid;
begin
  if not exists (select 1 from public.clubs c where c.id = old.club_id) then return old; end if;
  if exists (select 1 from public.athlete_profiles p where p.user_id = old.user_id) then
    insert into public.club_member_history (club_id, user_id, role, joined_at) values (old.club_id, old.user_id, old.role, old.joined_at);
  end if;
  if old.role = 'captain' then
    select m.user_id into nxt from public.club_members m where m.club_id = old.club_id order by (m.role = 'vice') desc, m.joined_at, m.user_id limit 1;
    if nxt is null then
      update public.clubs set status = 'closed', updated_at = now() where id = old.club_id and status <> 'closed';
      if found then perform public.log_activity('club.closed_empty', 'club', old.club_id::text); end if;
    else
      update public.club_members set role = 'captain' where club_id = old.club_id and user_id = nxt;
      perform public.log_activity('club.captain_auto', 'club', old.club_id::text, jsonb_build_object('user', nxt));
    end if;
  end if;
  return old;
end $$;
revoke execute on function public.club_members_left() from public, anon, authenticated;
create trigger club_members_left after delete on public.club_members for each row execute function public.club_members_left();

-- ── 3. Atleta: creare e modificare un club.
-- Errori: not_authenticated, incomplete_profile, invalid_name, invalid_city, invalid_sport, invalid_entry, invalid_color,
-- invalid_link, stage_too_low, already_in_club, name_taken.
create or replace function public.create_club(_name text, _city_id text, _sport text, _entry_mode text, _color text,
  _whatsapp text default null, _instagram text default null, _strava text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); nm text := regexp_replace(btrim(coalesce(_name, '')), '\s+', ' ', 'g');
  wa text := nullif(btrim(coalesce(_whatsapp, '')), ''); ig text := nullif(btrim(coalesce(_instagram, '')), ''); st text := nullif(btrim(coalesce(_strava, '')), '');
  cid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid and onboarding_completed_at is not null) then raise exception 'incomplete_profile'; end if;
  if char_length(nm) not between 3 and 40 then raise exception 'invalid_name'; end if;
  if _city_id is null or not exists (select 1 from public.cities where id = _city_id) then raise exception 'invalid_city'; end if;
  if _sport is null or _sport not in ('run','bike','both') then raise exception 'invalid_sport'; end if;
  if _entry_mode is null or _entry_mode not in ('open','request','invite') then raise exception 'invalid_entry'; end if;
  if _color is null or _color not in ('blue','green','purple','pink','teal','wine','black') then raise exception 'invalid_color'; end if;
  if not (public.peaq_club_link_ok('whatsapp', wa) and public.peaq_club_link_ok('instagram', ig) and public.peaq_club_link_ok('strava', st)) then raise exception 'invalid_link'; end if;
  if coalesce((select g.level from public.athlete_progression g where g.user_id = uid), 1) < (public.peaq_club_rules()->>'create_min_stage')::int then raise exception 'stage_too_low'; end if;
  perform pg_advisory_xact_lock(hashtextextended('peaq_club_member:' || uid::text, 0));
  if exists (select 1 from public.club_members where user_id = uid) then raise exception 'already_in_club'; end if;
  if exists (select 1 from public.clubs c where lower(c.name) = lower(nm)) then raise exception 'name_taken'; end if;
  begin
    insert into public.clubs (name, slug, city_id, created_by, sport, entry_mode, color, instagram_url, strava_url)
    values (nm, public.peaq_club_slug(nm), _city_id, uid, _sport, _entry_mode, _color, ig, st) returning id into cid;
  exception when unique_violation then raise exception 'name_taken';
  end;
  insert into public.club_private (club_id, invite_code, whatsapp_url) values (cid, public.peaq_club_code(), wa);
  insert into public.club_members (club_id, user_id, role) values (cid, uid, 'captain');
  update public.club_join_requests set status = 'cancelled', decided_at = now() where user_id = uid and status = 'pending';
  perform public.log_activity('club.create', 'club', cid::text, jsonb_build_object('name', nm, 'sport', _sport, 'entry', _entry_mode));
  return cid;
end $$;

-- Solo il capitano. Lo sport non si cambia (sposterebbe il club da una classifica all'altra).
create or replace function public.update_club(_club_id uuid, _name text, _city_id text, _entry_mode text, _color text,
  _whatsapp text default null, _instagram text default null, _strava text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c public.clubs%rowtype; nm text := regexp_replace(btrim(coalesce(_name, '')), '\s+', ' ', 'g');
  wa text := nullif(btrim(coalesce(_whatsapp, '')), ''); ig text := nullif(btrim(coalesce(_instagram, '')), ''); st text := nullif(btrim(coalesce(_strava, '')), '');
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into c from public.clubs where id = _club_id and status = 'active';
  if c.id is null then raise exception 'club_not_found'; end if;
  if public.peaq_club_role(_club_id, uid) is distinct from 'captain' then raise exception 'forbidden'; end if;
  if char_length(nm) not between 3 and 40 then raise exception 'invalid_name'; end if;
  if _city_id is null or not exists (select 1 from public.cities where id = _city_id) then raise exception 'invalid_city'; end if;
  if _entry_mode is null or _entry_mode not in ('open','request','invite') then raise exception 'invalid_entry'; end if;
  if _color is null or _color not in ('blue','green','purple','pink','teal','wine','black') then raise exception 'invalid_color'; end if;
  if not (public.peaq_club_link_ok('whatsapp', wa) and public.peaq_club_link_ok('instagram', ig) and public.peaq_club_link_ok('strava', st)) then raise exception 'invalid_link'; end if;
  if lower(nm) <> lower(c.name) and exists (select 1 from public.clubs x where lower(x.name) = lower(nm)) then raise exception 'name_taken'; end if;
  begin
    update public.clubs set name = nm, city_id = _city_id, entry_mode = _entry_mode, color = _color, instagram_url = ig, strava_url = st, updated_at = now() where id = _club_id;
  exception when unique_violation then raise exception 'name_taken';
  end;
  insert into public.club_private (club_id, invite_code, whatsapp_url) values (_club_id, public.peaq_club_code(), wa)
  on conflict (club_id) do update set whatsapp_url = excluded.whatsapp_url, updated_at = now();
  perform public.log_activity('club.update', 'club', _club_id::text, jsonb_build_object('name', nm, 'before', c.name, 'entry', _entry_mode, 'city', _city_id));
end $$;

-- Un codice nuovo per il link di invito: quello vecchio smette di funzionare. Solo il capitano.
create or replace function public.reset_club_invite()
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); cid uuid; code text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select m.club_id into cid from public.club_members m join public.clubs c on c.id = m.club_id where m.user_id = uid and m.role = 'captain' and c.status = 'active';
  if cid is null then raise exception 'forbidden'; end if;
  code := public.peaq_club_code();
  insert into public.club_private (club_id, invite_code) values (cid, code)
  on conflict (club_id) do update set invite_code = excluded.invite_code, updated_at = now();
  perform public.log_activity('club.invite_reset', 'club', cid::text);
  return code;
end $$;

-- ── 4. Atleta: entrare, chiedere di entrare, uscire.
-- Restituisce «joined» o «requested». Errori: incomplete_profile, club_not_found, already_in_club, invite_only.
create or replace function public.join_club(_club_id uuid, _code text default null)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c public.clubs%rowtype; had uuid; cap uuid; valid boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid and onboarding_completed_at is not null) then raise exception 'incomplete_profile'; end if;
  perform pg_advisory_xact_lock(hashtextextended('peaq_club_member:' || uid::text, 0));
  select * into c from public.clubs where id = _club_id and status = 'active';
  if c.id is null then raise exception 'club_not_found'; end if;
  select m.club_id into had from public.club_members m where m.user_id = uid;
  if had = _club_id then return 'joined'; end if;
  if had is not null then raise exception 'already_in_club'; end if;
  -- Chi ha bloccato il capitano, o ne è stato bloccato, non entra nel suo club.
  select m.user_id into cap from public.club_members m where m.club_id = _club_id and m.role = 'captain';
  if exists (select 1 from public.athlete_blocks b where (b.blocker_id = uid and b.blocked_id = cap) or (b.blocker_id = cap and b.blocked_id = uid)) then raise exception 'club_not_found'; end if;
  valid := coalesce(_code is not null and exists (select 1 from public.club_private p where p.club_id = _club_id and p.invite_code = lower(btrim(_code))), false);
  if c.entry_mode = 'open' or valid then
    insert into public.club_members (club_id, user_id, role) values (_club_id, uid, 'member');
    update public.club_join_requests set status = case when club_id = _club_id then 'accepted' else 'cancelled' end, decided_at = now() where user_id = uid and status = 'pending';
    perform public.log_activity('club.join', 'club', _club_id::text, jsonb_build_object('name', c.name, 'via', case when valid then 'invite' else 'open' end));
    return 'joined';
  elsif c.entry_mode = 'request' then
    insert into public.club_join_requests (club_id, user_id) values (_club_id, uid) on conflict do nothing;
    if found then perform public.log_activity('club.request', 'club', _club_id::text, jsonb_build_object('name', c.name)); end if;
    return 'requested';
  end if;
  raise exception 'invite_only';
end $$;

create or replace function public.cancel_club_request(_club_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  update public.club_join_requests set status = 'cancelled', decided_at = now() where club_id = _club_id and user_id = uid and status = 'pending';
  if found then perform public.log_activity('club.request_cancel', 'club', _club_id::text); end if;
end $$;

-- Capitano o vice. Restituisce «accepted», «rejected», oppure «already_in_club» (nel frattempo è entrato altrove: la richiesta si chiude).
create or replace function public.decide_club_request(_request_id uuid, _accept boolean)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); q public.club_join_requests%rowtype; res text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into q from public.club_join_requests where id = _request_id and status = 'pending';
  if q.id is null then raise exception 'not_found'; end if;
  if coalesce(public.peaq_club_role(q.club_id, uid) not in ('captain','vice'), true) then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.clubs c where c.id = q.club_id and c.status = 'active') then raise exception 'club_not_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended('peaq_club_member:' || q.user_id::text, 0));
  if not coalesce(_accept, false) then
    update public.club_join_requests set status = 'rejected', decided_by = uid, decided_at = now() where id = q.id;
    res := 'rejected';
  elsif exists (select 1 from public.club_members m where m.user_id = q.user_id) then
    update public.club_join_requests set status = 'cancelled', decided_by = uid, decided_at = now() where id = q.id;
    res := 'already_in_club';
  else
    insert into public.club_members (club_id, user_id, role) values (q.club_id, q.user_id, 'member');
    update public.club_join_requests set status = case when id = q.id then 'accepted' else 'cancelled' end,
      decided_by = case when id = q.id then uid end, decided_at = now() where user_id = q.user_id and status = 'pending';
    res := 'accepted';
  end if;
  perform public.log_activity('club.request_' || res, 'club', q.club_id::text, jsonb_build_object('user', q.user_id));
  return res;
end $$;

-- Il capitano esce solo dopo aver passato il ruolo, a meno che sia rimasto solo: allora il club si chiude.
create or replace function public.leave_club()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); m public.club_members%rowtype;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into m from public.club_members where user_id = uid;
  if m.club_id is null then raise exception 'not_member'; end if;
  if m.role = 'captain' and exists (select 1 from public.club_members x where x.club_id = m.club_id and x.user_id <> uid) then raise exception 'captain_must_transfer'; end if;
  delete from public.club_members where club_id = m.club_id and user_id = uid;
  perform public.log_activity('club.leave', 'club', m.club_id::text, jsonb_build_object('role', m.role));
end $$;

-- ── 5. Capitano: ruoli e membri.
-- Ruoli che il capitano può dare: vice (uno solo), og (membro storico), member. Errori: forbidden, not_member, invalid_role, vice_exists.
create or replace function public.set_club_role(_user_id uuid, _role text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); cid uuid; had text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select m.club_id into cid from public.club_members m where m.user_id = uid and m.role = 'captain';
  if cid is null then raise exception 'forbidden'; end if;
  if _role is null or _role not in ('vice','og','member') then raise exception 'invalid_role'; end if;
  select m.role into had from public.club_members m where m.club_id = cid and m.user_id = _user_id;
  if had is null or _user_id = uid then raise exception 'not_member'; end if;
  if had = _role then return; end if;
  if _role = 'vice' and exists (select 1 from public.club_members m where m.club_id = cid and m.role = 'vice') then raise exception 'vice_exists'; end if;
  update public.club_members set role = _role where club_id = cid and user_id = _user_id;
  perform public.log_activity('club.role', 'club', cid::text, jsonb_build_object('user', _user_id, 'role', _role, 'before', had));
end $$;

-- Il capitano passa il ruolo a un altro membro e resta nel club come membro.
create or replace function public.transfer_club_captain(_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); cid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select m.club_id into cid from public.club_members m where m.user_id = uid and m.role = 'captain';
  if cid is null then raise exception 'forbidden'; end if;
  if _user_id is null or _user_id = uid or not exists (select 1 from public.club_members m where m.club_id = cid and m.user_id = _user_id) then raise exception 'not_member'; end if;
  update public.club_members set role = 'member' where club_id = cid and user_id = uid;
  update public.club_members set role = 'captain' where club_id = cid and user_id = _user_id;
  perform public.log_activity('club.captain', 'club', cid::text, jsonb_build_object('user', _user_id, 'before', uid));
end $$;

create or replace function public.remove_club_member(_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); cid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select m.club_id into cid from public.club_members m where m.user_id = uid and m.role = 'captain';
  if cid is null then raise exception 'forbidden'; end if;
  if _user_id is null or _user_id = uid then raise exception 'not_member'; end if;
  delete from public.club_members where club_id = cid and user_id = _user_id;
  if not found then raise exception 'not_member'; end if;
  perform public.log_activity('club.remove_member', 'club', cid::text, jsonb_build_object('user', _user_id));
end $$;

-- ── 6. Bacheca: scrivono capitano e vice (500 caratteri). Un solo post fissato in alto alla volta.
create or replace function public.post_to_club(_body text, _pinned boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); m public.club_members%rowtype; b text := btrim(coalesce(_body, '')); pid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into m from public.club_members where user_id = uid;
  if m.club_id is null or m.role not in ('captain','vice') then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.clubs c where c.id = m.club_id and c.status = 'active') then raise exception 'club_not_active'; end if;
  if char_length(b) not between 1 and 500 then raise exception 'invalid_body'; end if;
  if coalesce(_pinned, false) then update public.club_posts set pinned = false where club_id = m.club_id and pinned; end if;
  insert into public.club_posts (club_id, author_id, body, pinned) values (m.club_id, uid, b, coalesce(_pinned, false)) returning id into pid;
  perform public.log_activity('club.post', 'club', m.club_id::text, jsonb_build_object('post', pid, 'pinned', coalesce(_pinned, false)));
  return pid;
end $$;

create or replace function public.set_club_post_pinned(_post_id uuid, _pinned boolean)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); cid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select p.club_id into cid from public.club_posts p where p.id = _post_id;
  if cid is null then raise exception 'not_found'; end if;
  if coalesce(public.peaq_club_role(cid, uid) not in ('captain','vice'), true) then raise exception 'forbidden'; end if;
  if coalesce(_pinned, false) then update public.club_posts set pinned = false where club_id = cid and pinned and id <> _post_id; end if;
  update public.club_posts set pinned = coalesce(_pinned, false) where id = _post_id;
  perform public.log_activity('club.post_pin', 'club', cid::text, jsonb_build_object('post', _post_id, 'pinned', coalesce(_pinned, false)));
end $$;

-- Chi l'ha scritto, oppure il capitano del club.
create or replace function public.delete_club_post(_post_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); p public.club_posts%rowtype;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into p from public.club_posts where id = _post_id;
  if p.id is null then raise exception 'not_found'; end if;
  if not coalesce(p.author_id = uid or public.peaq_club_role(p.club_id, uid) = 'captain', false) then raise exception 'forbidden'; end if;
  delete from public.club_posts where id = _post_id;
  perform public.log_activity('club.post_delete', 'club', p.club_id::text, jsonb_build_object('post', _post_id, 'author', p.author_id));
end $$;

-- ── 7. Segnalare e nascondere (richiesto da Apple).
-- Motivi: offensive, spam, harassment, fake, other. Una sola segnalazione aperta per persona e contenuto.
create or replace function public.report_club_content(_target_type text, _target_id uuid, _reason text, _details text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); d text := nullif(btrim(coalesce(_details, '')), '');
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid and onboarding_completed_at is not null) then raise exception 'incomplete_profile'; end if;
  if _target_type = 'club' then
    if not exists (select 1 from public.clubs c where c.id = _target_id and c.status = 'active') then raise exception 'not_found'; end if;
  elsif _target_type = 'club_post' then
    if not exists (select 1 from public.club_posts p join public.clubs c on c.id = p.club_id
      where p.id = _target_id and not p.hidden and c.status = 'active'
        and (c.entry_mode = 'open' or exists (select 1 from public.club_members m where m.club_id = c.id and m.user_id = uid))) then raise exception 'not_found'; end if;
  else raise exception 'invalid_target';
  end if;
  if _reason is null or _reason not in ('offensive','spam','harassment','fake','other') then raise exception 'invalid_reason'; end if;
  if char_length(d) > 500 then raise exception 'invalid_details'; end if;
  insert into public.content_reports (reporter_id, target_type, target_id, reason, details) values (uid, _target_type, _target_id, _reason, d) on conflict do nothing;
  if found then perform public.log_activity('content.report', _target_type, _target_id::text, jsonb_build_object('reason', _reason)); end if;
end $$;

-- Nascondere per sé un club (non il proprio) o un post; con _hidden = false si torna a vederlo.
create or replace function public.hide_club_content(_target_type text, _target_id uuid, _hidden boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if _target_type is null or _target_type not in ('club','club_post') then raise exception 'invalid_target'; end if;
  if not coalesce(_hidden, true) then
    delete from public.content_hides where user_id = uid and target_type = _target_type and target_id = _target_id;
    if found then perform public.log_activity('content.unhide', _target_type, _target_id::text); end if;
    return;
  end if;
  if _target_type = 'club' then
    if not exists (select 1 from public.clubs c where c.id = _target_id) then raise exception 'not_found'; end if;
    if exists (select 1 from public.club_members m where m.club_id = _target_id and m.user_id = uid) then raise exception 'own_club'; end if;
  elsif not exists (select 1 from public.club_posts p where p.id = _target_id) then raise exception 'not_found';
  end if;
  insert into public.content_hides (user_id, target_type, target_id) values (uid, _target_type, _target_id) on conflict do nothing;
  if found then perform public.log_activity('content.hide', _target_type, _target_id::text); end if;
end $$;

create or replace function public.my_hidden_clubs()
returns table (club_id uuid, name text, color text)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.color from public.content_hides h join public.clubs c on c.id = h.target_id
  where h.user_id = auth.uid() and h.target_type = 'club' and c.status = 'active'
  order by c.name;
$$;

-- ── 8. Atleta: letture.
-- Il mio club (nessuna riga se non ne ho uno).
create or replace function public.my_club()
returns table (club_id uuid, name text, slug text, color text, sport text, role text, status text, members integer)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.slug, c.color, c.sport, m.role, c.status, (select count(*)::int from public.club_members x where x.club_id = c.id)
  from public.club_members m join public.clubs c on c.id = m.club_id
  where m.user_id = auth.uid();
$$;

-- Club di una città in uno sport: prima quelli in classifica, poi quelli sotto il minimo di membri (senza posizione).
create or replace function public.club_ranking(_discipline text, _city_id text)
returns table (club_id uuid, name text, slug text, color text, sport text, entry_mode text, members integer, best integer, finishes integer, score integer, rank bigint, mine boolean, requested boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.slug, c.color, c.sport, c.entry_mode, s.members, s.best, s.finishes, s.score, s.rank,
    exists (select 1 from public.club_members m where m.club_id = c.id and m.user_id = auth.uid()),
    exists (select 1 from public.club_join_requests q where q.club_id = c.id and q.user_id = auth.uid() and q.status = 'pending')
  from public.peaq_club_scores(_discipline, _city_id) s join public.clubs c on c.id = s.club_id
  where auth.uid() is not null and _discipline in ('run','bike')
    and not exists (select 1 from public.content_hides h where h.user_id = auth.uid() and h.target_type = 'club' and h.target_id = c.id)
  order by s.rank nulls last, s.members desc, c.name
  limit 200;
$$;

-- La pagina di un club. null se non esiste o non è attivo (chi è dentro a un club sospeso riceve solo nome, stato e ruolo, per poter uscire).
-- Per un club «corsa e bici» _discipline dice quale classifica guardare (senza, la corsa).
create or replace function public.club_detail(_club_id uuid, _discipline text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); c public.clubs%rowtype; p public.club_private%rowtype; my_role text; d text; rules jsonb := public.peaq_club_rules();
  mine jsonb; total integer; above jsonb; runner_up integer; manage boolean; my_rating integer;
begin
  if uid is null then return null; end if;
  select * into c from public.clubs where id = _club_id;
  if c.id is null then return null; end if;
  select m.role into my_role from public.club_members m where m.club_id = c.id and m.user_id = uid;
  if c.status <> 'active' then
    if my_role is null then return null; end if;
    return jsonb_build_object('id', c.id, 'name', c.name, 'color', c.color, 'sport', c.sport, 'status', c.status, 'my_role', my_role);
  end if;
  d := case when c.sport = 'both' then case when _discipline in ('run','bike') then _discipline else 'run' end else c.sport end;
  manage := coalesce(my_role in ('captain','vice'), false);
  select * into p from public.club_private where club_id = c.id;
  select a.rating into my_rating from public.athlete_ratings a where a.user_id = uid and a.discipline = d;
  with sc as materialized (select * from public.peaq_club_scores(d, c.city_id))
  select (select to_jsonb(x) from sc x where x.club_id = c.id),
    (select count(*)::int from sc x where x.rank is not null),
    (select jsonb_build_object('name', cl.name, 'gap', x.score - (select y.score from sc y where y.club_id = c.id))
       from sc x join public.clubs cl on cl.id = x.club_id
       where x.rank is not null and x.score > (select y.score from sc y where y.club_id = c.id) order by x.score, cl.name limit 1),
    (select max(x.score) from sc x where x.rank is not null and x.club_id <> c.id)
  into mine, total, above, runner_up;
  return jsonb_build_object(
    'id', c.id, 'name', c.name, 'slug', c.slug, 'color', c.color, 'sport', c.sport, 'entry_mode', c.entry_mode, 'status', c.status,
    'city_id', c.city_id, 'city', (select ci.name from public.cities ci where ci.id = c.city_id), 'created_at', c.created_at,
    'discipline', d, 'my_role', my_role,
    'requested', exists (select 1 from public.club_join_requests q where q.club_id = c.id and q.user_id = uid and q.status = 'pending'),
    'hidden_by_me', exists (select 1 from public.content_hides h where h.user_id = uid and h.target_type = 'club' and h.target_id = c.id),
    'members', coalesce((mine->>'members')::int, 0), 'best', coalesce((mine->>'best')::int, 0), 'finishes', coalesce((mine->>'finishes')::int, 0),
    'score', mine->'score', 'rank', mine->'rank', 'ranked_clubs', total,
    'min_members', (rules->>'min_members')::int, 'finish_points', (rules->>'finish_points')::int, 'best_ratings', (rules->>'best_ratings')::int)
  || jsonb_build_object(
    'above', above,
    'lead', case when (mine->>'rank')::int = 1 and runner_up is not null then (mine->>'score')::int - runner_up end,
    'my_place', case when my_role is not null and my_rating is not null then 1 + (select count(*) from public.club_members m
      join public.athlete_ratings a on a.user_id = m.user_id and a.discipline = d where m.club_id = c.id and a.rating > my_rating) end,
    'board_open', my_role is not null or c.entry_mode = 'open',
    'instagram_url', c.instagram_url, 'strava_url', c.strava_url,
    'whatsapp_url', case when my_role is not null then p.whatsapp_url end,
    'invite_code', case when manage then p.invite_code end,
    'pending_requests', case when manage then (select count(*)::int from public.club_join_requests q where q.club_id = c.id and q.status = 'pending') end);
end $$;

-- I membri di un club per rating (nello sport del club, o in quello chiesto se il club è «corsa e bici»).
create or replace function public.club_member_ranking(_club_id uuid, _discipline text default null)
returns table (user_id uuid, username text, role text, league text, rating integer, joined_at timestamptz, rank bigint)
language sql stable security definer set search_path = public as $$
  select m.user_id, p.username, m.role, a.league, a.rating, m.joined_at,
    case when a.rating is not null then rank() over (order by a.rating desc nulls last) end
  from public.clubs c
  join public.club_members m on m.club_id = c.id
  join public.athlete_profiles p on p.user_id = m.user_id
  left join public.athlete_ratings a on a.user_id = m.user_id
    and a.discipline = case when c.sport = 'both' then case when _discipline in ('run','bike') then _discipline else 'run' end else c.sport end
  where auth.uid() is not null and c.id = _club_id
    and (c.status = 'active' or exists (select 1 from public.club_members x where x.club_id = c.id and x.user_id = auth.uid()))
    and (m.user_id = auth.uid()
      or exists (select 1 from public.club_members x where x.club_id = c.id and x.user_id = auth.uid() and x.role in ('captain','vice'))
      or (public.athlete_visible(m.user_id) and coalesce((select s.show_in_rankings from public.athlete_settings s where s.user_id = m.user_id), true)))
  order by a.rating desc nulls last, p.username
  limit 300;
$$;

-- La bacheca: i membri sempre; gli altri solo se il club è «aperto». Mai i post nascosti (da un admin o da chi guarda) né quelli di chi è bloccato.
create or replace function public.club_board(_club_id uuid)
returns table (id uuid, author_id uuid, author_username text, author_role text, body text, pinned boolean, created_at timestamptz, can_delete boolean)
language sql stable security definer set search_path = public as $$
  select po.id,
    case when me.user_id is not null or public.athlete_visible(po.author_id) then po.author_id end,
    case when me.user_id is not null or public.athlete_visible(po.author_id) then a.username end,
    am.role, po.body, po.pinned, po.created_at,
    coalesce(po.author_id = auth.uid() or me.role = 'captain', false)
  from public.clubs c
  join public.club_posts po on po.club_id = c.id
  left join public.club_members me on me.club_id = c.id and me.user_id = auth.uid()
  left join public.athlete_profiles a on a.user_id = po.author_id
  left join public.club_members am on am.club_id = c.id and am.user_id = po.author_id
  where auth.uid() is not null and c.id = _club_id and c.status = 'active' and not po.hidden
    and (me.user_id is not null or c.entry_mode = 'open')
    and not exists (select 1 from public.content_hides h where h.user_id = auth.uid() and h.target_type = 'club_post' and h.target_id = po.id)
    and not exists (select 1 from public.athlete_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = po.author_id) or (b.blocker_id = po.author_id and b.blocked_id = auth.uid()))
  order by po.pinned desc, po.created_at desc
  limit 50;
$$;

-- Le richieste in attesa: le leggono capitano e vice.
create or replace function public.club_requests(_club_id uuid)
returns table (id uuid, user_id uuid, username text, league text, rating integer, races_done integer, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select q.id, q.user_id, p.username, a.league, a.rating, coalesce(g.events_completed, 0), q.created_at
  from public.club_join_requests q
  join public.clubs c on c.id = q.club_id
  join public.athlete_profiles p on p.user_id = q.user_id
  left join lateral (select r.league, r.rating from public.athlete_ratings r
    where r.user_id = q.user_id and (c.sport = 'both' or r.discipline = c.sport) order by (r.discipline = 'run') desc limit 1) a on true
  left join public.athlete_progression g on g.user_id = q.user_id
  where q.club_id = _club_id and q.status = 'pending'
    and exists (select 1 from public.club_members m where m.club_id = _club_id and m.user_id = auth.uid() and m.role in ('captain','vice'))
  order by q.created_at;
$$;

-- Chi apre un link di invito dopo l'accesso: di quale club si tratta. null se il codice non vale più.
create or replace function public.club_by_invite(_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'color', c.color, 'sport', c.sport,
    'city', (select ci.name from public.cities ci where ci.id = c.city_id),
    'members', (select count(*)::int from public.club_members m where m.club_id = c.id),
    'captain', (select pr.username from public.club_members m join public.athlete_profiles pr on pr.user_id = m.user_id
      where m.club_id = c.id and m.role = 'captain' and public.athlete_visible(m.user_id)),
    'my_club_id', (select m.club_id from public.club_members m where m.user_id = auth.uid()))
  from public.club_private p join public.clubs c on c.id = p.club_id
  where auth.uid() is not null and c.status = 'active' and p.invite_code = lower(btrim(coalesce(_code, '')));
$$;

-- ── 9. Pagina web pubblica: la legge anche chi non ha fatto l'accesso. Solo numeri del club, mai i nomi dei membri.
-- Con un codice di invito valido dice anche «invited», così la pagina può mostrare l'invito.
create or replace function public.public_club(_slug text, _code text default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug, 'color', c.color, 'sport', c.sport,
    'city', (select ci.name from public.cities ci where ci.id = c.city_id),
    'members', (select count(*)::int from public.club_members m where m.club_id = c.id),
    'min_members', (public.peaq_club_rules()->>'min_members')::int,
    'scores', (select jsonb_agg(jsonb_build_object('discipline', d.discipline, 'rank', s.rank, 'score', s.score, 'finishes', s.finishes) order by d.discipline desc)
      from (values ('run'), ('bike')) d(discipline)
      join lateral public.peaq_club_scores(d.discipline, c.city_id) s on s.club_id = c.id
      where c.sport in (d.discipline, 'both')),
    'invited', coalesce(_code is not null and exists (select 1 from public.club_private p where p.club_id = c.id and p.invite_code = lower(btrim(_code))), false))
  from public.clubs c
  where c.status = 'active' and c.slug = lower(btrim(coalesce(_slug, '')));
$$;

-- ── 10. Admin.
create or replace function public.admin_clubs()
returns table (club_id uuid, name text, slug text, city text, sport text, entry_mode text, status text, created_at timestamptz,
  captain_id uuid, captain_username text, members integer, score integer, rank bigint, open_reports integer, pending_requests integer)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select c.id, c.name, c.slug, ci.name, c.sport, c.entry_mode, c.status, c.created_at, cap.user_id, cp.username,
      (select count(*)::int from public.club_members m where m.club_id = c.id),
      s.score, s.rank,
      (select count(*)::int from public.content_reports r where r.status = 'open'
        and ((r.target_type = 'club' and r.target_id = c.id)
          or (r.target_type = 'club_post' and r.target_id in (select po.id from public.club_posts po where po.club_id = c.id)))),
      (select count(*)::int from public.club_join_requests q where q.club_id = c.id and q.status = 'pending')
    from public.clubs c
    left join public.cities ci on ci.id = c.city_id
    left join public.club_members cap on cap.club_id = c.id and cap.role = 'captain'
    left join public.athlete_profiles cp on cp.user_id = cap.user_id
    left join lateral (select x.score, x.rank from public.peaq_club_scores(case when c.sport = 'bike' then 'bike' else 'run' end, c.city_id) x where x.club_id = c.id) s on true
    order by c.created_at desc
    limit 500;
end $$;

create or replace function public.admin_club_detail(_club_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.clubs%rowtype;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  select * into c from public.clubs where id = _club_id;
  if c.id is null then return null; end if;
  return jsonb_build_object(
    'id', c.id, 'name', c.name, 'slug', c.slug, 'color', c.color, 'sport', c.sport, 'entry_mode', c.entry_mode, 'status', c.status,
    'city', (select ci.name from public.cities ci where ci.id = c.city_id), 'created_at', c.created_at,
    'created_by', (select p.username from public.athlete_profiles p where p.user_id = c.created_by),
    'instagram_url', c.instagram_url, 'strava_url', c.strava_url,
    'whatsapp_url', (select p.whatsapp_url from public.club_private p where p.club_id = c.id),
    'min_members', (public.peaq_club_rules()->>'min_members')::int, 'finish_points', (public.peaq_club_rules()->>'finish_points')::int,
    'pending_requests', (select count(*)::int from public.club_join_requests q where q.club_id = c.id and q.status = 'pending'),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'username', p.username, 'bib', p.bib_number, 'role', m.role, 'joined_at', m.joined_at,
        'run', (select a.rating from public.athlete_ratings a where a.user_id = m.user_id and a.discipline = 'run'),
        'bike', (select a.rating from public.athlete_ratings a where a.user_id = m.user_id and a.discipline = 'bike'))
        order by (m.role = 'captain') desc, (m.role = 'vice') desc, m.joined_at)
      from public.club_members m join public.athlete_profiles p on p.user_id = m.user_id where m.club_id = c.id), '[]'::jsonb),
    'scores', coalesce((select jsonb_agg(jsonb_build_object('discipline', d.discipline, 'best', s.best, 'finishes', s.finishes, 'score', s.score, 'rank', s.rank) order by d.discipline desc)
      from (values ('run'), ('bike')) d(discipline)
      join lateral public.peaq_club_scores(d.discipline, c.city_id) s on s.club_id = c.id
      where c.sport in (d.discipline, 'both')), '[]'::jsonb),
    'posts', coalesce((select jsonb_agg(jsonb_build_object('id', po.id, 'author', p.username, 'body', po.body, 'pinned', po.pinned, 'hidden', po.hidden, 'created_at', po.created_at,
        'open_reports', (select count(*)::int from public.content_reports r where r.target_type = 'club_post' and r.target_id = po.id and r.status = 'open'))
        order by po.created_at desc)
      from public.club_posts po left join public.athlete_profiles p on p.user_id = po.author_id where po.club_id = c.id), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'target_type', r.target_type, 'target_id', r.target_id, 'reason', r.reason, 'details', r.details,
        'status', r.status, 'created_at', r.created_at, 'reporter', p.username) order by (r.status = 'open') desc, r.created_at desc)
      from public.content_reports r left join public.athlete_profiles p on p.user_id = r.reporter_id
      where (r.target_type = 'club' and r.target_id = c.id)
        or (r.target_type = 'club_post' and r.target_id in (select po.id from public.club_posts po where po.club_id = c.id))), '[]'::jsonb));
end $$;

-- Sospendere (hidden), riaprire (active) o chiudere (closed) un club. Serve un motivo. Rating e XP dei membri non cambiano.
create or replace function public.admin_set_club_status(_club_id uuid, _status text, _reason text)
returns void language plpgsql security definer set search_path = public as $$
declare c public.clubs%rowtype; why text := btrim(coalesce(_reason, ''));
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if _status is null or _status not in ('active','hidden','closed') then raise exception 'invalid_status'; end if;
  if char_length(why) not between 3 and 300 then raise exception 'reason_required'; end if;
  select * into c from public.clubs where id = _club_id;
  if c.id is null then raise exception 'not_found'; end if;
  if c.status = _status then return; end if;
  update public.clubs set status = _status, updated_at = now() where id = _club_id;
  perform public.log_activity('club.status', 'club', _club_id::text, jsonb_build_object('name', c.name, 'status', _status, 'before', c.status, 'reason', why));
end $$;

create or replace function public.admin_rename_club(_club_id uuid, _name text, _reason text)
returns void language plpgsql security definer set search_path = public as $$
declare c public.clubs%rowtype; nm text := regexp_replace(btrim(coalesce(_name, '')), '\s+', ' ', 'g'); why text := btrim(coalesce(_reason, ''));
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if char_length(nm) not between 3 and 40 then raise exception 'invalid_name'; end if;
  if char_length(why) not between 3 and 300 then raise exception 'reason_required'; end if;
  select * into c from public.clubs where id = _club_id;
  if c.id is null then raise exception 'not_found'; end if;
  begin
    update public.clubs set name = nm, updated_at = now() where id = _club_id;
  exception when unique_violation then raise exception 'name_taken';
  end;
  perform public.log_activity('club.rename', 'club', _club_id::text, jsonb_build_object('name', nm, 'before', c.name, 'reason', why));
end $$;

create or replace function public.admin_set_club_captain(_club_id uuid, _user_id uuid, _reason text)
returns void language plpgsql security definer set search_path = public as $$
declare why text := btrim(coalesce(_reason, '')); before uuid;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if char_length(why) not between 3 and 300 then raise exception 'reason_required'; end if;
  if not exists (select 1 from public.club_members m where m.club_id = _club_id and m.user_id = _user_id) then raise exception 'not_member'; end if;
  select m.user_id into before from public.club_members m where m.club_id = _club_id and m.role = 'captain';
  if before = _user_id then return; end if;
  update public.club_members set role = 'member' where club_id = _club_id and role = 'captain';
  update public.club_members set role = 'captain' where club_id = _club_id and user_id = _user_id;
  perform public.log_activity('club.captain_admin', 'club', _club_id::text, jsonb_build_object('user', _user_id, 'before', before, 'reason', why));
end $$;

-- Nascondere a tutti (o rimettere) un post della bacheca.
create or replace function public.admin_set_club_post_hidden(_post_id uuid, _hidden boolean, _reason text)
returns void language plpgsql security definer set search_path = public as $$
declare cid uuid; why text := btrim(coalesce(_reason, ''));
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if char_length(why) not between 3 and 300 then raise exception 'reason_required'; end if;
  update public.club_posts set hidden = coalesce(_hidden, true), pinned = pinned and not coalesce(_hidden, true) where id = _post_id returning club_id into cid;
  if cid is null then raise exception 'not_found'; end if;
  perform public.log_activity(case when coalesce(_hidden, true) then 'club.post_hide' else 'club.post_show' end, 'club', cid::text, jsonb_build_object('post', _post_id, 'reason', why));
end $$;

-- Segnalazioni di club e post: gestita, archiviata, riaperta.
create or replace function public.admin_review_content_report(_id uuid, _status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if _status is null or _status not in ('reviewed','dismissed','open') then raise exception 'invalid_status'; end if;
  begin
    update public.content_reports r set status = _status, reviewed_by = auth.uid(), reviewed_at = now() where r.id = _id;
    if not found then raise exception 'not_found'; end if;
  exception when unique_violation then raise exception 'already_open';
  end;
  perform public.log_activity('content_report.' || _status, 'content_report', _id::text);
end $$;

-- ── 11. Permessi: tutto solo per chi ha fatto l'accesso, tranne la pagina web pubblica.
revoke execute on function
  public.create_club(text, text, text, text, text, text, text, text), public.update_club(uuid, text, text, text, text, text, text, text),
  public.reset_club_invite(), public.join_club(uuid, text), public.cancel_club_request(uuid), public.decide_club_request(uuid, boolean),
  public.leave_club(), public.set_club_role(uuid, text), public.transfer_club_captain(uuid), public.remove_club_member(uuid),
  public.post_to_club(text, boolean), public.set_club_post_pinned(uuid, boolean), public.delete_club_post(uuid),
  public.report_club_content(text, uuid, text, text), public.hide_club_content(text, uuid, boolean), public.my_hidden_clubs(),
  public.my_club(), public.club_ranking(text, text), public.club_detail(uuid, text), public.club_member_ranking(uuid, text),
  public.club_board(uuid), public.club_requests(uuid), public.club_by_invite(text),
  public.admin_clubs(), public.admin_club_detail(uuid), public.admin_set_club_status(uuid, text, text), public.admin_rename_club(uuid, text, text),
  public.admin_set_club_captain(uuid, uuid, text), public.admin_set_club_post_hidden(uuid, boolean, text), public.admin_review_content_report(uuid, text)
  from public, anon;
grant execute on function
  public.create_club(text, text, text, text, text, text, text, text), public.update_club(uuid, text, text, text, text, text, text, text),
  public.reset_club_invite(), public.join_club(uuid, text), public.cancel_club_request(uuid), public.decide_club_request(uuid, boolean),
  public.leave_club(), public.set_club_role(uuid, text), public.transfer_club_captain(uuid), public.remove_club_member(uuid),
  public.post_to_club(text, boolean), public.set_club_post_pinned(uuid, boolean), public.delete_club_post(uuid),
  public.report_club_content(text, uuid, text, text), public.hide_club_content(text, uuid, boolean), public.my_hidden_clubs(),
  public.my_club(), public.club_ranking(text, text), public.club_detail(uuid, text), public.club_member_ranking(uuid, text),
  public.club_board(uuid), public.club_requests(uuid), public.club_by_invite(text),
  public.admin_clubs(), public.admin_club_detail(uuid), public.admin_set_club_status(uuid, text, text), public.admin_rename_club(uuid, text, text),
  public.admin_set_club_captain(uuid, uuid, text), public.admin_set_club_post_hidden(uuid, boolean, text), public.admin_review_content_report(uuid, text)
  to authenticated;
revoke execute on function public.public_club(text, text) from public;
grant execute on function public.public_club(text, text) to anon, authenticated;

commit;
