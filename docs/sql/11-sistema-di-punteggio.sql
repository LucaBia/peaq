-- PEAQ Race · blocco 11 · sistema di punteggio.
-- Fonti: Notion «Sistema di punteggio PEAQ (v1)» con l'aggiornamento dell'11 novembre 2026 (regole versione 2), la guida
-- «Motore rating · come usarlo e perché queste regole» (motore 0.3.0) e docs/01-prodotto-e-regole.md (decisioni fino al 27 novembre).
-- Cosa fa:
--  1. Regole in un solo punto, con numero di versione (game_rules, versione 2). Ogni gara salva la versione usata.
--  2. Rating di partenza dal tempo o dai W/kg dichiarati alla registrazione (chi salta parte da 250).
--  3. Calcolo dopo la gara: rating (confronto tra chi parte insieme), leghe con promozione e protezioni, XP e Tappa.
--  4. Pannello admin: inserire i risultati, vedere l'anteprima, pubblicare, annullare la pubblicazione.
-- Tutto o niente.
begin;

-- ── 1. Regole versione 2.
insert into public.game_rules (version, rules, note, active) values (2, $rules${
  "leagues": {"valle": 0, "collina": 200, "passo": 350, "cresta": 500, "vetta": 650, "peaq": 800},
  "rating": {"min": 0, "max": 1000, "scale": 200, "k": 60, "k_first_races": 120, "first_races": 3,
             "welcome_points": 5, "welcome_races": 10, "floor_below_start": 100, "min_classified": 5},
  "league": {"relegation_margin": 25, "protected_races": 3},
  "xp": {"finished": 100, "dnf": 30, "per_km": {"run": 5, "bike": 1}, "podium": [60, 40, 25],
         "per_rating_point": 2, "rating_cap": 100, "first_race": 100, "promotion": 150},
  "stage": {"base": 200, "step": 50},
  "start": {"default": 250,
            "run": {"ref_minutes_10k": 35, "ref_rating": 600, "per_minute": 15, "min": 150, "max": 600, "factor_5k": 2.085},
            "bike": {"ref_wkg": 2.0, "ref_rating": 150, "per_wkg": 180, "min": 150, "max": 600},
            "chosen_league": {"valle": 150, "collina": 250, "passo": 350}}
}$rules$::jsonb, 'Regole versione 2 (11 novembre 2026); chi salta la domanda parte da 250 (18 novembre). Tabelle di partenza: prima stima, da ritoccare dopo le prime gare vere.', true);

-- ── 2. Stato dell'atleta per sport: servono il rating di partenza (per il pavimento), le gare che hanno mosso il rating
--       e le gare protette rimaste dopo una promozione. Colonne nuove, con valore di partenza.
alter table public.athlete_ratings
  add column start_rating integer check (start_rating between 0 and 1000),
  add column rated_races integer not null default 0 check (rated_races >= 0),
  add column protection_left smallint not null default 0 check (protection_left >= 0);

-- Risultati: km contati per gli XP, lega prima e dopo, e il dettaglio (righe degli XP, stato di prima per poter annullare).
alter table public.results
  add column km numeric(6,2) check (km >= 0),
  add column league_before text,
  add column league_after text,
  add column details jsonb not null default '{}'::jsonb;

-- Notifica «risultati disponibili», legata alla gara.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('new_follower','race_result'));
alter table public.notifications add column event_id uuid references public.events(id) on delete cascade;

-- L'elenco delle notifiche dice anche di quale gara si parla: cambiano le colonne, quindi la funzione va ricreata.
drop function public.my_notifications();
create function public.my_notifications()
returns table (id uuid, kind text, actor_id uuid, actor_username text, unread boolean, created_at timestamptz, event_id uuid, event_title text)
language sql stable security definer set search_path = public as $$
  select n.id, n.kind, n.actor_id, p.username, n.read_at is null, n.created_at, n.event_id, e.title
  from public.notifications n
  left join public.athlete_profiles p on p.user_id = n.actor_id
  left join public.events e on e.id = n.event_id
  where n.user_id = auth.uid()
  order by n.created_at desc limit 50;
$$;

