# Pannello admin: note per Luca

Aggiornato al 29 novembre 2026. Giovanni vuole il pannello come è disegnato su Figma (pagina «Admin», `975:196`) e pronto da usare. Il 28 novembre sono arrivate le pagine nuove, il 29 sono stati rifatti gli eventi e la gara pilota è passata dal codice al database.

## Pagine

| Pagina | File | Cosa fa |
|---|---|---|
| Panoramica (`/admin`) | `routes/_authenticated/admin.index.tsx` | Numeri (atleti, registrazioni non finite, prossime gare, iscritti), «Da fare» (documenti in attesa, segnalazioni aperte), prossime gare con iscritti, azioni rapide |
| Eventi (`/admin/events`) | `admin.events.tsx` | Elenco con foto, data o «Data da fissare», iscritti su posti, stato; filtri e ricerca. Una riga apre la gara |
| Una gara (`/admin/events/:id`, `/admin/events/new`) | `admin.events_.$eventId.tsx`, `components/admin/EventForm.tsx`, `EventRoster.tsx` | **Dettagli**: tutti i campi di `events` (foto, data da fissare, città, ritrovo, formato, distanza, anello, giri, posti, minimo, su invito, prezzo, come ci si iscrive, briefing) e le partenze per lega. **Iscritti**: conferme aperte o chiuse, conteggi per lega, check-in, aggiungi o togli a mano, CSV con contatto di emergenza. In alto: Pubblica, Ritira, Annulla, Elimina |
| Utenti (`/admin/users`) | `admin.users.tsx`, `components/admin/AthleteSheet.tsx` | Filtri, ricerca anche per pettorale, scheda dell'atleta (rating, dati, contatto di emergenza, documenti, gare), «Cambia pettorale» |
| Segnalazioni (`/admin/moderation`) | `admin.moderation.tsx` | Profili segnalati: «Segna come gestita», «Archivia», «Riapri». Non sospende nessuno |
| Registro attività (`/admin/activity`) | `admin.activity.tsx` | Le ultime 200 righe di `activity_log`, con ricerca. Sola lettura |
| Documenti, Admin | `admin.documents.tsx`, `admin.admins.tsx` | Le tue, non toccate |

Chiamate in `src/lib/admin/extra.ts`; pezzi grafici in `src/components/admin/extra.tsx` (card, filtri, pulsanti a pillola) e `form.tsx` (sezioni, campi, interruttori); testi nel blocco `admin` di `src/lib/app/i18n.tsx`. Funzioni del database in `docs/sql/08`, `09`, `10`, `10b` (vedi `docs/11`).

## Cosa è cambiato nei tuoi file

- `admin.events.tsx`: **riscritto**. Prima elenco e modulo in un foglio; ora solo l'elenco, il modulo è una pagina. Le gare si scrivono ancora direttamente su `events` con le tue policy (`adminExtra.saveEvent`, `patchEvent`, `deleteEvent`); un trigger registra ogni modifica.
- `admin.users.tsx`: filtri, colonna «Azioni», il nome utente apre la scheda.
- `admin.index.tsx`: era un redirect a `/admin/users`, ora è la Panoramica.
- `components/admin/ui.tsx`, solo `AdminFrame`: menu a gruppi (Gare, Persone, Sistema), voce attiva azzurra, sfondo `#f7f7f7`, `theme-athlete` accanto a `theme-app` (Kanit e blu anche nelle tue pagine), `AthleteTheme` attivo anche nell'admin (i fogli dal basso hanno lo stesso aspetto dell'app), tolto `overflow-x-hidden` da `main` perché bloccava la barra «Salva» fissa in basso.
- `components/app/ui.tsx`: `AthleteTheme` ora è esportato.
- `lib/admin/api.ts`: non toccato (le funzioni degli eventi lì dentro non sono più usate dalle pagine).

## Gara pilota e app atleti

- `pilotEvent()`, `PILOT_EVENT_ID`, `pilotService` e `PILOT_CONFIRM_OPEN` non esistono più. L'app legge solo `events` (con `event_waves`); la pagina di una gara mostra formato, partenze per lega e conferma in base ai campi della riga, non più perché «è la pilota».
- Resta `sampleEvent()` in `lib/app/events.ts`: una gara di esempio per i telefoni della landing, che non può leggere una gara su invito senza accesso.
- La gara pilota è nel database come **bozza** (vedi `docs/11`): finché non viene pubblicata, nell'app la pagina Eventi è vuota.
- Descrizione e briefing di una gara sono un solo testo, quindi solo in italiano.

## Cosa manca rispetto a Figma

Risultati e import (aspettano i parametri del rating), giorno di gara con QR (oggi il check-in è un pulsante nell'elenco iscritti), pagamenti, club, notifiche, contenuti, regole di gioco, statistiche, impostazioni.

## Da sapere

- Il CSV degli iscritti viene creato nel browser; contiene email e contatti di emergenza, quindi resta solo a chi è admin.
- «Pubblica», «Ritira», «Annulla», «Elimina», «Apri le conferme» e «Togli dalla gara» chiedono conferma con la finestra del browser.
