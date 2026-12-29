-- PEAQ Race · blocco 31 · persone, sicurezza, città e club (decisioni di Giovanni dell'8 dicembre 2026, docs/06).
-- Cosa fa (solo aggiunte: nessun dato cambiato; le funzioni che cambiano firma sono tolte e ricreate qui, con i parametri
-- nuovi facoltativi, così le chiamate del sito pubblicato da main continuano a funzionare):
--  1. Sospensione di un account: un admin sospende con un motivo e toglie la sospensione (account_suspensions,
--     admin_suspend_account, admin_lift_suspension, admin_suspension, my_suspension). Il sospeso non si conferma né si
--     iscrive a una gara, non scrive nella lobby né nella bacheca del club, non segue nessuno: lo fermano dei trigger
--     sulle tabelle, così vale anche per le funzioni riscritte da altri script. Il suo profilo sparisce agli altri
--     (athlete_visible, e quindi profilo, ricerca, liste, lobby, classifica della gara) e dalle classifiche della città
--     e dei seguiti. Il rating non si tocca mai: la sospensione non cambia rating, XP o pettorale.
--  2. Segnalazioni con il motivo: offensive (offese), spam, fake (profilo falso), other (altro, con testo facoltativo).
--     athlete_reports prende motivo e dettagli; report_athlete e lobby_report prendono _reason e _details facoltativi;
--     admin_list_reports dà anche motivo, dettagli e se l'atleta è sospeso; admin_lobby_report_reasons per la Moderazione.
--     I club e i post avevano già il motivo (blocco 22). «harassment» resta valido per le segnalazioni già fatte.
--  3. Limiti: al massimo 50 «segui» e 20 segnalazioni (profili, lobby, club e post insieme) nelle ultime 24 ore per atleta.
--     Errori too_many_follows e too_many_reports.
--  4. «Prossima gara» nel profilo di un altro atleta (Figma B9): athlete_next_race, solo a chi ha fatto l'accesso, solo gare
--     pubblicate con la data e non ancora corse, dove l'atleta ha un posto confermato. Interruttore nella Privacy
--     (athlete_settings.show_next_race, acceso in partenza; set_show_next_race).
--  5. Città di casa e ospite: la città si cambia al massimo una volta ogni 6 mesi (trigger su athlete_profiles, errore
--     city_locked con la data nel dettaglio). Il primo cambio dopo la registrazione è libero. city_ranking_guests: la
--     classifica di una città con chi ci abita più gli «ospiti», cioè chi negli ultimi 6 mesi ci ha corso una gara con
--     risultato pubblicato (arrivato o ritirato) nello stesso sport. city_ranking resta com'era (più la sospensione):
--     la usano il sito vecchio e la posizione in città del profilo. my_guest_cities: le città dove sono ospite.
--  6. Frecce della classifica dei club (Figma G1): la classifica della settimana si salva una volta per settimana
--     (da lunedì, ora italiana), per città e sport. Non c'è un lavoro pianificato: la salva la prima lettura della
--     settimana (save_club_week, chiamata dall'app prima di leggere club_week_moves). Le frecce dell'app confrontano
--     la posizione di adesso con quella salvata questa settimana.
--     Alternativa, se nel progetto è attivo pg_cron: ogni lunedì alle 00:05 (ora di Roma = 23:05 UTC della domenica in
--     inverno) un lavoro che per ogni città con club attivi e per corsa e bici fa le stesse due insert di save_club_week.
--  7. Tessera PEAQ pronta: quando una richiesta diventa «done» o «rejected» l'atleta riceve un avviso nell'app
--     (tipi membership_done e membership_rejected). admin_attention dà anche le richieste aperte (chiave
--     membership_requests); la funzione di prima resta com'è col nome peaq_attention_base, così le aggiunte di altri
--     script non si perdono.
-- Tutto o niente.
begin;

-- ── 1. Sospensione.
create table public.account_suspensions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.athlete_profiles(user_id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 300),
  suspended_by uuid,
  suspended_at timestamptz not null default now(),
  lifted_by uuid,
  lifted_at timestamptz,
  lift_note text check (char_length(lift_note) <= 300)
);
-- Una sola sospensione in corso per atleta; quelle tolte restano come storia.
create unique index account_suspensions_one_active on public.account_suspensions (user_id) where lifted_at is null;
revoke all on public.account_suspensions from anon, authenticated;
grant select on public.account_suspensions to authenticated;
grant all on public.account_suspensions to service_role;
alter table public.account_suspensions enable row level security;
create policy "Admins read suspensions" on public.account_suspensions for select to authenticated using (public.has_role(auth.uid(), 'admin'));

-- Interna: true se l'account è sospeso adesso.
create or replace function public.peaq_suspended(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.account_suspensions s where s.user_id = _user_id and s.lifted_at is null);
$$;
revoke execute on function public.peaq_suspended(uuid) from public, anon, authenticated;

-- Errori: forbidden, invalid_reason, not_found, own_account, is_admin (prima si toglie il ruolo), already_suspended.
create or replace function public.admin_suspend_account(_user_id uuid, _reason text)
returns void language plpgsql security definer set search_path = public as $$
declare why text := btrim(regexp_replace(coalesce(_reason, ''), '\s+', ' ', 'g'));
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if char_length(why) not between 3 and 300 then raise exception 'invalid_reason'; end if;
  if not exists (select 1 from public.athlete_profiles p where p.user_id = _user_id) then raise exception 'not_found'; end if;
  if _user_id = auth.uid() then raise exception 'own_account'; end if;
  if public.has_role(_user_id, 'admin') then raise exception 'is_admin'; end if;
  perform pg_advisory_xact_lock(hashtextextended('peaq_suspension:' || _user_id::text, 0));
  if public.peaq_suspended(_user_id) then raise exception 'already_suspended'; end if;
  insert into public.account_suspensions (user_id, reason, suspended_by) values (_user_id, why, auth.uid());
  perform public.log_activity('account.suspend', 'athlete', _user_id::text, jsonb_build_object('reason', why));
end $$;

-- Errori: forbidden, not_suspended, invalid_note.
create or replace function public.admin_lift_suspension(_user_id uuid, _note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare n text := nullif(btrim(coalesce(_note, '')), '');
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if char_length(n) > 300 then raise exception 'invalid_note'; end if;
  update public.account_suspensions set lifted_at = now(), lifted_by = auth.uid(), lift_note = n where user_id = _user_id and lifted_at is null;
  if not found then raise exception 'not_suspended'; end if;
  perform public.log_activity('account.unsuspend', 'athlete', _user_id::text, jsonb_build_object('note', n));
end $$;

-- Per la scheda atleta del pannello: la sospensione in corso (o null) e quelle passate, con chi le ha decise.
create or replace function public.admin_suspension(_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'active', (select jsonb_build_object('reason', s.reason, 'at', s.suspended_at, 'by', a.username)
      from public.account_suspensions s left join public.athlete_profiles a on a.user_id = s.suspended_by
      where s.user_id = _user_id and s.lifted_at is null),
    'history', coalesce((select jsonb_agg(jsonb_build_object('reason', s.reason, 'at', s.suspended_at, 'by', a.username,
        'lifted_at', s.lifted_at, 'lifted_by', b.username, 'note', s.lift_note) order by s.suspended_at desc)
      from public.account_suspensions s
      left join public.athlete_profiles a on a.user_id = s.suspended_by
      left join public.athlete_profiles b on b.user_id = s.lifted_by
      where s.user_id = _user_id and s.lifted_at is not null), '[]'::jsonb));
end $$;

-- Per l'app: da quando sono sospeso, o null. Il motivo resta al team (l'atleta scrive a peaqrace@gmail.com).
create or replace function public.my_suspension()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('since', s.suspended_at) from public.account_suspensions s
  where s.user_id = auth.uid() and s.lifted_at is null;
$$;

revoke execute on function public.admin_suspend_account(uuid, text), public.admin_lift_suspension(uuid, text), public.admin_suspension(uuid), public.my_suspension() from public, anon;
grant execute on function public.admin_suspend_account(uuid, text), public.admin_lift_suspension(uuid, text), public.admin_suspension(uuid), public.my_suspension() to authenticated;

-- Il profilo di un sospeso sparisce agli altri. Uguale al blocco 07, più l'ultima riga.
create or replace function public.athlete_visible(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.athlete_profiles p where p.user_id = _user_id and p.onboarding_completed_at is not null)
    and (_user_id = auth.uid() or coalesce((select s.public_profile from public.athlete_settings s where s.user_id = _user_id), true))
    and not exists (select 1 from public.athlete_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = _user_id) or (b.blocker_id = _user_id and b.blocked_id = auth.uid()))
    and (_user_id = auth.uid() or not public.peaq_suspended(_user_id));
