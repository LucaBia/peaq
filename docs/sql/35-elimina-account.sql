-- PEAQ Race · blocco 35 · eliminare l'account con gare in programma (decisione di Giovanni del 9 dicembre 2026:
-- docs/06, «Confronto con Figma e accessibilità», scelta 8).
--
-- Il problema: «Elimina account» cancella l'utente e con lui, a cascata, le sue iscrizioni. I pagamenti restano, ma
-- senza atleta né iscrizione (on delete set null): lo staff non sa più a chi rimborsare, e il posto sparisce senza le
-- regole di sempre. La decisione: prima si annullano le iscrizioni, con le regole di sempre (rimborso solo nei tempi);
-- l'app lo chiede prima di eliminare.
--
-- Cosa fa (nessun dato cambiato, nessuna firma cambiata; il sito pubblicato da main non chiama queste funzioni):
--  1. peaq_delete_blocker (interna, i client non la chiamano): cosa impedisce a un atleta di eliminare l'account, o null.
--     · 'future_registrations': un'iscrizione che tiene o aspetta un posto (da pagare, confermata, check-in fatto,
--       lista d'attesa, posto offerto non ancora scaduto) in una gara non annullata e non ancora partita. Si annulla
--       dalla pagina della gara (cancel_registration o cancel_presence), con le regole di sempre;
--     · 'refund_pending': un pagamento «da rimborsare». Senza l'account lo staff non saprebbe più a chi restituirlo:
--       si elimina dopo il rimborso, quando l'admin lo segna fatto in Pagamenti. Serve perché annullare in tempo una
--       gara pagata mette il pagamento proprio in «da rimborsare»: senza questo controllo il problema resterebbe.
--  2. delete_my_account: uguale al blocco 15, con questo controllo in più all'inizio, subito dopo quello degli admin
--     (sempre rifiutati, con il loro errore, come oggi). Se l'atleta ha qualcosa in sospeso la funzione si ferma con
--     quell'errore e non cancella niente.
--  3. forget_my_documents: uguale al blocco 28, con lo stesso controllo. È il primo passo di «Elimina account» (poi
--     l'app cancella i file e chiama delete_my_account): senza, un rifiuto all'ultimo passo lascerebbe l'atleta con
--     l'account ma senza i suoi documenti.
--
-- Casi al limite, scelti con prudenza:
--  · gara già partita ma senza risultati: non blocca. Dopo il via l'iscrizione non si annulla più (cancel_registration
--    e cancel_presence rispondono 'closed'): bloccare vorrebbe dire aspettare i risultati, senza una data certa. I
--    risultati in anteprima si tolgono come prima (blocco 15), quelli pubblicati restano senza nome;
--  · gara con la data da definire: blocca, qualunque sia la data scritta (è solo indicativa); si può sempre annullare;
--  · gara ritirata dal pannello (tornata bozza) con la data nel futuro: blocca, perché posto e pagamento ci sono ancora.
--    L'atleta non la vede: l'app gli dice di scrivere a PEAQ, che può toglierlo dalla gara da Iscritti;
--  · check-in fatto prima del via: blocca fino alla partenza (l'atleta è alla gara e non può annullare da solo);
--  · posto offerto dalla lista d'attesa e già scaduto: non blocca (il posto passa al successivo). Senza scadenza conta;
--  · pagamento «da pagare» di una gara già corsa: non blocca, per il sistema non è arrivato niente da restituire.
-- L'ora è quella della gara (events.starts_at), la stessa con cui cancel_registration e cancel_presence decidono se si
-- può ancora annullare. Il rifiuto non cambia niente, quindi non scrive nel registro attività.
-- Tutto o niente.
begin;

-- ── 1. Cosa impedisce di eliminare l'account.
create or replace function public.peaq_delete_blocker(_user_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when exists (
      select 1 from public.registrations r join public.events e on e.id = r.event_id
      where r.user_id = _user_id
        and (r.status in ('pending_payment','confirmed','checked_in','waiting')
             or (r.status = 'offered' and (r.offered_until is null or r.offered_until > now())))
        and e.status <> 'cancelled'
        and (e.date_tbd or e.starts_at > now())
    ) then 'future_registrations'
    when exists (select 1 from public.payments p where p.user_id = _user_id and p.status = 'to_refund') then 'refund_pending'
  end;
$$;
revoke execute on function public.peaq_delete_blocker(uuid) from public, anon, authenticated;

-- ── 2. Elimina account: uguale al blocco 15, più il controllo.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); blocker text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  -- Un admin non si cancella da solo dall'app: prima va tolto il ruolo.
  if public.has_role(uid, 'admin') then raise exception 'admin_cannot_delete'; end if;
  -- Prima si annullano le iscrizioni alle gare in programma e si aspetta il rimborso in sospeso (blocco 35).
  blocker := public.peaq_delete_blocker(uid);
  if blocker is not null then raise exception '%', blocker; end if;
  perform public.log_activity('account.delete', 'athlete', uid::text);
  delete from public.athlete_documents where user_id = uid;
  delete from public.notification_preferences where user_id = uid;
  delete from public.onboarding_progress where user_id = uid;
  -- I risultati pubblicati restano senza nome; quelli in anteprima no, perché la gara non è ancora chiusa.
  delete from public.results where user_id = uid and state = 'preview';
  -- Un numero da 1 a 100 torna libero; le gare che aveva creato da admin restano, senza autore.
  update public.reserved_numbers set status = 'free', user_id = null, updated_at = now() where user_id = uid;
  update public.events set created_by = null where created_by = uid;
  -- Il profilo e tutto ciò che gli è legato (rating, Tappa, segui, blocchi, iscrizioni) se ne va con l'utente.
  delete from auth.users where id = uid;
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ── 3. Primo passo di «Elimina account»: uguale al blocco 28, più lo stesso controllo.
create or replace function public.forget_my_documents()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); n integer; m integer; blocker text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if public.has_role(uid, 'admin') then raise exception 'admin_cannot_delete'; end if;
  -- Come delete_my_account (blocco 35): se l'account non si può eliminare, i documenti restano.
  blocker := public.peaq_delete_blocker(uid);
  if blocker is not null then raise exception '%', blocker; end if;
  delete from public.membership_requests where user_id = uid;
  get diagnostics m = row_count;
  delete from public.athlete_documents where user_id = uid;
  get diagnostics n = row_count;
  if n > 0 or m > 0 then perform public.log_activity('document.forget', 'athlete', uid::text, jsonb_build_object('rows', n, 'membership_requests', m)); end if;
end $$;
revoke execute on function public.forget_my_documents() from public, anon;
grant execute on function public.forget_my_documents() to authenticated;

commit;
