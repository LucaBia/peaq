# PEAQ Race · note per Luca

Aggiornate al 9 dicembre 2026. Regole di gioco in `docs/01`, gara pilota in `docs/05`, decisioni in `docs/06`, simulazione del rating in `docs/07`, confronto con Figma in `docs/08`.

## In breve

- `Giometto` è avanti a `main`, che non è cambiato: il merge è diretto, senza conflitti.
- Il database vero «Peaq» (`fojkkqefafmfkalyjabp`) ha già tutti gli script `docs/sql/` 01–46 (38 e 41 non usati). Il sito pubblicato da `main` gira su questo database e funziona ancora: ogni script è compatibile con il codice vecchio.
- Dentro: tutte le schermate di Figma «App Finale» e del pannello, iscrizione a pagamento, lobby e check-in, club, regole di gioco versione 4.
- Build, `tsc` e 844 test passano.
- 9 dicembre, sera: **regola unica del rating di partenza** (anche nella pilota ognuno parte dal suo profilo: tolto l'interruttore «Rating di partenza dalla lega scelta» da pannello › Risultati, `_start_from_league` sempre false), «Partenza unica» nelle gare con una sola partenza (`singleStart` in `lib/app/events.ts`), km a settimana degli iscritti (script 46), un solo interruttore «Nuove gare» (muove `new_races` e `new_events` insieme). Prova generale `docs/sql/prove/gara-pilota.sql` rifatta a secco con i valori nuovi.
- 9 dicembre, pomeriggio: **controllo completo con 25 agenti** (app, pannello, sito, database, giro nel browser; ogni problema verificato da uno scettico): 101 segnalati, 82 confermati, nessuno grave. Corretti nel codice e negli script 43, 44 e 45 (le decisioni di Giovanni), eseguiti il 9 dicembre. Dettagli in `docs/06`, «Controllo del 9 dicembre».
- 9 dicembre: tutte le pagine dell'app e del pannello confrontate con Figma (italiano e inglese) e controllate per l'accessibilità; le differenze chiare sono corrette, le scelte rimaste sono in `docs/08`. Le prove a secco del database tornano tutte, compreso il percorso completo (96 controlli).
- Gara pilota (31 gennaio 2027, staffetta alle Chiuse): pubblicata, conferme chiuse. Si aprono dopo gli inviti, entro il 16 dicembre.

## Da fare, in ordine

1. **Merge**: `git checkout main && git merge origin/Giometto`, poi `git push` (niente rebase né force push, per Lovable). **Va fatto prima degli inviti della gara pilota (entro il 16 dicembre)**: il sito pubblicato oggi non ha la conferma delle gare.
2. **Lovable**: allinearlo agli script 01–46. Sono stati eseguiti dall'editor SQL e registrati in `supabase_migrations`, non in `supabase/`.
3. **Cloudflare**: `VITE_OAUTH_PROVIDERS=apple,google`, poi pubblicare il sito.
4. **`types.ts`**: rigenerarlo e togliere i cast scritti a mano. Si trovano con `grep -rn "as DbFunction\|as never" src/lib`.
5. **Subito dopo la pubblicazione**, due regole che il sito vecchio non rispettava:
   - consenso obbligatorio ai certificati:
     `alter policy "Athletes add pending documents" on public.athlete_documents with check (user_id = auth.uid() and status = 'pending' and reviewed_by is null and reviewed_at is null and consent_at is not null and (storage_path is null or storage_path like auth.uid()::text || '/%') and organization is distinct from 'PEAQ');`
   - nome e cognome obbligatori alla prima gara (l'app nuova li chiede già):
     `create or replace function public.peaq_name_required() returns boolean language sql immutable set search_path = public as $$ select true $$;`
7. **Scelte del 9 dicembre**: tutte decise (`docs/06`, «Decise il 9 dicembre mattina»; dettagli in `docs/08`) e costruite la notte del 9 dicembre. La parte nel database è negli script 36, 37, 39, 40 e 42 (tabella sotto), provati a secco ed eseguiti il 9 dicembre. Gli altri lavori nel database sono per dopo la pilota.
6. **Controllo online**: pagine Privacy, Termini e Cookie; schermata «Termini e Privacy» all'ingresso (dall'8 dicembre tutti riaccettano); pannello › gara pilota › Iscritti.

## Prima della gara pilota

- **Prova generale fatta l'8 dicembre**: `docs/sql/prove/gara-pilota.sql` (a secco sul database vero, 66 controlli tutti come attesi, gara vera intatta) e `src/test/percorsi/garaPilota.test.tsx`. Dettagli e scelte in `docs/06`, in cima.
- **Link di conferma dell'email**: porta con sé la pagina aperta prima della registrazione (`/confirm?lang=it&next=/app/events/…`). Negli URL di ritorno di Supabase deve restare ammesso `https://peaqrace.com/**`.
- **Backup**: piano Pro di Supabase (25 $ al mese). Oggi non c'è nessun backup.
- **Repository privato.**
- **Lista d'attesa della landing** (non più usata): togliere ad `anon` l'inserimento in `waitlist`; in `setup/README.md` rimandare agli script `docs/sql/` e aggiungere `VITE_OAUTH_PROVIDERS`.
- **Account di prova** `…@peaqrace.test` (mai confermato, senza profilo): cancellalo se non serve.
- **Pettorali**: `claim_bib` accetta fino a 9999, l'app fa scegliere 101–999. Abbassa il limite se vuoi la stessa regola nel database.
- **Stripe**: Giovanni crea l'account; poi va collegato l'avviso automatico (webhook) che segna «pagato». Oggi lo segna un admin.

## Database

Per rifarlo da zero: `setup/supabase-schema.sql`, poi gli script in ordine. Ogni script ha la sua prova in `docs/sql/prove/` (dati finti, tutto annullato alla fine, admin `giometto`). `percorso-completo.sql` ripercorre tutta la storia in una volta: va rieseguito dopo ogni modifica alle funzioni.

| Script | Contenuto |
|---|---|
| `01`–`09` | Registro attività, classifica della città, seguire/bloccare/segnalare, struttura v1, gare su invito, elimina account, dati personali, pannello |
| `10`–`14` | Gare come righe di `events`, iscritti, punteggio (`game_rules`), statistiche, Komoot |
| `15`–`18` | Correzioni del controllo, Termini accettati, consenso foto, solo la propria lega, inviti entro 7 giorni |
| `19`–`22` | Iscrizione a pagamento e lista d'attesa, classifica della gara, lobby e check-in, club |
| `23`–`25` | «Non lo so» e regole v3, numeri degli Eventi, pannello (da sistemare, ricerca, numeri 1–100, messaggio agli iscritti) |
| `26`–`28` | Uscite di club, codici sconto, tessera PEAQ e certificato per sport |
| `29` | **Regole versione 4**, partenze unite, correzione di una sola gara, lista di controllo obbligatoria, premi degli inviti automatici |
| `30` | Gara annullata con avviso, assenze e pausa, posizioni in griglia, «Chi partecipa», programma e regole della gara, ritirati sul posto, nome e cognome (spento) |
| `31` | Sospensione, motivo e limiti delle segnalazioni, prossima gara nel profilo, città di casa e «ospite», frecce dei club, avviso della tessera |
| `32` | **Sicurezza** (8 dicembre): `has_role` solo con l'accesso; le 12 tabelle iniziali con i soli permessi che usano i due siti (senza accesso: leggere `cities` e iscriversi a `waitlist`; con l'accesso: leggere, più le scritture dirette che fanno i siti su `events`, `athlete_documents`, `onboarding_progress`, `notification_preferences`, `waitlist`); chiave esterna verso `auth.users` su queste ultime tre; `search_path` fisso su 5 funzioni |
| `33` | **Lavori automatici con `pg_cron`** (8 dicembre, estensione accesa): `peaq-lista-attesa` ogni 15 minuti (offerte scadute → posto al successivo), `peaq-club-settimana` la domenica alle 23:05 UTC (classifica dei club della settimana), `peaq-conservazione` ogni notte alle 02:30 UTC (segnalazioni e sospensioni tolte di più di 2 anni). Si vedono in Supabase › Integrations › Cron |
| `34` | **«Le mie gare»** (9 dicembre, scelta 6): funzione nuova di sola lettura `my_races()` (solo con l'accesso, solo i propri risultati pubblicati, mai i tempi): rating prima e dopo, se la gara l'ha mosso, leghe, promozione, XP e km di ogni gara. Prova a secco riuscita (12 controlli); eseguito il 9 dicembre |
| `35` | **Elimina account con gare in programma** (9 dicembre, scelta 8): `delete_my_account` e `forget_my_documents` uguali a prima, più il controllo interno `peaq_delete_blocker`: niente eliminazione con iscrizioni a gare non annullate e non ancora partite (`future_registrations`) o con un rimborso in sospeso (`refund_pending`). Prova a secco riuscita (23 controlli); eseguito il 9 dicembre |
| `36` | **Club di un atleta** (scelta 57): `athlete_club(_user_id)`, sola lettura, con le regole di privacy dell'elenco dei membri. Prova a secco 13/13; eseguito il 9 dicembre |
| `37` | **Avvisi nuovi** (scelte 15, 54, 67): `new_stage` con `xp_gained` e la gara (riconosciuta dal blocco della pubblicazione), tipi `lobby_open` (lavoro `peaq-lobby-aperta` ogni 15 minuti) e `new_race` (trigger sulle gare, preferenza `notification_preferences.new_races`, predefinita accesa); `my_notifications()` con le stesse colonne. Prova a secco 18/18; eseguito il 9 dicembre |
| `39` | **Logo del club** (scelta 22): `clubs.logo_path`, cartella pubblica `club-logos` (1 MB, jpg/png/webp, scrivono capitano e vice), `set_club_logo`, `club_logos()`, `admin_remove_club_logo`. Prova a secco 15/15; eseguito il 9 dicembre |
| `40` | **Pannello e registro** (scelte 28, 30, 34, 35, 45): `events.elevation_m` ed `events.terrain`, `admin_events_state()`, `admin_event_ratings()`, `admin_signups_14d()`, `peaq_cron_retention` che cancella anche il registro attività oltre 24 mesi. Prova a secco 21/21; eseguito il 9 dicembre |
| `42` | **Foto della gara** (scelta 23): tabella `race_photos`, cartella privata `race-photos`, `list_race_photos`, `add_race_photo`, `tag_race_photo` (solo con il consenso alle foto), `delete_race_photo`, `can_see_race_photos`. Prova a secco 19/19; eseguito il 9 dicembre |
| `43` | **Correzioni del controllo del 9 dicembre: privacy, club, storage** (eseguito il 9 dicembre, prova a secco 57/57): `club_members`, `club_outing_participants` e `club_posts` dalla tabella mostrano solo le proprie righe (il resto passa dalle funzioni); regola di lettura delle cartelle `race-photos` (atleti tramite `peaq_can_read_race_photo`, admin tutto) e `club-logos` (capitano, vice, admin), così `remove()` toglie davvero i file; `content_reports.reporter_id` e `account_suspensions.user_id` passano a `on delete set null`; `delete_my_account` cancella anche messaggi della lobby e post del club e archivia le segnalazioni su di loro; `peaq_cron_retention` cancella la chat 30 giorni dopo la chiusura della lobby; limite dei 50 «segui» contato sul registro; punteggio dei club solo con i membri che hanno `rated_races > 0` (decisione del 9 dicembre), anche per il posto nell'elenco e «Sei N°»; «Prossima gara insieme» non conta chi ha spento «Prossima gara»; account sospesi senza creare o cambiare club, logo e uscite; `save_club_week` solo con città vere; le funzioni della registrazione scrivono nel registro (`athlete.save_details` con `what`) |
| `44` | **Correzioni del controllo del 9 dicembre: gare, pagamenti, punteggio** (eseguito il 9 dicembre, prova a secco 56/56): colonne `forfeited_at` su `payments`, `race_credits`, `discount_redemptions` (persi con un annullamento tardivo: le chiusure dopo li ignorano); lavoro nuovo **`peaq-nuove-gare`** ogni 15 minuti (`peaq_cron_new_races`: l'avviso «nuova gara» arriva quando si apre la finestra d'iscrizione dell'atleta); `my_notifications` senza filtri sulle preferenze (gli interruttori valgono solo per il telefono, decisione del 9 dicembre); `events_guard` blocca anche l'inserimento di una gara già pubblicata (dal pannello di main le gare si creano in bozza); offerte della lista d'attesa mai oltre la chiusura e mai a chi è in pausa o sospeso; `admin_set_payment` accetta «paid» da «failed» (→ «to_refund»); `admin_set_registration` toglie dalla gara anche `pending_payment`, `waiting`, `offered` e conta i posti come `peaq_taken`; crediti non usabili due volte in parallelo; avviso «Nuova Tappa» senza gara per gli XP dell'invito; bonus della prima gara corretto con annullamenti e correzioni; avviso di assenza tolto con una correzione |
| `45` | **Decisioni dopo il controllo** (eseguito il 9 dicembre; prova a secco 28/28, colonna nuova `race_credits.released_registration_id`): annullare la pubblicazione con «rating dalla lega scelta» rimette rating e lega di prima; la lega scelta muove il rating solo con almeno 5 classificati; il risultato di un account eliminato resta come avversario fisso nelle correzioni; «Rimetti in gara» in una gara a pagamento rimette il pagamento «pagato» (o «da pagare» se già rimborsato) |
| `46` | **Km a settimana degli iscritti** (eseguito il 9 dicembre; prova a secco 6/6): `admin_event_weekly(_event_id)`, sola lettura per gli admin, le fasce «Non lo so» (`run_weekly_band`, `bike_weekly_band`) di chi è iscritto a una gara. Il pannello le mostra in Iscritti e nel file dei pettorali |

**Supabase › Authentication › Email** (8 dicembre): «Secure password change» acceso, password di almeno 8 caratteri con minuscole, maiuscole e numeri (come già l'app).

**Firme cambiate** (tolte e ricreate con parametri facoltativi, le chiamate per nome del sito vecchio funzionano): `register_for_event` (27), `report_athlete`, `lobby_report`, `admin_list_reports` (31). `admin_attention` vecchia rinominata `peaq_attention_base` (31). Il dettaglio è nell'intestazione di ogni script.

**Del tuo schema sono cambiati**: `events` (colonne, trigger, policy), un trigger su `athlete_ratings` e uno su `athlete_performance`, `review_document`, `admin_set_admin`, `save_personal_info` (stessa firma, con registro attività), le policy di storage dei documenti.

## Codice

Pagine in `src/routes/_authenticated/`, componenti in `src/components/app/` e `admin/`, servizi in `src/lib/app/` e `admin/`. Tutti i testi, italiano e inglese, in `src/lib/app/i18n.tsx`.

- **Route con `$eventId_`** (trattino basso): pagine a sé, non figlie della pagina gara.
- **Orari**: sempre in ora italiana (`RACE_TZ`).
- **Termini e Privacy**: testi in `docs/legale/`; versione in `lib/app/legalVersion.ts` (cambiandola, tutti riaccettano).
- **Browser**: chiavi salvate elencate nella Cookie Policy (`peaq-lang`, `peaq-units`, `peaq-events-view`…).
- **Spegnere i club**: `CLUBS_OPEN` in `lib/app/clubs.ts`.
- **Logo**: dall'8 dicembre è quello ufficiale di Figma («Grafica · Stili app» › «Tavola · logo»): linee di Betty e «peaq race» in Arimo. `Wordmark` (linee e scritta) e `LogoSymbol` (solo linee, schermate di avvio) in `components/peaq/logo.tsx` (esportati anche da `core.tsx`); aggiornati anche `public/favicon.svg` e `public/og.jpg`. La scritta è provvisoria: Giovanni ne sta scegliendo una nuova.
- **Prove**: `src/test/percorsi/` percorre i flussi di atleta e admin con un database finto; `regole.test.ts` controlla parole vietate e chiavi IT/EN; `registro.test.ts` che ogni azione del registro abbia la sua etichetta.
- **Kit `src/components/ui/`** (shadcn di Lovable): si usano solo `switch` e `sonner`.
- **Componenti comuni** (`components/app/ui.tsx`, dal 9 dicembre): `ButtonLink` per un link con l'aspetto del pulsante (mai più un `PrimaryButton` dentro un `Link`), `Loading` per la rotella con «Caricamento…» per i lettori di schermo, `Segmented look="white"`. Titoli delle pagine a 28 Regular come Figma.
- **Colori e posti**: testo nel colore di una lega su bianco solo con `LEAGUE_TEXT` (`lib/app/rating.ts`, tonalità scure); interruttori spenti e caselle vuote con `--control` #8A8F9C (3,2:1); i posti con `ordinal(n, lang)` di `lib/app/i18n.tsx` («5°» in italiano, «5th» in inglese).
- **Titoli nel browser**: tutti dal dizionario (`titles.*`, anche le pagine admin, con `noindex`) tramite `lib/app/pageTitle.ts`. La barra delle schede è solo testo, come Figma.

## Punteggio

Calcolo nel database, regole in `game_rules` (versione 4; ogni gara salva la versione usata). Per cambiarle si aggiunge una versione. Pannello: Risultati › «Salva e calcola» › «Pubblica»; per correggere una gara già pubblicata, «Correggi solo questa gara».

| Cosa | Regola |
|---|---|
| Partenza | Corsa: 10 km in 35' = 600, −15 al minuto (150–600). Bici: 2,0 W/kg = 150, +180 per W/kg. Chi salta: 250. Bloccata dopo la prima gara |
| Variazione | K / (N − 1) × (reale − atteso); K = 60, 120 nelle prime 3 gare con rating; almeno 5 classificati |
| Correttivi | +5 nelle prime 5 gare con rating, solo a chi arriva; minimo partenza − 100; promozione con 3 gare protette; retrocessione 50 sotto la soglia |
| XP e Tappe | 100 a gara, 5/km corsa, 1/km bici, podio 60/40/25, 1 per punto (max 50), +100 prima gara, +150 promozione, +100 e una gara gratis a chi ha invitato · Tappa: 200 + 50 × (n − 1) |

Le stesse soglie e gli XP sono anche nel codice (`lib/app/rating.ts`) e nella simulazione (`bun run simula`): se cambia il calcolo, vanno aggiornati.

## Da sapere

- **Controllo del 9 dicembre, codice** (dettagli nei commit «Unito il gruppo …» del 9 dicembre):
  - Registrazione: `signUp` scrive anche `legal` nei metadati; il passo 1 chiama `accept_legal` solo se è la versione attuale. `LEGAL_VERSION` è **2026-12-09** (Privacy e Termini allineati alle decisioni): tutti riaccettano al prossimo accesso. Con `onboarding_completed_at` `/onboarding` apre subito l'app; `/confirm` tiene `next` anche con il link scaduto.
  - Account sospeso: restano aperte `/app/settings` e `/app/privacy` (scaricare i dati, eliminare l'account). «I miei sport» lascia correggere il tempo come `peaq_performance_start` (script 29): se cambia la regola nel database, va cambiata anche `correctableSports` in `Account.tsx`.
  - Risultato: `resultsService.mine` legge anche `athlete_progression` per la Tappa giusta quando un invito viene premiato nella stessa pubblicazione. Nome e cognome si salvano rileggendo prima `my_details` (il contatto di emergenza non si perde).
  - Pannello: «Annulla la gara» conta iscritti, lista d'attesa e pagamenti e vuole il nome della gara scritto; «Togli dalla gara» anche per `pending_payment`, `waiting`, `offered`; `removeLogo` toglie il file da `club-logos`; la scheda Risultati usa la chiave `["admin","withdrawals",id]`; l'importazione CSV non mette «Non partito» a chi ha fatto il check-in.
- **Il sito di main sul database di oggi** (trovato dal controllo): dal suo pannello cambiare data o ora di una gara non sposta gli orari delle partenze, la gara pilota si elimina con un solo `confirm()`, la registrazione chiede ancora la nazionalità e il pettorale accetta 4 cifre. Tutto sparisce con il merge: un motivo in più per farlo prima degli inviti.

- **Non c'è ancora**: pagamento dentro l'app, notifiche push, chat in tempo reale (la lobby si rilegge ogni 10 secondi), filtri della ricerca gare, avviso a chi invita quando riceve il premio, lettura del QR da iPhone (su Safari si cerca per nome o pettorale), check-in senza rete (richiesta di Giovanni per dopo la pilota, decisione del 9 dicembre in `docs/06`).
- **Non provato dal vivo** (solo prove a secco e test): accesso con Apple e Google, iscrizione a pagamento, lista d'attesa, chat, club e uscite, check-in, pubblicazione e correzione dei risultati.
- **Lavori automatici**: dallo script 33 lista d'attesa, classifica dei club del lunedì e conservazione di segnalazioni e sospensioni vanno da soli. Restano a mano i **certificati da cancellare** (sono file: Supabase li cancella solo dallo Storage, quindi dal pannello; «Da sistemare» li conta) e i pagamenti «da pagare» (nessuna scadenza, decisione del 7 dicembre).
- **Messaggi agli iscritti** e avvisi nuovi: il sito vecchio non li mostra. Non mandarne prima del merge.
- **Annullare una pubblicazione** non toglie il premio dell'invito.
- **Sicurezza**: i quattro punti aperti sono chiusi dallo script 32 (`events` non si legge più senza accesso, quindi neanche `created_by`). Restano, da decidere insieme: i permessi predefiniti di Supabase per le **tabelle future** (nascono aperte ad `anon` e `authenticated`: chiuderle come in `02b` e `32`); l'estensione **`pg_graphql`**, che nessun sito usa (i 206 avvisi del Security Advisor sono quasi tutti le 160 funzioni dell'app e le 42 tabelle viste da GraphQL); la **protezione dalle password rubate** di Supabase, solo con il piano Pro; l'inserimento di `anon` in `waitlist` da togliere dopo il merge.
- **Email di accesso** (8 dicembre): i modelli di Supabase › Authentication › Emails sono quelli di `docs/email/` (generati da `scripts/email-di-accesso/genera.ts`: si cambia lo script, si rigenera e si incolla), in italiano e inglese con il logo ufficiale. La lingua viene da `lang` sull'account: l'app la scrive alla registrazione e quando cambia lingua (`authService.keepEmailLang`); senza, italiano. Il logo è `https://peaqrace.com/email/peaq-race.png` (`public/email/`): si vede dopo il merge. Accesi anche gli avvisi «password cambiata» e «email cambiata». Le email partono da Resend (SMTP), al massimo 100 all'ora (Authentication › Rate Limits, alzato da 30 l'8 dicembre per gli inviti della pilota); il webhook di Lovable (`src/routes/lovable/email/auth/webhook.ts`, `src/lib/email-templates/`) non è collegato al progetto vero.
- **Ancora a mano**: lint con 4875 errori di sola formattazione.
