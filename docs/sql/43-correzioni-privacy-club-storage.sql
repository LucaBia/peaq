-- PEAQ Race · blocco 43 · correzioni dopo il controllo del 9 dicembre 2026: privacy, foto e loghi, club e uscite, segui,
-- eliminazione dell'account, chat dopo 30 giorni, registro attività della registrazione. Prova: docs/sql/prove/43-prova-a-secco.sql.
--
--  1. P06 · P11 · P70 · tabelle dei club lette direttamente. Con l'accesso si leggevano dalla tabella tutti i membri di
--     tutti i club (club_members), tutti i partecipanti alle uscite del proprio club (club_outing_participants) e tutti i
--     post del proprio club (club_posts), senza i filtri di privacy e dei blocchi delle funzioni. Ora dalla tabella
--     ognuno legge solo le proprie righe; gli admin tutto. Né l'app né il sito pubblicato leggono queste tabelle
--     direttamente (passano dalle funzioni security definer, che non cambiano), e le regole delle altre tabelle che le
--     usano (club_outings, club_join_requests) guardano solo la riga di chi legge.
--  2. P12 · P05 · P66 · foto della gara (cartella race-photos). La regola di lettura cercava la foto in race_photos con i
--     permessi dell'atleta, che quella tabella non la vede: nessun link firmato, schede senza immagine. Ora la cerca una
--     funzione interna (peaq_can_read_race_photo, con le regole di can_see_race_photos). In più gli admin leggono tutta la
--     cartella («Admins list race photos»): così il file si toglie davvero anche dopo delete_race_photo, che cancella
--     prima la riga, e nella pulizia di un caricamento fallito (lo Storage cancella solo i file che chi chiama vede).
--  3. P40 · P62 · P67 · loghi dei club (cartella club-logos). Mancava la regola di lettura, quindi remove() non toglieva
--     niente: capitano e vice del club e gli admin ora vedono i file della cartella del club («Club staff list logos»).
--     La cartella resta pubblica come prima per chi ha l'indirizzo. Il file del logo tolto da un admin lo deve togliere
--     il pannello (vedi rapporto, «Da fare nell'app»).
--  4. P60 · segnalazioni e sospensioni dopo «Elimina account». content_reports.reporter_id e account_suspensions.user_id
--     erano «on delete cascade»: con l'account sparivano le segnalazioni fatte e la sospensione. Ora restano senza nome
--     (on delete set null), come dice la Privacy («2 anni; se elimini l'account restano senza il tuo nome») e come già
--     athlete_reports (blocco 17). Una sospensione in corso si chiude quando l'account si elimina (nota «account
--     eliminato»), così il lavoro notturno la cancella dopo 2 anni. Il sospeso può ancora eliminare l'account: se va
--     impedito è una decisione aperta (rapporto).
--  5. P01 · delete_my_account: uguale al blocco 35, più tre cose: cancella i messaggi della chat delle lobby e i post del
--     club dell'atleta (prima restavano senza autore, con il testo), archivia le segnalazioni ancora aperte su quei
--     messaggi e post (non c'è più niente da guardare, e «Da sistemare» non le conta più), chiude la sospensione in corso.
--  6. P10 · P01 · conservazione: peaq_cron_retention (ultima versione nel blocco 40, lavoro «peaq-conservazione» ogni notte
--     alle 02:30 UTC, non va riprogrammato) cancella anche i messaggi della chat di gara 30 giorni dopo la chiusura della
--     lobby (24 ore dopo il via), come promette la Privacy, e archivia le segnalazioni aperte su di loro. Con la data da
--     definire la lobby non chiude, quindi i messaggi restano. Il numero finisce nel registro («system.retention», chiave
--     lobby_messages).
--  7. P41 · limite di 50 «segui» al giorno: si contano le azioni «segui» delle ultime 24 ore dal registro attività
--     (athlete.follow), non le righe ancora presenti: smettere di seguire non libera più posti.
--  8. P39 · P68 · punteggio dei club (deciso da Giovanni il 9 dicembre): tra i migliori 5 rating contano solo i membri con
--     almeno una gara che ha mosso il rating in quello sport (athlete_ratings.rated_races > 0). Il rating di partenza
--     dichiarato non conta più. peaq_club_scores è la funzione del blocco 22 con questa sola condizione in più; la usano
--     classifica dei club, pagina del club, pagina pubblica, pannello e classifica della settimana.
--  9. P45 · elenco dei membri (club_member_ranking): il posto si calcola su tutti i membri del club prima di togliere chi è
--     nascosto (resta il posto vero, con i buchi), e solo tra chi conta per il punteggio (punto 8; gli altri senza posto,
--     come chi non ha il rating). Lo stesso conto vale per «Sei N°» di club_detail (my_place: null se non ho ancora una
--     gara che ha mosso il rating). Così il segno «I primi 5 contano» va a chi conta davvero.
-- 10. P46 · «Prossima gara insieme» (club_next_race, deciso da Giovanni il 9 dicembre): chi ha spento l'interruttore
--     «Prossima gara» (athlete_settings.show_next_race) non viene contato tra i membri iscritti.
-- 11. P63 · un account sospeso non crea né modifica un club, non cambia il logo e non crea né modifica uscite (errore
--     account_suspended, come già per lobby, bacheca, iscrizioni e segui). Annullare un'uscita o uscire dal club restano.
-- 12. P64 · save_club_week accetta solo una città che esiste (o nessuna città): con un testo a caso risponde false e non
--     scrive niente, né in club_rank_week_runs né nel registro.
-- 13. P20 · P61 · registro attività della registrazione: save_personal_info, set_discipline, claim_bib, save_performance e
--     complete_onboarding scrivono nel registro. Stesse firme e stesso comportamento (il sito pubblicato le chiama).
--     L'azione è quella che il pannello sa già nominare, «athlete.save_details» («Dati personali salvati»), con «what»
--     nei dettagli: personal_info, discipline, bib, performance, onboarding. Mai la data di nascita né il genere: solo se
--     sono cambiati. save_performance scrive anche il tempo di prima e il rating di partenza che ne risulta (lo cambia il
--     trigger peaq_performance_start, blocco 29). Non toccati qui: peaq_waitlist_offer (lista d'attesa, gruppo db-b) e il
--     caricamento dei documenti (serve un'etichetta nuova nel pannello: rapporto).
--
-- Compatibile con il sito pubblicato (main): nessuna firma cambia, main non legge le tabelle dei club e non chiama le
-- funzioni dei club. Si può rieseguire (drop policy if exists / create or replace). Tutto o niente.
begin;

-- ══ 1. Tabelle dei club: dalla tabella solo le proprie righe (P06, P11, P70).
drop policy if exists "Members of visible clubs are readable" on public.club_members;
drop policy if exists "Own club membership readable" on public.club_members;
create policy "Own club membership readable" on public.club_members for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

drop policy if exists "Members read outing participants" on public.club_outing_participants;
drop policy if exists "Own outing participation readable" on public.club_outing_participants;
create policy "Own outing participation readable" on public.club_outing_participants for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

drop policy if exists "Members read club posts" on public.club_posts;
drop policy if exists "Own club posts readable" on public.club_posts;
create policy "Own club posts readable" on public.club_posts for select to authenticated
  using (author_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- ══ 2. Foto della gara: lettura per gli atleti con una funzione interna, lettura di tutta la cartella per gli admin (P12, P05, P66).
create or replace function public.peaq_can_read_race_photo(_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.race_photos p where p.storage_path = _name and public.can_see_race_photos(p.event_id));
$$;
revoke execute on function public.peaq_can_read_race_photo(text) from public, anon;
grant execute on function public.peaq_can_read_race_photo(text) to authenticated;

drop policy if exists "Athletes of the race read race photos" on storage.objects;
create policy "Athletes of the race read race photos" on storage.objects for select to authenticated
  using (bucket_id = 'race-photos' and public.peaq_can_read_race_photo(name));
drop policy if exists "Admins list race photos" on storage.objects;
create policy "Admins list race photos" on storage.objects for select to authenticated
  using (bucket_id = 'race-photos' and public.has_role(auth.uid(), 'admin'));

-- ══ 3. Loghi dei club: capitano, vice e admin vedono i file, così remove() li toglie (P40, P62, P67).
drop policy if exists "Club staff list logos" on storage.objects;
create policy "Club staff list logos" on storage.objects for select to authenticated
  using (bucket_id = 'club-logos' and (public.peaq_can_edit_club_logo(name) or public.has_role(auth.uid(), 'admin')));

-- ══ 4. Segnalazioni e sospensioni restano senza nome dopo «Elimina account» (P60).
do $$
declare r record;
begin
  -- Toglie la chiave esterna di adesso (con «on delete cascade»), qualunque sia il suo nome.
  for r in
    select c.conrelid::regclass as tbl, c.conname from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.contype = 'f' and ((c.conrelid = 'public.content_reports'::regclass and a.attname = 'reporter_id')
                            or (c.conrelid = 'public.account_suspensions'::regclass and a.attname = 'user_id'))
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;
alter table public.content_reports alter column reporter_id drop not null,
  add constraint content_reports_reporter_id_fkey foreign key (reporter_id) references public.athlete_profiles(user_id) on delete set null;
alter table public.account_suspensions alter column user_id drop not null,
  add constraint account_suspensions_user_id_fkey foreign key (user_id) references public.athlete_profiles(user_id) on delete set null;

-- ══ 5. Elimina account: uguale al blocco 35, più chat, post, segnalazioni aperte su di loro e sospensione (P01, P60).
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); blocker text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  -- Un admin non si cancella da solo dall'app: prima va tolto il ruolo.
  if public.has_role(uid, 'admin') then raise exception 'admin_cannot_delete'; end if;
  -- Prima si annullano le iscrizioni alle gare in programma e si aspetta il rimborso in sospeso (blocco 35).
  blocker := public.peaq_delete_blocker(uid);
  if blocker is not null then raise exception '%', blocker; end if;
  perform public.log_activity('account.delete', 'athlete', uid::text);
  delete from public.athlete_documents where user_id = uid;
  delete from public.notification_preferences where user_id = uid;
  delete from public.onboarding_progress where user_id = uid;
  -- I risultati pubblicati restano senza nome; quelli in anteprima no, perché la gara non è ancora chiusa.
  delete from public.results where user_id = uid and state = 'preview';
  -- Un numero da 1 a 100 torna libero; le gare che aveva creato da admin restano, senza autore.
  update public.reserved_numbers set status = 'free', user_id = null, updated_at = now() where user_id = uid;
  update public.events set created_by = null where created_by = uid;
  -- Blocco 43: i suoi messaggi della chat e i suoi post del club se ne vanno con l'account (prima restavano con il testo,
  -- senza autore); le segnalazioni ancora aperte su di loro si archiviano.
  with gone as (delete from public.lobby_messages where author_id = uid returning id)
  update public.content_reports c set status = 'dismissed', reviewed_at = now()
    from gone where c.target_type = 'lobby_message' and c.target_id = gone.id and c.status = 'open';
  with gone as (delete from public.club_posts where author_id = uid returning id)
  update public.content_reports c set status = 'dismissed', reviewed_at = now()
    from gone where c.target_type = 'club_post' and c.target_id = gone.id and c.status = 'open';
  -- Blocco 43: una sospensione in corso finisce con l'account e resta, senza nome, per i 2 anni della Privacy.
  update public.account_suspensions set lifted_at = now(), lift_note = 'account eliminato' where user_id = uid and lifted_at is null;
  -- Il profilo e tutto ciò che gli è legato (rating, Tappa, segui, blocchi, iscrizioni) se ne va con l'utente.
  -- Le segnalazioni che ha fatto e le sue sospensioni restano senza nome (blocco 43).
  delete from auth.users where id = uid;
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ══ 6. Conservazione: la funzione del blocco 40 con la chat di gara dopo 30 giorni in più (P10, P01).
create or replace function public.peaq_cron_retention()
returns jsonb language plpgsql security definer set search_path = public as $$
declare a integer; c integer; s integer; l integer; m integer; k integer;
begin
  delete from public.athlete_reports where created_at < now() - interval '2 years';
  get diagnostics a = row_count;
  delete from public.content_reports where created_at < now() - interval '2 years';
  get diagnostics c = row_count;
  delete from public.account_suspensions where lifted_at is not null and lifted_at < now() - interval '2 years';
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

-- ══ 7. «Segui»: al massimo 50 azioni nelle ultime 24 ore, anche smettendo di seguire (P41). Uguale al blocco 31 tranne il conto.
create or replace function public.peaq_guard_follow() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.follows f where f.follower_id = new.follower_id and f.followed_id = new.followed_id) then return new; end if;
  if public.peaq_suspended(new.follower_id) then raise exception 'account_suspended'; end if;
  -- Blocco 43: contano le azioni «segui» del registro (follow_athlete le scrive tutte), anche se poi si è smesso di
  -- seguire; le righe ancora presenti restano come seconda misura.
  if greatest(
       (select count(*) from public.follows f where f.follower_id = new.follower_id and f.created_at > now() - interval '24 hours'),
       (select count(*) from public.activity_log l where l.created_at > now() - interval '24 hours'
          and l.actor_id = new.follower_id and l.action = 'athlete.follow')) >= 50 then
    raise exception 'too_many_follows';
  end if;
  return new;
end $$;
revoke execute on function public.peaq_guard_follow() from public, anon, authenticated;

-- ══ 8. Punteggio dei club: tra i migliori 5 rating solo chi ha una gara che ha mosso il rating (P39, P68; deciso il 9 dicembre).
-- Uguale al blocco 22 con «and a.rated_races > 0».
create or replace function public.peaq_club_scores(_discipline text, _city_id text)
returns table (club_id uuid, members integer, best integer, finishes integer, score integer, rank bigint)
language sql stable security definer set search_path = public as $$
  with rules as (select public.peaq_club_rules() as r),
  m as (
    select c.id,
      (select count(*)::int from public.club_members x where x.club_id = c.id) as members,
      coalesce((select sum(t.rating)::int from (
        select a.rating from public.club_members x join public.athlete_ratings a on a.user_id = x.user_id and a.discipline = _discipline
        where x.club_id = c.id and a.rated_races > 0 order by a.rating desc limit (select (r->>'best_ratings')::int from rules)) t), 0) as best,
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
revoke execute on function public.peaq_club_scores(text, text) from public, anon, authenticated;

-- ══ 9. Elenco dei membri: il posto vero, contato su tutti i membri che contano per il punteggio, prima di togliere chi è
-- nascosto (P45). Stesse colonne e stesso ordine (per rating) del blocco 22.
create or replace function public.club_member_ranking(_club_id uuid, _discipline text default null)
returns table (user_id uuid, username text, role text, league text, rating integer, joined_at timestamptz, rank bigint)
language sql stable security definer set search_path = public as $$
  select t.user_id, t.username, t.role, t.league, t.rating, t.joined_at, t.place
  from (
    select m.user_id, p.username, m.role, a.league, a.rating, m.joined_at, c.id as club_id,
      case when coalesce(a.rated_races, 0) > 0 then rank() over (partition by coalesce(a.rated_races, 0) > 0 order by a.rating desc) end as place
    from public.clubs c
    join public.club_members m on m.club_id = c.id
    join public.athlete_profiles p on p.user_id = m.user_id
    left join public.athlete_ratings a on a.user_id = m.user_id
      and a.discipline = case when c.sport = 'both' then case when _discipline in ('run','bike') then _discipline else 'run' end else c.sport end
    where auth.uid() is not null and c.id = _club_id
      and (c.status = 'active' or exists (select 1 from public.club_members x where x.club_id = c.id and x.user_id = auth.uid()))
  ) t
  where t.user_id = auth.uid()
    or exists (select 1 from public.club_members x where x.club_id = t.club_id and x.user_id = auth.uid() and x.role in ('captain','vice'))
    or (public.athlete_visible(t.user_id) and coalesce((select s.show_in_rankings from public.athlete_settings s where s.user_id = t.user_id), true))
  order by t.rating desc nulls last, t.username
  limit 300;
$$;
revoke execute on function public.club_member_ranking(uuid, text) from public, anon;
grant execute on function public.club_member_ranking(uuid, text) to authenticated;

-- La pagina di un club: uguale al blocco 22, cambia solo my_place («Sei N°»), contato come il posto dell'elenco.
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
    'pending_requests', case when manage then (select count(*)::int from public.club_join_requests q where q.club_id = c.id and q.status = 'pending') end);
end $$;
revoke execute on function public.club_detail(uuid, text) from public, anon;
grant execute on function public.club_detail(uuid, text) to authenticated;

-- ══ 10. «Prossima gara insieme»: non conta chi ha spento «Prossima gara» (P46; deciso il 9 dicembre). Uguale al blocco 26
-- con una condizione in più nel conto.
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
      and coalesce((select s.show_next_race from public.athlete_settings s where s.user_id = r.user_id), true)
    group by ev.id
    having count(*) >= 2
    order by ev.starts_at, ev.id
    limit 1) n
  join public.events e on e.id = n.id
  where auth.uid() is not null and c.id = _club_id and c.status = 'active' and (me.user_id is not null or c.entry_mode = 'open');
$$;
revoke execute on function public.club_next_race(uuid) from public, anon;
grant execute on function public.club_next_race(uuid) to authenticated;

-- ══ 11. Un account sospeso non scrive contenuti del club visibili agli altri (P63). Le cinque funzioni sono uguali a
-- quelle dei blocchi 22, 39 e 26, con il controllo della sospensione subito dopo quello dell'accesso.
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

create or replace function public.set_club_logo(_club_id uuid, _path text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c public.clubs%rowtype; p text := nullif(btrim(coalesce(_path, '')), '');
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if public.peaq_suspended(uid) then raise exception 'account_suspended'; end if;
  select * into c from public.clubs where id = _club_id and status = 'active';
  if c.id is null then raise exception 'club_not_found'; end if;
  if coalesce(public.peaq_club_role(_club_id, uid), '') not in ('captain', 'vice') then raise exception 'forbidden'; end if;
  if p is not null then
    if p !~ ('^' || _club_id::text || '/[A-Za-z0-9_-]{1,60}\.(jpg|png|webp)$') then raise exception 'invalid_logo'; end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'club-logos' and o.name = p) then raise exception 'logo_not_found'; end if;
  end if;
  if c.logo_path is not distinct from p then return; end if;
  update public.clubs set logo_path = p, updated_at = now() where id = _club_id;
  perform public.log_activity(case when p is null then 'club.logo_remove' else 'club.logo_set' end, 'club', _club_id::text,
    jsonb_build_object('name', c.name, 'path', p, 'before', c.logo_path));
end $$;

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
  sp := coalesce(nullif(btrim(coalesce(_sport, '')), ''), case when c.sport = 'both' then 'run' else c.sport end);
  if sp not in ('run','bike') or c.sport not in (sp, 'both') then raise exception 'invalid_sport'; end if;
  perform pg_advisory_xact_lock(hashtextextended('peaq_club_outing:' || c.id::text, 0));
  if (select count(*) from public.club_outings o where o.club_id = c.id and o.status = 'scheduled' and o.starts_at > now()) >= 10 then raise exception 'too_many'; end if;
  insert into public.club_outings (club_id, created_by, title, starts_at, meeting_point, details, sport, route_url)
  values (c.id, uid, ti, _starts_at, mp, de, sp, ro) returning id into new_id;
  perform public.log_activity('club.outing_create', 'club', c.id::text, jsonb_build_object('outing', new_id, 'title', ti, 'starts_at', _starts_at));
  return new_id;
end $$;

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
  sp := coalesce(nullif(btrim(coalesce(_sport, '')), ''), o.sport);
  if sp not in ('run','bike') or c.sport not in (sp, 'both') then raise exception 'invalid_sport'; end if;
  update public.club_outings set title = ti, starts_at = _starts_at, meeting_point = mp, details = de, sport = sp, route_url = ro, updated_at = now() where id = o.id;
  perform public.log_activity('club.outing_update', 'club', o.club_id::text, jsonb_build_object('outing', o.id, 'title', ti, 'before', o.title, 'starts_at', _starts_at));
end $$;

revoke execute on function
  public.create_club(text, text, text, text, text, text, text, text), public.update_club(uuid, text, text, text, text, text, text, text),
  public.set_club_logo(uuid, text),
  public.create_club_outing(text, timestamptz, text, text, text, text), public.update_club_outing(uuid, text, timestamptz, text, text, text, text)
  from public, anon;
grant execute on function
  public.create_club(text, text, text, text, text, text, text, text), public.update_club(uuid, text, text, text, text, text, text, text),
  public.set_club_logo(uuid, text),
  public.create_club_outing(text, timestamptz, text, text, text, text), public.update_club_outing(uuid, text, timestamptz, text, text, text, text)
  to authenticated;

-- ══ 12. Classifica dei club della settimana: solo città vere (P64). Uguale al blocco 31 con un controllo in più.
create or replace function public.save_club_week(_discipline text, _city_id text)
returns boolean language plpgsql security definer set search_path = public as $$
declare w date := public.peaq_week_start(); k text := coalesce(_city_id, ''); n integer;
begin
  if auth.uid() is null or _discipline is null or _discipline not in ('run','bike') then return false; end if;
  -- Blocco 43: una città che non esiste non scrive niente (né la riga della settimana, né il registro).
  if _city_id is not null and not exists (select 1 from public.cities ci where ci.id = _city_id) then return false; end if;
  insert into public.club_rank_week_runs (week, discipline, city_key) values (w, _discipline, k) on conflict do nothing;
  if not found then return false; end if;
  insert into public.club_rank_weeks (week, discipline, city_key, club_id, rank, score)
    select w, _discipline, k, s.club_id, s.rank::int, s.score from public.peaq_club_scores(_discipline, _city_id) s where s.rank is not null;
  get diagnostics n = row_count;
  perform public.log_activity('club.week_snapshot', 'club_ranking', k, jsonb_build_object('discipline', _discipline, 'week', w, 'clubs', n));
  return true;
end $$;
revoke execute on function public.save_club_week(text, text) from public, anon;
grant execute on function public.save_club_week(text, text) to authenticated;

-- ══ 13. Registrazione: ogni passo scrive nel registro (P20, P61). Funzioni uguali all'ultima versione (save_personal_info:
-- blocco 17; le altre: setup/supabase-schema.sql), con la riga del registro in più. Azione «athlete.save_details».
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

