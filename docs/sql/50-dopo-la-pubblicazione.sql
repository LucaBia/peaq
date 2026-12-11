-- PEAQ Race · blocco 50 · dopo la pubblicazione (preparato il 9 dicembre 2026). Prova: docs/sql/prove/50-prova-a-secco.sql.
--
-- ⚠️  DA ESEGUIRE SOLO DOPO che l'app nuova è online su peaqrace.com (merge di Giometto su main e pubblicazione).
--     Prima NO: il sito vecchio di main smetterebbe di funzionare in tre punti (carica i certificati senza consenso,
--     non chiede nome e cognome, e la sua landing scrive nella lista d'attesa).
--
-- Tre regole che il sito vecchio non rispettava e che l'app nuova rispetta già:
--  A. Certificati e tessere: il consenso al caricamento diventa obbligatorio nel database. La regola è quella del
--     blocco 28 con in più «consent_at is not null» (l'app nuova lo scrive sempre: src/lib/app/athlete.ts).
--     Diventa obbligatoria anche la scadenza («expires_on is not null», aggiunta l'11 dicembre: docs/06 diceva che
--     resta facoltativa solo finché il sito vecchio è online; l'app nuova la chiede sempre).
--     I documenti già caricati non cambiano: la regola vale solo per quelli nuovi.
--  B. Nome e cognome obbligatori per prendere un posto in una gara (conferma, iscrizione, lista d'attesa): si accende
--     l'interruttore del blocco 30, peaq_name_required(). L'app nuova li chiede già alla prima gara; chi è già iscritto
--     a una gara non perde il posto.
--  C. Lista d'attesa della landing (tabella waitlist): la landing nuova non ce l'ha più, quindi nessuno deve più
--     poterci scrivere. Si tolgono il permesso di inserire ad «anon» e «authenticated» e la regola «Anyone can join the
--     waitlist». Le email già raccolte restano nella tabella (le legge solo il team da Supabase).
--
-- Si può rieseguire. Tutto o niente.
begin;

-- ══ A. Consenso obbligatorio per caricare un documento.
alter policy "Athletes add pending documents" on public.athlete_documents
  with check (user_id = auth.uid() and status = 'pending' and reviewed_by is null and reviewed_at is null
    and consent_at is not null and expires_on is not null
    and (storage_path is null or storage_path like auth.uid()::text || '/%')
    and organization is distinct from 'PEAQ');

-- ══ B. Nome e cognome obbligatori alla prima gara (stessa funzione del blocco 30, con «true»).
create or replace function public.peaq_name_required()
returns boolean language sql immutable set search_path = public as $$ select true $$;
revoke execute on function public.peaq_name_required() from public, anon, authenticated;

-- ══ C. Nessuno scrive più nella lista d'attesa della landing.
revoke insert on public.waitlist from anon, authenticated;
drop policy if exists "Anyone can join the waitlist" on public.waitlist;

commit;