$$;
revoke execute on function public.athlete_visible(uuid) from public, anon, authenticated;

-- Classifica della città: uguale al blocco 15, più la sospensione.
create or replace function public.city_ranking(_discipline text, _city_id text)
returns table (user_id uuid, username text, rating integer, league text, rank bigint)
language sql stable security definer set search_path = public as $$
  select p.user_id, p.username, r.rating, r.league, rank() over (order by r.rating desc) as rank
  from public.athlete_ratings r join public.athlete_profiles p on p.user_id = r.user_id
  where auth.uid() is not null
    and r.discipline = _discipline and p.city_id = _city_id
    and p.onboarding_completed_at is not null
    and r.placement_races_completed > 0
    and coalesce((select s.show_in_rankings from public.athlete_settings s where s.user_id = p.user_id), true)
    and not exists (select 1 from public.athlete_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = p.user_id) or (b.blocker_id = p.user_id and b.blocked_id = auth.uid()))
    and (p.user_id = auth.uid() or not public.peaq_suspended(p.user_id))
  order by r.rating desc, p.username
  limit 200;
$$;

-- Classifica dei seguiti: uguale al blocco 23, più la sospensione.
create or replace function public.following_ranking(_discipline text)
returns table (user_id uuid, username text, rating integer, league text, city text, rank bigint)
language sql stable security definer set search_path = public as $$
  select p.user_id, p.username, r.rating, r.league, c.name, rank() over (order by r.rating desc) as rank
  from public.athlete_ratings r
  join public.athlete_profiles p on p.user_id = r.user_id
  left join public.cities c on c.id = p.city_id
  where auth.uid() is not null
    and r.discipline = _discipline
    and (p.user_id = auth.uid() or exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followed_id = p.user_id))
    and p.onboarding_completed_at is not null
    and r.placement_races_completed > 0
    and coalesce((select s.show_in_rankings from public.athlete_settings s where s.user_id = p.user_id), true)
    and not exists (select 1 from public.athlete_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = p.user_id) or (b.blocker_id = p.user_id and b.blocked_id = auth.uid()))
    and (p.user_id = auth.uid() or not public.peaq_suspended(p.user_id))
  order by r.rating desc, p.username
  limit 200;
