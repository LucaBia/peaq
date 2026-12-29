-- PEAQ Race · blocco 29 · regole di gioco versione 4, partenze piccole unite, correzione di un risultato, lista di controllo,
-- premi degli inviti automatici (decisioni di Giovanni dell'8 dicembre 2026, docs/06-decisioni-aperte.md).
-- Cosa fa:
--  1. Regole versione 4 in game_rules (si aggiunge una versione, il calcolo non cambia): XP per punto di rating 1 (massimo 50)
--     invece di 2 (massimo 100); margine di retrocessione 50 invece di 25; +5 di benvenuto nelle prime 5 gare con rating invece
--     di 10; il resto uguale alla versione attiva. Chiavi nuove: start.lock_after_race (punto 2), invite (punto 6),
--     starts.merge_below (punto 3, la usa il pannello). Ogni gara salva la versione usata: le gare già pubblicate restano con la
--     loro, e una correzione (punto 4) ricalcola con la versione della gara.
--  2. Tempo dichiarato bloccato dopo la prima gara corsa: il rating di partenza si ricalcola al cambio del tempo (o dei W/kg, o
--     della fascia di «Non lo so») solo finché l'atleta non ha un risultato pubblicato da arrivato o ritirato in quello sport,
--     anche se quella gara non ha mosso il rating (meno di 5 classificati). Vale con le regole che hanno start.lock_after_race.
--  3. Partenze piccole unite: admin_merge_starts sposta le leghe di una partenza in un'altra e con loro gli iscritti, prima che
--     ci siano risultati. La proposta (lega più vicina con una partenza; a parità, quella sopra) la fa il pannello, l'admin conferma.
--  4. Correzione di un risultato già pubblicato, anche con gare successive: si ricalcola solo quella gara partendo dallo stato
--     di prima di quella gara (salvato alla pubblicazione), le gare successive restano come sono. Vedi il commento del punto 4.
--     Funzioni: admin_save_correction, admin_correction_preview, admin_publish_correction, admin_discard_correction.
--  5. Lista di controllo: una gara passa da bozza a pubblicata solo se ha la data (o «data da definire»), il numero di posti e
--     almeno una partenza (errore publish_incomplete). Foto, briefing, percorso e orari restano un consiglio del pannello.
--  6. Premi degli inviti automatici: alla pubblicazione della prima gara finita dell'invitato, chi ha invitato riceve una gara
--     gratis (massimo 3 da inviti per anno solare; oltre, solo gli XP) e +100 XP. L'invitato riceve la prima gara a metà prezzo
--     quando accetta l'invito (credito «invited_first_race»; dato anche a chi ha già accettato e non ha ancora finito una gara).
-- Funzioni esistenti ricreate con la stessa firma: peaq_compute_event, peaq_performance_start, admin_publish_results,
-- admin_unpublish_results, accept_invite, events_guard. Il sito pubblicato da main le chiama come prima.
-- Tutto o niente.
begin;

-- ── 1. Regole versione 4: copia di quella attiva con i numeri dell'8 dicembre.
do $$
declare cur public.game_rules%rowtype; r jsonb; v integer;
begin
  select * into cur from public.game_rules where active;
  if cur.version is null then raise exception 'no_active_rules'; end if;
  r := cur.rules;
  r := jsonb_set(r, '{xp,per_rating_point}', '1');
  r := jsonb_set(r, '{xp,rating_cap}', '50');
  r := jsonb_set(r, '{league,relegation_margin}', '50');
  r := jsonb_set(r, '{rating,welcome_races}', '5');
  r := jsonb_set(r, '{start,lock_after_race}', 'true');
  r := r || jsonb_build_object(
    'invite', jsonb_build_object('free_races_per_year', 3, 'xp', 100, 'credit_months', 12),
    'starts', jsonb_build_object('merge_below', 5));
  v := (select max(g.version) + 1 from public.game_rules g);
  update public.game_rules set active = false where version = cur.version;
  insert into public.game_rules (version, rules, note, active)
  values (v, r, 'Versione ' || v || ' (decisioni dell''8 dicembre 2026): come la ' || cur.version
    || ', con 1 XP per punto di rating (massimo 50), retrocessione 50 punti sotto la soglia, +5 di benvenuto nelle prime 5 gare con rating, '
    || 'tempo dichiarato bloccato dopo la prima gara corsa, premi degli inviti automatici, partenze sotto i 5 iscritti da unire.', true);
end $$;

-- Le regole di una versione precisa (quelle salvate su una gara); senza versione, quelle attive.
create or replace function public.peaq_rules_for(_version integer)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select g.rules || jsonb_build_object('version', g.version) from public.game_rules g where g.version = _version), public.peaq_rules());
$$;

-- ── 2. Tempo dichiarato bloccato dopo la prima gara corsa. Uguale al blocco 11, più la condizione sui risultati pubblicati.
create or replace function public.peaq_performance_start() returns trigger language plpgsql security definer set search_path = public as $$
declare rules jsonb; r record; s integer; locked boolean;
begin
  begin
    rules := public.peaq_rules();
    if rules is not null then
      locked := coalesce((rules->'start'->>'lock_after_race')::boolean, false);
      for r in select a.discipline from public.athlete_ratings a where a.user_id = new.user_id and a.rated_races = 0
          and not (locked and exists (select 1 from public.results x where x.user_id = a.user_id and x.discipline = a.discipline
                                      and x.state = 'published' and x.status in ('finished','dnf'))) loop
        s := public.peaq_start_rating(r.discipline, new.user_id, rules);
        update public.athlete_ratings set rating = s, start_rating = s, league = public.peaq_league_for(s, rules), updated_at = now()
        where user_id = new.user_id and discipline = r.discipline and rated_races = 0;
      end loop;
    end if;
  exception when others then null;
  end;
  return new;
