-- PEAQ Race · blocco 28 · tessera PEAQ dall'app, un certificato medico per sport, due interruttori delle notifiche.
-- Cosa fa:
--  1. Notifiche (Figma B4.6): «Messaggi in chat» e «Post e richieste del club», spenti finché l'atleta non li accende,
--     come i quattro del blocco 23. Le notifiche vere non esistono ancora: l'app lo dice.
--  2. Certificati (docs/01: «due certificati medici possibili, atletica e ciclismo»; Figma C3): ogni certificato dice
--     per quale sport vale (run = atletica leggera, bike = ciclismo). Quelli già caricati restano senza sport e l'app li
--     tratta come atletica (fino al 25 novembre la v1 era solo corsa).
--  3. Tessera PEAQ (Figma «N · B4 – Tessera PEAQ»): l'atleta chiede la tessera dall'app con i dati che servono per
--     intestarla (nome e cognome, data e luogo di nascita, codice fiscale, residenza) e due consensi. La richiesta resta
--     «received» finché un admin la segna «done» (con il numero di tessera: nasce un documento «membership_card» approvato
--     con ente «PEAQ», che l'app mostra come tessera valida) oppure «rejected» (con il motivo).
--     L'ente sportivo non è ancora deciso: il database non lo nomina. Niente pagamenti in questo blocco.
--     Dati personali come quelli di athlete_details: li legge solo il proprietario (e l'admin tramite funzione), si
--     scrivono solo con funzioni, il registro attività segna l'azione ma mai il contenuto. «Elimina account» li cancella.
-- Non cambia la firma di nessuna funzione esistente; il sito pubblicato da main continua a funzionare. Tutto o niente.
begin;

-- ── 1. Notifiche: due interruttori in più.
alter table public.notification_preferences
  add column chat_messages boolean not null default false,
  add column club_posts boolean not null default false;

-- ── 2. Certificato medico per sport. Solo i certificati hanno uno sport; la tessera vale per tutti e due.
alter table public.athlete_documents
  add column sport text check (sport in ('run', 'bike')),
  add constraint athlete_documents_sport_only_medical check (sport is null or doc_type = 'medical_certificate');

-- L'ente «PEAQ» si aggiunge all'elenco chiuso degli enti, senza togliere quelli che ci sono (metodo dei blocchi 23 e 25).
do $$
declare def text;
begin
  select pg_get_constraintdef(c.oid) into def from pg_constraint c
  where c.conrelid = 'public.athlete_documents'::regclass and c.conname = 'athlete_documents_organization_check';
  if def is null or position('ARRAY[' in def) = 0 then raise exception 'athlete_documents_organization_check_not_found'; end if;
  if position('''PEAQ''' in def) = 0 then
    alter table public.athlete_documents drop constraint athlete_documents_organization_check;
    execute 'alter table public.athlete_documents add constraint athlete_documents_organization_check ' || replace(def, 'ARRAY[', 'ARRAY[''PEAQ''::text, ');
  end if;
end $$;

-- Una tessera «PEAQ» la crea solo l'admin (funzione più sotto): l'atleta non può caricarne una da solo.
-- Stessa regola di setup/supabase-schema.sql, più l'ultima riga.
alter policy "Athletes add pending documents" on public.athlete_documents
  with check (user_id = auth.uid() and status = 'pending' and reviewed_by is null and reviewed_at is null
    and (storage_path is null or storage_path like auth.uid()::text || '/%')
    and organization is distinct from 'PEAQ');

-- ── 3. Richieste della tessera PEAQ.
create table public.membership_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.athlete_profiles(user_id) on delete cascade,
  full_name text not null check (char_length(full_name) between 3 and 120),
  date_of_birth date not null,
  birth_place text not null check (char_length(birth_place) between 2 and 80),
  tax_code text not null check (tax_code ~ '^[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$'),
  address text not null check (char_length(address) between 5 and 200),
  -- I due consensi di Figma (statuto e regolamento dell'ente; informativa privacy), con il momento in cui sono stati dati.
  terms_consent_at timestamptz not null,
  privacy_consent_at timestamptz not null,
  status text not null default 'received' check (status in ('received', 'done', 'rejected')),
  card_number text check (char_length(card_number) <= 40),
  document_id uuid references public.athlete_documents(id) on delete set null,
  reject_reason text check (char_length(reject_reason) <= 300),
  handled_by uuid,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'done') = (card_number is not null)),
  check ((status = 'rejected') = (reject_reason is not null))
);
-- Una sola richiesta aperta per atleta.
create unique index membership_requests_one_open on public.membership_requests (user_id) where status = 'received';
create index membership_requests_status_idx on public.membership_requests (status, created_at desc);

