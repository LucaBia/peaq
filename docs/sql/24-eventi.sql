-- PEAQ Race · blocco 24 · numeri e date delle gare per la scheda Eventi (8 dicembre 2026). Nessun dato cambiato.
-- Una sola funzione nuova, di sola lettura, per le viste «lista», «calendario» e «cerca» degli Eventi (Figma C1)
-- e per le etichette della pagina della gara (Figma C2 · Sold out, Iscrizioni non ancora aperte):
--  · events_summary(): per ogni gara pubblicata, quanti posti sono presi (lo stesso conto di peaq_taken, blocco 19),
--    quanti atleti sono in lista d'attesa e, solo per le gare con iscrizione completa («register») che hanno una data,
--    quando aprono le iscrizioni per me (con l'anticipo della mia Tappa), quando aprono per tutti e quando chiudono.
-- Solo numeri e date, mai nomi. Solo per chi ha fatto l'accesso. Le date vengono dalle funzioni del blocco 19:
-- nessuna regola è riscritta qui. Non cambia nessuna funzione esistente e non scrive niente (quindi niente registro attività).
begin;

create or replace function public.events_summary()
returns table (event_id uuid, taken integer, waiting integer, opens_at timestamptz, opens_at_all timestamptz, closes_at timestamptz)
language sql stable security definer set search_path = public as $$
  select e.id,
    public.peaq_taken(e.id),
    (select count(*)::int from public.registrations r where r.event_id = e.id and r.status = 'waiting'),
    case when e.signup_mode = 'register' and not e.date_tbd then public.peaq_signup_opens(e, auth.uid()) end,
    -- Senza atleta vale la Tappa 1, cioè nessun anticipo: è la data per tutti.
    case when e.signup_mode = 'register' and not e.date_tbd then public.peaq_signup_opens(e, null) end,
    case when e.signup_mode = 'register' and not e.date_tbd then public.peaq_signup_closes(e) end
  from public.events e
  where e.status = 'published' and auth.uid() is not null;
$$;
revoke execute on function public.events_summary() from public, anon;
grant execute on function public.events_summary() to authenticated;

commit;
