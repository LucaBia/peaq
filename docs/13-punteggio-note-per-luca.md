# Sistema di punteggio: note per Luca

Aggiornato al 29 novembre 2026. Il calcolo di rating, leghe, XP e Tappe è nel database (`docs/sql/11-sistema-di-punteggio.sql`), con le regole in un solo punto (`game_rules`, versione 2). L'app e il pannello non calcolano niente: leggono.

## Da dove vengono le regole

- Notion, «Sistema di punteggio PEAQ (v1)», con la tabella «regole del rating, versione 2» dell'11 novembre.
- Google Drive, «Motore rating · come usarlo e perché queste regole» (motore TypeScript 0.3.0). Il motore non è stato copiato nel progetto: le stesse regole sono riscritte in SQL, perché le scritture su rating e XP passano solo da funzioni del database.
- `docs/01-prodotto-e-regole.md` per le decisioni più recenti (chi salta la domanda parte da 250).

Controllo: la prova a secco (`docs/sql/prove/11-prova-a-secco.sql`) rifà la gara del foglio «PEAQ · Kit gara pilota» (23 classificati a 300, eliminazione) e ottiene gli stessi numeri del foglio: 1° 300 → 365 e 547 XP, 2° 360 e 527, terzi a pari merito 349 e 357, sesti 332 e 294, diciottesimi 267 e 213.

## Le regole, in breve

| Cosa | Regola (versione 2) |
|---|---|
| Rating di partenza, corsa | 10 km in 35 minuti = 600; 15 punti in meno per ogni minuto in più; tra 150 e 600. Un tempo sui 5 km si moltiplica per 2,085 |
| Rating di partenza, bici | 2,0 W/kg = 150; 180 punti per ogni W/kg in più; tra 150 e 600 |
| Chi salta la domanda | 250 |
| Gruppo | Chi parte insieme (la partenza). Senza partenze, un gruppo solo |
| Atteso contro ogni avversario | 1 / (1 + 10^((Rj − Ri) / 200)) |
| Reale | 1 davanti, 0,5 pari, 0 dietro. I ritirati sono ultimi, pari tra loro |
| Variazione | K / (N − 1) × (reale − atteso), arrotondata. K = 60, e 120 nelle prime 3 gare |
| Benvenuto | +5 a ogni gara finita, nelle prime 10 gare |
| Pavimento | Mai sotto il rating di partenza meno 100 (il pavimento non alza mai un rating) |
| Minimo | 5 classificati nel gruppo; sotto, solo XP |
| Promozione | Immediata, 3 gare protette |
| Retrocessione | Solo 25 punti sotto la soglia, e mai durante le gare protette |
| XP | 100 gara finita · 5 per km di corsa o 1 per km di bici · 60 / 40 / 25 podio del gruppo · 2 per punto di rating guadagnato (massimo 100) · +100 prima gara · +150 promozione · ritirato: 30 più i km fatti |
| Tappe | Dalla Tappa n alla n+1 servono 200 + 50 × (n − 1) XP |

Non partito e squalificato: non cambia niente, nessun XP.

## Cosa c'è nel database

