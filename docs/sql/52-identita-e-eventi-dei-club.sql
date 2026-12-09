-- PEAQ Race · blocco 52 · identità e «Eventi» dei club (decisione di Giovanni del 9 dicembre 2026).
-- Prova: docs/sql/prove/52-prova-a-secco.sql.
-- Ogni club può avere una descrizione breve, un sito web e un'immagine di copertina, e la pagina del club ha una scheda
-- «Eventi» con le uscite in programma e le ultime passate, che vede anche chi non è membro (senza ritrovo e senza chi
-- partecipa). Le uscite restano riservate ai membri e non contano per il rating: le funzioni del blocco 26 non cambiano.
--
-- Cosa cambia, un punto per cosa:
--  A. Tre colonne nuove, facoltative, su public.clubs (vuote = il club resta com'è oggi):
--     · description  descrizione breve, da 1 a 300 caratteri;
--     · website_url  sito web: solo https, al massimo 200 caratteri, un nome di dominio (niente indirizzi numerici, porte,
--                    nome utente, «?» o «#»), controllato da peaq_club_website_ok;
--     · cover_path   il percorso dell'immagine di copertina nella cartella «club-logos» (la stessa del logo).
--     La tabella dà ai client solo la lettura, come prima: si scrive con le funzioni qui sotto.
--  B. peaq_club_website_ok(indirizzo): funzione interna senza segreti, usata dal vincolo della colonna e da
--     save_club_identity. È nuova: peaq_club_link_ok (blocco 22) non cambia.
--  C. save_club_identity(_club_id, _description, _website): solo il capitano di un club attivo salva descrizione e sito
--     (vuoto = toglie). La descrizione passa dal filtro delle parole vietate (blocco 49) solo se è nuova o cambiata:
--     «blocked_word». Registro attività: «club.identity_save». È nuova: create_club e update_club non cambiano firma né
--     corpo. Errori: not_authenticated, account_suspended, club_not_found, forbidden, invalid_description, blocked_word,
--     invalid_link.
--  D. Copertina. Il file sta nella stessa cartella di storage del logo («club-logos», blocco 39 e 43), nella cartella col
--     numero del club: valgono le stesse regole, che NON cambiano (carica chi è capitano o vice di quel club; JPG, PNG o
--     WebP fino a 1 MB; lettura pubblica; cancellano capitano, vice e admin). Il nome del file comincia con «cover-»,
--     così non si confonde con il logo.
--     · set_club_cover(_club_id, _path): solo il capitano indica la copertina (`null` la toglie). Controlla che il file
--       sia in quella cartella e che esista. Registro: «club.cover_set» / «club.cover_remove». Errori: not_authenticated,
--       account_suspended, club_not_found, forbidden, invalid_cover, cover_not_found.
--     · admin_remove_club_cover(_club_id, _reason): un admin la toglie, con un motivo (da 3 a 300 caratteri), anche a un
--       club sospeso o chiuso. Registro: «club.cover_remove» con «by_admin».
--  E. Letture: tre funzioni esistenti ricopiate intere dalla loro ultima versione, con solo chiavi nuove nel risultato
--     (restituiscono jsonb: la firma non cambia, e chi non conosce le chiavi nuove le ignora):
--     · club_detail        (blocco 43)  + description, website_url, cover_path (solo per un club attivo);
--     · public_club        (blocco 22)  + description, website_url, cover_path, instagram_url, strava_url. Mai il link
--                                         WhatsApp (è in club_private e resta solo per i membri), mai i nomi dei membri;
--     · admin_club_detail  (blocco 48)  + description, website_url, cover_path.
--  F. club_events(_club_id): funzione nuova per la scheda «Eventi». La legge chi ha fatto l'accesso, per un club attivo
--     (la stessa visibilità della pagina del club, club_detail). Restituisce «upcoming» (le uscite da adesso in poi,
--     comprese quelle cominciate da meno di 3 ore, al massimo 20, come club_outing_list) e «past» (le ultime 10 passate),
--     annullate comprese con il loro stato. Chi NON è membro riceve titolo, data e ora, sport, dettagli, percorso e
--     stato; il ritrovo, quanti partecipano e «ci sono» restano vuoti. La pagina di un'uscita (club_outing_detail) e
--     «ci sono» (set_outing_going) restano solo per i membri, come nel blocco 26.
--
-- Compatibilità con il sito pubblicato (main): il sito di main non ha i club e non chiama nessuna di queste funzioni.
-- Nessuna firma cambia, nessuna funzione viene tolta, nessun permesso esistente cambia. La gara pilota non è toccata:
-- niente qui scrive su gare, iscrizioni, risultati o rating.
-- Si può rieseguire (add column if not exists, create or replace, vincoli tolti e rimessi, permessi). Tutto o niente.
begin;

-- ══ B. Il controllo del sito web. Solo https, un nome di dominio con almeno un punto, un percorso facoltativo di
-- caratteri semplici. Niente «@», porte, «?» o «#».
create or replace function public.peaq_club_website_ok(_url text)
returns boolean language sql immutable set search_path = public as $$
  select _url is null or (char_length(_url) <= 200
    and _url ~ '^https://([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z][A-Za-z0-9-]{0,22}[A-Za-z0-9](/[A-Za-z0-9_.~%+/-]*)?$');
$$;
revoke execute on function public.peaq_club_website_ok(text) from public, anon;
grant execute on function public.peaq_club_website_ok(text) to authenticated;

-- ══ A. Le colonne e i loro vincoli.
alter table public.clubs add column if not exists description text;
alter table public.clubs add column if not exists website_url text;
alter table public.clubs add column if not exists cover_path text;
alter table public.clubs drop constraint if exists clubs_description_check;
alter table public.clubs add constraint clubs_description_check check (description is null or char_length(description) between 1 and 300);
alter table public.clubs drop constraint if exists clubs_website_url_check;
alter table public.clubs add constraint clubs_website_url_check check (public.peaq_club_website_ok(website_url));
alter table public.clubs drop constraint if exists clubs_cover_path_check;
alter table public.clubs add constraint clubs_cover_path_check check (cover_path is null or char_length(cover_path) <= 200);
comment on column public.clubs.description is 'Descrizione breve del club (fino a 300 caratteri), scritta dal capitano con save_club_identity (blocco 52)';
comment on column public.clubs.website_url is 'Sito web del club: solo https (peaq_club_website_ok, blocco 52)';
comment on column public.clubs.cover_path is 'Immagine di copertina: percorso nella cartella «club-logos», file «cover-…» (blocco 52)';

-- ══ C. Descrizione e sito: solo il capitano. La descrizione si salva su una riga sola (spazi e a capo diventano uno spazio).
create or replace function public.save_club_identity(_club_id uuid, _description text, _website text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); k public.clubs%rowtype;
  ds text := nullif(regexp_replace(btrim(coalesce(_description, '')), '\s+', ' ', 'g'), '');
  ws text := nullif(btrim(coalesce(_website, '')), '');
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if public.peaq_suspended(uid) then raise exception 'account_suspended'; end if;
  select * into k from public.clubs where id = _club_id and status = 'active';
  if k.id is null then raise exception 'club_not_found'; end if;
  if public.peaq_club_role(_club_id, uid) is distinct from 'captain' then raise exception 'forbidden'; end if;
  if ds is not null and char_length(ds) > 300 then raise exception 'invalid_description'; end if;
  -- Blocco 49: una descrizione nuova o cambiata non può contenere una parola dell'elenco; quella di prima resta.
  if ds is not null and ds is distinct from k.description and public.peaq_text_blocked(ds) then raise exception 'blocked_word'; end if;
  if not public.peaq_club_website_ok(ws) then raise exception 'invalid_link'; end if;
  if k.description is not distinct from ds and k.website_url is not distinct from ws then return; end if;
  update public.clubs set description = ds, website_url = ws, updated_at = now() where id = _club_id;
  perform public.log_activity('club.identity_save', 'club', _club_id::text, jsonb_build_object('name', k.name,
    'description', ds, 'website', ws, 'before_description', k.description, 'before_website', k.website_url));
end $$;
revoke execute on function public.save_club_identity(uuid, text, text) from public, anon;
grant execute on function public.save_club_identity(uuid, text, text) to authenticated;

-- ══ D1. La copertina: solo il capitano. Stesso schema di set_club_logo (blocco 43), con il nome del file «cover-…».
create or replace function public.set_club_cover(_club_id uuid, _path text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); k public.clubs%rowtype; p text := nullif(btrim(coalesce(_path, '')), '');
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if public.peaq_suspended(uid) then raise exception 'account_suspended'; end if;
  select * into k from public.clubs where id = _club_id and status = 'active';
  if k.id is null then raise exception 'club_not_found'; end if;
  if public.peaq_club_role(_club_id, uid) is distinct from 'captain' then raise exception 'forbidden'; end if;
  if p is not null then
    if p !~ ('^' || _club_id::text || '/cover-[A-Za-z0-9]{1,50}\.(jpg|png|webp)$') then raise exception 'invalid_cover'; end if;
    if not exists (select 1 from storage.objects ob where ob.bucket_id = 'club-logos' and ob.name = p) then raise exception 'cover_not_found'; end if;
  end if;
  if k.cover_path is not distinct from p then return; end if;
  update public.clubs set cover_path = p, updated_at = now() where id = _club_id;
  perform public.log_activity(case when p is null then 'club.cover_remove' else 'club.cover_set' end, 'club', _club_id::text,
    jsonb_build_object('name', k.name, 'path', p, 'before', k.cover_path));
end $$;
revoke execute on function public.set_club_cover(uuid, text) from public, anon;
grant execute on function public.set_club_cover(uuid, text) to authenticated;

-- ══ D2. L'admin toglie una copertina (anche a un club sospeso o chiuso), con un motivo. Come admin_remove_club_logo (blocco 39).
create or replace function public.admin_remove_club_cover(_club_id uuid, _reason text)
returns void language plpgsql security definer set search_path = public as $$
declare k public.clubs%rowtype; why text := btrim(coalesce(_reason, ''));
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if char_length(why) not between 3 and 300 then raise exception 'reason_required'; end if;
  select * into k from public.clubs where id = _club_id;
  if k.id is null then raise exception 'not_found'; end if;
  if k.cover_path is null then return; end if;
  update public.clubs set cover_path = null, updated_at = now() where id = _club_id;
  perform public.log_activity('club.cover_remove', 'club', _club_id::text, jsonb_build_object('name', k.name, 'before', k.cover_path, 'reason', why, 'by_admin', true));
end $$;
revoke execute on function public.admin_remove_club_cover(uuid, text) from public, anon;
grant execute on function public.admin_remove_club_cover(uuid, text) to authenticated;

-- ══ E1. La pagina di un club. Ultima versione: blocco 43. Cambiano solo le tre chiavi nuove in fondo (club attivo).
create or replace function public.club_detail(_club_id uuid, _discipline text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); c public.clubs%rowtype; p public.club_private%rowtype; my_role text; d text; rules jsonb := public.peaq_club_rules();
  mine jsonb; total integer; above jsonb; runner_up integer; manage boolean; my_rating integer; my_rated integer;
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
  select a.rating, a.rated_races into my_rating, my_rated from public.athlete_ratings a where a.user_id = uid and a.discipline = d;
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
    -- Blocco 43: solo con una gara che ha mosso il rating, e contato tra i membri che contano per il punteggio.
    'my_place', case when my_role is not null and my_rating is not null and coalesce(my_rated, 0) > 0 then 1 + (select count(*) from public.club_members m
      join public.athlete_ratings a on a.user_id = m.user_id and a.discipline = d where m.club_id = c.id and a.rated_races > 0 and a.rating > my_rating) end,
    'board_open', my_role is not null or c.entry_mode = 'open',
    'instagram_url', c.instagram_url, 'strava_url', c.strava_url,
    'whatsapp_url', case when my_role is not null then p.whatsapp_url end,
    'invite_code', case when manage then p.invite_code end,
    'pending_requests', case when manage then (select count(*)::int from public.club_join_requests q where q.club_id = c.id and q.status = 'pending') end)
  -- Blocco 52: descrizione, sito e copertina (vuoti se il club non li ha).
  || jsonb_build_object('description', c.description, 'website_url', c.website_url, 'cover_path', c.cover_path);
end $$;
revoke execute on function public.club_detail(uuid, text) from public, anon;
grant execute on function public.club_detail(uuid, text) to authenticated;

-- ══ E2. Pagina web pubblica: la legge anche chi non ha fatto l'accesso. Ultima versione: blocco 22. Cambiano solo le
-- cinque chiavi nuove in fondo. Il link WhatsApp non c'è (gruppo privato); mai i nomi dei membri.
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
    'invited', coalesce(_code is not null and exists (select 1 from public.club_private p where p.club_id = c.id and p.invite_code = lower(btrim(_code))), false),
    -- Blocco 52.
    'description', c.description, 'website_url', c.website_url, 'cover_path', c.cover_path,
    'instagram_url', c.instagram_url, 'strava_url', c.strava_url)
  from public.clubs c
  where c.status = 'active' and c.slug = lower(btrim(coalesce(_slug, '')));