create or replace function public.set_discipline(_discipline text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); prev_discipline text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if _discipline not in ('run','bike','both') then raise exception 'invalid_discipline'; end if;
  select discipline into prev_discipline from public.athlete_profiles where user_id = uid;
  update public.athlete_profiles set discipline = _discipline, updated_at = now() where user_id = uid;
  if not found then raise exception 'profile_missing'; end if;
  if _discipline in ('run','both') then
    insert into public.athlete_ratings (user_id, discipline) values (uid, 'run') on conflict do nothing;
  end if;
  if _discipline in ('bike','both') then
    insert into public.athlete_ratings (user_id, discipline) values (uid, 'bike') on conflict do nothing;
  end if;
  perform public.log_activity('athlete.save_details', 'athlete', uid::text, jsonb_build_object('what', 'discipline', 'discipline', _discipline, 'before', prev_discipline));
end $$;

create or replace function public.claim_bib(_number integer)
returns integer language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); current_bib integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if _number is null or _number < 101 or _number > 9999 then
    if _number between 1 and 100 then raise exception 'reserved'; end if;
    raise exception 'invalid_number';
  end if;
  select bib_number into current_bib from public.athlete_profiles where user_id = uid for update;
  if not found then raise exception 'profile_missing'; end if;
  if current_bib is not null then
    if current_bib = _number then return current_bib; end if;
    raise exception 'already_assigned';
  end if;
  begin
    update public.athlete_profiles set bib_number = _number, updated_at = now() where user_id = uid and bib_number is null;
  exception when unique_violation then raise exception 'taken';
  end;
  perform public.log_activity('athlete.save_details', 'athlete', uid::text, jsonb_build_object('what', 'bib', 'bib', _number));
  return _number;
