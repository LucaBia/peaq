# Pannello admin: note per Luca

Aggiornato al 29 novembre 2026. Giovanni vuole il pannello come è disegnato su Figma (pagina «Admin», `975:196`) e pronto da usare. Il 28 novembre sono arrivate le pagine nuove; il 29 sono stati rifatti gli eventi, la gara pilota è passata dal codice al database, è arrivata la scheda dei risultati e sono state fatte le correzioni di una rilettura completa.

## Pagine

| Pagina | File | Cosa fa |
|---|---|---|
| Panoramica (`/admin`) | `routes/_authenticated/admin.index.tsx` | Numeri (atleti, registrazioni non finite, prossime gare, iscritti), «Da fare» (documenti in attesa, segnalazioni aperte), prossime gare con iscritti, azioni rapide |
| Eventi (`/admin/events`) | `admin.events.tsx` | Elenco con foto, data o «Data da fissare», iscritti su posti, stato; filtri e ricerca. Una riga apre la gara |
| Una gara (`/admin/events/:id`, `/admin/events/new`) | `admin.events_.$eventId.tsx`, `components/admin/EventForm.tsx`, `EventRoster.tsx`, `EventResults.tsx` | **Dettagli**: tutti i campi di `events` (foto, data da fissare, città, ritrovo, formato, distanza, anello, giri, posti, minimo, su invito, prezzo, come ci si iscrive, briefing) e le partenze per lega. **Iscritti**: conferme aperte o chiuse, conteggi per lega, check-in, aggiungi, togli o cambia lega a mano, consenso alle foto, CSV con contatto di emergenza. **Risultati**: esito e posto (o giro di uscita) per ogni atleta, anteprima di rating, lega, XP e Tappa, pubblicazione e annullo (`docs/13`). In alto: Pubblica, Ritira, Annulla, Elimina |
| Utenti (`/admin/users`) | `admin.users.tsx`, `components/admin/AthleteSheet.tsx` | Filtri, ricerca anche per pettorale, scheda dell'atleta (rating, dati, contatto di emergenza, documenti, gare), «Cambia pettorale» |
| Segnalazioni (`/admin/moderation`) | `admin.moderation.tsx` | Profili segnalati: «Segna come gestita», «Archivia», «Riapri». Non sospende nessuno |
| Registro attività (`/admin/activity`) | `admin.activity.tsx` | Le ultime 200 righe di `activity_log`, con ricerca. Sola lettura |
| Documenti, Admin | `admin.documents.tsx`, `admin.admins.tsx` | Le tue, non toccate |

Chiamate in `src/lib/admin/extra.ts` e `results.ts`; pezzi grafici in `src/components/admin/extra.tsx` (card, filtri, pulsanti a pillola) e `form.tsx` (sezioni, campi, interruttori); testi nel blocco `admin` di `src/lib/app/i18n.tsx`. Funzioni del database in `docs/sql/08`, `09`, `10`, `10b`, `11`, `12` (vedi `docs/11`).

## Cosa è cambiato nei tuoi file

- `admin.events.tsx`: **riscritto**. Prima elenco e modulo in un foglio; ora solo l'elenco, il modulo è una pagina. Le gare si scrivono ancora direttamente su `events` con le tue policy (`adminExtra.saveEvent`, `patchEvent`, `deleteEvent`); un trigger registra ogni modifica.
- `admin.users.tsx`: filtri, colonna «Azioni», il nome utente apre la scheda.
- `admin.index.tsx`: era un redirect a `/admin/users`, ora è la Panoramica.
- `components/admin/ui.tsx`, solo `AdminFrame`: menu a gruppi (Gare, Persone, Sistema), voce attiva azzurra, sfondo `#f7f7f7`, `theme-athlete` accanto a `theme-app` (Kanit e blu anche nelle tue pagine), `AthleteTheme` attivo anche nell'admin (i fogli dal basso hanno lo stesso aspetto dell'app), tolto `overflow-x-hidden` da `main` perché bloccava la barra «Salva» fissa in basso.
- `components/app/ui.tsx`: `AthleteTheme` ora è esportato.
- `admin.admins.tsx`: prima di dare o togliere il ruolo di admin chiede conferma con il nome utente; gli errori si vedono dentro il foglio.
- `lib/admin/api.ts`: non toccato (le funzioni degli eventi lì dentro non sono più usate dalle pagine).

## Gara pilota e app atleti

- `pilotEvent()`, `PILOT_EVENT_ID`, `pilotService` e `PILOT_CONFIRM_OPEN` non esistono più. L'app legge solo `events` (con `event_waves`); la pagina di una gara mostra formato, partenze per lega e conferma in base ai campi della riga, non più perché «è la pilota».
- Resta `sampleEvent()` in `lib/app/events.ts`: una gara di esempio per i telefoni della landing, che non può leggere una gara su invito senza accesso.
- La gara pilota è nel database come **bozza** (vedi `docs/11`): finché non viene pubblicata, nell'app la pagina Eventi è vuota.
- Descrizione e briefing di una gara sono un solo testo, quindi solo in italiano.

## Come si comporta la pagina di una gara

- Con modifiche non salvate, Pubblica, Ritira e Annulla sono spenti («Salva prima di pubblicare»), il modulo resta montato quando si cambia scheda, e uscire dalla pagina chiede conferma.
- Una gara nuova non si può creare due volte: l'identificativo viene tenuto e riusato se il salvataggio va ripetuto.
- Le partenze si riscrivono solo se cambiano. Il database rifiuta di togliere una lega che ha atleti (`league_in_use`) e di cambiare le partenze dopo aver inserito i risultati (`has_results`).
- «Conferme aperte» si mostra solo se la gara è pubblicata, prevede la conferma dall'app e l'interruttore è acceso; ritirare la gara le chiude (trigger `events_guard`).
- I campi numerici accettano solo numeri interi (o decimali per km e prezzo) e dicono quale campo è sbagliato.
- Il CSV degli iscritti è fatto per Excel in italiano (`;`, BOM), contiene solo chi è in gara, lo stato tradotto e il consenso alle foto.

## Cosa manca rispetto a Figma

Importazione dei risultati da CSV, giorno di gara con QR (oggi il check-in è un pulsante nell'elenco iscritti), pagamenti, club, notifiche, contenuti, pagina delle regole di gioco (i numeri sono in `game_rules`, si leggono dal database), statistiche, impostazioni.

## Da sapere

- Il CSV degli iscritti viene creato nel browser; contiene email e contatti di emergenza, quindi resta solo a chi è admin.
- «Pubblica», «Ritira», «Annulla», «Elimina», «Apri le conferme», «Togli dalla gara», «Pubblica i risultati» e «Annulla la pubblicazione» chiedono conferma con la finestra del browser.
- Provato dal vivo il 29 novembre con l'account admin: tutte le pagine, la creazione e il salvataggio di una gara. La scheda Risultati è stata provata nel browser con dati finti iniettati nella pagina (nessuna scrittura); il calcolo vero è coperto dalla prova a secco del blocco 11. Nessun risultato vero è stato pubblicato.
- Orari: il modulo legge e scrive gli orari nel fuso del computer dell'admin; una partenza dopo mezzanotte viene salvata nel giorno della gara.