end $$;

-- ── 3. Il calcolo di una gara, con le regole date e (per una correzione) dallo stato di prima di quella gara.
-- È il calcolo del blocco 11, parola per parola, con due differenze:
--  · le regole arrivano da fuori (_rules) invece che da peaq_rules();
--  · con _correction = true i risultati in anteprima sono quelli della correzione, e lo stato di ogni atleta (rating, lega,
--    rating di partenza, gare con rating, gare protette) non è quello di adesso ma quello salvato nella riga pubblicata
--    (details → before) al momento della pubblicazione. Gli XP di prima e le gare finite prima si ricavano dai risultati
--    pubblicati prima di questa gara. La lega scelta alla conferma è già dentro lo stato salvato.
create or replace function public.peaq_compute_core(_event_id uuid, _start_from_league boolean, _rules jsonb, _correction boolean)
returns table (user_id uuid, wave_id uuid, status text, place integer, km numeric, classified integer, rated boolean,
  rating_before integer, rating_after integer, league_before text, league_after text, promoted boolean,
  rated_races_before integer, rated_races_after integer, protection_before smallint, protection_after smallint,
  start_before integer, start_after integer, had_row boolean, first_race boolean,
  xp integer, xp_lines jsonb, xp_before integer, stage_after integer)
language plpgsql stable security definer set search_path = public as $$
declare
  e public.events%rowtype; rules jsonb := _rules; rr jsonb; rx jsonb; c record;
  order_ text[] := array['valle','collina','passo','cresta','vetta','peaq'];
  from_league boolean := coalesce(_start_from_league, false) and not coalesce(_correction, false);
  k numeric; raw integer; welcome integer; newr integer; floor_ integer; nat text; cur text; prot smallint; prom boolean;
  lines jsonb; total integer; km_xp integer; gain integer; pod integer;