revoke all on public.membership_requests from anon, authenticated;
grant select on public.membership_requests to authenticated;
grant all on public.membership_requests to service_role;
alter table public.membership_requests enable row level security;
create policy "Own membership requests read" on public.membership_requests for select to authenticated using (user_id = auth.uid());

-- L'atleta chiede la tessera. La data di nascita viene dai suoi dati personali (Figma: «Dal profilo»).
-- Errori: not_authenticated, profile_missing, consent_required, dob_missing, invalid_name, invalid_place,
-- invalid_tax_code, invalid_address, already_requested (una richiesta aperta c'è già), already_active (ha già una
-- tessera PEAQ valida per più di 30 giorni).
create or replace function public.request_membership(_full_name text, _birth_place text, _tax_code text, _address text, _terms boolean, _privacy boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); dob date; rid uuid;
  n text := btrim(regexp_replace(coalesce(_full_name, ''), '\s+', ' ', 'g'));
  pl text := btrim(regexp_replace(coalesce(_birth_place, ''), '\s+', ' ', 'g'));
  cf text := upper(regexp_replace(coalesce(_tax_code, ''), '\s', '', 'g'));
  ad text := btrim(regexp_replace(coalesce(_address, ''), '\s+', ' ', 'g'));
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid) then raise exception 'profile_missing'; end if;
  if not coalesce(_terms, false) or not coalesce(_privacy, false) then raise exception 'consent_required'; end if;
  select date_of_birth into dob from public.athlete_private where user_id = uid;
  if dob is null then raise exception 'dob_missing'; end if;
  if char_length(n) not between 3 and 120 then raise exception 'invalid_name'; end if;
  if char_length(pl) not between 2 and 80 then raise exception 'invalid_place'; end if;
  if cf !~ '^[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$' then raise exception 'invalid_tax_code'; end if;
  if char_length(ad) not between 5 and 200 then raise exception 'invalid_address'; end if;
  perform pg_advisory_xact_lock(hashtextextended('membership_request:' || uid::text, 0));
  if exists (select 1 from public.membership_requests where user_id = uid and status = 'received') then raise exception 'already_requested'; end if;
  if exists (select 1 from public.athlete_documents where user_id = uid and doc_type = 'membership_card' and organization = 'PEAQ'
      and status = 'approved' and expires_on >= current_date + 30) then raise exception 'already_active'; end if;
  insert into public.membership_requests (user_id, full_name, date_of_birth, birth_place, tax_code, address, terms_consent_at, privacy_consent_at)
  values (uid, n, dob, pl, cf, ad, now(), now()) returning id into rid;
  -- Nel registro solo l'azione, mai i dati.
  perform public.log_activity('membership.request', 'athlete', uid::text);
  return rid;
end $$;
revoke execute on function public.request_membership(text, text, text, text, boolean, boolean) from public, anon;
grant execute on function public.request_membership(text, text, text, text, boolean, boolean) to authenticated;

-- L'atleta ritira la richiesta ancora aperta: la riga e i suoi dati se ne vanno. Errore: not_found.
create or replace function public.withdraw_membership_request()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  delete from public.membership_requests where user_id = uid and status = 'received';
  if not found then raise exception 'not_found'; end if;
  perform public.log_activity('membership.withdraw', 'athlete', uid::text);
end $$;
revoke execute on function public.withdraw_membership_request() from public, anon;
grant execute on function public.withdraw_membership_request() to authenticated;