$$;

-- Le scritture che un sospeso non può fare. Trigger sulle tabelle: valgono qualunque funzione scriva la riga.
-- Iscrizioni: solo quando è l'atleta stesso a prendere un posto (conferma, iscrizione, lista d'attesa, offerta
-- accettata). Un admin può ancora aggiungerlo o toglierlo; annullare resta possibile.
create or replace function public.peaq_guard_registration() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if old.status is not distinct from new.status then return new; end if;
  end if;
  if new.user_id = auth.uid() and new.status in ('pending_payment','confirmed','waiting')
    and public.peaq_suspended(new.user_id) then raise exception 'account_suspended'; end if;
  return new;
end $$;
create trigger peaq_guard_registration before insert or update of status on public.registrations for each row execute function public.peaq_guard_registration();

create or replace function public.peaq_guard_lobby_message() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not new.is_announcement and new.author_id is not null and public.peaq_suspended(new.author_id) then raise exception 'account_suspended'; end if;
  return new;
end $$;
create trigger peaq_guard_lobby_message before insert on public.lobby_messages for each row execute function public.peaq_guard_lobby_message();

create or replace function public.peaq_guard_club_post() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.author_id is not null and public.peaq_suspended(new.author_id) then raise exception 'account_suspended'; end if;
  return new;
end $$;
create trigger peaq_guard_club_post before insert on public.club_posts for each row execute function public.peaq_guard_club_post();

-- ── 3. «Segui»: niente per un sospeso, al massimo 50 nelle ultime 24 ore. Seguire chi si segue già non conta.
create or replace function public.peaq_guard_follow() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.follows f where f.follower_id = new.follower_id and f.followed_id = new.followed_id) then return new; end if;
  if public.peaq_suspended(new.follower_id) then raise exception 'account_suspended'; end if;
  if (select count(*) from public.follows f where f.follower_id = new.follower_id and f.created_at > now() - interval '24 hours') >= 50 then
    raise exception 'too_many_follows';
  end if;
  return new;
