# Branch `Giometto`: riepilogo per Luca

Aggiornato al 29 novembre 2026.

## In breve

App atleti presa da Figma, pannello admin in buona parte rifatto, sistema di punteggio nel database. **Sul database di peaqrace.com sono stati eseguiti 16 script** (`docs/sql/`, elenco e dettagli in `docs/11`): nessuna migrazione è passata da Lovable. `types.ts` è rigenerato dopo il blocco 12 (29 novembre); il blocco 13 ha aggiunto una funzione di lettura (`athlete_stats`) e il 14 la colonna `route_url` (percorso Komoot delle gare): sono usate con un cast finché i tipi non vengono rigenerati. `tsc` e 35 test passano. `main` è già dentro il branch.

## Cosa c'è

- **Landing nuova** (`/`): aspetto dell'app, tutte le funzioni della v1, pulsante che porta a `/signup` (la lista d'attesa non c'è più; la tabella `waitlist` resta).
- **Accesso e registrazione**: `/welcome`, Apple e Google, passi dell'onboarding come su Figma.
- **App**: Profilo, Eventi e pagina della gara (conferma della presenza, risultato), Classifiche, statistiche, notifiche, «Le mie gare», Impostazioni complete (dati personali, sport, email, password, privacy, documenti, invita un amico, elimina account), guide a rating, leghe e Tappa, tutorial.
- **Seguire atleti**: acceso (`SOCIAL_OPEN`).
- **Admin** (`docs/12`): Panoramica; Eventi con modulo completo, foto, partenze per lega, iscritti (check-in, aggiunta a mano, CSV) e **risultati**; scheda atleta e cambio pettorale; Segnalazioni; Registro attività. **`admin.events.tsx` è stato riscritto; `admin.users.tsx`, `admin.admins.tsx`, `admin.index.tsx` e `components/admin/ui.tsx` sono stati modificati.**
- **Gara pilota**: è una riga di `events`, in bozza, da pubblicare dal pannello. Non è più nel codice.
- **Sistema di punteggio** (`docs/13`): regole versione 2 in `game_rules`; rating di partenza dal tempo o dai W/kg dichiarati; calcolo di rating, leghe, XP e Tappe alla pubblicazione dei risultati.
- **Spente**: pagine legali (`LEGAL_PUBLISHED`).

## Cosa è stato toccato di tuo sul database

- `events`: 16 colonne in più, due trigger (`events_log`, `events_guard`), condizione della policy «Published events are public».
- `athlete_ratings`: tre colonne e un trigger; `athlete_performance`: un trigger. Servono al rating di partenza (`docs/13`).
- Le tue funzioni non sono state modificate.

## Cosa serve da te

1. **Allineare Lovable**, se lo usi ancora per il database: gli script sono registrati tra le migrazioni di Supabase ma non in `supabase/` né in `drizzle/`.
2. **Apple e Google:** variabile di build `VITE_OAUTH_PROVIDERS=apple,google` su Cloudflare (i provider in Supabase sono già attivi). Facoltativa: `VITE_PUBLIC_URL` per i link di invito (se manca vale `https://peaqrace.com`).
3. **`AGENTS.md`**: due righe non sono più vere (la lista d'attesa della landing e «la landing tiene il tema scuro»). Non l'ho toccato perché lo gestisce Lovable. `src/lib/waitlist.functions.ts` non è più usato.
4. **Decisioni da confermare**: elenco in `docs/06` (prima sezione).

## Da sapere

- Chi non è connesso arriva su `/welcome` invece che su `/auth`.
- Il sito online (`main`) non conosce «data da fissare»: la gara pilota resta in bozza finché questo branch non è online, altrimenti lì comparirebbe con la data indicativa.
- **Privacy e Termini non sono pubblicati**, ma la registrazione chiede di accettarli e l'app raccoglie già nomi, contatto di emergenza e consenso alle foto: da pubblicare prima di invitare gli atleti.
- Le foto `sport-run.jpg` e `sport-bike.jpg` sono provvisorie, messe da Giovanni: **non sappiamo di chi sono i diritti**. La gara pilota non ha ancora una foto sua.
- La landing presenta come parte di PEAQ anche funzioni non ancora nell'app (club, lobby, check-in con QR, pagamenti, lista d'attesa delle gare): scelta di Giovanni.
- Kanit, blu e colori delle leghe ora valgono per app, landing e admin.
- Il 29 novembre cinque agenti hanno riletto tutto il lavoro (database, admin, gare, account, testi): le correzioni sono nel blocco 12 e nei commit dello stesso giorno.
- Non provati dal vivo: registrazione con un account nuovo, accesso con Apple e Google, i pulsanti dell'admin che scrivono (tranne «Crea evento», il salvataggio di una gara e il caricamento di una foto), la pubblicazione di risultati veri, i salvataggi dalle Impostazioni, segui / blocca / segnala con due account.