- `game_rules`: una riga, versione 2, attiva. Tutti i numeri qui sopra sono lì dentro (JSON): per cambiarli si aggiunge una versione nuova, non si tocca il codice.
- `athlete_ratings` (tabella tua): tre colonne nuove, `start_rating`, `rated_races`, `protection_left`. `provisional` e `placement_races_completed` restano allineati (le tue colonne non cambiano significato).
- **Due trigger sulle tue tabelle**: `peaq_ratings_start` (prima dell'inserimento in `athlete_ratings`: la riga nasce con il rating di partenza giusto invece di 300) e `peaq_performance_start` (dopo `athlete_performance`: quando l'atleta dichiara o corregge tempo o W/kg, il rating di partenza si aggiorna, finché non ha fatto gare). Se qualcosa va storto non fanno niente: la registrazione non si ferma mai per colpa loro. Le tue funzioni `set_discipline` e `save_performance` non sono state toccate.
- Chi era già registrato e non ha gare ha ricevuto il suo rating di partenza (un solo account: `giometto`, da 300 a 531 corsa e 546 bici, dai dati che aveva dichiarato).
- `results`: colonne `km`, `league_before`, `league_after`, `details` (righe degli XP e stato di prima, per poter annullare).
- `notifications`: tipo nuovo `race_result`, con `event_id`.
- Funzioni interne `peaq_…` (non chiamabili dall'app): `peaq_rules`, `peaq_league_for`, `peaq_stage_for_xp`, `peaq_start_rating`, `peaq_compute_event`.
- Funzioni per il pannello: `admin_save_results`, `admin_results`, `admin_publish_results`, `admin_unpublish_results`.

## Come si usa dal pannello

Admin › Eventi › la gara › **Risultati**.

1. Per ogni atleta in gara si sceglie l'esito (arrivato, ritirato, non partito, squalificato). Gara classica: il posto. Eliminazione: il posto sul podio (1, 2, 3) oppure il giro di uscita; chi esce nello stesso giro è a pari merito.
2. «Salva e calcola» mostra l'anteprima: posto, rating prima e dopo, lega, XP, Tappa. Non scrive niente sugli atleti.
3. «Pubblica i risultati» scrive rating, lega, XP, Tappa, storico, stato delle iscrizioni (`finished`, `dnf`, `dns`), salva la versione delle regole sulla gara e manda la notifica.
4. «Annulla la pubblicazione» rimette tutti com'erano. È rifiutata se uno degli atleti ha poi avuto un'altra gara pubblicata nello stesso sport.

**Gare con scelta della lega (la gara pilota).** C'è un interruttore, acceso in partenza: chi è alla prima gara parte dal rating della lega scelta (Valle 150, Collina 250, Passo 350) invece che dal rating del profilo. È la proposta di `docs/05`; spegnendolo vale il rating del profilo.

## Nell'app atleti

- Profilo, guida «Tappa» e profilo degli altri atleti usano la formula delle Tappe (`xpForNextStage`, `xpInStage` in `lib/app/rating.ts`).
- La pagina di una gara mostra «Il tuo risultato» (posto, rating, lega, XP) quando i risultati sono pubblicati.
- «Le mie gare», statistiche e grafico del rating leggevano già `results` e `rating_history`: ora si riempiono.

## Cosa non c'è, o è da confermare

- **«Non lo so» con i km a settimana** (150 / 250 / 350 / 450, mai sopra Passo): nella registrazione la domanda non esiste. Oggi chi non dà un tempo parte da 250.
- **+50 XP per ogni mese di fila con una gara** (18 novembre): non è nel motore e non è definito con precisione.
- **«Chi vince la sua partenza sale di lega»** (piano della gara pilota): con questi numeri succede solo in Valle (150 + 65 = 215). Collina e Passo richiederebbero una regola a parte.
- **Correzione di un risultato** quando ci sono gare successive: non decisa (`docs/06`); per ora si può solo annullare l'ultima gara.
- **Arrotondamento**: la variazione è arrotondata al numero più vicino, con le metà verso l'alto (come `Math.round` del motore). Il foglio di calcolo potrebbe arrotondare le metà negative verso il basso: differenza di un punto in casi rari.
- **Due assenze senza avviso**: lo stato «non partito» viene scritto, ma niente conta le assenze.
- **Classifica della gara visibile a tutti**: non c'è; ogni atleta vede il suo risultato (la visibilità dell'elenco dei partecipanti è una decisione aperta).
- **Importazione da CSV**: non c'è, i risultati si inseriscono nella tabella del pannello.
- Le due tabelle di conversione (tempo → rating, W/kg → rating) sono una prima stima, da ritoccare dopo le prime gare vere.