begin
  select * into e from public.events ev where ev.id = _event_id;
  if e.id is null or rules is null then return; end if;
  rr := rules->'rating'; rx := rules->'xp';

  for c in
    with res as (
      select x.user_id as uid, x.wave_id as wid, x.status as st, x.position_wave as entered, x.eliminated_lap as lap, x.km as km_in,
        coalesce(x.wave_id::text, 'all') as grp, pb.details->'before' as bef, pb.published_at as pub_at
      from public.results x
      left join public.results pb on coalesce(_correction, false) and pb.event_id = x.event_id and pb.user_id = x.user_id and pb.state = 'published'
      where x.event_id = _event_id and x.state = 'preview'
    ),
    grp as (
      select r.grp, count(*) filter (where r.st = 'finished') as finished,
        count(*) filter (where r.st = 'finished' and r.entered is not null) as placed,
        count(*) filter (where r.st in ('finished','dnf')) as n,
        coalesce(max(r.lap) filter (where r.st = 'finished'), 0) as last_lap
      from res r group by r.grp
    ),
    pl as (
      select r.*, g.n, g.last_lap,
        case when r.st = 'finished' and r.entered is not null then r.entered
             when r.st = 'finished' then 1 + g.placed + (select count(*) from res o where o.grp = r.grp and o.st = 'finished' and o.entered is null and o.lap > r.lap)
             when r.st = 'dnf' then 1 + g.finished end::int as place
      from res r join grp g on g.grp = r.grp
    ),
    stt as (
      select p.*,
        case when _correction then coalesce((p.bef->>'had_row')::boolean, false) else a.user_id is not null end as had_row,
        case when _correction then coalesce((p.bef->>'rated_races')::int, 0) else coalesce(a.rated_races, 0) end as races,
        case when _correction then coalesce((p.bef->>'protection_left')::smallint, 0::smallint) else coalesce(a.protection_left, 0::smallint) end as prot,
        reg.league_snapshot as chosen,
        case when _correction then coalesce((p.bef->>'xp')::int, greatest(coalesce(pr.xp, 0) - coalesce((select sum(l.xp_earned) from public.results l
               where l.user_id = p.uid and l.state = 'published' and l.published_at >= p.pub_at), 0), 0)::int)
             else coalesce(pr.xp, 0) end as xp0,
        -- Gare finite prima di questa: quelle salvate alla pubblicazione (come nel calcolo normale); per le gare pubblicate
        -- prima del blocco 29, che non le hanno salvate, si contano i risultati.
        case when _correction then coalesce((p.bef->>'events_completed')::int, (select count(*) from public.results l where l.user_id = p.uid and l.state = 'published' and l.status = 'finished'
               and l.event_id <> _event_id and l.published_at < p.pub_at)::int)
             else coalesce(pr.events_completed, 0) end as done0,
        case when _correction then (p.bef->>'rating')::int else a.rating end as a_rating,
        case when _correction then p.bef->>'league' else a.league end as a_league,
        case when _correction then (p.bef->>'start_rating')::int else a.start_rating end as a_start
      from pl p
      left join public.athlete_ratings a on a.user_id = p.uid and a.discipline = e.discipline
      left join public.athlete_progression pr on pr.user_id = p.uid
      left join public.registrations reg on reg.event_id = _event_id and reg.user_id = p.uid
    ),
    st2 as (
      select s.*,
        case when from_league and s.races = 0 and (rules->'start'->'chosen_league') ? coalesce(s.chosen, '')
               then (rules->'start'->'chosen_league'->>s.chosen)::int
             else coalesce(s.a_rating, public.peaq_start_rating(e.discipline, s.uid, rules)) end as rb
      from stt s
    ),
    st3 as (
      select s.*,
        case when from_league and s.races = 0 and (rules->'start'->'chosen_league') ? coalesce(s.chosen, '') then s.rb
             else coalesce(s.a_start, case when s.races = 0 then s.rb end, (rules->'start'->>'default')::int) end as start0,
        case when from_league and s.races = 0 and (rules->'start'->'chosen_league') ? coalesce(s.chosen, '') then public.peaq_league_for(s.rb, rules)
             else coalesce(s.a_league, public.peaq_league_for(s.rb, rules)) end as lb
      from st2 s
    )
    select s.*,
      (select coalesce(sum(case when s.place < o.place then 1 when s.place = o.place then 0.5 else 0 end), 0)
         from st3 o where o.grp = s.grp and o.uid <> s.uid and o.st in ('finished','dnf')) as real_pts,
      (select coalesce(sum(1 / (1 + power(10::numeric, (o.rb - s.rb) / (rr->>'scale')::numeric))), 0)
         from st3 o where o.grp = s.grp and o.uid <> s.uid and o.st in ('finished','dnf')) as exp_pts
    from st3 s
  loop
    user_id := c.uid; wave_id := c.wid; status := c.st; place := c.place; classified := c.n;
    rating_before := c.rb; league_before := c.lb; rated_races_before := c.races; protection_before := c.prot;
    start_before := c.start0; start_after := c.start0; had_row := c.had_row; xp_before := c.xp0;
    rated := c.st in ('finished','dnf') and c.n >= (rr->>'min_classified')::int;
    first_race := c.st = 'finished' and c.done0 = 0;
    km := coalesce(c.km_in,
      case when c.st not in ('finished','dnf') then 0
           when e.lap_m is not null and c.lap is not null then round(c.lap * e.lap_m / 1000.0, 2)
           when e.lap_m is not null and e.format = 'elimination' and c.st = 'finished' then round((c.last_lap + 1) * e.lap_m / 1000.0, 2)
           when c.st = 'finished' and e.distance_m is not null then round(e.distance_m / 1000.0, 2)
           when c.st = 'finished' and e.lap_m is not null and e.laps is not null then round(e.laps * e.lap_m / 1000.0, 2)
           else 0 end);

    newr := c.rb; cur := c.lb; prot := c.prot; prom := false;
    if rated then
      k := case when c.races < (rr->>'first_races')::int then (rr->>'k_first_races')::numeric else (rr->>'k')::numeric end;
      raw := floor(k / (c.n - 1) * (c.real_pts - c.exp_pts) + 0.5)::int;
      welcome := case when c.st = 'finished' and c.races < (rr->>'welcome_races')::int then (rr->>'welcome_points')::int else 0 end;
      newr := c.rb + raw + welcome;
      floor_ := c.start0 - (rr->>'floor_below_start')::int;
      if newr < floor_ then newr := greatest(newr, least(c.rb, floor_)); end if;
      newr := least(greatest(newr, (rr->>'min')::int), (rr->>'max')::int);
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
    end if;
    rating_after := newr; league_after := cur; promoted := prom; protection_after := prot;
    rated_races_after := c.races + case when rated then 1 else 0 end;

    lines := '[]'::jsonb; total := 0;
    km_xp := floor(km * (rx->'per_km'->>e.discipline)::numeric + 0.5)::int;
    if c.st = 'finished' then
      lines := lines || jsonb_build_object('k', 'finished', 'xp', (rx->>'finished')::int); total := total + (rx->>'finished')::int;
      if km_xp > 0 then lines := lines || jsonb_build_object('k', 'km', 'xp', km_xp); total := total + km_xp; end if;
      if c.place between 1 and jsonb_array_length(rx->'podium') then
        pod := (rx->'podium'->>(c.place - 1))::int;
        lines := lines || jsonb_build_object('k', 'podium', 'xp', pod); total := total + pod;
      end if;
      gain := least(greatest(newr - c.rb, 0) * (rx->>'per_rating_point')::int, (rx->>'rating_cap')::int);
      if gain > 0 then lines := lines || jsonb_build_object('k', 'rating', 'xp', gain); total := total + gain; end if;
      if first_race then lines := lines || jsonb_build_object('k', 'first_race', 'xp', (rx->>'first_race')::int); total := total + (rx->>'first_race')::int; end if;
    elsif c.st = 'dnf' then
      lines := lines || jsonb_build_object('k', 'dnf', 'xp', (rx->>'dnf')::int); total := total + (rx->>'dnf')::int;
      if km_xp > 0 then lines := lines || jsonb_build_object('k', 'km', 'xp', km_xp); total := total + km_xp; end if;
    end if;
    if prom then lines := lines || jsonb_build_object('k', 'promotion', 'xp', (rx->>'promotion')::int); total := total + (rx->>'promotion')::int; end if;
    xp := total; xp_lines := lines; stage_after := public.peaq_stage_for_xp(c.xp0 + total, rules);
    return next;
  end loop;
end $$;

-- Anteprima e pubblicazione di sempre: le regole attive, lo stato di adesso. Stessa firma e stesse colonne del blocco 11.
create or replace function public.peaq_compute_event(_event_id uuid, _start_from_league boolean)
returns table (user_id uuid, wave_id uuid, status text, place integer, km numeric, classified integer, rated boolean,
  rating_before integer, rating_after integer, league_before text, league_after text, promoted boolean,
  rated_races_before integer, rated_races_after integer, protection_before smallint, protection_after smallint,
  start_before integer, start_after integer, had_row boolean, first_race boolean,
  xp integer, xp_lines jsonb, xp_before integer, stage_after integer)
language sql stable security definer set search_path = public as $$
  select * from public.peaq_compute_core(_event_id, _start_from_league, public.peaq_rules(), false);
$$;

