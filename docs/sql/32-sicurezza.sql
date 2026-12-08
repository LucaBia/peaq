-- PEAQ Race · blocco 32 · sicurezza del database (8 dicembre 2026), prima di raccogliere i dati dei 25 amici della pilota.
-- Solo restrizioni: nessun dato cambiato, nessuna funzione riscritta. Resta possibile esattamente quello che i due siti
-- fanno oggi (il sito pubblicato da `main` e la versione nuova di `Giometto`: controllato sul codice di tutti e due).
--
--  1. has_role non la può più chiamare chi non ha fatto l'accesso: rivelava se un account è admin. Nessuna regola
--     (RLS) che vale senza accesso la usa; per chi ha fatto l'accesso resta (la usano le regole di tabelle e file).
--  2. Le 12 tabelle iniziali avevano ancora tutti i permessi predefiniti di Supabase (scrivere, cancellare, svuotare) per
--     chiunque, protette solo dalla RLS. Ora hanno solo quelli che servono, come le tabelle dei blocchi 02b–31:
--       · senza accesso: leggere `cities` e iscriversi alla lista d'attesa (`waitlist`, il modulo della landing di `main`).
--         Niente più lettura di `events` senza accesso (nessun sito la usa): così non si vede neanche `created_by`;
--       · con l'accesso: leggere; in più scrivere solo dove le regole lo permettono già: `events` (pannello admin),
--         `athlete_documents` (caricare e togliere un documento), `onboarding_progress` e `notification_preferences`
--         (salvataggio automatico), `waitlist` (solo iscriversi).
--     Le funzioni del database (security definer) non cambiano: lavorano come proprietario.
--  3. Chiave esterna verso l'account, con cancellazione a cascata, su onboarding_progress, athlete_documents e
--     notification_preferences (come athlete_profiles): se un account sparisce non restano dati personali orfani.
--     Il 8 dicembre nessuna riga orfana.
--  4. search_path fisso sulle 5 funzioni che non lo avevano (le segnala il controllo di sicurezza di Supabase).
--
-- Non toccati (da decidere con Luca): i permessi predefiniti di Supabase per le tabelle future (le nuove tabelle
-- nascono ancora aperte e vanno chiuse come qui), l'estensione pg_graphql (nessun sito la usa).
begin;

-- ── 1. has_role solo per chi ha fatto l'accesso.
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

-- ── 2. Le 12 tabelle iniziali: prima si tolgono tutti i permessi ai client, poi si ridanno quelli che servono.
revoke all on table
  public.cities, public.events, public.waitlist, public.user_roles, public.athlete_private, public.athlete_ratings,
  public.athlete_profiles, public.athlete_documents, public.athlete_performance, public.athlete_progression,
  public.onboarding_progress, public.notification_preferences
from anon, authenticated;

grant select on public.cities to anon, authenticated;
grant insert on public.waitlist to anon, authenticated;
grant select, insert, update, delete on public.events to authenticated;
grant select on public.user_roles, public.athlete_private, public.athlete_ratings, public.athlete_profiles,
  public.athlete_performance, public.athlete_progression to authenticated;
grant select, insert, delete on public.athlete_documents to authenticated;
grant select, insert, update on public.onboarding_progress, public.notification_preferences to authenticated;

-- ── 3. Chiave esterna verso l'account.
alter table public.onboarding_progress
  add constraint onboarding_progress_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public.athlete_documents
  add constraint athlete_documents_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public.notification_preferences
  add constraint notification_preferences_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;

-- ── 4. search_path fisso.
alter function public.peaq_code_price(integer, integer, integer) set search_path = public;
alter function public.peaq_lobby_opens(public.events) set search_path = public;
alter function public.peaq_lobby_closes(public.events) set search_path = public;
alter function public.peaq_signup_closes(public.events) set search_path = public;
alter function public.peaq_week_start() set search_path = public;

commit;
