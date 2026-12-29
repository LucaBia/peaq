-- PEAQ Race · blocco 23 · «Non lo so» alla registrazione, avviso di nuova Tappa, classifica dei seguiti, più interruttori delle notifiche.
-- Cosa fa:
--  1. «Non lo so» (decisione del 18 novembre, Figma A9b): chi non ha un tempo o i W/kg dice quanti km fa a settimana
--     e parte da 150 / 250 / 350 / 450. I numeri stanno nelle regole: nasce la versione successiva di game_rules,
--     uguale a quella attiva più la chiave start.weekly. Chi ha dichiarato un tempo o i W/kg non cambia; chi salta resta a 250.
--  2. Avviso «Nuova Tappa» (Figma N · B7): quando la Tappa sale nasce una notifica 'new_stage' con il numero della Tappa;
--     se la Tappa torna giù (pubblicazione annullata) l'avviso sparisce. Una notifica si può segnare letta da sola.
--  3. Classifica «Seguiti» (Figma E4 · Seguiti): tu e gli atleti che segui, da ogni città, con le stesse regole
--     della classifica della città (almeno una gara, «mostrami in classifica» acceso, niente bloccati).
--  4. Notifiche (Figma B4.6): quattro interruttori in più, spenti finché l'atleta non li accende.
-- Non cambia la firma di nessuna funzione esistente. Tutto o niente.
begin;

-- ── 1. «Non lo so»: fascia di km a settimana per sport (1 = la più bassa, 4 = la più alta). Vuota = non detta.
alter table public.athlete_performance
  add column run_weekly_band smallint check (run_weekly_band between 1 and 4),
  add column bike_weekly_band smallint check (bike_weekly_band between 1 and 4);

-- Regole: una versione nuova, copia di quella attiva più le fasce. «km» sono i confini delle fasce (meno di 10, 10–25,
-- 25–50, più di 50 per la corsa; meno di 50, 50–150, 150–300, più di 300 per la bici), «rating» il rating di partenza
-- di ogni fascia, «max» il tetto senza un tempo dichiarato (mai sopra Passo).
do $$
declare cur public.game_rules%rowtype;
begin
  select * into cur from public.game_rules where active;
  if cur.version is null then raise exception 'no_active_rules'; end if;
  update public.game_rules set active = false where version = cur.version;
  insert into public.game_rules (version, rules, note, active)
  values ((select max(version) + 1 from public.game_rules),
    jsonb_set(cur.rules, '{start,weekly}', '{"max": 499, "run": {"km": [10, 25, 50], "rating": [150, 250, 350, 450]}, "bike": {"km": [50, 150, 300], "rating": [150, 250, 350, 450]}}'::jsonb),
    'Come la versione ' || cur.version || ', più «Non lo so»: rating di partenza dai km a settimana (150 / 250 / 350 / 450, mai sopra Passo). Decisione del 18 novembre 2026.', true);
end $$;

-- Rating di partenza: come prima (tempo sui 5 o 10 km, W/kg), poi la fascia dei km a settimana, poi il valore di chi salta.
create or replace function public.peaq_start_rating(_discipline text, _user_id uuid, _rules jsonb)
returns integer language plpgsql stable security definer set search_path = public as $$
declare p public.athlete_performance%rowtype; s jsonb := _rules->'start'; minutes numeric; r numeric; band integer; w jsonb;
begin
  select * into p from public.athlete_performance where user_id = _user_id;
  if _discipline = 'run' and p.run_time_seconds is not null and p.run_distance_km is not null then
    minutes := p.run_time_seconds / 60.0 * case when p.run_distance_km = 5 then (s->'run'->>'factor_5k')::numeric else 1 end;
    r := (s->'run'->>'ref_rating')::numeric - (s->'run'->>'per_minute')::numeric * (minutes - (s->'run'->>'ref_minutes_10k')::numeric);
    return least(greatest(floor(r + 0.5)::int, (s->'run'->>'min')::int), (s->'run'->>'max')::int);
  elsif _discipline = 'bike' and p.bike_wkg is not null then
    r := (s->'bike'->>'ref_rating')::numeric + (s->'bike'->>'per_wkg')::numeric * (p.bike_wkg - (s->'bike'->>'ref_wkg')::numeric);
    return least(greatest(floor(r + 0.5)::int, (s->'bike'->>'min')::int), (s->'bike'->>'max')::int);
  end if;
  band := case _discipline when 'run' then p.run_weekly_band when 'bike' then p.bike_weekly_band end;
  w := s->'weekly'->_discipline->'rating';
  if band is not null and jsonb_typeof(w) = 'array' and jsonb_array_length(w) >= band then
    return least((w->>(band - 1))::int, coalesce((s->'weekly'->>'max')::int, 1000));
  end if;
  return (s->>'default')::int;
