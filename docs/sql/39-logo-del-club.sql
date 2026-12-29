-- PEAQ Race · blocco 39 · logo del club (decisione di Giovanni del 9 dicembre 2026: docs/08, voce 22).
--
-- Cosa fa: il capitano o il vice di un club possono caricare un logo (JPG, PNG o WebP, fino a 1 MB). L'app lo mostra al
-- posto dello stemma con le iniziali, ovunque c'è lo stemma. Un admin può toglierlo dalla pagina del club nel pannello.
--
--  1. colonna `clubs.logo_path` (vuota = stemma con le iniziali): il percorso del file nella cartella `club-logos`;
--  2. cartella di storage `club-logos`: leggibile da tutti (sono immagini di club pubblici), con scrittura solo per il
--     capitano e il vice di quel club (il file sta in una cartella col numero del club) e cancellazione anche per gli admin;
--     solo JPG, PNG, WebP, massimo 1 MB (lo controlla lo storage, non solo l'app);
--  3. `set_club_logo(_club_id, _path)`: capitano o vice salvano il logo (`null` lo toglie). Controlla che il file sia
--     davvero in quella cartella; scrive nel registro attività;
--  4. `club_logos()`: l'elenco dei club attivi con un logo (club_id, logo_path), leggibile anche senza accesso (serve alla
--     pagina web pubblica del club). Così le funzioni esistenti dei club non cambiano forma;
--  5. `admin_remove_club_logo(_club_id, _reason)`: un admin toglie il logo, con un motivo; registro attività.
--
-- Compatibilità con il sito pubblicato (main): nessuna funzione, colonna o permesso esistente cambia; si aggiungono solo
-- una colonna facoltativa, una cartella e tre funzioni nuove. Il codice vecchio non le chiama.
-- Tutto o niente: se qualcosa non va, non resta niente a metà.
begin;

-- ── 1. La colonna.
alter table public.clubs add column if not exists logo_path text;
alter table public.clubs drop constraint if exists clubs_logo_path_check;
alter table public.clubs add constraint clubs_logo_path_check check (logo_path is null or char_length(logo_path) <= 200);

-- ── 2. La cartella dei file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('club-logos', 'club-logos', true, 1048576, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

-- Chi può scrivere: capitano o vice del club il cui numero è nella prima cartella del percorso.
create or replace function public.peaq_can_edit_club_logo(_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.club_members m
    where m.user_id = auth.uid() and m.role in ('captain', 'vice') and m.club_id::text = split_part(_path, '/', 1)
  );
$$;
revoke execute on function public.peaq_can_edit_club_logo(text) from public, anon;
grant execute on function public.peaq_can_edit_club_logo(text) to authenticated;

drop policy if exists "Club staff upload logos" on storage.objects;
create policy "Club staff upload logos" on storage.objects for insert to authenticated
  with check (bucket_id = 'club-logos' and public.peaq_can_edit_club_logo(name));
drop policy if exists "Club staff delete logos" on storage.objects;
create policy "Club staff delete logos" on storage.objects for delete to authenticated
  using (bucket_id = 'club-logos' and (public.peaq_can_edit_club_logo(name) or public.has_role(auth.uid(), 'admin')));

-- ── 3. Salvare il logo.
create or replace function public.set_club_logo(_club_id uuid, _path text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c public.clubs%rowtype; p text := nullif(btrim(coalesce(_path, '')), '');
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into c from public.clubs where id = _club_id and status = 'active';
  if c.id is null then raise exception 'club_not_found'; end if;
  if coalesce(public.peaq_club_role(_club_id, uid), '') not in ('captain', 'vice') then raise exception 'forbidden'; end if;
  if p is not null then
    if p !~ ('^' || _club_id::text || '/[A-Za-z0-9_-]{1,60}\.(jpg|png|webp)$') then raise exception 'invalid_logo'; end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'club-logos' and o.name = p) then raise exception 'logo_not_found'; end if;
  end if;
  if c.logo_path is not distinct from p then return; end if;
  update public.clubs set logo_path = p, updated_at = now() where id = _club_id;
  perform public.log_activity(case when p is null then 'club.logo_remove' else 'club.logo_set' end, 'club', _club_id::text,
    jsonb_build_object('name', c.name, 'path', p, 'before', c.logo_path));
end $$;
revoke execute on function public.set_club_logo(uuid, text) from public, anon;
grant execute on function public.set_club_logo(uuid, text) to authenticated;

-- ── 4. Chi ha un logo (anche senza accesso: la pagina web pubblica del club).
create or replace function public.club_logos()
returns table (club_id uuid, logo_path text)
language sql stable security definer set search_path = public as $$
  select c.id, c.logo_path from public.clubs c where c.status = 'active' and c.logo_path is not null;
$$;
revoke execute on function public.club_logos() from public;
grant execute on function public.club_logos() to anon, authenticated;

-- ── 5. L'admin toglie un logo.
create or replace function public.admin_remove_club_logo(_club_id uuid, _reason text)
returns void language plpgsql security definer set search_path = public as $$
declare c public.clubs%rowtype; why text := btrim(coalesce(_reason, ''));
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if char_length(why) not between 3 and 300 then raise exception 'reason_required'; end if;
  select * into c from public.clubs where id = _club_id;
  if c.id is null then raise exception 'not_found'; end if;
  if c.logo_path is null then return; end if;
  update public.clubs set logo_path = null, updated_at = now() where id = _club_id;
  perform public.log_activity('club.logo_remove', 'club', _club_id::text, jsonb_build_object('name', c.name, 'before', c.logo_path, 'reason', why, 'by_admin', true));
end $$;
revoke execute on function public.admin_remove_club_logo(uuid, text) from public, anon;
grant execute on function public.admin_remove_club_logo(uuid, text) to authenticated;

commit;