-- ── 6. Premio dell'invito (prima del punto 4, perché lo usano le pubblicazioni). Si dà una volta sola per invitato:
-- l'invito passa a «credited». Gara gratis se chi ha invitato ne ha avute meno di 3 da inviti nell'anno solare (ora italiana),
-- valida 12 mesi; +100 XP sempre. I numeri si leggono da game_rules → invite; senza, valgono questi.
create or replace function public.peaq_invite_reward(_user_id uuid, _event_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare i public.invites%rowtype; ir jsonb; max_free integer; bonus integer; months integer; given integer; free_ boolean := false; rules jsonb;
begin
  select * into i from public.invites v where v.invited_user_id = _user_id for update;
  if i.inviter_id is null or i.status = 'credited' then return; end if;
  rules := public.peaq_rules();
  ir := coalesce(rules->'invite', '{}'::jsonb);
  max_free := coalesce((ir->>'free_races_per_year')::int, 3);
  bonus := coalesce((ir->>'xp')::int, 100);
  months := coalesce((ir->>'credit_months')::int, 12);
  select count(*) into given from public.race_credits c
  where c.user_id = i.inviter_id and c.source = 'invite' and c.kind = 'free'
    and c.created_at >= (date_trunc('year', now() at time zone 'Europe/Rome') at time zone 'Europe/Rome');
  if given < max_free then
    insert into public.race_credits (user_id, source, kind, expires_at) values (i.inviter_id, 'invite', 'free', now() + make_interval(months => months));
    free_ := true;
  end if;
  if bonus > 0 then
    insert into public.athlete_progression (user_id) values (i.inviter_id) on conflict do nothing;
    update public.athlete_progression set xp = xp + bonus, level = public.peaq_stage_for_xp(xp + bonus, rules), updated_at = now()
    where user_id = i.inviter_id;
  end if;
  update public.invites set status = 'credited', updated_at = now() where invited_user_id = _user_id;
  perform public.log_activity('invite.reward', 'athlete', i.inviter_id::text,
    jsonb_build_object('invited', _user_id, 'event_id', _event_id, 'free_race', free_, 'xp', bonus, 'free_this_year', given + case when free_ then 1 else 0 end));
end $$;

-- Pubblicazione: uguale al blocco 11 con quattro aggiunte: lo stato di prima salva anche gli XP (serve alla correzione), le gare
-- di piazzamento si leggono dalle regole (rating.first_races), la Tappa si ricalcola dagli XP di adesso, e chi finisce la sua
-- prima gara fa scattare il premio dell'invito.
create or replace function public.admin_publish_results(_event_id uuid, _start_from_league boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; rules jsonb; c record; n integer := 0; reg_status text; entered integer; placement integer;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  select * into e from public.events where id = _event_id;
  if e.id is null then raise exception 'not_found'; end if;
  rules := public.peaq_rules();
  if rules is null then raise exception 'no_rules'; end if;
  placement := coalesce((rules->'rating'->>'first_races')::int, 3);
  if exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'published') then raise exception 'already_published'; end if;
  if not exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'preview') then raise exception 'no_results'; end if;
  if exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'preview' and x.status = 'finished'
             and x.position_wave is null and x.eliminated_lap is null) then raise exception 'incomplete'; end if;

  for c in select * from public.peaq_compute_event(_event_id, _start_from_league) loop
    if c.status in ('finished','dnf') then
      update public.athlete_ratings set rating = c.rating_after, league = c.league_after, start_rating = c.start_after,
        rated_races = c.rated_races_after, protection_left = c.protection_after,
        provisional = c.rated_races_after < placement_races_required,
        placement_races_completed = least(c.rated_races_after, placement_races_required)::smallint, updated_at = now()
      where user_id = c.user_id and discipline = e.discipline;
      if not found then
        insert into public.athlete_ratings (user_id, discipline, rating, league, start_rating, rated_races, protection_left, provisional, placement_races_completed)
        values (c.user_id, e.discipline, c.rating_after, c.league_after, c.start_after, c.rated_races_after, c.protection_after,
          c.rated_races_after < placement, least(c.rated_races_after, placement)::smallint);
      end if;
      if c.rated then
        insert into public.rating_history (user_id, discipline, event_id, rating_before, rating_after, reason)
        values (c.user_id, e.discipline, _event_id, c.rating_before, c.rating_after, 'race');
      end if;
      insert into public.athlete_progression (user_id) values (c.user_id) on conflict do nothing;
      -- La Tappa dagli XP di adesso: se chi ha invitato è nella stessa gara, il suo +100 dell'invito può essere arrivato prima.
      update public.athlete_progression set xp = xp + c.xp, level = public.peaq_stage_for_xp(xp + c.xp, rules),
        events_completed = events_completed + case when c.status = 'finished' then 1 else 0 end, updated_at = now()
      where user_id = c.user_id;
    end if;
    select g.status into reg_status from public.registrations g where g.event_id = _event_id and g.user_id = c.user_id;
    select x.position_wave into entered from public.results x where x.event_id = _event_id and x.user_id = c.user_id and x.state = 'preview';
    update public.results set
      position_wave = c.place, km = c.km, rating_before = c.rating_before, rating_after = c.rating_after, xp_earned = c.xp,
      league_before = c.league_before, league_after = c.league_after, state = 'published', published_at = now(),
      details = jsonb_build_object('entered_place', entered, 'classified', c.classified, 'rated', c.rated, 'promoted', c.promoted,
        'xp_lines', c.xp_lines, 'stage_after', c.stage_after, 'registration_status', reg_status, 'first_race', c.first_race,
        'before', jsonb_build_object('had_row', c.had_row, 'rating', c.rating_before, 'league', c.league_before,
          'start_rating', c.start_before, 'rated_races', c.rated_races_before, 'protection_left', c.protection_before, 'xp', c.xp_before,
          'events_completed', greatest(coalesce((select g.events_completed from public.athlete_progression g where g.user_id = c.user_id), 0) - (c.status = 'finished')::int, 0)))
    where event_id = _event_id and user_id = c.user_id and state = 'preview';
    update public.registrations set status = c.status, updated_at = now()
    where event_id = _event_id and user_id = c.user_id and c.status in ('finished','dnf','dns');
    if c.status in ('finished','dnf') then
      insert into public.notifications (user_id, kind, event_id) values (c.user_id, 'race_result', _event_id);
    end if;
    if c.status = 'finished' and c.first_race then perform public.peaq_invite_reward(c.user_id, _event_id); end if;
    n := n + 1;
  end loop;

  update public.events set rules_version = (rules->>'version')::int where id = _event_id;
  perform public.log_activity('results.publish', 'event', _event_id::text,
    jsonb_build_object('athletes', n, 'rules', (rules->>'version')::int, 'start_from_league', _start_from_league));
  return n;