end $$;
revoke execute on function public.peaq_start_rating(text, uuid, jsonb) from public, anon, authenticated;

-- L'atleta dice quanti km fa a settimana, per sport (vuoto = toglie la risposta). Il rating di partenza si aggiorna da
-- solo (trigger del blocco 11), finché non ha fatto gare. Un tempo o i W/kg dichiarati contano più della fascia.
-- Errori: not_authenticated, invalid_band, profile_missing.
create or replace function public.save_weekly_volume(_run_band integer, _bike_band integer)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if (_run_band is not null and _run_band not between 1 and 4) or (_bike_band is not null and _bike_band not between 1 and 4) then raise exception 'invalid_band'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid) then raise exception 'profile_missing'; end if;
  insert into public.athlete_performance (user_id, run_weekly_band, bike_weekly_band) values (uid, _run_band, _bike_band)
  on conflict (user_id) do update set run_weekly_band = excluded.run_weekly_band, bike_weekly_band = excluded.bike_weekly_band, updated_at = now();
  perform public.log_activity('athlete.weekly_volume', 'athlete', uid::text, jsonb_build_object('run', _run_band, 'bike', _bike_band));
end $$;
revoke execute on function public.save_weekly_volume(integer, integer) from public, anon;
grant execute on function public.save_weekly_volume(integer, integer) to authenticated;

-- ── 2. Avviso «Nuova Tappa». Il tipo nuovo si aggiunge all'elenco chiuso senza togliere quelli messi da altri blocchi.
do $$
declare def text;
begin
  select pg_get_constraintdef(c.oid) into def from pg_constraint c where c.conrelid = 'public.notifications'::regclass and c.conname = 'notifications_kind_check';
  if def is null or position('ARRAY[' in def) = 0 then raise exception 'notifications_kind_check_not_found'; end if;
  if position('''new_stage''' in def) = 0 then
    alter table public.notifications drop constraint notifications_kind_check;
    execute 'alter table public.notifications add constraint notifications_kind_check ' || replace(def, 'ARRAY[', 'ARRAY[''new_stage''::text, ');
  end if;
end $$;
alter table public.notifications add column stage smallint check (stage > 0);

-- Quando la Tappa sale: un avviso con la Tappa raggiunta. Quando scende (pubblicazione annullata): via gli avvisi delle
-- Tappe che non ha più. Qualsiasi problema viene ignorato: il calcolo dei risultati non deve fermarsi per un avviso.
create or replace function public.peaq_stage_notice() returns trigger language plpgsql security definer set search_path = public as $$
declare before integer := 1;
begin
  if tg_op = 'UPDATE' then before := old.level; end if;
  begin
    if new.level > before then
      insert into public.notifications (user_id, kind, stage) values (new.user_id, 'new_stage', new.level);
    elsif new.level < before then
      delete from public.notifications where user_id = new.user_id and kind = 'new_stage' and stage > new.level;
    end if;
  exception when others then null;
  end;
  return new;
end $$;
create trigger peaq_stage_notice after insert or update of level on public.athlete_progression for each row execute function public.peaq_stage_notice();
revoke execute on function public.peaq_stage_notice() from public, anon, authenticated;

-- Segna letta una sola notifica (la propria). Quella di tutte insieme resta mark_notifications_read.
create or replace function public.mark_notification_read(_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.notifications set read_at = now() where id = _id and user_id = auth.uid() and read_at is null;
$$;
revoke execute on function public.mark_notification_read(uuid) from public, anon;
grant execute on function public.mark_notification_read(uuid) to authenticated;

-- ── 3. Classifica dei seguiti: chi chiama più gli atleti che segue, in uno sport, da ogni città. Stesse regole di
--       city_ranking: almeno una gara che ha mosso il rating, «mostrami nelle classifiche» acceso, niente bloccati.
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
  order by r.rating desc, p.username
  limit 200;
$$;
revoke execute on function public.following_ranking(text) from public, anon;
grant execute on function public.following_ranking(text) to authenticated;

-- ── 4. Notifiche: sorpassi in classifica, amici iscritti a una gara, riepilogo del lunedì, novità e offerte.
--       Spenti in partenza: valgono quando l'atleta li accende (le novità e offerte chiedono un sì esplicito).
alter table public.notification_preferences
  add column rank_passes boolean not null default false,
  add column friends_signup boolean not null default false,
  add column weekly_summary boolean not null default false,
  add column news_offers boolean not null default false;

commit;
