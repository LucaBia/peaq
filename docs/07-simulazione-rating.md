# Simulazione del rating: le regole reggono?

Scritto l'8 dicembre 2026. Sono **proposte da decidere, non decisioni**: nessuna regola, nessuno script del database e niente dell'app è stato cambiato.

Ho fatto correre al computer un anno di gare finte (solo corsa) in città da 100, 300 e 1.000 atleti, con lo stesso calcolo del database (regole versione 3). Ogni atleta finto ha una «forza vera» nascosta (il suo tempo reale sui 10 km), dichiara un tempo più o meno giusto, corre più o meno spesso, ogni tanto non si presenta o si ritira. Poi ho guardato se il rating finisce per dire la verità.

## In breve

1. **Il rating funziona.** Chi dichiara un tempo sbagliato viene rimesso al posto giusto in 2–3 gare; dopo un anno la classifica della città è quasi nell'ordine della forza vera (0,96 su 1; alla registrazione era 0,80).
2. **K 60 e K 120 nelle prime tre gare sono scelti bene.** Senza il K doppio servono il doppio delle gare per correggere una dichiarazione sbagliata; con un K ancora più alto il rating di chi aveva dichiarato giusto comincia a ballare. Non li toccherei.
3. **Il problema vero è al lancio, con pochi atleti.** In una città da 100 atleti e due gare al mese, **una gara corsa su tre non muove il rating**, perché in quella partenza ci sono meno di 5 classificati. Valle e Cresta sono quasi sempre sotto i 5. A 300 atleti il problema quasi sparisce (4%).
4. **Vetta si blocca da sola, PEAQ resta vuota.** Chi arriva in Vetta trova 2–3 persone alla partenza: 8–9 partenze di Vetta su 10 non muovono il rating, quindi da lì non si sale più. Dopo un anno in PEAQ non c'è nessuno (un atleta ogni cinque città da 1.000); dopo tre anni meno dell'1%.
5. **Il rating medio sale di circa 26 punti a testa in un anno**, quasi tutto per i +5 di benvenuto (22 punti su 26). Non rovina la classifica, ma sposta tutti un po' in su. Il pavimento a −100 pesa poco (ferma il 3% degli atleti).
6. **Dichiararsi lenti apposta conviene.** Un atleta forte che dichiara 70' sui 10 km fa 6 volte i podi di uno onesto (4,2 contro 0,7 in un anno) e prende il 39% di XP in più. Ritirarsi apposta o saltare le gare invece non conviene.
7. **La Tappa 2 arriva dopo la prima gara per tutti**: quindi la seconda gara è a metà prezzo per tutti, e nel primo anno PEAQ rinuncia a circa l'8% degli incassi. Le Tappe alte sono lontanissime: la 10 dopo circa 22 gare, la 20 dopo circa 76.
8. **Le leghe basse sono poco omogenee.** In una partenza di Valle tra i veloci e i lenti ci sono 18 minuti sui 10 km, in Passo 9. Collina migliora da sola durante l'anno (da 17 a 12 minuti), Valle no.

## Come leggere i numeri

- **Rating giusto** di un atleta: quello che avrebbe se la classifica della città fosse in ordine di forza vera. «Vicino» vuol dire entro 50 punti (un terzo di lega).
- **In classifica**: chi ha fatto almeno una gara che ha mosso il rating.
- Tutti i numeri sono medie su più città simulate uguali (30 da 100 atleti, 12 da 300, 6 da 1.000). Tabelle complete in `scripts/simulazione-rating/risultati/tabelle.md`.
- Per rilanciare: `bun run simula` (15 secondi, riscrive tabelle e CSV in `scripts/simulazione-rating/risultati/`). Le regole da provare sono in `regole.ts`, le ipotesi sugli atleti in `ipotesi.ts`, le varianti in `misure.ts`.

## 1. Quante gare servono perché il rating dica la verità?