end $$;
create trigger peaq_guard_follow before insert on public.follows for each row execute function public.peaq_guard_follow();

-- Segnalazioni: al massimo 20 nelle ultime 24 ore, contando profili, messaggi, club e post insieme.
-- Una segnalazione uguale a una già aperta non conta (la funzione non la scrive).
create or replace function public.peaq_reports_today(_user_id uuid)
returns integer language sql stable security definer set search_path = public as $$
  select (select count(*)::int from public.athlete_reports r where r.reporter_id = _user_id and r.created_at > now() - interval '24 hours')
       + (select count(*)::int from public.content_reports c where c.reporter_id = _user_id and c.created_at > now() - interval '24 hours');
$$;
revoke execute on function public.peaq_reports_today(uuid) from public, anon, authenticated;

create or replace function public.peaq_guard_report() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.reporter_id is null or new.status <> 'open' then return new; end if;
  if tg_table_name = 'athlete_reports' then
    if exists (select 1 from public.athlete_reports r where r.reporter_id = new.reporter_id and r.reported_id = new.reported_id and r.status = 'open') then return new; end if;
  elsif exists (select 1 from public.content_reports c where c.reporter_id = new.reporter_id and c.target_type = new.target_type and c.target_id = new.target_id and c.status = 'open') then
    return new;
  end if;
  if public.peaq_reports_today(new.reporter_id) >= 20 then raise exception 'too_many_reports'; end if;
  return new;
end $$;
create trigger peaq_guard_report before insert on public.athlete_reports for each row execute function public.peaq_guard_report();
create trigger peaq_guard_report before insert on public.content_reports for each row execute function public.peaq_guard_report();

revoke execute on function public.peaq_guard_registration(), public.peaq_guard_lobby_message(), public.peaq_guard_club_post(),
  public.peaq_guard_follow(), public.peaq_guard_report() from public, anon, authenticated;

-- ── 2. Segnalazioni con il motivo.
alter table public.athlete_reports
  add column reason text check (reason in ('offensive','spam','harassment','fake','other')),
  add column details text check (char_length(details) <= 500);

-- Uguale al blocco 02, più motivo e dettagli (facoltativi: il sito vecchio non li manda).
-- Errori: invalid_user, user_not_found, invalid_reason, invalid_details, too_many_reports.
drop function public.report_athlete(uuid);
create function public.report_athlete(_user_id uuid, _reason text default null, _details text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); d text := nullif(btrim(coalesce(_details, '')), '');
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if _user_id is null or _user_id = uid then raise exception 'invalid_user'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = _user_id) then raise exception 'user_not_found'; end if;
  if _reason is not null and _reason not in ('offensive','spam','harassment','fake','other') then raise exception 'invalid_reason'; end if;
  if char_length(d) > 500 then raise exception 'invalid_details'; end if;
  insert into public.athlete_reports (reporter_id, reported_id, reason, details) values (uid, _user_id, _reason, d) on conflict do nothing;
  if found then perform public.log_activity('athlete.report', 'athlete', _user_id::text, jsonb_build_object('reason', _reason)); end if;
end $$;
revoke execute on function public.report_athlete(uuid, text, text) from public, anon;
grant execute on function public.report_athlete(uuid, text, text) to authenticated;

-- Uguale al blocco 21, più motivo e dettagli. Errori in più: invalid_reason, invalid_details, too_many_reports.
drop function public.lobby_report(uuid);
create function public.lobby_report(_message_id uuid, _reason text default null, _details text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); m public.lobby_messages%rowtype; d text := nullif(btrim(coalesce(_details, '')), '');
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into m from public.lobby_messages x where x.id = _message_id;
  if m.id is null or m.hidden then raise exception 'not_found'; end if;
  if not public.peaq_in_lobby(m.event_id, uid) then raise exception 'not_registered'; end if;
  if m.is_announcement then raise exception 'announcement'; end if;
  if m.author_id = uid then raise exception 'own_message'; end if;
  if _reason is not null and _reason not in ('offensive','spam','harassment','fake','other') then raise exception 'invalid_reason'; end if;
  if char_length(d) > 500 then raise exception 'invalid_details'; end if;
  insert into public.content_reports (reporter_id, target_type, target_id, reason, details) values (uid, 'lobby_message', m.id, _reason, d) on conflict do nothing;
  if found then perform public.log_activity('lobby.report', 'lobby_message', m.id::text, jsonb_build_object('event_id', m.event_id, 'reason', _reason)); end if;
