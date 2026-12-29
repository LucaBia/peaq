-- PEAQ Race · blocco 46 · km a settimana degli iscritti a una gara (decisione di Giovanni del 9 dicembre).
-- Prova: docs/sql/prove/46-prova-a-secco.sql.
--
--  1. admin_event_weekly(_event_id): per ogni iscritto a una gara, la fascia di km a settimana che ha scelto alla
--     registrazione con «Non lo so» (1–4, per corsa e per bici; null se ha dichiarato un tempo o ha saltato la domanda).
--     Serve al pannello › Iscritti e al file dei pettorali: chi non ha un tempo dichiarato si mette nella fascia giusta
--     guardando quanto corre. Solo lettura, solo admin, come admin_event_ratings (blocco 40).
--
-- Compatibile con il sito pubblicato (main): una funzione nuova, niente che esiste cambia.
begin;

create or replace function public.admin_event_weekly(_event_id uuid)
returns table (user_id uuid, run_weekly_band smallint, bike_weekly_band smallint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select r.user_id, p.run_weekly_band, p.bike_weekly_band
    from public.registrations r
    left join public.athlete_performance p on p.user_id = r.user_id
    where r.event_id = _event_id;
end $$;
revoke execute on function public.admin_event_weekly(uuid) from public, anon;
grant execute on function public.admin_event_weekly(uuid) to authenticated;

commit;