-- ── Funzioni interne (non chiamabili dall'app).
create or replace function public.peaq_rules()
returns jsonb language sql stable security definer set search_path = public as $$
  select g.rules || jsonb_build_object('version', g.version) from public.game_rules g where g.active limit 1;
$$;

create or replace function public.peaq_league_for(_rating integer, _rules jsonb)
returns text language sql immutable set search_path = public as $$
  select l.key from jsonb_each_text(_rules->'leagues') l where l.value::int <= greatest(_rating, 0) order by l.value::int desc limit 1;
$$;

-- Tappa dagli XP totali: dalla Tappa n alla n+1 servono base + step x (n - 1) XP.
create or replace function public.peaq_stage_for_xp(_xp integer, _rules jsonb)
returns integer language plpgsql immutable set search_path = public as $$
declare n integer := 1; need integer; rest integer := greatest(coalesce(_xp, 0), 0);
begin
  loop
    need := (_rules->'stage'->>'base')::int + (_rules->'stage'->>'step')::int * (n - 1);
    exit when rest < need or n >= 500;
    rest := rest - need; n := n + 1;
  end loop;
  return n;
end $$;

-- Rating di partenza di un atleta in uno sport, da quello che ha dichiarato alla registrazione.
create or replace function public.peaq_start_rating(_discipline text, _user_id uuid, _rules jsonb)
returns integer language plpgsql stable security definer set search_path = public as $$
declare p public.athlete_performance%rowtype; s jsonb := _rules->'start'; minutes numeric; r numeric;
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
  return (s->>'default')::int;
end $$;

-- Quando nasce la riga del rating (set_discipline) parte dal valore giusto invece che da 300.
-- Qualsiasi problema viene ignorato: la registrazione non deve mai fermarsi per questo.
create or replace function public.peaq_ratings_start() returns trigger language plpgsql security definer set search_path = public as $$
declare rules jsonb; s integer; l text;
begin
  if new.start_rating is not null or new.rated_races <> 0 then return new; end if;
  begin
    rules := public.peaq_rules();
    if rules is not null then
      s := public.peaq_start_rating(new.discipline, new.user_id, rules);
      l := public.peaq_league_for(s, rules);
    end if;
  exception when others then s := null;
  end;
  if s is not null and l is not null then new.rating := s; new.start_rating := s; new.league := l; end if;
  return new;
end $$;
create trigger peaq_ratings_start before insert on public.athlete_ratings for each row execute function public.peaq_ratings_start();

-- Quando l'atleta dichiara (o corregge) tempo o W/kg, il rating di partenza si aggiorna, finché non ha fatto gare.
create or replace function public.peaq_performance_start() returns trigger language plpgsql security definer set search_path = public as $$
declare rules jsonb; r record; s integer;
begin
  begin
    rules := public.peaq_rules();
    if rules is not null then
      for r in select a.discipline from public.athlete_ratings a where a.user_id = new.user_id and a.rated_races = 0 loop
        s := public.peaq_start_rating(r.discipline, new.user_id, rules);
        update public.athlete_ratings set rating = s, start_rating = s, league = public.peaq_league_for(s, rules), updated_at = now()
        where user_id = new.user_id and discipline = r.discipline and rated_races = 0;
      end loop;
    end if;
  exception when others then null;
  end;
  return new;
end $$;
create trigger peaq_performance_start after insert or update on public.athlete_performance for each row execute function public.peaq_performance_start();

-- Chi è già registrato e non ha ancora fatto gare riceve il suo rating di partenza.
update public.athlete_ratings a
set rating = x.s, start_rating = x.s, league = public.peaq_league_for(x.s, public.peaq_rules()), updated_at = now()
from (select r.user_id, r.discipline, public.peaq_start_rating(r.discipline, r.user_id, public.peaq_rules()) as s
      from public.athlete_ratings r where r.rated_races = 0) x
where a.user_id = x.user_id and a.discipline = x.discipline;

-- ── 3. Il calcolo di una gara. Legge i risultati inseriti (stato «preview») e lo stato degli atleti; non scrive niente.
-- Anteprima e pubblicazione usano questa stessa funzione.
-- Gruppo = chi parte insieme (la partenza); senza partenze, un gruppo solo. Classificati = arrivati + ritirati.
create or replace function public.peaq_compute_event(_event_id uuid, _start_from_league boolean)
returns table (user_id uuid, wave_id uuid, status text, place integer, km numeric, classified integer, rated boolean,
  rating_before integer, rating_after integer, league_before text, league_after text, promoted boolean,
  rated_races_before integer, rated_races_after integer, protection_before smallint, protection_after smallint,
  start_before integer, start_after integer, had_row boolean, first_race boolean,
  xp integer, xp_lines jsonb, xp_before integer, stage_after integer)
language plpgsql stable security definer set search_path = public as $$
declare
  e public.events%rowtype; rules jsonb; rr jsonb; rx jsonb; c record;
  order_ text[] := array['valle','collina','passo','cresta','vetta','peaq'];
  k numeric; raw integer; welcome integer; newr integer; floor_ integer; nat text; cur text; prot smallint; prom boolean;
  lines jsonb; total integer; km_xp integer; gain integer; pod integer;
begin
  select * into e from public.events ev where ev.id = _event_id;
  rules := public.peaq_rules();
  if e.id is null or rules is null then return; end if;
  rr := rules->'rating'; rx := rules->'xp';

  for c in
    with res as (
      select x.user_id as uid, x.wave_id as wid, x.status as st, x.position_wave as entered, x.eliminated_lap as lap, x.km as km_in,
        coalesce(x.wave_id::text, 'all') as grp
      from public.results x where x.event_id = _event_id and x.state = 'preview'
    ),
    grp as (  -- per gruppo: arrivati, posti dati a mano, ultimo giro di eliminazione
      select r.grp, count(*) filter (where r.st = 'finished') as finished,
        count(*) filter (where r.st = 'finished' and r.entered is not null) as placed,
        count(*) filter (where r.st in ('finished','dnf')) as n,
        coalesce(max(r.lap) filter (where r.st = 'finished'), 0) as last_lap
      from res r group by r.grp
    ),
    pl as (  -- posto nel gruppo: chi ha un posto dato lo tiene; gli eliminati vengono dopo, pari merito nello stesso giro; i ritirati ultimi, pari
      select r.*, g.n, g.last_lap,
        case when r.st = 'finished' and r.entered is not null then r.entered
             when r.st = 'finished' then 1 + g.placed + (select count(*) from res o where o.grp = r.grp and o.st = 'finished' and o.entered is null and o.lap > r.lap)
             when r.st = 'dnf' then 1 + g.finished end::int as place
      from res r join grp g on g.grp = r.grp
    ),
    stt as (  -- stato di prima
      select p.*, a.user_id is not null as had_row, coalesce(a.rated_races, 0) as races, coalesce(a.protection_left, 0::smallint) as prot,
        reg.league_snapshot as chosen,
        coalesce(pr.xp, 0) as xp0, coalesce(pr.events_completed, 0) as done0,
        a.rating as a_rating, a.league as a_league, a.start_rating as a_start
      from pl p
      left join public.athlete_ratings a on a.user_id = p.uid and a.discipline = e.discipline
      left join public.athlete_progression pr on pr.user_id = p.uid
      left join public.registrations reg on reg.event_id = _event_id and reg.user_id = p.uid
    ),
    st2 as (  -- rating di prima: quello dell'atleta, oppure (su richiesta, solo alla prima gara) quello della lega scelta
      select s.*,
        case when _start_from_league and s.races = 0 and (rules->'start'->'chosen_league') ? coalesce(s.chosen, '')
               then (rules->'start'->'chosen_league'->>s.chosen)::int
             else coalesce(s.a_rating, public.peaq_start_rating(e.discipline, s.uid, rules)) end as rb
      from stt s
    ),
    st3 as (
      select s.*,
        case when _start_from_league and s.races = 0 and (rules->'start'->'chosen_league') ? coalesce(s.chosen, '') then s.rb
             else coalesce(s.a_start, case when s.races = 0 then s.rb end, (rules->'start'->>'default')::int) end as start0,
        case when _start_from_league and s.races = 0 and (rules->'start'->'chosen_league') ? coalesce(s.chosen, '') then public.peaq_league_for(s.rb, rules)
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
    -- km: quelli scritti a mano; altrimenti i giri corsi (eliminazione) o la distanza della gara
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
      -- pavimento: mai sotto il rating di partenza meno 100, e il pavimento non alza mai un rating
      floor_ := c.start0 - (rr->>'floor_below_start')::int;
      if newr < floor_ then newr := greatest(newr, least(c.rb, floor_)); end if;
      newr := least(greatest(newr, (rr->>'min')::int), (rr->>'max')::int);
      -- lega: promozione immediata; retrocessione solo oltre il margine e mai durante le gare protette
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

    -- XP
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

-- ── 4. Pannello admin.
-- Salva i risultati inseriti (sostituisce quelli di prima). Ogni riga: user_id, status (finished / dnf / dns / dsq),
-- place (posto dato a mano: gara classica o podio), eliminated_lap (giro di uscita, o giri fatti da un ritirato), km (facoltativo).
create or replace function public.admin_save_results(_event_id uuid, _rows jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; r jsonb; uid uuid; st text; reg public.registrations%rowtype; n integer := 0;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  select * into e from public.events where id = _event_id;
  if e.id is null then raise exception 'not_found'; end if;
  if e.discipline not in ('run','bike') then raise exception 'sport_required'; end if;
  if _rows is null or jsonb_typeof(_rows) <> 'array' then raise exception 'invalid'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  if exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'published') then raise exception 'already_published'; end if;
  delete from public.results where event_id = _event_id and state = 'preview';
  for r in select * from jsonb_array_elements(_rows) loop
    uid := (r->>'user_id')::uuid; st := r->>'status';
    if st is null or st not in ('finished','dnf','dns','dsq') then raise exception 'invalid_status'; end if;
    select * into reg from public.registrations where event_id = _event_id and user_id = uid;
    if reg.id is null or reg.status not in ('confirmed','checked_in') then raise exception 'not_registered'; end if;
    insert into public.results (event_id, user_id, wave_id, discipline, status, position_wave, eliminated_lap, km, version, state)
    values (_event_id, uid, reg.wave_id, e.discipline, st,
      case when st = 'finished' then nullif(r->>'place', '')::int end,
      case when st in ('finished','dnf') then nullif(r->>'eliminated_lap', '')::smallint end,
      case when st in ('finished','dnf') then nullif(r->>'km', '')::numeric end, 1, 'preview');
    n := n + 1;
  end loop;
  perform public.log_activity('results.save', 'event', _event_id::text, jsonb_build_object('rows', n));
end $$;

-- Gli atleti in gara con quello che è stato inserito e, accanto, il calcolo: anteprima finché non si pubblica, poi i valori pubblicati.
create or replace function public.admin_results(_event_id uuid, _start_from_league boolean default false)
returns table (user_id uuid, username text, bib_number integer, start_league text, wave_number smallint, registration_status text,
  status text, entered_place integer, eliminated_lap smallint, place integer, km numeric, classified integer, rated boolean,
  rating_before integer, rating_after integer, league_before text, league_after text, promoted boolean,
  xp integer, xp_lines jsonb, stage_after integer, published boolean)
language plpgsql stable security definer set search_path = public as $$
declare pub boolean;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  pub := exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'published');
  return query
    select g.user_id, p.username, p.bib_number, g.league_snapshot, w.number, g.status,
      x.status,
      case when pub then (x.details->>'entered_place')::int else x.position_wave end,
      x.eliminated_lap,
      case when pub then x.position_wave else c.place end,
      case when pub then x.km else c.km end,
      case when pub then (x.details->>'classified')::int else c.classified end,
      case when pub then (x.details->>'rated')::boolean else c.rated end,
      case when pub then x.rating_before else c.rating_before end,
      case when pub then x.rating_after else c.rating_after end,
      case when pub then x.league_before else c.league_before end,
      case when pub then x.league_after else c.league_after end,
      case when pub then (x.details->>'promoted')::boolean else c.promoted end,
      case when pub then x.xp_earned else c.xp end,
      case when pub then x.details->'xp_lines' else c.xp_lines end,
      case when pub then (x.details->>'stage_after')::int else c.stage_after end,
      pub
    from public.registrations g
    join public.athlete_profiles p on p.user_id = g.user_id
    left join public.event_waves w on w.id = g.wave_id
    left join public.results x on x.event_id = _event_id and x.user_id = g.user_id and x.state = case when pub then 'published' else 'preview' end
    left join public.peaq_compute_event(_event_id, _start_from_league) c on c.user_id = g.user_id and not pub
    where g.event_id = _event_id and g.status in ('confirmed','checked_in','finished','dnf','dns')
    order by w.number nulls last,
      array_position(array['valle','collina','passo','cresta','vetta','peaq'], g.league_snapshot),
      coalesce(case when pub then x.position_wave else c.place end, 100000), p.bib_number;
end $$;

-- Pubblica: scrive rating, lega, XP, Tappa, storico, stato delle iscrizioni e la notifica. Errori: no_results, incomplete, already_published.
create or replace function public.admin_publish_results(_event_id uuid, _start_from_league boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; rules jsonb; c record; n integer := 0; reg_status text; entered integer;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  select * into e from public.events where id = _event_id;
  if e.id is null then raise exception 'not_found'; end if;
  rules := public.peaq_rules();
  if rules is null then raise exception 'no_rules'; end if;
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
          c.rated_races_after < 3, least(c.rated_races_after, 3)::smallint);
      end if;
      if c.rated then
        insert into public.rating_history (user_id, discipline, event_id, rating_before, rating_after, reason)
        values (c.user_id, e.discipline, _event_id, c.rating_before, c.rating_after, 'race');
      end if;
      insert into public.athlete_progression (user_id) values (c.user_id) on conflict do nothing;
      update public.athlete_progression set xp = xp + c.xp, level = c.stage_after,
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
          'start_rating', c.start_before, 'rated_races', c.rated_races_before, 'protection_left', c.protection_before))
    where event_id = _event_id and user_id = c.user_id and state = 'preview';
    update public.registrations set status = c.status, updated_at = now()
    where event_id = _event_id and user_id = c.user_id and c.status in ('finished','dnf','dns');
    if c.status in ('finished','dnf') then
      insert into public.notifications (user_id, kind, event_id) values (c.user_id, 'race_result', _event_id);
    end if;
    n := n + 1;
  end loop;

  update public.events set rules_version = (rules->>'version')::int where id = _event_id;
  perform public.log_activity('results.publish', 'event', _event_id::text,
    jsonb_build_object('athletes', n, 'rules', (rules->>'version')::int, 'start_from_league', _start_from_league));
  return n;
