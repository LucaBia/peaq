# PEAQ Race · note per Luca

Aggiornate al 9 dicembre 2026. Regole di gioco in `docs/01`, gara pilota in `docs/05`, decisioni in `docs/06` (le più recenti in cima), simulazione del rating in `docs/07`, confronto con Figma in `docs/08`.

## In breve

- `Giometto` contiene tutto `main` (che non è cambiato): il merge è diretto, senza conflitti.
- Il database vero «Peaq» (`fojkkqefafmfkalyjabp`) ha già gli script `docs/sql/` 01–49 e 51–54 (38 e 41 non esistono; il 50 va eseguito dopo la pubblicazione). Il sito pubblicato da `main` gira sullo stesso database e funziona ancora.
- Dentro: tutte le schermate di Figma «App Finale» e del pannello, iscrizione a pagamento con link esterno, lobby e check-in, club, foto della gara, regole di gioco versione 4.
- Build, `tsc` e 956 test passano. Il 9 dicembre: controllo completo con agenti (app, pannello, sito, database), rilettura indipendente delle correzioni, giro di tutte le pagine nel browser a misura di telefono, in italiano e in inglese.
- Gara pilota (31 gennaio 2027, staffetta alle Chiuse): pubblicata, conferme chiuse. Gli inviti partono entro il 16 dicembre.

## Da fare per andare online, in ordine

