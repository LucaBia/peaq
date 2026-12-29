# PEAQ Race · note per Luca

Aggiornate al 16 dicembre 2026. Qui c'è solo quello che serve a te. Il resto: regole in `docs/01`, gara pilota in `docs/05`, decisioni in `docs/06` (le più recenti in cima), App Store in `docs/09`.

## Cose da fare in ordine

1. **Merge**: `git checkout main && git merge origin/Giometto && git push`. `Giometto` contiene tutto `main`, che non è cambiato: nessun conflitto. Niente rebase né force push (Lovable).
2. **Cloudflare**: `VITE_OAUTH_PROVIDERS=apple,google`, poi pubblicare.
3. **Dimmi quando il sito è online**: c'è uno script da eseguire subito dopo (il 50), lo faccio io. Poi facciamo insieme la prova in due da 15 minuti, qui sotto.
4. **Lovable**: allinearlo al database vero. Gli script `docs/sql/` 01–56 (tranne il 50, quello del punto 3) sono stati eseguiti dall'editor SQL di Supabase e registrati in `supabase_migrations.schema_migrations` come `peaq_NN_…`, non in `supabase/` (`supabase/config.toml` punta ancora al progetto vecchio).
5. **`types.ts`**: rigenerarlo e togliere i cast scritti a mano (`grep -rn "as DbFunction\|as never" src/lib`).
6. **App per iPhone con Capacitor**: più sotto, cosa è pronto e cosa resta.

Non mandare messaggi agli iscritti né creare gare dal pannello vecchio prima del merge: il sito di oggi lavora sullo stesso database ma non conosce le funzioni nuove.

## Cosa c'è nel branch

- Tutte le schermate di Figma «App Finale» e del pannello admin, in italiano e inglese.
- Gare con conferma gratuita e iscrizione a pagamento (link esterno), lista d'attesa, lobby con chat, check-in con QR, risultati e rating (regole versione 5, che per le gare sono uguali alla 4).
- Club: pagina con copertina, descrizione, eventi, numeri e riepiloghi; quarta voce «Club» nella barra in basso.
- Filtro delle parole vietate, segnalazioni, blocco, sospensione, elimina account.
- Sfide tra atleti, **accese il 16 dicembre** (decisione di Giovanni): pagine dell'app e del pannello, regolamento intero (anche allegato C dei Termini), Privacy e Termini nuovi (versione 2026-12-16, tutti riaccettano). Nel database sono già accese (script 56): **il merge le pubblica**. Scelte da confermare e limiti in `docs/06`.
- Build, `tsc` e 1008 test passano. Il database vero è già aggiornato e il sito di oggi continua a funzionare.

## Prova in due, 15 minuti (dopo il merge, su peaqrace.com, con due telefoni)

1. **Accesso**: uno con Apple, l'altro con Google; poi uscire e rientrare con email e password. Al primo accesso compare «Termini e Privacy» da riaccettare (versione 2026-12-16).
2. **Gara di prova** dal pannello: corsa, 3 posti, una partenza, «Su invito», via tra 3 ore; «Pubblica»; Iscritti › «Apri le conferme».
3. **Conferma** dalla pagina della gara, tutti e due (regolamento, nome e cognome alla prima volta).
4. **Lobby**: avviso «lobby aperta» entro 15 minuti; scriversi in chat; una segnalazione; un annuncio fissato dal pannello.
5. **Check-in** dal pannello › Giorno di gara: l'atleta deve leggere «Check-in fatto».
6. **Sfida**: uno crea un'amichevole (Eventi › Sfide, almeno 3 giorni dopo) e manda il link all'altro, che vede «In attesa di PEAQ»; il pannello › Sfide la approva con i cinque controlli; l'altro la accetta (regolamento mai già spuntato). Check-in e ordine d'arrivo si possono provare solo il giorno della sfida.
7. **Pulizia**: annullare le due presenze e «Ritira dall'app»; chi ha creato la sfida la annulla («Annulla la sfida»).


## App per iPhone con Capacitor

