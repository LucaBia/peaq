-- PULIZIA della gara di prova del 9 dicembre («Prova tecnica PEAQ (da cancellare)», creata dal pannello per la prova dal
-- vivo con l'account di Giovanni e tornata in bozza). Il pannello non la elimina perché ha avuto un'iscrizione
-- (registrations → events è «on delete restrict»). Si toglie l'iscrizione annullata, poi la gara: partenze, messaggi della
-- lobby e avvisi se ne vanno con lei (on delete cascade). Il registro attività resta com'è.
-- Così com'è è una PROVA A SECCO: l'ultima riga annulla tutto. Per eseguirla davvero la riga «raise exception 'PULIZIA…»
-- diventa «raise notice». Eseguita il 9 dicembre 2026 con il sì di Giovanni.
do $$
declare
  ev constant uuid := 'a99a297a-79fb-46ad-99b2-dfbda34b28a0';
  n_reg integer; n_ev integer; n_msg integer; n_not integer;
begin
  if (select title from public.events where id = ev) is distinct from 'Prova tecnica PEAQ (da cancellare)' then raise exception 'non è la gara di prova'; end if;
  if (select status from public.events where id = ev) <> 'draft' then raise exception 'la gara di prova non è in bozza'; end if;
  if exists (select 1 from public.results where event_id = ev) then raise exception 'la gara di prova ha risultati'; end if;
  select count(*) into n_msg from public.lobby_messages where event_id = ev;
  select count(*) into n_not from public.notifications where event_id = ev;
  delete from public.registrations where event_id = ev and status like 'cancelled%';
  get diagnostics n_reg = row_count;
  if exists (select 1 from public.registrations where event_id = ev) then raise exception 'restano iscrizioni non annullate'; end if;
  delete from public.events where id = ev;
  get diagnostics n_ev = row_count;
  raise exception 'PULIZIA %', jsonb_build_object('iscrizioni_tolte', n_reg, 'gare_tolte', n_ev, 'messaggi_prima', n_msg, 'avvisi_prima', n_not,
    'messaggi_dopo', (select count(*) from public.lobby_messages where event_id = ev), 'avvisi_dopo', (select count(*) from public.notifications where event_id = ev),
    'gare_rimaste', (select count(*) from public.events), 'pilota', (select status || ' / ' || signup_open from public.events where id = '431dd231-6d5a-4d22-99e7-b68c03f0eb5f'));
end $$;