end $$;

-- Annulla la pubblicazione: rimette ogni atleta com'era prima di questa gara. Si può solo se nessuno di loro ha poi avuto
-- un'altra gara pubblicata nello stesso sport (errore later_results): come correggere le gare successive è ancora da decidere.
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
  delete from public.rating_history where event_id = _event_id and reason = 'race';
  delete from public.notifications where event_id = _event_id and kind = 'race_result';
  perform public.log_activity('results.unpublish', 'event', _event_id::text, jsonb_build_object('athletes', n));
  return n;
end $$;

-- ── Permessi. Le funzioni peaq_… sono interne: niente per l'app. Le admin_… controllano il ruolo da sole.
revoke execute on function public.peaq_rules(), public.peaq_league_for(integer, jsonb), public.peaq_stage_for_xp(integer, jsonb),
  public.peaq_start_rating(text, uuid, jsonb), public.peaq_ratings_start(), public.peaq_performance_start(),
  public.peaq_compute_event(uuid, boolean) from public, anon, authenticated;
revoke execute on function public.admin_save_results(uuid, jsonb), public.admin_results(uuid, boolean),
  public.admin_publish_results(uuid, boolean), public.admin_unpublish_results(uuid), public.my_notifications() from public, anon;
grant execute on function public.admin_save_results(uuid, jsonb), public.admin_results(uuid, boolean),
  public.admin_publish_results(uuid, boolean), public.admin_unpublish_results(uuid), public.my_notifications() to authenticated;

commit;
