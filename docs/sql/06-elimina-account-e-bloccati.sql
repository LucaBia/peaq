-- PEAQ · blocco 6 · eliminare il proprio account, elenco degli atleti bloccati
-- Solo funzioni nuove. I file dei documenti li toglie l'app prima di chiamare la funzione (Supabase non permette di
-- cancellarli da SQL); qui si cancellano le righe e l'utente. I risultati delle gare restano, senza nome.
begin;

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  -- Un admin non si cancella da solo dall'app: prima va tolto il ruolo.
  if public.has_role(uid, 'admin') then raise exception 'admin_cannot_delete'; end if;
  perform public.log_activity('account.delete', 'athlete', uid::text);
  delete from public.athlete_documents where user_id = uid;
  delete from public.notification_preferences where user_id = uid;
  delete from public.onboarding_progress where user_id = uid;
  -- Il profilo e tutto cio' che gli e' legato (rating, Tappa, segui, blocchi, iscrizioni) se ne va con l'utente.
  delete from auth.users where id = uid;
end $$;

-- Chi ho bloccato, per poterlo sbloccare.
create or replace function public.list_blocked()
returns table (user_id uuid, username text, bib_number integer)
language sql stable security definer set search_path = public as $$
  select p.user_id, p.username, p.bib_number
  from public.athlete_blocks b join public.athlete_profiles p on p.user_id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;

revoke execute on function public.delete_my_account(), public.list_blocked() from public, anon;
grant execute on function public.delete_my_account(), public.list_blocked() to authenticated;

commit;