end $$;

-- Annulla la pubblicazione: uguale al blocco 11, più una riga: una correzione salvata e non pubblicata si butta.
-- Il premio di un invito già dato resta (si dà una volta sola).
create or replace function public.admin_unpublish_results(_event_id uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare rules jsonb; x public.results%rowtype; b jsonb; n integer := 0;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  rules := public.peaq_rules();
  if not exists (select 1 from public.results r where r.event_id = _event_id and r.state = 'published') then raise exception 'not_published'; end if;
  if exists (select 1 from public.results r join public.results l on l.user_id = r.user_id and l.discipline = r.discipline
             and l.state = 'published' and l.event_id <> r.event_id and l.published_at > r.published_at
             where r.event_id = _event_id and r.state = 'published') then raise exception 'later_results'; end if;
  delete from public.results where event_id = _event_id and state = 'preview';

  for x in select * from public.results r where r.event_id = _event_id and r.state = 'published' loop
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
  perform public.log_activity('results.unpublish', 'event', _event_id::text, jsonb_build_object('athletes', n));
  return n;
end $$;

-- ── 4. Correzione di un risultato pubblicato.
-- Come funziona, per ogni atleta della gara (tutti, perché cambiando un posto cambia il confronto di tutti):
--  · il nuovo calcolo di questa gara parte dallo stato che l'atleta aveva prima di questa gara (salvato alla pubblicazione)
--    e usa le regole della gara (events.rules_version): nuova variazione = rating dopo − rating prima, nuovi XP;
--  · se l'atleta NON ha gare pubblicate dopo questa (nello stesso sport) il suo stato diventa quello del nuovo calcolo,
--    esattamente come se la gara fosse stata annullata e pubblicata di nuovo;
--  · se HA gare pubblicate dopo, quelle restano come sono (risultati, rating prima e dopo, XP). Al rating di adesso si somma
--    la differenza: rating di adesso + (nuova variazione − vecchia variazione), tra 0 e 1000. Esempio: la gara gli aveva dato
--    +12, il nuovo calcolo dà −4, dopo ha corso altre due gare ed è a 540: diventa 540 + (−4 − 12) = 524. Le gare con rating
--    contate cambiano di 1 se la gara ora muove il rating e prima no (o il contrario). La lega segue il nuovo rating con le regole
--    di sempre (promozione subito; retrocessione solo oltre il margine e senza gare protette), senza XP di promozione;
--    Nelle gare dopo non cambia niente di visibile; cambia solo lo stato «di prima» che ognuna tiene per poter essere annullata
--    (rating + la stessa differenza), così annullarne una non cancella la correzione;
--  · gli XP di adesso cambiano della differenza tra nuovi e vecchi XP della gara (e la Tappa di conseguenza);
--  · la riga del risultato prende i nuovi valori (versione + 1) e tiene in details → previous quelli vecchi;
--  · nello storico del rating la riga della gara prende i nuovi valori; con gare dopo si aggiunge una riga «correction»
--    con il salto del rating di adesso; nel registro attività «results.correct» dice quanti atleti avevano gare dopo.
-- I risultati da correggere si salvano come anteprima accanto a quelli pubblicati (versione + 1); finché non si pubblicano
-- non cambia niente. Atleti: solo quelli che hanno già un risultato pubblicato in questa gara, tutti.

-- Il piano della correzione: cosa diventa ogni atleta. Lo usano l'anteprima e la pubblicazione.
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
                     and l.event_id <> _event_id and l.published_at > p.published_at);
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

-- Salva la correzione come anteprima. Ogni riga come in admin_save_results: user_id, status, place, eliminated_lap, km.
-- Errori: forbidden, not_found, invalid, not_published, invalid_status, not_in_results (atleta senza risultato pubblicato
-- in questa gara), missing_athletes (manca qualcuno che ha un risultato pubblicato), invalid_places.
create or replace function public.admin_save_correction(_event_id uuid, _rows jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; r jsonb; uid uuid; st text; p public.results%rowtype; n integer := 0;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  select * into e from public.events where id = _event_id;
  if e.id is null then raise exception 'not_found'; end if;
  if _rows is null or jsonb_typeof(_rows) <> 'array' then raise exception 'invalid'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  if not exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'published') then raise exception 'not_published'; end if;
  delete from public.results where event_id = _event_id and state = 'preview';
  for r in select * from jsonb_array_elements(_rows) loop
    uid := (r->>'user_id')::uuid; st := r->>'status';
    if st is null or st not in ('finished','dnf','dns','dsq') then raise exception 'invalid_status'; end if;
    select * into p from public.results x where x.event_id = _event_id and x.user_id = uid and x.state = 'published';
    if p.id is null then raise exception 'not_in_results'; end if;
    if exists (select 1 from public.results x where x.event_id = _event_id and x.user_id = uid and x.state = 'preview') then raise exception 'invalid'; end if;
    insert into public.results (event_id, user_id, wave_id, discipline, status, position_wave, eliminated_lap, km, version, state)
    values (_event_id, uid, p.wave_id, p.discipline, st,
      case when st = 'finished' then nullif(r->>'place', '')::int end,
      case when st in ('finished','dnf') then nullif(r->>'eliminated_lap', '')::smallint end,
      case when st in ('finished','dnf') then nullif(r->>'km', '')::numeric end, p.version + 1, 'preview');
    n := n + 1;
  end loop;
  if exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'published'
             and not exists (select 1 from public.results y where y.event_id = _event_id and y.user_id = x.user_id and y.state = 'preview')) then
    raise exception 'missing_athletes';
  end if;
  if exists (
    select 1 from public.results x
    where x.event_id = _event_id and x.state = 'preview' and x.status = 'finished' and x.position_wave is not null
      and (x.position_wave < 1 or x.position_wave > (select count(*) from public.results y
        where y.event_id = _event_id and y.state = 'preview' and y.status = 'finished' and y.wave_id is not distinct from x.wave_id))
  ) then raise exception 'invalid_places'; end if;
  perform public.log_activity('results.correction_save', 'event', _event_id::text, jsonb_build_object('rows', n));