end $$;
revoke execute on function public.lobby_report(uuid, text, text) from public, anon;
grant execute on function public.lobby_report(uuid, text, text) to authenticated;

-- Uguale al blocco 17, più motivo, dettagli e «sospeso». Cambiano le colonne: va tolta e ricreata.
drop function public.admin_list_reports();
create function public.admin_list_reports()
returns table (id uuid, created_at timestamptz, status text, reporter_username text, reported_id uuid, reported_username text, reported_bib integer,
  reports_on_athlete integer, reason text, details text, reported_suspended boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select r.id, r.created_at, r.status, a.username, r.reported_id, b.username, b.bib_number,
      case when r.reported_id is null then 1 else (select count(*)::int from public.athlete_reports x where x.reported_id = r.reported_id) end,
      r.reason, r.details, coalesce(r.reported_id is not null and public.peaq_suspended(r.reported_id), false)
    from public.athlete_reports r
    left join public.athlete_profiles a on a.user_id = r.reporter_id
    left join public.athlete_profiles b on b.user_id = r.reported_id
    order by (r.status = 'open') desc, r.created_at desc
    limit 300;
end $$;
revoke execute on function public.admin_list_reports() from public, anon;
grant execute on function public.admin_list_reports() to authenticated;

-- Moderazione: i motivi delle segnalazioni aperte sui messaggi della lobby (il messaggio si gestisce come prima).
create or replace function public.admin_lobby_report_reasons()
returns table (id uuid, message_id uuid, event_title text, body text, author_username text, reporter_username text, reason text, details text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select c.id, m.id, ev.title, m.body, au.username, rp.username, c.reason, c.details, c.created_at
    from public.content_reports c
    join public.lobby_messages m on m.id = c.target_id
    join public.events ev on ev.id = m.event_id
    left join public.athlete_profiles au on au.user_id = m.author_id
    left join public.athlete_profiles rp on rp.user_id = c.reporter_id
    where c.target_type = 'lobby_message' and c.status = 'open'
    order by c.created_at desc
    limit 300;
end $$;
revoke execute on function public.admin_lobby_report_reasons() from public, anon;
grant execute on function public.admin_lobby_report_reasons() to authenticated;

-- ── 4. «Prossima gara» nel profilo.
alter table public.athlete_settings add column show_next_race boolean not null default true;
comment on column public.athlete_settings.show_next_race is 'false = gli altri atleti non vedono la mia prossima gara nel profilo';

create or replace function public.set_show_next_race(_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if _on is null then raise exception 'invalid'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid) then raise exception 'no_profile'; end if;
  insert into public.athlete_settings (user_id, show_next_race) values (uid, _on)
  on conflict (user_id) do update set show_next_race = excluded.show_next_race, updated_at = now();
  perform public.log_activity('athlete.next_race_visibility', 'athlete', uid::text, jsonb_build_object('on', _on));
end $$;

-- La prossima gara di un atleta, o null: profilo visibile, interruttore acceso, gara pubblicata con la data e non
-- ancora partita, posto confermato (o check-in fatto). Mai la lista d'attesa o un pagamento in sospeso.
create or replace function public.athlete_next_race(_user_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('event_id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'discipline', e.discipline, 'city', c.name)
  from public.registrations r
  join public.events e on e.id = r.event_id
  left join public.cities c on c.id = e.city_id
  where auth.uid() is not null and public.athlete_visible(_user_id)
    and coalesce((select s.show_next_race from public.athlete_settings s where s.user_id = _user_id), true)
    and r.user_id = _user_id and r.status in ('confirmed','checked_in')
    and e.status = 'published' and not e.date_tbd and e.starts_at > now()
  order by e.starts_at, e.id
  limit 1;
$$;
revoke execute on function public.set_show_next_race(boolean), public.athlete_next_race(uuid) from public, anon;
grant execute on function public.set_show_next_race(boolean), public.athlete_next_race(uuid) to authenticated;

-- ── 5. Città di casa e ospite.
alter table public.athlete_profiles add column city_changed_at timestamptz;
comment on column public.athlete_profiles.city_changed_at is 'ultimo cambio di città dopo la registrazione: il prossimo è possibile 6 mesi dopo';

-- Durante la registrazione la città cambia liberamente. Dopo, l'atleta la cambia al massimo una volta ogni 6 mesi;
-- il primo cambio è libero. Errore city_locked, con nel dettaglio il giorno (ora italiana) da cui si può.
-- Un admin (o il database) può cambiarla sempre; il cambio conta comunque.
create or replace function public.peaq_city_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.city_id is not distinct from old.city_id or old.onboarding_completed_at is null then return new; end if;
  if auth.uid() = new.user_id and old.city_changed_at is not null and old.city_changed_at > now() - interval '6 months' then
    raise exception 'city_locked' using detail = to_char((old.city_changed_at + interval '6 months') at time zone 'Europe/Rome', 'YYYY-MM-DD');
  end if;
  new.city_changed_at := now();
  perform public.log_activity('athlete.city_change', 'athlete', new.user_id::text, jsonb_build_object('from', old.city_id, 'to', new.city_id));
  return new;
end $$;
revoke execute on function public.peaq_city_guard() from public, anon, authenticated;
create trigger peaq_city_guard before update of city_id on public.athlete_profiles for each row execute function public.peaq_city_guard();

-- La classifica di una città con gli ospiti: le stesse regole di city_ranking, più chi abita altrove e negli ultimi
-- 6 mesi ha corso qui (gara con risultato pubblicato, arrivato o ritirato, nello stesso sport). Un solo rating.
create or replace function public.city_ranking_guests(_discipline text, _city_id text)
returns table (user_id uuid, username text, rating integer, league text, rank bigint, guest boolean)
language sql stable security definer set search_path = public as $$
  select p.user_id, p.username, r.rating, r.league, rank() over (order by r.rating desc) as rank, p.city_id is distinct from _city_id
  from public.athlete_ratings r join public.athlete_profiles p on p.user_id = r.user_id
  where auth.uid() is not null and _city_id is not null
    and r.discipline = _discipline
    and p.onboarding_completed_at is not null
    and r.placement_races_completed > 0
    and coalesce((select s.show_in_rankings from public.athlete_settings s where s.user_id = p.user_id), true)
    and not exists (select 1 from public.athlete_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = p.user_id) or (b.blocker_id = p.user_id and b.blocked_id = auth.uid()))
    and (p.user_id = auth.uid() or not public.peaq_suspended(p.user_id))
    and (p.city_id = _city_id or exists (select 1 from public.results x join public.events e on e.id = x.event_id
      where x.user_id = p.user_id and x.state = 'published' and x.status in ('finished','dnf') and x.discipline = _discipline
        and e.city_id = _city_id and e.starts_at > now() - interval '6 months'))
  order by r.rating desc, p.username
  limit 200;
$$;

-- Le città (diverse dalla mia) dove sono ospite in almeno uno sport.
create or replace function public.my_guest_cities()
returns table (city_id text, name text, region text)
language sql stable security definer set search_path = public as $$
  select distinct c.id, c.name, c.region
  from public.results x
  join public.events e on e.id = x.event_id
  join public.cities c on c.id = e.city_id
  join public.athlete_profiles p on p.user_id = x.user_id
  where x.user_id = auth.uid() and x.state = 'published' and x.status in ('finished','dnf')
    and e.starts_at > now() - interval '6 months' and e.city_id is distinct from p.city_id
  order by c.name;
$$;
revoke execute on function public.city_ranking_guests(text, text), public.my_guest_cities() from public, anon;
grant execute on function public.city_ranking_guests(text, text), public.my_guest_cities() to authenticated;

-- ── 6. Classifica dei club della settimana.
create table public.club_rank_week_runs (
  week date not null,
  discipline text not null check (discipline in ('run','bike')),
  city_key text not null,
  taken_at timestamptz not null default now(),
  primary key (week, discipline, city_key)
);
create table public.club_rank_weeks (
  week date not null,
  discipline text not null check (discipline in ('run','bike')),
  city_key text not null,
  club_id uuid not null references public.clubs(id) on delete cascade,
  rank integer not null,
  score integer not null,
  primary key (week, discipline, club_id)
);
create index club_rank_weeks_city_idx on public.club_rank_weeks (week, discipline, city_key);
comment on column public.club_rank_weeks.city_key is 'id della città, oppure testo vuoto per i club senza città';
revoke all on public.club_rank_week_runs, public.club_rank_weeks from anon, authenticated;
grant all on public.club_rank_week_runs, public.club_rank_weeks to service_role;
alter table public.club_rank_week_runs enable row level security;
alter table public.club_rank_weeks enable row level security;

-- Il lunedì della settimana in corso, in ora italiana.
create or replace function public.peaq_week_start()
returns date language sql stable as $$ select (date_trunc('week', now() at time zone 'Europe/Rome'))::date; $$;

-- Salva la classifica della settimana per una città e uno sport, se non c'è ancora. true se l'ha salvata adesso.
-- La chiama l'app prima di leggere le frecce: la prima lettura della settimana la scrive.
create or replace function public.save_club_week(_discipline text, _city_id text)
returns boolean language plpgsql security definer set search_path = public as $$
declare w date := public.peaq_week_start(); k text := coalesce(_city_id, ''); n integer;
begin
  if auth.uid() is null or _discipline is null or _discipline not in ('run','bike') then return false; end if;
  insert into public.club_rank_week_runs (week, discipline, city_key) values (w, _discipline, k) on conflict do nothing;
  if not found then return false; end if;
  insert into public.club_rank_weeks (week, discipline, city_key, club_id, rank, score)
    select w, _discipline, k, s.club_id, s.rank::int, s.score from public.peaq_club_scores(_discipline, _city_id) s where s.rank is not null;
  get diagnostics n = row_count;
  perform public.log_activity('club.week_snapshot', 'club_ranking', k, jsonb_build_object('discipline', _discipline, 'week', w, 'clubs', n));
  return true;
end $$;

-- La posizione di ogni club nella classifica salvata questa settimana (nessuna riga per chi allora non era in classifica).
create or replace function public.club_week_moves(_discipline text, _city_id text)
returns table (club_id uuid, week_rank integer, week date)
language sql stable security definer set search_path = public as $$
  select w.club_id, w.rank, w.week from public.club_rank_weeks w
  where auth.uid() is not null and w.week = public.peaq_week_start() and w.discipline = _discipline and w.city_key = coalesce(_city_id, '');
$$;
revoke execute on function public.peaq_week_start() from public, anon, authenticated;
revoke execute on function public.save_club_week(text, text), public.club_week_moves(text, text) from public, anon;
grant execute on function public.save_club_week(text, text), public.club_week_moves(text, text) to authenticated;

-- ── 7. Tessera PEAQ: avviso all'atleta e richieste aperte tra le cose da sistemare.
do $$
declare def text;
begin
  select pg_get_constraintdef(c.oid) into def from pg_constraint c where c.conrelid = 'public.notifications'::regclass and c.conname = 'notifications_kind_check';
  if def is null or position('ARRAY[' in def) = 0 then raise exception 'notifications_kind_check_not_found'; end if;
  if position('''membership_done''' in def) = 0 then
    alter table public.notifications drop constraint notifications_kind_check;
    execute 'alter table public.notifications add constraint notifications_kind_check ' || replace(def, 'ARRAY[', 'ARRAY[''membership_done''::text, ''membership_rejected''::text, ');
  end if;
end $$;

create or replace function public.peaq_membership_notice() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'received' and new.status in ('done', 'rejected') then
    insert into public.notifications (user_id, kind) values (new.user_id, 'membership_' || new.status);
  end if;
  return new;
end $$;
revoke execute on function public.peaq_membership_notice() from public, anon, authenticated;
create trigger peaq_membership_notice after update of status on public.membership_requests for each row execute function public.peaq_membership_notice();

-- admin_attention: la funzione di prima (blocco 25, o quella di uno script successivo) resta com'è con un altro nome;
-- quella nuova aggiunge la chiave membership_requests ({n, oldest}). Il tipo restituito resta jsonb.
alter function public.admin_attention() rename to peaq_attention_base;
revoke execute on function public.peaq_attention_base() from public, anon, authenticated;
create function public.admin_attention()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return public.peaq_attention_base() || jsonb_build_object(
    'membership_requests', (select jsonb_build_object('n', count(*)::int, 'oldest', min(r.created_at)) from public.membership_requests r where r.status = 'received'));
end $$;
revoke execute on function public.admin_attention() from public, anon;
grant execute on function public.admin_attention() to authenticated;

commit;
