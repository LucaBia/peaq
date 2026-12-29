# Simulazione rating: tabelle

Generato da `bun run simula` (seme 20261208). Non modificare a mano: si riscrive a ogni lancio.

## 0. Quadro

| Città | Città simulate | Giornate di gara | In classifica a fine anno | Gare a testa (chi è in classifica) | Iscritti per giornata | Rimasti fuori (posti finiti) |
|---|---|---|---|---|---|---|
| 100 atleti | 30 | 24 | 89% | 5,1 | 20 | 0,0% |
| 300 atleti | 12 | 24 | 89% | 5,1 | 60 | 0,0% |
| 1.000 atleti | 6 | 48 | 88% | 5,0 | 97 | 3,3% |

Cosa dichiarano (città da 1.000): Dichiara giusto (entro il 5%) 36% · Si dichiara più lento 8% · Si dichiara più veloce 16% · «Non lo so» 24% · Salta la domanda 16%

## 1. Quante gare servono


**100 atleti** — distanza media dal rating giusto, in punti, dopo n gare (tra parentesi: quanti sono entro 50 punti)

| Cosa ha dichiarato | Atleti | Prima gara | Dopo 1 | Dopo 2 | Dopo 3 | Dopo 5 | Dopo 8 | Gare per avvicinarsi: mediana | 90° percentile | Non ci arriva in 6 gare |
|---|---|---|---|---|---|---|---|---|---|---|
| Dichiara giusto (entro il 5%) | 31 | 27 (82%) | 25 (86%) | 25 (86%) | 26 (85%) | 26 (83%) | 22 (88%) | 0 | 3 | 4% |
| Si dichiara più lento | 7 | 83 (29%) | 61 (41%) | 40 (69%) | 32 (79%) | 22 (93%) | 22 (91%) | 2 | 5 | 4% |
| Si dichiara più veloce | 14 | 68 (41%) | 51 (55%) | 37 (69%) | 32 (77%) | 31 (75%) | 26 (86%) | 2 | più di 5 | 17% |
| «Non lo so» | 22 | 61 (52%) | 47 (64%) | 32 (81%) | 26 (85%) | 23 (89%) | 21 (95%) | 0 | 3 | 5% |
| Salta la domanda | 14 | 89 (39%) | 65 (54%) | 49 (72%) | 36 (79%) | 31 (83%) | 25 (89%) | 1 | più di 5 | 13% |

**300 atleti** — distanza media dal rating giusto, in punti, dopo n gare (tra parentesi: quanti sono entro 50 punti)

| Cosa ha dichiarato | Atleti | Prima gara | Dopo 1 | Dopo 2 | Dopo 3 | Dopo 5 | Dopo 8 | Gare per avvicinarsi: mediana | 90° percentile | Non ci arriva in 6 gare |
|---|---|---|---|---|---|---|---|---|---|---|
| Dichiara giusto (entro il 5%) | 96 | 24 (88%) | 23 (90%) | 25 (89%) | 26 (86%) | 26 (89%) | 20 (94%) | 0 | 2 | 3% |
| Si dichiara più lento | 22 | 89 (21%) | 58 (47%) | 34 (75%) | 26 (88%) | 21 (95%) | 17 (98%) | 2 | 3 | 1% |
| Si dichiara più veloce | 43 | 68 (37%) | 46 (59%) | 35 (74%) | 32 (79%) | 28 (81%) | 25 (84%) | 1 | più di 5 | 13% |
| «Non lo so» | 64 | 63 (51%) | 45 (67%) | 32 (80%) | 27 (86%) | 22 (93%) | 19 (94%) | 1 | 3 | 3% |
| Salta la domanda | 42 | 95 (34%) | 66 (53%) | 45 (72%) | 31 (81%) | 22 (90%) | 21 (98%) | 1 | 5 | 9% |

**1.000 atleti** — distanza media dal rating giusto, in punti, dopo n gare (tra parentesi: quanti sono entro 50 punti)

| Cosa ha dichiarato | Atleti | Prima gara | Dopo 1 | Dopo 2 | Dopo 3 | Dopo 5 | Dopo 8 | Gare per avvicinarsi: mediana | 90° percentile | Non ci arriva in 6 gare |
|---|---|---|---|---|---|---|---|---|---|---|
| Dichiara giusto (entro il 5%) | 322 | 24 (90%) | 23 (92%) | 25 (89%) | 25 (89%) | 24 (92%) | 20 (95%) | 0 | 1 | 2% |
| Si dichiara più lento | 71 | 90 (23%) | 56 (50%) | 33 (75%) | 22 (92%) | 18 (97%) | 20 (98%) | 1 | 3 | 0% |
| Si dichiara più veloce | 137 | 69 (37%) | 48 (58%) | 35 (74%) | 30 (80%) | 29 (81%) | 24 (90%) | 1 | più di 5 | 12% |
| «Non lo so» | 212 | 65 (47%) | 43 (71%) | 30 (83%) | 26 (88%) | 21 (93%) | 19 (96%) | 1 | 3 | 3% |
| Salta la domanda | 138 | 98 (35%) | 69 (55%) | 48 (73%) | 35 (79%) | 26 (89%) | 22 (92%) | 1 | 5 | 9% |

