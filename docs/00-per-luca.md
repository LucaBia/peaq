# PEAQ Race · note per Luca

Aggiornate al 7 dicembre 2026. Regole di gioco in `docs/01`, gara pilota in `docs/05`, decisioni in `docs/06`.

## In breve

- `Giometto` è avanti a `main` e `main` non è cambiato: il merge è diretto, senza conflitti. Dal 7 dicembre contiene anche iscrizione a pagamento, risultati, lobby, check-in e club (sotto, «Novità del 7 dicembre»).
- Il database vero «Peaq» (`fojkkqefafmfkalyjabp`) ha già tutti gli script `docs/sql/` 01–23. Il sito pubblicato da `main` gira già su questo database e funziona; con il merge si allineano anche app e pannello.
- Build, `tsc` e 189 test passano.
- Gara pilota (31 gennaio 2027, staffetta alle Chiuse): già pubblicata, conferme chiuse. Si aprono dopo gli inviti, entro il 16 dicembre.

## Da fare, in ordine

1. **Merge**: `git checkout main && git merge origin/Giometto`, poi `git push` (niente rebase né force push, per Lovable).
2. **Lovable**: allinearlo agli script 01–23, eseguiti dall'editor SQL e registrati in `supabase_migrations`, non in `supabase/`.
3. **Cloudflare**: `VITE_OAUTH_PROVIDERS=apple,google`, poi pubblicare il sito.
4. **`types.ts`**: rigenerarlo, poi togliere i cast scritti a mano:
   - in `lib/app`: `stats.ts` (`athlete_stats`), `events.ts` (`set_photo_consent` e `route_url` in `EventRow`), `account.ts` (`accept_legal`), `athlete.ts` (`forget_my_documents`, `consent_at`, `new_followers`);
   - in `lib/admin`: `extra.ts` (`admin_documents_to_delete`, `admin_delete_document`, `as never` su `events`);
   - nei file nuovi del 7 dicembre: `lib/app/registration.ts`, `results.ts`, `lobby.ts`, `clubs.ts`, `lib/admin/payments.ts`, `lobby.ts`, `clubs.ts`, più le colonne nuove (`payment_url`, fasce dei km, `notifications.stage`, interruttori delle notifiche).
5. **Dopo la pubblicazione**, rendere obbligatorio il consenso ai certificati. Prima non si poteva, perché il sito vecchio non lo invia:
   `alter policy "Athletes add pending documents" on public.athlete_documents with check (user_id = auth.uid() and status = 'pending' and reviewed_by is null and reviewed_at is null and consent_at is not null and (storage_path is null or storage_path like auth.uid()::text || '/%'));`
6. **Supabase › Authentication**: attivare «Secure password change».
7. **Controllo online**:
   - pagine Privacy, Termini e Cookie;
   - schermata «Termini e Privacy» all'ingresso nell'app;
   - pannello › gara pilota › Iscritti.

## Prima della gara pilota

- **Backup**: piano Pro di Supabase (25 $ al mese) prima di aprire le conferme. Oggi non c'è nessun backup.
- **Repository privato.**
- **Lista d'attesa della landing** (non più usata; tolti `src/lib/waitlist.functions.ts` e `RESEND_API_KEY` da `.env.example`):
  - togliere ad `anon` l'inserimento in `waitlist`;
  - aggiornare `setup/README.md`: niente lista d'attesa, rimandare agli script `docs/sql/`, aggiungere `VITE_OAUTH_PROVIDERS`.
- **Account di prova** `…@peaqrace.test` (27 novembre, mai confermato, senza profilo): cancellalo se non serve.
- **Pettorali**: `claim_bib` e `random_available_bib` accettano fino a 9999, ma l'app fa scegliere 101–999. Abbassa il limite se vuoi la stessa regola nel database.

## Database

Per rifarlo da zero: `setup/supabase-schema.sql`, poi gli script in ordine. Le prove a secco sono in `docs/sql/prove/` (10–23): creano dati finti, annullano tutto e usano l'admin `giometto`.