end $$;

-- Anteprima della correzione: per ogni atleta il risultato pubblicato e quello nuovo, e il rating di adesso prima e dopo.
-- Vuota quando non c'è una correzione salvata.
create or replace function public.admin_correction_preview(_event_id uuid)
returns table (user_id uuid, status text, entered_place integer, eliminated_lap smallint, place integer, km numeric, classified integer, rated boolean,
  rating_before integer, rating_after integer, league_after text, promoted boolean, xp integer, xp_lines jsonb, stage_after integer,
  old_status text, old_place integer, old_rating_after integer, old_league_after text, old_xp integer,
  later boolean, rating_now integer, rating_now_after integer, league_now_after text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'published')
     or not exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'preview') then return; end if;
  return query
    select c.user_id, c.status, c.entered_place, c.entered_lap, c.place, c.km, c.classified, c.rated,
      c.rating_before, c.rating_after, c.league_after, c.promoted, c.xp, c.xp_lines, c.stage_after,
      c.old_status, c.old_place, c.old_rating_after, c.old_league_after, c.old_xp,
      c.later, c.now_rating, c.new_rating, c.new_league
    from public.peaq_correction_plan(_event_id) c;
end $$;

-- Pubblica la correzione (vedi il commento sopra). _note: il motivo, facoltativo, scritto nel registro (al massimo 500 caratteri).
-- Errori: forbidden, not_found, too_long, not_published, no_correction, missing_athletes, incomplete.
create or replace function public.admin_publish_correction(_event_id uuid, _note text default null)
returns integer language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; rules jsonb; c record; n integer := 0; changed integer := 0; nlater integer := 0; placement integer;
  note_ text := nullif(btrim(coalesce(_note, '')), ''); pub_at timestamptz;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  select * into e from public.events where id = _event_id;
  if e.id is null then raise exception 'not_found'; end if;
  if char_length(note_) > 500 then raise exception 'too_long'; end if;
  if not exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'published') then raise exception 'not_published'; end if;
  if not exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'preview') then raise exception 'no_correction'; end if;
  if exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'published'
             and not exists (select 1 from public.results y where y.event_id = _event_id and y.user_id = x.user_id and y.state = 'preview')) then
    raise exception 'missing_athletes';
  end if;
  if exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'preview' and x.status = 'finished'
             and x.position_wave is null and x.eliminated_lap is null) then raise exception 'incomplete'; end if;
  rules := public.peaq_rules();
  placement := coalesce((rules->'rating'->>'first_races')::int, 3);

  -- Il piano è calcolato tutto prima del primo giro (funzione che restituisce un insieme): le scritture qui sotto non lo cambiano.
  for c in select * from public.peaq_correction_plan(_event_id) loop
    select x.published_at into pub_at from public.results x where x.id = c.old_id;
    -- 1. Stato dell'atleta nello sport della gara.
    if c.todo in ('set', 'restore', 'adjust') then
      update public.athlete_ratings set rating = c.new_rating, league = c.new_league, start_rating = c.new_start,
        rated_races = c.new_rated_races, protection_left = c.new_protection,
        provisional = c.new_rated_races < placement_races_required,
        placement_races_completed = least(c.new_rated_races, placement_races_required)::smallint, updated_at = now()
      where user_id = c.user_id and discipline = e.discipline;
      if not found then
        insert into public.athlete_ratings (user_id, discipline, rating, league, start_rating, rated_races, protection_left, provisional, placement_races_completed)
        values (c.user_id, e.discipline, c.new_rating, c.new_league, c.new_start, c.new_rated_races, c.new_protection,
          c.new_rated_races < placement, least(c.new_rated_races, placement)::smallint);
      end if;
    elsif c.todo = 'delete' then
      delete from public.athlete_ratings where user_id = c.user_id and discipline = e.discipline;
    end if;
    -- 2. Storico del rating: la riga della gara con i nuovi valori (resta al suo posto nel tempo); con gare dopo, il salto di adesso.
    if c.rated then
      update public.rating_history set rating_before = c.rating_before, rating_after = c.rating_after
      where user_id = c.user_id and discipline = e.discipline and event_id = _event_id and reason = 'race';
      if not found then
        insert into public.rating_history (user_id, discipline, event_id, rating_before, rating_after, reason, created_at)
        values (c.user_id, e.discipline, _event_id, c.rating_before, c.rating_after, 'race', coalesce(pub_at, now()));
      end if;
    else
      delete from public.rating_history where user_id = c.user_id and discipline = e.discipline and event_id = _event_id and reason = 'race';
    end if;
    if c.todo = 'adjust' and c.new_rating is distinct from c.now_rating then
      insert into public.rating_history (user_id, discipline, event_id, rating_before, rating_after, reason, note)
      values (c.user_id, e.discipline, _event_id, c.now_rating, c.new_rating, 'correction', left('Correzione di «' || e.title || '»', 500));
    end if;
    -- 3. XP, gare finite e Tappa.
    if c.xp <> c.old_xp or (c.status = 'finished') <> (c.old_status = 'finished') then
      insert into public.athlete_progression (user_id) values (c.user_id) on conflict do nothing;
      update public.athlete_progression set xp = greatest(xp + c.xp - c.old_xp, 0),
        level = public.peaq_stage_for_xp(greatest(xp + c.xp - c.old_xp, 0), rules),
        events_completed = greatest(events_completed + (c.status = 'finished')::int - (c.old_status = 'finished')::int, 0), updated_at = now()
      where user_id = c.user_id;
    end if;
    -- 3b. Le gare dopo restano come sono, ma lo stato «di prima» salvato in ognuna (che serve ad annullarle o correggerle)
    --     prende la stessa differenza: così annullare una gara successiva non cancella questa correzione.
    if c.later and (c.diff <> 0 or c.rated_change <> 0) then
      update public.results l set details = jsonb_set(jsonb_set(l.details,
          '{before,rating}', to_jsonb(least(greatest((l.details->'before'->>'rating')::int + c.diff, 0), 1000))),
          '{before,rated_races}', to_jsonb(greatest(coalesce((l.details->'before'->>'rated_races')::int, 0) + c.rated_change, 0)))
      where l.user_id = c.user_id and l.discipline = e.discipline and l.state = 'published' and l.event_id <> _event_id
        and l.published_at > pub_at and (l.details->'before') ? 'rating';
    end if;
    if (c.status = 'finished') is distinct from (c.old_status = 'finished') then
      update public.results l set details = jsonb_set(l.details, '{before,events_completed}',
          to_jsonb(greatest((l.details->'before'->>'events_completed')::int + (c.status = 'finished')::int - (c.old_status = 'finished')::int, 0)))
      where l.user_id = c.user_id and l.state = 'published' and l.event_id <> _event_id and l.published_at > pub_at and (l.details->'before') ? 'events_completed';
    end if;
    if c.xp <> c.old_xp then
      update public.results l set details = jsonb_set(l.details, '{before,xp}', to_jsonb(greatest((l.details->'before'->>'xp')::int + c.xp - c.old_xp, 0)))
      where l.user_id = c.user_id and l.state = 'published' and l.event_id <> _event_id and l.published_at > pub_at and (l.details->'before') ? 'xp';
    end if;
    -- 4. La riga del risultato: nuovi valori, versione + 1, i vecchi in details → previous. Stessa data di pubblicazione.
    delete from public.results where event_id = _event_id and user_id = c.user_id and state = 'preview';
    update public.results x set status = c.status, position_wave = c.place, eliminated_lap = c.entered_lap, km = c.km,
      rating_before = c.rating_before, rating_after = c.rating_after, xp_earned = c.xp, league_before = c.league_before, league_after = c.league_after,
      version = x.version + 1,
      details = x.details || jsonb_build_object('entered_place', c.entered_place, 'classified', c.classified, 'rated', c.rated, 'promoted', c.promoted,
        'xp_lines', c.xp_lines, 'stage_after', c.stage_after, 'first_race', c.first_race, 'corrected_at', now(), 'later_unchanged', c.later,
        'previous', jsonb_build_object('status', c.old_status, 'place', c.old_place, 'rating_after', c.old_rating_after, 'league_after', c.old_league_after, 'xp', c.old_xp))
    where x.id = c.old_id;
    -- 5. Iscrizione: stato del risultato (gli squalificati tornano allo stato di prima della pubblicazione).
    update public.registrations set status = case when c.status in ('finished','dnf','dns') then c.status else coalesce(c.old_registration_status, status) end, updated_at = now()
    where event_id = _event_id and user_id = c.user_id;
    -- 6. Chi ora ha un risultato e non aveva l'avviso lo riceve; il premio dell'invito se è la sua prima gara finita.
    if c.status in ('finished','dnf') and not exists (select 1 from public.notifications t where t.user_id = c.user_id and t.event_id = _event_id and t.kind = 'race_result') then
      insert into public.notifications (user_id, kind, event_id) values (c.user_id, 'race_result', _event_id);
    end if;
    if c.status = 'finished' and c.first_race then perform public.peaq_invite_reward(c.user_id, _event_id); end if;
    if (c.status, c.place, c.rating_after, c.xp) is distinct from (c.old_status, c.old_place, c.old_rating_after, c.old_xp) then
      changed := changed + 1;
      if c.later then nlater := nlater + 1; end if;
    end if;
    n := n + 1;
  end loop;
  delete from public.results where event_id = _event_id and state = 'preview';
  perform public.log_activity('results.correct', 'event', _event_id::text,
    jsonb_build_object('athletes', n, 'changed', changed, 'later_unchanged', nlater, 'rules', e.rules_version, 'note', note_));
  return n;