-- Pannello › Documenti: le richieste, prima quelle aperte (le più vecchie in cima), poi le altre dalla più recente.
create or replace function public.admin_list_membership_requests(_status text default null)
returns table (id uuid, user_id uuid, username text, email text, full_name text, date_of_birth date, birth_place text, tax_code text,
  address text, status text, card_number text, reject_reason text, created_at timestamptz, handled_at timestamptz, handled_by_username text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select r.id, r.user_id, p.username, u.email::text, r.full_name, r.date_of_birth, r.birth_place, r.tax_code, r.address, r.status,
      r.card_number, r.reject_reason, r.created_at, r.handled_at, h.username
    from public.membership_requests r
    left join public.athlete_profiles p on p.user_id = r.user_id
    left join auth.users u on u.id = r.user_id
    left join public.athlete_profiles h on h.user_id = r.handled_by
    where _status is null or r.status = _status
    order by (r.status = 'received') desc,
      case when r.status = 'received' then r.created_at end asc,
      coalesce(r.handled_at, r.created_at) desc
    limit 300;
end $$;
revoke execute on function public.admin_list_membership_requests(text) from public, anon;
grant execute on function public.admin_list_membership_requests(text) to authenticated;

-- L'admin chiude una richiesta aperta.
--  «done»: serve il numero di tessera; la scadenza, se manca, è tra un anno. Nasce il documento approvato (ente PEAQ).
--  «rejected»: serve il motivo, che l'atleta legge nell'app.
-- Errori: forbidden, invalid_status, not_found, not_pending, invalid_card_number, invalid_expiry, invalid_reason.
create or replace function public.admin_handle_membership_request(_id uuid, _status text, _card_number text default null, _expires_on date default null, _reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare r public.membership_requests%rowtype; c text := nullif(btrim(coalesce(_card_number, '')), ''); why text := nullif(btrim(coalesce(_reason, '')), '');
  exp date := coalesce(_expires_on, (current_date + interval '1 year')::date); doc uuid;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if _status not in ('done', 'rejected') then raise exception 'invalid_status'; end if;
  select * into r from public.membership_requests where id = _id for update;
  if not found then raise exception 'not_found'; end if;
  if r.status <> 'received' then raise exception 'not_pending'; end if;
  if _status = 'done' then
    if c is null or char_length(c) > 40 then raise exception 'invalid_card_number'; end if;
    if exp <= current_date then raise exception 'invalid_expiry'; end if;
    insert into public.athlete_documents (user_id, doc_type, organization, card_number, expires_on, status, reviewed_by, reviewed_at, consent_at)
    values (r.user_id, 'membership_card', 'PEAQ', c, exp, 'approved', auth.uid(), now(), r.privacy_consent_at) returning id into doc;
    update public.membership_requests set status = 'done', card_number = c, document_id = doc, handled_by = auth.uid(), handled_at = now(), updated_at = now()
    where id = _id;
  else
    if why is null or char_length(why) > 300 then raise exception 'invalid_reason'; end if;
    update public.membership_requests set status = 'rejected', reject_reason = why, handled_by = auth.uid(), handled_at = now(), updated_at = now()
    where id = _id;
  end if;
  perform public.log_activity(case when _status = 'done' then 'membership.done' else 'membership.rejected' end, 'athlete', r.user_id::text);
end $$;
revoke execute on function public.admin_handle_membership_request(uuid, text, text, date, text) from public, anon;
grant execute on function public.admin_handle_membership_request(uuid, text, text, date, text) to authenticated;

-- «Elimina account»: forget_my_documents (blocco 16, stessa firma) toglie anche le richieste della tessera.
-- delete_my_account le toglierebbe comunque con il profilo (on delete cascade): qui spariscono già al primo passo.
create or replace function public.forget_my_documents()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); n integer; m integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if public.has_role(uid, 'admin') then raise exception 'admin_cannot_delete'; end if;
  delete from public.membership_requests where user_id = uid;
  get diagnostics m = row_count;
  delete from public.athlete_documents where user_id = uid;
  get diagnostics n = row_count;
  if n > 0 or m > 0 then perform public.log_activity('document.forget', 'athlete', uid::text, jsonb_build_object('rows', n, 'membership_requests', m)); end if;
end $$;
revoke execute on function public.forget_my_documents() from public, anon;
grant execute on function public.forget_my_documents() to authenticated;

commit;