1. **Merge**: `git checkout main && git merge origin/Giometto && git push`. Niente rebase né force push (Lovable). **Prima degli inviti della gara pilota (16 dicembre)**: il sito di oggi non ha la conferma delle gare.
2. **Cloudflare**: `VITE_OAUTH_PROVIDERS=apple,google`, poi pubblicare.
3. **Subito dopo la pubblicazione**: eseguire `docs/sql/50-dopo-la-pubblicazione.sql` dall'editor SQL di Supabase (pronto e provato a secco il 9 dicembre, 7 controlli; **non prima**, perché fermerebbe il sito vecchio). Accende tre regole che il sito vecchio non rispettava: consenso obbligatorio per caricare i certificati, nome e cognome obbligatori alla prima gara (l'app nuova li chiede già), nessuno scrive più nella `waitlist` della landing. Poi registrarlo come `peaq_50_dopo_la_pubblicazione`. Se preferisci, lo esegue Giovanni con Claude appena gli dici che il sito è online.
4. **Controllo online**: Privacy, Termini e Cookie; schermata «Termini e Privacy» all'ingresso (versione 2026-12-09: tutti riaccettano); pannello › gara pilota › Iscritti. Poi la **prova dal vivo in 15 minuti** qui sotto, e Giovanni apre le conferme.
5. **Lovable**: allinearlo agli script 01–54. Sono stati eseguiti dall'editor SQL e registrati in `supabase_migrations.schema_migrations` come `peaq_NN_…`, non in `supabase/`.
6. **`types.ts`**: rigenerarlo e togliere i cast scritti a mano (`grep -rn "as DbFunction\|as never" src/lib`).
7. **Supabase**: piano Pro per i backup (oggi non ce n'è nessuno) e protezione dalle password rubate; repository privato. L'account di prova `…@peaqrace.test` è già stato cancellato il 9 dicembre (`docs/sql/prove/pulizia-account-di-prova-9-dicembre.sql`).

Finché non c'è il merge, il sito vecchio lavora sul database nuovo con qualche differenza: dal suo pannello una gara si crea solo in bozza, cambiare data o ora non sposta gli orari delle partenze, la gara pilota si elimina con un solo `confirm()`; la registrazione chiede ancora la nazionalità e accetta pettorali a 4 cifre; messaggi agli iscritti e avvisi nuovi non si vedono (non mandarne prima del merge).

## Prova dal vivo in 15 minuti (dopo il merge, due persone)

Il 9 dicembre Giovanni l'ha fatta da solo in locale sul database vero (gara di prova, conferma con nome e cognome, lobby, chat, check-in dal pannello, annullamento): tutto funziona; è servita a trovare il pettorale della lobby con la lega sbagliata, già corretto. Resta da rifare online in due, su peaqrace.com, con due telefoni:

1. **Accesso**: uno entra con Apple, l'altro con Google; poi uscire e rientrare con email e password.
2. **Gara di prova**: pannello › Eventi › nuova gara, corsa, 3 posti, una partenza, «Su invito», via tra 3 ore; «Pubblica»; Iscritti › «Apri le conferme».
3. **Conferma**: tutti e due confermano dalla pagina della gara (regolamento da spuntare; nome e cognome alla prima volta). Controllare «Partenza unica», il posto in «Le mie gare» e nel Profilo.
4. **Lobby**: l'avviso «lobby aperta» arriva entro 15 minuti; scriversi in chat; uno segnala un messaggio dell'altro; un annuncio fissato dal pannello › Lobby.
5. **Check-in**: dal pannello › Giorno di gara, su un telefono, cercare per pettorale e fare il check-in; l'atleta deve leggere «Check-in fatto».
6. **Pulizia**: annullare le due presenze, «Ritira dall'app». Una gara che ha avuto iscritti non si elimina dal pannello: resta in bozza.

Non entra in questa prova, perché cambia rating e XP veri: la pubblicazione dei risultati (provata a secco con `docs/sql/prove/gara-pilota.sql`; dal vivo alla prova generale del 24 gennaio).

## Poi: l'app per l'App Store

Deciso il 30 novembre: niente Android; per la pilota basta il sito sul telefono. Come costruire l'app (involucro del sito o app nativa) lo decidi tu. La tabella è stata confrontata il 9 dicembre con le [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) (tra parentesi il numero della regola). Le regole 4.8, 5.1.1 e 5.6.1 sono state lette in riassunto: rileggile prima di inviare l'app.

| Tema | Oggi | Per l'App Store |
|---|---|---|
| Contratti con il database | Ogni scrittura passa da funzioni `security definer`; le tabelle danno ai client solo `select` | Si riusano uguali |
| Testi | `src/lib/app/i18n.tsx`, italiano e inglese, separati dalla landing | Si riusano |
| Accesso (4.8) | Email e password, Apple, Google | Con Google serve anche un accesso equivalente che rispetti la privacy: «Accedi con Apple» c'è già. Aggiungere gli URL di ritorno dell'app in Supabase |
| Elimina account (5.1.1(v)) | Impostazioni › Elimina account, con scarico dei dati | Richiesto: c'è |
| Contenuti degli utenti (1.2) | Segnala, blocca, nascondi; risposta entro 48 ore; sospensione dal pannello; contatto peaqrace@gmail.com | Richiesti filtro, segnalazione, blocco e contatto: ci sono. Il filtro (script 49) rifiuta chat, post, nome del club, uscite e nome utente con una parola dell'elenco; l'elenco si cambia dal pannello › Segnalazioni › Parole vietate. Ferma solo la parola intera scritta giusta: le varianti si aggiungono a mano |
| Pagamenti (3.1.3(e)) | Link esterno (Stripe Payment Links), «pagato» segnato da un admin | L'iscrizione a una gara dal vivo è un servizio fuori dall'app: niente acquisti in-app. La via più sicura è pagare dentro l'app (Apple Pay o carta); un link verso una pagina esterna va verificato con Apple. Collegare il webhook di Stripe |
| Involucro di un sito (4.2) | Sito in React | Un'app che è solo il sito in una vista web rischia il rifiuto: servono funzioni da app (notifiche, fotocamera per il QR, pagamento nativo) |
| Notifiche (4.5.4) | Solo dentro l'app; preferenze già salvate in `notification_preferences` | Push (APNs): l'app deve funzionare anche senza; quelle promozionali solo con un sì esplicito e un modo per spegnerle (gli interruttori ci sono già) |
| Check-in | QR mostrato dall'atleta; lo staff su iPhone cerca per nome o pettorale | Lettura del QR con la fotocamera, con il testo che spiega perché si chiede il permesso (5.1.1(ii)); funzionamento senza rete (richiesta di Giovanni) |
| Privacy (5.1.1(i), 2.3) | Informativa e Termini in `docs/legale/`, raggiungibili dall'app, ancora da far vedere all'avvocato | Link all'informativa anche in App Store Connect; etichette privacy compilate in modo fedele |
| Età (2.3.6) | 18 anni compiuti, controllati alla registrazione | Rispondere con sincerità al questionario sull'età; immagini e testi della scheda adatti a tutti (2.3.8) |
| Revisione (2.1) | — | Un account dimostrativo già registrato per chi fa la revisione, con una gara di prova visibile |
| «Vota PEAQ» (5.6.1) | Non c'è | Solo con la finestra di sistema di Apple, mai obbligatoria |
| Link | `/confirm?next=…` (email), `/club/…` (inviti), pagine delle gare | Link universali verso l'app |

### Con Capacitor: cosa è già pronto (9 dicembre)

Provato: l'app gira come file statici, senza server. Tutte le schermate parlano solo con Supabase dal browser (le uniche rotte server sono le email di Lovable), quindi non c'è niente da riscrivere.

- **Costruzione**: `bun run build:app` (config `vite.config.app.ts`, modalità SPA di TanStack Start, più `scripts/prepara-app.mjs`) lascia in `.output/app` la cartella per Capacitor, con `index.html` (circa 5 MB). Servita come file statici apre «Benvenuto», registrazione, Privacy, e manda chi non ha fatto l'accesso da `/app/…` a `/welcome`, senza errori in console. Il sito continua a usare `bun run build`.
- **Sito o app** in un punto solo, `src/lib/app/platform.ts`: `isNativeApp()`; `siteOrigin()` (dentro l'app i link di email, inviti, condivisioni e calendario puntano a `https://peaqrace.com`, non a `capacitor://localhost`); dentro l'app `/` porta a `/app`, non alla landing.
- **QR del check-in**: `setNativeQrScanner(fn)` in `platform.ts`. Il pannello › Giorno di gara lo usa al posto di `BarcodeDetector`, che nella vista web dell'iPhone non c'è. Basta registrare il plugin una volta all'avvio.
- **Push**: `docs/sql/51-telefoni-per-le-notifiche.sql` (tabella `push_devices`, `register_push_device`, `unregister_push_device`; eseguito il 9 dicembre) e `src/lib/app/push.ts` (`pushDevices.register(token)`; l'uscita dall'account toglie il telefono da sola). Manca l'invio.
- **Margini dell'iPhone**: `viewport-fit=cover` e `env(safe-area-inset-*)` ci sono già.

### Con Capacitor: i passi per te (non provati, Capacitor non è installato)

1. `bun add @capacitor/core @capacitor/ios`, `bun add -d @capacitor/cli`, `npx cap init` con `webDir: ".output/app"`, poi `bun run build:app && npx cap add ios && npx cap sync`. La build legge le stesse `VITE_*` del sito (più `VITE_PUBLIC_URL` se il dominio cambia).
2. **Link universali** (`apple-app-site-association` su peaqrace.com per `/confirm`, `/reset-password`, `/club/`, `/app/`) e `App.addListener("appUrlOpen")` che porta il router a quel percorso: servono per i link delle email e per il ritorno dall'accesso.
3. **Accesso**: email e password funzionano così come sono. Apple e Google oggi passano da `signInWithOAuth` con ritorno su `https://peaqrace.com/confirm`: Google non accetta l'accesso dentro una vista web, quindi o si apre il browser di sistema e si torna con il link universale, o si usano i plugin nativi con `supabase.auth.signInWithIdToken`. In Supabase › Auth vanno aggiunti gli URL di ritorno.
4. **Sessione**: supabase-js la tiene nel `localStorage` della vista web, che iOS può svuotare. `src/integrations/supabase/client.ts` è generato da Lovable: lo storage nativo va chiesto a Lovable, non scritto a mano.
5. **QR e push**: plugin della fotocamera più `setNativeQrScanner`; plugin delle notifiche, permesso chiesto dopo un gesto dell'atleta (la schermata Notifiche c'è già), `pushDevices.register(token)`; una Edge Function con la chiave APNs che legge `notifications`, `notification_preferences` e `push_devices`. Testi `NSCameraUsageDescription` e simili in `Info.plist`.
6. **File scaricati**: «Scarica i miei dati», il file `.ics` del calendario, l'immagine di «Condividi» e i CSV del pannello usano `<a download>` con un blob, che nella vista web dell'iPhone non salva niente. Servono i plugin Filesystem e Share, oppure tenere il pannello admin solo sul sito.
7. **Revisione di Apple**: la tabella qui sopra; i testi della scheda, le etichette privacy e le note per chi fa la revisione sono in bozza in `docs/09-app-store.md`.

### Barra in basso con quattro voci (10 dicembre)

Profilo · Eventi · Classifiche · Club. La regola della voce accesa è in `src/lib/app/tabs.ts` (la barra è `src/components/app/TabBar.tsx`): «Club» su `/app/club`, `/app/club/discover` e tutto sotto `/app/clubs/…`; «Classifiche» su `/app/rankings` e su `/app/clubs` (la classifica dei club). `/app/club` mostra la pagina del proprio club (`ClubHome`, la stessa di `/app/clubs/$clubId`) oppure «Scopri i club» (`ClubDiscover`). Misurata a 320 px in italiano e in inglese. Figma ha ancora tre voci.

## Database

Per rifarlo da zero: `setup/supabase-schema.sql`, poi gli script in ordine. Ogni script dice in testa cosa fa e ha la sua prova a secco in `docs/sql/prove/` (dati finti, tutto annullato alla fine, admin `giometto`). `prove/gara-pilota.sql` è la prova generale della staffetta (66 controlli, rifatta il 9 dicembre); `prove/percorso-completo.sql` ripercorre tutta la storia.

| Script | Contenuto |
|---|---|
| `01`–`09` | Registro attività, classifica della città, seguire/bloccare/segnalare, struttura v1, gare su invito, elimina account, dati personali, pannello |
| `10`–`14` | Gare come righe di `events`, iscritti, punteggio (`game_rules`), statistiche, Komoot |
| `15`–`18` | Correzioni, Termini accettati, consenso foto, solo la propria lega, inviti entro 7 giorni |
| `19`–`22` | Iscrizione a pagamento e lista d'attesa, classifica della gara, lobby e check-in, club |
| `23`–`28` | «Non lo so», numeri degli Eventi, pannello, uscite di club, codici sconto, tessera e certificato per sport |
| `29`–`31` | Regole versione 4, correzione di una gara, assenze, griglie, sospensione, città «ospite», frecce dei club |
| `32`–`33` | Sicurezza (permessi espliciti, `search_path`), lavori automatici con `pg_cron` |
| `34`–`37` | `my_races()`, elimina account con gare in programma, club di un atleta, avvisi nuovi |
| `39`–`42` | Logo del club, pannello (stato delle gare, rating, grafico, registro 24 mesi), foto della gara |
| `43` | Controllo del 9 dicembre: privacy delle tabelle dei club, storage di foto e loghi, elimina account, chat cancellata dopo 30 giorni, punteggio dei club solo con chi ha corso |
| `44` | Controllo del 9 dicembre: pagamenti e crediti persi (`forfeited_at`), avviso «nuove gare» all'apertura delle iscrizioni, avvisi sempre visibili nell'app, «Togli dalla gara» per tutti gli stati |
| `45` | Decisioni del 9 dicembre: annullare una pubblicazione, almeno 5 classificati, risultato di un account eliminato, «Rimetti in gara» con i soldi (`race_credits.released_registration_id`) |
| `46` | `admin_event_weekly`: km a settimana degli iscritti, sola lettura |
| `47` | Casi limite (eseguito il 9 dicembre, prova a secco 27/27): gare con «data da definire» (rimborso e lista d'attesa), «Rimetti in gara» con uno sconto non più valido (`discount_gone`), sospensioni rimaste senza utente, segnalazioni su un post cancellato |
| `48` | Limiti rari (eseguito il 9 dicembre, prova a secco 31/31): una correzione che toglie il +100 della prima gara lo sposta sulla gara finita successiva; `admin_results` mostra anche i risultati senza nome e i salvataggi rifiutano un posto già loro (`place_taken_by_deleted`); `admin_club_detail` restituisce `logo_path` |
| `49` | Parole vietate (eseguito il 9 dicembre, prova a secco 37/37): tabella `blocked_words` (47 parole, nessun accesso dai client); `lobby_send`, `post_to_club`, `create_club`, `update_club`, `create_club_outing`, `update_club_outing` e `save_personal_info` rifiutano con `blocked_word` un testo nuovo o cambiato che contiene una parola dell'elenco; pannello: `admin_blocked_words`, `admin_add_blocked_word`, `admin_remove_blocked_word`. Il sito di `main` chiama solo `save_personal_info`: con una parola vietata mostra il suo errore generico |
| `50` | **Non ancora eseguito: va eseguito subito dopo la pubblicazione** (prova a secco 7/7 il 9 dicembre). Regola «Athletes add pending documents» con `consent_at is not null`; `peaq_name_required()` restituisce `true`; tolti il permesso di inserire e la regola di `waitlist` |
| `51` | Eseguito il 9 dicembre (prova a secco 9/9): telefoni per le notifiche push dell'app iPhone. Tabella `push_devices` (nessun accesso dai client), `register_push_device(token, piattaforma, lingua)`, `unregister_push_device(token)`. Il sito non le chiama |
| `52` | Identità ed eventi dei club (eseguito il 10 dicembre, prova a secco 44/44): colonne `clubs.description`, `website_url`, `cover_path`; `save_club_identity` e `set_club_cover` (solo capitano; descrizione con filtro delle parole vietate; copertina nel bucket `club-logos`, file `cover-…`); `admin_remove_club_cover`; `club_events` (uscite in programma e ultime 10 passate; chi non è membro non riceve ritrovo né partecipanti); `club_detail`, `public_club` e `admin_club_detail` con i campi nuovi (la pagina web mai con WhatsApp). Registro: `club.identity_save`, `club.cover_set`, `club.cover_remove` |
| `53` | Club più vivi (eseguito il 10 dicembre, prova a secco 28/28): tre funzioni di sola lettura. `club_numbers` (gare finite, km e podi dei membri di oggi negli ultimi 6 mesi; «In salita» sugli ultimi 30 giorni), `club_race_recaps` (riepiloghi delle ultime 10 gare, calcolati alla lettura: la pubblicazione dei risultati non è toccata), `club_next_race_members` (chi del club è iscritto alla prossima gara, solo per i membri) |
| `54` | Scopri e cerca i club (eseguito il 10 dicembre, prova a secco 22/22): una funzione di sola lettura, `discover_clubs(_discipline, _city_id, _query)`. Senza testo è l'elenco di `club_ranking` con in più città, descrizione e copertina; con almeno 2 caratteri cerca per nome in tutte le città e gli sport (senza distinguere maiuscole e accenti, massimo 30) |

- **Lavori automatici** (Supabase › Integrations › Cron): `peaq-lista-attesa`, `peaq-lobby-aperta` e `peaq-nuove-gare` ogni 15 minuti; `peaq-club-settimana` la domenica alle 23:05 UTC; `peaq-conservazione` ogni notte alle 02:30 UTC.
- **Firme cambiate** (ricreate con parametri facoltativi: le chiamate del sito vecchio funzionano): `register_for_event` (27), `report_athlete`, `lobby_report`, `admin_list_reports` (31).
- **Del tuo schema sono cambiati**: `events` (colonne, trigger, policy), un trigger su `athlete_ratings` e uno su `athlete_performance`, `review_document`, `admin_set_admin`, le funzioni della registrazione (stesse firme, con registro attività), le policy di storage.
- **Supabase › Authentication**: «Secure password change» acceso, password di almeno 8 caratteri con minuscole, maiuscole e numeri; email di accesso da `docs/email/` (generate da `scripts/email-di-accesso/genera.ts`), in italiano e inglese, via Resend, al massimo 100 all'ora. Negli URL di ritorno deve restare `https://peaqrace.com/**`.
- **Da decidere insieme**: i permessi predefiniti delle tabelle future (nascono aperte: chiuderle come in `02b` e `32`); l'estensione `pg_graphql`, che nessuno usa; `rls_auto_enable`, una funzione non nostra eseguibile da `anon`.

## Codice

Pagine in `src/routes/_authenticated/`, componenti in `src/components/app/` e `admin/`, servizi in `src/lib/app/` e `admin/`. Testi in `src/lib/app/i18n.tsx` (app e pannello) e `src/lib/i18n.tsx` (landing).

- **Route con `$eventId_`** (trattino basso): pagine a sé, non figlie della pagina gara.
- **Orari**: sempre in ora italiana (`RACE_TZ`); nel database UTC.
- **Termini e Privacy**: testi in `docs/legale/`; versione in `lib/app/legalVersion.ts` (cambiandola, tutti riaccettano).
- **Rating di partenza**: regola unica, dal profilo (tempo dichiarato). Il parametro `_start_from_league` resta nel database ma il pannello manda sempre `false`.
- **Gare con una sola partenza**: l'app e il pannello scrivono «Partenza unica» al posto della lega (`singleStart` in `lib/app/events.ts`).
- **«I miei sport»**: lascia correggere il tempo dichiarato come `peaq_performance_start` (script 29); se cambia la regola nel database, cambia anche `correctableSports` in `Account.tsx`. Con un posto in una gara futura con più partenze la correzione aspetta (`sportsHeldByRaces`, solo nell'app: il database non lo impedisce).
- **Spegnere i club**: `CLUBS_OPEN` in `lib/app/clubs.ts`.
- **Componenti comuni** (`components/app/ui.tsx`): `ButtonLink`, `Loading`, `Segmented`. Colore di una lega su bianco solo con `LEAGUE_TEXT`; i posti con `ordinal(n, lang)`; titoli delle schede da `lib/app/pageTitle.ts`.
- **Logo**: `Wordmark` e `LogoSymbol` in `components/peaq/logo.tsx`. La scritta è provvisoria.
- **Prove**: `src/test/percorsi/` percorre i flussi di atleta e admin con un database finto; `regole.test.ts` controlla parole vietate e chiavi italiano/inglese; `registro.test.ts` che ogni azione del registro abbia l'etichetta.
- **Chiavi nel browser**: elencate nella Cookie Policy (`peaq-lang`, `peaq-units`, `peaq-events-view`…).
- **Lint**: restano solo errori di formattazione (Prettier) e 5 avvisi di «spazi irregolari» nel codice che legge i CSV e in due prove.

## Punteggio

Calcolo nel database, regole in `game_rules` (versione 4; ogni gara salva la versione usata). Per cambiarle si aggiunge una versione. Pannello: Risultati › «Salva e calcola» › «Pubblica»; per correggere, «Correggi solo questa gara».

| Cosa | Regola |
|---|---|
| Partenza | Corsa: 10 km in 35' = 600, −15 al minuto (150–600). Bici: 2,0 W/kg = 150, +180 per W/kg. «Non lo so»: 150 / 250 / 350 / 450 dai km a settimana. Chi salta: 250. Bloccata dopo la prima gara |
| Variazione | K / (N − 1) × (reale − atteso); K = 60, 120 nelle prime 3 gare con rating; almeno 5 classificati |
| Correttivi | +5 nelle prime 5 gare con rating, solo a chi arriva; minimo partenza − 100; promozione con 3 gare protette; retrocessione 50 sotto la soglia |
| XP e Tappe | 100 a gara, 5/km corsa, 1/km bici, podio 60/40/25, 1 per punto (max 50), +100 prima gara, +150 promozione, +100 e una gara gratis a chi ha invitato · Tappa: 200 + 50 × (n − 1) |

Le stesse soglie e gli XP sono anche in `lib/app/rating.ts` e nella simulazione (`bun run simula`): se cambia il calcolo, vanno aggiornati.

## Da sapere

- **Non c'è ancora**: pagamento dentro l'app, notifiche push, chat in tempo reale (la lobby si rilegge ogni 10 secondi), filtri della ricerca gare, avviso a chi invita quando riceve il premio, check-in senza rete.
- **Non provato dal vivo** (solo prove a secco e test): accesso con Apple e Google, iscrizione a pagamento, lista d'attesa, chat, club e uscite, check-in, pubblicazione e correzione dei risultati.
- **A mano**: i certificati scaduti da cancellare (pannello › Documenti; «Da sistemare» li conta); i pagamenti «da pagare» (nessuna scadenza); la maglia della Tappa 10 e il numero 51–100 della Tappa 20.
- **Limiti noti, rari**:
  - Il +100 della prima gara si sposta solo su una gara finita successiva: se l'unica altra gara finita è precedente, una correzione lo fa perdere.
  - Un pari merito con il risultato di un account eliminato non si può inserire (`place_taken_by_deleted`); l'importazione da CSV non conosce quella riga, e il conflitto va sistemato a mano.
  - L'anteprima di una correzione non mostra lo spostamento del +100, che avviene alla pubblicazione.
  - Annullare una pubblicazione non toglie il premio dell'invito (scelta dell'8 dicembre).
- **Decisioni aperte** (in `docs/06`): le scelte «da confermare» prese costruendo e quello che è rimandato a dopo la pilota.