end $$;

-- Butta la correzione salvata e non pubblicata: i risultati pubblicati restano come sono.
create or replace function public.admin_discard_correction(_event_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  if not exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'published') then raise exception 'not_published'; end if;
  delete from public.results where event_id = _event_id and state = 'preview';
  get diagnostics n = row_count;
  if n > 0 then perform public.log_activity('results.correction_discard', 'event', _event_id::text, jsonb_build_object('rows', n)); end if;
end $$;

-- ── 3. Partenze piccole unite: le leghe della partenza _from passano nella partenza _into, con i loro iscritti.
-- Le partenze si rinumerano senza buchi (come in admin_set_event_waves); l'orario resta quello di _into.
-- Errori: forbidden, not_found, has_results (ci sono già risultati, anche solo salvati), invalid (partenze sbagliate o uguali).
create or replace function public.admin_merge_starts(_event_id uuid, _from integer, _into integer)
returns integer language plpgsql security definer set search_path = public as $$
declare a public.event_waves%rowtype; b public.event_waves%rowtype; moved integer; ls text[];
  order_ text[] := array['valle','collina','passo','cresta','vetta','peaq'];
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  if not exists (select 1 from public.events e where e.id = _event_id) then raise exception 'not_found'; end if;
  if exists (select 1 from public.results x where x.event_id = _event_id) then raise exception 'has_results'; end if;
  select * into a from public.event_waves w where w.event_id = _event_id and w.number = _from;
  select * into b from public.event_waves w where w.event_id = _event_id and w.number = _into;
  if a.id is null or b.id is null or a.id = b.id then raise exception 'invalid'; end if;
  select array_agg(l order by array_position(order_, l)) into ls from unnest(b.leagues || a.leagues) l;
  update public.event_waves set leagues = ls where id = b.id;
  update public.registrations set wave_id = b.id, updated_at = now() where event_id = _event_id and wave_id = a.id;
  get diagnostics moved = row_count;
  delete from public.event_waves where id = a.id;
  update public.event_waves set number = number + 1000 where event_id = _event_id and number > _from;
  update public.event_waves set number = number - 1001 where event_id = _event_id and number > 1000;
  perform public.log_activity('event.waves_merge', 'event', _event_id::text,
    jsonb_build_object('from', a.leagues, 'into', b.leagues, 'leagues', ls, 'athletes', moved));
  return moved;
