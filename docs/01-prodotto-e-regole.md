# Prodotto e regole di gioco

Aggiornato al 16 dicembre 2026. Le decisioni più recenti vincono su quelle vecchie (le date sono indicate).

## In breve

- Gare brevi organizzate solo da PEAQ nella v1 (niente organizzatori esterni). Lancio a Milano e Padova.
- Oltre alle gare, gli atleti creano **sfide** tra loro, approvate una per una da PEAQ (15 dicembre, vedi sotto).
- **v1 con corsa e bici** (deciso il 25 novembre; prima era solo corsa). Un rating per sport.
- Età minima 18 anni.
- Niente stagioni nella v1 (gare gratis: massimo 3 all'anno; punti club: ultimi 6 mesi).
- Classifica solo per città nella v1 (la classifica d'Italia arriva dopo).
- Assistenza solo via email nella v1.

## Leghe

| Lega | Rating | Colore | Testo sopra il colore |
|---|---|---|---|
| Valle | 0–199 | #82D25A | nero |
| Collina | 200–349 | #F5C800 | nero |
| Passo | 350–499 | #F58214 | nero |
| Cresta | 500–649 | #E1232D | bianco |
| Vetta | 650–799 | #3CB4F0 | nero |
| PEAQ | 800+ | #0C3EF2 (blu dell'app) | bianco |

Protezioni scritte nell'app («Come funziona il rating», 21 novembre; numeri della versione 4, 8 dicembre): dopo una promozione 3 gare senza retrocedere; si retrocede solo 50 punti sotto la soglia; mai più di 100 punti sotto il rating di partenza; +5 a chi arriva nelle prime 5 gare con rating. Il tempo dichiarato si può correggere fino alla prima gara corsa in quello sport.

## Rating di partenza (18 novembre)

- Dal tempo sui 5 o 10 km (corsa) o dai W/kg (bici) dichiarati alla registrazione. Regola unica per tutte le gare, pilota compresa (9 dicembre).
- Con «Non lo so» si chiede quanto corri/pedali a settimana: 150 / 250 / 350 / 450 in base ai km. Chi salta parte da 250. Mai sopra Passo senza un tempo.
- Numeri della conversione (regole versione 2, 11 novembre): corsa, 10 km in 35 minuti = 600 e 15 punti in meno per ogni minuto in più, tra 150 e 600 (un tempo sui 5 km si moltiplica per 2,085); bici, 2,0 W/kg = 150 e 180 punti per ogni W/kg in più, tra 150 e 600. Sono una prima stima, da ritoccare dopo le prime gare vere.
- Le prime 3 gare spostano il rating più in fretta.

## Calcolo del rating dopo la gara (29 novembre)

Dal 29 novembre il calcolo è nel database con le regole versione 2 di Notion («Sistema di punteggio PEAQ») e della guida «Motore rating». I numeri sono qui sotto e nella tabella `game_rules` del database.

- Si confronta chi parte insieme: conta l'ordine d'arrivo, non il tempo. I ritirati sono ultimi, pari tra loro.
- Variazione = K / (N − 1) × (risultato reale − risultato atteso). K = 60, e 120 nelle prime 3 gare.
- Servono almeno 5 classificati nel gruppo; sotto, solo XP.
- Chi non parte o è squalificato: non cambia niente.

## XP e Tappe

- XP (10 novembre): 100 a gara finita + 5 per km di corsa o 1 per km di bici + 60 / 40 / 25 per il podio + 1 per ogni punto di rating guadagnato (versione 4, 8 dicembre; prima 2).
- Dettagli nel calcolo (regole versione 2): gli XP dei punti di rating valgono al massimo 50 a gara (versione 4; prima 100); il podio è quello del proprio gruppo di partenza; chi si ritira prende 30 XP più i km fatti.
- Bonus (18 novembre): prima gara +100 (dopo la prima gara si arriva subito alla Tappa 2), promozione +150. Il +50 XP per ogni mese di fila è tolto dalla v1 (8 dicembre).
- Tappe: dalla Tappa n alla n+1 servono 200 + 50 × (n − 1) XP (200 per la 2, 250 per la 3, …).
- Premi delle Tappe: 2 prossima gara a metà prezzo · 3 iscrizione anticipata di 24 h · 5 priorità in lista d'attesa · 6 annullamento gratis fino a 24 h prima · 8 una gara a metà prezzo · 10 maglia PEAQ in regalo · 12 una gara gratis · 15 iscrizione anticipata di 48 h · 18 un'altra gara gratis · 20 numero di pettorale da 51 a 100, assegnato da PEAQ su richiesta (da 1 a 50 ad amici, 8 dicembre). La maglia della Tappa 10 si consegna a mano: PEAQ scrive all'atleta per la taglia.
- Sconti e gare gratis non sono codici: sono crediti sull'utente, validi 12 mesi da quando si ricevono (2 dicembre), applicati al pagamento (il migliore si applica da solo; la gara gratis con un interruttore; il codice sconto si inserisce a mano).

## Inviti

- Un solo link personale per utente.
- L'invito vale solo per un account creato da meno di 7 giorni (2 dicembre).
- Quando l'amico invitato finisce la prima gara: chi ha invitato riceve una gara gratis e +100 XP (massimo 3 gare gratis l'anno; oltre, solo gli XP); l'invitato ha la prima gara a metà prezzo.
- Difese contro gli inviti finti: niente inviti incrociati, niente invito a chi ha già finito una gara, account nuovo (meno di 7 giorni).

## Gare, iscrizioni, giorno di gara

- Si parte solo con la propria lega (2 dicembre); una gara con una sola partenza, come la pilota, la accetta da tutti.
- Iscrizioni aperte 4 settimane prima; un giorno prima dalla Tappa 3, due giorni prima dalla Tappa 15.
- Iscrizioni chiuse 24 h prima del via. Cancellazione gratuita fino a 48 h prima (24 h dalla Tappa 6); dopo il termine si può annullare ma senza rimborso.
- Lista d'attesa: offerta valida 12 h, poi passa al successivo.
- Minimo di partecipanti: sotto il minimo alla scadenza, gara annullata e rimborso automatico.
- Lobby aperta da 24 h prima a 24 h dopo: briefing, griglie di partenza per lega, chat tra iscritti con «segnala» e «blocca», messaggi fissati dell'organizzatore.
- Check-in unico fatto dallo staff con il QR dell'app.
- Due assenze senza avviso: una settimana senza iscrizioni.
- Due certificati medici possibili (atletica e ciclismo) e una tessera sportiva; si possono saltare alla registrazione e aggiungere dopo. La tessera si può fare con PEAQ dall'app.
- Contatto di emergenza obbligatorio all'iscrizione.
- Consenso alle foto della gara.

## Sfide tra atleti (15 dicembre)

Decise il 15 dicembre, costruite e accese il 16 dicembre: gli atleti le vedono quando il sito nuovo è pubblicato. Il regolamento intero è nell'app («Leggi») e nell'allegato C dei Termini. I numeri sono stati provati con una simulazione lo stesso giorno (`docs/07`, «Sfide tra atleti»), e dopo la simulazione Giovanni ha aggiunto il limite di 50 punti e portato gli XP a 2 sfide al mese. Dettagli in `docs/06`.

- Un atleta crea una sfida di corsa (posto, giorno, ora, percorso) da Eventi › Sfide e invita chi vuole: link su WhatsApp, chi segue, il suo club. Può aprirla anche agli atleti della sua città con un rating vicino (± 60 punti).
- PEAQ approva ogni sfida dal pannello; se rifiuta scrive il motivo, e dopo 3 rifiuti la sfida non si può più mandare. Gli inviti partono subito: chi li riceve vede «In attesa di PEAQ».
- Due tipi. **Amichevole**: da 2 a 20 posti, il rating non si muove; la crea chiunque abbia il pettorale. **Con rating**: da 5 a 20 posti, il rating si muove la metà di una gara PEAQ (K 30 invece di 60, stessa formula); la crea solo chi ha finito una gara PEAQ. Niente uno contro uno con rating.
- Per il rating contano solo gli arrivati che hanno finito almeno una gara PEAQ: ne servono almeno 5, altrimenti la sfida vale come amichevole. Fino alla pilota quindi ci sono solo amichevoli.
- Al massimo 2 sfide con rating al mese per atleta. Tra una gara PEAQ e l'altra le sfide spostano il rating al massimo di 50 punti, in su o in giù, rispetto a com'era dopo l'ultima gara PEAQ; nel pannello un avviso quando le stesse persone fanno vincere sempre lo stesso.
- Per il resto una sfida con rating segue le regole di una gara: il pavimento, il cambio di lega con le stesse protezioni (ma senza i +150 XP della promozione), chi si ritira è ultimo. Non conta tra le prime 3 gare (K doppio) né per i +5 di benvenuto.
- XP: 50 a sfida finita, al massimo 2 sfide al mese; niente podio né bonus. Una sfida non dà punti al club.
- Si crea almeno 3 giorni prima. Al ritrovo chi l'ha creata fa il check-in con il QR del pettorale di ognuno: senza check-in non si entra nell'ordine d'arrivo. Dopo l'arrivo scrive l'ordine (conta l'ordine, non il tempo); gli altri lo confermano entro 24 ore, poi vale così. Con «Non è giusto» decide PEAQ, e intanto il rating resta fermo.

