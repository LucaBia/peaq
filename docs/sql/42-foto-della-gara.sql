-- PEAQ Race · blocco 42 · «Foto della gara» (decisione di Giovanni del 9 dicembre 2026: docs/08, voce 23, da fare prima
-- della gara pilota). In Figma (E1) il risultato della gara ha la scheda «Foto della gara · 48 foto · 6 con te».
-- Prima versione prudente: le foto le carica solo un admin dal pannello, scrive a mano i pettorali che si vedono in ogni
-- foto, e gli atleti della gara le vedono nell'app, prima quelle in cui ci sono loro.
--
-- Cosa fa (solo cose nuove: nessuna tabella, funzione o permesso esistente cambia; il sito pubblicato da `main` non le
-- conosce e continua come prima. L'app nuova, finché questo blocco non è eseguito, non mostra la scheda):
--  1. tabella race_photos: gara, percorso nello storage, chi l'ha caricata, quando, pettorali taggati (array di interi).
--     I client non la scrivono (solo gli admin la leggono): passa tutto dalle funzioni, che scrivono nel registro attività;
--  2. cartella (bucket) race-photos, PRIVATA, solo JPG e WebP, al massimo 5 MB a foto. Caricano e cancellano solo gli admin.
--     Leggono (con un link che dura poco) gli admin e gli atleti che hanno fatto l'accesso e, per quella gara, hanno un
--     risultato pubblicato o un'iscrizione confermata (confermata, check-in, arrivato, ritirato). I file stanno in una
--     sottocartella con l'id della gara;
--  3. can_see_race_photos(gara): chi può vedere le foto di una gara (usata dalle regole della cartella e dall'elenco);
--  4. list_race_photos(gara): l'elenco delle foto, prima quelle «con te» (il tuo pettorale è taggato). Ogni riga dice
--     solo se è «con te»; i pettorali taggati li vede solo un admin. Chi non può vedere la gara riceve un elenco vuoto;
--  5. add_race_photo(gara, percorso), tag_race_photo(foto, pettorali), delete_race_photo(foto): solo admin; ognuna scrive
--     nel registro (photo.upload, photo.tag, photo.delete). delete_race_photo restituisce il percorso, perché il file lo
--     toglie poi il pannello dalla cartella;
--  6. CONSENSO (decisione del 2 dicembre: casella chiesta alla conferma della gara, mai già spuntata, salvata in
--     athlete_settings.photo_consent): chi non ha dato il consenso NON si può taggare. tag_race_photo ignora il suo
--     pettorale e lo dice nel risultato («no_consent»). Ignora anche i pettorali che non sono di nessuno («unknown»):
--     non si può sapere se chi lo riceverà dopo darebbe il consenso. Se un atleta toglie il consenso dopo, il tag
--     resta nel database ma l'elenco non lo conta più «con te» (il consenso si controlla a ogni lettura).
-- Non toccato: l'eliminazione dell'account (chi carica resta senza nome: on delete set null). Se una gara bozza con foto
-- viene cancellata, le righe vanno via con lei ma i file in cartella restano (toglierli dal pannello prima).
-- Si riesegue senza danni (if not exists / create or replace). Tutto o niente.
begin;

-- ── 1. Tabella
create table if not exists public.race_photos (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  storage_path text not null unique check (char_length(storage_path) between 3 and 300),
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  bibs integer[] not null default '{}'::integer[] check (cardinality(bibs) <= 30)
);
create index if not exists race_photos_event_idx on public.race_photos (event_id, created_at);
alter table public.race_photos enable row level security;
revoke all on table public.race_photos from public, anon, authenticated;
grant select on table public.race_photos to authenticated;
drop policy if exists "Admins read race photos" on public.race_photos;
create policy "Admins read race photos" on public.race_photos for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

-- ── 3. Chi può vedere le foto di una gara (prima delle regole della cartella, che la usano)
create or replace function public.can_see_race_photos(_event_id uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return false; end if;
  if public.has_role(uid, 'admin') then return true; end if;
  if not exists (select 1 from public.events where id = _event_id and status = 'published') then return false; end if;
  return exists (select 1 from public.results x where x.event_id = _event_id and x.user_id = uid and x.state = 'published')
      or exists (select 1 from public.registrations g where g.event_id = _event_id and g.user_id = uid
                 and g.status in ('confirmed', 'checked_in', 'finished', 'dnf'));
end $$;
revoke execute on function public.can_see_race_photos(uuid) from public, anon;
grant execute on function public.can_see_race_photos(uuid) to authenticated;

-- ── 2. Cartella privata e sue regole
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('race-photos', 'race-photos', false, 5242880, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists "Admins upload race photos" on storage.objects;
create policy "Admins upload race photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'race-photos' and public.has_role(auth.uid(), 'admin'));
drop policy if exists "Admins delete race photos" on storage.objects;
create policy "Admins delete race photos" on storage.objects for delete to authenticated
  using (bucket_id = 'race-photos' and public.has_role(auth.uid(), 'admin'));
drop policy if exists "Athletes of the race read race photos" on storage.objects;
create policy "Athletes of the race read race photos" on storage.objects for select to authenticated
  using (bucket_id = 'race-photos' and exists (
    select 1 from public.race_photos p where p.storage_path = name and public.can_see_race_photos(p.event_id)));

-- ── 4. L'elenco delle foto di una gara
create or replace function public.list_race_photos(_event_id uuid)
returns table (id uuid, storage_path text, created_at timestamptz, mine boolean, bibs integer[])
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); adm boolean; mybib integer; ok boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not public.can_see_race_photos(_event_id) then return; end if;
  adm := public.has_role(uid, 'admin');
  select a.bib_number into mybib from public.athlete_profiles a where a.user_id = uid;
  ok := coalesce((select s.photo_consent from public.athlete_settings s where s.user_id = uid), false);
  return query
    select p.id, p.storage_path, p.created_at,
           (ok and mybib is not null and mybib = any(p.bibs)),
           case when adm then p.bibs end
    from public.race_photos p
    where p.event_id = _event_id
    order by (ok and mybib is not null and mybib = any(p.bibs)) desc, p.created_at, p.id;
end $$;
revoke execute on function public.list_race_photos(uuid) from public, anon;
grant execute on function public.list_race_photos(uuid) to authenticated;

-- ── 5. Le tre azioni dell'admin
create or replace function public.add_race_photo(_event_id uuid, _path text)
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.events where id = _event_id) then raise exception 'not_found'; end if;
  if _path is null or left(_path, char_length(_event_id::text) + 1) <> _event_id::text || '/' then raise exception 'invalid_path'; end if;
  insert into public.race_photos (event_id, storage_path, uploaded_by) values (_event_id, _path, auth.uid()) returning id into pid;
  perform public.log_activity('photo.upload', 'event', _event_id::text, jsonb_build_object('photo', pid, 'path', _path));
  return pid;
end $$;
revoke execute on function public.add_race_photo(uuid, text) from public, anon;
grant execute on function public.add_race_photo(uuid, text) to authenticated;

create or replace function public.tag_race_photo(_photo_id uuid, _bibs integer[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare ev uuid; wanted integer[]; ok integer[]; noc integer[]; unk integer[];
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  select event_id into ev from public.race_photos where id = _photo_id for update;
  if ev is null then raise exception 'not_found'; end if;
  select coalesce(array_agg(distinct n order by n), '{}') into wanted from unnest(coalesce(_bibs, '{}')) n where n between 1 and 9999;
  if cardinality(wanted) > 30 then raise exception 'too_many'; end if;
  select coalesce(array_agg(n order by n), '{}') into ok from unnest(wanted) n
    where exists (select 1 from public.athlete_profiles a join public.athlete_settings s on s.user_id = a.user_id
                  where a.bib_number = n and coalesce(s.photo_consent, false));
  select coalesce(array_agg(n order by n), '{}') into noc from unnest(wanted) n
    where exists (select 1 from public.athlete_profiles a where a.bib_number = n)
      and not (n = any(ok));
  select coalesce(array_agg(n order by n), '{}') into unk from unnest(wanted) n
    where not exists (select 1 from public.athlete_profiles a where a.bib_number = n);
  update public.race_photos set bibs = ok where id = _photo_id;
  perform public.log_activity('photo.tag', 'event', ev::text, jsonb_build_object('photo', _photo_id, 'saved', ok, 'no_consent', noc, 'unknown', unk));
  return jsonb_build_object('saved', to_jsonb(ok), 'no_consent', to_jsonb(noc), 'unknown', to_jsonb(unk));
end $$;
revoke execute on function public.tag_race_photo(uuid, integer[]) from public, anon;
grant execute on function public.tag_race_photo(uuid, integer[]) to authenticated;

create or replace function public.delete_race_photo(_photo_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare ev uuid; p text;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  delete from public.race_photos where id = _photo_id returning event_id, storage_path into ev, p;
  if ev is null then raise exception 'not_found'; end if;
  perform public.log_activity('photo.delete', 'event', ev::text, jsonb_build_object('photo', _photo_id, 'path', p));
  return p;
end $$;
revoke execute on function public.delete_race_photo(uuid) from public, anon;
grant execute on function public.delete_race_photo(uuid) to authenticated;

commit;
