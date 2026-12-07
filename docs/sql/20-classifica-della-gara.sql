-- PEAQ Race · blocco 20 · classifica della gara e posizione in città dopo la gara (7 dicembre 2026).
-- Serve alle schermate dei risultati dell'atleta (Figma E1, E3, E5). Solo lettura: due funzioni nuove.
-- Nessuna tabella nuova, nessun dato cambiato, nessuna funzione esistente toccata.
--
-- 1. event_ranking(gara): la classifica di una gara con i risultati pubblicati, partenza per partenza.
--    · risponde solo a chi ha fatto l'accesso, e solo per una gara pubblicata (gli admin anche per le altre);
--    · solo chi ha preso il via: arrivati e ritirati. I ritirati sono senza posto. Mai «non partito» o «squalificato»;
--    · solo atleti visibili a chi guarda (athlete_visible: registrazione finita, profilo pubblico, nessun blocco),
--      più sempre la propria riga. I risultati rimasti senza nome (account eliminato) non compaiono;
--    · per ogni riga: posto nella partenza, nome utente, pettorale, lega con cui ha corso, partenza (numero e leghe),
--      variazione del rating (già visibile nel profilo dell'atleta, blocco 13), quanti classificati nella partenza;
--    · mai tempi di gara, rating, email, nome vero.
-- 2. event_city_move(gara): la mia posizione nella classifica della mia città subito prima e subito dopo quella gara.
--    · calcolata dallo storico del rating (rating_history) al momento della pubblicazione dei risultati;
--    · stesse regole di city_ranking: è in classifica chi ha almeno una gara con rating, ha finito la registrazione,
--      non ha spento «mostrami nelle classifiche» e non ha un blocco con chi guarda; a pari rating, stesso posto;
--    · niente (null) se il mio risultato non c'è, non ha mosso il rating, o se ho scelto di non comparire in classifica;
--    · «rank_before» è null se quella era la mia prima gara con rating (prima non ero in classifica).
begin;

create or replace function public.event_ranking(_event_id uuid)
returns table (user_id uuid, username text, bib_number integer, status text, place integer, league text,
  wave_number smallint, wave_leagues text[], delta integer, classified integer, is_me boolean)
language sql stable security definer set search_path = public as $$
  select x.user_id, p.username, p.bib_number, x.status,
    case when x.status = 'finished' then x.position_wave end,
    coalesce(x.league_before, g.league_snapshot),
    w.number, w.leagues,
    case when coalesce((x.details->>'rated')::boolean, false) then x.rating_after - x.rating_before end,
    (x.details->>'classified')::integer,
    x.user_id = auth.uid()
  from public.results x
  join public.events e on e.id = x.event_id
  join public.athlete_profiles p on p.user_id = x.user_id
  left join public.event_waves w on w.id = x.wave_id
  left join public.registrations g on g.event_id = x.event_id and g.user_id = x.user_id
  where x.event_id = _event_id and auth.uid() is not null
    and (e.status = 'published' or public.has_role(auth.uid(), 'admin'))
    and x.state = 'published' and x.status in ('finished', 'dnf')
    and (x.user_id = auth.uid() or public.athlete_visible(x.user_id))
  order by w.number nulls last, (x.status = 'dnf'), x.position_wave nulls last, p.username;
$$;

create or replace function public.event_city_move(_event_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with me as (  -- il mio risultato pubblicato in questa gara, se ha mosso il rating
    select x.user_id, x.discipline, x.published_at as t, p.city_id
    from public.results x
    join public.athlete_profiles p on p.user_id = x.user_id
    where x.event_id = _event_id and x.user_id = auth.uid() and x.state = 'published'
      and x.status in ('finished', 'dnf') and coalesce((x.details->>'rated')::boolean, false)
      and x.published_at is not null and p.city_id is not null
  ),
  pool as (  -- chi può stare nella classifica della mia città, con il rating subito prima e subito dopo la pubblicazione
    select a.user_id,
      coalesce(
        (select h.rating_after from public.rating_history h where h.user_id = a.user_id and h.discipline = a.discipline
           and h.created_at < me.t order by h.created_at desc, h.id desc limit 1),
        (select h.rating_before from public.rating_history h where h.user_id = a.user_id and h.discipline = a.discipline
           and h.created_at >= me.t order by h.created_at, h.id limit 1),
        a.rating) as rb,
      coalesce(
        (select h.rating_after from public.rating_history h where h.user_id = a.user_id and h.discipline = a.discipline
           and h.created_at <= me.t order by h.created_at desc, h.id desc limit 1),
        (select h.rating_before from public.rating_history h where h.user_id = a.user_id and h.discipline = a.discipline
           and h.created_at > me.t order by h.created_at, h.id limit 1),
        a.rating) as ra,
      exists (select 1 from public.rating_history h where h.user_id = a.user_id and h.discipline = a.discipline
        and h.reason = 'race' and h.created_at < me.t) as in_before,
      exists (select 1 from public.rating_history h where h.user_id = a.user_id and h.discipline = a.discipline
        and h.reason = 'race' and h.created_at <= me.t) as in_after
    from me
    join public.athlete_profiles p on p.city_id = me.city_id and p.onboarding_completed_at is not null
    join public.athlete_ratings a on a.user_id = p.user_id and a.discipline = me.discipline
    where coalesce((select s.show_in_rankings from public.athlete_settings s where s.user_id = p.user_id), true)
      and not exists (select 1 from public.athlete_blocks b
        where (b.blocker_id = auth.uid() and b.blocked_id = p.user_id) or (b.blocker_id = p.user_id and b.blocked_id = auth.uid()))
  )
  select jsonb_build_object(
    'city_id', me.city_id,
    'city', (select c.name from public.cities c where c.id = me.city_id),
    'discipline', me.discipline,
    'rank_before', case when mine.in_before
      then 1 + (select count(*) from pool o where o.in_before and o.user_id <> mine.user_id and o.rb > mine.rb) end,
    'rank_after', 1 + (select count(*) from pool o where o.in_after and o.user_id <> mine.user_id and o.ra > mine.ra),
    'total_after', (select count(*) from pool o where o.in_after))
  from me
  join pool mine on mine.user_id = me.user_id
  where mine.in_after;
$$;

revoke execute on function public.event_ranking(uuid), public.event_city_move(uuid) from public, anon;
grant execute on function public.event_ranking(uuid), public.event_city_move(uuid) to authenticated;

commit;
