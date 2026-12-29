-- PEAQ Race · blocco 40 · pannello admin: stato delle gare, rating degli iscritti, grafico, dislivello, registro 24 mesi
-- (9 dicembre 2026, scelte 28, 30, 34, 35 e 45 di docs/08). Si può eseguire più volte; tutto o niente.
--
--  1. Dislivello e tipo di percorso (scelta 28): due colonne facoltative di events.
--       · elevation_m: dislivello positivo in metri, da 0 a 9000;
--       · terrain: 'piatto', 'ondulato' oppure 'salita'.
--     Le scrive l'admin dal modulo della gara (le regole di events valgono già per ogni colonna) e il cambio finisce nel
--     registro come «event.update» (trigger events_log). L'app dell'atleta le mostra nella pagina della gara.
--  2. admin_events_state() (scelta 30): per ogni gara quanti posti sono presi (lo stesso conto di peaq_taken, che conta
--     anche chi deve pagare e le offerte valide) e se ha risultati pubblicati. Il pannello ci calcola lo stato
--     «Esaurita», «Finita»… Solo lettura.
--  3. admin_event_ratings(_event_id) (scelta 34): il rating attuale, in corsa e in bici, di chi è iscritto a una gara.
--     Solo lettura. «Pagato» il pannello lo legge dai pagamenti, che già ha.
--  4. admin_signups_14d() (scelta 35): le iscrizioni create in ognuno degli ultimi 14 giorni (giorno in ora italiana,
--     oggi compreso). Si contano le iscrizioni di ogni gara tranne quelle chiuse dall'admin, dall'annullamento della
--     gara o scadute (offerta o pagamento non arrivato); chi annulla da solo conta comunque (si era iscritto).
--  5. Conservazione del registro attività (scelta 45): il lavoro notturno peaq_cron_retention (blocco 33) cancella
--     anche le righe di activity_log più vecchie di 24 mesi. È la stessa funzione, con una riga in più; il lavoro già
--     programmato (peaq-conservazione, ogni notte alle 02:30 UTC) la usa così com'è. Il numero di righe cancellate
--     finisce nel suo registro («system.retention», chiave activity_log). Dice anche la Privacy (sezione 7).
--
-- Compatibile con il sito pubblicato (main): colonne nuove e facoltative, funzioni nuove, nessuna funzione o permesso
-- esistente cambia forma. peaq_cron_retention restituisce una chiave in più (activity_log): nessuno la legge.
begin;

-- ── 1. Dislivello e tipo di percorso.
alter table public.events
  add column if not exists elevation_m integer check (elevation_m is null or elevation_m between 0 and 9000),
  add column if not exists terrain text check (terrain is null or terrain in ('piatto', 'ondulato', 'salita'));

-- ── 2. Posti presi e risultati, una riga per gara.
create or replace function public.admin_events_state()
returns table (event_id uuid, taken integer, has_results boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select e.id, public.peaq_taken(e.id),
      exists (select 1 from public.results x where x.event_id = e.id and x.state = 'published')
    from public.events e;
end $$;
revoke execute on function public.admin_events_state() from public, anon;
grant execute on function public.admin_events_state() to authenticated;

-- ── 3. Rating attuale degli iscritti a una gara (null se l'atleta non ha ancora quella riga).
create or replace function public.admin_event_ratings(_event_id uuid)
returns table (user_id uuid, run_rating integer, bike_rating integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select r.user_id,
      (select a.rating from public.athlete_ratings a where a.user_id = r.user_id and a.discipline = 'run'),
      (select a.rating from public.athlete_ratings a where a.user_id = r.user_id and a.discipline = 'bike')
    from public.registrations r
    where r.event_id = _event_id;
end $$;
revoke execute on function public.admin_event_ratings(uuid) from public, anon;
grant execute on function public.admin_event_ratings(uuid) to authenticated;

-- ── 4. Iscrizioni degli ultimi 14 giorni, un giorno per riga (anche con zero).
create or replace function public.admin_signups_14d()
returns table (day date, n integer)
language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'Europe/Rome')::date;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select d::date, (select count(*)::int from public.registrations r
      where (r.created_at at time zone 'Europe/Rome')::date = d::date
        and r.status not in ('cancelled_by_admin', 'cancelled_event', 'expired'))
    from generate_series(today - 13, today, interval '1 day') d
    order by 1;
end $$;
revoke execute on function public.admin_signups_14d() from public, anon;
grant execute on function public.admin_signups_14d() to authenticated;

-- ── 5. Conservazione: la funzione del blocco 33 con il registro attività di più di 24 mesi in più.
create or replace function public.peaq_cron_retention()
returns jsonb language plpgsql security definer set search_path = public as $$
declare a integer; c integer; s integer; l integer;
begin
  delete from public.athlete_reports where created_at < now() - interval '2 years';
  get diagnostics a = row_count;
  delete from public.content_reports where created_at < now() - interval '2 years';
  get diagnostics c = row_count;
  delete from public.account_suspensions where lifted_at is not null and lifted_at < now() - interval '2 years';
  get diagnostics s = row_count;
  delete from public.activity_log where created_at < now() - interval '24 months';
  get diagnostics l = row_count;
  if a + c + s + l > 0 then
    perform public.log_activity('system.retention', null, null, jsonb_build_object('athlete_reports', a, 'content_reports', c, 'suspensions', s, 'activity_log', l));
  end if;
  return jsonb_build_object('athlete_reports', a, 'content_reports', c, 'suspensions', s, 'activity_log', l);
end $$;
revoke execute on function public.peaq_cron_retention() from public, anon, authenticated;

commit;
