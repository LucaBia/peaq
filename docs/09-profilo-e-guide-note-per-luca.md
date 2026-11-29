# Profilo e pagine di spiegazione: note per Luca

Aggiornato al 28 novembre 2026.

## Cosa c'è nel codice

| File | Cosa fa |
|---|---|
| `src/routes/_authenticated/app.index.tsx` | Profilo: carica i dati come prima, poi mostra `ProfileScreen` |
| `src/components/app/Profile.tsx` | Profilo come in Figma (`1657:2295`): testata nel colore della lega con il numero di pettorale, card del rating con la scala delle leghe, card della Tappa, gare finite, prossime gare |
| `src/routes/_authenticated/app.rating.tsx`, `app.leagues.tsx`, `app.stage.tsx` | Pagine «Come funziona il rating», «Le leghe», «Tappa» |
| `src/components/app/Guides.tsx` | Grafica delle tre pagine |
| `src/lib/app/i18n.tsx` | Testi: blocchi `prof` e `guide`; «Livello» è diventato «Tappa» («Stage» in inglese) |
| `src/components/app/ui.tsx` | Aggiunto `BackHeader` (freccia indietro + titolo) |
| `src/lib/app/rating.ts` | Aggiunto `leagueRange` |

Il componente `Bib` non è più usato nel Profilo (resta nell'onboarding e nel tutorial). In alto nel Profilo c'è l'ingranaggio delle Impostazioni (`/app/settings`), dove sono finiti lingua ed esci; per gli admin resta lo scudo. Non ho toccato il database.

Aggiunti dopo, con la stessa struttura: `Settings.tsx` (Impostazioni, Lingua, Aiuto, FAQ, Regolamento), `Tutorial.tsx` (le sei pagine di «Come funziona PEAQ», usate da `IntroStep` e da `/how`), le pagine delle singole leghe in `Guides.tsx` e `/welcome`.

## Cose da allineare

- **Rating di chi salta la domanda**: fatto il 29 novembre. Il database dà 250 (`docs/sql/11`) e `PROVISIONAL_BASELINE` è 250. Le risposte «Non lo so» con i km a settimana (150 / 250 / 350 / 450) non ci sono ancora: manca la domanda nella registrazione.
- **Colori delle leghe**: sono quelli di Figma dentro `.theme-athlete`, che ora vale anche per landing e admin.
- **XP per ogni Tappa**: fatto il 29 novembre, 200 + 50 × (n − 1) (`xpForNextStage` in `rating.ts`, stessa formula del database).
- **Regole di gioco**: i numeri sono in `game_rules` (versione 2) e il calcolo è nel database. Restano copiati a mano nei testi delle guide (`i18n.tsx`) e in `rating.ts` (soglie delle leghe, formula delle Tappe): se cambiano le regole vanno aggiornati anche lì.

## Registrazione e spiegazioni come in Figma (28 novembre, ultimo commit)

Solo aspetto e testi. Le chiamate a `athleteService` e `authService`, i controlli e l'ordine dei passi sono quelli di prima.

| Dove | Cosa cambia |
|---|---|
| `ui.tsx` | `Field`: etichetta piccola dentro il riquadro (72 px, raggio 24), solo dentro `AppFrame`; con `labelAbove` o fuori da `AppFrame` resta com'era. `PrimaryButton`: a pillola, il tipo `ghost` è un link blu, solo dentro `AppFrame`. `Progress`: una barra sola con riempimento nero. `Title`: più grande, va a capo dove c'è `\n` nel testo, `bars` mette le sei lineette colorate. `BottomBar` senza riga sopra. `LeagueBars` nuovo |
| `styles.css` | Dentro `.theme-athlete` i pesi di Kanit di Figma: testo Light, `font-medium` = Regular, `font-semibold` e `font-bold` = Medium |
| Accedi (A4) | Lineette, «Password dimenticata?» a destra in blu, il pulsante subito dopo i campi, poi Apple e Google |
| Password e verifica email (A5, A7) | Lineette, testi di Figma, «Torna all'accesso», «Invia di nuovo» come link (il conto alla rovescia resta) |
| `PersonalStep` (A8) | Tolta la «@» davanti al nome utente; genere e nazionalità affiancati |
| `DisciplineStep` (A9) | Tre card grandi senza icone; quella scelta ha il bordo nero spesso e la spunta |
| `NumberStep` (A8b) | Riquadro grande, «Sceglilo tu per me», tre righe di spiegazione |
| `PerformanceStep` (A9b) | Minuti e secondi grandi senza riquadro, 5 km / 10 km a pillola, W/kg grande. Stessi controlli (`isPlausibleRun`, `isPlausibleWkg`) |
| `DocumentsStep` (A9c) | Nota blu sulle gare amichevoli; certificato e tessera sono card chiuse che si aprono su «Carica» / «Aggiungi» e mostrano i tuoi campi. Dopo l'invio la card si richiude |
| `BibStep` + `Bib.tsx` (A12) | Pettorale bianco con logo, lega e sport in alto, numero al centro, nome sulla fascia ondulata nel colore della lega. Le misure seguono la larghezza (unità `cqw`). Tolta la riga «Lega · provvisorio» sotto il pettorale |
| `NotificationsStep` (A13) | Niente interruttori: «Attiva le notifiche» salva le tre preferenze a `true`, «Non ora» a `false` (stessa `saveNotifications`) |
| Tappa (B7) | Card scura con il numero grande, percorso dei premi con la linea, tabella «Come guadagnare XP» |
| Rating (B8) e tutorial | Montagne delle leghe a due toni, titoli su due righe |

Testi: `common.continue` ora è «Avanti» (è usato solo nella registrazione). Tolte le chiavi non più usate (`ob.n.sub`, `ob.n.permanent`, `ob.perf.run/bike/time/wkg/wkgHint`, `ob.bib.league/athlete`, `ob.notif.newEvents/lobby/results`, `guide.stage.earnNote`).

**Lasciato fuori da Figma, perché serve il database o una pagina che non c'è:** campo «Nome e cognome» (A8); scelta «Non lo so» con i km a settimana (A9b); casella del consenso alle foto (A9c); «Richiedila» per la tessera PEAQ (resta la tua card «In arrivo»); quarto avviso «qualcuno ti supera in classifica» (A13); card «Invita un amico» e riga dei mesi di fila (B7); la frase «da Impostazioni › I miei sport» (A9).

**Da confermare:** la tabella degli XP in Tappa riporta i valori di Figma B7, compresi tre che non sono nelle decisioni scritte: prima gara +100, promozione +150, partito ma non arrivato +30 (vedi `docs/06-decisioni-aperte.md`). In A9b Figma scrive «parti da 250, in Collina»: ho scritto solo «parti in Collina», perché nel codice il valore è 300.

## Impostazioni: documenti, notifiche, password (28 novembre)

Nessuna funzione nuova nel database: sono le stesse chiamate della registrazione.

- **`/app/documents`** (dalle righe «Certificato medico» e «Tessera»): certificato e tessera si aggiungono anche dopo la registrazione. Le card e i form sono usciti da `DocumentsStep` e stanno in `components/app/Documents.tsx` (`DocumentsForm`), usato sia dal passo 5 sia dalle Impostazioni: stesso `uploadDocument` / `removeDocument`.
- **`/app/notifications`**: i tre interruttori (`new_events`, `lobby_opening`, `results`), salvati a ogni tocco con `saveNotifications`. Aggiunto `athleteService.loadNotifications` (una `select` sulla riga dell'utente): **controlla che la policy di lettura sulla propria riga ci sia** anche nel tuo database.
- **Cambia password**: pagina `/app/password` (vedi la tabella sotto); il link via email resta per chi è entrato con Apple o Google.
- **Pulsanti spenti**: nella registrazione il pulsante spento dice cosa manca («Scegli un nome utente», «Scegli uno sport», «Scegli un numero libero»…), con i colori della regola grafica (#4A4F5C su #EEF0F4), solo nell'app atleti.

## Statistiche, notifiche e resto delle Impostazioni (28 novembre sera)

Nessuna funzione nuova nel database: letture dalle tabelle del blocco 3 e le tue funzioni di sempre.

| Pagina | Cosa fa | Dati |
|---|---|---|
| `/app/stats` «I miei numeri» (Figma B2) | Pettorale, rating con barra verso la lega successiva, grafico del rating, card «Gare e risultati». Si apre da «Statistiche» nella card del rating del Profilo | `rating_history` e `results` pubblicati dell'atleta (`lib/app/stats.ts`): vuoti finché non c'è una gara, e la pagina mostra lo stato vuoto |
| `/app/inbox` Notifiche (B5) | Campanella nel Profilo: chi ha iniziato a seguirti e i risultati pubblicati | `my_notifications` (`docs/sql/07`, `11`) |
| `/app/personal` Dati personali (B4.2) | Data di nascita, genere, nazionalità, città; nome utente bloccato | `save_personal_info` con lo stesso nome utente |
| `/app/sports` I miei sport (B4.3) | Le tre card della registrazione | `set_discipline` (non cancella il rating dello sport lasciato) |
| `/app/email` Email (B4.9) | Link di conferma al nuovo indirizzo | `auth.updateUser({ email })` |
| `/app/password` Cambia password (B4.10) | Controlla la password attuale (`signInWithPassword`), poi `updateUser`; in fondo il link di reimpostazione per chi è entrato con Apple o Google | Supabase Auth |
| `/app/privacy` Privacy (B4.11) | Quattro interruttori (profilo pubblico, classifiche, nuovi follower, foto), atleti bloccati, link a Informativa e Termini quando pubblicati | `my_privacy`, `save_privacy`, `list_blocked` |

Nel Profilo, in alto a destra: lente (ricerca atleti, solo con `SOCIAL_OPEN`), campanella, ingranaggio. Su Figma ci sono campanella e ingranaggio; la lente l'ha chiesta Giovanni.

**Aggiunti dopo con `docs/sql/06`:** «Elimina account» in fondo alle Impostazioni (foglio di conferma, poi `athleteService.deleteAccount`) e «Atleti bloccati» con «Sblocca» nella Privacy. Figma dice anche «le iscrizioni vengono annullate e rimborsate»: non l'ho scritto, i rimborsi non esistono ancora.

**Aggiunti dopo con `docs/sql/07`** (servizio in `lib/app/account.ts`): nome, cognome e contatto di emergenza in Dati personali; quattro interruttori nella Privacy, fatti rispettare dal database; elenco dei nuovi follower nella campanella; `/app/races` «Le mie gare» (prossime e fatte); `/app/invite` «Invita un amico» con il link `/signup?invite=codice` (il codice resta nel browser e viene collegato al primo ingresso nel Profilo); record personali nelle statistiche. **Limiti:** i premi degli inviti non sono automatici (manca il passaggio dai risultati); le notifiche coprono solo i nuovi follower; l'interruttore «mostra nome e cognome» non c'è, perché il nome oggi non si mostra a nessuno.

**Vecchio elenco, in parte superato da quanto sopra:** gli interruttori della Privacy (profilo pubblico, classifiche, follower, foto, nome e cognome); «Scarica i miei dati»; nome e cognome e contatto di emergenza nei Dati personali; le notifiche vere nella campanella; «Le mie gare» (B3); «Invita un amico» (B7b); record personali nelle statistiche. «Unità» (B4.7) non l'ho fatta: oggi non cambierebbe niente nell'app. La frase «Puoi cambiare città una volta ogni 6 mesi» non c'è, perché il database non lo impedisce.

## Non ancora fatto

«Scarica i miei dati»; l'interruttore per mostrare nome e cognome; le notifiche di lobby, promozioni e sorpassi; i premi degli inviti in automatico; il limite al cambio di città. Tutto il resto dell'elenco che stava qui (campanella, statistiche, invita un amico, contatori, dati personali, privacy, elimina account) è stato fatto: vedi sopra.

**Tappe e rating (29 novembre).** Le soglie delle Tappe ora seguono la formula delle regole versione 2 (200 + 50 × (n − 1) XP), il rating di partenza viene dal tempo dichiarato (250 per chi salta) e dopo una gara pubblicata Profilo, statistiche e «Le mie gare» si riempiono da soli: vedi `docs/13`.
