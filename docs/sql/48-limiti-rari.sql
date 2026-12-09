-- PEAQ Race · blocco 48 · tre limiti rari (9 dicembre 2026, «Limiti noti, rari» di docs/00-per-luca.md), tutti fuori dalla
-- gara pilota: il +100 della prima gara dopo una correzione, il risultato di un account eliminato nel pannello, il logo di
-- un club sospeso o chiuso. Prova: docs/sql/prove/48-prova-a-secco.sql.
-- Solo funzioni ricreate con la stessa firma e le stesse colonne, partendo dalla loro ultima versione (indicata accanto a
-- ognuna). Nessuna tabella, nessuna colonna e nessun dato cambia. Il sito pubblicato da main non chiama nessuna di queste
-- funzioni (controllato su origin/main). La gara pilota non cambia: niente qui scrive senza un'azione dell'admin sui
-- risultati o su un club, e la prova controlla che la gara resti pubblicata, con le conferme chiuse, com'è.
--
-- Cosa cambia e perché, un punto per correzione:
--  A. Correzione «arrivato → non partito» (o squalificato, o ritirato) con gare dopo: il +100 della prima gara.
--     Gara A finita (riga XP «first_race», +100), poi gara B finita. Correggendo A in «non partito», A perdeva i 100 XP e
--     B restava senza la riga: l'atleta aveva gare finite ma nessun +100. Ora admin_publish_correction, quando la riga
--     pubblicata aveva «first_race», quella nuova no, e nessun'altra gara pubblicata dell'atleta ce l'ha, sposta il bonus
--     sulla prima gara finita pubblicata dopo (in qualsiasi sport, come gli XP): aggiunge la riga a details → xp_lines,
--     alza xp_earned, segna details → first_race e ricalcola details → stage_after di quella gara; alza details → before →
--     xp delle gare ancora dopo; gli XP e la Tappa dell'atleta si aggiornano in una sola scrittura insieme al resto della
--     correzione (così l'avviso «Nuova Tappa» non va e viene). Il bonus vale quanto dicono le regole della gara che lo
--     riceve (xp.first_race, 100 in tutte le versioni): lo stesso valore che darebbe una correzione di quella gara.
--     Il registro («results.correct») dice quanti bonus sono stati spostati (first_race_moved), solo se ce ne sono.
--     Il calcolo (peaq_compute_core, blocco 45) non cambia: una correzione successiva della gara B le ridà la stessa riga
--     (le sue gare finite prima sono tornate 0 e nessun'altra gara ha il bonus). È il caso opposto di P76 (blocco 44),
--     con la stessa regola: il +100 si dà una volta sola.
--  B. Risultato di un account eliminato (results.user_id vuoto; dal blocco 45 resta come avversario fisso): il pannello
--     non lo mostrava, quindi l'admin poteva dare a un altro atleta lo stesso posto.
--     · admin_results restituisce anche le righe senza nome della gara, con le stesse colonne: user_id, username,
--       bib_number, start_league e registration_status vuoti; partenza, esito, posto inserito, posto, km, rating, lega,
--       XP e Tappa come sono salvati nella riga (pubblicata, o in anteprima dopo un annullamento). In fondo alla loro
--       partenza. Stessa firma, stessi nomi e tipi delle colonne.
--     · admin_save_results e admin_save_correction rifiutano con «place_taken_by_deleted» un arrivato con lo stesso
--       posto inserito di un arrivato senza nome della stessa partenza (stesso wave_id, come nel calcolo). Attenzione:
--       un pari merito con un account eliminato non si può più inserire.
--  C. Logo di un club sospeso o chiuso: club_logos() (blocco 39) elenca solo i club attivi, quindi nel pannello il
--     pulsante «Togli il logo» spariva. admin_club_detail restituisce una chiave in più, logo_path (vuota senza logo),
--     per qualunque stato del club. Le altre chiavi non cambiano; club_logos() non cambia.
--
-- Non toccati: i dati di oggi (la prova conta, nei controlli «00», gli atleti che hanno già perso il +100 in questo modo
-- e i risultati senza nome che ci sono già); l'anteprima della correzione (admin_correction_preview) non mostra lo
-- spostamento del bonus, che avviene solo alla pubblicazione; una correzione già salvata in anteprima prima di questo
-- blocco con un posto uguale a quello di un account eliminato si può ancora pubblicare.
--
-- Si può rieseguire (solo «create or replace» e permessi). Tutto o niente.
begin;

-- ══ A. Pubblicare una correzione: il +100 della prima gara passa alla gara finita successiva. Ultima versione: blocco 45.
-- Cambiano: la lettura della riga pubblicata (in testa al giro), il punto 3 (gli XP dell'atleta contano anche il bonus
-- spostato), il punto 3c (nuovo) e il registro. Errori di sempre: forbidden, not_found, too_long, not_published,
-- no_correction, missing_athletes, incomplete.
create or replace function public.admin_publish_correction(_event_id uuid, _note text default null)
returns integer language plpgsql security definer set search_path = public as $$
declare e public.events%rowtype; rules jsonb; c record; n integer := 0; changed integer := 0; nlater integer := 0; placement integer;
  note_ text := nullif(btrim(coalesce(_note, '')), ''); pub_at timestamptz;
  had_first boolean; moved integer; nmoved integer := 0; tgt uuid; tgt_at timestamptz; tgt_rules jsonb;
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
    -- Blocco 48 (A): della riga pubblicata si legge anche se aveva il +100 della prima gara.
    select x.published_at, coalesce(x.details->'xp_lines' @> '[{"k": "first_race"}]'::jsonb, false) into pub_at, had_first
      from public.results x where x.id = c.old_id;
    -- Blocco 48 (A): la riga vecchia aveva il +100 della prima gara, la nuova no (non è più «arrivato»), e nessun'altra
    -- gara pubblicata dell'atleta ce l'ha: il bonus passa alla prima gara finita pubblicata dopo questa, in qualsiasi
    -- sport (XP, gare finite e «prima gara» sono di tutti gli sport, come nel blocco 44, P76). Vale quanto dicono le
    -- regole di quella gara. Senza una gara finita dopo non si sposta niente (moved resta 0).
    moved := 0; tgt := null; tgt_at := null; tgt_rules := null;
    if had_first and not c.first_race
       and not exists (select 1 from public.results l where l.user_id = c.user_id and l.event_id <> _event_id and l.state = 'published'
                       and l.details->'xp_lines' @> '[{"k": "first_race"}]'::jsonb) then
      select l.id, l.published_at, public.peaq_rules_for(ev.rules_version) into tgt, tgt_at, tgt_rules
        from public.results l join public.events ev on ev.id = l.event_id
        where l.user_id = c.user_id and l.state = 'published' and l.status = 'finished' and l.event_id <> _event_id and l.published_at > pub_at
        order by l.published_at, l.id limit 1;
      if tgt is not null then moved := greatest(coalesce((tgt_rules->'xp'->>'first_race')::int, 0), 0); end if;
    end if;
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
    -- 3. XP, gare finite e Tappa. Blocco 48 (A): nello stesso conto il +100 spostato su una gara dopo (moved, di solito 0),
    --    così la Tappa si ricalcola una volta sola.
    if c.xp + moved <> c.old_xp or (c.status = 'finished') <> (c.old_status = 'finished') then
      insert into public.athlete_progression (user_id) values (c.user_id) on conflict do nothing;
      update public.athlete_progression set xp = greatest(xp + c.xp + moved - c.old_xp, 0),
        level = public.peaq_stage_for_xp(greatest(xp + c.xp + moved - c.old_xp, 0), rules),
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
    -- 3c. Blocco 48 (A): il +100 della prima gara passa alla gara finita successiva. La sua riga prende la riga XP in più,
    --     gli XP in più e la Tappa ricalcolata dai suoi XP di prima (già spostati qui sopra, al punto 3b) più quelli della
    --     gara; le gare ancora dopo partono da moved XP in più. Il totale dell'atleta è già stato scritto al punto 3.
    if moved > 0 then
      update public.results l set xp_earned = coalesce(l.xp_earned, 0) + moved,
        details = jsonb_set(l.details, '{xp_lines}', coalesce(l.details->'xp_lines', '[]'::jsonb) || jsonb_build_object('k', 'first_race', 'xp', moved))
          || jsonb_build_object('first_race', true)
          || case when (l.details->'before') ? 'xp'
               then jsonb_build_object('stage_after', public.peaq_stage_for_xp(coalesce((l.details->'before'->>'xp')::int, 0) + coalesce(l.xp_earned, 0) + moved, tgt_rules))
               else '{}'::jsonb end
      where l.id = tgt;
      update public.results l set details = jsonb_set(l.details, '{before,xp}', to_jsonb(coalesce((l.details->'before'->>'xp')::int, 0) + moved))
      where l.user_id = c.user_id and l.state = 'published' and l.event_id <> _event_id and l.id <> tgt
        and l.published_at > tgt_at and (l.details->'before') ? 'xp';
      nmoved := nmoved + 1;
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
    jsonb_build_object('athletes', n, 'changed', changed, 'later_unchanged', nlater, 'rules', e.rules_version, 'note', note_)
    -- Blocco 48 (A): quanti +100 della prima gara sono passati a una gara successiva, solo se ce ne sono.
    || case when nmoved > 0 then jsonb_build_object('first_race_moved', nmoved) else '{}'::jsonb end);
  return n;
end $$;
revoke execute on function public.admin_publish_correction(uuid, text) from public, anon;
grant execute on function public.admin_publish_correction(uuid, text) to authenticated;

-- ══ B1. Pannello: l'elenco dei risultati mostra anche le righe senza nome. Ultima versione: blocco 11 (i permessi erano
-- nell'elenco in fondo a quel blocco: qui sono ripetuti per questa funzione). La prima metà dell'elenco è quella di sempre
-- (gli iscritti, con l'anteprima del calcolo finché non si pubblica); la seconda aggiunge i risultati senza nome, letti
-- dalla loro riga com'è: pubblicata, oppure in anteprima dopo un annullamento (in tutti e due i casi posto, rating e XP
-- sono quelli salvati, e così tornano pubblicati). Il posto inserito si legge come nel calcolo (blocco 45).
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
    select q.uid, q.uname, q.bib, q.lg, q.wn, q.rst, q.st, q.ent, q.lap, q.pl, q.km_, q.cls, q.rtd, q.rb, q.ra, q.lb, q.la, q.prom, q.xp_, q.xl, q.stg, pub
    from (
      -- Gli iscritti: come nel blocco 11, parola per parola (cambiano solo i nomi dati alle colonne, per poter ordinare
      -- le due metà insieme).
      select g.user_id as uid, p.username as uname, p.bib_number as bib, g.league_snapshot as lg, w.number as wn, g.status as rst,
        x.status as st,
        case when pub then (x.details->>'entered_place')::int else x.position_wave end as ent,
        x.eliminated_lap as lap,
        case when pub then x.position_wave else c.place end as pl,
        case when pub then x.km else c.km end as km_,
        case when pub then (x.details->>'classified')::int else c.classified end as cls,
        case when pub then (x.details->>'rated')::boolean else c.rated end as rtd,
        case when pub then x.rating_before else c.rating_before end as rb,
        case when pub then x.rating_after else c.rating_after end as ra,
        case when pub then x.league_before else c.league_before end as lb,
        case when pub then x.league_after else c.league_after end as la,
        case when pub then (x.details->>'promoted')::boolean else c.promoted end as prom,
        case when pub then x.xp_earned else c.xp end as xp_,
        case when pub then x.details->'xp_lines' else c.xp_lines end as xl,
        case when pub then (x.details->>'stage_after')::int else c.stage_after end as stg
      from public.registrations g
      join public.athlete_profiles p on p.user_id = g.user_id
      left join public.event_waves w on w.id = g.wave_id
      left join public.results x on x.event_id = _event_id and x.user_id = g.user_id and x.state = case when pub then 'published' else 'preview' end
      left join public.peaq_compute_event(_event_id, _start_from_league) c on c.user_id = g.user_id and not pub
      where g.event_id = _event_id and g.status in ('confirmed','checked_in','finished','dnf','dns')
      union all
      -- Blocco 48 (B): i risultati senza nome (account eliminato dopo la pubblicazione; l'iscrizione non c'è più). Nessun
      -- atleta, nessun pettorale, nessuna lega di partenza: la partenza è quella della riga; posto, rating, lega, XP e
      -- Tappa sono quelli salvati nella riga, che non si ricalcola mai (blocco 45).
      select null, null, null, null, w.number, null,
        x.status,
        case when x.details ? 'entered_place' then (x.details->>'entered_place')::int else x.position_wave end,
        x.eliminated_lap,
        x.position_wave,
        x.km,
        (x.details->>'classified')::int,
        (x.details->>'rated')::boolean,
        x.rating_before,
        x.rating_after,
        x.league_before,
        x.league_after,
        (x.details->>'promoted')::boolean,
        x.xp_earned,
        x.details->'xp_lines',
        (x.details->>'stage_after')::int
      from public.results x
      left join public.event_waves w on w.id = x.wave_id
      where x.event_id = _event_id and x.user_id is null and x.state = case when pub then 'published' else 'preview' end
    ) q
    -- L'ordine di sempre; le righe senza nome, che non hanno una lega di partenza, vanno in fondo alla loro partenza.
    order by q.wn nulls last,
      array_position(array['valle','collina','passo','cresta','vetta','peaq'], q.lg),
      coalesce(q.pl, 100000), q.bib;
end $$;
revoke execute on function public.admin_results(uuid, boolean) from public, anon;
grant execute on function public.admin_results(uuid, boolean) to authenticated;

-- ══ B2. Salvare i risultati: un posto già di un risultato senza nome è rifiutato. Ultima versione: blocco 45. Cambia solo
-- il controllo nuovo in fondo («place_taken_by_deleted»). Qui la riga senza nome è in anteprima (gara annullata dopo
-- l'eliminazione dell'account). Errori: forbidden, not_found, sport_required, invalid, already_published,
-- invalid_status, not_registered, invalid_places, place_taken_by_deleted (nuovo).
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
  -- Blocco 48 (B): il posto di un arrivato senza nome (account eliminato) della stessa partenza è già preso. Il suo posto
  -- inserito si legge come nel calcolo (peaq_compute_core, blocco 45): details → entered_place, che resta in anteprima.
  if exists (
    select 1 from public.results x
    join public.results g on g.event_id = x.event_id and g.user_id is null and g.state = 'preview' and g.status = 'finished'
      and g.wave_id is not distinct from x.wave_id
      and (case when g.details ? 'entered_place' then (g.details->>'entered_place')::int else g.position_wave end) = x.position_wave
    where x.event_id = _event_id and x.state = 'preview' and x.user_id is not null and x.status = 'finished' and x.position_wave is not null
  ) then raise exception 'place_taken_by_deleted'; end if;
  perform public.log_activity('results.save', 'event', _event_id::text, jsonb_build_object('rows', n));
end $$;
revoke execute on function public.admin_save_results(uuid, jsonb) from public, anon;
grant execute on function public.admin_save_results(uuid, jsonb) to authenticated;

-- ══ B3. Salvare una correzione: lo stesso controllo. Ultima versione: blocco 45. Qui la riga senza nome è pubblicata.
-- Errori: forbidden, not_found, invalid, not_published, invalid_status, not_in_results, missing_athletes,
-- invalid_places, place_taken_by_deleted (nuovo).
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
  -- Blocco 48 (B): il posto di un arrivato senza nome (account eliminato) della stessa partenza è già preso. Nella
  -- correzione la sua riga resta pubblicata (blocco 45) e il calcolo legge il posto inserito da details → entered_place.
  if exists (
    select 1 from public.results x
    join public.results g on g.event_id = x.event_id and g.user_id is null and g.state = 'published' and g.status = 'finished'
      and g.wave_id is not distinct from x.wave_id
      and (case when g.details ? 'entered_place' then (g.details->>'entered_place')::int else g.position_wave end) = x.position_wave
    where x.event_id = _event_id and x.state = 'preview' and x.user_id is not null and x.status = 'finished' and x.position_wave is not null
  ) then raise exception 'place_taken_by_deleted'; end if;
  perform public.log_activity('results.correction_save', 'event', _event_id::text, jsonb_build_object('rows', n));
end $$;
revoke execute on function public.admin_save_correction(uuid, jsonb) from public, anon;
grant execute on function public.admin_save_correction(uuid, jsonb) to authenticated;

-- ══ C. Pannello: scheda di un club con il percorso del logo. Ultima versione: blocco 22 (i permessi erano nell'elenco in
-- fondo a quel blocco: qui sono ripetuti per questa funzione). Cambia solo la chiave nuova «logo_path».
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

commit;
