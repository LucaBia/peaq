-- PEAQ Race · blocco 45 · decisioni di Giovanni del 9 dicembre 2026 dopo il controllo (docs/06, «Controllo del 9 dicembre»,
-- punti 7–10): risultati con «rating dalla lega scelta», account eliminati nelle correzioni, «Rimetti in gara» con i pagamenti.
-- Funzioni ricreate con la stessa firma, partendo dalla loro ultima versione (indicata accanto a ognuna). Il sito pubblicato
-- da main non chiama nessuna di queste funzioni e non legge la colonna nuova. La gara pilota non cambia: i suoi risultati non
-- sono ancora pubblicati e la sua iscrizione è a conferma gratuita (senza pagamenti).
--
-- Cosa cambia e perché, un punto per ogni problema del controllo:
--  P17 · Annullare la pubblicazione di una gara con «rating dalla lega scelta» (come la pilota, tutti da 250) lasciava gli
--        atleti a 250 Collina, perché lo stato «di prima» salvato era quello del calcolo. Ora la pubblicazione salva lo stato
--        vero di prima (rating, lega, rating di partenza) e, a parte, quello del calcolo (calc_rating, calc_league,
--        calc_start): l'annullamento e la correzione che toglie un arrivo rimettono lo stato vero, come promette il pannello;
--        la correzione ricalcola ancora da 250. Ripubblicando con l'interruttore acceso si riparte da 250, come la prima volta.
--  P75 · La lega scelta cambia il rating solo se la partenza muove il rating (almeno 5 classificati, rating.min_classified):
--        sotto, l'atleta resta com'era e prende solo gli XP, come in tutte le gare. Vale anche nella correzione.
--  P14 · Chi elimina l'account dopo la pubblicazione lascia un risultato senza nome. Ora resta come avversario fisso, con il
--        posto e il rating che aveva: la correzione lo tiene nel calcolo (senza toccarlo), l'annullamento lo rimette in
--        anteprima com'era e la ripubblicazione lo ripubblica com'era; per lui non si scrive niente (rating, XP, avvisi).
--        Prima la correzione si fermava sempre («missing_athletes») e la ripubblicazione falliva.
--  P09 · «Rimetti in gara» (e «Aggiungi») dal pannello per un'iscrizione chiusa di una gara a pagamento:
--        · un pagamento «da rimborsare» torna «pagato» (anche uno perso con un annullamento in ritardo torna valido);
--        · un pagamento già rimborsato o mai arrivato: l'iscrizione torna «da pagare», con un nuovo pagamento in attesa dello
--          stesso importo (l'atleta vede di nuovo il link di pagamento);
--        · in tutti e due i casi tornano legati all'iscrizione il credito (metà prezzo o gara gratis) e il codice sconto
--          liberati (o persi) quando si è chiusa. Per sapere quale credito, la chiusura ora se lo segna (colonna nuova
--          race_credits.released_registration_id).
--  P80 · Nessun cambio nel database: main carica ancora documenti senza scadenza (lì è facoltativa), quindi un obbligo nel
--        database romperebbe il sito pubblicato. La scadenza obbligatoria è nell'app e nel pannello.
--
-- Tutto o niente. Si esegue una volta sola: la colonna nuova non si può aggiungere due volte.
begin;

-- ══ 1. Colonna (P09): il credito ricorda da quale iscrizione è stato liberato, per poterlo ridare se l'atleta torna in gara.
alter table public.race_credits add column released_registration_id uuid references public.registrations(id) on delete set null;
comment on column public.race_credits.released_registration_id is 'iscrizione chiusa con rimborso che ha liberato questo credito (vale solo l''ultima chiusura); «Rimetti in gara» lo lega di nuovo a quell''iscrizione (blocco 45)';

-- ══ 2. Iscrizione chiusa (P09). Ultima versione: blocco 44. Cambia solo il segno sui crediti liberati: ogni chiusura toglie
-- i segni di quelle prima della stessa iscrizione e segna quelli che libera adesso.
create or replace function public.peaq_close_registration(_registration_id uuid, _refund boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.payments set status = 'failed', updated_at = now() where registration_id = _registration_id and status = 'pending';
  -- Blocco 45 (P09): conta solo l'ultima chiusura.
  update public.race_credits set released_registration_id = null where released_registration_id = _registration_id;
  if _refund then
    update public.payments set status = 'to_refund', updated_at = now()
      where registration_id = _registration_id and status = 'paid' and forfeited_at is null;
    update public.race_credits set released_registration_id = used_registration_id, used_registration_id = null, used_at = null
      where used_registration_id = _registration_id and forfeited_at is null;
    update public.discount_redemptions set released_at = now()
      where registration_id = _registration_id and released_at is null and forfeited_at is null;
  else
    update public.payments set forfeited_at = now() where registration_id = _registration_id and status = 'paid' and forfeited_at is null;
    update public.race_credits set forfeited_at = now() where used_registration_id = _registration_id and forfeited_at is null;
    update public.discount_redemptions set forfeited_at = now()
      where registration_id = _registration_id and released_at is null and forfeited_at is null;
  end if;
end $$;
revoke execute on function public.peaq_close_registration(uuid, boolean) from public, anon, authenticated;

-- ══ 3. Pannello: iscritti (P09). Ultima versione: blocco 44. Cambia solo il ritorno in gara di un'iscrizione chiusa
-- (annullata dall'atleta, tolta dall'admin, scaduta, gara annullata): pagamento, credito e codice dell'ultima chiusura.
create or replace function public.admin_set_registration(_event_id uuid, _user_id uuid, _status text, _league text default null)
returns void language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; had public.registrations%rowtype; l text; w uuid; taken integer; what text;
  st text := _status; pay public.payments%rowtype; closed_at timestamptz; money text; credits integer := 0; codes integer := 0;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if _status is null or _status not in ('confirmed','checked_in','cancelled_by_admin') then raise exception 'invalid_status'; end if;
  perform pg_advisory_xact_lock(hashtext('peaq_event_' || _event_id::text));
  select * into e from public.events where id = _event_id;
  if e.id is null then raise exception 'not_found'; end if;
  if not exists (select 1 from public.athlete_profiles p where p.user_id = _user_id) then raise exception 'not_found'; end if;
  select * into had from public.registrations where event_id = _event_id and user_id = _user_id;
  -- Chi ha già un risultato (salvato in anteprima o pubblicato, squalificati compresi) non si tocca:
  -- prima si salvano i risultati senza di lui o si annulla la pubblicazione.
  if had.status in ('finished','dnf','dns')
    or exists (select 1 from public.results x where x.event_id = _event_id and x.user_id = _user_id) then raise exception 'locked'; end if;
  l := coalesce(_league, had.league_snapshot);

  if _status = 'cancelled_by_admin' then
    -- Blocco 44 (P65, deciso da Giovanni il 9 dicembre): «Togli dalla gara» chiude anche chi deve pagare, chi è in lista
    -- d'attesa e chi ha un'offerta. Pagamenti, crediti e codici si chiudono con il rimborso (trigger registrations_closed).
    if had.id is null or had.status not in ('confirmed','checked_in','pending_payment','waiting','offered') then return; end if;
    update public.registrations set status = 'cancelled_by_admin', cancelled_at = now(), offered_until = null, updated_at = now() where id = had.id;
    what := 'registration.cancel';
  else
    if had.id is null and not exists (select 1 from public.athlete_profiles p where p.user_id = _user_id and p.onboarding_completed_at is not null) then
      raise exception 'not_onboarded';
    end if;
    if l is not null and l not in ('valle','collina','passo','cresta','vetta','peaq') then raise exception 'invalid_league'; end if;
    if exists (select 1 from public.event_waves v where v.event_id = _event_id) then
      select v.id into w from public.event_waves v where v.event_id = _event_id and l = any(v.leagues) order by v.number limit 1;
      if w is null then raise exception 'invalid_league'; end if;
    end if;
    if had.id is null or had.status not in ('confirmed','checked_in') then
      -- Blocco 44 (P08): i posti presi come li conta l'atleta (peaq_taken: anche chi deve pagare e le offerte ancora valide),
      -- tolto il posto che questo atleta tiene già (da pagare, o un'offerta valida). Nella conferma gratuita è lo stesso conto di prima.
      taken := public.peaq_taken(_event_id)
        - case when had.status = 'pending_payment' or coalesce(had.status = 'offered' and had.offered_until > now(), false) then 1 else 0 end;
      if e.capacity is not null and taken >= e.capacity then raise exception 'full'; end if;
    end if;
    -- Blocco 45 (P09, deciso da Giovanni il 9 dicembre): un'iscrizione chiusa torna in gara con i suoi soldi.
    if had.status in ('cancelled_by_user','cancelled_by_admin','expired','cancelled_event') then
      -- L'ultima chiusura: tutte le funzioni che chiudono scrivono cancelled_at (o, per «scaduta», updated_at) nella stessa
      -- transazione di peaq_close_registration, quindi con la stessa ora dei codici liberati e delle cose perse.
      closed_at := coalesce(had.cancelled_at, had.updated_at);
      -- Il pagamento dell'ultimo tentativo (l'ultimo creato). Solo se quel tentativo aveva un prezzo: con una gara gratis
      -- da credito, o aggiunto a mano senza prezzo, un pagamento vecchio non conta.
      select * into pay from public.payments p where p.registration_id = had.id order by p.created_at desc limit 1;
      if pay.id is not null and coalesce(had.price_cents, 0) > 0 then
        if pay.status in ('paid','to_refund') then
          -- I soldi sono a PEAQ: «da rimborsare» torna «pagato» (e un pagamento perso con un annullamento in ritardo torna valido).
          update public.payments set status = 'paid', forfeited_at = null, updated_at = now() where id = pay.id;
          money := 'paid';
        elsif pay.status = 'pending' then
          st := 'pending_payment'; money := 'to_pay';
        else
          -- Già rimborsato o mai arrivato: si paga di nuovo, lo stesso importo, con il link della gara.
          insert into public.payments (user_id, registration_id, provider, provider_ref, amount_cents, status)
          values (_user_id, had.id, 'link', gen_random_uuid()::text, pay.amount_cents, 'pending');
          st := 'pending_payment'; money := 'to_pay';
        end if;
      end if;
      -- Il credito liberato (o perso) dall'ultima chiusura, se non è stato usato per un'altra gara.
      update public.race_credits c set used_registration_id = had.id, used_at = now(), released_registration_id = null, forfeited_at = null
        where c.user_id = _user_id
          and ((c.released_registration_id = had.id and c.used_registration_id is null)
            or (c.used_registration_id = had.id and c.forfeited_at = closed_at));
      get diagnostics credits = row_count;
      -- Il codice sconto liberato (o perso) dall'ultima chiusura, se l'atleta non l'ha già usato di nuovo in un'altra gara.
      update public.discount_redemptions u set released_at = null, forfeited_at = null
        where u.registration_id = had.id and (u.released_at = closed_at or u.forfeited_at = closed_at)
          and not exists (select 1 from public.discount_redemptions o where o.code_id = u.code_id and o.user_id = u.user_id
                          and o.released_at is null and o.id <> u.id);
      get diagnostics codes = row_count;
    end if;
    insert into public.registrations (event_id, user_id, status, source, league_snapshot, wave_id, checked_in_at)
    values (_event_id, _user_id, st, 'admin', l, w, case when st = 'checked_in' then now() end)
    on conflict (event_id, user_id) do update
      set status = excluded.status, league_snapshot = excluded.league_snapshot, wave_id = excluded.wave_id, cancelled_at = null,
          checked_in_at = case when excluded.status = 'checked_in' then coalesce(public.registrations.checked_in_at, now()) end, updated_at = now();
    what := 'registration.' || case
      when had.status in ('confirmed','checked_in') and had.league_snapshot is distinct from l then 'change_start'
      when _status = 'checked_in' and had.status is distinct from 'checked_in' and st = 'checked_in' then 'check_in'
      when _status = 'confirmed' and had.status = 'checked_in' then 'undo_check_in'
      when had.status in ('confirmed','checked_in') then 'change_start'
      else 'add' end;
  end if;
  perform public.log_activity(what, 'athlete', _user_id::text, jsonb_build_object('event', e.title, 'start', l)
    || case when _status = 'cancelled_by_admin' then jsonb_build_object('from', had.status) else '{}'::jsonb end
    -- Blocco 45 (P09): cosa è successo ai soldi tornando in gara.
    || case when money is not null or credits > 0 or codes > 0
         then jsonb_build_object('from', had.status, 'payment', money, 'credits', credits, 'codes', codes) else '{}'::jsonb end);
  -- Blocco 44 (P65): il posto liberato passa al primo della lista d'attesa (solo nelle gare con iscrizione completa).
  if _status = 'cancelled_by_admin' then perform public.peaq_waitlist_offer(_event_id); end if;
end $$;
revoke execute on function public.admin_set_registration(uuid, uuid, text, text) from public, anon;
grant execute on function public.admin_set_registration(uuid, uuid, text, text) to authenticated;

-- ══ 4. Il calcolo di una gara (P14, P17, P75). Ultima versione: blocco 44. Tre cambi:
--  · P75: la lega scelta (e, nella correzione, il rating del calcolo salvato alla pubblicazione) vale solo se la partenza
--    muove il rating (almeno rating.min_classified classificati); sotto, si parte dallo stato vero.
--  · P17: nella correzione lo stato da cui ricalcolare è quello del calcolo (before.calc_*), se la pubblicazione l'ha salvato;
--    before.rating, league e start_rating sono lo stato vero (servono ad annullare e a «restore»).
--  · P14: un risultato senza nome (account eliminato) entra nel calcolo come avversario fisso, con il rating che aveva
--    (rating_before della sua riga) e il posto inserito; nella correzione si legge dalla sua riga pubblicata. Per lui non
--    c'è «prima gara».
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
      -- Blocco 45 (P14): del risultato senza nome conta il posto inserito (details → entered_place, che resta anche in
      -- anteprima dopo un annullamento), il giro, e il rating e la lega di prima (le colonne della sua riga).
      select x.user_id as uid, x.wave_id as wid, x.status as st,
        case when x.user_id is null and x.details ? 'entered_place' then (x.details->>'entered_place')::int else x.position_wave end as entered,
        x.eliminated_lap as lap, x.km as km_in,
        coalesce(x.wave_id::text, 'all') as grp, pb.details->'before' as bef, pb.published_at as pub_at,
        case when x.user_id is null then x.rating_before end as fixed_rb, case when x.user_id is null then x.league_before end as fixed_lb
      from public.results x
      left join public.results pb on coalesce(_correction, false) and x.user_id is not null
        and pb.event_id = x.event_id and pb.user_id = x.user_id and pb.state = 'published'
      where x.event_id = _event_id
        and (x.state = 'preview' or (coalesce(_correction, false) and x.state = 'published' and x.user_id is null))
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
        case when _correction then (p.bef->>'start_rating')::int else a.start_rating end as a_start,
        -- Blocco 45 (P17, P75): il rating da cui parte chi parte dalla lega scelta. Pubblicazione: la lega scelta alla conferma,
        -- alla prima gara con rating. Correzione: il rating del calcolo salvato alla pubblicazione (c'è solo se allora la lega
        -- scelta valeva). Si usa più sotto solo se la partenza muove il rating.
        case when _correction then (p.bef->>'calc_rating')::int
             when from_league and coalesce(a.rated_races, 0) = 0 and (rules->'start'->'chosen_league') ? coalesce(reg.league_snapshot, '')
               then (rules->'start'->'chosen_league'->>reg.league_snapshot)::int end as anch_rb,
        case when _correction then (p.bef->>'calc_start')::int end as calc_st,
        case when _correction then p.bef->>'calc_league' end as calc_lg
      from pl p
      left join public.athlete_ratings a on a.user_id = p.uid and a.discipline = e.discipline
      left join public.athlete_progression pr on pr.user_id = p.uid
      left join public.registrations reg on reg.event_id = _event_id and reg.user_id = p.uid
    ),
    st2 as (
      select s.*,
        case when s.uid is null then coalesce(s.fixed_rb, (rules->'start'->>'default')::int)
             when s.anch_rb is not null and s.n >= (rr->>'min_classified')::int then s.anch_rb
             else coalesce(s.a_rating, public.peaq_start_rating(e.discipline, s.uid, rules)) end as rb
      from stt s
    ),
    st3 as (
      select s.*,
        case when s.uid is null then s.rb
             when s.anch_rb is not null and s.n >= (rr->>'min_classified')::int then coalesce(s.calc_st, s.rb)
             else coalesce(s.a_start, case when s.races = 0 then s.rb end, (rules->'start'->>'default')::int) end as start0,
        case when s.uid is null then coalesce(s.fixed_lb, public.peaq_league_for(s.rb, rules))
             when s.anch_rb is not null and s.n >= (rr->>'min_classified')::int then coalesce(s.calc_lg, public.peaq_league_for(s.rb, rules))
             else coalesce(s.a_league, public.peaq_league_for(s.rb, rules)) end as lb
      from st2 s
    )
    select s.*,
      (select coalesce(sum(case when s.place < o.place then 1 when s.place = o.place then 0.5 else 0 end), 0)
         from st3 o where o.grp = s.grp and o.uid is distinct from s.uid and o.st in ('finished','dnf')) as real_pts,
      (select coalesce(sum(1 / (1 + power(10::numeric, (o.rb - s.rb) / (rr->>'scale')::numeric))), 0)
         from st3 o where o.grp = s.grp and o.uid is distinct from s.uid and o.st in ('finished','dnf')) as exp_pts
    from st3 s
  loop
    user_id := c.uid; wave_id := c.wid; status := c.st; place := c.place; classified := c.n;
    rating_before := c.rb; league_before := c.lb; rated_races_before := c.races; protection_before := c.prot;
    start_before := c.start0; start_after := c.start0; had_row := c.had_row; xp_before := c.xp0;
    rated := c.st in ('finished','dnf') and c.n >= (rr->>'min_classified')::int;
    -- Blocco 44 (P76): in una correzione, niente +100 della prima gara se l'ha già preso un'altra gara pubblicata
    -- (anche dopo questa, anche in un altro sport): il bonus si dà una volta sola. Blocco 45 (P14): mai a un risultato senza nome.
    first_race := c.uid is not null and c.st = 'finished' and c.done0 = 0
      and not (coalesce(_correction, false) and exists (select 1 from public.results l where l.user_id = c.uid and l.event_id <> _event_id
        and l.state = 'published' and l.details->'xp_lines' @> '[{"k": "first_race"}]'::jsonb));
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
revoke execute on function public.peaq_compute_core(uuid, boolean, jsonb, boolean) from public, anon, authenticated;

-- ══ 5. Pubblicazione (P14, P17, P75). Ultima versione: blocco 29. Tre cambi:
--  · P17: lo stato «di prima» salvato è quello vero; se la lega scelta ha deciso il rating di partenza, quello del calcolo
--    si salva a parte (calc_rating, calc_league, calc_start) per la correzione.
--  · P75: la lega scelta conta solo con almeno rating.min_classified classificati nella partenza (come nel calcolo).
--  · P14: per un risultato senza nome non si scrive niente; la sua riga torna pubblicata com'era.
create or replace function public.admin_publish_results(_event_id uuid, _start_from_league boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; rules jsonb; c record; n integer := 0; reg_status text; reg_league text; entered integer; placement integer;
  a public.athlete_ratings%rowtype; anch boolean; real_ boolean; k integer;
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
    -- Blocco 45 (P14): il risultato senza nome è solo un avversario fisso (la sua riga si ripubblica dopo il giro).
    if c.user_id is null then continue; end if;
    select g.status, g.league_snapshot into reg_status, reg_league from public.registrations g where g.event_id = _event_id and g.user_id = c.user_id;
    -- Blocco 45 (P17): lo stato vero di prima, letto prima di scriverci sopra (ogni atleta passa una volta sola).
    -- Senza riga, select into lascia tutto vuoto.
    select * into a from public.athlete_ratings r where r.user_id = c.user_id and r.discipline = e.discipline;
    -- La lega scelta ha deciso il rating di partenza? Le stesse condizioni del calcolo (blocco 45, P75: con almeno 5 classificati).
    anch := coalesce(_start_from_league, false) and c.rated_races_before = 0
      and c.classified >= (rules->'rating'->>'min_classified')::int
      and (rules->'start'->'chosen_league') ? coalesce(reg_league, '');
    real_ := anch and c.had_row and a.user_id is not null;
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
    select x.position_wave into entered from public.results x where x.event_id = _event_id and x.user_id = c.user_id and x.state = 'preview';
    update public.results set
      position_wave = c.place, km = c.km, rating_before = c.rating_before, rating_after = c.rating_after, xp_earned = c.xp,
      league_before = c.league_before, league_after = c.league_after, state = 'published', published_at = now(),
      details = jsonb_build_object('entered_place', entered, 'classified', c.classified, 'rated', c.rated, 'promoted', c.promoted,
        'xp_lines', c.xp_lines, 'stage_after', c.stage_after, 'registration_status', reg_status, 'first_race', c.first_race,
        'before', jsonb_build_object('had_row', c.had_row,
          'rating', case when real_ then a.rating else c.rating_before end,
          'league', case when real_ then a.league else c.league_before end,
          'start_rating', case when real_ then a.start_rating else c.start_before end,
          'rated_races', c.rated_races_before, 'protection_left', c.protection_before, 'xp', c.xp_before,
          'events_completed', greatest(coalesce((select g.events_completed from public.athlete_progression g where g.user_id = c.user_id), 0) - (c.status = 'finished')::int, 0))
          || case when anch then jsonb_build_object('calc_rating', c.rating_before, 'calc_league', c.league_before, 'calc_start', c.start_before) else '{}'::jsonb end)
    where event_id = _event_id and user_id = c.user_id and state = 'preview';
    update public.registrations set status = c.status, updated_at = now()
    where event_id = _event_id and user_id = c.user_id and c.status in ('finished','dnf','dns');
    if c.status in ('finished','dnf') then
      insert into public.notifications (user_id, kind, event_id) values (c.user_id, 'race_result', _event_id);
    end if;
    if c.status = 'finished' and c.first_race then perform public.peaq_invite_reward(c.user_id, _event_id); end if;
    n := n + 1;
  end loop;
  -- Blocco 45 (P14): i risultati senza nome tornano pubblicati com'erano (posto, rating, XP salvati), con la data di adesso.
  update public.results set state = 'published', published_at = now() where event_id = _event_id and state = 'preview' and user_id is null;
  get diagnostics k = row_count;
  n := n + k;

  update public.events set rules_version = (rules->>'version')::int where id = _event_id;
  perform public.log_activity('results.publish', 'event', _event_id::text,
    jsonb_build_object('athletes', n, 'rules', (rules->>'version')::int, 'start_from_league', _start_from_league));
  return n;
end $$;
revoke execute on function public.admin_publish_results(uuid, boolean) from public, anon;
grant execute on function public.admin_publish_results(uuid, boolean) to authenticated;

-- ══ 6. Annullare la pubblicazione (P14, P17). Ultima versione: blocco 44. Un cambio: il risultato senza nome torna in
-- anteprima com'è (posto, rating di prima, XP e lo stato salvato restano: alla ripubblicazione è ancora l'avversario di
-- prima). P17 non cambia niente qui: lo stato «di prima» che si rimette è quello vero dal blocco 45 in poi.
-- Attenzione: una gara pubblicata con la lega scelta PRIMA del blocco 45 ha salvato lo stato del calcolo e, annullata, lascia
-- ancora gli atleti a quel rating (la prova a secco conta quante ce ne sono).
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

-- ══ 7. Salvare i risultati (P14). Ultima versione: blocco 15. Un cambio: salvando di nuovo i risultati di una gara annullata,
-- il risultato senza nome resta (prima veniva cancellato e spariva dal calcolo). Il posto da 1 al numero di arrivati lo conta.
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
  -- Blocco 45 (P14): il risultato senza nome (account eliminato dopo la pubblicazione, poi annullata) non si tocca.
  delete from public.results where event_id = _event_id and state = 'preview' and user_id is not null;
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
  -- Un arrivato con il posto 40 in un gruppo di 25 finirebbe dietro ai ritirati: il posto va da 1 al numero di arrivati del gruppo.
  if exists (
    select 1 from public.results x
    where x.event_id = _event_id and x.state = 'preview' and x.status = 'finished' and x.position_wave is not null
      and (x.position_wave < 1 or x.position_wave > (select count(*) from public.results y
        where y.event_id = _event_id and y.state = 'preview' and y.status = 'finished' and y.wave_id is not distinct from x.wave_id))
  ) then raise exception 'invalid_places'; end if;
  perform public.log_activity('results.save', 'event', _event_id::text, jsonb_build_object('rows', n));
end $$;
revoke execute on function public.admin_save_results(uuid, jsonb) from public, anon;
grant execute on function public.admin_save_results(uuid, jsonb) to authenticated;

-- ══ 8. Correzione (P14). Ultime versioni: piano e salvataggio blocco 29, pubblicazione blocco 44.
-- Il risultato senza nome non si corregge e non si manda dal pannello (non ha un atleta): resta pubblicato com'è e il calcolo
-- lo legge da lì (punto 4). Il piano lo salta, quindi la pubblicazione non lo tocca e l'anteprima non lo mostra.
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

-- Salva la correzione come anteprima. Cambia solo il controllo missing_athletes (non conta i risultati senza nome) e il posto
-- massimo (conta anche gli arrivati senza nome della stessa partenza, che restano nel calcolo).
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
  -- Blocco 45 (P14): chi ha eliminato l'account non si può mandare e non manca.
  if exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'published' and x.user_id is not null
             and not exists (select 1 from public.results y where y.event_id = _event_id and y.user_id = x.user_id and y.state = 'preview')) then
    raise exception 'missing_athletes';
  end if;
  if exists (
    select 1 from public.results x
    where x.event_id = _event_id and x.state = 'preview' and x.status = 'finished' and x.position_wave is not null
      and (x.position_wave < 1 or x.position_wave > (select count(*) from public.results y
        where y.event_id = _event_id and y.status = 'finished' and y.wave_id is not distinct from x.wave_id
          and (y.state = 'preview' or (y.state = 'published' and y.user_id is null))))
  ) then raise exception 'invalid_places'; end if;
  perform public.log_activity('results.correction_save', 'event', _event_id::text, jsonb_build_object('rows', n));
end $$;
revoke execute on function public.admin_save_correction(uuid, jsonb) from public, anon;
grant execute on function public.admin_save_correction(uuid, jsonb) to authenticated;

-- Pubblica la correzione. Cambia solo il controllo missing_athletes (punto 0); il resto è il blocco 44 parola per parola.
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
  -- 0. Blocco 45 (P14): i risultati senza nome non mancano (restano com'erano e il calcolo li legge pubblicati).
  if exists (select 1 from public.results x where x.event_id = _event_id and x.state = 'published' and x.user_id is not null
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
    -- 5b. Blocco 44 (P77): chi non è più «non partito» perde l'avviso di assenza di questa gara (il conteggio vero si aggiorna da solo).
    if c.old_status = 'dns' and c.status <> 'dns' then
      delete from public.notifications where user_id = c.user_id and event_id = _event_id and kind in ('absence_warning', 'absence_pause');
    end if;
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
revoke execute on function public.admin_publish_correction(uuid, text) from public, anon;
grant execute on function public.admin_publish_correction(uuid, text) to authenticated;

commit;