**Già pronto e provato**
- L'app gira come file statici, senza server: `bun run build:app` lascia in `.output/app` la cartella per Capacitor (`webDir`). Il sito continua a usare `bun run build`.
- `src/lib/app/platform.ts`: `isNativeApp()`; `siteOrigin()` (dentro l'app i link di email, inviti e condivisioni puntano a peaqrace.com); `setNativeQrScanner(fn)` per il lettore del QR al check-in. Dentro l'app `/` porta a `/app`.
- Push: tabella `push_devices` e `src/lib/app/push.ts` (`pushDevices.register(token)`; l'uscita dall'account toglie il telefono). Manca l'invio.
- Margini dell'iPhone (`viewport-fit=cover`, `safe-area-inset`) già a posto.

**Da fare insieme se vuoi**
1. Installare Capacitor e iOS, `npx cap init` con `webDir: ".output/app"`, `bun run build:app && npx cap add ios && npx cap sync`.
2. **Link universali** per `/confirm`, `/reset-password`, `/club/`, `/app/` e `appUrlOpen` che porta il router a quel percorso.
3. **Accesso con Apple e Google**: Google non accetta l'accesso dentro una vista web. O browser di sistema con ritorno dal link universale, o plugin nativi con `signInWithIdToken`. Aggiungere gli URL di ritorno in Supabase › Auth.
4. **Sessione**: sta nel `localStorage` della vista web, che iOS può svuotare. `src/integrations/supabase/client.ts` è generato da Lovable: lo storage nativo va chiesto a Lovable.
5. **Plugin**: fotocamera (poi `setNativeQrScanner`) e notifiche (poi `pushDevices.register`), con i testi dei permessi in `Info.plist`; una Edge Function con la chiave APNs per l'invio.
6. **File scaricati** («Scarica i miei dati», `.ics`, immagine di «Condividi», CSV del pannello): usano `<a download>`, che nella vista web dell'iPhone non salva. Servono Filesystem e Share, oppure il pannello admin resta solo sul sito.
7. **Link dal sito**: quando l'app è sull'App Store, mettere in Cloudflare `VITE_APP_STORE_URL=https://apps.apple.com/…` e pubblicare: i pulsanti principali del sito diventano «Scarica l'app» (`src/components/peaq/Cta.tsx`). Vuota, il sito resta com'è.
8. **Per la revisione di Apple** servono davvero notifiche push e lettura del QR (un'app che è solo il sito viene rifiutata), un account dimostrativo e la verifica del pagamento con link esterno. Tabella completa in `docs/09`.

## Da sapere sul codice

- Pagine in `src/routes/_authenticated/`, componenti in `src/components/app/` e `admin/`, servizi in `src/lib/app/` e `admin/`. Testi in `src/lib/app/i18n.tsx` (app e pannello) e `src/lib/i18n.tsx` (landing).
- **Ogni scrittura passa da una funzione del database** (`security definer`); le tabelle danno ai client solo `select`. Le funzioni non ancora in `types.ts` si chiamano con `as DbFunction` (`src/lib/app/rpc.ts`).
- **Orari** sempre in ora italiana (`RACE_TZ`); nel database UTC.
- **Termini e Privacy**: testi in `docs/legale/`, versione in `lib/app/legalVersion.ts` (cambiandola, tutti riaccettano). Oggi `2026-12-16`, con le sfide: dopo la pubblicazione tutti riaccettano.
- **Barra in basso**: la regola della voce accesa è in `src/lib/app/tabs.ts`. Per spegnere i club: `CLUBS_OPEN` in `lib/app/clubs.ts`.
- **Sfide**: interruttore `CHALLENGES_OPEN` in `lib/app/challenges.ts` (acceso dal 16 dicembre), più `peaq_challenges_on()` nel database (acceso con lo script 56; per rispegnerle in fretta, senza pubblicare, la riga scritta in testa allo script 56 con `select false`). Pagine in `routes/_authenticated/app.challenges*` e `admin.challenges*`, componenti `Challenge*.tsx` e `admin/Challenges.tsx`. Il lettore del QR del giorno di gara (`Camera` in `admin/RaceDay.tsx`) serve anche al loro check-in.
- **Punteggio**: calcolo nel database, regole in `game_rules` (versione 5 dal 16 dicembre: per le gare uguale alla 4, più i numeri delle sfide; ogni gara salva la versione usata); per cambiarle si aggiunge una versione. Le stesse soglie sono in `lib/app/rating.ts` e nella simulazione (`bun run simula`): vanno tenute allineate.
- **Prove**: `src/test/percorsi/` percorre i flussi di atleta e admin con un database finto.

## Da sapere sul database

- Per rifarlo da zero: `setup/supabase-schema.sql`, poi `docs/sql/` in ordine (38 e 41 non esistono). Ogni script spiega in testa cosa fa e ha la sua prova a secco in `docs/sql/prove/`.
- **Del tuo schema sono cambiati**: `events` (colonne, trigger, policy), un trigger su `athlete_ratings` e uno su `athlete_performance`, `review_document`, `admin_set_admin`, le funzioni della registrazione (stesse firme, con registro attività), le policy di storage. `register_for_event`, `report_athlete`, `lobby_report` e `admin_list_reports` hanno parametri facoltativi in più.
- **Lavori automatici** (Supabase › Integrations › Cron): `peaq-lista-attesa`, `peaq-lobby-aperta`, `peaq-nuove-gare`, `peaq-club-settimana`, `peaq-conservazione`, `peaq-sfide` (senza sfide non fa niente).
- **Supabase › Authentication**: password di almeno 8 caratteri con minuscole, maiuscole e numeri; email di accesso da `docs/email/`, via Resend; negli URL di ritorno deve restare `https://peaqrace.com/**`.
- **Da decidere insieme**: i permessi predefiniti delle tabelle future (nascono aperte: chiuderle come negli script `02b` e `32`); l'estensione `pg_graphql`, che nessuno usa; `rls_auto_enable`, una funzione non nostra eseguibile da `anon`.

## Cosa non c'è ancora

- **Sfide**: «Condividi» con l'immagine per le storie, le sfide nel grafico del rating e in «Scarica i miei dati», il check-in a mano senza QR né codice (sull'iPhone, dal sito, il QR di solito non si legge: si scrive il codice).
- Pagamento dentro l'app e avviso automatico di Stripe (oggi «pagato» lo segna un admin).
- Invio delle notifiche push; chat in tempo reale (la lobby si rilegge ogni 10 secondi); check-in senza rete.
- **Mai provato dal vivo**, solo con prove a secco e test: accesso con Apple e Google, iscrizione a pagamento, lista d'attesa, club, pubblicazione e correzione dei risultati, sfide (nella prova in due c'è il punto 6).
