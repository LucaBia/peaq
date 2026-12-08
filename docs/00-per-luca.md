# PEAQ Race · note per Luca

Aggiornate all'8 dicembre 2026. Regole di gioco in `docs/01`, gara pilota in `docs/05`, decisioni in `docs/06`.

## In breve

- `Giometto` è avanti a `main` e `main` non è cambiato: il merge è diretto, senza conflitti. Dal 7 e 8 dicembre contiene anche iscrizione a pagamento, risultati, lobby, check-in, club, viste degli Eventi e pannello admin completo (sotto, «Novità del 7 e 8 dicembre»).
- Il database vero «Peaq» (`fojkkqefafmfkalyjabp`) ha già tutti gli script `docs/sql/` 01–31. Il sito pubblicato da `main` gira già su questo database e funziona; con il merge si allineano anche app e pannello.
- Build, `tsc` e 607 test passano.
- Gara pilota (31 gennaio 2027, staffetta alle Chiuse): già pubblicata, conferme chiuse. Si aprono dopo gli inviti, entro il 16 dicembre.

## Da fare, in ordine

1. **Merge**: `git checkout main && git merge origin/Giometto`, poi `git push` (niente rebase né force push, per Lovable).
2. **Lovable**: allinearlo agli script 01–31, eseguiti dall'editor SQL e registrati in `supabase_migrations`, non in `supabase/`.
3. **Cloudflare**: `VITE_OAUTH_PROVIDERS=apple,google`, poi pubblicare il sito.
4. **`types.ts`**: rigenerarlo, poi togliere i cast scritti a mano:
   - in `lib/app`: `stats.ts` (`athlete_stats`), `events.ts` (`set_photo_consent` e `route_url` in `EventRow`), `account.ts` (`accept_legal`), `athlete.ts` (`forget_my_documents`, `consent_at`, `new_followers`);
   - in `lib/admin`: `extra.ts` (`admin_documents_to_delete`, `admin_delete_document`, `as never` su `events`);
   - dell'8 dicembre sera: `lib/app/outings.ts`, `results.ts` (`event_my_club`), `registration.ts` (`check_discount_code`, `_code`), `lib/admin/discounts.ts`, `lib/app/membership.ts`, `lib/admin/membership.ts`, `lib/app/documents.ts` (`sport`), le colonne `chat_messages` e `club_posts`;
   - nei file nuovi del 7 e 8 dicembre: `lib/app/registration.ts`, `results.ts`, `lobby.ts`, `clubs.ts`, `events.ts` (`events_summary`), `account.ts` (`my_event_messages`), `lib/admin/payments.ts`, `lobby.ts`, `clubs.ts`, `results.ts`, `overview.ts`, `people.ts`, `messages.ts`, più le colonne nuove (`payment_url`, fasce dei km, `notifications.stage` e `body`, interruttori delle notifiche).