## Club

- Chiunque crea un club (uno a persona). Un utente sta in un solo club.
- Ruoli: capitano, vice, membro storico, membro. Bacheca scritta solo da capitano e vice.
- Il club entra in classifica da 3 membri. Punteggio = migliori 5 rating dei membri che hanno già una gara con rating (9 dicembre) + 10 punti per ogni gara finita da un membro (ultimi 6 mesi).
- Uscite riservate ai membri, che non contano per il rating.
- Identità del club (10 dicembre): nome, logo, uno di 7 colori, descrizione breve, immagine di copertina, link (WhatsApp solo per i membri, Instagram, Strava, sito web).
- Scheda «Eventi» sulla pagina del club (10 dicembre): le uscite, visibili anche a chi non è membro senza ritrovo né partecipanti.
- Segnala e nascondi club e post (richiesto da Apple).

## Notifiche che riportano nell'app (18 novembre)

Sorpasso in classifica (solo da chi segui o da chi ti sta subito sopra o sotto, massimo 3 a settimana), amici iscritti a una gara, riepilogo del lunedì alle 9:00, nuova Tappa, credito da invito. Ore di silenzio 22–08 tranne il giorno di gara. Massimo 2 push promozionali a settimana. Gli interruttori valgono per le notifiche sul telefono; dentro l'app gli avvisi si vedono sempre (9 dicembre).
