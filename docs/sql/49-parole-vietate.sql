-- PEAQ Race · blocco 49 · parole vietate (9 dicembre 2026, decisione di Giovanni per la regola 1.2 delle linee guida di
-- Apple: un modo per fermare i contenuti offensivi PRIMA che vengano pubblicati). Prova: docs/sql/prove/49-prova-a-secco.sql.
-- Un elenco di parole (insulti, bestemmie, offese discriminatorie, in italiano e in inglese) che il pannello può allungare
-- o accorciare. Un testo scritto da un atleta che contiene una di quelle parole viene rifiutato con «blocked_word» prima
-- di essere scritto. Le firme e le colonne delle funzioni non cambiano: c'è solo un codice di errore in più. Del sito
-- pubblicato da main solo save_personal_info è chiamata (controllato su origin/main): con una parola dell'elenco nel
-- nome utente il sito vecchio mostra il suo errore generico. La gara pilota non cambia: niente qui scrive su gare o
-- iscrizioni, e la prova controlla che resti pubblicata, con le conferme chiuse, com'è.
--
-- Cosa cambia, un punto per cosa:
--  A. Tabella nuova public.blocked_words: la parola in minuscolo (chiave), quando è stata aggiunta e da chi (vuoto per
--     l'elenco di base). RLS accesa, nessuna regola di lettura e nessun permesso ai client: si legge e si scrive solo
--     dalle funzioni qui sotto.
--  B. Due funzioni interne, non chiamabili dai client:
--     · peaq_text_fold(testo): il testo in minuscolo e senza accenti (con «translate», come nel blocco 22: nessuna
--       estensione nuova);
--     · peaq_text_blocked(testo): vero se il testo contiene una parola dell'elenco come PAROLA INTERA, senza distinguere
--       maiuscole, minuscole e accenti. «Parola intera» = prima e dopo non c'è una lettera (a–z): spazi, punteggiatura,
--       numeri, trattini e l'inizio o la fine del testo fanno da confine. Quindi «stronzo», «Stronzo!», «stronzo99» e
--       «stronzo_99» sono fermati; «puttanesca», «Cazzola» e «Scunthorpe», che contengono una parola dell'elenco solo
--       come pezzo, no. Nessuna espressione regolare costruita con le parole dell'elenco: una parola con un punto o una
--       parentesi non può rompere il controllo.
--  C. Il controllo, con «blocked_word» prima di scrivere, nelle funzioni con cui un atleta pubblica un testo che altri
--     leggono. Ognuna è copiata intera dalla sua ultima versione, con il solo controllo in più:
--       · lobby_send            (blocco 21)  messaggio nella chat della lobby;
--       · post_to_club          (blocco 22)  post in bacheca;
--       · create_club           (blocco 43)  nome del club;
--       · update_club           (blocco 43)  nome del club, solo se cambia;
--       · create_club_outing    (blocco 43)  titolo, ritrovo e dettagli dell'uscita;
--       · update_club_outing    (blocco 43)  titolo, ritrovo e dettagli, solo quelli che cambiano;
--       · save_personal_info    (blocco 43)  nome utente, solo se è nuovo o cambia.
--     Il filtro guarda solo i testi nuovi o cambiati: un nome utente, un nome di club o un'uscita scritti prima restano
--     come sono, e salvare di nuovo gli altri campi (città, colore, orario) non viene fermato. Per quelli c'è il pannello
--     (Segnalazioni, «Rinomina» del club, «Nascondi»).
--     NON filtrati, perché li scrive un admin dal pannello: annunci della lobby (admin_lobby_announce), messaggi agli
--     iscritti (admin_notify_event), nome di un club cambiato da un admin (admin_rename_club), testi delle gare.
--     NON filtrati perché li legge solo il team: dettagli delle segnalazioni, nome e cognome, contatto di emergenza,
--     richiesta della tessera. I club non hanno una descrizione (solo il nome e tre link controllati).
--  D. Pannello, solo admin (has_role), con il registro attività («blocked_word.add», «blocked_word.remove»):
--     · admin_blocked_words(): l'elenco in ordine alfabetico, con quando e chi;
--     · admin_add_blocked_word(parola): toglie gli spazi intorno e le maiuscole; rifiuta con «invalid_word» una parola
--       di meno di 3 caratteri, di più di 40 o con uno spazio dentro; se c'è già non fa niente (risponde false);
--     · admin_remove_blocked_word(parola): la toglie (false se non c'era).
--  E. Elenco di base: 47 parole, inserite con «on conflict do nothing». Attenzione: rieseguendo lo script, le parole
--     di base che un admin ha tolto dal pannello tornano nell'elenco.
--     Dentro per decisione di Giovanni (9 dicembre), anche se sono pure parole normali, nomi di luogo o cognomi:
--     «negro» (cognome diffuso in Veneto), «troia» (città), «figa», «culo», «finocchio». Chi ha quel cognome nel nome
--     utente o scrive «finocchio» in un post viene fermato: un admin le può togliere dal pannello.
--     Lasciate fuori, perché in inglese sono anche parole normali o nomi: «dick», «cock», «ass». Un admin le può aggiungere.
--
-- Limiti da sapere: il filtro ferma la parola scritta intera e giusta; non ferma le varianti («str0nzo», «s t r o n z o»,
-- «stronzone»), che si aggiungono una per una dal pannello, né le bestemmie scritte in due parole («porco dio»): nell'elenco
-- ci sono le forme attaccate, perché una voce dell'elenco non può contenere spazi. username_available (schema di Luca) non
-- cambia: un nome utente con una parola dell'elenco risulta «disponibile» e viene rifiutato al salvataggio.
--
-- Si può rieseguire (create table if not exists, create or replace, permessi, on conflict do nothing). Tutto o niente.
begin;

-- ══ A. La tabella. Nessun client la legge o la scrive: RLS accesa senza regole, permessi tolti.
create table if not exists public.blocked_words (
  word text primary key check (word = lower(word) and char_length(word) between 3 and 40 and word !~ '\s'),
  created_at timestamptz not null default now(),
  created_by uuid
);
comment on table public.blocked_words is 'Parole vietate (blocco 49): un testo di un atleta che ne contiene una, come parola intera, è rifiutato con «blocked_word». Si legge e si scrive solo dalle funzioni del blocco 49';
comment on column public.blocked_words.word is 'la parola in minuscolo, senza spazi; il confronto ignora maiuscole e accenti';
comment on column public.blocked_words.created_by is 'l''admin che l''ha aggiunta; vuoto per l''elenco di base';
alter table public.blocked_words enable row level security;
revoke all on table public.blocked_words from public, anon, authenticated;
grant all on table public.blocked_words to service_role;

-- ══ B. Interne. Minuscole e senza accenti: le lettere accentate di italiano, inglese, francese, spagnolo e tedesco,
-- anche maiuscole (se «lower» non le abbassa, le abbassa «translate»).
create or replace function public.peaq_text_fold(_text text)
returns text language sql immutable set search_path = public as $$
  select translate(lower(coalesce(_text, '')),
    'àáâãäåèéêëìíîïòóôõöùúûüçñÀÁÂÃÄÅÈÉÊËÌÍÎÏÒÓÔÕÖÙÚÛÜÇÑ',
    'aaaaaaeeeeiiiiooooouuuucnaaaaaaeeeeiiiiooooouuuucn');
$$;
revoke execute on function public.peaq_text_fold(text) from public, anon, authenticated;

-- Vero se il testo contiene una parola dell'elenco come parola intera. Per ogni parola che compare nel testo si guardano
-- tutti i punti in cui può cominciare: vale quello in cui il carattere prima e quello dopo non sono lettere (uno spazio
-- messo in testa e in coda fa da inizio e fine del testo). Niente espressioni regolari.
create or replace function public.peaq_text_blocked(_text text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from (select public.peaq_text_fold(_text) as t) s
    cross join public.blocked_words b
    cross join lateral (select public.peaq_text_fold(b.word) as w) f
    cross join lateral generate_series(1,
      case when position(f.w in s.t) > 0 then char_length(s.t) - char_length(f.w) + 1 else 0 end) as g(i)
    where substr(s.t, g.i, char_length(f.w)) = f.w
      and position(substr(' ' || s.t, g.i, 1) in 'abcdefghijklmnopqrstuvwxyz') = 0
      and position(substr(s.t || ' ', g.i + char_length(f.w), 1) in 'abcdefghijklmnopqrstuvwxyz') = 0
  );
$$;
revoke execute on function public.peaq_text_blocked(text) from public, anon, authenticated;

-- ══ C1. Chat della lobby. Ultima versione: blocco 21 (i permessi erano nell'elenco in fondo a quel blocco: qui sono
-- ripetuti per questa funzione). Cambia solo il controllo nuovo dopo quello della lunghezza.
-- Errori: not_authenticated, not_found, not_registered, closed, empty, too_long, blocked_word (nuovo), private_profile,
-- too_fast (e account_suspended dal trigger del blocco 31).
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
  -- Blocco 49: una parola dell'elenco ferma il messaggio prima che sia scritto.
  if public.peaq_text_blocked(txt) then raise exception 'blocked_word'; end if;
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
revoke execute on function public.lobby_send(uuid, text) from public, anon;
grant execute on function public.lobby_send(uuid, text) to authenticated;

-- ══ C2. Bacheca del club. Ultima versione: blocco 22 (permessi nell'elenco in fondo a quel blocco, ripetuti qui).
-- Cambia solo il controllo nuovo dopo quello della lunghezza. Errori: not_authenticated, forbidden, club_not_active,
-- invalid_body, blocked_word (nuovo) (e account_suspended dal trigger del blocco 31).
create or replace function public.post_to_club(_body text, _pinned boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); m public.club_members%rowtype; b text := btrim(coalesce(_body, '')); pid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into m from public.club_members where user_id = uid;
  if m.club_id is null or m.role not in ('captain','vice') then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.clubs c where c.id = m.club_id and c.status = 'active') then raise exception 'club_not_active'; end if;
  if char_length(b) not between 1 and 500 then raise exception 'invalid_body'; end if;
  -- Blocco 49: una parola dell'elenco ferma il post prima che sia scritto (e prima di togliere il fissato di prima).
  if public.peaq_text_blocked(b) then raise exception 'blocked_word'; end if;
  if coalesce(_pinned, false) then update public.club_posts set pinned = false where club_id = m.club_id and pinned; end if;
  insert into public.club_posts (club_id, author_id, body, pinned) values (m.club_id, uid, b, coalesce(_pinned, false)) returning id into pid;
  perform public.log_activity('club.post', 'club', m.club_id::text, jsonb_build_object('post', pid, 'pinned', coalesce(_pinned, false)));
  return pid;
end $$;
revoke execute on function public.post_to_club(text, boolean) from public, anon;
grant execute on function public.post_to_club(text, boolean) to authenticated;

-- ══ C3. Creare un club. Ultima versione: blocco 43. Cambia solo il controllo nuovo dopo quello della lunghezza del nome.
-- Errori: not_authenticated, account_suspended, incomplete_profile, invalid_name, blocked_word (nuovo), invalid_city,
-- invalid_sport, invalid_entry, invalid_color, invalid_link, stage_too_low, already_in_club, name_taken.
create or replace function public.create_club(_name text, _city_id text, _sport text, _entry_mode text, _color text,
  _whatsapp text default null, _instagram text default null, _strava text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); nm text := regexp_replace(btrim(coalesce(_name, '')), '\s+', ' ', 'g');
  wa text := nullif(btrim(coalesce(_whatsapp, '')), ''); ig text := nullif(btrim(coalesce(_instagram, '')), ''); st text := nullif(btrim(coalesce(_strava, '')), '');
  cid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if public.peaq_suspended(uid) then raise exception 'account_suspended'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid and onboarding_completed_at is not null) then raise exception 'incomplete_profile'; end if;
  if char_length(nm) not between 3 and 40 then raise exception 'invalid_name'; end if;
  -- Blocco 49: il nome del club non può contenere una parola dell'elenco.
  if public.peaq_text_blocked(nm) then raise exception 'blocked_word'; end if;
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
revoke execute on function public.create_club(text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.create_club(text, text, text, text, text, text, text, text) to authenticated;

-- ══ C4. Modificare un club. Ultima versione: blocco 43. Cambia solo il controllo nuovo dopo quello della lunghezza del
-- nome: vale quando il nome cambia (un nome scritto prima resta, e si possono salvare gli altri campi).
-- Errori: not_authenticated, account_suspended, club_not_found, forbidden, invalid_name, blocked_word (nuovo),
-- invalid_city, invalid_entry, invalid_color, invalid_link, name_taken.
create or replace function public.update_club(_club_id uuid, _name text, _city_id text, _entry_mode text, _color text,
  _whatsapp text default null, _instagram text default null, _strava text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c public.clubs%rowtype; nm text := regexp_replace(btrim(coalesce(_name, '')), '\s+', ' ', 'g');
  wa text := nullif(btrim(coalesce(_whatsapp, '')), ''); ig text := nullif(btrim(coalesce(_instagram, '')), ''); st text := nullif(btrim(coalesce(_strava, '')), '');
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if public.peaq_suspended(uid) then raise exception 'account_suspended'; end if;
  select * into c from public.clubs where id = _club_id and status = 'active';
  if c.id is null then raise exception 'club_not_found'; end if;
  if public.peaq_club_role(_club_id, uid) is distinct from 'captain' then raise exception 'forbidden'; end if;
  if char_length(nm) not between 3 and 40 then raise exception 'invalid_name'; end if;
  -- Blocco 49: un nome nuovo non può contenere una parola dell'elenco.
  if lower(nm) <> lower(c.name) and public.peaq_text_blocked(nm) then raise exception 'blocked_word'; end if;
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
revoke execute on function public.update_club(uuid, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.update_club(uuid, text, text, text, text, text, text, text) to authenticated;

-- ══ C5. Creare un'uscita di club. Ultima versione: blocco 43. Cambia solo il controllo nuovo dopo quello dei campi
-- (titolo, ritrovo e dettagli insieme). Errori: not_authenticated, account_suspended, forbidden, club_not_active,
-- invalid_title, invalid_time, invalid_place, invalid_details, invalid_route, blocked_word (nuovo), invalid_sport, too_many.
create or replace function public.create_club_outing(_title text, _starts_at timestamptz, _meeting_point text,
  _details text default null, _sport text default null, _route_url text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); m public.club_members%rowtype; c public.clubs%rowtype; new_id uuid;
  ti text := regexp_replace(btrim(coalesce(_title, '')), '\s+', ' ', 'g'); mp text := regexp_replace(btrim(coalesce(_meeting_point, '')), '\s+', ' ', 'g');
  de text := nullif(btrim(coalesce(_details, '')), ''); ro text := nullif(btrim(coalesce(_route_url, '')), ''); sp text; err text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if public.peaq_suspended(uid) then raise exception 'account_suspended'; end if;
  select * into m from public.club_members where user_id = uid;
  if m.club_id is null or m.role not in ('captain','vice') then raise exception 'forbidden'; end if;
  select * into c from public.clubs where id = m.club_id;
  if c.status <> 'active' then raise exception 'club_not_active'; end if;
  err := public.peaq_outing_check(ti, _starts_at, mp, de, ro);
  if err is not null then raise exception '%', err; end if;
  -- Blocco 49: titolo, ritrovo e dettagli non possono contenere una parola dell'elenco.
  if public.peaq_text_blocked(concat_ws(' · ', ti, mp, de)) then raise exception 'blocked_word'; end if;
  sp := coalesce(nullif(btrim(coalesce(_sport, '')), ''), case when c.sport = 'both' then 'run' else c.sport end);
  if sp not in ('run','bike') or c.sport not in (sp, 'both') then raise exception 'invalid_sport'; end if;
  perform pg_advisory_xact_lock(hashtextextended('peaq_club_outing:' || c.id::text, 0));
  if (select count(*) from public.club_outings o where o.club_id = c.id and o.status = 'scheduled' and o.starts_at > now()) >= 10 then raise exception 'too_many'; end if;
  insert into public.club_outings (club_id, created_by, title, starts_at, meeting_point, details, sport, route_url)
  values (c.id, uid, ti, _starts_at, mp, de, sp, ro) returning id into new_id;
  perform public.log_activity('club.outing_create', 'club', c.id::text, jsonb_build_object('outing', new_id, 'title', ti, 'starts_at', _starts_at));
  return new_id;
end $$;
revoke execute on function public.create_club_outing(text, timestamptz, text, text, text, text) from public, anon;
grant execute on function public.create_club_outing(text, timestamptz, text, text, text, text) to authenticated;

-- ══ C6. Modificare un'uscita di club. Ultima versione: blocco 43. Cambia solo il controllo nuovo dopo quello dei campi:
-- guarda il titolo, il ritrovo e i dettagli che cambiano (un testo scritto prima resta, e si può spostare l'orario).
-- Errori: not_authenticated, account_suspended, not_found, forbidden, club_not_active, outing_closed, invalid_title,
-- invalid_time, invalid_place, invalid_details, invalid_route, blocked_word (nuovo), invalid_sport.
create or replace function public.update_club_outing(_outing_id uuid, _title text, _starts_at timestamptz, _meeting_point text,
  _details text default null, _sport text default null, _route_url text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); o public.club_outings%rowtype; c public.clubs%rowtype;
  ti text := regexp_replace(btrim(coalesce(_title, '')), '\s+', ' ', 'g'); mp text := regexp_replace(btrim(coalesce(_meeting_point, '')), '\s+', ' ', 'g');
  de text := nullif(btrim(coalesce(_details, '')), ''); ro text := nullif(btrim(coalesce(_route_url, '')), ''); sp text; err text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if public.peaq_suspended(uid) then raise exception 'account_suspended'; end if;
  select * into o from public.club_outings where id = _outing_id;
  if o.id is null then raise exception 'not_found'; end if;
  if coalesce(public.peaq_club_role(o.club_id, uid) not in ('captain','vice'), true) then raise exception 'forbidden'; end if;
  select * into c from public.clubs where id = o.club_id;
  if c.status <> 'active' then raise exception 'club_not_active'; end if;
  if o.status <> 'scheduled' or o.starts_at <= now() then raise exception 'outing_closed'; end if;
  err := public.peaq_outing_check(ti, _starts_at, mp, de, ro);
  if err is not null then raise exception '%', err; end if;
  -- Blocco 49: i testi che cambiano non possono contenere una parola dell'elenco (concat_ws salta quelli rimasti uguali).
  if public.peaq_text_blocked(concat_ws(' · ',
       case when ti is distinct from o.title then ti end,
       case when mp is distinct from o.meeting_point then mp end,
       case when de is distinct from o.details then de end)) then raise exception 'blocked_word'; end if;
  sp := coalesce(nullif(btrim(coalesce(_sport, '')), ''), o.sport);
  if sp not in ('run','bike') or c.sport not in (sp, 'both') then raise exception 'invalid_sport'; end if;
  update public.club_outings set title = ti, starts_at = _starts_at, meeting_point = mp, details = de, sport = sp, route_url = ro, updated_at = now() where id = o.id;
  perform public.log_activity('club.outing_update', 'club', o.club_id::text, jsonb_build_object('outing', o.id, 'title', ti, 'before', o.title, 'starts_at', _starts_at));
end $$;
revoke execute on function public.update_club_outing(uuid, text, timestamptz, text, text, text, text) from public, anon;
grant execute on function public.update_club_outing(uuid, text, timestamptz, text, text, text, text) to authenticated;

-- ══ C7. Nome utente alla registrazione. Ultima versione: blocco 43. Cambia solo il controllo nuovo dopo quello del nome
-- bloccato: vale per un nome nuovo o cambiato; chi ha già quel nome lo tiene, e salvare di nuovo i dati personali (città,
-- data di nascita) con lo stesso nome non è fermato. Errori: not_authenticated, invalid_username, underage,
-- invalid_gender, invalid_nationality, invalid_city, username_locked, blocked_word (nuovo), username_taken
-- (e city_locked dal trigger del blocco 31).
create or replace function public.save_personal_info(_username text, _dob date, _gender text, _nationality text, _city_id text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); existing text; done timestamptz; old_dob date; old_gender text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  _username := lower(trim(_username));
  if _username !~ '^[a-z0-9_.]{3,20}$' then raise exception 'invalid_username'; end if;
  if _dob is null or _dob > (current_date - interval '18 years')::date or _dob < date '1900-01-01' then raise exception 'underage'; end if;
  if _gender not in ('male','female','non_binary','undisclosed') then raise exception 'invalid_gender'; end if;
  _nationality := nullif(trim(coalesce(_nationality, '')), '');
  if _nationality is not null and _nationality !~ '^[A-Z]{2}$' then raise exception 'invalid_nationality'; end if;
  if not exists (select 1 from public.cities where id = _city_id) then raise exception 'invalid_city'; end if;
  select username, onboarding_completed_at into existing, done from public.athlete_profiles where user_id = uid;
  if done is not null and existing is distinct from _username then raise exception 'username_locked'; end if;
  -- Blocco 49: un nome utente nuovo o cambiato non può contenere una parola dell'elenco.
  if existing is distinct from _username and public.peaq_text_blocked(_username) then raise exception 'blocked_word'; end if;
  select date_of_birth, gender into old_dob, old_gender from public.athlete_private where user_id = uid;
  begin
    insert into public.athlete_profiles (user_id, username, nationality, city_id)
    values (uid, _username, _nationality, _city_id)
    on conflict (user_id) do update set username = excluded.username, nationality = excluded.nationality, city_id = excluded.city_id, updated_at = now();
  exception when unique_violation then raise exception 'username_taken';
  end;
  insert into public.athlete_private (user_id, date_of_birth, gender) values (uid, _dob, _gender)
  on conflict (user_id) do update set date_of_birth = excluded.date_of_birth, gender = excluded.gender, updated_at = now();
  -- Blocco 43: mai i valori di data di nascita e genere, solo se sono cambiati. Il cambio di città lo scrive già il trigger del blocco 31.
  perform public.log_activity('athlete.save_details', 'athlete', uid::text, jsonb_build_object('what', 'personal_info',
    'username', _username, 'username_before', case when existing is distinct from _username then existing end, 'nationality', _nationality,
    'birth_date_changed', old_dob is distinct from _dob, 'gender_changed', old_gender is distinct from _gender));
end $$;
revoke execute on function public.save_personal_info(text, date, text, text, text) from public, anon;
grant execute on function public.save_personal_info(text, date, text, text, text) to authenticated;

-- ══ D. Pannello (Admin › Segnalazioni › Parole vietate). Solo admin; aggiungere e togliere scrivono nel registro.
-- L'elenco in ordine alfabetico, con quando e chi (vuoto per l'elenco di base, o se l'admin non ha più un profilo).
create or replace function public.admin_blocked_words()
returns table (word text, created_at timestamptz, created_by_username text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select b.word, b.created_at, p.username
    from public.blocked_words b
    left join public.athlete_profiles p on p.user_id = b.created_by
    order by b.word;
end $$;
revoke execute on function public.admin_blocked_words() from public, anon;
grant execute on function public.admin_blocked_words() to authenticated;

-- Aggiunge una parola: senza spazi intorno, in minuscolo. true = aggiunta; false = c'era già (niente cambia, niente nel
-- registro). Errori: forbidden, invalid_word (meno di 3 caratteri, più di 40, o uno spazio dentro).
create or replace function public.admin_add_blocked_word(_word text)
returns boolean language plpgsql security definer set search_path = public as $$
declare w text := lower(btrim(coalesce(_word, ''), E' \t\n\r')); n integer;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if char_length(w) not between 3 and 40 or w ~ '\s' then raise exception 'invalid_word'; end if;
  insert into public.blocked_words (word, created_by) values (w, auth.uid()) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return false; end if;
  perform public.log_activity('blocked_word.add', 'blocked_word', w, jsonb_build_object('word', w));
  return true;
end $$;
revoke execute on function public.admin_add_blocked_word(text) from public, anon;
grant execute on function public.admin_add_blocked_word(text) to authenticated;

-- Toglie una parola. true = tolta; false = non c'era (niente nel registro). Errori: forbidden.
create or replace function public.admin_remove_blocked_word(_word text)
returns boolean language plpgsql security definer set search_path = public as $$
declare w text := lower(btrim(coalesce(_word, ''), E' \t\n\r')); n integer;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  delete from public.blocked_words b where b.word = w;
  get diagnostics n = row_count;
  if n = 0 then return false; end if;
  perform public.log_activity('blocked_word.remove', 'blocked_word', w, jsonb_build_object('word', w));
  return true;
end $$;
revoke execute on function public.admin_remove_blocked_word(text) from public, anon;
grant execute on function public.admin_remove_blocked_word(text) to authenticated;

-- ══ E. Elenco di base: 47 parole. Insulti e parolacce in italiano (22), bestemmie scritte attaccate (4), offese
-- discriminatorie in italiano (9), insulti e offese discriminatorie in inglese (12).
insert into public.blocked_words (word) values
  ('stronzo'), ('stronza'), ('stronzi'), ('stronze'), ('coglione'), ('coglioni'), ('cogliona'),
  ('vaffanculo'), ('fanculo'), ('cazzo'), ('minchia'), ('merda'), ('merde'),
  ('puttana'), ('puttane'), ('zoccola'), ('mignotta'), ('bastardo'), ('bastarda'), ('troia'), ('figa'), ('culo'),
  ('porcodio'), ('diocane'), ('dioporco'), ('porcamadonna'),
  ('frocio'), ('froci'), ('ricchione'), ('culattone'), ('terrone'), ('terroni'), ('mongoloide'), ('negro'), ('finocchio'),
  ('fuck'), ('fucking'), ('motherfucker'), ('shit'), ('bitch'), ('asshole'), ('cunt'), ('whore'), ('slut'),
  ('faggot'), ('nigger'), ('nigga')
on conflict do nothing;

commit;