end $$;

create or replace function public.save_performance(_run_distance_km integer, _run_time_seconds integer, _bike_wkg numeric)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); prev public.athlete_performance%rowtype;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if (_run_distance_km is null) <> (_run_time_seconds is null) then raise exception 'invalid_run'; end if;
  if _run_distance_km is not null then
    if _run_distance_km not in (5,10) then raise exception 'invalid_run'; end if;
    if _run_time_seconds < _run_distance_km * 150 or _run_time_seconds > _run_distance_km * 600 then raise exception 'implausible_run'; end if;
  end if;
  if _bike_wkg is not null and (_bike_wkg < 0.5 or _bike_wkg > 7.5) then raise exception 'implausible_bike'; end if;
  select * into prev from public.athlete_performance where user_id = uid;
  insert into public.athlete_performance (user_id, run_distance_km, run_time_seconds, bike_wkg)
  values (uid, _run_distance_km, _run_time_seconds, _bike_wkg)
  on conflict (user_id) do update set run_distance_km = excluded.run_distance_km, run_time_seconds = excluded.run_time_seconds, bike_wkg = excluded.bike_wkg, updated_at = now();
  -- Blocco 43: il tempo nuovo, quello di prima e il rating di partenza che ne risulta (dopo il trigger peaq_performance_start).
  perform public.log_activity('athlete.save_details', 'athlete', uid::text, jsonb_build_object('what', 'performance',
    'run_km', _run_distance_km, 'run_time_s', _run_time_seconds, 'bike_wkg', _bike_wkg,
    'before', case when prev.user_id is not null then jsonb_build_object('run_km', prev.run_distance_km, 'run_time_s', prev.run_time_seconds, 'bike_wkg', prev.bike_wkg) end,
    'start_rating', (select jsonb_object_agg(a.discipline, a.start_rating) from public.athlete_ratings a where a.user_id = uid)));
end $$;

create or replace function public.complete_onboarding()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); p public.athlete_profiles;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into p from public.athlete_profiles where user_id = uid;
  if not found or p.username is null or p.discipline is null or p.bib_number is null then raise exception 'incomplete_profile'; end if;
  insert into public.athlete_progression (user_id) values (uid) on conflict do nothing;
  update public.athlete_profiles set onboarding_completed_at = coalesce(onboarding_completed_at, now()), updated_at = now() where user_id = uid;
  -- Blocco 43: solo la prima volta (dopo, la funzione non cambia niente).
  if p.onboarding_completed_at is null then
    perform public.log_activity('athlete.save_details', 'athlete', uid::text, jsonb_build_object('what', 'onboarding'));
  end if;
end $$;

revoke execute on function public.save_personal_info(text, date, text, text, text), public.set_discipline(text), public.claim_bib(integer),
  public.save_performance(integer, integer, numeric), public.complete_onboarding() from public, anon;
grant execute on function public.save_personal_info(text, date, text, text, text), public.set_discipline(text), public.claim_bib(integer),
  public.save_performance(integer, integer, numeric), public.complete_onboarding() to authenticated;

commit;