| Script | Contenuto |
|---|---|
| `01`–`09` | Registro attività, classifica della città, seguire/bloccare/segnalare, struttura v1 (17 tabelle), gare su invito, elimina account, dati personali e privacy, funzioni del pannello, `admin_set_bib` |
| `10`, `10b` | Gare come righe di `events`, conferma della presenza, iscritti, foto |
| `11`, `12` | Punteggio (`game_rules` v2, risultati, rating, XP), correzioni, trigger `events_guard` |
| `13`, `14` | `athlete_stats`, `events.route_url` (Komoot) |
| `15` | Ognuno legge solo i propri `results`; tempo dichiarato agli admin; posti d'arrivo controllati; registro per documenti e ruoli admin; blocchi in classifica e ricerca |
| `16` | `forget_my_documents` per «Elimina account»; risultati propri visibili solo pubblicati |
| `17` | `accept_legal`, `set_photo_consent`, nazionalità facoltativa, `consent_at`, documenti da cancellare, segnalazioni anonime, `new_followers`, gara con risultati pubblicati non ritirabile |
| `18` | Conferma solo con la propria lega (tranne gare con una partenza); invito valido per account creati da meno di 7 giorni |
| `19` | Iscrizione completa (`signup_mode = 'register'`): finestra con anticipo per Tappa, `payment_url`, lista d'attesa con offerta di 12 ore, rimborsi, crediti delle Tappe, `admin_list_payments`, `admin_set_payment` |
| `20` | `event_ranking` (classifica della gara, mai tempi) e `event_city_move` (posizione in città prima e dopo) |
| `21` | Lobby: `lobby_state`, `lobby_read`, `lobby_send`, `lobby_report`, `lobby_grids`, funzioni admin; check-in con il QR (`admin_check_in_code`). Gli atleti non leggono più `lobby_messages` dalla tabella |
| `22` | Club: colonne nuove su `clubs`, tre tabelle nuove, 23 funzioni atleta, `public_club` per `anon`, 7 funzioni admin |
| `23` | «Non lo so»: fasce dei km e **`game_rules` versione 3** (uguale alla 2 più `start.weekly`); avviso di nuova Tappa; `following_ranking`; quattro interruttori delle notifiche |

Del tuo schema sono cambiati:
- `events`: colonne, trigger e policy;
- `athlete_ratings` e `athlete_performance`: un trigger ciascuna;
- `review_document`, `admin_set_admin`, `save_personal_info`: stessa firma, ora con registro attività e nazionalità facoltativa;
- le policy di storage dei documenti.

## Codice

Pagine in `src/routes/_authenticated/`, componenti in `src/components/app/` e `admin/`, servizi in `src/lib/app/` e `admin/`. Tutti i testi, in italiano e inglese, sono in `src/lib/app/i18n.tsx`.

- **Gara**: `Events.tsx`, `events.ts`, `komoot.ts`. Admin: `admin.events_.$eventId.tsx`, `EventForm.tsx`, `EventRoster.tsx`, `EventResults.tsx`.
- **Orari**: sempre in ora italiana (`RACE_TZ`), anche nel modulo admin (`lib/admin/time.ts`).
- **Termini e Privacy**:
  - testi in `docs/legale/`, letti da `lib/legal.ts` (`LEGAL_PUBLISHED` acceso);
  - versione accettata in `lib/app/legalVersion.ts`: cambiandola, tutti riaccettano.
