# Pannello admin: note per Luca

Aggiornato al 28 novembre 2026. Giovanni vuole portare il pannello a come è disegnato su Figma (pagina «Admin», `975:196`), aggiungendo pagine nuove e toccando poco le tue.

## Cosa è stato aggiunto

| Pagina | File | Cosa fa |
|---|---|---|
| Panoramica (`/admin`) | `routes/_authenticated/admin.index.tsx` | Numeri (atleti, registrazioni non finite, prossime gare, confermati alla gara pilota), «Da fare» (documenti in attesa, segnalazioni aperte), prossime gare, azioni rapide |
| Gara pilota (`/admin/pilot`) | `admin.pilot.tsx` | Elenco dei confermati con partenza, conteggio per lega, download CSV, pulsante che **apre o chiude le conferme** per tutti senza deploy |
| Segnalazioni (`/admin/moderation`) | `admin.moderation.tsx` | Profili segnalati: «Segna come gestita», «Archivia», «Riapri». Non sospende nessuno |
| Registro attività (`/admin/activity`) | `admin.activity.tsx` | Le ultime 200 righe di `activity_log`, con ricerca. Sola lettura |

Chiamate in `src/lib/admin/extra.ts`, pezzi grafici in `src/components/admin/extra.tsx` (card con numero, filtri a pillola, pulsanti a pillola), testi nel blocco `admin` di `src/lib/app/i18n.tsx`. Funzioni del database in `docs/sql/08-…` (vedi `docs/11`).

## Cosa è cambiato nei tuoi file (commit separato)

- `src/components/admin/ui.tsx`, solo `AdminFrame`: menu a gruppi come su Figma (Gare, Persone, Sistema) con le voci nuove; voce attiva azzurra; sfondo `#f7f7f7`; aggiunta la classe `theme-athlete` accanto a `theme-app`, quindi **anche le tue pagine ora hanno Kanit e il blu come colore principale** (i pulsanti `bg-primary` sono blu). `PageHead`, `Panel`, `Badge` e gli altri sono uguali.
- `admin.index.tsx`: era un redirect a `/admin/users`, ora è la Panoramica.
- `admin.users.tsx` (29 novembre): una colonna «Azioni» con il pulsante «Cambia pettorale», che apre `BibSheet` (in `components/admin/extra.tsx`) e chiama `admin_set_bib` (`docs/sql/09`). Serve per dare agli invitati della gara pilota i numeri 101–140 e per assegnare i numeri da 1 a 100.
- `admin.events.tsx`, `admin.admins.tsx`, `admin.documents.tsx`: non toccati.

## Nell'app atleti

`PILOT_CONFIRM_OPEN` non esiste più. La pagina della gara pilota chiede al database se le conferme sono aperte (`pilotService.isOpen()` → `pilot_is_open()`), quindi l'interruttore del pannello vale subito per tutti.

## Cosa manca rispetto a Figma

Schede dell'evento e campi nuovi nel modulo (prezzo, formato, giri, punto di ritrovo: le colonne ci sono già), atleti di una gara, risultati e import, partenze per lega, giorno di gara, filtri degli utenti, pagamenti, club, notifiche, contenuti, regole di gioco, statistiche, impostazioni. Quasi tutte aspettano i flussi che ancora non esistono (iscrizioni, risultati, pagamenti).

## Da sapere

- I fogli che si aprono dal basso nelle tue pagine (per esempio «Assegna admin») tengono l'aspetto di prima, perché prendono il tema dal contesto di `AppFrame`.
- Il CSV della gara pilota viene creato nel browser; contiene le email, quindi resta solo a chi è admin.
