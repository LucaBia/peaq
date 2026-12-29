-- PEAQ Race · blocco 51 · telefoni per le notifiche push (preparato il 9 dicembre 2026 per l'app iPhone con Capacitor).
-- Prova: docs/sql/prove/51-prova-a-secco.sql.
--
-- Per mandare una notifica sul telefono serve sapere a quale telefono: Apple dà a ogni app installata un «token», e
-- l'app lo consegna qui dopo che l'atleta ha detto sì alle notifiche. Questo blocco aggiunge solo il posto dove
-- tenerlo e le due funzioni per scriverlo e toglierlo. Non manda niente: l'invio (una funzione sul server con la
-- chiave di Apple, che legge `notifications`, `notification_preferences` e questa tabella) è il passo successivo.
-- Il sito pubblicato e l'app di oggi non chiamano queste funzioni: finché l'app per iPhone non esiste non cambia niente.
--
--  A. Tabella nuova public.push_devices: il token (unico), di chi è, la piattaforma («ios», «android»), la lingua
--     dell'app su quel telefono, quando è stato registrato e visto l'ultima volta. RLS accesa, nessuna regola e nessun
--     permesso ai client: si scrive solo dalle funzioni qui sotto e si legge solo dal server (service_role). Sparisce
--     da sola con l'account (on delete cascade).
--  B. register_push_device(token, piattaforma, lingua): la chiama l'app a ogni avvio dopo il sì alle notifiche.
--     Se il token c'è già aggiorna «visto l'ultima volta»; se era di un altro account (telefono passato di mano, o
--     cambio di account sullo stesso telefono) passa a chi lo registra adesso, così le notifiche non arrivano più
--     alla persona sbagliata. Al massimo 10 telefoni per atleta: oltre, esce il più vecchio.
--     Errori: not_authenticated, invalid_token (meno di 32 caratteri, più di 4096, o con spazi), invalid_platform.
--     Scrive nel registro attività («push.register») solo quando il telefono è nuovo o cambia account, mai il token.
--  C. unregister_push_device(token): la chiama l'app all'uscita dall'account. Toglie solo un token proprio; risponde
--     true se c'era. Registro attività: «push.unregister».
--
-- Da sapere: il token è un dato personale (identifica un telefono): va nominato nella Privacy prima di pubblicare
-- l'app. Un token che Apple rifiuta (app disinstallata) lo cancella chi manda le notifiche, con service_role.
--
-- Si può rieseguire. Tutto o niente.
begin;

-- ══ A. La tabella.
create table if not exists public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique check (char_length(token) between 32 and 4096 and token !~ '\s'),
  platform text not null check (platform in ('ios', 'android')),
  locale text check (locale in ('it', 'en')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists push_devices_user_idx on public.push_devices (user_id, last_seen_at desc);
comment on table public.push_devices is 'Telefoni registrati per le notifiche push (blocco 51). Si scrive solo da register_push_device e unregister_push_device; si legge solo dal server';
comment on column public.push_devices.token is 'il token dato da Apple (o Google) a questa installazione dell''app: dato personale, mai nel registro attività';
alter table public.push_devices enable row level security;
revoke all on table public.push_devices from public, anon, authenticated;
grant all on table public.push_devices to service_role;

-- ══ B. Registra (o rinfresca) il telefono di chi ha fatto l'accesso.
create or replace function public.register_push_device(_token text, _platform text default 'ios', _locale text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); tk text := btrim(coalesce(_token, '')); pf text := lower(btrim(coalesce(_platform, '')));
  lc text := case when lower(left(btrim(coalesce(_locale, '')), 2)) in ('it', 'en') then lower(left(btrim(_locale), 2)) end;
  prima uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if char_length(tk) not between 32 and 4096 or tk ~ '\s' then raise exception 'invalid_token'; end if;
  if pf not in ('ios', 'android') then raise exception 'invalid_platform'; end if;
  -- Uno alla volta per token: due avvii insieme non creano due righe né due voci nel registro.
  perform pg_advisory_xact_lock(hashtext('peaq_push_' || tk));
  select d.user_id into prima from public.push_devices d where d.token = tk;
  insert into public.push_devices (user_id, token, platform, locale) values (uid, tk, pf, lc)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform,
    locale = coalesce(excluded.locale, public.push_devices.locale), last_seen_at = now();
  -- Al massimo 10 telefoni per atleta: esce il meno recente.
  delete from public.push_devices d where d.user_id = uid and d.id in (
    select x.id from public.push_devices x where x.user_id = uid order by x.last_seen_at desc, x.created_at desc offset 10);
  if prima is distinct from uid then
    perform public.log_activity('push.register', 'athlete', uid::text, jsonb_build_object('platform', pf, 'moved_from_another_account', prima is not null));
  end if;
end $$;
revoke execute on function public.register_push_device(text, text, text) from public, anon;
grant execute on function public.register_push_device(text, text, text) to authenticated;

-- ══ C. Toglie un telefono proprio (uscita dall'account). true = c'era.
create or replace function public.unregister_push_device(_token text)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); n integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  delete from public.push_devices d where d.user_id = uid and d.token = btrim(coalesce(_token, ''));
  get diagnostics n = row_count;
  if n = 0 then return false; end if;
  perform public.log_activity('push.unregister', 'athlete', uid::text, '{}'::jsonb);
  return true;
end $$;
revoke execute on function public.unregister_push_device(text) from public, anon;
grant execute on function public.unregister_push_device(text) to authenticated;

commit;