- **Caratteri**: serviti dall'app con i pacchetti `@fontsource`, non da Google Fonts.
- **Browser**: salva `peaq-lang`, `peaq-invite` (30 giorni) e `peaq-next` (pagina da riaprire dopo l'accesso, 24 ore). Il codice invito va anche nei metadati dell'account (`invite_code`).
- **Tuoi file cambiati**: `admin.*.tsx`, `components/admin/ui.tsx`, `lib/admin/api.ts` (tolte le funzioni non usate), `lib/app/i18n.tsx`, `app.events.tsx`, `app.index.tsx`, `.env.example`, `README.md` (tolta una riga di prompt rimasta).
- **Kit `src/components/ui/`** (shadcn di Lovable): si usano solo `switch` e `sonner`; gli altri file e le loro dipendenze si possono togliere se Lovable non li usa.

## Novità del 7 dicembre

Schermate di Figma che mancavano, ognuna in file nuovi.

| Area | Pagine | File |
|---|---|---|
| Iscrizione a pagamento | pagina gara (`?step=signup`), `/admin/payments`, scheda Pagamenti della gara | `EventSignup.tsx`, `lib/app/registration.ts`, `components/admin/Payments.tsx`, `lib/admin/payments.ts` |
| Risultati | `/app/events/$eventId/result`, `ranking`, `position`, `share` | `RaceResult.tsx`, `RaceRanking.tsx`, `RaceShare.tsx`, `lib/app/results.ts`, `shareImage.ts` |
| Lobby e giorno di gara | `/app/events/$eventId/lobby`, `checkin`, `/admin/raceday/$eventId`, schede Lobby e Giorno di gara | `Lobby.tsx`, `lib/app/lobby.ts`, `qr.ts`, `components/admin/EventLobby.tsx`, `RaceDay.tsx` |
| Club | `/app/clubs…`, `/club/$slug` (pubblica), `/admin/clubs` | `Clubs.tsx`, `ClubPage.tsx`, `ClubWeb.tsx`, `lib/app/clubs.ts`, `lib/admin/clubs.ts` |
| Registrazione, profilo, classifiche | «Non lo so», chiusura della registrazione, scelta città, «Seguiti», avviso di Tappa, «Scarica i miei dati» | `onboarding/ClosingStep.tsx`, `RankingCity.tsx`, `StageNotice.tsx`, `lib/app/export.ts` |

- I file di route con `$eventId_` (trattino basso) sono pagine a sé, non figlie della pagina gara.
- Pacchetto nuovo: `qrcode-generator` (disegno del QR).
- `CLUBS_OPEN` in `lib/app/clubs.ts` spegne tutti gli ingressi ai club.
- Le offerte della lista d'attesa scadute si chiudono alla prima azione sulla gara: manca un lavoro pianificato.

## Punteggio

Calcolo nel database, regole in `game_rules` (versione 3, cioè la 2 più le fasce di «Non lo so»): per cambiarle si aggiunge una versione. Dal pannello: Risultati › «Salva e calcola» › «Pubblica i risultati».

| Cosa | Regola |
|---|---|
| Partenza | Corsa: 10 km in 35' = 600, −15 al minuto (150–600). Bici: 2,0 W/kg = 150, +180 per W/kg. Chi salta: 250 |
| Variazione | K / (N − 1) × (reale − atteso); K = 60, 120 nelle prime 3 gare; almeno 5 classificati |
| Correttivi | +5 nelle prime 10 gare; minimo partenza − 100; promozione subito con 3 gare protette; retrocessione 25 sotto la soglia |
| XP e Tappe | 100 a gara, 5/km corsa, 1/km bici, podio 60/40/25, 2 per punto (max 100), +100 prima gara, +150 promozione · Tappa: 200 + 50 × (n − 1) |

## Da sapere

- **Non c'è ancora**: pagamento dentro l'app (oggi link esterno segnato a mano), notifiche push, chat in tempo reale (la lobby si rilegge ogni 10 secondi), risultati da CSV, correzione di un risultato, premi degli inviti automatici, conteggio delle assenze, lettura del QR da iPhone (su Safari si cerca per nome o pettorale).
- **Non provato dal vivo**: accesso con Apple e Google, check-in, pubblicazione dei risultati, e tutti i flussi del 7 dicembre (iscrizione a pagamento, lista d'attesa, chat, club): provati solo con le prove a secco e i test.
- **Casi rari del punteggio**:
  - due pubblicazioni nello stesso istante;
  - annullare una pubblicazione non ripristina tutto (rating con «lega scelta», km, +100 della prima gara).
- **Sicurezza da sistemare**:
  - `has_role` eseguibile da `anon`;
  - permessi di scrittura predefiniti su alcune tue tabelle (vedi `02b`);
  - `events.created_by` leggibile senza accesso;
  - tre tabelle senza chiave esterna sull'utente.
- **Ancora a mano**:
  - certificati vecchi e segnalazioni oltre 2 anni si cancellano dal pannello: manca un lavoro pianificato;
  - le email di accesso sono solo in italiano e con i vecchi colori;
  - lint: 4875 errori di sola formattazione.
- **Regole copiate nel codice**: soglie, XP e premi sono anche nel codice dell'app; una nuova versione di `game_rules` non aggiorna l'interfaccia.
