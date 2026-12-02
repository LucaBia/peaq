# PEAQ Race · note per Luca

Branch `Giometto`, 2 dicembre 2026. Regole di prodotto in `docs/01`, decisioni da confermare in `docs/06`.

## Da fare tu

1. Portare il branch su `main`. La gara pilota (domenica 31 gennaio 2027, staffetta alle Chiuse) è già pubblicata: `main` non conosce `date_tbd` né `route_url`.
2. Gara pilota: niente Android. Web app, al massimo App Store di Apple (deciso il 30 novembre).
3. Allineare Lovable: i 20 script di `docs/sql/` (da 01 a 18) sono stati eseguiti dall'editor SQL di Supabase e registrati tra le migrazioni, non in `supabase/`.
4. Rigenerare `types.ts`, poi togliere il cast `"athlete_stats" as DbFunction` (`lib/app/stats.ts`) e `route_url` aggiunta a mano (`lib/app/events.ts`, `lib/admin/extra.ts`).
5. Cloudflare: `VITE_OAUTH_PROVIDERS=apple,google`.
6. Lista d'attesa (non più usata): togliere a `anon` l'inserimento nella tabella `waitlist` e cancellare `src/lib/waitlist.functions.ts`, che manderebbe email a qualsiasi indirizzo se tornasse in uso. In `setup/README.md` togliere le parti sulla lista d'attesa, rimandare agli script di `docs/sql/` dopo lo schema e aggiungere `VITE_OAUTH_PROVIDERS`.
7. Rendere privato il repository.
8. `claim_bib` e `random_available_bib` (tue) accettano ancora fino a 9999: l'app ora fa scegliere solo 101–999 (decisione del 30 novembre). Se vuoi la stessa regola nel database, abbassa il limite.
9. Supabase › Authentication: attivare «Secure password change», così per cambiare password serve quella attuale anche fuori dall'app.
10. Dopo il passaggio su `main`: rendere obbligatorio `consent_at` nella regola «Athletes add pending documents» (oggi lo scrive solo l'app nuova, per non bloccare il sito pubblicato). Più avanti: un lavoro pianificato che cancelli da solo certificati vecchi e segnalazioni oltre 2 anni (oggi i certificati si cancellano dal pannello).

## Database

Progetto Supabase «Peaq» (`fojkkqefafmfkalyjabp`). Nessun backup. Per rifarlo: `setup/supabase-schema.sql`, poi gli script in ordine.

| Script | Contenuto |
|---|---|
| `01` | `activity_log`, `city_ranking` |
| `02`, `02b` | Seguire, bloccare, segnalare atleti; `athlete_public` |
| `03` | Struttura v1: 17 tabelle, 13 colonne su `events` |
| `04` | Correzioni di sicurezza |
| `05` | Gare su invito visibili solo a chi ha fatto l'accesso |
| `06` | `delete_my_account`, `list_blocked` |
| `07` | Dati personali, privacy, notifiche, inviti |
| `08`, `09` | Funzioni del pannello admin; `admin_set_bib` |
| `10`, `10b` | Gara pilota come riga di `events`; conferma della presenza; iscritti; foto |
| `11` | Sistema di punteggio: `game_rules` v2, risultati, rating, XP |
| `12` | Correzioni dopo la rilettura; trigger `events_guard` |
| `13` | `athlete_stats`: statistiche pubbliche di un atleta |
| `14` | `events.route_url`: percorso Komoot |
| `15` | Correzioni dopo il controllo del 2 dicembre: ognuno legge solo i propri `results`, tempo dichiarato agli admin, posti d'arrivo controllati, registro per documenti e ruoli admin, blocchi in classifica e ricerca |
| `16` | `forget_my_documents` per «Elimina account» con documenti già controllati; i risultati propri si leggono solo pubblicati |
| `17` | Decisioni del 2 dicembre: `accept_legal`, `set_photo_consent`, nazionalità facoltativa, `athlete_documents.consent_at`, documenti da cancellare, segnalazioni senza nome, `notification_preferences.new_followers`, gara con risultati pubblicati bloccata |
| `18` | `confirm_presence`: solo la propria lega (tranne gare con una sola partenza); `accept_invite`: solo account creati da meno di 7 giorni |

Toccato di tuo: `events` (17 colonne, trigger `events_log` e `events_guard`, policy pubblica), `athlete_ratings` (3 colonne, 1 trigger), `athlete_performance` (1 trigger). Tue funzioni riscritte nel blocco 15, stessa firma: `review_document` e `admin_set_admin` (ora scrivono nel registro); le policy di storage «Athletes upload own docs» e «Athletes delete own docs» (un file già controllato non si cambia più dall'app).

Prove a secco in `docs/sql/prove/` per i blocchi 10–18: creano dati finti e annullano tutto. Usano l'account admin `giometto`; su un database nuovo cambia lo username in testa al file.

## Codice

Pagine in `src/routes/_authenticated/`, componenti in `src/components/app/` e `src/components/admin/`, servizi in `src/lib/app/` e `src/lib/admin/`, testi in `src/lib/app/i18n.tsx`.

| Parte | File |
|---|---|
| Profilo | `Profile.tsx` |
| Eventi, pagina gara, percorso | `Events.tsx`, `events.ts`, `komoot.ts` |
| Classifiche | `Rankings.tsx`, `RankingsMountain.tsx`, `rankings.ts` |
| Statistiche, gare, notifiche | `Stats.tsx`, `stats.ts`, `account.ts` |
| Altri atleti | `Athletes.tsx`, `AthleteProfile.tsx`, `social.ts` |
| Impostazioni | `Settings.tsx`, `Account.tsx`, `Documents.tsx` |
| Guide, tutorial | `Guides.tsx`, `Tutorial.tsx` |
| Admin: gara | `admin.events_.$eventId.tsx`, `EventForm.tsx`, `EventRoster.tsx`, `EventResults.tsx` |
| Admin: resto | `admin.index.tsx`, `admin.events.tsx`, `admin.users.tsx`, `admin.moderation.tsx`, `admin.activity.tsx` |

Tuoi file cambiati: `admin.events.tsx` (riscritto), `admin.index.tsx`, `admin.users.tsx`, `admin.admins.tsx`, `admin.documents.tsx`, `components/admin/ui.tsx`, `lib/admin/api.ts`, `lib/app/i18n.tsx` (molto), `app.events.tsx`, `app.index.tsx`, `.env.example`.

Nel browser l'app salva `peaq-lang`, `peaq-invite` (codice invito, 30 giorni) e `peaq-next` (pagina da riaprire dopo l'accesso, 24 ore). Il codice invito viaggia anche nei dati dell'account (`invite_code`), così vale se l'email di conferma si apre su un altro telefono; quello salvato nel browser vale solo per un account creato dopo l'apertura del link. Gli orari di gare e statistiche sono sempre in ora italiana (`RACE_TZ`, anche nel pannello).

## Punteggio

Calcolo nel database, regole in `game_rules` (versione 2). Per cambiarle si aggiunge una versione.

| Cosa | Regola |
|---|---|
| Rating di partenza | Corsa: 10 km in 35' = 600, −15 al minuto, tra 150 e 600. Bici: 2,0 W/kg = 150, +180 per W/kg. Chi salta: 250 |
| Variazione | K / (N − 1) × (reale − atteso); K = 60, 120 nelle prime 3 gare |
| Correttivi | +5 nelle prime 10 gare; minimo rating di partenza − 100; almeno 5 classificati |
| Leghe | Promozione immediata, 3 gare protette; retrocessione 25 punti sotto la soglia |
| XP | 100 a gara · 5 per km corsa, 1 bici · podio 60 / 40 / 25 · 2 per punto di rating (max 100) · +100 prima gara · +150 promozione |
| Tappe | 200 + 50 × (n − 1) XP |

Dal pannello: Eventi › gara › Risultati › «Salva e calcola» (anteprima) › «Pubblica i risultati».

## Manca

- Iscrizione a pagamento, lista d'attesa, crediti, club, lobby (c'è solo la struttura).
- Risultati da CSV, correzione di un risultato, classifica della gara per gli atleti.
- Domanda «Non lo so» nella registrazione.
- +50 XP per mesi di fila, conteggio delle assenze, premi degli inviti automatici, rimborso per gara annullata.
- Limiti di frequenza su segui, blocca e segnala.
- Punteggio, casi rari: pubblicazioni di due gare nello stesso istante (serve un blocco unico), annullamento della pubblicazione (non torna il rating di prima con «rating dalla lega scelta», restano i km calcolati, si perde il +100 della prima gara se nel frattempo c'è una gara dell'altro sport).
- Gare classiche con solo l'anello: i km valgono solo se è impostato anche il numero di giri.
- Email di accesso: solo in italiano, ancora con i vecchi colori e i pulsanti in maiuscolo; il cambio email chiede conferma da entrambi gli indirizzi, l'app dice solo dal nuovo.
- Lint: 4875 errori di sola formattazione (prettier), 1667 in `types.ts`.
- Regole di gioco copiate anche nel codice dell'app (soglie, XP, premi delle Tappe): una nuova versione di `game_rules` non aggiorna l'interfaccia.

## Attenzione

- Privacy e Termini non pubblicati (`LEGAL_PUBLISHED` spento), ma la registrazione chiede di accettarli.
- Diritti delle foto `sport-run.jpg` e `sport-bike.jpg` non verificati.
- `has_role` è eseguibile da `anon`.
- Tabelle del tuo schema con i permessi di scrittura predefiniti per `anon` e `authenticated` (le protegge solo RLS): conviene toglierli come in `02b`.
- `athlete_documents`, `notification_preferences`, `onboarding_progress` senza chiave esterna sull'utente: se si cancella un utente da Supabase restano le righe.
- `events.created_by` (id dell'admin) leggibile da chi non ha fatto l'accesso.
- Preferenze di notifica scritte direttamente nella tabella, senza registro attività.
- Non provato dal vivo: accesso con Apple e Google, check-in, pubblicazione dei risultati (la pubblicazione di una gara sì).
