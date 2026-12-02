-- PEAQ Race · blocco 16 · correzione al blocco 15 (2 dicembre 2026), trovata dalla rilettura finale.
-- Il blocco 15 impedisce di cancellare dall'app il file di un documento già controllato dall'admin. Ma per eliminare
-- l'account l'app cancella prima i file (solo lo Storage può farlo) e poi chiama delete_my_account: con un documento
-- approvato, rifiutato o scaduto il file restava e l'account non si poteva più eliminare.
--  1. forget_my_documents: l'atleta toglie le righe dei propri documenti (si chiama solo dentro «Elimina account»,
--     prima dei file); senza riga il file si può cancellare. Gli admin no, come per delete_my_account. Scrive nel registro;
--  2. results: ognuno legge i propri risultati solo quando sono pubblicati (non l'anteprima dell'admin).
-- Nessun dato cambiato.
begin;

create or replace function public.forget_my_documents()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); n integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if public.has_role(uid, 'admin') then raise exception 'admin_cannot_delete'; end if;
  delete from public.athlete_documents where user_id = uid;
  get diagnostics n = row_count;
  if n > 0 then perform public.log_activity('document.forget', 'athlete', uid::text, jsonb_build_object('rows', n)); end if;
end $$;
revoke execute on function public.forget_my_documents() from public, anon;
grant execute on function public.forget_my_documents() to authenticated;

drop policy "Own results read" on public.results;
create policy "Own results read" on public.results for select to authenticated
  using ((user_id = auth.uid() and state = 'published') or public.has_role(auth.uid(),'admin'));

commit;