Città da 1.000 atleti. Distanza media dal rating giusto, in punti.

| Cosa ha dichiarato | Prima della prima gara | Dopo 1 gara | Dopo 3 | Dopo 5 | Gare per avvicinarsi (mediana) | 9 atleti su 10 entro |
|---|---|---|---|---|---|---|
| Un tempo giusto (entro il 5%) | 24 | 23 | 25 | 22 | 0 | 1 gara |
| Più lento del vero | 90 | 56 | 22 | 17 | 1 | 3 gare |
| Più veloce del vero | 69 | 46 | 30 | 28 | 1 | più di 5 |
| «Non lo so» | 65 | 43 | 26 | 21 | 1 | 3 gare |
| Ha saltato la domanda | 97 | 68 | 36 | 25 | 1 | 5 gare |

Lettura: in tre gare quasi tutti sono a posto. I più lenti a sistemarsi sono chi si è dichiarato più veloce (uno su otto è ancora lontano dopo 6 gare) e chi ha saltato la domanda. «Non lo so» funziona meglio di saltare: 65 punti di errore contro 97. Nelle città da 100 e 300 atleti i tempi sono gli stessi.

## 2. Come si riempiono le leghe?

Atleti in classifica, città da 1.000.

| Lega | Alla registrazione | Dopo 12 mesi | Dopo 3 anni |
|---|---|---|---|
| Valle | 13,5% | 10,5% | 10,6% |
| Collina | 42,2% | 36,3% | 29,9% |
| Passo | 31,3% | 32,6% | 33,7% |
| Cresta | 13,0% | 16,8% | 18,7% |
| Vetta | 0% | 3,7% | 6,2% |
| PEAQ | 0% | 0,02% | 0,8% |

Lettura: nessuna lega resta vuota tranne PEAQ. Vetta e PEAQ partono vuote per forza, perché il rating di partenza non supera 600. Il rating più alto dopo un anno è in media 771 nella città da 1.000, 713 in quella da 300, 659 in quella da 100. A fine anno l'1% migliore è sopra 688 e il 5% migliore sopra 626: sono i numeri da guardare se si vogliono spostare le soglie.

Città piccole: a 100 atleti dopo un anno ci sono in media 9 atleti in Valle, 15 in Cresta e 2 in Vetta in tutta la città.

Chi è in alto e smette di correre resta dov'è: il rating non scende mai da fermi. A fine anno l'11% di chi è in Cresta o più su non corre da almeno sei mesi.

## 3. Il rating medio sale o scende?

| Città | Rating medio all'inizio | Dopo 12 mesi | Variazione a testa | di cui +5 di benvenuto | di cui pavimento | di cui confronti |
|---|---|---|---|---|---|---|
| 100 atleti | 335 | 355 | +20 | +18 | +1 | +1 |
| 300 atleti | 333 | 359 | +26 | +22 | +2 | +3 |
| 1.000 atleti | 333 | 359 | +26 | +22 | +2 | +3 |

Lettura: il rating medio sale, quasi solo per i +5 di benvenuto (50 punti in tutto per chi fa 10 gare). In tre anni si passa da 331 a 380. Senza i +5 salirebbe di 4 punti l'anno. I «confronti» non sono a somma zero perché chi è alle prime tre gare ha K 120 e gli altri K 60. Il pavimento ferma il 3% degli atleti (quasi tutti si erano dichiarati più veloci, o non avevano dichiarato un tempo); il loro rating resta in media 30 punti lontano dal giusto: poca cosa.

## 4. Cosa succede nelle partenze con pochi iscritti?

Partenze che non muovono il rating perché ci sono meno di 5 classificati.

