-- PEAQ Race · blocco 9: un admin cambia il pettorale di un atleta.
-- Solo una funzione, nessuna tabella nuova. L'atleta continua a non poterlo cambiare da solo (claim_bib vale una volta).
-- L'admin può dare qualsiasi numero libero da 1 a 9999, compresi quelli da 1 a 100 (deciso da Giovanni il 29 novembre 2026).
begin;

create or replace function public.admin_set_bib(_user_id uuid, _number integer)
returns integer language plpgsql security definer set search_path = public as $$
declare had integer;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if _number is null or _number < 1 or _number > 9999 then raise exception 'invalid'; end if;
  select bib_number into had from public.athlete_profiles where user_id = _user_id for update;
  if not found then raise exception 'not_found'; end if;
  if had is not distinct from _number then return _number; end if;
  begin
    update public.athlete_profiles set bib_number = _number, updated_at = now() where user_id = _user_id;
  exception when unique_violation then raise exception 'taken';
  end;
  -- I numeri da 1 a 100 hanno il loro elenco: si segna a chi è andato quello nuovo e si libera quello vecchio.
  if had between 1 and 100 then
    update public.reserved_numbers set status = 'free', user_id = null, updated_at = now() where number = had;
  end if;
  if _number <= 100 then
    insert into public.reserved_numbers (number, status, user_id) values (_number, 'given', _user_id)
    on conflict (number) do update set status = 'given', user_id = excluded.user_id, updated_at = now();
  end if;
  perform public.log_activity('admin.set_bib', 'athlete', _user_id::text, jsonb_build_object('before', had, 'after', _number));
  return _number;
end $$;

revoke execute on function public.admin_set_bib(uuid, integer) from public, anon;
grant execute on function public.admin_set_bib(uuid, integer) to authenticated;

commit;
