# PEAQ Race · note per Luca

Aggiornato al 29 novembre 2026. Tutto quello che c'è nel branch `Giometto` rispetto a `main`, in un solo file (sostituisce i vecchi `docs/00` e `docs/07`–`13`, che restano nella cronologia di git). Regole di prodotto: `docs/01`. Decisioni da confermare: `docs/06`.

## 1. In breve

- App atleti rifatta da Figma, landing nuova, pannello admin in buona parte rifatto, sistema di punteggio nel database.
- **Sul database di peaqrace.com (Supabase «Peaq», `fojkkqefafmfkalyjabp`) sono stati eseguiti 16 script dall'editor SQL**, con il tuo via libera. Sono in `docs/sql/`. Nessuno è passato da Lovable.
- `tsc` e 35 test passano. `main` è già dentro il branch.
- Dati veri oggi: due atleti (`giometto`, che è admin, e `bettyfvb`), la gara pilota in bozza, nessun risultato pubblicato.

## 2. Cosa serve da te

1. **Decidere quando portare il branch su `main`.** Fino ad allora la gara pilota resta in bozza: `main` non conosce «data da fissare» e mostrerebbe la data indicativa come vera.
2. **Allineare Lovable**, se lo usi ancora per il database: gli script sono tra le migrazioni di Supabase ma non in `supabase/` né in `drizzle/`. `supabase/config.toml` punta ancora al vecchio progetto.
3. **Rigenerare `types.ts`** (dashboard › «Generating types»): è aggiornato al blocco 12. Dopo, togliere i due ripieghi: il cast `"athlete_stats" as DbFunction` in `lib/app/stats.ts` e `route_url` aggiunta a mano in `EventRow` (`lib/app/events.ts`) e `EventInput` (`lib/admin/extra.ts`).
4. **Cloudflare:** variabile di build `VITE_OAUTH_PROVIDERS=apple,google` (i provider in Supabase sono già attivi). Facoltativa `VITE_PUBLIC_URL` per i link di invito (se manca vale `https://peaqrace.com`).
5. **`AGENTS.md`:** due righe non sono più vere (lista d'attesa della landing, «la landing tiene il tema scuro»). Non toccato perché lo gestisce Lovable. `src/lib/waitlist.functions.ts` non è più usato.
6. **Rendere privato il repository** (lo chiede Giovanni).
7. Facoltativi, per sicurezza: `has_role(uuid, app_role)` è eseguibile anche da `anon` (chiunque può chiedere se un id è admin); le tue tabelle hanno ancora il permesso di lettura per `anon` che Supabase dà di suo (le protegge solo la RLS, che è scritta bene).

## 3. Database

### Script eseguiti (in ordine)

| Script | Cosa fa |
|---|---|
| `01` | `activity_log` e `log_activity` (interna); `city_ranking` |
| `02`, `02b` | Seguire atleti: `follows`, `athlete_blocks`, `athlete_reports` e funzioni (segui, conteggi, elenchi, ricerca, `athlete_public`, segnala, blocca); permessi espliciti |
| `03` | Struttura v1: 17 tabelle (`game_rules`, `event_waves`, `registrations`, `payments`, `race_credits`, `results`, `rating_history`, `event_jobs`, `lobby_messages`, club, inviti, `reserved_numbers`…) e 13 colonne facoltative su `events` |
| `04` | Correzioni di sicurezza: niente cancellazioni a cascata di iscrizioni e risultati, `unblock_athlete`, un solo risultato pubblicato per atleta e gara |
| `05` | Policy «Published events are public»: le gare **su invito** le vede solo chi ha fatto l'accesso |
| `06` | `delete_my_account()` (rifiuta gli admin; i risultati restano senza nome), `list_blocked()` |
| `07` | `athlete_details` (nome, cognome, contatto di emergenza), `athlete_settings` (privacy), `notifications`, inviti. Riscrive `athlete_visible`, `city_ranking`, `follow_athlete` perché rispettino la privacy |
| `08`, `09` | Pannello: `admin_overview`, `admin_list_reports`, `admin_review_report`, `admin_list_activity`; `admin_set_bib` (qualsiasi numero libero 1–9999) |
| `10`, `10b` | **La gara pilota è una riga di `events`**, non più codice. Colonne `date_tbd`, `signup_mode`, `signup_open`; trigger `events_log`; conferma della presenza (`event_signup`, `confirm_presence`, `cancel_presence`); iscritti dal pannello (`admin_list_registrations`, `admin_set_registration`, `admin_set_event_waves`, `admin_athlete_detail`); cartella `event-images`. Cancella `pilot_confirmations` |
| `11` | **Sistema di punteggio** (sezione 6): `game_rules` versione 2, colonne su `athlete_ratings` e `results`, due trigger per il rating di partenza, `admin_save_results`, `admin_results`, `admin_publish_results`, `admin_unpublish_results` |
| `12` | Correzioni dopo una rilettura completa: trigger `events_guard` (conferme chiuse se la gara non è pubblicata), partenze delle bozze non leggibili, errori chiari (`league_in_use`, `has_results`, `locked`, `not_onboarded`), inviti e notifiche più robusti |
| `13` | `athlete_stats(_user_id)`, sola lettura: storico del rating, gare, posizione in città e «ti segue» di un altro atleta. Mai tempi di gara; niente per chi non è visibile |
| `14` | `events.route_url`: link di un giro Komoot (solo `https://komoot.com|de/…/tour/<numero>`) |

### Da sapere

- **Cose tue toccate.** `events`: 17 colonne in più (tutte facoltative o con valore di partenza), trigger `events_log` e `events_guard`, condizione della policy pubblica. `athlete_ratings`: tre colonne e un trigger. `athlete_performance`: un trigger. Le tue funzioni non sono state modificate.
- **Regole seguite**, le stesse delle tue tabelle: RLS ovunque, l'app legge solo righe proprie o pubbliche, scritture solo da funzioni `security definer` che registrano in `activity_log`. Stati come elenchi chiusi, importi in centesimi, date in UTC.
- **Migrazioni.** Ogni script è registrato a mano in `supabase_migrations.schema_migrations` con il testo identico (nomi `peaq_…`).
- **Rifare da zero:** `setup/supabase-schema.sql` e poi gli script nell'ordine della tabella.
- **Il progetto non ha backup** (piano gratuito).
- **Come sono stati provati.** Ogni script è stato eseguito prima «a secco»: script senza `commit` più un test con atleti e gare finti che finisce con un errore voluto, così tutto viene annullato. I test dal blocco 10 in poi sono in `docs/sql/prove/` e si possono rieseguire. Il blocco 11 riproduce i numeri del foglio «PEAQ · Kit gara pilota».
- **Primo admin:** `giometto`, con una riga in `user_roles` scritta dall'editor. Gli altri si aggiungono dalla tua pagina «Admin».

## 4. App atleti

Pagine sottili in `src/routes/_authenticated/`, componenti in `src/components/app/`, servizi in `src/lib/app/`, testi in `src/lib/app/i18n.tsx` (italiano e inglese).

| Parte | Componenti e servizi | Note |
|---|---|---|
| Landing, accesso, registrazione | `/`, `/welcome`, `/signup`, `onboarding/` | Chi non è connesso arriva su `/welcome`. Solo aspetto e testi: chiamate, controlli e ordine dei passi sono i tuoi |
| Profilo | `Profile.tsx` | Testata nel colore della lega, rating, Tappa, prossime gare. In alto: lente, campanella con il numero dei non letti, ingranaggio |
| Eventi e pagina gara | `Events.tsx`, `events.ts`, `komoot.ts` | Solo gare pubblicate. Conferma della presenza per le gare gratuite con scelta della lega (`signup_mode = 'choose_league'`). «Il tuo risultato» dopo la pubblicazione. Scheda «Percorso»: la mappa di Komoot si carica solo dopo il tocco, perché è un altro sito con i suoi cookie |
| Classifiche | `Rankings.tsx`, `RankingsMountain.tsx`, `rankings.ts` | Montagna ed elenco, per città. In classifica chi ha almeno una gara che ha mosso il rating: oggi è vuota |
| I miei numeri, Le mie gare, Notifiche | `Stats.tsx`, `stats.ts`, `account.ts` | Grafico del rating, sei statistiche, record. Notifiche: nuovo follower e risultato pubblicato |
| Seguire atleti | `Athletes.tsx`, `AthleteProfile.tsx`, `social.ts` | Acceso (`SOCIAL_OPEN`). Il profilo di un altro atleta mostra rating, statistiche, grafico e ultime gare (`athlete_stats`) |
| Impostazioni | `Settings.tsx`, `Account.tsx`, `Documents.tsx` | Dati personali, sport, email, password, privacy (quattro interruttori fatti rispettare dal database), documenti, invita un amico, elimina account |
| Guide e tutorial | `Guides.tsx`, `Tutorial.tsx` | Rating, leghe, Tappa. I numeri delle regole sono copiati a mano nei testi e in `rating.ts`: se cambiano le regole vanno aggiornati anche lì |

Stati della conferma nella pagina gara: nessuno → «Conferma la presenza» (o un pulsante spento che dice perché); `confirmed` → card verde, cambia partenza, annulla; `checked_in` → «Check-in fatto»; `cancelled_by_admin` → pulsante spento; `finished` / `dnf` / `dns` → «Il tuo risultato».

## 5. Pannello admin

| Pagina | File | Cosa fa |
|---|---|---|
| Panoramica `/admin` | `admin.index.tsx` | Numeri, «Da fare», prossime gare |
| Eventi `/admin/events` | `admin.events.tsx` | Elenco con filtri e ricerca |
| Una gara `/admin/events/:id` | `admin.events_.$eventId.tsx`, `EventForm.tsx`, `EventRoster.tsx`, `EventResults.tsx` | **Dettagli** (tutti i campi, foto, percorso Komoot con anteprima, partenze per lega) · **Iscritti** (apri o chiudi le conferme, check-in, aggiungi e togli a mano, CSV) · **Risultati** (anteprima, pubblica, annulla) |
| Utenti `/admin/users` | `admin.users.tsx`, `AthleteSheet.tsx` | Scheda atleta, «Cambia pettorale» |
| Segnalazioni, Registro attività | `admin.moderation.tsx`, `admin.activity.tsx` | Gestisci o archivia (non sospende nessuno); ultime 200 righe del registro |

Chiamate in `src/lib/admin/extra.ts` e `results.ts`; pezzi grafici in `src/components/admin/`.

**Tuoi file cambiati:** `admin.events.tsx` riscritto (ora solo elenco; le gare si scrivono ancora direttamente su `events` con le tue policy). `admin.index.tsx` era un redirect, ora è la Panoramica. `admin.users.tsx`: filtri e scheda. `admin.admins.tsx`: chiede conferma prima di dare o togliere il ruolo. `components/admin/ui.tsx`, solo `AdminFrame`: menu a gruppi, Kanit e blu come nell'app. `lib/admin/api.ts` non toccato.

**Comportamenti:** con modifiche non salvate «Pubblica» è spento; una gara nuova non si crea due volte; le azioni che scrivono chiedono conferma; gli orari sono nel fuso del computer dell'admin; il CSV degli iscritti contiene email e contatti di emergenza.

## 6. Sistema di punteggio

Il calcolo è nel database (blocco 11); app e pannello leggono soltanto. Le regole sono in `game_rules` (JSON, versione 2): per cambiarle si aggiunge una versione, e ogni gara salva quella usata. Fonti: Notion «Sistema di punteggio PEAQ (v1)» e la guida «Motore rating» su Drive.

| Cosa | Regola |
|---|---|
| Rating di partenza | Corsa: 10 km in 35' = 600, −15 per ogni minuto in più, tra 150 e 600 (5 km × 2,085). Bici: 2,0 W/kg = 150, +180 per W/kg, massimo 600. Chi salta: 250 |
| Variazione | K / (N − 1) × (reale − atteso), con atteso = 1 / (1 + 10^((Rj − Ri) / 200)). K = 60, e 120 nelle prime 3 gare. Si confronta chi parte insieme; ritirati ultimi, pari tra loro |
| Correttivi | +5 a gara finita nelle prime 10; mai sotto il rating di partenza meno 100; servono 5 classificati nel gruppo, sotto solo XP |
| Leghe | Promozione immediata con 3 gare protette; retrocessione solo 25 punti sotto la soglia |
| XP | 100 gara finita · 5 per km di corsa o 1 di bici · podio 60 / 40 / 25 · 2 per punto di rating guadagnato (massimo 100) · +100 prima gara · +150 promozione · ritirato 30 più i km |
| Tappe | Dalla n alla n+1: 200 + 50 × (n − 1) XP |

- **Trigger sulle tue tabelle:** `peaq_ratings_start` (la riga del rating nasce con il valore giusto invece di 300) e `peaq_performance_start` (si aggiorna se l'atleta corregge tempo o W/kg, finché non ha gare). Se falliscono non fermano la registrazione. `set_discipline` e `save_performance` non sono toccate.
- **Dal pannello:** si inseriscono esito e posto (a eliminazione: podio o giro di uscita); «Salva e calcola» mostra l'anteprima senza scrivere; «Pubblica i risultati» scrive rating, lega, XP, Tappa, storico e notifica; «Annulla la pubblicazione» rimette tutto com'era, se nessuno ha gare successive.
- **Gara pilota:** un interruttore, acceso in partenza, fa partire chi è alla prima gara dal rating della lega scelta (Valle 150, Collina 250, Passo 350).

## 7. Cosa manca

- **Iscrizione a pagamento**, lista d'attesa, crediti, club, lobby: c'è solo la struttura (blocco 3). Oggi ci si iscrive dall'app solo alle gare gratuite con scelta della lega; alle altre l'admin aggiunge a mano.
- **Risultati:** importazione da CSV; correzione quando ci sono gare successive; classifica della gara visibile agli atleti.
- **Registrazione:** domanda «Non lo so» con i km a settimana; campo nome e cognome; consenso alle foto.
- **Regole non applicate:** +50 XP per mesi di fila; due assenze senza avviso; cambio città ogni 6 mesi; premi degli inviti automatici; avviso e rimborso per gara annullata.
- **Admin:** giorno di gara con QR, pagamenti, club, pagina delle regole di gioco.
- **App:** «Scarica i miei dati»; notifiche di lobby e sorpassi; filtro «Seguiti» e scelta della città nelle Classifiche; «Prossima gara» nel profilo degli altri (lasciata fuori apposta, vedi `docs/06`).
- Nessun limite di frequenza su segui, blocca e segnala.

## 8. Attenzioni

- **Privacy e Termini non sono pubblicati** (`LEGAL_PUBLISHED` spento), ma la registrazione chiede di accettarli. Vanno pubblicati prima di invitare atleti, con Komoot tra i contenuti di terze parti.
- Le foto `sport-run.jpg` e `sport-bike.jpg` sono provvisorie: **non sappiamo di chi sono i diritti**.
- La landing presenta anche funzioni non ancora nell'app (club, lobby, QR, pagamenti): scelta di Giovanni.
- Tutorial, FAQ e landing parlano della gara pilota con testi fissi: quando c'è la data vanno ritoccati a mano. «Leggi il regolamento» apre sempre quello della gara pilota.
- Descrizione e briefing di una gara sono un solo testo, quindi solo in italiano.
- Mettere una gara in «Annullato» non cambia lo stato degli iscritti e non avvisa nessuno. Cambiando foto, il file vecchio resta nella cartella.
- **Non provato dal vivo:** accesso con Apple e Google; blocca e segnala con due account; check-in, «Pubblica» e «Apri le conferme» su una gara vera; pubblicazione di risultati veri; salvataggi dalle Impostazioni. Tutto questo è coperto solo dalle prove a secco o da prove nel browser senza scritture.