| Lega | 100 atleti (partiti: mediana) | 300 atleti | 1.000 atleti |
|---|---|---|---|
| Valle | 87% (3) | 20% (6) | 1% (10) |
| Collina | 23% (6) | 0% (21) | 0% (36) |
| Passo | 30% (6) | 0% (18) | 0% (30) |
| Cresta | 74% (3) | 5% (9) | 0% (15) |
| Vetta | 100% (1) | 94% (2) | 81% (3) |
| **Gare corse senza rating** | **31,6%** | **3,8%** | **1,7%** |

Quanto conta la grandezza del gruppo (solo arrivati, tutte le città):

| Partiti nel gruppo | Arriva sul podio | XP medi a gara | Un posto in più o in meno vale |
|---|---|---|---|
| 2–4 (senza rating) | 90% | 179 | niente |
| 5–9 | 46% | 207 | 8–15 punti |
| 10–19 | 22% | 193 | 3–7 punti |
| 20–40 | 10% | 186 | 2–3 punti |

Lettura: la vittoria vale sempre uguale (tra pari rating, circa +30 punti, +60 nelle prime tre gare), a prescindere da quanti si è. Ma in un gruppo piccolo ogni posto pesa molto di più, quindi il rating balla di più, e il podio (con i suoi XP) è molto più facile. Sotto i 5 il rating non si muove ma gli XP del podio si prendono lo stesso: in una partenza da 3, tutti.

## 5. Serve K 120 nelle prime tre gare?

Città da 1.000. Distanza media dal rating giusto, in punti.

| Regola | Dichiarato male: dopo 1 gara | dopo 3 | dopo 5 | Dichiarato giusto: dopo 3 |
|---|---|---|---|---|
| K 60 sempre | 62 | 42 | 30 | 22 |
| **Oggi: K 120 nelle prime 3** | 51 | 29 | 23 | 25 |
| K 180 nelle prime 3 | 45 | 31 | 23 | 32 |
| K 120 nelle prime 5 | 52 | 29 | 26 | 24 |

Lettura: sì, serve. Con K 60 sempre chi ha dichiarato male dopo tre gare è ancora a 42 punti; con K 120 a 29. Alzarlo a 180 non aiuta di più e fa ballare chi era già al posto giusto (da 25 a 32). Allungarlo a 5 gare non cambia niente. Il 71% delle promozioni arriva nelle prime tre gare.

## 6. Quante promozioni e retrocessioni? Chi fa su e giù?

| Città | Promozioni ogni 100 atleti | Retrocessioni ogni 100 | Promossi almeno una volta | Retrocessi almeno una volta | Su e giù nello stesso anno |
|---|---|---|---|---|---|
| 100 atleti | 33 | 15 | 31% | 14% | 5% |
| 300 atleti | 41 | 16 | 38% | 14% | 8% |
| 1.000 atleti | 39 | 16 | 36% | 15% | 8% |

Lettura: in un anno un atleta su tre sale di lega e uno su sette scende. Chi fa su e giù (8%) è soprattutto chi corre tanto: 10 gare l'anno contro 5 della media. Non dipende da cosa aveva dichiarato. Le 3 gare protette contano poco (senza: 9,7%); il margine di 25 punti conta di più (con 50: 2,1%).

## 7. Conviene barare?

