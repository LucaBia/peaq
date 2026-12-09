-- PEAQ Race · blocco 37 · tre avvisi nuovi (decisioni di Giovanni del 9 dicembre 2026, docs/08 voci 15, 54 e 67).
--
--  1. «Nuova Tappa» con gli XP e la gara (voce 15): l'avviso `new_stage` del blocco 23 porta ora anche gli XP presi
--     (colonna facoltativa `xp_gained`) e la gara che li ha dati (la colonna `event_id` che c'è già). Si riempiono solo
--     quando la Tappa sale perché una gara è stata pubblicata: il trigger riconosce la gara dal blocco che
--     `admin_publish_results` e le correzioni tengono sulla gara (`pg_advisory_xact_lock`), così una gara in anteprima
--     di un'altra data non viene scambiata per quella giusta. Se non è chiaro, i due campi restano vuoti e l'avviso è
--     quello di prima. Le descrizioni dei premi stanno nell'app (testi italiano e inglese), non nel database.
--  2. «Lobby aperta» (voce 54): tipo nuovo `lobby_open`. Ogni 15 minuti (pg_cron, come la lista d'attesa del blocco 33)
--     chi ha un posto confermato riceve un avviso quando la lobby della sua gara si apre (24 ore prima del via,
--     `peaq_lobby_opens` del blocco 21) e non è ancora chiusa. Una volta sola per gara e atleta.
--  3. «Nuove gare» (voce 67): tipo nuovo `new_race`. Quando una gara viene pubblicata con le iscrizioni aperte, o le
--     iscrizioni si aprono, chi fa quello sport riceve un avviso, una volta sola per gara e atleta. Prudente: mai per le
--     gare su invito, né per quelle con la data da definire o già partite, né per chi ha già un posto. Interruttore
--     nuovo `notification_preferences.new_races` (acceso in partenza); come «Risultati e rating» e «Nuovi follower»,
--     vale per l'elenco dentro l'app (si filtra alla lettura: se lo spegni, gli avvisi spariscono; se lo riaccendi tornano).
--     Anche `lobby_opening` («Apertura lobby e promemoria gare») ora vale per gli avvisi `lobby_open`, e per chi non ha
--     mai scelto vale «acceso».
--
-- Compatibile con il sito pubblicato da main: nessuna firma cambiata (my_notifications resta con le stesse colonne),
-- nessuna colonna tolta; il codice vecchio non conosce i due tipi nuovi e li salta. Si rieseguono senza danni solo
-- fino al primo `alter table` (tutto o niente: in caso di errore non cambia niente).
begin;

-- ── 0. I tipi nuovi nell'elenco chiuso (metodo dei blocchi 23 e 25: non toglie quelli di altri blocchi).
do $$
declare def text; k text;
begin
  select pg_get_constraintdef(c.oid) into def from pg_constraint c where c.conrelid = 'public.notifications'::regclass and c.conname = 'notifications_kind_check';
  if def is null or position('ARRAY[' in def) = 0 then raise exception 'notifications_kind_check_not_found'; end if;
  foreach k in array array['lobby_open', 'new_race'] loop
    if position('''' || k || '''' in def) = 0 then
      alter table public.notifications drop constraint notifications_kind_check;
      execute 'alter table public.notifications add constraint notifications_kind_check ' || replace(def, 'ARRAY[', 'ARRAY[''' || k || '''::text, ');
      select pg_get_constraintdef(c.oid) into def from pg_constraint c where c.conrelid = 'public.notifications'::regclass and c.conname = 'notifications_kind_check';
    end if;
  end loop;
end $$;

-- Una sola volta per gara e atleta, per i due avvisi legati a una gara.
create unique index notifications_one_per_event_kind on public.notifications (user_id, event_id, kind) where kind in ('lobby_open', 'new_race');
alter table public.notifications add column xp_gained integer check (xp_gained > 0);
comment on column public.notifications.xp_gained is 'solo per new_stage: gli XP presi dalla gara che ha fatto salire la Tappa (event_id); vuoto se non è chiaro';
alter table public.notification_preferences add column new_races boolean not null default true;

-- ── 1. «Nuova Tappa» con XP e gara.
-- La gara in corso di pubblicazione o di correzione: quella il cui blocco (pg_advisory_xact_lock, chiave
-- hashtext('peaq_event_' || id)) è tenuto da questa stessa transazione, tra le gare in anteprima dell'atleta.
-- Una sola gara possibile, altrimenti null. Qualsiasi problema dà null.
create or replace function public.peaq_event_being_published(_user_id uuid)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare ids uuid[];
begin
  select array_agg(distinct r.event_id) into ids
  from public.results r
  where r.user_id = _user_id and r.state = 'preview'
    and exists (select 1 from pg_locks l
      where l.locktype = 'advisory' and l.pid = pg_backend_pid() and l.objsubid = 1
        and l.classid = ((hashtext('peaq_event_' || r.event_id::text)::bigint >> 32) & 4294967295)::oid
        and l.objid = (hashtext('peaq_event_' || r.event_id::text)::bigint & 4294967295)::oid);
  return case when coalesce(array_length(ids, 1), 0) = 1 then ids[1] else null end;
exception when others then
  return null;
end $$;
revoke execute on function public.peaq_event_being_published(uuid) from public, anon, authenticated;

create or replace function public.peaq_stage_notice() returns trigger language plpgsql security definer set search_path = public as $$
declare before integer := 1; ev uuid; gained integer;
begin
  if tg_op = 'UPDATE' then before := old.level; end if;
  begin
    if new.level > before then
      if tg_op = 'UPDATE' and new.xp > old.xp then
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
revoke execute on function public.peaq_stage_notice() from public, anon, authenticated;

-- ── 2. «Lobby aperta», ogni 15 minuti. Quanti avvisi nuovi.
create or replace function public.peaq_cron_lobby_open()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  insert into public.notifications (user_id, kind, event_id)
  select r.user_id, 'lobby_open', r.event_id
  from public.registrations r
  join public.events e on e.id = r.event_id
  join public.athlete_profiles p on p.user_id = r.user_id
  where r.status = 'confirmed' and e.status = 'published' and not e.date_tbd
    and public.peaq_lobby_opens(e) <= now() and public.peaq_lobby_closes(e) > now()
  on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 then perform public.log_activity('system.lobby_open', null, null, jsonb_build_object('notices', n)); end if;
  return n;
end $$;
revoke execute on function public.peaq_cron_lobby_open() from public, anon, authenticated;

select cron.unschedule(jobname) from cron.job where jobname = 'peaq-lobby-aperta';
select cron.schedule('peaq-lobby-aperta', '*/15 * * * *', 'select public.peaq_cron_lobby_open()');

-- ── 3. «Nuove gare». Quando una gara è pubblicata con le iscrizioni aperte (appena creata, o appena aperta).
create or replace function public.peaq_new_race_notice() returns trigger language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  begin
    if new.status = 'published' and new.signup_open and not new.invite_only and not new.date_tbd and new.starts_at > now()
       and (tg_op = 'INSERT' or not (old.status = 'published' and old.signup_open)) then
      insert into public.notifications (user_id, kind, event_id)
      select p.user_id, 'new_race', new.id
      from public.athlete_profiles p
      where p.onboarding_completed_at is not null
        and (new.discipline = 'both' or p.discipline = 'both' or p.discipline = new.discipline)
        and not exists (select 1 from public.registrations r where r.event_id = new.id and r.user_id = p.user_id)
      on conflict do nothing;
      get diagnostics n = row_count;
      if n > 0 then perform public.log_activity('system.new_race', 'event', new.id::text, jsonb_build_object('notices', n)); end if;
    end if;
  exception when others then null;
  end;
  return new;
end $$;
revoke execute on function public.peaq_new_race_notice() from public, anon, authenticated;
create trigger peaq_new_race_notice after insert or update of status, signup_open on public.events for each row execute function public.peaq_new_race_notice();

-- ── 4. La lettura: stessa forma di prima, più i due interruttori (senza scelte salvate si vede tutto).
create or replace function public.my_notifications()
returns table (id uuid, kind text, actor_id uuid, actor_username text, unread boolean, created_at timestamptz, event_id uuid, event_title text)
language sql stable security definer set search_path = public as $$
  select n.id, n.kind, n.actor_id, p.username, n.read_at is null, n.created_at, n.event_id, e.title
  from public.notifications n
  left join public.athlete_profiles p on p.user_id = n.actor_id
  left join public.events e on e.id = n.event_id
  left join public.notification_preferences np on np.user_id = n.user_id
  where n.user_id = auth.uid() and (n.actor_id is null or public.athlete_visible(n.actor_id))
    and (n.kind <> 'race_result' or coalesce(np.results, true))
    and (n.kind <> 'new_follower' or coalesce(np.new_followers, true))
    and (n.kind <> 'new_race' or coalesce(np.new_races, true))
    and (n.kind <> 'lobby_open' or coalesce(np.lobby_opening, true))
  order by n.created_at desc limit 50;
$$;

commit;
