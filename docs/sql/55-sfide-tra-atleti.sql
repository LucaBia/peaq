-- PEAQ Race · blocco 55 · Sfide tra atleti, costruite SPENTE (decisioni di Giovanni del 15 dicembre 2026:
-- docs/01-prodotto-e-regole.md «Sfide tra atleti», docs/06-decisioni-aperte.md, simulazione in docs/07).
-- Prova: docs/sql/prove/55-prova-a-secco.sql.
--
-- SPENTE: finché l'interruttore è spento nessun atleta può creare, accettare o aprire una sfida (errore challenges_off) e
-- l'app non mostra le Sfide (my_challenge_status → on: false). Per accenderle, quando app, regolamento delle sfide,
-- Privacy e Termini sono pronti, basta eseguire questa riga:
--   create or replace function public.peaq_challenges_on() returns boolean language sql stable security definer set search_path = public as $f$ select true $f$;
-- Le funzioni del pannello e il lavoro automatico funzionano anche a sfide spente (senza sfide non hanno niente da fare).
--
-- Cosa c'è:
--  1. Regole di gioco versione 5 (tabella game_rules): la versione attiva più la chiave «challenges» con i numeri decisi
--     (K 30, almeno 5 con una gara PEAQ, 2 sfide con rating al mese, ±50 tra una gara PEAQ e l'altra, 50 XP per al massimo
--     2 sfide al mese, posti, giorni, ore). I numeri delle gare non cambiano: la prova a secco lo controlla.
--  2. Tre tabelle, lette e scritte solo dalle funzioni (l'app non ha permessi diretti): challenges (la sfida),
--     challenge_participants (invitati, risposte, check-in, ordine d'arrivo, conferme, «Non è giusto», risultato) e
--     challenge_reviews (approvazioni e rifiuti di PEAQ, con il motivo).
--  3. Funzioni per l'app: my_challenge_status, create_challenge, update_challenge, cancel_challenge,
--     challenge_invite_candidates, invite_to_challenge, challenge_detail, accept_challenge, leave_challenge,
--     challenge_check_in, challenge_undo_check_in, challenge_write_order, confirm_challenge_order, dispute_challenge_order,
--     my_challenges, open_challenges, my_challenge_notices, report_challenge, hide_challenge.
--  4. Funzioni per il pannello: admin_challenges, admin_challenge_detail, admin_approve_challenge, admin_reject_challenge,
--     admin_cancel_challenge, admin_resolve_challenge, admin_challenge_alerts; in admin_attention («Da sistemare») la chiave
--     challenges: da approvare, contestate, segnalate, avvisi.
--  5. Il calcolo (peaq_challenge_apply): la formula delle gare a metà peso (K 30), solo tra arrivati e ritirati che hanno già
--     finito una gara PEAQ, se sono almeno 5; al massimo ±50 dal rating dopo l'ultima gara PEAQ; pavimento; cambio di lega
--     con le stesse protezioni ma senza i +150 XP; al massimo 2 sfide con rating al mese. 50 XP a chi arriva, per al massimo
--     2 sfide al mese. Avvisi dentro l'app e registro attività.
--  6. Lavoro automatico ogni 10 minuti (peaq-sfide): sfide mai approvate prima del via, sfide senza ordine d'arrivo 48 ore
--     dopo il via, ordini d'arrivo non contestati dopo 24 ore, promemoria del giorno prima dalle 18.
--  7. Tabelle esistenti, solo aggiunte: avvisi (colonna challenge_id e 11 tipi nuovi), storico del rating (motivo
--     «challenge» e colonna challenge_id), segnalazioni e «nascondi» (tipo «challenge»).
--  8. Funzioni esistenti ricreate con la stessa firma e un solo cambio ciascuna: my_notifications (l'avviso di una sfida si
--     vede anche se chi l'ha mandato ha il profilo non pubblico, mai da chi è bloccato), peaq_stage_notice («Nuova Tappa»
--     con gli XP di una sfida non indica una gara), admin_attention (chiave challenges), peaq_correction_plan e
--     admin_unpublish_results (una sfida con rating applicata dopo una gara conta come una «gara dopo»: correggere la gara
--     non cancella quello che la sfida ha mosso, e la pubblicazione non si annulla più), admin_results_history (il pannello
--     dice quali sfide bloccano l'annullamento).
--
-- Compatibilità con il sito pubblicato (main): nessuna firma cambia, nessuna colonna tolta, nessun permesso esistente
-- cambia; il codice vecchio non conosce i tipi di avviso nuovi e li salta (e a sfide spente non ce ne sono). Le gare, gara
-- pilota compresa, si calcolano come prima: la versione 5 ha per le gare gli stessi numeri della 4.
-- Si esegue una volta sola (aggiunge tabelle e colonne). Tutto o niente: in caso di errore non cambia niente.
begin;

-- ══ 1. Interruttore: spente. Solo questa funzione dice se le sfide sono accese.
create or replace function public.peaq_challenges_on()
returns boolean language sql stable security definer set search_path = public as $$ select false $$;

-- ══ 2. Regole di gioco versione 5: la versione attiva più le regole delle sfide.
--  sports: sport delle sfide · k: K del calcolo (metà della gara) · min_counted: quanti arrivati o ritirati con una gara
--  PEAQ servono perché il rating si muova · rated_per_month: sfide con rating al mese per atleta · band: di quanto le sfide
--  spostano il rating al massimo dal rating dopo l'ultima gara PEAQ · xp_finished, xp_per_month: XP a sfida finita e per
--  quante sfide al mese · places: posti minimi e massimi (chi la crea compreso) · days_ahead: giorni di calendario tra oggi e
--  il giorno della sfida · max_days_ahead: quanto avanti si può creare · max_rejections: rifiuti di PEAQ dopo i quali non si
--  manda più · rating_window: «rating vicino al mio» · confirm_hours: ore per confermare l'ordine d'arrivo ·
--  check_in_opens_min / check_in_closes_min: check-in da un'ora prima a mezz'ora dopo il via · order_hours: entro quante ore
--  dal via si scrive l'ordine d'arrivo · max_invites: invitati per sfida · max_open_per_creator: sfide in programma per chi
--  le crea · reminder_hour: ora del promemoria del giorno prima · alert: avviso del pannello (vedi peaq_challenge_alerts).
do $$
declare cur public.game_rules%rowtype; v integer;
begin
  select * into cur from public.game_rules where active;
  if cur.version is null then raise exception 'no_active_rules'; end if;
  if cur.rules ? 'challenges' then raise exception 'challenges_rules_already_there'; end if;
  v := (select max(g.version) + 1 from public.game_rules g);
  update public.game_rules set active = false where version = cur.version;
  insert into public.game_rules (version, rules, note, active)
  values (v, cur.rules || jsonb_build_object('challenges', jsonb_build_object(
      'sports', jsonb_build_array('run'),
      'k', 30, 'min_counted', 5, 'rated_per_month', 2, 'band', 50,
      'xp_finished', 50, 'xp_per_month', 2,
      'places', jsonb_build_object('friendly', jsonb_build_array(2, 20), 'rated', jsonb_build_array(5, 20)),
      'days_ahead', 3, 'max_days_ahead', 90, 'max_rejections', 3, 'rating_window', 60,
      'confirm_hours', 24, 'check_in_opens_min', 60, 'check_in_closes_min', 30, 'order_hours', 48,
      'max_invites', 60, 'max_open_per_creator', 3, 'reminder_hour', 18,
      'alert', jsonb_build_object('days', 90, 'wins', 3, 'opponents', 3))),
    'Versione ' || v || ' (15 dicembre 2026): per le gare uguale alla ' || cur.version
    || ', più le regole delle sfide tra atleti (K 30, almeno 5 con una gara PEAQ, 2 sfide con rating al mese, al massimo '
    || '±50 tra una gara PEAQ e l''altra, 50 XP per al massimo 2 sfide al mese).', true);
end $$;

-- ══ 3. Tabelle.
-- La sfida. creator_id resta vuoto se chi l'ha creata elimina l'account (le sfide future si annullano: trigger più sotto).
-- status: pending (da guardare, anche dopo un rifiuto rimandata) · rejected (rifiutata, si può cambiare e rimandare) ·
-- approved · order (ordine d'arrivo scritto, da confermare) · disputed («Non è giusto»: decide PEAQ) · done (risultato
-- applicato) · cancelled · expired (mai approvata prima del via) · no_result (approvata, ma senza ordine d'arrivo).
create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid references public.athlete_profiles(user_id) on delete set null,
  kind text not null check (kind in ('friendly','rated')),
  discipline text not null default 'run' check (discipline in ('run','bike')),
  title text not null check (char_length(title) between 3 and 60),
  message text check (char_length(message) <= 300),
  city_id text references public.cities(id),
  meeting_place text not null check (char_length(meeting_place) between 3 and 80),
  route_url text check (route_url is null or (char_length(route_url) <= 500
    and route_url ~ '^https://(www\.)?komoot\.(com|de)/([a-z]{2}-[a-z]{2}/)?tour/[0-9]+([/?#].*)?$')),
  distance_m integer not null check (distance_m between 1000 and 50000),
  laps smallint check (laps between 1 and 50),
  starts_at timestamptz not null,
  places smallint not null check (places between 2 and 20),
  open_city boolean not null default false,
  center_rating integer check (center_rating between 0 and 1000),
  invite_code text not null unique check (invite_code ~ '^[0-9a-f]{12}$'),
  status text not null default 'pending'
    check (status in ('pending','rejected','approved','order','disputed','done','cancelled','expired','no_result')),
  revision integer not null default 1 check (revision > 0),
  rejections smallint not null default 0 check (rejections >= 0),
  sent_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by uuid,
  cancelled_at timestamptz,
  cancel_reason text check (cancel_reason in ('creator','admin','rejected','account_deleted')),
  cancelled_by uuid,
  order_at timestamptz,
  confirm_until timestamptz,
  disputed_at timestamptz,
  applied_at timestamptz,
  rated boolean,
  counted integer check (counted >= 0),
  rules_version integer,
  resolution_note text check (char_length(resolution_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index challenges_status_idx on public.challenges (status, starts_at);
create index challenges_creator_idx on public.challenges (creator_id);
create index challenges_city_idx on public.challenges (city_id, starts_at) where open_city;
comment on table public.challenges is 'Sfide tra atleti (blocco 55). Si leggono e si scrivono solo con le funzioni.';
comment on column public.challenges.revision is 'sale a ogni modifica di chi l''ha creata: PEAQ approva o rifiuta la versione che ha guardato';
comment on column public.challenges.center_rating is 'il rating di chi l''ha creata alla creazione (o all''ultima modifica): «rating vicino al mio» è entro rating_window';
comment on column public.challenges.counted is 'quanti arrivati o ritirati con una gara PEAQ c''erano quando si è applicato il risultato';

-- Chi è invitato o ha accettato, con il suo check-in, il suo posto e il risultato. L'id è il codice del QR del check-in
-- (casuale, lo vede solo l'atleta). status: invited · accepted · declined (non ha accettato l'invito) · left («Non vengo
-- più»). via: creator · invite · link · city (aperta agli atleti della città con un rating vicino).
-- outcome: finished (arrivato, con il posto) · dnf (ritirato, ultimo) · dns (non partito).
create table public.challenge_participants (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  user_id uuid not null references public.athlete_profiles(user_id) on delete cascade,
  status text not null default 'invited' check (status in ('invited','accepted','declined','left')),
  via text not null check (via in ('creator','invite','link','city')),
  invited_by uuid references public.athlete_profiles(user_id) on delete set null,
  invited_at timestamptz not null default now(),
  responded_at timestamptz,
  rules_accepted_at timestamptz,
  checked_in_at timestamptz,
  outcome text check (outcome in ('finished','dnf','dns')),
  place smallint check (place between 1 and 20),
  confirmed_at timestamptz,
  dispute_reason text check (dispute_reason in ('place','missing','other')),
  dispute_text text check (char_length(dispute_text) <= 300),
  disputed_at timestamptz,
  counted boolean,
  rated boolean,
  capped boolean,
  rating_before integer,
  rating_after integer,
  league_before text,
  league_after text,
  promoted boolean,
  xp integer check (xp >= 0),
  details jsonb not null default '{}'::jsonb,
  unique (challenge_id, user_id),
  check (outcome = 'finished' or place is null)
);
create index challenge_participants_user_idx on public.challenge_participants (user_id);
comment on table public.challenge_participants is 'Invitati e partecipanti delle sfide (blocco 55). counted: contava per il rating (aveva una gara PEAQ); rated: il suo rating si è mosso; capped: aveva già 2 sfide con rating nel mese';

-- Le decisioni di PEAQ. Per un rifiuto motivo e testo sono obbligatori; per un'approvazione i cinque controlli spuntati.
create table public.challenge_reviews (
  id bigint generated always as identity primary key,
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  revision integer not null,
  decision text not null check (decision in ('approved','rejected')),
  reason text check (reason in ('place','time','route','texts','other')),
  note text check (char_length(note) between 1 and 300),
  checks jsonb,
  admin_id uuid,
  created_at timestamptz not null default now(),
  check (decision = 'approved' or (reason is not null and note is not null))
);
create index challenge_reviews_challenge_idx on public.challenge_reviews (challenge_id, created_at);

revoke all on public.challenges, public.challenge_participants, public.challenge_reviews from anon, authenticated;
grant all on public.challenges, public.challenge_participants, public.challenge_reviews to service_role;
alter table public.challenges enable row level security;
alter table public.challenge_participants enable row level security;
alter table public.challenge_reviews enable row level security;

-- ══ 4. Tabelle esistenti: solo aggiunte.
-- Gli elenchi chiusi (metodo dei blocchi 23, 25 e 37: si aggiunge, non si toglie niente di altri blocchi).
do $$
declare t record; v text; cname text; def text; n integer;
begin
  for t in select * from (values
      ('public.notifications', 'kind', array['challenge_invite','challenge_accepted','challenge_left','challenge_approved',
        'challenge_rejected','challenge_updated','challenge_cancelled','challenge_reminder','challenge_order','challenge_disputed',
        'challenge_result']),
      ('public.rating_history', 'reason', array['challenge']),
      ('public.content_reports', 'target_type', array['challenge']),
      ('public.content_hides', 'target_type', array['challenge'])) as x(tbl, col, vals)
  loop
    select count(*) into n from pg_constraint c
    where c.conrelid = t.tbl::regclass and c.contype = 'c' and array_length(c.conkey, 1) = 1
      and c.conkey[1] = (select a.attnum from pg_attribute a where a.attrelid = t.tbl::regclass and a.attname = t.col);
    if n <> 1 then raise exception 'check_not_found %.%', t.tbl, t.col; end if;
    select c.conname, pg_get_constraintdef(c.oid) into cname, def from pg_constraint c
    where c.conrelid = t.tbl::regclass and c.contype = 'c' and array_length(c.conkey, 1) = 1
      and c.conkey[1] = (select a.attnum from pg_attribute a where a.attrelid = t.tbl::regclass and a.attname = t.col);
    if position('ARRAY[' in def) = 0 then raise exception 'check_not_a_list %.%', t.tbl, t.col; end if;
    foreach v in array t.vals loop
      if position('''' || v || '''' in def) = 0 then def := replace(def, 'ARRAY[', 'ARRAY[''' || v || '''::text, '); end if;
    end loop;
    execute format('alter table %s drop constraint %I', t.tbl, cname);
    execute format('alter table %s add constraint %I ', t.tbl, cname) || def;
  end loop;
end $$;

-- Avvisi: di quale sfida si parla. Invito, promemoria e risultato una volta sola per sfida e atleta.
alter table public.notifications add column challenge_id uuid references public.challenges(id) on delete cascade;
create index notifications_challenge_idx on public.notifications (challenge_id) where challenge_id is not null;
create unique index notifications_one_per_challenge_kind on public.notifications (user_id, challenge_id, kind)
  where kind in ('challenge_invite','challenge_reminder','challenge_result');
comment on column public.notifications.challenge_id is 'blocco 55: la sfida di un avviso challenge_*; body: il motivo del rifiuto, i campi cambiati o perché è annullata';

-- Storico del rating: il movimento di una sfida (motivo challenge). Il grafico dell'app oggi mostra solo le gare.
alter table public.rating_history add column challenge_id uuid references public.challenges(id) on delete set null;

-- ══ 5. Funzioni interne (non chiamabili dall'app).
-- Spazi in più tolti, come nei nomi dei club e delle uscite.
create or replace function public.peaq_challenge_text(_t text)
returns text language sql immutable set search_path = public as $$
  select regexp_replace(btrim(coalesce(_t, '')), '\s+', ' ', 'g');
$$;

-- Ha finito una gara PEAQ in quello sport (risultato pubblicato, arrivato), in una gara partita prima di _before.
create or replace function public.peaq_has_peaq_race(_user_id uuid, _discipline text, _before timestamptz)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.results x join public.events e on e.id = x.event_id
    where x.user_id = _user_id and x.discipline = _discipline and x.state = 'published' and x.status = 'finished'
      and (_before is null or e.starts_at < _before));
$$;

-- Il rating dopo l'ultima gara PEAQ dell'atleta in quello sport (arrivato o ritirato, anche se la gara non ha mosso il
-- rating): da qui le sfide lo spostano al massimo di ±band. L'ultima è quella con il via più recente (una gara vecchia
-- corretta dopo non diventa l'ultima).
create or replace function public.peaq_challenge_anchor(_user_id uuid, _discipline text)
returns integer language sql stable security definer set search_path = public as $$
  select x.rating_after from public.results x join public.events e on e.id = x.event_id
  where x.user_id = _user_id and x.discipline = _discipline and x.state = 'published' and x.status in ('finished','dnf')
    and x.rating_after is not null
  order by e.starts_at desc nulls last, x.published_at desc nulls last limit 1;
$$;

-- Le sfide del mese (ora italiana, mese del giorno della sfida) già applicate: quante hanno mosso il rating dell'atleta
-- in quello sport, e quante gli hanno dato XP. _except: la sfida che si sta calcolando.
create or replace function public.peaq_challenge_month(_user_id uuid, _discipline text, _at timestamptz, _except uuid)
returns table (rated integer, xp integer) language sql stable security definer set search_path = public as $$
  select (count(*) filter (where q.rated and cx.discipline = _discipline))::int, (count(*) filter (where q.xp > 0))::int
  from public.challenge_participants q join public.challenges cx on cx.id = q.challenge_id
  where q.user_id = _user_id and cx.status = 'done' and cx.id is distinct from _except
    and date_trunc('month', cx.starts_at at time zone 'Europe/Rome') = date_trunc('month', _at at time zone 'Europe/Rome');
$$;

-- Chi chiama una funzione delle sfide: accesso fatto, sfide accese, registrazione finita, non sospeso (tranne per
-- annullare e rinunciare), con il pettorale quando serve (creare, accettare, check-in). Errori: not_authenticated,
-- challenges_off, incomplete_profile, suspended, no_bib.
create or replace function public.peaq_challenge_actor(_need_bib boolean, _allow_suspended boolean default false)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); prof public.athlete_profiles%rowtype;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not public.peaq_challenges_on() then raise exception 'challenges_off'; end if;
  select * into prof from public.athlete_profiles ap where ap.user_id = uid;
  if prof.user_id is null or prof.onboarding_completed_at is null then raise exception 'incomplete_profile'; end if;
  if not coalesce(_allow_suspended, false) and public.peaq_suspended(uid) then raise exception 'suspended'; end if;
  if coalesce(_need_bib, true) and prof.bib_number is null then raise exception 'no_bib'; end if;
  return uid;
end $$;

-- Un blocco tra due persone, in un senso o nell'altro.
create or replace function public.peaq_challenge_blocked(_a uuid, _b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select _a is not null and _b is not null and exists (select 1 from public.athlete_blocks b
    where (b.blocker_id = _a and b.blocked_id = _b) or (b.blocker_id = _b and b.blocked_id = _a));
$$;

-- «Anche chi ha un rating vicino al mio»: stessa città della sfida e rating nello sport entro rating_window dal rating di
-- chi l'ha creata.
create or replace function public.peaq_challenge_near(_c public.challenges, _uid uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare w integer := coalesce((public.peaq_rules()->'challenges'->>'rating_window')::int, 60);
begin
  if not coalesce(_c.open_city, false) or _c.city_id is null or _c.center_rating is null or _uid is null then return false; end if;
  return exists (select 1 from public.athlete_profiles ap join public.athlete_ratings ar on ar.user_id = ap.user_id and ar.discipline = _c.discipline
    where ap.user_id = _uid and ap.city_id = _c.city_id and abs(ar.rating - _c.center_rating) <= w);
end $$;

-- Perché _uid può aprire la sfida: creator (l'ha creata), participant (invitato, ha accettato, ha rinunciato), link (ha il
-- codice del link, finché la sfida è in programma), city (aperta alla città con un rating vicino, solo approvata).
-- null: non la può aprire (anche se c'è un blocco con chi l'ha creata).
create or replace function public.peaq_challenge_access(_c public.challenges, _uid uuid, _code text)
returns text language plpgsql stable security definer set search_path = public as $$
begin
  if _c.id is null or _uid is null then return null; end if;
  if _c.creator_id = _uid then return 'creator'; end if;
  if public.peaq_challenge_blocked(_c.creator_id, _uid) then return null; end if;
  if exists (select 1 from public.challenge_participants q where q.challenge_id = _c.id and q.user_id = _uid) then return 'participant'; end if;
  if _c.status in ('pending','rejected','approved') and _c.starts_at > now()
     and lower(nullif(btrim(coalesce(_code, '')), '')) = _c.invite_code then return 'link'; end if;
  if _c.status = 'approved' and _c.starts_at > now() and public.peaq_challenge_near(_c, _uid) then return 'city'; end if;
  return null;
end $$;

-- Codice del link di invito (12 caratteri, unico).
create or replace function public.peaq_challenge_code()
returns text language plpgsql volatile security definer set search_path = public as $$
declare code_ text;
begin
  loop
    code_ := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
    exit when not exists (select 1 from public.challenges cx where cx.invite_code = code_);
  end loop;
  return code_;
end $$;

-- Chi si può invitare: chi segui, i membri del tuo club, chi ha già fatto una sfida con te (rivincita). Mai sé stessi,
-- chi è bloccato in un senso o nell'altro, chi è sospeso, chi non ha finito la registrazione o non ha il pettorale.
create or replace function public.peaq_challenge_candidates(_uid uuid)
returns table (user_id uuid, source text) language sql stable security definer set search_path = public as $$
  select s.uid, min(s.src)
  from (
    select f.followed_id as uid, 'following' as src from public.follows f where f.follower_id = _uid
    union all
    select m2.user_id, 'club' from public.club_members m1 join public.club_members m2 on m2.club_id = m1.club_id where m1.user_id = _uid
    union all
    select q2.user_id, 'past' from public.challenge_participants q1
      join public.challenge_participants q2 on q2.challenge_id = q1.challenge_id and q2.status = 'accepted'
    where q1.user_id = _uid and q1.status = 'accepted'
  ) s
  join public.athlete_profiles ap on ap.user_id = s.uid and ap.onboarding_completed_at is not null and ap.bib_number is not null
  where s.uid <> _uid and not public.peaq_challenge_blocked(_uid, s.uid) and not public.peaq_suspended(s.uid)
  group by s.uid;
$$;

-- I controlli di una sfida nuova o cambiata. Restituisce il codice dell'errore, o null se va bene.
-- Errori: no_rules, invalid_kind, invalid_sport, no_peaq_race (con rating serve una gara PEAQ finita in quello sport),
-- invalid_title (3–60), invalid_meeting_place (3–80), invalid_message (fino a 300), blocked_word, invalid_route (giro
-- Komoot), invalid_distance (da 1 a 50 km), invalid_laps (1–50), invalid_places, invalid_start, too_soon (meno di
-- days_ahead giorni di calendario da oggi, ora italiana), too_far (oltre max_days_ahead giorni).
create or replace function public.peaq_challenge_check(_kind text, _discipline text, _title text, _starts_at timestamptz,
  _meeting_place text, _distance_m integer, _places integer, _message text, _route_url text, _laps integer, _uid uuid, _cr jsonb)
returns text language plpgsql stable security definer set search_path = public as $$
declare t text := public.peaq_challenge_text(_title); mp text := public.peaq_challenge_text(_meeting_place);
  msg text := nullif(btrim(coalesce(_message, '')), ''); route text := nullif(btrim(coalesce(_route_url, '')), ''); lim jsonb;
begin
  if _cr is null then return 'no_rules'; end if;
  if _kind is null or _kind not in ('friendly','rated') then return 'invalid_kind'; end if;
  if _discipline is null or not ((_cr->'sports') ? _discipline) then return 'invalid_sport'; end if;
  if _kind = 'rated' and not public.peaq_has_peaq_race(_uid, _discipline, now()) then return 'no_peaq_race'; end if;
  if char_length(t) not between 3 and 60 then return 'invalid_title'; end if;
  if char_length(mp) not between 3 and 80 then return 'invalid_meeting_place'; end if;
  if msg is not null and char_length(msg) > 300 then return 'invalid_message'; end if;
  if public.peaq_text_blocked(t) or public.peaq_text_blocked(mp) or (msg is not null and public.peaq_text_blocked(msg)) then return 'blocked_word'; end if;
  if route is not null and (char_length(route) > 500
     or route !~ '^https://(www\.)?komoot\.(com|de)/([a-z]{2}-[a-z]{2}/)?tour/[0-9]+([/?#].*)?$') then return 'invalid_route'; end if;
  if _distance_m is null or _distance_m not between 1000 and 50000 then return 'invalid_distance'; end if;
  if _laps is not null and _laps not between 1 and 50 then return 'invalid_laps'; end if;
  lim := _cr->'places'->_kind;
  if _places is null or _places < (lim->>0)::int or _places > (lim->>1)::int then return 'invalid_places'; end if;
  if _starts_at is null then return 'invalid_start'; end if;
  if (_starts_at at time zone 'Europe/Rome')::date < (now() at time zone 'Europe/Rome')::date + (_cr->>'days_ahead')::int then return 'too_soon'; end if;
  if _starts_at > now() + make_interval(days => (_cr->>'max_days_ahead')::int) then return 'too_far'; end if;
  return null;
end $$;

-- Avvisi di una sfida a un gruppo. _to: creator (chi l'ha creata) · accepted (chi ha accettato) · all (invitati e chi ha
-- accettato) · order (chi è nell'ordine d'arrivo) · classified (arrivati e ritirati, chi l'ha creata compreso). Nei gruppi
-- accepted, all e order chi l'ha creata non c'è. Mai a chi ha fatto l'azione (_actor). Quanti avvisi.
create or replace function public.peaq_challenge_notify(_id uuid, _kind text, _to text, _actor uuid default null, _body text default null)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  insert into public.notifications (user_id, kind, actor_id, challenge_id, body)
  select s.uid, _kind, _actor, _id, nullif(left(_body, 500), '')
  from (
    select cx.creator_id as uid from public.challenges cx where _to = 'creator' and cx.id = _id and cx.creator_id is not null
    union
    select q.user_id from public.challenge_participants q join public.challenges cx on cx.id = q.challenge_id
    where q.challenge_id = _id and q.user_id is distinct from cx.creator_id
      and ((_to = 'accepted' and q.status = 'accepted') or (_to = 'all' and q.status in ('invited','accepted'))
        or (_to = 'order' and q.outcome is not null))
    union
    select q.user_id from public.challenge_participants q where _to = 'classified' and q.challenge_id = _id and q.outcome in ('finished','dnf')
  ) s
  where s.uid is distinct from _actor
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- «In palio per te»: quanto si muoverebbe il rating di _uid in ogni posizione, con la formula vera (K della sfida, banda,
-- pavimento), calcolato su chi ha accettato adesso e conta per il rating. Solo nelle sfide con rating.
-- counts: _uid conta per il rating (ha finito una gara PEAQ) · capped: ha già le sfide con rating del mese · group: quanti
-- conterebbero con lui · rated_now: sono già abbastanza · places: [{place, delta}] dal primo all'ultimo.
create or replace function public.peaq_challenge_stake(_c public.challenges, _uid uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare rules jsonb := public.peaq_rules(); cr jsonb; rr jsonb; mr public.athlete_ratings%rowtype; others integer[];
  n integer; k numeric; ex numeric; pos integer; raw integer; newr integer; anch integer; lo integer; hi integer; fl integer;
  res jsonb := '[]'::jsonb;
begin
  cr := rules->'challenges'; rr := rules->'rating';
  if _c.id is null or _c.kind <> 'rated' or cr is null then return null; end if;
  select * into mr from public.athlete_ratings ar where ar.user_id = _uid and ar.discipline = _c.discipline;
  if mr.user_id is null or not public.peaq_has_peaq_race(_uid, _c.discipline, _c.starts_at) then return jsonb_build_object('counts', false); end if;
  if (select m.rated from public.peaq_challenge_month(_uid, _c.discipline, _c.starts_at, _c.id) m) >= (cr->>'rated_per_month')::int then
    return jsonb_build_object('counts', true, 'capped', true);
  end if;
  select array_agg(ar.rating) into others
  from public.challenge_participants q join public.athlete_ratings ar on ar.user_id = q.user_id and ar.discipline = _c.discipline
  where q.challenge_id = _c.id and q.status = 'accepted' and q.user_id <> _uid
    and public.peaq_has_peaq_race(q.user_id, _c.discipline, _c.starts_at);
  n := coalesce(array_length(others, 1), 0) + 1;
  if n < 2 then
    return jsonb_build_object('counts', true, 'capped', false, 'group', n, 'rated_now', false, 'places', '[]'::jsonb);
  end if;
  k := (cr->>'k')::numeric;
  select coalesce(sum(1 / (1 + power(10::numeric, (o - mr.rating) / (rr->>'scale')::numeric))), 0) into ex from unnest(others) o;
  anch := coalesce(public.peaq_challenge_anchor(_uid, _c.discipline), mr.rating);
  lo := least(mr.rating, anch - (cr->>'band')::int);
  hi := greatest(mr.rating, anch + (cr->>'band')::int);
  fl := coalesce(mr.start_rating, case when mr.rated_races = 0 then mr.rating end, (rules->'start'->>'default')::int)
    - (rr->>'floor_below_start')::int;
  for pos in 1..n loop
    raw := floor(k / (n - 1) * ((n - pos) - ex) + 0.5)::int;
    newr := least(greatest(mr.rating + raw, lo), hi);
    if newr < fl then newr := greatest(newr, least(mr.rating, fl)); end if;
    newr := least(greatest(newr, (rr->>'min')::int), (rr->>'max')::int);
    res := res || jsonb_build_object('place', pos, 'delta', newr - mr.rating);
  end loop;
  return jsonb_build_object('counts', true, 'capped', false, 'group', n, 'rated_now', n >= (cr->>'min_counted')::int, 'places', res);
end $$;

-- L'ordine d'arrivo (stessi controlli per chi ha creato la sfida e per PEAQ). _rows: [{user_id, outcome, place}], outcome
-- finished (arrivato, con il posto), dnf (ritirato), dns (non partito). Chi ha creato la sfida scrive tutti e solo quelli
-- con il check-in; PEAQ (_admin) può scrivere chiunque abbia accettato, e chi entra nell'ordine risulta con il check-in.
-- Gli arrivati hanno i posti da 1 al loro numero, senza pari merito (frecce su e giù). Servono almeno un arrivato e due
-- tra arrivati e ritirati. Le conferme ripartono da zero. Quante righe.
-- Errori: invalid_order, invalid_outcome, not_checked_in, missing_participants, too_few, invalid_places.
create or replace function public.peaq_challenge_set_order(_id uuid, _rows jsonb, _admin boolean)
returns integer language plpgsql security definer set search_path = public as $$
declare uids uuid[]; outs text[]; places_ integer[]; nf integer; nc integer;
begin
  if _rows is null or jsonb_typeof(_rows) <> 'array' or jsonb_array_length(_rows) = 0 or jsonb_array_length(_rows) > 20 then
    raise exception 'invalid_order';
  end if;
  begin
    select array_agg(r.user_id), array_agg(r.outcome), array_agg(r.place) into uids, outs, places_
    from jsonb_to_recordset(_rows) as r(user_id uuid, outcome text, place integer);
  exception when others then
    raise exception 'invalid_order';
  end;
  if exists (select 1 from unnest(uids) u where u is null)
     or (select count(distinct u) from unnest(uids) u) <> array_length(uids, 1) then raise exception 'invalid_order'; end if;
  if exists (select 1 from unnest(outs) o where o is null or o not in ('finished','dnf','dns')) then raise exception 'invalid_outcome'; end if;
  if exists (select 1 from unnest(uids) u where not exists (select 1 from public.challenge_participants q
      where q.challenge_id = _id and q.user_id = u and q.status = 'accepted' and (_admin or q.checked_in_at is not null))) then
    raise exception 'not_checked_in';
  end if;
  if not _admin and exists (select 1 from public.challenge_participants q
      where q.challenge_id = _id and q.status = 'accepted' and q.checked_in_at is not null and not (q.user_id = any(uids))) then
    raise exception 'missing_participants';
  end if;
  select count(*) filter (where o = 'finished'), count(*) filter (where o in ('finished','dnf')) into nf, nc from unnest(outs) o;
  if nf < 1 or nc < 2 then raise exception 'too_few'; end if;
  if (select array_agg(t.pl order by t.pl) from unnest(outs, places_) as t(o, pl) where t.o = 'finished')
     is distinct from (select array_agg(g order by g) from generate_series(1, nf) g) then
    raise exception 'invalid_places';
  end if;
  update public.challenge_participants q set outcome = null, place = null, confirmed_at = null where q.challenge_id = _id;
  update public.challenge_participants q set outcome = t.o, place = case when t.o = 'finished' then t.pl end,
    checked_in_at = coalesce(q.checked_in_at, now())
  from unnest(uids, outs, places_) as t(u, o, pl)
  where q.challenge_id = _id and q.user_id = t.u;
  return array_length(uids, 1);
end $$;

-- ══ 6. Funzioni per l'app (atleti). Ogni scrittura va nel registro attività.
-- Le sfide sono accese? E per chi chiama: se può crearne (anche con rating), quante ne ha in programma, quante sfide con
-- rating e con XP ha già nel mese, ordini d'arrivo da confermare, inviti senza risposta, e le regole delle sfide.
create or replace function public.my_challenge_status()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); cr jsonb; prof public.athlete_profiles%rowtype; mon record;
begin
  if uid is null then return null; end if;
  if not public.peaq_challenges_on() then return jsonb_build_object('on', false); end if;
  cr := public.peaq_rules()->'challenges';
  select * into prof from public.athlete_profiles ap where ap.user_id = uid;
  select * into mon from public.peaq_challenge_month(uid, 'run', now(), null);
  return jsonb_build_object('on', true, 'rules', cr,
    'can_create', prof.onboarding_completed_at is not null and prof.bib_number is not null and not public.peaq_suspended(uid),
    'can_create_rated', public.peaq_has_peaq_race(uid, 'run', now()),
    'open_created', (select count(*)::int from public.challenges cx where cx.creator_id = uid and cx.status in ('pending','rejected','approved') and cx.starts_at > now()),
    'rated_this_month', mon.rated, 'xp_this_month', mon.xp,
    'to_confirm', (select count(*)::int from public.challenge_participants q join public.challenges cx on cx.id = q.challenge_id
      where q.user_id = uid and cx.status = 'order' and q.outcome is not null and q.confirmed_at is null),
    'invites', (select count(*)::int from public.challenge_participants q join public.challenges cx on cx.id = q.challenge_id
      where q.user_id = uid and q.status = 'invited' and cx.status in ('pending','rejected','approved') and cx.starts_at > now()));
end $$;

-- Crea una sfida e la manda a PEAQ. Chi la crea ha già accettato (anche il regolamento delle sfide, mai già spuntato).
-- Con open_city la vedono anche gli atleti della sua città con un rating vicino, ma solo dopo l'approvazione.
-- Errori: quelli di peaq_challenge_actor e peaq_challenge_check, rules_not_accepted, too_many_open (già
-- max_open_per_creator sfide in programma), no_city e no_rating (per open_city serve una città e un rating nello sport).
create or replace function public.create_challenge(_kind text, _title text, _starts_at timestamptz, _meeting_place text,
  _distance_m integer, _places integer, _open_city boolean, _rules_accepted boolean,
  _message text default null, _route_url text default null, _laps integer default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid; cr jsonb; err text; city text; ctr integer; new_id uuid; disc text := 'run';
begin
  uid := public.peaq_challenge_actor(true);
  cr := public.peaq_rules()->'challenges';
  if not coalesce(_rules_accepted, false) then raise exception 'rules_not_accepted'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_challenge_creator_' || uid::text));
  if (select count(*) from public.challenges cx where cx.creator_id = uid and cx.status in ('pending','rejected','approved')
      and cx.starts_at > now()) >= coalesce((cr->>'max_open_per_creator')::int, 3) then raise exception 'too_many_open'; end if;
  err := public.peaq_challenge_check(_kind, disc, _title, _starts_at, _meeting_place, _distance_m, _places, _message, _route_url, _laps, uid, cr);
  if err is not null then raise exception '%', err; end if;
  select ap.city_id into city from public.athlete_profiles ap where ap.user_id = uid;
  select ar.rating into ctr from public.athlete_ratings ar where ar.user_id = uid and ar.discipline = disc;
  if coalesce(_open_city, false) and city is null then raise exception 'no_city'; end if;
  if coalesce(_open_city, false) and ctr is null then raise exception 'no_rating'; end if;
  insert into public.challenges (creator_id, kind, discipline, title, message, city_id, meeting_place, route_url, distance_m, laps,
    starts_at, places, open_city, center_rating, invite_code)
  values (uid, _kind, disc, public.peaq_challenge_text(_title), nullif(btrim(coalesce(_message, '')), ''), city,
    public.peaq_challenge_text(_meeting_place), nullif(btrim(coalesce(_route_url, '')), ''), _distance_m, _laps,
    _starts_at, _places, coalesce(_open_city, false), ctr, public.peaq_challenge_code())
  returning id into new_id;
  insert into public.challenge_participants (challenge_id, user_id, status, via, responded_at, rules_accepted_at)
  values (new_id, uid, 'accepted', 'creator', now(), now());
  perform public.log_activity('challenge.create', 'challenge', new_id::text,
    jsonb_build_object('kind', _kind, 'starts_at', _starts_at, 'places', _places, 'open_city', coalesce(_open_city, false)));
  return new_id;
end $$;

-- Cambia una sfida non ancora approvata (da guardare o rifiutata) e la rimanda a PEAQ. Chi ha già accettato riceve un
-- avviso con i campi cambiati che lo riguardano. Restituisce {changed: [...], status: 'pending'}.
-- Errori in più: not_found, not_editable (approvata, passata, annullata, o rifiutata per l'ultima volta),
-- places_below_accepted (meno posti di quelli già presi).
create or replace function public.update_challenge(_id uuid, _kind text, _title text, _starts_at timestamptz, _meeting_place text,
  _distance_m integer, _places integer, _open_city boolean, _message text default null, _route_url text default null, _laps integer default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid; cr jsonb; ch public.challenges%rowtype; err text; changed text[] := '{}'; taken integer; city text; ctr integer;
  t text := public.peaq_challenge_text(_title); mp text := public.peaq_challenge_text(_meeting_place);
  msg text := nullif(btrim(coalesce(_message, '')), ''); route text := nullif(btrim(coalesce(_route_url, '')), '');
begin
  uid := public.peaq_challenge_actor(true);
  cr := public.peaq_rules()->'challenges';
  select * into ch from public.challenges cx where cx.id = _id for update;
  if ch.id is null or ch.creator_id is distinct from uid then raise exception 'not_found'; end if;
  if ch.status not in ('pending','rejected') or ch.starts_at <= now() then raise exception 'not_editable'; end if;
  err := public.peaq_challenge_check(_kind, ch.discipline, _title, _starts_at, _meeting_place, _distance_m, _places, _message, _route_url, _laps, uid, cr);
  if err is not null then raise exception '%', err; end if;
  select count(*) into taken from public.challenge_participants q where q.challenge_id = _id and q.status = 'accepted';
  if taken > _places then raise exception 'places_below_accepted'; end if;
  select ap.city_id into city from public.athlete_profiles ap where ap.user_id = uid;
  select ar.rating into ctr from public.athlete_ratings ar where ar.user_id = uid and ar.discipline = ch.discipline;
  if coalesce(_open_city, false) and city is null then raise exception 'no_city'; end if;
  if coalesce(_open_city, false) and ctr is null then raise exception 'no_rating'; end if;
  if ch.kind <> _kind then changed := array_append(changed, 'kind'); end if;
  if ch.title <> t then changed := array_append(changed, 'title'); end if;
  if ch.starts_at <> _starts_at then changed := array_append(changed, 'starts_at'); end if;
  if ch.meeting_place <> mp then changed := array_append(changed, 'meeting_place'); end if;
  if ch.route_url is distinct from route then changed := array_append(changed, 'route_url'); end if;
  if ch.distance_m <> _distance_m or ch.laps is distinct from _laps::smallint then changed := array_append(changed, 'distance'); end if;
  if ch.places <> _places then changed := array_append(changed, 'places'); end if;
  if ch.open_city <> coalesce(_open_city, false) then changed := array_append(changed, 'open_city'); end if;
  if ch.message is distinct from msg then changed := array_append(changed, 'message'); end if;
  -- Niente di cambiato in una sfida ancora da guardare: resta com'è (e al suo posto nella coda di PEAQ).
  if cardinality(changed) = 0 and ch.status = 'pending' then
    return jsonb_build_object('changed', '[]'::jsonb, 'status', 'pending');
  end if;
  update public.challenges set kind = _kind, title = t, starts_at = _starts_at, meeting_place = mp, route_url = route,
    distance_m = _distance_m, laps = _laps, places = _places, open_city = coalesce(_open_city, false), message = msg,
    city_id = city, center_rating = ctr, status = 'pending', sent_at = now(), revision = revision + 1, updated_at = now()
  where id = _id;
  if exists (select 1 from unnest(changed) c1 where c1 in ('kind','title','starts_at','meeting_place','route_url','distance','places')) then
    perform public.peaq_challenge_notify(_id, 'challenge_updated', 'accepted', uid, array_to_string(changed, ','));
  end if;
  perform public.log_activity('challenge.update', 'challenge', _id::text,
    jsonb_build_object('changed', to_jsonb(changed), 'resent', ch.status = 'rejected'));
  return jsonb_build_object('changed', to_jsonb(changed), 'status', 'pending');
end $$;

-- Chi l'ha creata annulla la sfida prima del via; invitati e chi ha accettato ricevono un avviso. Errori: not_found,
-- not_cancellable.
create or replace function public.cancel_challenge(_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid; ch public.challenges%rowtype;
begin
  uid := public.peaq_challenge_actor(false, true);
  select * into ch from public.challenges cx where cx.id = _id for update;
  if ch.id is null or ch.creator_id is distinct from uid then raise exception 'not_found'; end if;
  if ch.status not in ('pending','rejected','approved') or ch.starts_at <= now() then raise exception 'not_cancellable'; end if;
  update public.challenges set status = 'cancelled', cancel_reason = 'creator', cancelled_at = now(), cancelled_by = uid, updated_at = now()
  where id = _id;
  perform public.peaq_challenge_notify(_id, 'challenge_cancelled', 'all', uid, 'creator');
  perform public.log_activity('challenge.cancel', 'challenge', _id::text);
end $$;

-- Chi si può invitare a una sfida (chi segui, il tuo club, chi ha già fatto una sfida con te), con lo stato di chi è già
-- nella sfida. Solo per chi l'ha creata. Nessun dato oltre a nome utente, pettorale e lega.
create or replace function public.challenge_invite_candidates(_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid; ch public.challenges%rowtype;
begin
  uid := public.peaq_challenge_actor(false);
  select * into ch from public.challenges cx where cx.id = _id;
  if ch.id is null or ch.creator_id is distinct from uid then raise exception 'not_found'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'username', ap.username, 'bib_number', ap.bib_number,
      'league', ar.league, 'source', s.source, 'status', q.status) order by ap.username)
    from public.peaq_challenge_candidates(uid) s
    join public.athlete_profiles ap on ap.user_id = s.user_id
    left join public.athlete_ratings ar on ar.user_id = s.user_id and ar.discipline = ch.discipline
    left join public.challenge_participants q on q.challenge_id = _id and q.user_id = s.user_id), '[]'::jsonb);
end $$;

-- Invita (solo chi l'ha creata) persone dell'elenco qui sopra, finché la sfida è in programma, anche prima
-- dell'approvazione («In attesa di PEAQ»). Chi era già nella sfida (anche chi ha rinunciato) non si invita di nuovo.
-- Quanti inviti nuovi. Errori: not_found, closed, not_invitable, too_many_invites (oltre max_invites per sfida).
create or replace function public.invite_to_challenge(_id uuid, _user_ids uuid[])
returns integer language plpgsql security definer set search_path = public as $$
declare uid uuid; cr jsonb; ch public.challenges%rowtype; n integer; already integer; fresh integer;
begin
  uid := public.peaq_challenge_actor(true);
  cr := public.peaq_rules()->'challenges';
  select * into ch from public.challenges cx where cx.id = _id for update;
  if ch.id is null or ch.creator_id is distinct from uid then raise exception 'not_found'; end if;
  if ch.status not in ('pending','rejected','approved') or ch.starts_at <= now() then raise exception 'closed'; end if;
  if _user_ids is null or cardinality(_user_ids) = 0 then return 0; end if;
  if exists (select 1 from unnest(_user_ids) u where u is null or u = uid
      or not exists (select 1 from public.peaq_challenge_candidates(uid) s where s.user_id = u)) then raise exception 'not_invitable'; end if;
  select count(*) into already from public.challenge_participants q where q.challenge_id = _id and q.user_id <> uid;
  select count(distinct u) into fresh from unnest(_user_ids) u
  where not exists (select 1 from public.challenge_participants q where q.challenge_id = _id and q.user_id = u);
  if already + fresh > coalesce((cr->>'max_invites')::int, 60) then raise exception 'too_many_invites'; end if;
  insert into public.challenge_participants (challenge_id, user_id, status, via, invited_by)
  select distinct _id, u, 'invited', 'invite', uid from unnest(_user_ids) u
  on conflict (challenge_id, user_id) do nothing;
  get diagnostics n = row_count;
  insert into public.notifications (user_id, kind, actor_id, challenge_id)
  select q.user_id, 'challenge_invite', uid, _id from public.challenge_participants q
  where q.challenge_id = _id and q.status = 'invited' and q.user_id = any(_user_ids)
  on conflict do nothing;
  if n > 0 then perform public.log_activity('challenge.invite', 'challenge', _id::text, jsonb_build_object('invited', n)); end if;
  return n;
end $$;

-- Tutto quello che serve alla pagina di una sfida. _code: il codice del link di invito, per chi arriva da WhatsApp.
-- Chi ha accettato vede gli altri che hanno accettato (nome utente, pettorale, lega, rating, se conta per il rating), anche
-- con il profilo non pubblico; mai chi è bloccato. Chi l'ha creata vede anche invitati senza risposta e rinunce, il
-- codice del link e l'ultimo rifiuto di PEAQ con il motivo; per gli altri una sfida rifiutata è ancora «pending» (In attesa
-- di PEAQ). me.code (il QR del check-in) solo a chi ha accettato. Errore: not_found.
create or replace function public.challenge_detail(_id uuid, _code text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid; cr jsonb; ch public.challenges%rowtype; acc text; mine public.challenge_participants%rowtype; is_creator boolean;
  mon record; rej record; cnt record; parts jsonb; w integer;
begin
  -- Anche un account sospeso apre le sue sfide, per rinunciare o annullarle (come le gare).
  uid := public.peaq_challenge_actor(false, true);
  cr := public.peaq_rules()->'challenges';
  w := coalesce((cr->>'rating_window')::int, 60);
  select * into ch from public.challenges cx where cx.id = _id;
  acc := public.peaq_challenge_access(ch, uid, _code);
  if acc is null then raise exception 'not_found'; end if;
  is_creator := acc = 'creator';
  select * into mine from public.challenge_participants q where q.challenge_id = _id and q.user_id = uid;
  select * into mon from public.peaq_challenge_month(uid, ch.discipline, ch.starts_at, ch.id);
  -- Sempre eseguita (anche senza righe il record ha i campi, vuoti): l'ultimo rifiuto lo vede solo chi l'ha creata.
  select rv.reason, rv.note, rv.created_at into rej from public.challenge_reviews rv
  where is_creator and rv.challenge_id = _id and rv.decision = 'rejected' order by rv.created_at desc, rv.id desc limit 1;
  select count(*) filter (where q.status = 'accepted') as accepted,
    count(*) filter (where q.status = 'accepted' and public.peaq_has_peaq_race(q.user_id, ch.discipline, ch.starts_at)) as counting,
    count(*) filter (where q.status = 'accepted' and q.checked_in_at is not null) as checked_in
  into cnt from public.challenge_participants q where q.challenge_id = _id;
  parts := coalesce((select jsonb_agg(jsonb_build_object(
      'user_id', q.user_id, 'username', ap.username, 'bib_number', ap.bib_number, 'league', ar.league, 'rating', ar.rating,
      'status', q.status, 'creator', q.user_id = ch.creator_id,
      'counts', public.peaq_has_peaq_race(q.user_id, ch.discipline, ch.starts_at),
      'checked_in', q.checked_in_at is not null, 'outcome', q.outcome, 'place', q.place, 'confirmed', q.confirmed_at is not null,
      'rated', q.rated, 'rating_before', q.rating_before, 'rating_after', q.rating_after, 'xp', q.xp)
      order by (q.outcome is null), q.place nulls last, (q.outcome = 'dnf') desc nulls last, (q.user_id = ch.creator_id) desc, ap.username)
    from public.challenge_participants q
    join public.athlete_profiles ap on ap.user_id = q.user_id
    left join public.athlete_ratings ar on ar.user_id = q.user_id and ar.discipline = ch.discipline
    where q.challenge_id = _id and (q.status = 'accepted' or (is_creator and q.status in ('invited','declined','left')))
      and (q.user_id = uid or not public.peaq_challenge_blocked(uid, q.user_id))), '[]'::jsonb);
  return jsonb_build_object(
    'id', ch.id, 'kind', ch.kind, 'discipline', ch.discipline, 'title', ch.title, 'message', ch.message,
    'meeting_place', ch.meeting_place, 'route_url', ch.route_url, 'distance_m', ch.distance_m, 'laps', ch.laps,
    'starts_at', ch.starts_at, 'places', ch.places, 'open_city', ch.open_city, 'city_id', ch.city_id,
    'city', (select ci.name from public.cities ci where ci.id = ch.city_id),
    'rating_from', case when ch.open_city then greatest(ch.center_rating - w, 0) end,
    'rating_to', case when ch.open_city then least(ch.center_rating + w, 1000) end,
    'status', case when not is_creator and ch.status = 'rejected' then 'pending' else ch.status end,
    'cancel_reason', ch.cancel_reason, 'access', acc,
    'creator', (select jsonb_build_object('user_id', ap.user_id, 'username', ap.username, 'bib_number', ap.bib_number, 'league', ar.league)
      from public.athlete_profiles ap left join public.athlete_ratings ar on ar.user_id = ap.user_id and ar.discipline = ch.discipline
      where ap.user_id = ch.creator_id),
    'accepted', cnt.accepted, 'counting', cnt.counting, 'checked_in', cnt.checked_in, 'min_counted', (cr->>'min_counted')::int,
    'check_in_opens', ch.starts_at - make_interval(mins => (cr->>'check_in_opens_min')::int),
    'check_in_closes', ch.starts_at + make_interval(mins => (cr->>'check_in_closes_min')::int),
    'order_until', ch.starts_at + make_interval(hours => (cr->>'order_hours')::int),
    'confirm_until', ch.confirm_until, 'applied_at', ch.applied_at, 'rated', ch.rated, 'counted', ch.counted)
  || jsonb_build_object(
    'revision', case when is_creator then ch.revision end,
    'rejections', case when is_creator then ch.rejections end, 'max_rejections', (cr->>'max_rejections')::int,
    'last_rejection', case when is_creator and rej.reason is not null then jsonb_build_object('reason', rej.reason, 'note', rej.note, 'at', rej.created_at) end,
    'invite_code', case when is_creator then ch.invite_code end,
    'me', jsonb_build_object('status', mine.status, 'via', mine.via, 'code', case when mine.status = 'accepted' then mine.id end,
      'checked_in', mine.checked_in_at is not null, 'outcome', mine.outcome, 'place', mine.place,
      'confirmed', mine.confirmed_at is not null, 'disputed', mine.disputed_at is not null,
      'counts', public.peaq_has_peaq_race(uid, ch.discipline, ch.starts_at),
      'rated_this_month', mon.rated, 'xp_this_month', mon.xp,
      'rated', mine.rated, 'capped', mine.capped, 'rating_before', mine.rating_before, 'rating_after', mine.rating_after, 'xp', mine.xp),
    'stake', case when ch.kind = 'rated' and ch.status in ('pending','rejected','approved') then public.peaq_challenge_stake(ch, uid) end,
    'hidden', exists (select 1 from public.content_hides h where h.user_id = uid and h.target_type = 'challenge' and h.target_id = _id),
    'reported', exists (select 1 from public.content_reports cr2 where cr2.reporter_id = uid and cr2.target_type = 'challenge'
      and cr2.target_id = _id and cr2.status = 'open'),
    'participants', parts);
end $$;

-- Accetta una sfida (anche «In attesa di PEAQ»): da invitato, con il link, o dalla città se è aperta e approvata. Il
-- regolamento delle sfide si accetta ogni volta (mai già spuntato). Chi non ha una gara PEAQ entra lo stesso: corre, ma non
-- conta per il rating. Restituisce {status, already}. Errori: rules_not_accepted, not_found, closed, full.
create or replace function public.accept_challenge(_id uuid, _code text default null, _rules_accepted boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid; ch public.challenges%rowtype; acc text; mine public.challenge_participants%rowtype; taken integer;
begin
  uid := public.peaq_challenge_actor(true);
  if not coalesce(_rules_accepted, false) then raise exception 'rules_not_accepted'; end if;
  select * into ch from public.challenges cx where cx.id = _id for update;
  acc := public.peaq_challenge_access(ch, uid, _code);
  if acc is null then raise exception 'not_found'; end if;
  if ch.status not in ('pending','rejected','approved') or ch.starts_at <= now() then raise exception 'closed'; end if;
  select * into mine from public.challenge_participants q where q.challenge_id = _id and q.user_id = uid;
  if mine.status = 'accepted' then return jsonb_build_object('status', 'accepted', 'already', true); end if;
  select count(*) into taken from public.challenge_participants q where q.challenge_id = _id and q.status = 'accepted';
  if taken >= ch.places then raise exception 'full'; end if;
  if mine.id is null then
    insert into public.challenge_participants (challenge_id, user_id, status, via, responded_at, rules_accepted_at)
    values (_id, uid, 'accepted', case when acc = 'city' then 'city' else 'link' end, now(), now());
  else
    update public.challenge_participants set status = 'accepted', responded_at = now(), rules_accepted_at = now() where id = mine.id;
  end if;
  perform public.peaq_challenge_notify(_id, 'challenge_accepted', 'creator', uid);
  perform public.log_activity('challenge.accept', 'challenge', _id::text, jsonb_build_object('via', coalesce(mine.via, acc)));
  return jsonb_build_object('status', 'accepted', 'already', false);
end $$;

-- Rinuncia prima del via: l'invitato non accetta, chi aveva accettato scrive «Non vengo più» (e perde il check-in). Chi l'ha
-- creata non rinuncia: annulla la sfida. Errori: not_found, creator, closed.
create or replace function public.leave_challenge(_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid; ch public.challenges%rowtype; mine public.challenge_participants%rowtype;
begin
  uid := public.peaq_challenge_actor(false, true);
  select * into ch from public.challenges cx where cx.id = _id for update;
  select * into mine from public.challenge_participants q where q.challenge_id = _id and q.user_id = uid;
  if ch.id is null or mine.id is null then raise exception 'not_found'; end if;
  if ch.creator_id = uid then raise exception 'creator'; end if;
  if ch.status not in ('pending','rejected','approved') or ch.starts_at <= now() then raise exception 'closed'; end if;
  if mine.status not in ('invited','accepted') then return; end if;
  update public.challenge_participants set status = case when mine.status = 'accepted' then 'left' else 'declined' end,
    responded_at = now(), checked_in_at = null
  where id = mine.id;
  if mine.status = 'accepted' then perform public.peaq_challenge_notify(_id, 'challenge_left', 'creator', uid); end if;
  perform public.log_activity(case when mine.status = 'accepted' then 'challenge.leave' else 'challenge.decline' end, 'challenge', _id::text);
end $$;

-- Check-in al ritrovo: chi ha creato la sfida legge il QR (me.code) di chi ha accettato, se stesso compreso, da un'ora
-- prima a mezz'ora dopo il via, solo in una sfida approvata. Restituisce {user_id, username, bib_number, already}.
-- Errori: not_found, not_approved, too_early, too_late, invalid_code, other_challenge, not_accepted.
create or replace function public.challenge_check_in(_id uuid, _code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid; cr jsonb; ch public.challenges%rowtype; who public.challenge_participants%rowtype; prof public.athlete_profiles%rowtype;
  pid uuid; was boolean;
begin
  uid := public.peaq_challenge_actor(true);
  cr := public.peaq_rules()->'challenges';
  select * into ch from public.challenges cx where cx.id = _id for update;
  if ch.id is null or ch.creator_id is distinct from uid then raise exception 'not_found'; end if;
  if ch.status <> 'approved' then raise exception 'not_approved'; end if;
  if now() < ch.starts_at - make_interval(mins => (cr->>'check_in_opens_min')::int) then raise exception 'too_early'; end if;
  if now() > ch.starts_at + make_interval(mins => (cr->>'check_in_closes_min')::int) then raise exception 'too_late'; end if;
  if btrim(coalesce(_code, '')) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'invalid_code'; end if;
  pid := btrim(_code)::uuid;
  select * into who from public.challenge_participants q where q.id = pid;
  if who.id is null then raise exception 'invalid_code'; end if;
  if who.challenge_id <> _id then raise exception 'other_challenge'; end if;
  if who.status <> 'accepted' then raise exception 'not_accepted'; end if;
  was := who.checked_in_at is not null;
  if not was then
    update public.challenge_participants set checked_in_at = now() where id = pid;
    perform public.log_activity('challenge.check_in', 'challenge', _id::text, jsonb_build_object('user_id', who.user_id));
  end if;
  select * into prof from public.athlete_profiles ap where ap.user_id = who.user_id;
  return jsonb_build_object('user_id', who.user_id, 'username', prof.username, 'bib_number', prof.bib_number, 'already', was);
end $$;

-- Toglie un check-in fatto per sbaglio (stessi tempi del check-in). Errori come sopra, più not_checked_in.
create or replace function public.challenge_undo_check_in(_id uuid, _user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid; cr jsonb; ch public.challenges%rowtype;
begin
  uid := public.peaq_challenge_actor(true);
  cr := public.peaq_rules()->'challenges';
  select * into ch from public.challenges cx where cx.id = _id for update;
  if ch.id is null or ch.creator_id is distinct from uid then raise exception 'not_found'; end if;
  if ch.status <> 'approved' then raise exception 'not_approved'; end if;
  if now() < ch.starts_at - make_interval(mins => (cr->>'check_in_opens_min')::int) then raise exception 'too_early'; end if;
  if now() > ch.starts_at + make_interval(mins => (cr->>'check_in_closes_min')::int) then raise exception 'too_late'; end if;
  update public.challenge_participants set checked_in_at = null
  where challenge_id = _id and user_id = _user_id and status = 'accepted' and checked_in_at is not null;
  if not found then raise exception 'not_checked_in'; end if;
  perform public.log_activity('challenge.undo_check_in', 'challenge', _id::text, jsonb_build_object('user_id', _user_id));
end $$;

-- Dopo il via, chi ha creato la sfida scrive l'ordine d'arrivo (peaq_challenge_set_order), entro order_hours dal via. Si
-- può riscrivere finché non vale: le conferme ripartono e le 24 ore anche. Chi la scrive l'ha già confermata; gli altri
-- nell'ordine ricevono «Ordine da confermare». Quante righe. Errori: not_found, not_open, too_early, too_late, e quelli
-- dell'ordine.
create or replace function public.challenge_write_order(_id uuid, _rows jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare uid uuid; cr jsonb; ch public.challenges%rowtype; n integer;
begin
  uid := public.peaq_challenge_actor(true);
  cr := public.peaq_rules()->'challenges';
  select * into ch from public.challenges cx where cx.id = _id for update;
  if ch.id is null or ch.creator_id is distinct from uid then raise exception 'not_found'; end if;
  if ch.status not in ('approved','order') then raise exception 'not_open'; end if;
  if now() < ch.starts_at then raise exception 'too_early'; end if;
  if now() > ch.starts_at + make_interval(hours => (cr->>'order_hours')::int) then raise exception 'too_late'; end if;
  n := public.peaq_challenge_set_order(_id, _rows, false);
  update public.challenge_participants set confirmed_at = now() where challenge_id = _id and user_id = uid and outcome is not null;
  update public.challenges set status = 'order', order_at = now(),
    confirm_until = now() + make_interval(hours => (cr->>'confirm_hours')::int), updated_at = now()
  where id = _id;
  delete from public.notifications nt where nt.challenge_id = _id and nt.kind = 'challenge_order' and nt.read_at is null;
  perform public.peaq_challenge_notify(_id, 'challenge_order', 'order', uid);
  perform public.log_activity('challenge.order', 'challenge', _id::text, jsonb_build_object('rows', n, 'rewritten', ch.status = 'order'));
  return n;
end $$;

-- Conferma l'ordine d'arrivo (chi è nell'ordine). Quando tutti hanno confermato il risultato vale subito; altrimenti vale
-- da solo dopo confirm_hours. Restituisce {applied}. Errori: not_found, not_open.
create or replace function public.confirm_challenge_order(_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid; ch public.challenges%rowtype; mine public.challenge_participants%rowtype; applied boolean := false;
begin
  uid := public.peaq_challenge_actor(false);
  -- Prima il blocco del calcolo delle sfide, poi la sfida (stesso ordine di peaq_challenge_apply: niente stalli).
  perform pg_advisory_xact_lock(hashtext('peaq_challenges'));
  select * into ch from public.challenges cx where cx.id = _id for update;
  select * into mine from public.challenge_participants q where q.challenge_id = _id and q.user_id = uid;
  if ch.id is null or mine.id is null or mine.outcome is null then raise exception 'not_found'; end if;
  if ch.status <> 'order' or now() >= ch.confirm_until then raise exception 'not_open'; end if;
  if mine.confirmed_at is null then
    update public.challenge_participants set confirmed_at = now() where id = mine.id;
    perform public.log_activity('challenge.confirm', 'challenge', _id::text);
  end if;
  if not exists (select 1 from public.challenge_participants q where q.challenge_id = _id and q.outcome is not null and q.confirmed_at is null) then
    perform public.peaq_challenge_apply(_id, 'confirmed');
    applied := true;
  end if;
  return jsonb_build_object('applied', applied);
end $$;

-- «Non è giusto»: chi ha accettato (anche chi non è nell'ordine: «Manca qualcuno») ferma l'ordine d'arrivo prima che
-- valga; decide PEAQ e intanto il rating resta fermo. Motivo: place (il mio posto), missing (manca qualcuno), other; testo
-- facoltativo fino a 300 caratteri, lo legge solo PEAQ. Errori: not_found, creator, not_open, invalid_reason, invalid_text.
create or replace function public.dispute_challenge_order(_id uuid, _reason text, _text text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid; ch public.challenges%rowtype; mine public.challenge_participants%rowtype; d text := nullif(btrim(coalesce(_text, '')), '');
begin
  uid := public.peaq_challenge_actor(false);
  select * into ch from public.challenges cx where cx.id = _id for update;
  select * into mine from public.challenge_participants q where q.challenge_id = _id and q.user_id = uid;
  if ch.id is null or mine.id is null or mine.status <> 'accepted' then raise exception 'not_found'; end if;
  if ch.creator_id = uid then raise exception 'creator'; end if;
  if ch.status <> 'order' or now() >= ch.confirm_until then raise exception 'not_open'; end if;
  if _reason is null or _reason not in ('place','missing','other') then raise exception 'invalid_reason'; end if;
  if d is not null and char_length(d) > 300 then raise exception 'invalid_text'; end if;
  update public.challenge_participants set dispute_reason = _reason, dispute_text = d, disputed_at = now() where id = mine.id;
  update public.challenges set status = 'disputed', disputed_at = now(), updated_at = now() where id = _id;
  perform public.peaq_challenge_notify(_id, 'challenge_disputed', 'creator', uid);
  perform public.log_activity('challenge.dispute', 'challenge', _id::text, jsonb_build_object('reason', _reason));
end $$;

-- Le mie sfide: quelle che ho creato o accettato (anche passate), e gli inviti ancora aperti. Prima quelle in corso o in
-- programma (dalla più vicina), poi le passate (dalla più recente). Al massimo 100.
create or replace function public.my_challenges()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid;
begin
  uid := public.peaq_challenge_actor(false, true);
  return coalesce((select jsonb_agg(s.j order by s.live desc, case when s.live then s.starts_at end asc, s.starts_at desc) from (
    select cx.starts_at, cx.status in ('pending','rejected','approved','order','disputed') as live,
      jsonb_build_object('id', cx.id, 'kind', cx.kind, 'title', cx.title, 'starts_at', cx.starts_at, 'meeting_place', cx.meeting_place,
        'status', case when cx.status = 'rejected' and cx.creator_id is distinct from uid then 'pending' else cx.status end,
        'cancel_reason', cx.cancel_reason, 'mine', coalesce(cx.creator_id = uid, false), 'my_status', q.status, 'places', cx.places,
        'accepted', (select count(*)::int from public.challenge_participants q2 where q2.challenge_id = cx.id and q2.status = 'accepted'),
        'creator_username', ap.username,
        'to_confirm', cx.status = 'order' and q.outcome is not null and q.confirmed_at is null,
        'outcome', q.outcome, 'place', q.place, 'rated', q.rated, 'rating_before', q.rating_before, 'rating_after', q.rating_after,
        'xp', q.xp) as j
    from public.challenge_participants q
    join public.challenges cx on cx.id = q.challenge_id
    left join public.athlete_profiles ap on ap.user_id = cx.creator_id
    where q.user_id = uid
      and (q.status = 'accepted' or (q.status = 'invited' and cx.status in ('pending','rejected','approved') and cx.starts_at > now()))
      and not public.peaq_challenge_blocked(uid, cx.creator_id)
    order by cx.starts_at desc limit 100) s), '[]'::jsonb);
end $$;

-- Eventi › Sfide: le sfide approvate e in programma aperte agli atleti della mia città con un rating vicino al mio, che non
-- ho già accettato e non ho nascosto. Al massimo 50, dalla più vicina.
create or replace function public.open_challenges()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid;
begin
  uid := public.peaq_challenge_actor(false);
  return coalesce((select jsonb_agg(s.j order by s.starts_at) from (
    select cx.starts_at, jsonb_build_object('id', cx.id, 'kind', cx.kind, 'title', cx.title, 'starts_at', cx.starts_at,
        'meeting_place', cx.meeting_place, 'distance_m', cx.distance_m, 'laps', cx.laps, 'places', cx.places,
        'accepted', (select count(*)::int from public.challenge_participants q2 where q2.challenge_id = cx.id and q2.status = 'accepted'),
        'creator_username', ap.username, 'creator_league', ar.league) as j
    from public.challenges cx
    left join public.athlete_profiles ap on ap.user_id = cx.creator_id
    left join public.athlete_ratings ar on ar.user_id = cx.creator_id and ar.discipline = cx.discipline
    where cx.status = 'approved' and cx.open_city and cx.starts_at > now() and cx.creator_id is distinct from uid
      and public.peaq_challenge_near(cx, uid)
      and not exists (select 1 from public.challenge_participants q where q.challenge_id = cx.id and q.user_id = uid and q.status = 'accepted')
      and not exists (select 1 from public.content_hides h where h.user_id = uid and h.target_type = 'challenge' and h.target_id = cx.id)
      and not public.peaq_challenge_blocked(uid, cx.creator_id)
    order by cx.starts_at limit 50) s), '[]'::jsonb);
end $$;

-- Il testo degli avvisi delle sfide (come my_event_messages per le gare): titolo e giorno della sfida, body (il motivo
-- scritto da PEAQ, i campi cambiati, o perché è annullata) e, per un rifiuto, il motivo scelto.
create or replace function public.my_challenge_notices()
returns table (id uuid, challenge_id uuid, title text, starts_at timestamptz, body text, reason text)
language sql stable security definer set search_path = public as $$
  select nt.id, nt.challenge_id, cx.title, cx.starts_at, nt.body,
    -- Il rifiuto di quell'avviso: quello con lo stesso testo (l'avviso porta il testo di PEAQ), il più recente.
    case when nt.kind = 'challenge_rejected' then (select rv.reason from public.challenge_reviews rv
      where rv.challenge_id = nt.challenge_id and rv.decision = 'rejected' and rv.created_at <= nt.created_at
      order by (rv.note = nt.body) desc, rv.created_at desc, rv.id desc limit 1) end
  from public.notifications nt join public.challenges cx on cx.id = nt.challenge_id
  where nt.user_id = auth.uid() and nt.challenge_id is not null
  order by nt.created_at desc limit 50;
$$;

-- Segnala una sfida a PEAQ (chi la può aprire, non chi l'ha creata). Motivi delle segnalazioni dei club. Errori:
-- not_found, own_challenge, invalid_reason, invalid_details, too_many_reports.
create or replace function public.report_challenge(_id uuid, _reason text, _details text default null, _code text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid; ch public.challenges%rowtype; d text := nullif(btrim(coalesce(_details, '')), '');
begin
  uid := public.peaq_challenge_actor(false, true);
  select * into ch from public.challenges cx where cx.id = _id;
  if public.peaq_challenge_access(ch, uid, _code) is null then raise exception 'not_found'; end if;
  if ch.creator_id = uid then raise exception 'own_challenge'; end if;
  if _reason is null or _reason not in ('offensive','spam','harassment','fake','other') then raise exception 'invalid_reason'; end if;
  if d is not null and char_length(d) > 500 then raise exception 'invalid_details'; end if;
  insert into public.content_reports (reporter_id, target_type, target_id, reason, details) values (uid, 'challenge', _id, _reason, d)
  on conflict do nothing;
  if found then perform public.log_activity('content.report', 'challenge', _id::text, jsonb_build_object('reason', _reason)); end if;
end $$;

-- Nasconde per sé una sfida aperta alla città (non la propria); con _hidden = false si torna a vederla.
create or replace function public.hide_challenge(_id uuid, _hidden boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid; ch public.challenges%rowtype;
begin
  uid := public.peaq_challenge_actor(false, true);
  if not coalesce(_hidden, true) then
    delete from public.content_hides where user_id = uid and target_type = 'challenge' and target_id = _id;
    if found then perform public.log_activity('content.unhide', 'challenge', _id::text); end if;
    return;
  end if;
  select * into ch from public.challenges cx where cx.id = _id;
  if ch.id is null then raise exception 'not_found'; end if;
  if ch.creator_id = uid then raise exception 'own_challenge'; end if;
  insert into public.content_hides (user_id, target_type, target_id) values (uid, 'challenge', _id) on conflict do nothing;
  if found then perform public.log_activity('content.hide', 'challenge', _id::text); end if;
end $$;

-- ══ 7. Il risultato di una sfida: una volta sola, senza ritorno (scelta da confermare in docs/06).
-- _how: confirmed (tutti hanno confermato), time (24 ore passate: lo chiama il lavoro automatico), admin (deciso da PEAQ).
-- 1. Si aspettano le gare dei partecipanti in pubblicazione, in correzione o che si potrebbero annullare (stesso blocco di
--    admin_publish_results, admin_publish_correction e admin_unpublish_results), così nessuno sovrascrive il rating
--    dell'altro. Ordine dei blocchi, ovunque: sfide, poi la sfida, poi le gare, poi le righe del rating.
-- 2. Contano per il rating gli arrivati e i ritirati con una gara PEAQ finita prima della sfida. Il rating si muove solo in
--    una sfida con rating e con almeno min_counted di loro; altrimenti vale come amichevole.
-- 3. Per ognuno che conta: chi ha già rated_per_month sfide con rating nel mese resta un avversario con il rating fermo; per
--    gli altri la formula delle gare (ordine d'arrivo, ritirati ultimi e pari tra loro, atteso con la scala delle regole)
--    con K della sfida; poi al massimo ±band dal rating dopo l'ultima gara PEAQ (mai spingendo indietro chi è già fuori),
--    il pavimento (mai più di floor_below_start sotto il rating di partenza, senza alzare), 0–1000, e la lega con le
--    protezioni delle gare (promozione: gare protette; una sfida con rating consuma una gara protetta). Niente +150 XP
--    della promozione, niente +5 di benvenuto, la sfida non è tra le «prime 3 gare» e non cambia le gare con rating.
-- 4. XP: xp_finished a chi arriva, se nel mese ha avuto XP da meno di xp_per_month sfide; niente a chi si ritira.
-- 5. Avviso del risultato ad arrivati e ritirati, registro attività.
create or replace function public.peaq_challenge_apply(_id uuid, _how text)
returns void language plpgsql security definer set search_path = public as $$
declare ch public.challenges%rowtype; rules jsonb; cr jsonb; rr jsonb; rec record; evid uuid;
  order_ text[] := array['valle','collina','passo','cresta','vetta','peaq'];
  n integer; rated_ boolean; k numeric; raw integer; newr integer; anch integer; lo integer; hi integer; fl integer;
  nat text; cur text; prot smallint; prom boolean; xp_ integer; moved integer := 0; capped_n integer := 0; xp_given integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('peaq_challenges'));
  select * into ch from public.challenges cx where cx.id = _id for update;
  if _how = 'time' and (ch.id is null or ch.status <> 'order' or ch.confirm_until > now()) then return; end if;
  if ch.id is null or ch.status not in ('order','disputed') or (_how = 'confirmed' and ch.status <> 'order') then
    raise exception 'not_ready';
  end if;
  rules := public.peaq_rules(); cr := rules->'challenges'; rr := rules->'rating';
  if cr is null then raise exception 'no_rules'; end if;
  for evid in
    select distinct s.event_id from (
      select x.event_id from public.results x join public.challenge_participants q on q.user_id = x.user_id
      where q.challenge_id = _id and q.outcome in ('finished','dnf') and x.state = 'preview'
      union
      select (select l.event_id from public.results l where l.user_id = q.user_id and l.state = 'published'
              order by l.published_at desc nulls last limit 1)
      from public.challenge_participants q where q.challenge_id = _id and q.outcome in ('finished','dnf')
    ) s where s.event_id is not null order by 1
  loop
    perform pg_advisory_xact_lock(hashtext('peaq_event_' || evid::text));
  end loop;
  perform 1 from public.athlete_ratings ar
  where ar.discipline = ch.discipline
    and ar.user_id in (select q.user_id from public.challenge_participants q where q.challenge_id = _id and q.outcome in ('finished','dnf'))
  for update;

  update public.challenge_participants q set
    counted = coalesce(q.outcome in ('finished','dnf')
      and exists (select 1 from public.athlete_ratings ar where ar.user_id = q.user_id and ar.discipline = ch.discipline)
      and public.peaq_has_peaq_race(q.user_id, ch.discipline, ch.starts_at), false),
    rated = false, capped = false, xp = case when q.outcome is not null then 0 end,
    rating_before = null, rating_after = null, league_before = null, league_after = null, promoted = false, details = '{}'::jsonb
  where q.challenge_id = _id;
  select count(*) into n from public.challenge_participants q where q.challenge_id = _id and q.counted;
  rated_ := ch.kind = 'rated' and n >= (cr->>'min_counted')::int;
  k := (cr->>'k')::numeric;

  if rated_ then
    for rec in
      with g as (
        select q.id as pid, q.user_id as uid, case when q.outcome = 'finished' then q.place else 1000 end as pl,
          ar.rating as rb, ar.league as lb, ar.start_rating as st, ar.protection_left as pr, ar.rated_races as races
        from public.challenge_participants q
        join public.athlete_ratings ar on ar.user_id = q.user_id and ar.discipline = ch.discipline
        where q.challenge_id = _id and q.counted
      )
      select g.*,
        (select coalesce(sum(case when g.pl < o.pl then 1 when g.pl = o.pl then 0.5 else 0 end), 0) from g o where o.uid <> g.uid) as real_pts,
        (select coalesce(sum(1 / (1 + power(10::numeric, (o.rb - g.rb) / (rr->>'scale')::numeric))), 0) from g o where o.uid <> g.uid) as exp_pts
      from g
    loop
      if (select m.rated from public.peaq_challenge_month(rec.uid, ch.discipline, ch.starts_at, _id) m) >= (cr->>'rated_per_month')::int then
        update public.challenge_participants set capped = true, rating_before = rec.rb, rating_after = rec.rb,
          league_before = rec.lb, league_after = rec.lb
        where id = rec.pid;
        capped_n := capped_n + 1;
        continue;
      end if;
      raw := floor(k / (n - 1) * (rec.real_pts - rec.exp_pts) + 0.5)::int;
      anch := coalesce(public.peaq_challenge_anchor(rec.uid, ch.discipline), rec.rb);
      lo := least(rec.rb, anch - (cr->>'band')::int);
      hi := greatest(rec.rb, anch + (cr->>'band')::int);
      newr := least(greatest(rec.rb + raw, lo), hi);
      -- Il rating di partenza come nelle gare (peaq_compute_core): quello salvato, altrimenti il rating di adesso se non ha
      -- ancora gare con rating, altrimenti quello delle regole.
      fl := coalesce(rec.st, case when rec.races = 0 then rec.rb end, (rules->'start'->>'default')::int) - (rr->>'floor_below_start')::int;
      if newr < fl then newr := greatest(newr, least(rec.rb, fl)); end if;
      newr := least(greatest(newr, (rr->>'min')::int), (rr->>'max')::int);
      cur := rec.lb; prot := rec.pr; prom := false;
      nat := public.peaq_league_for(newr, rules);
      if array_position(order_, nat) > array_position(order_, cur) then
        cur := nat; prom := true; prot := (rules->'league'->>'protected_races')::smallint;
      else
        if array_position(order_, nat) < array_position(order_, cur) and prot = 0
           and newr < (rules->'leagues'->>cur)::int - (rules->'league'->>'relegation_margin')::int then
          cur := nat;
        end if;
        prot := greatest(prot - 1, 0)::smallint;
      end if;
      update public.athlete_ratings set rating = newr, league = cur, protection_left = prot, updated_at = now()
      where user_id = rec.uid and discipline = ch.discipline;
      insert into public.rating_history (user_id, discipline, challenge_id, rating_before, rating_after, reason, note)
      values (rec.uid, ch.discipline, _id, rec.rb, newr, 'challenge', left('Sfida «' || ch.title || '»', 500));
      update public.challenge_participants set rated = true, rating_before = rec.rb, rating_after = newr,
        league_before = rec.lb, league_after = cur, promoted = prom,
        details = jsonb_build_object('k', k, 'group', n, 'real', rec.real_pts, 'expected', round(rec.exp_pts, 3), 'raw', raw,
          'anchor', anch, 'band', jsonb_build_array(lo, hi), 'floor', fl, 'protection_after', prot)
      where id = rec.pid;
      moved := moved + 1;
    end loop;
  end if;

  -- XP: la «Nuova Tappa» che ne nasce non indica una gara (peaq_stage_notice legge peaq.xp_source).
  perform set_config('peaq.xp_source', 'challenge', true);
  for rec in select q.id as pid, q.user_id as uid from public.challenge_participants q where q.challenge_id = _id and q.outcome = 'finished' loop
    if (select m.xp from public.peaq_challenge_month(rec.uid, ch.discipline, ch.starts_at, _id) m) < (cr->>'xp_per_month')::int then
      xp_ := (cr->>'xp_finished')::int;
      insert into public.athlete_progression (user_id) values (rec.uid) on conflict do nothing;
      update public.athlete_progression set xp = xp + xp_, level = public.peaq_stage_for_xp(xp + xp_, rules), updated_at = now()
      where user_id = rec.uid;
      update public.challenge_participants set xp = xp_ where id = rec.pid;
      xp_given := xp_given + 1;
    end if;
  end loop;
  perform set_config('peaq.xp_source', '', true);

  update public.challenges set status = 'done', applied_at = now(), rated = rated_, counted = n,
    rules_version = (rules->>'version')::int, updated_at = now()
  where id = _id;
  perform public.peaq_challenge_notify(_id, 'challenge_result', 'classified');
  perform public.log_activity('challenge.apply', 'challenge', _id::text, jsonb_build_object('how', _how, 'rated', rated_,
    'counted', n, 'moved', moved, 'capped', capped_n, 'xp', xp_given, 'rules', (rules->>'version')::int));
end $$;

-- Avviso del pannello: negli ultimi _days giorni, chi nelle sfide con rating ha battuto almeno alert.opponents avversari
-- diversi ognuno in almeno alert.wins sfide, senza che nessuno di loro l'abbia mai battuto (contano solo i partecipanti
-- che contavano per il rating). Per ognuno: avversari con le vittorie, sfide, punti presi dalle sfide nel periodo.
create or replace function public.peaq_challenge_alerts(_days integer)
returns jsonb language sql stable security definer set search_path = public as $$
  with cfg as (
    select coalesce((public.peaq_rules()->'challenges'->'alert'->>'wins')::int, 3) as wins,
           coalesce((public.peaq_rules()->'challenges'->'alert'->>'opponents')::int, 3) as opps
  ),
  beat as (
    select w.user_id as winner, l.user_id as loser, cx.id as cid
    from public.challenges cx
    join public.challenge_participants w on w.challenge_id = cx.id and w.counted
    join public.challenge_participants l on l.challenge_id = cx.id and l.counted and l.user_id <> w.user_id
    where cx.status = 'done' and cx.rated and cx.applied_at > now() - make_interval(days => _days)
      and (case when w.outcome = 'finished' then w.place else 1000 end) < (case when l.outcome = 'finished' then l.place else 1000 end)
  ),
  pairs as (
    select b.winner, b.loser, count(distinct b.cid)::int as wins from beat b
    where not exists (select 1 from beat x where x.winner = b.loser and x.loser = b.winner)
    group by b.winner, b.loser
  ),
  flagged as (
    select p.winner, count(*)::int as n,
      jsonb_agg(jsonb_build_object('user_id', p.loser, 'username', ap.username, 'wins', p.wins) order by p.wins desc, ap.username) as opponents
    from pairs p cross join cfg left join public.athlete_profiles ap on ap.user_id = p.loser
    where p.wins >= cfg.wins
    group by p.winner, cfg.opps having count(*) >= cfg.opps
  )
  select coalesce(jsonb_agg(jsonb_build_object('user_id', f.winner, 'username', ap.username, 'bib_number', ap.bib_number,
      'opponents', f.opponents, 'challenges', (select count(distinct b.cid)::int from beat b where b.winner = f.winner),
      'gain', (select coalesce(sum(q.rating_after - q.rating_before), 0)::int from public.challenge_participants q
        join public.challenges cx on cx.id = q.challenge_id
        where q.user_id = f.winner and q.rated and cx.applied_at > now() - make_interval(days => _days)))
    order by f.n desc, ap.username), '[]'::jsonb)
  from flagged f left join public.athlete_profiles ap on ap.user_id = f.winner;
$$;

-- ══ 8. Lavoro automatico, ogni 10 minuti. Quante cose ha fatto.
--  1. Da guardare o rifiutate al momento del via: scadute (expired), con un avviso a chi l'ha creata e a chi ha accettato.
--  2. Approvate senza ordine d'arrivo order_hours dopo il via: senza risultato (no_result), con lo stesso avviso.
--  3. Ordine d'arrivo non contestato dopo confirm_hours: vale così (peaq_challenge_apply). Se una non riesce, si scrive nel
--     registro e si passa alla successiva.
--  4. Promemoria: dalle reminder_hour (ora italiana) del giorno prima, a chi ha accettato; una volta sola.
create or replace function public.peaq_cron_challenges()
returns integer language plpgsql security definer set search_path = public as $$
declare cr jsonb := public.peaq_rules()->'challenges'; rec record; d_expired integer := 0; d_noresult integer := 0;
  d_applied integer := 0; d_reminders integer := 0; n integer;
begin
  for rec in select cx.id from public.challenges cx where cx.status in ('pending','rejected') and cx.starts_at <= now() for update skip locked loop
    update public.challenges set status = 'expired', updated_at = now() where id = rec.id;
    perform public.peaq_challenge_notify(rec.id, 'challenge_cancelled', 'creator', null, 'expired');
    perform public.peaq_challenge_notify(rec.id, 'challenge_cancelled', 'accepted', null, 'expired');
    d_expired := d_expired + 1;
  end loop;
  for rec in select cx.id from public.challenges cx where cx.status = 'approved'
      and cx.starts_at + make_interval(hours => coalesce((cr->>'order_hours')::int, 48)) <= now() for update skip locked loop
    update public.challenges set status = 'no_result', updated_at = now() where id = rec.id;
    perform public.peaq_challenge_notify(rec.id, 'challenge_cancelled', 'creator', null, 'no_result');
    perform public.peaq_challenge_notify(rec.id, 'challenge_cancelled', 'accepted', null, 'no_result');
    d_noresult := d_noresult + 1;
  end loop;
  for rec in select cx.id from public.challenges cx where cx.status = 'order' and cx.confirm_until <= now() order by cx.confirm_until loop
    begin
      perform public.peaq_challenge_apply(rec.id, 'time');
      if exists (select 1 from public.challenges cx where cx.id = rec.id and cx.status = 'done') then d_applied := d_applied + 1; end if;
    exception when others then
      perform public.log_activity('system.challenge_apply_failed', 'challenge', rec.id::text, jsonb_build_object('error', sqlerrm));
    end;
  end loop;
  if extract(hour from now() at time zone 'Europe/Rome') >= coalesce((cr->>'reminder_hour')::int, 18) then
    insert into public.notifications (user_id, kind, challenge_id)
    select q.user_id, 'challenge_reminder', cx.id
    from public.challenges cx join public.challenge_participants q on q.challenge_id = cx.id and q.status = 'accepted'
    where cx.status = 'approved' and cx.starts_at > now()
      and (cx.starts_at at time zone 'Europe/Rome')::date = (now() at time zone 'Europe/Rome')::date + 1
    on conflict do nothing;
    get diagnostics d_reminders = row_count;
  end if;
  n := d_expired + d_noresult + d_applied + d_reminders;
  if n > 0 then
    perform public.log_activity('system.challenges', null, null, jsonb_build_object('expired', d_expired, 'no_result', d_noresult,
      'applied', d_applied, 'reminders', d_reminders));
  end if;
  return n;
end $$;

-- Chi ha creato una sfida elimina l'account: le sue sfide in programma si annullano e chi era invitato o aveva accettato
-- riceve un avviso. Non ferma mai l'eliminazione dell'account.
create or replace function public.peaq_challenge_creator_gone() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.creator_id is not null and new.creator_id is null and new.status in ('pending','rejected','approved') and new.starts_at > now() then
    new.status := 'cancelled'; new.cancel_reason := 'account_deleted'; new.cancelled_at := now(); new.updated_at := now();
    begin
      perform public.peaq_challenge_notify(new.id, 'challenge_cancelled', 'all', null, 'account_deleted');
    exception when others then null;
    end;
  end if;
  return new;
end $$;
create trigger peaq_challenge_creator_gone before update of creator_id on public.challenges
  for each row execute function public.peaq_challenge_creator_gone();

-- ══ 9. Funzioni per il pannello (solo admin). Ogni scrittura va nel registro attività.
-- Elenco delle sfide. _filter: to_review (da guardare, la più vecchia prima) · rejected · upcoming (approvate) · results
-- (ordine da confermare o contestato) · past (finite, annullate, scadute, senza risultato) · all. Al massimo 200.
create or replace function public.admin_challenges(_filter text default 'to_review')
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if _filter is null or _filter not in ('to_review','rejected','upcoming','results','past','all') then raise exception 'invalid_filter'; end if;
  return coalesce((select jsonb_agg(s.j order by s.sort_key) from (
    select case when _filter = 'to_review' then extract(epoch from cx.sent_at)
                when _filter in ('upcoming','results') then extract(epoch from cx.starts_at)
                else -extract(epoch from cx.starts_at) end as sort_key,
      jsonb_build_object('id', cx.id, 'title', cx.title, 'kind', cx.kind, 'status', cx.status, 'starts_at', cx.starts_at,
        'sent_at', cx.sent_at, 'revision', cx.revision, 'rejections', cx.rejections, 'places', cx.places, 'open_city', cx.open_city,
        'city', ci.name, 'meeting_place', cx.meeting_place,
        'accepted', (select count(*)::int from public.challenge_participants q where q.challenge_id = cx.id and q.status = 'accepted'),
        'creator', jsonb_build_object('user_id', cx.creator_id, 'username', ap.username, 'bib_number', ap.bib_number,
          'suspended', coalesce(cx.creator_id is not null and public.peaq_suspended(cx.creator_id), false)),
        'reports', (select count(*)::int from public.content_reports r where r.target_type = 'challenge' and r.target_id = cx.id and r.status = 'open'),
        'disputes', (select count(*)::int from public.challenge_participants q where q.challenge_id = cx.id and q.disputed_at is not null),
        'rated', cx.rated, 'counted', cx.counted) as j
    from public.challenges cx
    left join public.athlete_profiles ap on ap.user_id = cx.creator_id
    left join public.cities ci on ci.id = cx.city_id
    where case _filter
      when 'to_review' then cx.status = 'pending' and cx.starts_at > now()
      when 'rejected' then cx.status = 'rejected'
      when 'upcoming' then cx.status = 'approved'
      when 'results' then cx.status in ('order','disputed')
      when 'past' then cx.status in ('done','cancelled','expired','no_result')
      else true end
    order by 1 limit 200) s), '[]'::jsonb);
end $$;

-- Una sfida per il pannello: tutti i campi (tranne il codice del link), la scheda di chi l'ha creata, tutti i
-- partecipanti con check-in, ordine, conferme e contestazioni, le decisioni di PEAQ, le segnalazioni e gli avvisi su chi
-- l'ha creata.
create or replace function public.admin_challenge_detail(_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ch public.challenges%rowtype;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  select * into ch from public.challenges cx where cx.id = _id;
  if ch.id is null then raise exception 'not_found'; end if;
  return (to_jsonb(ch) - 'invite_code') || jsonb_build_object(
    'city', (select ci.name from public.cities ci where ci.id = ch.city_id),
    'creator', (select jsonb_build_object('user_id', ap.user_id, 'username', ap.username, 'bib_number', ap.bib_number,
        'city_id', ap.city_id, 'rating', ar.rating, 'league', ar.league, 'created_at', ap.created_at,
        'suspended', public.peaq_suspended(ap.user_id),
        'peaq_races', (select count(*)::int from public.results x where x.user_id = ap.user_id and x.state = 'published' and x.status = 'finished'),
        'challenges', (select jsonb_build_object('created', count(*)::int, 'approved', (count(*) filter (where cx.approved_at is not null))::int,
            'rejections', coalesce(sum(cx.rejections), 0)::int, 'cancelled', (count(*) filter (where cx.status = 'cancelled'))::int)
          from public.challenges cx where cx.creator_id = ap.user_id))
      from public.athlete_profiles ap left join public.athlete_ratings ar on ar.user_id = ap.user_id and ar.discipline = ch.discipline
      where ap.user_id = ch.creator_id),
    'participants', coalesce((select jsonb_agg(jsonb_build_object('user_id', q.user_id, 'username', ap.username,
        'bib_number', ap.bib_number, 'league', ar.league, 'rating', ar.rating, 'status', q.status, 'via', q.via,
        'counts', public.peaq_has_peaq_race(q.user_id, ch.discipline, ch.starts_at),
        'checked_in_at', q.checked_in_at, 'outcome', q.outcome, 'place', q.place, 'confirmed_at', q.confirmed_at,
        'dispute_reason', q.dispute_reason, 'dispute_text', q.dispute_text, 'disputed_at', q.disputed_at,
        'counted', q.counted, 'rated', q.rated, 'capped', q.capped, 'rating_before', q.rating_before, 'rating_after', q.rating_after,
        'league_before', q.league_before, 'league_after', q.league_after, 'promoted', q.promoted, 'xp', q.xp)
        order by (q.status = 'accepted') desc, (q.outcome is null), q.place nulls last, ap.username)
      from public.challenge_participants q join public.athlete_profiles ap on ap.user_id = q.user_id
      left join public.athlete_ratings ar on ar.user_id = q.user_id and ar.discipline = ch.discipline
      where q.challenge_id = _id), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('decision', rv.decision, 'reason', rv.reason, 'note', rv.note,
        'checks', rv.checks, 'revision', rv.revision, 'admin', ad.username, 'at', rv.created_at) order by rv.created_at, rv.id)
      from public.challenge_reviews rv left join public.athlete_profiles ad on ad.user_id = rv.admin_id where rv.challenge_id = _id), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'status', r.status, 'reason', r.reason, 'details', r.details,
        'reporter', rp.username, 'at', r.created_at) order by (r.status = 'open') desc, r.created_at desc)
      from public.content_reports r left join public.athlete_profiles rp on rp.user_id = r.reporter_id
      where r.target_type = 'challenge' and r.target_id = _id), '[]'::jsonb),
    'alerts', coalesce((select jsonb_agg(al.value) from jsonb_array_elements(public.peaq_challenge_alerts(
        coalesce((public.peaq_rules()->'challenges'->'alert'->>'days')::int, 90))) al
      where al.value->>'user_id' = ch.creator_id::text), '[]'::jsonb));
end $$;

-- Approva la versione guardata (_revision) di una sfida da guardare, con i cinque controlli spuntati: day (di giorno),
-- early (almeno 3 giorni prima), place (posto pubblico e senza traffico), route (percorso misurato e sicuro), texts (nome e
-- messaggio corretti). Avvisa chi l'ha creata, gli invitati e chi ha accettato.
-- Errori: forbidden, not_found, not_pending, changed (chi l'ha creata l'ha cambiata intanto), too_late, checks_missing.
create or replace function public.admin_approve_challenge(_id uuid, _revision integer, _checks jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare ch public.challenges%rowtype;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  select * into ch from public.challenges cx where cx.id = _id for update;
  if ch.id is null then raise exception 'not_found'; end if;
  if ch.status <> 'pending' then raise exception 'not_pending'; end if;
  if ch.revision is distinct from _revision then raise exception 'changed'; end if;
  if ch.starts_at <= now() then raise exception 'too_late'; end if;
  if _checks is null or jsonb_typeof(_checks) <> 'object'
     or exists (select 1 from unnest(array['day','early','place','route','texts']) ck where (_checks->ck) is distinct from 'true'::jsonb) then
    raise exception 'checks_missing';
  end if;
  update public.challenges set status = 'approved', approved_at = now(), approved_by = auth.uid(), updated_at = now() where id = _id;
  insert into public.challenge_reviews (challenge_id, revision, decision, checks, admin_id) values (_id, ch.revision, 'approved', _checks, auth.uid());
  perform public.peaq_challenge_notify(_id, 'challenge_approved', 'creator');
  perform public.peaq_challenge_notify(_id, 'challenge_approved', 'all');
  perform public.log_activity('challenge.approve', 'challenge', _id::text, jsonb_build_object('revision', ch.revision));
end $$;

-- Rifiuta la versione guardata con il motivo (place, time, route, texts, other) e un testo (1–300) che vede solo chi l'ha
-- creata. Al rifiuto numero max_rejections la sfida si annulla e invitati e chi ha accettato ricevono un avviso.
-- Restituisce {rejections, final}. Errori: forbidden, invalid_reason, invalid_note, not_found, not_pending, changed.
create or replace function public.admin_reject_challenge(_id uuid, _revision integer, _reason text, _note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare ch public.challenges%rowtype; note_ text := nullif(btrim(coalesce(_note, '')), ''); final_ boolean;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if _reason is null or _reason not in ('place','time','route','texts','other') then raise exception 'invalid_reason'; end if;
  if note_ is null or char_length(note_) > 300 then raise exception 'invalid_note'; end if;
  select * into ch from public.challenges cx where cx.id = _id for update;
  if ch.id is null then raise exception 'not_found'; end if;
  if ch.status <> 'pending' then raise exception 'not_pending'; end if;
  if ch.revision is distinct from _revision then raise exception 'changed'; end if;
  final_ := ch.rejections + 1 >= coalesce((public.peaq_rules()->'challenges'->>'max_rejections')::int, 3);
  insert into public.challenge_reviews (challenge_id, revision, decision, reason, note, admin_id)
  values (_id, ch.revision, 'rejected', _reason, note_, auth.uid());
  update public.challenges set rejections = rejections + 1, updated_at = now(),
    status = case when final_ then 'cancelled' else 'rejected' end,
    cancel_reason = case when final_ then 'rejected' end, cancelled_at = case when final_ then now() end,
    cancelled_by = case when final_ then auth.uid() end
  where id = _id;
  perform public.peaq_challenge_notify(_id, 'challenge_rejected', 'creator', null, note_);
  if final_ then perform public.peaq_challenge_notify(_id, 'challenge_cancelled', 'all', null, 'rejected'); end if;
  perform public.log_activity('challenge.reject', 'challenge', _id::text,
    jsonb_build_object('reason', _reason, 'rejections', ch.rejections + 1, 'final', final_));
  return jsonb_build_object('rejections', ch.rejections + 1, 'final', final_);
end $$;

-- PEAQ annulla una sfida non ancora finita (anche approvata, o con l'ordine d'arrivo da confermare o contestato: allora
-- nessun risultato), con un motivo (1–300) che resta nella sfida. Avvisa tutti. Errori: forbidden, invalid_note,
-- not_found, not_cancellable.
create or replace function public.admin_cancel_challenge(_id uuid, _note text)
returns void language plpgsql security definer set search_path = public as $$
declare ch public.challenges%rowtype; note_ text := nullif(btrim(coalesce(_note, '')), '');
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if note_ is null or char_length(note_) > 300 then raise exception 'invalid_note'; end if;
  select * into ch from public.challenges cx where cx.id = _id for update;
  if ch.id is null then raise exception 'not_found'; end if;
  if ch.status not in ('pending','rejected','approved','order','disputed') then raise exception 'not_cancellable'; end if;
  update public.challenges set status = 'cancelled', cancel_reason = 'admin', cancelled_at = now(), cancelled_by = auth.uid(),
    resolution_note = note_, updated_at = now()
  where id = _id;
  perform public.peaq_challenge_notify(_id, 'challenge_cancelled', 'creator', null, 'admin');
  perform public.peaq_challenge_notify(_id, 'challenge_cancelled', 'all', null, 'admin');
  perform public.log_activity('challenge.admin_cancel', 'challenge', _id::text, jsonb_build_object('status_before', ch.status, 'note', note_));
end $$;

-- PEAQ decide un ordine d'arrivo da confermare o contestato: con _rows lo riscrive (chiunque abbia accettato, anche senza
-- check-in: «Manca qualcuno»), senza _rows vale com'è; il risultato si applica subito. Se chi l'ha creata non ha scritto
-- l'ordine, PEAQ lo può scrivere dopo il via finché la sfida è approvata. Nota facoltativa (fino a 500).
-- Errori: forbidden, invalid_note, not_found, not_open, e quelli dell'ordine.
create or replace function public.admin_resolve_challenge(_id uuid, _rows jsonb default null, _note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare ch public.challenges%rowtype; note_ text := nullif(btrim(coalesce(_note, '')), '');
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if note_ is not null and char_length(note_) > 500 then raise exception 'invalid_note'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_challenges'));
  select * into ch from public.challenges cx where cx.id = _id for update;
  if ch.id is null then raise exception 'not_found'; end if;
  if ch.status not in ('order','disputed') and not (ch.status = 'approved' and ch.starts_at <= now() and _rows is not null) then
    raise exception 'not_open';
  end if;
  if _rows is not null then perform public.peaq_challenge_set_order(_id, _rows, true); end if;
  update public.challenges set status = case when status = 'approved' then 'order' else status end, order_at = coalesce(order_at, now()),
    resolution_note = coalesce(note_, resolution_note), updated_at = now()
  where id = _id;
  perform public.peaq_challenge_apply(_id, 'admin');
  perform public.log_activity('challenge.resolve', 'challenge', _id::text,
    jsonb_build_object('status_before', ch.status, 'rewritten', _rows is not null, 'note', note_));
end $$;

-- Gli avvisi del pannello (vedi peaq_challenge_alerts), sugli ultimi alert.days giorni.
create or replace function public.admin_challenge_alerts()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return public.peaq_challenge_alerts(coalesce((public.peaq_rules()->'challenges'->'alert'->>'days')::int, 90));
end $$;

-- ══ 10. Funzioni esistenti ricreate: stessa firma, un solo cambio ciascuna (segnato «Blocco 55»).
-- my_notifications. Ultima versione: blocco 44. Cambio: l'avviso di una sfida (challenge_id) si vede anche se chi l'ha
-- mandato ha il profilo non pubblico (nella sfida ci si vede per nome utente), mai se c'è un blocco. Stesse colonne.
create or replace function public.my_notifications()
returns table (id uuid, kind text, actor_id uuid, actor_username text, unread boolean, created_at timestamptz, event_id uuid, event_title text)
language sql stable security definer set search_path = public as $$
  select n.id, n.kind, n.actor_id, p.username, n.read_at is null, n.created_at, n.event_id, e.title
  from public.notifications n
  left join public.athlete_profiles p on p.user_id = n.actor_id
  left join public.events e on e.id = n.event_id
  where n.user_id = auth.uid() and (n.actor_id is null or public.athlete_visible(n.actor_id)
    -- Blocco 55: gli avvisi delle sfide anche da chi ha il profilo non pubblico, mai da chi è bloccato o sospeso.
    or (n.challenge_id is not null and not public.peaq_challenge_blocked(auth.uid(), n.actor_id) and not public.peaq_suspended(n.actor_id)))
  order by n.created_at desc limit 50;
$$;
revoke execute on function public.my_notifications() from public, anon;
grant execute on function public.my_notifications() to authenticated;

-- peaq_stage_notice («Nuova Tappa»). Ultima versione: blocco 44. Cambio: anche gli XP di una sfida (peaq.xp_source =
-- 'challenge') non sono della gara in pubblicazione, come quelli dell'invito: l'avviso non indica gara né XP.
create or replace function public.peaq_stage_notice() returns trigger language plpgsql security definer set search_path = public as $$
declare before integer := 1; ev uuid; gained integer;
begin
  if tg_op = 'UPDATE' then before := old.level; end if;
  begin
    if new.level > before then
      if tg_op = 'UPDATE' and new.xp > old.xp and coalesce(current_setting('peaq.xp_source', true), '') not in ('invite', 'challenge') then
        ev := public.peaq_event_being_published(new.user_id);
        if ev is not null then gained := new.xp - old.xp; end if;
      end if;
      insert into public.notifications (user_id, kind, stage, event_id, xp_gained) values (new.user_id, 'new_stage', new.level, ev, gained);
    elsif new.level < before then
      delete from public.notifications where user_id = new.user_id and kind = 'new_stage' and stage > new.level;
    end if;
  exception when others then null;
  end;
  return new;
end $$;

-- admin_attention («Da sistemare»). Ultima versione: blocco 31. Cambio: la chiave challenges, con le sfide da guardare
-- ({n, oldest}: la più vecchia mandata), quelle contestate, quelle con segnalazioni aperte e gli avvisi.
create or replace function public.admin_attention()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return public.peaq_attention_base() || jsonb_build_object(
    'membership_requests', (select jsonb_build_object('n', count(*)::int, 'oldest', min(r.created_at)) from public.membership_requests r where r.status = 'received'),
    -- Blocco 55: le sfide.
    'challenges', jsonb_build_object(
      'to_review', (select jsonb_build_object('n', count(*)::int, 'oldest', min(cx.sent_at)) from public.challenges cx where cx.status = 'pending' and cx.starts_at > now()),
      'disputed', (select count(*)::int from public.challenges cx where cx.status = 'disputed'),
      'reports', (select count(distinct r.target_id)::int from public.content_reports r where r.status = 'open' and r.target_type = 'challenge'),
      'alerts', jsonb_array_length(public.peaq_challenge_alerts(coalesce((public.peaq_rules()->'challenges'->'alert'->>'days')::int, 90)))));
end $$;
revoke execute on function public.admin_attention() from public, anon;
grant execute on function public.admin_attention() to authenticated;

-- peaq_correction_plan. Ultima versione: blocco 45. Cambio: «gare dopo» (later) comprende anche una sfida con rating che
-- ha mosso il rating dell'atleta in quello sport dopo la pubblicazione della gara: la correzione allora sposta il rating di
-- adesso della differenza (adjust) invece di rimettere il valore calcolato, che cancellerebbe quello che la sfida ha mosso.
create or replace function public.peaq_correction_plan(_event_id uuid)
returns table (user_id uuid, status text, entered_place integer, entered_lap smallint, place integer, km numeric, classified integer, rated boolean,
  rating_before integer, rating_after integer, league_before text, league_after text, promoted boolean, first_race boolean,
  xp integer, xp_lines jsonb, stage_after integer,
  old_id uuid, old_status text, old_place integer, old_rating_after integer, old_league_after text, old_xp integer, old_rated boolean, old_registration_status text,
  later boolean, todo text, now_rating integer, new_rating integer, new_league text, new_rated_races integer, new_protection smallint, new_start integer,
  diff integer, rated_change integer)
language plpgsql stable security definer set search_path = public as $$
declare e public.events%rowtype; rules jsonb; now_rules jsonb; c record; p public.results%rowtype; a public.athlete_ratings%rowtype; b jsonb;
  order_ text[] := array['valle','collina','passo','cresta','vetta','peaq']; nat text; old_fin boolean; new_fin boolean;
begin
  select * into e from public.events ev where ev.id = _event_id;
  if e.id is null then return; end if;
  rules := public.peaq_rules_for(e.rules_version);
  now_rules := public.peaq_rules();
  for c in select * from public.peaq_compute_core(_event_id, false, rules, true) loop
    -- Blocco 45 (P14): l'avversario fisso senza nome resta com'è.
    if c.user_id is null then continue; end if;
    select * into p from public.results x where x.event_id = _event_id and x.user_id = c.user_id and x.state = 'published';
    select * into a from public.athlete_ratings r where r.user_id = c.user_id and r.discipline = e.discipline;
    b := p.details->'before';
    user_id := c.user_id; status := c.status; place := c.place; km := c.km; classified := c.classified; rated := c.rated;
    rating_before := c.rating_before; rating_after := c.rating_after; league_before := c.league_before; league_after := c.league_after;
    promoted := c.promoted; first_race := c.first_race; xp := c.xp; xp_lines := c.xp_lines; stage_after := c.stage_after;
    select x.position_wave, x.eliminated_lap into entered_place, entered_lap from public.results x
    where x.event_id = _event_id and x.user_id = c.user_id and x.state = 'preview';
    old_id := p.id; old_status := p.status; old_place := p.position_wave; old_rating_after := p.rating_after; old_league_after := p.league_after;
    old_xp := coalesce(p.xp_earned, 0); old_rated := coalesce((p.details->>'rated')::boolean, false); old_registration_status := p.details->>'registration_status';
    later := exists (select 1 from public.results l where l.user_id = c.user_id and l.discipline = p.discipline and l.state = 'published'
                     and l.event_id <> _event_id and l.published_at > p.published_at)
      -- Blocco 55: anche una sfida che ha mosso il suo rating dopo la pubblicazione di questa gara.
      or exists (select 1 from public.challenge_participants cq join public.challenges cz on cz.id = cq.challenge_id
                 where cq.user_id = c.user_id and cq.rated and cz.discipline = p.discipline and cz.applied_at > p.published_at);
    now_rating := a.rating;
    old_fin := p.status in ('finished','dnf'); new_fin := c.status in ('finished','dnf');
    -- La differenza tra la nuova e la vecchia variazione di questa gara, e tra gara con rating sì / no.
    diff := (c.rating_after - c.rating_before) - (coalesce(p.rating_after, p.rating_before) - p.rating_before);
    rated_change := c.rated::int - old_rated::int;
    todo := 'none'; new_rating := a.rating; new_league := a.league; new_rated_races := a.rated_races; new_protection := a.protection_left; new_start := a.start_rating;
    if not later then
      if new_fin then
        todo := 'set'; new_rating := c.rating_after; new_league := c.league_after; new_rated_races := c.rated_races_after;
        new_protection := c.protection_after; new_start := c.start_after;
      elsif old_fin then
        -- Dal blocco 45 (P17) before è lo stato vero di prima, anche con la lega scelta.
        if coalesce((b->>'had_row')::boolean, false) then
          todo := 'restore'; new_rating := (b->>'rating')::int; new_league := b->>'league'; new_rated_races := (b->>'rated_races')::int;
          new_protection := (b->>'protection_left')::smallint; new_start := (b->>'start_rating')::int;
        else
          todo := 'delete'; new_rating := null; new_league := null; new_rated_races := null; new_protection := null; new_start := null;
        end if;
      end if;
    elsif a.user_id is null then
      -- Gare dopo, ma tutte senza arrivo: la riga del rating nasce adesso, da questa gara.
      if new_fin then
        todo := 'set'; new_rating := c.rating_after; new_league := c.league_after; new_rated_races := c.rated_races_after;
        new_protection := c.protection_after; new_start := c.start_after;
      end if;
    else
      if diff <> 0 or rated_change <> 0 then
        todo := 'adjust';
        new_rating := least(greatest(a.rating + diff, (now_rules->'rating'->>'min')::int), (now_rules->'rating'->>'max')::int);
        new_rated_races := greatest(a.rated_races + rated_change, 0);
        nat := public.peaq_league_for(new_rating, now_rules);
        if array_position(order_, nat) > array_position(order_, a.league) then
          new_league := nat; new_protection := (now_rules->'league'->>'protected_races')::smallint;
        elsif array_position(order_, nat) < array_position(order_, a.league) and a.protection_left = 0
          and new_rating < (now_rules->'leagues'->>a.league)::int - (now_rules->'league'->>'relegation_margin')::int then
          new_league := nat;
        end if;
      end if;
    end if;
    return next;
  end loop;
end $$;
revoke execute on function public.peaq_correction_plan(uuid) from public, anon, authenticated;

-- admin_unpublish_results. Ultima versione: blocco 45. Cambio: errore later_results anche quando una sfida ha mosso il
-- rating di uno dei suoi atleti dopo la pubblicazione (annullare rimetterebbe il rating di prima della gara e
-- cancellerebbe quello che la sfida ha mosso). Si corregge con la correzione, come per le gare dopo.
create or replace function public.admin_unpublish_results(_event_id uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare rules jsonb; x public.results%rowtype; b jsonb; n integer := 0;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  rules := public.peaq_rules();
  if not exists (select 1 from public.results r where r.event_id = _event_id and r.state = 'published') then raise exception 'not_published'; end if;
  -- Blocco 44 (P76): gare pubblicate dopo in qualsiasi sport (XP, gare finite e «prima gara» sono di tutti gli sport).
  if exists (select 1 from public.results r join public.results l on l.user_id = r.user_id
             and l.state = 'published' and l.event_id <> r.event_id and l.published_at > r.published_at
             where r.event_id = _event_id and r.state = 'published') then raise exception 'later_results'; end if;
  -- Blocco 55: anche una sfida che ha mosso il rating di uno dei suoi atleti dopo la pubblicazione.
  if exists (select 1 from public.results r join public.challenge_participants cq on cq.user_id = r.user_id and cq.rated
             join public.challenges cz on cz.id = cq.challenge_id and cz.discipline = r.discipline and cz.applied_at > r.published_at
             where r.event_id = _event_id and r.state = 'published') then raise exception 'later_results'; end if;
  delete from public.results where event_id = _event_id and state = 'preview';

  for x in select * from public.results r where r.event_id = _event_id and r.state = 'published' loop
    -- Blocco 45 (P14): senza nome non c'è niente da rimettere; la riga resta com'è, in anteprima.
    if x.user_id is null then
      update public.results set state = 'preview', published_at = null where id = x.id;
      n := n + 1;
      continue;
    end if;
    b := x.details->'before';
    if x.status in ('finished','dnf') then
      if (b->>'had_row')::boolean then
        update public.athlete_ratings set rating = (b->>'rating')::int, league = b->>'league', start_rating = (b->>'start_rating')::int,
          rated_races = (b->>'rated_races')::int, protection_left = (b->>'protection_left')::smallint,
          provisional = (b->>'rated_races')::int < placement_races_required,
          placement_races_completed = least((b->>'rated_races')::int, placement_races_required)::smallint, updated_at = now()
        where user_id = x.user_id and discipline = x.discipline;
      else
        delete from public.athlete_ratings where user_id = x.user_id and discipline = x.discipline;
      end if;
      update public.athlete_progression set xp = greatest(xp - coalesce(x.xp_earned, 0), 0),
        level = public.peaq_stage_for_xp(greatest(xp - coalesce(x.xp_earned, 0), 0), rules),
        events_completed = greatest(events_completed - case when x.status = 'finished' then 1 else 0 end, 0), updated_at = now()
      where user_id = x.user_id;
    end if;
    update public.registrations set status = coalesce(x.details->>'registration_status', status), updated_at = now()
    where event_id = _event_id and user_id = x.user_id;
    update public.results set state = 'preview', published_at = null, position_wave = (x.details->>'entered_place')::int,
      rating_before = null, rating_after = null, xp_earned = null, league_before = null, league_after = null, details = '{}'::jsonb
    where id = x.id;
    n := n + 1;
  end loop;
  delete from public.rating_history where event_id = _event_id and reason in ('race', 'correction');
  delete from public.notifications where event_id = _event_id and kind = 'race_result';
  -- Blocco 44 (P77): nessuno risulta più «non partito» in questa gara: via gli avvisi di assenza (tornano se si ripubblica).
  delete from public.notifications where event_id = _event_id and kind in ('absence_warning', 'absence_pause');
  perform public.log_activity('results.unpublish', 'event', _event_id::text, jsonb_build_object('athletes', n));
  return n;
end $$;
revoke execute on function public.admin_unpublish_results(uuid) from public, anon;
grant execute on function public.admin_unpublish_results(uuid) to authenticated;

-- admin_results_history. Ultima versione: blocco 44. Cambio: atleti bloccati e «cosa blocca» comprendono le sfide che
-- bloccano l'annullamento (stesso controllo di admin_unpublish_results), con il titolo «Sfida: …» (event_id vuoto).
create or replace function public.admin_results_history(_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'published', exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'published'),
    'published_at', (select max(x.published_at) from public.results x where x.event_id = _event_id and x.state = 'published'),
    'athletes', (select count(*)::int from public.results x where x.event_id = _event_id and x.state = 'published'),
    -- Lo stesso controllo di admin_unpublish_results (errore later_results): dal blocco 44 in qualsiasi sport.
    'blocked_athletes', (select count(distinct r.user_id)::int from public.results r
      where r.event_id = _event_id and r.state = 'published'
        and (exists (select 1 from public.results l where l.user_id = r.user_id and l.state = 'published'
               and l.event_id <> r.event_id and l.published_at > r.published_at)
          -- Blocco 55: anche le sfide che hanno mosso il rating dopo la pubblicazione.
          or exists (select 1 from public.challenge_participants cq join public.challenges cz on cz.id = cq.challenge_id
               where cq.user_id = r.user_id and cq.rated and cz.discipline = r.discipline and cz.applied_at > r.published_at))),
    'blocking', coalesce((select jsonb_agg(jsonb_build_object('event_id', s.id, 'title', s.title, 'athletes', s.n) order by s.title)
      from (select ev.id, ev.title, count(distinct l.user_id)::int as n from public.results r
        join public.results l on l.user_id = r.user_id and l.state = 'published'
          and l.event_id <> r.event_id and l.published_at > r.published_at
        join public.events ev on ev.id = l.event_id
        where r.event_id = _event_id and r.state = 'published' group by ev.id, ev.title
        union all
        -- Blocco 55: le sfide.
        select null::uuid, 'Sfida: ' || cz.title, count(distinct cq.user_id)::int from public.results r
        join public.challenge_participants cq on cq.user_id = r.user_id and cq.rated
        join public.challenges cz on cz.id = cq.challenge_id and cz.discipline = r.discipline and cz.applied_at > r.published_at
        where r.event_id = _event_id and r.state = 'published' group by cz.id, cz.title) s), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object('at', h.created_at, 'actor', h.username, 'action', h.action, 'details', h.details) order by h.id desc)
      from (select l.id, l.created_at, a.username, l.action, l.details from public.activity_log l
        left join public.athlete_profiles a on a.user_id = l.actor_id
        where l.target_type = 'event' and l.target_id = _event_id::text and l.action like 'results.%'
        order by l.id desc limit 50) h), '[]'::jsonb));
end $$;
revoke execute on function public.admin_results_history(uuid) from public, anon;
grant execute on function public.admin_results_history(uuid) to authenticated;

-- ══ 11. Lavoro automatico: ogni 10 minuti (scadenze, risultati dopo 24 ore, promemoria del giorno prima).
select cron.unschedule(jobname) from cron.job where jobname = 'peaq-sfide';
select cron.schedule('peaq-sfide', '*/10 * * * *', 'select public.peaq_cron_challenges()');

-- ══ 12. Permessi. Le funzioni interne non si chiamano dall'app; quelle per atleti e pannello solo con l'accesso (il
-- pannello controlla anche il ruolo admin).
revoke execute on function
  public.peaq_challenges_on(), public.peaq_challenge_text(text), public.peaq_has_peaq_race(uuid, text, timestamptz),
  public.peaq_challenge_anchor(uuid, text), public.peaq_challenge_month(uuid, text, timestamptz, uuid),
  public.peaq_challenge_actor(boolean, boolean), public.peaq_challenge_blocked(uuid, uuid),
  public.peaq_challenge_near(public.challenges, uuid), public.peaq_challenge_access(public.challenges, uuid, text),
  public.peaq_challenge_code(), public.peaq_challenge_candidates(uuid),
  public.peaq_challenge_check(text, text, text, timestamptz, text, integer, integer, text, text, integer, uuid, jsonb),
  public.peaq_challenge_notify(uuid, text, text, uuid, text), public.peaq_challenge_stake(public.challenges, uuid),
  public.peaq_challenge_set_order(uuid, jsonb, boolean), public.peaq_challenge_apply(uuid, text),
  public.peaq_challenge_alerts(integer), public.peaq_cron_challenges(), public.peaq_challenge_creator_gone()
from public, anon, authenticated;

revoke execute on function
  public.my_challenge_status(),
  public.create_challenge(text, text, timestamptz, text, integer, integer, boolean, boolean, text, text, integer),
  public.update_challenge(uuid, text, text, timestamptz, text, integer, integer, boolean, text, text, integer),
  public.cancel_challenge(uuid), public.challenge_invite_candidates(uuid), public.invite_to_challenge(uuid, uuid[]),
  public.challenge_detail(uuid, text), public.accept_challenge(uuid, text, boolean), public.leave_challenge(uuid),
  public.challenge_check_in(uuid, text), public.challenge_undo_check_in(uuid, uuid), public.challenge_write_order(uuid, jsonb),
  public.confirm_challenge_order(uuid), public.dispute_challenge_order(uuid, text, text), public.my_challenges(),
  public.open_challenges(), public.my_challenge_notices(), public.report_challenge(uuid, text, text, text),
  public.hide_challenge(uuid, boolean),
  public.admin_challenges(text), public.admin_challenge_detail(uuid), public.admin_approve_challenge(uuid, integer, jsonb),
  public.admin_reject_challenge(uuid, integer, text, text), public.admin_cancel_challenge(uuid, text),
  public.admin_resolve_challenge(uuid, jsonb, text), public.admin_challenge_alerts()
from public, anon;
grant execute on function
  public.my_challenge_status(),
  public.create_challenge(text, text, timestamptz, text, integer, integer, boolean, boolean, text, text, integer),
  public.update_challenge(uuid, text, text, timestamptz, text, integer, integer, boolean, text, text, integer),
  public.cancel_challenge(uuid), public.challenge_invite_candidates(uuid), public.invite_to_challenge(uuid, uuid[]),
  public.challenge_detail(uuid, text), public.accept_challenge(uuid, text, boolean), public.leave_challenge(uuid),
  public.challenge_check_in(uuid, text), public.challenge_undo_check_in(uuid, uuid), public.challenge_write_order(uuid, jsonb),
  public.confirm_challenge_order(uuid), public.dispute_challenge_order(uuid, text, text), public.my_challenges(),
  public.open_challenges(), public.my_challenge_notices(), public.report_challenge(uuid, text, text, text),
  public.hide_challenge(uuid, boolean),
  public.admin_challenges(text), public.admin_challenge_detail(uuid), public.admin_approve_challenge(uuid, integer, jsonb),
  public.admin_reject_challenge(uuid, integer, text, text), public.admin_cancel_challenge(uuid, text),
  public.admin_resolve_challenge(uuid, jsonb, text), public.admin_challenge_alerts()
to authenticated;

commit;
