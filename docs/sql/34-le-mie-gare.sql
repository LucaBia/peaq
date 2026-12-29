-- PEAQ Race · blocco 34 · «Le mie gare» con la variazione del rating e gli XP di ogni gara (decisione di Giovanni del
-- 9 dicembre 2026, docs/06-decisioni-aperte.md, punto 6). Serve alla pagina «Le mie gare» dell'app (Figma B3), pronta per
-- i risultati della gara pilota (31 gennaio 2027, risultati il 1° febbraio).
-- Solo lettura: una funzione nuova. Nessuna tabella nuova, nessun dato cambiato, nessuna funzione esistente toccata: il sito
-- pubblicato da `main` non la conosce e continua come prima. L'app nuova, finché questo blocco non è eseguito, mostra
-- «Le mie gare» come oggi (senza variazione e XP).
--
-- my_races(): le gare dell'atleta che ha fatto l'accesso con un risultato pubblicato, corsa e bici, dalla più recente.
--   · gara: id, sport, titolo e data (niente data se è ancora «da definire»);
--   · esito (arrivato, ritirato, non partito, squalificato) e posto nella propria partenza, solo per chi è arrivato (come
--     nella classifica della gara: chi si ritira è senza posto);
--   · rating prima e dopo la gara e se la gara l'ha mosso (almeno 5 classificati nella partenza). Sono i numeri che la
--     pubblicazione (blocchi 11 e 29) ha scritto nel risultato, gli stessi dello storico del rating, anche dopo una
--     correzione. Chi non è partito o è stato squalificato non ha rating: la gara non l'ha toccato;
--   · lega con cui è partito, lega dopo la gara e promozione;
--   · XP presi in quella gara (arrivo, km, podio, punti di rating, prima gara, promozione) e i km contati per gli XP.
-- Mai il tempo di gara (resta nel risultato, che l'atleta legge da sé come oggi), mai righe o dati di altri atleti, mai
-- risultati non ancora pubblicati (anteprima del pannello o correzione salvata e non pubblicata). Chi non ha fatto
-- l'accesso non la può chiamare.
-- Si riesegue senza danni (create or replace). Tutto o niente.
begin;

create or replace function public.my_races()
returns table (event_id uuid, discipline text, title text, starts_at timestamptz, status text, place integer,
  rated boolean, rating_before integer, rating_after integer, league_before text, league_after text, promoted boolean,
  xp integer, km numeric)
language sql stable security definer set search_path = public as $$
  select x.event_id, x.discipline, e.title,
    case when e.date_tbd then null else e.starts_at end,
    x.status,
    case when x.status = 'finished' then x.position_wave end,
    coalesce((x.details->>'rated')::boolean, false),
    case when x.status in ('finished', 'dnf') then x.rating_before end,
    case when x.status in ('finished', 'dnf') then x.rating_after end,
    coalesce(x.league_before, g.league_snapshot),
    case when x.status in ('finished', 'dnf') then x.league_after end,
    coalesce((x.details->>'promoted')::boolean, false),
    coalesce(x.xp_earned, 0),
    x.km
  from public.results x
  join public.events e on e.id = x.event_id
  left join public.registrations g on g.event_id = x.event_id and g.user_id = x.user_id
  where x.user_id = auth.uid() and x.state = 'published'
  order by e.starts_at desc, x.published_at desc nulls last;
$$;
revoke execute on function public.my_races() from public, anon;
grant execute on function public.my_races() to authenticated;

commit;