$$;
revoke execute on function public.public_club(text, text) from public;
grant execute on function public.public_club(text, text) to anon, authenticated;

-- ══ E3. Pannello: scheda di un club. Ultima versione: blocco 48. Cambiano solo le tre chiavi nuove dopo «logo_path».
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
    -- Blocco 48 (C): il percorso del logo nella cartella «club-logos» (vuoto senza logo), anche per un club sospeso o chiuso.
    'logo_path', c.logo_path,
    -- Blocco 52: descrizione, sito e copertina, anche per un club sospeso o chiuso.
    'description', c.description, 'website_url', c.website_url, 'cover_path', c.cover_path,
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
revoke execute on function public.admin_club_detail(uuid) from public, anon;
grant execute on function public.admin_club_detail(uuid) to authenticated;

-- ══ F. La scheda «Eventi» della pagina del club: le uscite in programma e le ultime 10 passate. null se chi chiama non
-- ha fatto l'accesso o il club non è attivo. Chi non è membro non riceve il ritrovo, né quanti partecipano, né «ci sono».
create or replace function public.club_events(_club_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); k public.clubs%rowtype; ruolo text; socio boolean; prossime jsonb; passate jsonb;
begin
  if uid is null then return null; end if;
  select * into k from public.clubs where id = _club_id and status = 'active';
  if k.id is null then return null; end if;
  ruolo := public.peaq_club_role(k.id, uid);
  socio := ruolo is not null;
  with ev as (
    (select o.id, o.title, o.starts_at, o.meeting_point, o.details, o.sport, o.route_url, o.status, 'upcoming'::text as kind
       from public.club_outings o where o.club_id = k.id and o.starts_at > now() - interval '3 hours' order by o.starts_at, o.id limit 20)
    union all
    (select o.id, o.title, o.starts_at, o.meeting_point, o.details, o.sport, o.route_url, o.status, 'past'::text as kind
       from public.club_outings o where o.club_id = k.id and o.starts_at <= now() - interval '3 hours' order by o.starts_at desc, o.id limit 10)
  ), righe as (
    select ev.kind, ev.starts_at, ev.id, jsonb_build_object(
      'id', ev.id, 'title', ev.title, 'starts_at', ev.starts_at, 'details', ev.details, 'sport', ev.sport, 'route_url', ev.route_url, 'status', ev.status,
      'meeting_point', case when socio then ev.meeting_point end,
      'going', case when socio then (select count(*)::int from public.club_outing_participants pa
        join public.club_members x on x.club_id = k.id and x.user_id = pa.user_id where pa.outing_id = ev.id) end,
      'me_going', socio and exists (select 1 from public.club_outing_participants pa where pa.outing_id = ev.id and pa.user_id = uid),
      'can_manage', coalesce(ruolo in ('captain','vice'), false) and ev.status = 'scheduled' and ev.starts_at > now()) as riga
    from ev
  )
  select coalesce(jsonb_agg(righe.riga order by righe.starts_at, righe.id) filter (where righe.kind = 'upcoming'), '[]'::jsonb),
    coalesce(jsonb_agg(righe.riga order by righe.starts_at desc, righe.id) filter (where righe.kind = 'past'), '[]'::jsonb)
  into prossime, passate
  from righe;
  return jsonb_build_object('member', socio, 'can_create', coalesce(ruolo in ('captain','vice'), false), 'upcoming', prossime, 'past', passate);
end $$;
revoke execute on function public.club_events(uuid) from public, anon;
grant execute on function public.club_events(uuid) to authenticated;

commit;