end $$;

-- ── 5. Lista di controllo: uguale al blocco 17, più il controllo quando una gara passa a «pubblicata».
-- Solo nel passaggio (bozza o annullata → pubblicata): una gara già pubblicata si modifica come prima, e una riga inserita
-- già pubblicata (solo da SQL: il pannello crea sempre una bozza) non viene controllata.
create or replace function public.events_guard() returns trigger language plpgsql set search_path = public as $$
declare missing text[];
begin
  if tg_op = 'UPDATE' and old.status = 'published' and new.status <> 'published'
    and exists (select 1 from public.results r where r.event_id = new.id and r.state = 'published') then
    raise exception 'has_published_results';
  end if;
  if tg_op = 'UPDATE' and old.status <> 'published' and new.status = 'published' then
    missing := array_remove(array[
      case when new.starts_at is null and not coalesce(new.date_tbd, false) then 'date' end,
      case when new.capacity is null then 'places' end,
      case when not exists (select 1 from public.event_waves w where w.event_id = new.id) then 'starts' end], null);
    if cardinality(missing) > 0 then raise exception 'publish_incomplete: %', array_to_string(missing, ','); end if;
  end if;
  if new.status <> 'published' or new.signup_mode = 'none' then new.signup_open := false; end if;
  return new;
end $$;
revoke execute on function public.events_guard() from public, anon, authenticated;

-- ── 6. Invito accettato: uguale al blocco 18, più la prima gara a metà prezzo per l'invitato (un credito, valido 12 mesi).
create or replace function public.accept_invite(_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); inviter uuid; fresh boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid) then return false; end if;
  if not exists (select 1 from auth.users u where u.id = uid and u.created_at > now() - interval '7 days') then return false; end if;
  select user_id into inviter from public.invite_codes where code = lower(trim(_code));
  if inviter is null or inviter = uid then return false; end if;
  if exists (select 1 from public.invites i where i.inviter_id = uid and i.invited_user_id = inviter) then return false; end if;
  if exists (select 1 from public.athlete_progression g where g.user_id = uid and g.events_completed > 0) then return false; end if;
  insert into public.invites (inviter_id, invited_user_id) values (inviter, uid) on conflict do nothing;
  fresh := found;
  if fresh then
    insert into public.race_credits (user_id, source, kind, expires_at)
    select uid, 'invited_first_race', 'half_price', now() + make_interval(months => coalesce((public.peaq_rules()->'invite'->>'credit_months')::int, 12))
    where not exists (select 1 from public.race_credits c where c.user_id = uid and c.source = 'invited_first_race');
    perform public.log_activity('invite.accept', 'athlete', inviter::text);
  end if;
  return fresh;
end $$;

-- Chi ha già accettato un invito e non ha ancora finito una gara riceve adesso la sua metà prezzo.
insert into public.race_credits (user_id, source, kind, expires_at)
select i.invited_user_id, 'invited_first_race', 'half_price', now() + interval '12 months'
from public.invites i
where i.status = 'signed_up'
  and not exists (select 1 from public.athlete_progression g where g.user_id = i.invited_user_id and g.events_completed > 0)
  and not exists (select 1 from public.race_credits c where c.user_id = i.invited_user_id and c.source = 'invited_first_race');

-- ── Permessi. Le funzioni peaq_… sono interne; le admin_… controllano il ruolo da sole.
revoke execute on function public.peaq_rules_for(integer), public.peaq_compute_core(uuid, boolean, jsonb, boolean),
  public.peaq_compute_event(uuid, boolean), public.peaq_performance_start(), public.peaq_invite_reward(uuid, uuid),
  public.peaq_correction_plan(uuid) from public, anon, authenticated;
revoke execute on function public.admin_publish_results(uuid, boolean), public.admin_unpublish_results(uuid),
  public.admin_save_correction(uuid, jsonb), public.admin_correction_preview(uuid), public.admin_publish_correction(uuid, text),
  public.admin_discard_correction(uuid), public.admin_merge_starts(uuid, integer, integer), public.accept_invite(text) from public, anon;
grant execute on function public.admin_publish_results(uuid, boolean), public.admin_unpublish_results(uuid),
  public.admin_save_correction(uuid, jsonb), public.admin_correction_preview(uuid), public.admin_publish_correction(uuid, text),
  public.admin_discard_correction(uuid), public.admin_merge_starts(uuid, integer, integer), public.accept_invite(text) to authenticated;

commit;