40 atleti forti (40'–48' sui 10 km, 10 gare l'anno) in una città da 1.000, prima onesti e poi «furbi», con la stessa fortuna.

| Comportamento | Gare partite | Podi | Promozioni | Rating a fine anno | XP in un anno | Tappa |
|---|---|---|---|---|---|---|
| Onesto | 9,3 | 0,7 | 0,7 | 519 (Cresta) | 1.571 | 6 |
| Dichiara 70' e parte in Valle | 8,7 | 4,2 | 2,1 | 430 (Passo) | 2.190 | 7 |
| Si ritira apposta per non salire di lega | 8,9 | 1,4 | 0 | 476 (Passo) | 1.352 | 5 |
| Dichiara 70' e si ritira per restare in basso | 9,3 | 3,1 | 0 | 165 (Valle) | 1.370 | 5 |
| Guarda la griglia e parte solo se è tra i primi 3 | 0,4 | 0,2 | 0,3 | 477 | 145 | 1 |

Lettura:
- **Dichiararsi lenti conviene**: più podi, più promozioni (ognuna +150 XP), più XP per i punti guadagnati. Dopo quasi 9 gare il furbo è ancora 90 punti sotto il suo posto. Si vede anche tra gli atleti normali: chi si è dichiarato più lento fa 2,4 podi ogni 10 gare, chi ha dichiarato giusto 1,2.
- **Ritirarsi apposta non conviene**: qualche podio in più, ma meno XP e un rating basso che non serve a niente.
- **Non presentarsi non costa niente in rating** (oggi le assenze non si contano), ma chi sceglie le gare così non corre quasi mai e paga l'iscrizione a vuoto.

Stessa prova con regole diverse (onesto contro chi dichiara 70'):

| Regole | Podi del furbo | Vantaggio in XP del furbo | Rating del furbo a fine anno |
|---|---|---|---|
| Oggi | 4,2 | +39% | 430 |
| K 180 nelle prime 5 gare | 3,4 | +37% | 504 |
| Niente XP per la promozione | 4,2 | +28% | 430 |
| XP per punto di rating dimezzati (1 per punto, massimo 50) | 4,2 | +31% | 430 |
| Tutte e due le ultime | 4,2 | +18% | 430 |

Lettura: con i numeri si può togliere metà del vantaggio in XP, ma non i podi. Per quelli serve una regola nuova (vedi «Idee non provate»).

## 8. Quanto ci vuole per le Tappe, e quanto costano i premi?

Una gara di 5 km vale in media 286 XP la prima volta e 163 le successive (144 senza podio, 273 con il podio).

| Tappa | Premio | Gare necessarie | Con 3,5 gare l'anno | Con 8 gare l'anno | Con 16 gare l'anno | Ci arriva nel primo anno |
|---|---|---|---|---|---|---|
| 2 | prossima gara a metà prezzo | 1 | subito | subito | subito | 99,7% |
| 3 | iscrizione anticipata di 24 h | 3 | 11 mesi | 5 mesi | 2 mesi | 76% |
| 5 | priorità in lista d'attesa | 6–7 | 2 anni | 11 mesi | 5 mesi | 30% |
| 8 | una gara a metà prezzo | 15 | 4 anni | 2 anni | 11 mesi | 3,6% |
| 10 | maglia PEAQ | 22 | 6 anni | 3 anni | 1 anno e mezzo | 0,2% |
| 12 | una gara gratis | 30 | 9 anni | 4 anni | 2 anni | 0% |
| 20 | pettorale da 1 a 100 | 76 | 22 anni | 9 anni e mezzo | 5 anni | 0% |

Costo dei premi (prezzo ipotizzato: 15 € a gara):

| Periodo | Metà prezzo ricevute ogni 100 atleti | Gare gratis ogni 100 atleti | Incasso a cui PEAQ rinuncia |
|---|---|---|---|
| Primo anno | 103 (usate 86) | 0 | 8,1%, cioè circa 6,50 € per atleta |
| Tre anni | 131 | 9 | 4,6% |

Lettura: il costo è quasi tutto la metà prezzo della Tappa 2, che di fatto è «seconda gara a metà prezzo per tutti». Le gare gratis delle Tappe 12 e 18 non costano quasi niente perché ci arrivano in pochissimi. Dopo tre anni il 17% degli atleti è alla Tappa 10 o più, il 9% alla 12 o più, nessuno alla 20. I premi degli inviti (gara gratis a chi invita) non sono nel conto: possono costare più di questi.

## 9. Cosa cambia ritoccando i numeri

Una variante alla volta. «Ordine giusto»: 1 = classifica identica alla forza vera.

Città da 1.000 atleti:

| Variante | Ordine giusto | Rating medio in un anno | In Vetta o PEAQ | Atleti in PEAQ | Su e giù ogni 100 |
|---|---|---|---|---|---|
| Regole di oggi | 0,960 | +26 | 3,7% | 0,2 | 7,8 |
| K 40 (80 all'inizio) | 0,945 | +24 | 3,0% | 0 | 2,4 |
| K 90 (180 all'inizio) | 0,965 | +32 | 6,0% | 2,3 | 14,9 |
| Niente +5 di benvenuto | 0,963 | +4 | 2,6% | 0 | 8,4 |
| +5 solo nelle prime 5 gare | 0,962 | +21 | 3,6% | 0,2 | 8,4 |
| Pavimento a −200 | 0,961 | +25 | 3,7% | 0,2 | 7,9 |
| Risultato atteso su scala 400 invece di 200 | 0,956 | +28 | 5,3% | 1,7 | 13,1 |
| Partenza fino a 700 invece di 600 | 0,960 | +26 | 4,1% | 0,8 | 8,0 |
| Vetta da 600 e PEAQ da 700 | 0,960 | +26 | 7,9% | 10,2 | 8,7 |
| Margine di retrocessione 50 | 0,958 | +26 | 3,8% | 0,2 | 2,1 |
| Leghe vicine unite sotto i 5 iscritti | 0,960 | +27 | 3,5% | 0,5 | 7,8 |

Città da 100 atleti, dove il problema sono le gare senza rating:

| Variante | Gare corse senza rating | Ordine giusto | Distacco tra veloci e lenti nella partenza | Su e giù ogni 100 |
|---|---|---|---|---|
| Regole di oggi | 31,6% | 0,941 | 10,6 min | 5,3 |
| Minimo 4 classificati | 20,4% | 0,945 | 10,4 min | 6,8 |
| Minimo 3 classificati | 10,5% | 0,949 | 10,5 min | 9,0 |
| Leghe vicine unite sotto i 5 iscritti | 1,8% | 0,949 | 14,6 min | 4,4 |
| Leghe vicine unite sotto gli 8 iscritti | 0% | 0,949 | 19,5 min | 2,4 |

Lettura: quasi nessun numero sposta molto l'ordine della classifica: le regole di base sono solide. Cambiano di più le cose intorno: quante gare contano, quanti arrivano in alto, quanti fanno su e giù. Se la prestazione degli atleti fosse più o meno variabile di quanto ho ipotizzato (±2,5% o ±6% invece di ±4%) le conclusioni restano le stesse.

## Numeri che cambierei

Proposte, in ordine di importanza. Da decidere.

| Cosa | Oggi | Proposta | Effetto misurato |
|---|---|---|---|
| **Partenze piccole** (scelta di calendario: il database permette già una partenza con più leghe) | una partenza per lega, sempre | finché una città è piccola, unire le leghe vicine quando una ha meno di 5 iscritti | a 100 atleti le gare senza rating passano da 31,6% a 1,8%; a 300 da 3,8% a 0,3%; sblocca anche Vetta. Prezzo: partenze meno omogenee (da 10,6 a 14,6 minuti di distacco) |
| **Minimo di classificati** (in alternativa o insieme) | 5 | 4 | a 100 atleti le gare senza rating scendono da 31,6% a 20,4%; con 3 a 10,5%, ma il rating balla di più (su e giù da 5,3 a 9,0 ogni 100) |
| **Soglie di Vetta e PEAQ** | 650 e 800 | 600 e 700, oppure lasciarle e accettare PEAQ vuota per due anni | a 1.000 atleti, dopo un anno, in PEAQ 10 atleti invece di 0,2 e in Vetta o PEAQ il 7,9% invece del 3,7%; a 300 atleti 2 in PEAQ invece di nessuno |
| **XP che premiano chi parte basso** | +150 per la promozione; 2 XP per punto di rating, massimo 100 | +0 per la promozione; 1 XP per punto, massimo 50 | il vantaggio in XP di chi si dichiara lento scende da +39% a +18%. Prezzo: anche gli onesti prendono il 13% di XP in meno |
| **Margine di retrocessione** | 25 punti | 50 punti | chi fa su e giù scende da 7,8 a 2,1 ogni 100; la classifica non peggiora (0,958 contro 0,960) |
| **+5 di benvenuto** | prime 10 gare | prime 5 gare, oppure lasciare così | il rating medio sale di 21 punti l'anno invece di 26. Effetto piccolo: lo lascerei, basta saperlo |

Numeri che **non** cambierei: K 60, K 120 nelle prime tre gare, pavimento a −100, tabella tempo → rating, gare protette.

Idee non provate, perché sarebbero regole nuove (da aprire in `docs/06-decisioni-aperte.md` se interessano):
- contro chi si dichiara lento: niente XP del podio nelle prime tre gare, oppure un salto di rating più forte se alla prima gara si arriva molto davanti a tutti;
- XP del podio solo se la partenza ha almeno 5 classificati;
- far scendere piano il rating di chi non corre da molti mesi;
- spostare la metà prezzo dalla Tappa 2 alla Tappa 3 (oggi è uno sconto per tutti alla seconda gara);
- il tempo dichiarato si può correggere finché non si è fatta una gara che muove il rating (vedi sotto): bloccarlo dopo la prima iscrizione.

## Differenze trovate tra database e documenti

Nel motore ho seguito il database. Rispetto a `docs/01-prodotto-e-regole.md`:

- **«Prime 3 gare» e «prime 10 gare»** nel database sono le gare che hanno mosso il rating: una gara con meno di 5 classificati non conta e non «consuma» né il K 120 né i +5.
- **I +5 di benvenuto** li prende solo chi arriva (non chi si ritira) e solo se la gara muove il rating.
- **Risultato atteso**: il database usa una scala di 200 punti (100 punti di differenza = 76% di probabilità di arrivare davanti). Nei documenti il numero non è scritto.
- **Retrocessione**: si scende nella lega del proprio rating, che può essere anche due leghe più sotto.
- **Podio e XP**: gli XP del podio si prendono anche nelle partenze con meno di 5 classificati.
- **Ritirati**: i km fatti contano negli XP solo se l'admin li scrive; altrimenti il ritirato prende 30 XP e basta.
- **Tempo dichiarato**: il rating di partenza si ricalcola ogni volta che l'atleta cambia il tempo dichiarato, finché non ha una gara con rating. Chi corre prima in una partenza piccola può vedere come va e poi correggere il tempo.
- **Gli XP per i punti di rating** contano anche i +5 di benvenuto (10 XP in più a gara nelle prime 10).
- Il bonus di +50 XP per ogni mese di fila non è nel calcolo (già noto).

La gara pilota di `docs/05-gara-pilota.md` torna: 25 atleti a 250, il più veloce +65, il più lento −55.

## Ipotesi e limiti

Le ipotesi sugli atleti non sono regole: sono in `scripts/simulazione-rating/ipotesi.ts`, commentate una per una.

- **Forza degli atleti**: tempo sui 10 km con mediana 52', il 5% più veloce sotto i 38', il 5% più lento sopra i 71'. È una stima mia a partire dalle medie delle gare popolari di 10 km (circa un'ora), non un dato verificato.
- **Dichiarazioni**: il 36% dichiara un tempo giusto, il 16% più veloce, l'8% più lento, il 24% «Non lo so», il 16% salta. Inventato: i numeri veri si vedranno alla registrazione.
- **Frequenza**: 25% una gara l'anno, 45% tre o quattro, 22% otto, 8% sedici. Il 6% degli iscritti non si presenta, il 2% si ritira.
- **Calendario**: gare di 5 km, 2 al mese (una a settimana nella città da 1.000), 40 posti per partenza, una partenza per lega.
- **Variabilità del giorno**: ±4% sul tempo. Provato anche con ±2,5% e ±6%.

Cosa non c'è nella simulazione:
- la bici (il calcolo è lo stesso, cambia solo la tabella di partenza);
- atleti nuovi che arrivano durante l'anno, e atleti che migliorano o peggiorano: la forza vera è fissa;
- le gare a eliminazione (qui conta solo l'ordine d'arrivo) e la gara pilota a staffetta;
- inviti e i loro premi, codici sconto, lista d'attesa, iscrizione anticipata delle Tappe;
- i club;
- furbi più organizzati (amici che si mettono d'accordo, due account).

I numeri piccoli (città da 100 atleti, atleti in PEAQ) cambiano molto da una città simulata all'altra: valgono come ordine di grandezza.

## Con le regole versione 4

Aggiunto l'8 dicembre, dopo le decisioni di Giovanni (`docs/06-decisioni-aperte.md`, «Decise l'8 dicembre»; database: `docs/sql/29-regole-v4-e-risultati.sql`). Stessa simulazione, stessi atleti finti: «prima» è la versione 3 con una partenza per lega, «dopo» è la versione 4 (1 XP per punto di rating fino a 50, retrocessione 50 punti sotto la soglia, +5 nelle prime 5 gare con rating) con le partenze sotto i 5 iscritti unite alla lega più vicina (a parità, quella sopra). Da adesso `bun run simula` usa la versione 4; la 3 resta come variante nelle tabelle.

| Cosa | Città | Prima (v3) | Dopo (v4) |
|---|---|---|---|
| Gare corse senza rating | 100 / 300 / 1.000 atleti | 31,6% / 3,8% / 1,7% | 1,6% / 0,4% / 0,3% |
| Ordine giusto a fine anno | 100 / 1.000 | 0,941 / 0,960 | 0,949 / 0,960 |
| Rating medio in un anno | 1.000 | +26 | +21 |
| Su e giù ogni 100 atleti | 100 / 1.000 | 5,3 / 7,8 | 1,4 / 2,7 |
| Retrocessioni ogni 100 atleti | 1.000 | 16 | 6 |
| Distacco tra veloci e lenti nella partenza (ultimi 3 mesi) | 100 / 1.000 | 10,6 / 10,2 min | 14,9 / 11,1 min |
| In Vetta o PEAQ a fine anno | 1.000 | 3,7% | 3,2% |
| Chi dichiara 70': vantaggio in XP sull'onesto | 1.000 | +39% | +31% |
| XP di un onesto forte in un anno | 1.000 | 1.571 | 1.431 |
| XP di una gara (la prima / le altre) | 1.000 | 286 / 163 | 266 / 148 |
| Alla Tappa 5 nel primo anno | 1.000 | 30% | 25% |

Lettura:
- **Le partenze unite risolvono il problema del lancio**: in una città da 100 atleti quasi tutte le gare muovono il rating. Il prezzo è quello previsto: partenze meno omogenee dove ci sono pochi atleti (da 10,6 a 14,9 minuti di distacco).
- **Il margine di 50 ferma il su e giù** (da 7,8 a 2,7 ogni 100) senza peggiorare l'ordine della classifica.
- **Il rating medio sale meno** (+21 invece di +26) perché i +5 durano 5 gare. Di riflesso un po' più di atleti restano fermi sul pavimento (5% invece di 3%).
- **Barare conviene meno ma conviene ancora**: il vantaggio in XP di chi si dichiara lento scende da +39% a +31%, i podi restano gli stessi (4,3 contro 0,5 dell'onesto). Anche gli onesti prendono circa il 9% di XP in meno, quindi le Tappe arrivano un po' più tardi (la 10 dopo circa 24 gare invece di 22).
- Non simulati: il tempo dichiarato bloccato dopo la prima gara corsa (nella simulazione nessuno corregge il tempo) e i premi degli inviti.