Ordine giusto (1 = classifica identica all'ordine di forza vera): 100 atleti: inizio 0,78, fine 0,95 · 300 atleti: inizio 0,79, fine 0,96 · 1.000 atleti: inizio 0,80, fine 0,96

## 2. Leghe


**100 atleti** (atleti in classifica a fine anno: 89)

| Lega | Alla registrazione | Dopo 3 mesi | Dopo 6 mesi | Dopo 12 mesi | Atleti a fine anno (media per città) |
|---|---|---|---|---|---|
| Valle | 13,9% | 12,3% | 11,3% | 10,2% | 9,0 |
| Collina | 41,8% | 40,2% | 38,4% | 35,6% | 31,6 |
| Passo | 31,6% | 31,9% | 32,8% | 34,5% | 30,6 |
| Cresta | 12,7% | 15,2% | 16,2% | 16,8% | 14,9 |
| Vetta | 0,0% | 0,4% | 1,4% | 2,9% | 2,6 |
| PEAQ | 0,0% | 0,0% | 0,0% | 0,0% | 0,0 |

Rating più alto a fine anno (media): 693 · atleti a 800+ per città: 0,0 · città con almeno un atleta in Vetta: 93% (primo dopo 5 mesi, mediana) · con almeno uno in PEAQ: 0%

**300 atleti** (atleti in classifica a fine anno: 267)

| Lega | Alla registrazione | Dopo 3 mesi | Dopo 6 mesi | Dopo 12 mesi | Atleti a fine anno (media per città) |
|---|---|---|---|---|---|
| Valle | 13,6% | 10,7% | 9,1% | 7,8% | 20,9 |
| Collina | 42,3% | 42,2% | 40,7% | 38,4% | 102,4 |
| Passo | 31,5% | 30,8% | 32,1% | 32,8% | 87,5 |
| Cresta | 12,6% | 15,4% | 16,2% | 17,5% | 46,8 |
| Vetta | 0,0% | 0,9% | 1,9% | 3,4% | 9,0 |
| PEAQ | 0,0% | 0,0% | 0,0% | 0,0% | 0,1 |

Rating più alto a fine anno (media): 743 · atleti a 800+ per città: 0,1 · città con almeno un atleta in Vetta: 100% (primo dopo 2 mesi, mediana) · con almeno uno in PEAQ: 8% (primo dopo 10 mesi)

**1.000 atleti** (atleti in classifica a fine anno: 880)

| Lega | Alla registrazione | Dopo 3 mesi | Dopo 6 mesi | Dopo 12 mesi | Atleti a fine anno (media per città) |
|---|---|---|---|---|---|
| Valle | 13,5% | 10,6% | 9,0% | 7,5% | 65,7 |
| Collina | 42,2% | 42,1% | 41,2% | 38,9% | 342,2 |
| Passo | 31,3% | 31,2% | 31,6% | 33,0% | 290,8 |
| Cresta | 13,0% | 15,3% | 16,5% | 17,4% | 153,2 |
| Vetta | 0,0% | 0,8% | 1,7% | 3,2% | 28,3 |
| PEAQ | 0,0% | 0,0% | 0,0% | 0,0% | 0,2 |

Rating più alto a fine anno (media): 781 · atleti a 800+ per città: 0,2 · città con almeno un atleta in Vetta: 100% (primo dopo 1 mesi, mediana) · con almeno uno in PEAQ: 17% (primo dopo 9 mesi)

Rating a fine anno nella città da 1.000 (chi è in classifica): metà degli atleti sotto 339 · il 25% migliore sopra 462 · il 10% sopra 549 · il 5% sopra 615 · l'1% sopra 703 · il 10% più basso sotto 171

Atleti in Cresta o più su a fine anno che non corrono da almeno 6 mesi (il rating non scende mai da fermi): 11,9%

## 3. Rating medio

| Città | Rating medio all'inizio | Dopo 6 mesi | Dopo 12 mesi | Variazione a testa | di cui +5 di benvenuto | di cui pavimento | di cui confronti |
|---|---|---|---|---|---|---|---|
| 100 atleti | 332 | 344 | 352 | +19,5 | +17,0 | +1,3 | 1,2 |
| 300 atleti | 332 | 345 | 353 | +21,0 | +16,9 | +1,9 | 2,2 |
| 1.000 atleti | 333 | 345 | 354 | +20,9 | +16,8 | +1,9 | 2,2 |

Atleti fermi sul pavimento a fine anno (città da 1.000): 5,0% · il loro rating è lontano dal giusto in media 26 punti · cosa avevano dichiarato: Dichiara giusto (entro il 5%) 5%, Si dichiara più lento 2%, Si dichiara più veloce 33%, «Non lo so» 29%, Salta la domanda 32%

## 4. Partenze con pochi iscritti


**100 atleti**

| Lega | Partenze in un anno | Partiti (mediana) | Partenze senza rating (meno di 5) | Distacco tra veloci e lenti (minuti sui 10 km) | primi 3 mesi | ultimi 3 mesi |
|---|---|---|---|---|---|---|
| Valle | 1,5 | 5 | 17% | 19,1 | 21,7 | 17,4 |
| Collina | 3,3 | 8 | 3% | 16,6 | 17,7 | 15,7 |
| Passo | 6,2 | 7 | 3% | 9,2 | 9,8 | 8,1 |
| Cresta | 2,9 | 5 | 9% | 8,0 | 7,8 | 7,3 |
| Vetta | 0,0 | – | – | – | – | – |
| PEAQ | 0,0 | – | – | – | – | – |

Gare corse che non muovono il rating: 1,6%

**300 atleti**

| Lega | Partenze in un anno | Partiti (mediana) | Partenze senza rating (meno di 5) | Distacco tra veloci e lenti (minuti sui 10 km) | primi 3 mesi | ultimi 3 mesi |
|---|---|---|---|---|---|---|
| Valle | 15,3 | 6 | 8% | 18,3 | 19,6 | 14,7 |
| Collina | 15,3 | 22 | 0% | 15,4 | 16,8 | 13,5 |
| Passo | 23,6 | 18 | 0% | 9,2 | 10,6 | 7,9 |
| Cresta | 8,2 | 9 | 1% | 8,5 | 9,6 | 6,6 |
| Vetta | 0,3 | 5 | 0% | 6,5 | – | 6,0 |
| PEAQ | 0,0 | – | – | – | – | – |

Gare corse che non muovono il rating: 0,4%

**1.000 atleti**

| Lega | Partenze in un anno | Partiti (mediana) | Partenze senza rating (meno di 5) | Distacco tra veloci e lenti (minuti sui 10 km) | primi 3 mesi | ultimi 3 mesi |
|---|---|---|---|---|---|---|
| Valle | 44,8 | 8 | 4% | 19,8 | 20,4 | 19,3 |
| Collina | 44,8 | 36 | 0% | 15,0 | 17,5 | 13,4 |
| Passo | 48,0 | 31 | 0% | 8,9 | 10,0 | 8,1 |
| Cresta | 13,8 | 14 | 0% | 8,4 | 9,8 | 6,6 |
| Vetta | 5,0 | 5 | 27% | 4,8 | – | 4,8 |
| PEAQ | 0,0 | – | – | – | – | – |

Gare corse che non muovono il rating: 0,3%

**Quanto conta la grandezza del gruppo** (tutte le città insieme, solo arrivati)

| Partiti nel gruppo | Sul podio | XP medi a gara | Variazione tipica del rating (±) | Un posto vale (K 60) |
|---|---|---|---|---|
| 2–4 (senza rating) | 78% | 173 | 0 | – |
| 5–9 | 44% | 186 | 19,1 | 7,5–15,0 punti |
| 10–19 | 23% | 175 | 17,4 | 3,3–6,7 punti |
| 20–40 | 10% | 170 | 17,7 | 2,1–3,2 punti |

## 9. Varianti dei numeri


**100 atleti**

| Variante | Ordine giusto a fine anno | Distanza dopo 3 gare, chi ha dichiarato male | Distanza dopo 3 gare, chi ha dichiarato giusto | Distanza dopo 5 gare, chi si è dichiarato più veloce | Rating medio in un anno | Gare senza rating | In Valle | In Vetta o PEAQ | Atleti in PEAQ per città | Rating più alto | Su e giù (ogni 100) | Distacco nelle partenze, ultimi 3 mesi (min) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Regole di oggi | 0,949 | 31 | 26 | 31 | +19,5 | 1,6% | 10,2% | 2,9% | 0,0 | 693 | 1,4 | 14,9 |
| Regole versione 3 (prima dell'8 dicembre) | 0,941 | 31 | 29 | 29 | +20,2 | 31,6% | 11,6% | 2,2% | 0,0 | 659 | 5,3 | 10,6 |
| K 40 (80 nelle prime 3) | 0,935 | 37 | 24 | 43 | +17,9 | 1,7% | 10,8% | 1,7% | 0,0 | 670 | 0,2 | 16,2 |
| K 90 (180 nelle prime 3) | 0,954 | 32 | 31 | 29 | +24,1 | 2,0% | 10,1% | 5,0% | 0,0 | 729 | 4,1 | 14,3 |
| Niente K doppio all'inizio (60 sempre) | 0,926 | 44 | 23 | 44 | +17,3 | 1,6% | 11,0% | 1,4% | 0,0 | 669 | 0,6 | 16,3 |
| K 180 nelle prime 3 | 0,955 | 32 | 31 | 29 | +23,6 | 2,1% | 10,2% | 4,6% | 0,0 | 721 | 2,8 | 14,4 |
| K 120 nelle prime 5 | 0,948 | 31 | 26 | 30 | +19,9 | 1,7% | 10,5% | 3,3% | 0,0 | 703 | 2,0 | 15,0 |
| Niente +5 di benvenuto | 0,950 | 31 | 25 | 29 | +2,5 | 1,6% | 11,3% | 1,7% | 0,0 | 672 | 1,0 | 15,5 |
| +5 nelle prime 10 gare (come la versione 3) | 0,946 | 31 | 26 | 30 | +25,1 | 1,5% | 10,0% | 3,2% | 0,0 | 702 | 1,1 | 14,8 |
| Pavimento a −200 | 0,950 | 31 | 26 | 31 | +18,1 | 1,8% | 11,7% | 2,9% | 0,0 | 693 | 1,4 | 14,8 |
| Risultato atteso su scala 400 | 0,944 | 36 | 30 | 37 | +21,7 | 2,0% | 11,0% | 4,9% | 0,2 | 750 | 3,7 | 15,1 |
| Partenza fino a 700 (10 km in 28') | 0,949 | 31 | 26 | 32 | +19,5 | 1,7% | 10,2% | 3,4% | 0,0 | 715 | 1,4 | 15,0 |
| Partenza da 50 a 700 | 0,949 | 33 | 27 | 33 | +19,6 | 1,6% | 10,9% | 3,4% | 0,0 | 716 | 1,3 | 15,0 |
| Minimo 4 classificati | 0,949 | 31 | 26 | 31 | +19,6 | 0,1% | 10,0% | 3,1% | 0,0 | 698 | 1,5 | 14,8 |
| Minimo 3 classificati | 0,949 | 31 | 26 | 31 | +19,6 | 0,0% | 10,0% | 3,1% | 0,0 | 698 | 1,5 | 14,8 |
| Soglie più basse in alto (Vetta da 600, PEAQ da 700) | 0,949 | 31 | 26 | 31 | +19,5 | 1,6% | 10,2% | 7,0% | 0,5 | 693 | 1,5 | 14,9 |
| Margine di retrocessione 25 (come la versione 3) | 0,951 | 31 | 26 | 31 | +19,5 | 1,8% | 13,2% | 2,9% | 0,0 | 692 | 4,5 | 14,9 |
| Nessuna gara protetta | 0,949 | 31 | 26 | 31 | +19,5 | 1,6% | 10,2% | 2,9% | 0,0 | 693 | 1,5 | 14,9 |
| Partenze piccole non unite (come la versione 3) | 0,937 | 30 | 30 | 29 | +17,9 | 30,0% | 5,9% | 2,3% | 0,0 | 658 | 1,6 | 11,7 |
| Partenze piccole unite (sotto 8 iscritti) | 0,950 | 32 | 24 | 35 | +18,8 | 0,0% | 10,7% | 2,3% | 0,0 | 677 | 0,6 | 19,2 |
| Partenze unite + partenza fino a 700 | 0,950 | 32 | 24 | 36 | +18,8 | 0,0% | 10,7% | 2,7% | 0,0 | 703 | 0,6 | 19,2 |
| (ipotesi) giornata meno variabile: ±2,5% | 0,953 | 29 | 24 | 31 | +19,8 | 1,8% | 10,5% | 3,1% | 0,0 | 695 | 1,5 | 15,0 |
| (ipotesi) giornata più variabile: ±6% | 0,944 | 34 | 28 | 34 | +19,1 | 1,8% | 10,2% | 2,6% | 0,0 | 687 | 1,2 | 15,2 |

**300 atleti**

| Variante | Ordine giusto a fine anno | Distanza dopo 3 gare, chi ha dichiarato male | Distanza dopo 3 gare, chi ha dichiarato giusto | Distanza dopo 5 gare, chi si è dichiarato più veloce | Rating medio in un anno | Gare senza rating | In Valle | In Vetta o PEAQ | Atleti in PEAQ per città | Rating più alto | Su e giù (ogni 100) | Distacco nelle partenze, ultimi 3 mesi (min) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Regole di oggi | 0,958 | 29 | 26 | 28 | +21,0 | 0,4% | 7,8% | 3,4% | 0,1 | 743 | 2,2 | 11,5 |
| Regole versione 3 (prima dell'8 dicembre) | 0,958 | 30 | 26 | 28 | +26,0 | 3,8% | 9,9% | 4,2% | 0,0 | 713 | 7,7 | 10,0 |
| K 40 (80 nelle prime 3) | 0,945 | 35 | 24 | 37 | +18,7 | 0,4% | 8,6% | 2,3% | 0,0 | 712 | 0,6 | 11,9 |
| K 90 (180 nelle prime 3) | 0,960 | 31 | 32 | 27 | +26,3 | 0,6% | 7,9% | 5,3% | 0,7 | 793 | 6,7 | 11,3 |
| Niente K doppio all'inizio (60 sempre) | 0,935 | 41 | 23 | 39 | +17,7 | 0,4% | 8,9% | 2,0% | 0,0 | 714 | 1,3 | 12,2 |
| K 180 nelle prime 3 | 0,961 | 32 | 32 | 27 | +26,0 | 0,6% | 7,8% | 5,0% | 0,2 | 777 | 4,9 | 11,0 |
| K 120 nelle prime 5 | 0,956 | 29 | 26 | 29 | +21,1 | 0,5% | 7,8% | 3,6% | 0,1 | 755 | 3,5 | 11,6 |
| Niente +5 di benvenuto | 0,958 | 29 | 25 | 26 | +4,2 | 0,5% | 8,7% | 2,3% | 0,0 | 722 | 2,4 | 11,8 |
| +5 nelle prime 10 gare (come la versione 3) | 0,956 | 29 | 26 | 28 | +26,5 | 0,4% | 7,5% | 3,6% | 0,1 | 755 | 1,8 | 11,6 |
| Pavimento a −200 | 0,959 | 29 | 26 | 27 | +18,8 | 0,4% | 9,1% | 3,4% | 0,1 | 743 | 2,6 | 10,6 |
| Risultato atteso su scala 400 | 0,952 | 32 | 31 | 34 | +23,6 | 0,6% | 8,1% | 4,6% | 0,8 | 805 | 6,0 | 11,7 |
| Partenza fino a 700 (10 km in 28') | 0,958 | 29 | 26 | 29 | +21,0 | 0,4% | 7,8% | 3,8% | 0,2 | 767 | 2,2 | 11,5 |
| Partenza da 50 a 700 | 0,958 | 31 | 27 | 29 | +21,1 | 0,4% | 8,9% | 3,8% | 0,2 | 767 | 2,0 | 11,4 |
| Minimo 4 classificati | 0,958 | 29 | 26 | 28 | +21,1 | 0,1% | 7,7% | 3,4% | 0,1 | 744 | 2,2 | 11,5 |
| Minimo 3 classificati | 0,958 | 29 | 26 | 28 | +21,1 | 0,0% | 7,7% | 3,4% | 0,1 | 744 | 2,2 | 11,5 |
| Soglie più basse in alto (Vetta da 600, PEAQ da 700) | 0,957 | 29 | 27 | 28 | +21,0 | 0,5% | 7,8% | 7,1% | 3,3 | 749 | 2,4 | 11,2 |
| Margine di retrocessione 25 (come la versione 3) | 0,960 | 29 | 25 | 29 | +20,7 | 0,2% | 10,7% | 3,3% | 0,1 | 746 | 7,7 | 10,4 |
| Nessuna gara protetta | 0,958 | 29 | 26 | 28 | +20,9 | 0,4% | 7,9% | 3,4% | 0,1 | 743 | 2,5 | 11,5 |
| Partenze piccole non unite (come la versione 3) | 0,958 | 29 | 26 | 27 | +20,9 | 4,9% | 7,1% | 3,9% | 0,0 | 708 | 2,5 | 10,4 |
| Partenze piccole unite (sotto 8 iscritti) | 0,957 | 29 | 25 | 28 | +20,7 | 0,0% | 9,2% | 3,3% | 0,1 | 740 | 1,9 | 12,6 |
| Partenze unite + partenza fino a 700 | 0,957 | 29 | 25 | 28 | +20,7 | 0,0% | 9,2% | 3,7% | 0,1 | 763 | 1,9 | 12,6 |
| (ipotesi) giornata meno variabile: ±2,5% | 0,961 | 26 | 24 | 27 | +21,4 | 0,5% | 7,7% | 3,6% | 0,1 | 748 | 3,1 | 11,4 |
| (ipotesi) giornata più variabile: ±6% | 0,952 | 33 | 28 | 32 | +20,4 | 0,4% | 7,9% | 3,2% | 0,1 | 737 | 1,8 | 11,7 |

**1.000 atleti**

| Variante | Ordine giusto a fine anno | Distanza dopo 3 gare, chi ha dichiarato male | Distanza dopo 3 gare, chi ha dichiarato giusto | Distanza dopo 5 gare, chi si è dichiarato più veloce | Rating medio in un anno | Gare senza rating | In Valle | In Vetta o PEAQ | Atleti in PEAQ per città | Rating più alto | Su e giù (ogni 100) | Distacco nelle partenze, ultimi 3 mesi (min) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Regole di oggi | 0,960 | 29 | 25 | 29 | +20,9 | 0,3% | 7,5% | 3,2% | 0,2 | 781 | 2,7 | 11,1 |
| Regole versione 3 (prima dell'8 dicembre) | 0,960 | 29 | 25 | 28 | +26,4 | 1,7% | 10,5% | 3,7% | 0,2 | 771 | 7,8 | 10,2 |
| K 40 (80 nelle prime 3) | 0,947 | 35 | 23 | 37 | +18,7 | 0,2% | 8,2% | 2,2% | 0,0 | 740 | 0,5 | 11,8 |
| K 90 (180 nelle prime 3) | 0,964 | 30 | 31 | 27 | +26,3 | 0,2% | 7,3% | 5,0% | 2,8 | 848 | 7,1 | 10,9 |
| Niente K doppio all'inizio (60 sempre) | 0,937 | 42 | 23 | 40 | +17,5 | 0,2% | 8,8% | 2,1% | 0,2 | 756 | 1,1 | 12,0 |
| K 180 nelle prime 3 | 0,964 | 30 | 31 | 27 | +26,1 | 0,3% | 7,1% | 4,7% | 1,8 | 821 | 5,0 | 10,8 |
| K 120 nelle prime 5 | 0,959 | 29 | 25 | 31 | +20,9 | 0,3% | 7,6% | 3,6% | 0,7 | 803 | 3,7 | 11,1 |
| Niente +5 di benvenuto | 0,961 | 29 | 24 | 26 | +4,0 | 0,2% | 8,9% | 2,3% | 0,2 | 756 | 2,6 | 11,4 |
| +5 nelle prime 10 gare (come la versione 3) | 0,958 | 29 | 25 | 28 | +26,5 | 0,3% | 7,0% | 3,5% | 0,5 | 799 | 1,9 | 10,9 |
| Pavimento a −200 | 0,961 | 28 | 25 | 27 | +18,8 | 0,2% | 9,7% | 3,2% | 0,2 | 781 | 3,3 | 10,5 |
| Risultato atteso su scala 400 | 0,954 | 32 | 30 | 34 | +23,3 | 0,2% | 7,9% | 4,4% | 2,3 | 871 | 6,3 | 11,3 |
| Partenza fino a 700 (10 km in 28') | 0,960 | 29 | 25 | 30 | +20,9 | 0,2% | 7,5% | 3,6% | 1,2 | 818 | 2,6 | 11,0 |
| Partenza da 50 a 700 | 0,960 | 30 | 25 | 30 | +21,3 | 0,2% | 9,2% | 3,6% | 1,2 | 818 | 2,4 | 11,0 |
| Minimo 4 classificati | 0,960 | 29 | 25 | 29 | +20,9 | 0,0% | 7,5% | 3,2% | 0,3 | 785 | 2,8 | 11,1 |
| Minimo 3 classificati | 0,960 | 29 | 25 | 29 | +20,9 | 0,0% | 7,5% | 3,2% | 0,3 | 785 | 2,8 | 11,1 |
| Soglie più basse in alto (Vetta da 600, PEAQ da 700) | 0,960 | 29 | 26 | 28 | +21,0 | 0,4% | 7,5% | 7,4% | 10,0 | 794 | 3,0 | 10,7 |
| Margine di retrocessione 25 (come la versione 3) | 0,962 | 29 | 24 | 29 | +20,7 | 0,1% | 11,6% | 3,2% | 0,3 | 786 | 8,3 | 10,5 |
| Nessuna gara protetta | 0,960 | 29 | 25 | 29 | +20,9 | 0,3% | 7,5% | 3,2% | 0,2 | 781 | 2,9 | 11,1 |
| Partenze piccole non unite (come la versione 3) | 0,960 | 29 | 25 | 29 | +21,0 | 2,2% | 7,3% | 3,5% | 0,0 | 762 | 2,8 | 10,8 |
| Partenze piccole unite (sotto 8 iscritti) | 0,959 | 29 | 25 | 29 | +20,6 | 0,0% | 8,1% | 3,2% | 0,2 | 772 | 2,5 | 11,8 |
| Partenze unite + partenza fino a 700 | 0,959 | 29 | 25 | 30 | +20,6 | 0,0% | 8,1% | 3,5% | 0,7 | 798 | 2,4 | 11,7 |
| (ipotesi) giornata meno variabile: ±2,5% | 0,962 | 27 | 23 | 28 | +21,3 | 0,2% | 7,3% | 3,4% | 0,3 | 797 | 3,3 | 10,9 |
| (ipotesi) giornata più variabile: ±6% | 0,954 | 33 | 28 | 32 | +20,3 | 0,3% | 7,4% | 2,9% | 0,2 | 773 | 1,6 | 11,3 |

## 5. K 120 nelle prime tre gare (città da 1.000)

| Variante | Dichiarato male: dopo 1 | dopo 2 | dopo 3 | dopo 5 | Dichiarato giusto: dopo 1 | dopo 3 | dopo 5 |
|---|---|---|---|---|---|---|---|
| Niente K doppio all'inizio (60 sempre) | 62 | 51 | 42 | 30 | 21 | 23 | 26 |
| Regole di oggi | 52 | 36 | 29 | 24 | 23 | 25 | 24 |
| K 180 nelle prime 3 | 45 | 33 | 30 | 25 | 28 | 31 | 25 |
| K 120 nelle prime 5 | 52 | 36 | 29 | 27 | 23 | 25 | 26 |

## 6. Promozioni e retrocessioni

| Città | Promozioni (ogni 100 atleti in classifica) | Retrocessioni | Atleti promossi almeno una volta | Retrocessi almeno una volta | Su e giù (promossi e retrocessi) | Promossi 2 volte o più |
|---|---|---|---|---|---|---|
| 100 atleti | 27 | 4 | 26,4% | 3,8% | 1,4% | 0,9% |
| 300 atleti | 33 | 5 | 31,1% | 5,3% | 2,2% | 1,5% |
| 1.000 atleti | 32 | 6 | 30,7% | 5,8% | 2,7% | 1,4% |

Chi fa su e giù (città da 1.000): Dichiara giusto (entro il 5%) 3,7% · Si dichiara più lento 2,3% · Si dichiara più veloce 3,5% · «Non lo so» 2,4% · Salta la domanda 0,5% · gare fatte in media: 12,5 (tutti: 5,0)

Promozioni arrivate nelle prime 3 gare (K 120): 80%

## 7. Conviene barare? (40 atleti forti, 40'–48' sui 10 km, 10 gare l'anno, in una città da 1.000)

| Comportamento | Iscrizioni | Gare partite | Ritiri | Podi | Vittorie | Promozioni | Rating a fine anno | Lega più frequente | XP in un anno | Tappa (mediana) | Gare a metà prezzo | Gare gratis |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Onesto | 9,8 | 9,3 | 0,1 | 0,5 | 0,1 | 0,6 | 500 | Cresta | 1431 | 5 | 1,01 | 0,00 |
| Dichiara 70' (parte in Valle) | 9,1 | 8,6 | 0,1 | 4,3 | 1,6 | 1,9 | 409 | Passo | 1881 | 6 | 1,10 | 0,00 |
| Si ritira per non salire | 9,4 | 8,9 | 1,8 | 1,2 | 0,3 | 0,0 | 472 | Passo | 1228 | 5 | 1,00 | 0,00 |
| Dichiara 70' e si ritira per non salire | 9,9 | 9,3 | 4,1 | 3,2 | 1,2 | 0,0 | 161 | Valle | 1221 | 5 | 1,00 | 0,00 |
| Parte solo se è tra i primi 3 della griglia | 9,8 | 0,4 | 0,0 | 0,2 | 0,0 | 0,3 | 478 | Cresta | 146 | 1 | 0,32 | 0,00 |

Nella popolazione normale (chi ha fatto almeno 4 gare): podi ogni 10 gare, chi si è dichiarato più lento 2,3, chi ha dichiarato giusto 0,9; XP a gara 180 contro 155

**Dichiarare lento con regole diverse** (stessi 40 atleti: onesti contro chi dichiara 70')

| Regole | Podi: onesto | Podi: furbo | XP: onesto | XP: furbo | Vantaggio in XP | Rating a fine anno: onesto | furbo |
|---|---|---|---|---|---|---|---|
| Regole di oggi | 0,5 | 4,3 | 1431 | 1881 | +31% | 500 | 409 |
| Regole versione 3 (prima dell'8 dicembre) | 0,7 | 4,2 | 1571 | 2190 | +39% | 519 | 430 |
| K 180 nelle prime 3 | 0,7 | 3,9 | 1466 | 1924 | +31% | 509 | 447 |
| K 120 nelle prime 5 | 0,6 | 4,1 | 1444 | 1941 | +34% | 500 | 434 |
| K 180 nelle prime 5 | 0,8 | 3,3 | 1499 | 1999 | +33% | 511 | 483 |
| Niente XP per la promozione | 0,5 | 4,3 | 1347 | 1591 | +18% | 500 | 409 |
| XP del podio dimezzati (30 / 20 / 12) | 0,5 | 4,3 | 1421 | 1787 | +26% | 500 | 409 |
| XP per punto come la versione 3 (2 per punto, massimo 100) | 0,5 | 4,3 | 1513 | 2123 | +40% | 500 | 409 |

## 8. Tappe e costo dei premi

XP medi (città da 1.000): prima gara 266 · gare successive 148 (senza podio 135, con podio 243)

| Tappa | XP totali | Gare necessarie (simulate, mediana) | Gare necessarie (stima) | Anni con 3,5 gare l'anno | Anni con 8 | Anni con 16 | Atleti in classifica che ci arrivano nel primo anno |
|---|---|---|---|---|---|---|---|
| 2 | 200 | 1 | 1 | 0,3 | 0,1 | 0,1 | 99,7% |
| 3 | 450 | 3 | 3 | 0,9 | 0,4 | 0,2 | 72,8% |
| 5 | 1100 | 7 | 7 | 2,0 | 0,9 | 0,4 | 24,7% |
| 6 | 1500 | 10 | 10 | 2,9 | 1,3 | 0,6 | 13,3% |
| 8 | 2450 | 17 | 16 | 4,6 | 2,0 | 1,0 | 2,2% |
| 10 | 3600 | – | 24 | 6,9 | 3,0 | 1,5 | 0,1% |
| 12 | 4950 | – | 33 | 9,4 | 4,1 | 2,1 | 0,0% |
| 15 | 7350 | – | 49 | 14,0 | 6,1 | 3,1 | 0,0% |
| 18 | 10200 | – | 69 | 19,7 | 8,6 | 4,3 | 0,0% |
| 20 | 12350 | – | 83 | 23,7 | 10,4 | 5,2 | 0,0% |

**Costo dei premi nel primo anno**

| Città | Iscrizioni in un anno | Metà prezzo ricevute (ogni 100 atleti che hanno corso) | usate | Gratis ricevute | usate | Incasso perso | Sconto medio per atleta che ha corso |
|---|---|---|---|---|---|---|---|
| 100 atleti | 478 | 102,9 | 86,4 | 0,0 | 0,0 | 8,0% | 6,48 € |
| 300 atleti | 1437 | 102,1 | 86,4 | 0,0 | 0,0 | 8,0% | 6,48 € |
| 1.000 atleti | 4679 | 101,9 | 85,0 | 0,0 | 0,0 | 8,0% | 6,37 € |

Premi che costano: Tappa 2 metà prezzo, Tappa 8 metà prezzo, Tappa 12 gara gratis, Tappa 18 gara gratis. Prezzo ipotizzato: 15 € a gara.

## 10. E dopo tre anni? (stessi atleti, nessun nuovo iscritto)


**300 atleti**

| Lega | Alla registrazione | Dopo 1 anno | Dopo 2 anni | Dopo 3 anni |
|---|---|---|---|---|
| Valle | 12,9% | 8,9% | 7,8% | 7,8% |
| Collina | 43,9% | 39,1% | 35,9% | 34,3% |
| Passo | 30,7% | 32,4% | 33,8% | 34,0% |
| Cresta | 12,5% | 16,9% | 18,2% | 18,5% |
| Vetta | 0,0% | 2,8% | 4,1% | 4,9% |
| PEAQ | 0,0% | 0,0% | 0,2% | 0,6% |

Rating medio: 331 → 350 → 360 → 366 · rating più alto dopo 3 anni (media): 825 · atleti a 800+ per città: 1,7 · fermi sul pavimento: 7,1%

Tappe dopo 3 anni: alla 5 o più 71% · alla 8 o più 29% · alla 10 o più 14,4% · alla 12 o più 8,2% · alla 20 0,0% · Tappa più alta 16

Premi in 3 anni, ogni 100 atleti in classifica: metà prezzo 129,1 · gratis 8,2 · incasso perso 4,6%

**1.000 atleti**

| Lega | Alla registrazione | Dopo 1 anno | Dopo 2 anni | Dopo 3 anni |
|---|---|---|---|---|
| Valle | 14,1% | 8,5% | 7,4% | 7,0% |
| Collina | 42,3% | 39,3% | 36,7% | 34,8% |
| Passo | 30,9% | 33,1% | 33,8% | 34,3% |
| Cresta | 12,6% | 16,3% | 17,7% | 18,3% |
| Vetta | 0,0% | 2,8% | 4,2% | 5,1% |
| PEAQ | 0,0% | 0,0% | 0,3% | 0,5% |

Rating medio: 331 → 350 → 360 → 366 · rating più alto dopo 3 anni (media): 891 · atleti a 800+ per città: 4,7 · fermi sul pavimento: 6,9%

Tappe dopo 3 anni: alla 5 o più 70% · alla 8 o più 28% · alla 10 o più 14,1% · alla 12 o più 7,8% · alla 20 0,0% · Tappa più alta 19

Premi in 3 anni, ogni 100 atleti in classifica: metà prezzo 128,1 · gratis 7,8 · incasso perso 4,5%