5. **Dopo la pubblicazione**, rendere obbligatorio il consenso ai certificati. Prima non si poteva, perché il sito vecchio non lo invia:
   `alter policy "Athletes add pending documents" on public.athlete_documents with check (user_id = auth.uid() and status = 'pending' and reviewed_by is null and reviewed_at is null and consent_at is not null and (storage_path is null or storage_path like auth.uid()::text || '/%') and organization is distinct from 'PEAQ');`
   Sempre dopo la pubblicazione, accendere nel database **nome e cognome obbligatori** alla prima gara (l'app nuova li chiede già; il sito vecchio no):
   `create or replace function public.peaq_name_required() returns boolean language sql immutable set search_path = public as $$ select true $$;`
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

Per rifarlo da zero: `setup/supabase-schema.sql`, poi gli script in ordine. Le prove a secco sono in `docs/sql/prove/` (10–31): creano dati finti, annullano tutto e usano l'admin `giometto`. `percorso-completo.sql` rifà tutta la storia in una volta (registrazione, gara, pagamento, lobby, check-in, risultati, club, elimina account; 96 controlli, valori attesi in fondo al file): eseguito l'8 dicembre, tutti uguali. Da rieseguire dopo ogni modifica alle funzioni.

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
| `24` | `events_summary` (sola lettura): posti presi, lista d'attesa e date di apertura e chiusura per le viste degli Eventi |
| `25` | Pannello: `admin_results_history`, `admin_attention`, `admin_athlete_extra`, `admin_search`, `admin_reserved_numbers`, `admin_note_number`; messaggio agli iscritti (`admin_notify_event`, `admin_event_messages`, `my_event_messages`, tipo `event_message` e colonna `notifications.body`) |
| `26` | Uscite di club (`club_outings`, `club_outing_participants`, crea/modifica/annulla/«Ci sono»), `club_next_race`, `event_my_club` («Il mio club» nella classifica della gara), `admin_club_outings` |
| `27` | Codici sconto (`discount_codes`, `discount_redemptions`, `check_discount_code`, funzioni admin). **`register_for_event` tolta e ricreata** con `_code text default null`: le chiamate per nome del sito vecchio funzionano. Stessa firma per `peaq_close_registration` ed `event_registration` (due chiavi in più) |
| `28` | Interruttori `chat_messages` e `club_posts`; `athlete_documents.sport` (certificato di atletica o ciclismo) ed ente `PEAQ`; richieste della tessera (`membership_requests`, `request_membership`, `withdraw_membership_request`, `admin_list_membership_requests`, `admin_handle_membership_request`); `forget_my_documents` toglie anche le richieste |
| `29` | **`game_rules` versione 4** (1 XP per punto, massimo 50; retrocessione 50 sotto la soglia; +5 nelle prime 5 gare; tempo dichiarato bloccato dopo la prima gara; chiavi `invite`, `starts.merge_below`). Calcolo in `peaq_compute_core`. Partenze unite (`admin_merge_starts`), correzione di una sola gara (`admin_save_correction`, `admin_correction_preview`, `admin_publish_correction`, `admin_discard_correction`), lista di controllo in `events_guard` (`publish_incomplete`), premi degli inviti automatici (`peaq_invite_reward`). Ricreate con la stessa firma: `peaq_compute_event`, `peaq_performance_start`, `admin_publish_results`, `admin_unpublish_results`, `accept_invite`, `events_guard` |
| `30` | Gara annullata → messaggio agli iscritti; assenze (`my_absences`, avvisi `absence_warning` e `absence_pause`, pausa di 7 giorni dopo 2 in 6 mesi); posizioni in griglia in `lobby_grids`; «Chi partecipa» (`event_friends`); `events.day_schedule`, `events.race_rules`; ritirati sul posto (`registrations.withdrawn_at`, `admin_set_withdrawn`, `admin_withdrawals`); `peaq_name_required()` (spento, vedi sopra). `confirm_presence` e `register_for_event` ricreate con la stessa firma |
| `31` | Sospensione (`admin_suspension`, trigger sulle tabelle), motivo delle segnalazioni (`report_athlete`, `lobby_report`, `admin_list_reports` tolte e ricreate con parametri facoltativi), limiti 50 «segui» e 20 segnalazioni in 24 ore, prossima gara nel profilo (`show_next_race`), città di casa ogni 6 mesi e classifiche da ospite (`city_ranking_guests`), frecce dei club (`save_club_week`, `club_week_moves`), avviso della tessera, `admin_attention` (la vecchia diventa `peaq_attention_base`) |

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
- **Browser**: salva `peaq-lang`, `peaq-invite` (30 giorni), `peaq-next` (pagina da riaprire dopo l'accesso, 24 ore), `peaq-events-view` (manifesti o lista) e, per la sola scheda, `peaq-events-back`; l'elenco completo è nella Cookie Policy. Il codice invito va anche nei metadati dell'account (`invite_code`).
- **Tuoi file cambiati**: `admin.*.tsx`, `components/admin/ui.tsx`, `lib/admin/api.ts` (tolte le funzioni non usate), `lib/app/i18n.tsx`, `app.events.tsx`, `app.index.tsx`, `.env.example`, `README.md` (tolta una riga di prompt rimasta).
- **Kit `src/components/ui/`** (shadcn di Lovable): si usano solo `switch` e `sonner`; gli altri file e le loro dipendenze si possono togliere se Lovable non li usa.

## Novità del 7 e 8 dicembre

Schermate di Figma che mancavano, ognuna in file nuovi.

| Area | Pagine | File |
|---|---|---|
| Iscrizione a pagamento | pagina gara (`?step=signup`), `/admin/payments`, scheda Pagamenti della gara | `EventSignup.tsx`, `lib/app/registration.ts`, `components/admin/Payments.tsx`, `lib/admin/payments.ts` |
| Risultati | `/app/events/$eventId/result`, `ranking`, `position`, `share` | `RaceResult.tsx`, `RaceRanking.tsx`, `RaceShare.tsx`, `lib/app/results.ts`, `shareImage.ts` |
| Lobby e giorno di gara | `/app/events/$eventId/lobby`, `checkin`, `/admin/raceday/$eventId`, schede Lobby e Giorno di gara | `Lobby.tsx`, `lib/app/lobby.ts`, `qr.ts`, `components/admin/EventLobby.tsx`, `RaceDay.tsx` |
| Club | `/app/clubs…`, `/club/$slug` (pubblica), `/admin/clubs` | `Clubs.tsx`, `ClubPage.tsx`, `ClubWeb.tsx`, `lib/app/clubs.ts`, `lib/admin/clubs.ts` |
| Registrazione, profilo, classifiche | «Non lo so», chiusura della registrazione, scelta città, «Seguiti», avviso di Tappa, «Scarica i miei dati» | `onboarding/ClosingStep.tsx`, `RankingCity.tsx`, `StageNotice.tsx`, `lib/app/export.ts` |
| Eventi | `/app/events` con lista, calendario (`?view=calendar&m=`) e ricerca (`?view=search&q=`); menu «…» ed etichette di stato nella pagina gara | `EventsBrowse.tsx`, `EventMenu.tsx`, `lib/app/eventViews.ts` |
| Pannello | `/admin` («Da sistemare»), `/admin/search`, `/admin/numbers`, `/admin/notifications`; nella gara le schede Panoramica (ora la prima) e Partenze, in Risultati l'import da CSV e le correzioni; scheda atleta completa | `EventOverview.tsx`, `EventStarts.tsx`, `ResultsImport.tsx`, `ResultsCorrections.tsx`, `lib/admin/importResults.ts`, `overview.ts`, `starts.ts`, `people.ts`, `messages.ts` |

- I file di route con `$eventId_` (trattino basso) sono pagine a sé, non figlie della pagina gara.
- Pacchetto nuovo: `qrcode-generator` (disegno del QR).
- `CLUBS_OPEN` in `lib/app/clubs.ts` spegne tutti gli ingressi ai club.
- Le offerte della lista d'attesa scadute si chiudono alla prima azione sulla gara: manca un lavoro pianificato.
- «Annulla l'iscrizione» sta nel menu «…» della gara (come in Figma); con il pagamento in attesa resta anche in basso.
- CSV dei risultati: colonne `pettorale` o `nome_utente`, `esito`, `posto`, `giro`, `tempo`. Con i tempi e senza posti, i posti si ricavano dai tempi (serve per la gara pilota); i tempi non si salvano. Il file riempie il modulo: salvataggio e calcolo restano quelli di prima.
- **Schermate dell'8 dicembre sera** (ultime di Figma «App Finale»): uscite di club (`ClubOutings.tsx`, route `app.clubs_.$clubId_.outings.*`), «Il mio club» in `RaceRanking.tsx`, codice sconto in `EventSignup.tsx` e `/admin/discounts` (`Discounts.tsx`), giorno di gara dopo il check-in e briefing in `Lobby.tsx`, foto in `RaceShare.tsx`, `/app/units` (`lib/app/units.ts`, chiave `peaq-units`), Tessera PEAQ in `/app/documents?doc=peaq` (`Membership.tsx`) e nel pannello in Documenti (`MembershipRequests.tsx`), profili social in `lib/app/contacts.ts`.
- Il messaggio agli iscritti arriva solo dentro l'app (Notifiche). Il sito pubblicato da `main` non conosce il tipo `event_message` e lo salta: non mandarne prima del merge.

## Punteggio

Calcolo nel database, regole in `game_rules` (versione 4 dall'8 dicembre; ogni gara salva la versione usata): per cambiarle si aggiunge una versione. Dal pannello: Risultati › «Salva e calcola» › «Pubblica i risultati».

| Cosa | Regola |
|---|---|
| Partenza | Corsa: 10 km in 35' = 600, −15 al minuto (150–600). Bici: 2,0 W/kg = 150, +180 per W/kg. Chi salta: 250 |
| Variazione | K / (N − 1) × (reale − atteso); K = 60, 120 nelle prime 3 gare; almeno 5 classificati |
| Correttivi | +5 nelle prime 5 gare con rating, solo a chi arriva; minimo partenza − 100; promozione subito con 3 gare protette; retrocessione 50 sotto la soglia; tempo dichiarato bloccato dopo la prima gara |
| XP e Tappe | 100 a gara, 5/km corsa, 1/km bici, podio 60/40/25, 1 per punto (max 50), +100 prima gara, +150 promozione, +100 a chi ha invitato quando l'invitato finisce la prima gara · Tappa: 200 + 50 × (n − 1) |

## Da sapere

- **Non c'è ancora**: pagamento dentro l'app (oggi link esterno segnato a mano), notifiche push, chat in tempo reale (la lobby si rilegge ogni 10 secondi), filtri della ricerca gare, avviso a chi invita quando riceve il premio, lettura del QR da iPhone (su Safari si cerca per nome o pettorale).
- **Non provato dal vivo**: accesso con Apple e Google, check-in, pubblicazione dei risultati, e tutti i flussi del 7 e 8 dicembre (iscrizione a pagamento, lista d'attesa, chat, club, import da CSV, messaggio agli iscritti): provati solo con le prove a secco e i test.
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
- **Prove dell'interfaccia**: `src/test/percorsi/` monta le schermate con un database finto (`src/test/dbFinto.ts`) e percorre i flussi di atleta e admin; `regole.test.ts` controlla parole vietate e chiavi uguali in italiano e inglese.
- **Annullare una pubblicazione** non toglie il premio dell'invito (credito e +100 XP restano).
- **Classifica dei club, frecce**: l'istantanea della settimana la scrive la prima lettura del lunedì; con `pg_cron` attivo si può fare con un lavoro pianificato (vedi intestazione dello script 31).
- **Simulazione del rating**: `bun run simula` (15 secondi, niente database) rifà un anno di gare finte con lo stesso calcolo del database, copiato in `scripts/simulazione-rating/motore.ts`; rapporto in `docs/07`. Se cambia il calcolo nel database va aggiornata anche la copia.
- **Regole copiate nel codice**: soglie, XP e premi sono anche nel codice dell'app; una nuova versione di `game_rules` non aggiorna l'interfaccia.
