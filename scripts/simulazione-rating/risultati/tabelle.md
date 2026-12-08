# Simulazione rating: tabelle

Generato da `bun run simula` (seme 20261208). Non modificare a mano: si riscrive a ogni lancio.

## 0. Quadro

| Città | Città simulate | Giornate di gara | In classifica a fine anno | Gare a testa (chi è in classifica) | Iscritti per giornata | Rimasti fuori (posti finiti) |
|---|---|---|---|---|---|---|
| 100 atleti | 30 | 24 | 81% | 5,3 | 20 | 0,0% |
| 300 atleti | 12 | 24 | 89% | 5,1 | 60 | 0,0% |
| 1.000 atleti | 6 | 48 | 88% | 5,0 | 98 | 2,6% |

Cosa dichiarano (città da 1.000): Dichiara giusto (entro il 5%) 36% · Si dichiara più lento 8% · Si dichiara più veloce 16% · «Non lo so» 24% · Salta la domanda 16%

## 1. Quante gare servono


**100 atleti** — distanza media dal rating giusto, in punti, dopo n gare (tra parentesi: quanti sono entro 50 punti)

| Cosa ha dichiarato | Atleti | Prima gara | Dopo 1 | Dopo 2 | Dopo 3 | Dopo 5 | Dopo 8 | Gare per avvicinarsi: mediana | 90° percentile | Non ci arriva in 6 gare |
|---|---|---|---|---|---|---|---|---|---|---|
| Dichiara giusto (entro il 5%) | 29 | 26 (82%) | 26 (84%) | 27 (84%) | 29 (82%) | 26 (84%) | 24 (84%) | 0 | 3 | 4% |
| Si dichiara più lento | 6 | 82 (29%) | 53 (47%) | 36 (77%) | 31 (78%) | 24 (90%) | 20 (96%) | 2 | 3 | 5% |
| Si dichiara più veloce | 13 | 69 (39%) | 48 (55%) | 36 (73%) | 31 (77%) | 29 (81%) | 31 (77%) | 2 | più di 5 | 15% |
| «Non lo so» | 19 | 60 (52%) | 45 (66%) | 31 (80%) | 28 (85%) | 24 (90%) | 23 (89%) | 0 | 3 | 3% |
| Salta la domanda | 14 | 86 (42%) | 60 (63%) | 43 (74%) | 34 (79%) | 25 (88%) | 22 (91%) | 1 | 5 | 7% |

**300 atleti** — distanza media dal rating giusto, in punti, dopo n gare (tra parentesi: quanti sono entro 50 punti)

| Cosa ha dichiarato | Atleti | Prima gara | Dopo 1 | Dopo 2 | Dopo 3 | Dopo 5 | Dopo 8 | Gare per avvicinarsi: mediana | 90° percentile | Non ci arriva in 6 gare |
|---|---|---|---|---|---|---|---|---|---|---|
| Dichiara giusto (entro il 5%) | 96 | 24 (89%) | 23 (90%) | 24 (89%) | 26 (86%) | 24 (90%) | 21 (94%) | 0 | 2 | 3% |
| Si dichiara più lento | 22 | 90 (21%) | 58 (46%) | 34 (76%) | 27 (84%) | 21 (92%) | 20 (95%) | 2 | 4 | 5% |
| Si dichiara più veloce | 43 | 68 (38%) | 45 (62%) | 33 (76%) | 31 (80%) | 28 (82%) | 27 (81%) | 1 | più di 5 | 14% |
| «Non lo so» | 63 | 63 (50%) | 45 (68%) | 32 (79%) | 28 (84%) | 22 (92%) | 19 (97%) | 1 | 3 | 3% |
| Salta la domanda | 42 | 95 (34%) | 65 (54%) | 44 (72%) | 32 (82%) | 22 (90%) | 21 (97%) | 1 | 5 | 10% |

**1.000 atleti** — distanza media dal rating giusto, in punti, dopo n gare (tra parentesi: quanti sono entro 50 punti)

| Cosa ha dichiarato | Atleti | Prima gara | Dopo 1 | Dopo 2 | Dopo 3 | Dopo 5 | Dopo 8 | Gare per avvicinarsi: mediana | 90° percentile | Non ci arriva in 6 gare |
|---|---|---|---|---|---|---|---|---|---|---|
| Dichiara giusto (entro il 5%) | 322 | 24 (89%) | 23 (92%) | 24 (90%) | 25 (89%) | 22 (93%) | 21 (93%) | 0 | 1 | 1% |
| Si dichiara più lento | 71 | 90 (23%) | 56 (50%) | 34 (74%) | 22 (91%) | 17 (97%) | 20 (93%) | 1 | 3 | 0% |
| Si dichiara più veloce | 137 | 69 (38%) | 46 (61%) | 34 (74%) | 30 (79%) | 28 (83%) | 26 (87%) | 1 | più di 5 | 12% |
| «Non lo so» | 213 | 65 (47%) | 43 (71%) | 30 (82%) | 26 (88%) | 21 (93%) | 19 (94%) | 1 | 3 | 3% |
| Salta la domanda | 138 | 97 (35%) | 68 (55%) | 47 (73%) | 36 (79%) | 25 (89%) | 20 (93%) | 1 | 5 | 10% |

Ordine giusto (1 = classifica identica all'ordine di forza vera): 100 atleti: inizio 0,74, fine 0,94 · 300 atleti: inizio 0,79, fine 0,96 · 1.000 atleti: inizio 0,80, fine 0,96

## 2. Leghe


**100 atleti** (atleti in classifica a fine anno: 81)

| Lega | Alla registrazione | Dopo 3 mesi | Dopo 6 mesi | Dopo 12 mesi | Atleti a fine anno (media per città) |
|---|---|---|---|---|---|
| Valle | 10,2% | 10,3% | 10,8% | 11,6% | 9,4 |
| Collina | 44,9% | 42,9% | 39,9% | 35,1% | 28,4 |
| Passo | 33,5% | 32,1% | 32,0% | 33,1% | 26,8 |
| Cresta | 11,5% | 14,4% | 16,6% | 18,0% | 14,6 |
| Vetta | 0,0% | 0,3% | 0,7% | 2,2% | 1,8 |
| PEAQ | 0,0% | 0,0% | 0,0% | 0,0% | 0,0 |

Rating più alto a fine anno (media): 659 · atleti a 800+ per città: 0,0 · città con almeno un atleta in Vetta: 77% (primo dopo 6 mesi, mediana) · con almeno uno in PEAQ: 0%

**300 atleti** (atleti in classifica a fine anno: 266)

| Lega | Alla registrazione | Dopo 3 mesi | Dopo 6 mesi | Dopo 12 mesi | Atleti a fine anno (media per città) |
|---|---|---|---|---|---|
| Valle | 13,4% | 11,4% | 11,0% | 9,9% | 26,3 |
| Collina | 42,5% | 42,6% | 40,1% | 36,7% | 97,6 |
| Passo | 31,6% | 30,1% | 31,1% | 32,7% | 86,8 |
| Cresta | 12,5% | 15,0% | 15,7% | 16,5% | 43,9 |
| Vetta | 0,0% | 1,0% | 2,1% | 4,2% | 11,1 |
| PEAQ | 0,0% | 0,0% | 0,0% | 0,0% | 0,0 |

Rating più alto a fine anno (media): 713 · atleti a 800+ per città: 0,0 · città con almeno un atleta in Vetta: 100% (primo dopo 2 mesi, mediana) · con almeno uno in PEAQ: 0%

**1.000 atleti** (atleti in classifica a fine anno: 881)

| Lega | Alla registrazione | Dopo 3 mesi | Dopo 6 mesi | Dopo 12 mesi | Atleti a fine anno (media per città) |
|---|---|---|---|---|---|
| Valle | 13,5% | 11,6% | 10,8% | 10,5% | 92,3 |
| Collina | 42,2% | 42,4% | 40,7% | 36,3% | 320,2 |
| Passo | 31,3% | 30,5% | 30,8% | 32,6% | 287,5 |
| Cresta | 13,0% | 14,6% | 15,8% | 16,8% | 148,3 |
| Vetta | 0,0% | 0,9% | 1,9% | 3,7% | 32,8 |
| PEAQ | 0,0% | 0,0% | 0,0% | 0,0% | 0,2 |

Rating più alto a fine anno (media): 771 · atleti a 800+ per città: 0,2 · città con almeno un atleta in Vetta: 100% (primo dopo 1 mesi, mediana) · con almeno uno in PEAQ: 17% (primo dopo 10 mesi)

Rating a fine anno nella città da 1.000 (chi è in classifica): metà degli atleti sotto 345 · il 25% migliore sopra 468 · il 10% sopra 563 · il 5% sopra 626 · l'1% sopra 688 · il 10% più basso sotto 181

Atleti in Cresta o più su a fine anno che non corrono da almeno 6 mesi (il rating non scende mai da fermi): 11,1%

## 3. Rating medio

| Città | Rating medio all'inizio | Dopo 6 mesi | Dopo 12 mesi | Variazione a testa | di cui +5 di benvenuto | di cui pavimento | di cui confronti |
|---|---|---|---|---|---|---|---|
| 100 atleti | 335 | 346 | 355 | +20,2 | +17,9 | +1,0 | 1,3 |
| 300 atleti | 333 | 346 | 359 | +26,0 | +21,7 | +1,5 | 2,7 |
| 1.000 atleti | 333 | 346 | 359 | +26,4 | +21,9 | +1,6 | 2,9 |

Atleti fermi sul pavimento a fine anno (città da 1.000): 3,2% · il loro rating è lontano dal giusto in media 30 punti · cosa avevano dichiarato: Dichiara giusto (entro il 5%) 5%, Si dichiara più lento 2%, Si dichiara più veloce 39%, «Non lo so» 29%, Salta la domanda 25%

## 4. Partenze con pochi iscritti


**100 atleti**

| Lega | Partenze in un anno | Partiti (mediana) | Partenze senza rating (meno di 5) | Distacco tra veloci e lenti (minuti sui 10 km) | primi 3 mesi | ultimi 3 mesi |
|---|---|---|---|---|---|---|
| Valle | 23,0 | 3 | 87% | 19,0 | 21,9 | 17,1 |
| Collina | 24,0 | 6 | 23% | 15,2 | 18,0 | 12,9 |
| Passo | 24,0 | 6 | 30% | 9,8 | 11,4 | 8,6 |
| Cresta | 23,3 | 3 | 74% | 8,6 | 8,3 | 8,0 |
| Vetta | 4,2 | 1 | 100% | – | – | – |
| PEAQ | 0,0 | – | – | – | – | – |

Gare corse che non muovono il rating: 31,6%

**300 atleti**

| Lega | Partenze in un anno | Partiti (mediana) | Partenze senza rating (meno di 5) | Distacco tra veloci e lenti (minuti sui 10 km) | primi 3 mesi | ultimi 3 mesi |
|---|---|---|---|---|---|---|
| Valle | 24,0 | 6 | 20% | 17,8 | 19,4 | 16,5 |
| Collina | 24,0 | 21 | 0% | 13,3 | 16,3 | 11,7 |
| Passo | 24,0 | 18 | 0% | 9,0 | 10,4 | 8,1 |
| Cresta | 24,0 | 9 | 5% | 8,0 | 9,5 | 6,9 |
| Vetta | 16,6 | 2 | 94% | 6,1 | – | 5,6 |
| PEAQ | 0,0 | – | – | – | – | – |

Gare corse che non muovono il rating: 3,8%

**1.000 atleti**

| Lega | Partenze in un anno | Partiti (mediana) | Partenze senza rating (meno di 5) | Distacco tra veloci e lenti (minuti sui 10 km) | primi 3 mesi | ultimi 3 mesi |
|---|---|---|---|---|---|---|
| Valle | 48,0 | 10 | 1% | 18,5 | 19,8 | 17,9 |
| Collina | 48,0 | 36 | 0% | 13,6 | 17,2 | 11,6 |
| Passo | 48,0 | 30 | 0% | 8,8 | 9,9 | 8,2 |
| Cresta | 48,0 | 15 | 0% | 7,6 | 9,0 | 6,8 |
| Vetta | 39,5 | 3 | 81% | 5,7 | – | 6,1 |
| PEAQ | 0,3 | 0 | 100% | – | – | – |

Gare corse che non muovono il rating: 1,7%

**Quanto conta la grandezza del gruppo** (tutte le città insieme, solo arrivati)

| Partiti nel gruppo | Sul podio | XP medi a gara | Variazione tipica del rating (±) | Un posto vale (K 60) |
|---|---|---|---|---|
| 2–4 (senza rating) | 90% | 179 | 0 | – |
| 5–9 | 46% | 207 | 23,1 | 7,5–15,0 punti |
| 10–19 | 22% | 193 | 19,5 | 3,3–6,7 punti |
| 20–40 | 10% | 186 | 18,9 | 2,1–3,2 punti |

## 9. Varianti dei numeri


**100 atleti**

| Variante | Ordine giusto a fine anno | Distanza dopo 3 gare, chi ha dichiarato male | Distanza dopo 3 gare, chi ha dichiarato giusto | Distanza dopo 5 gare, chi si è dichiarato più veloce | Rating medio in un anno | Gare senza rating | In Valle | In Vetta o PEAQ | Atleti in PEAQ per città | Rating più alto | Su e giù (ogni 100) | Distacco nelle partenze, ultimi 3 mesi (min) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Regole di oggi | 0,941 | 31 | 29 | 29 | +20,2 | 31,6% | 11,6% | 2,2% | 0,0 | 659 | 5,3 | 10,6 |
| K 40 (80 nelle prime 3) | 0,922 | 35 | 25 | 37 | +19,5 | 29,2% | 8,6% | 1,1% | 0,0 | 640 | 1,6 | 11,7 |
| K 90 (180 nelle prime 3) | 0,945 | 35 | 36 | 29 | +24,1 | 34,3% | 14,2% | 4,5% | 0,0 | 678 | 11,0 | 10,1 |
| Niente K doppio all'inizio (60 sempre) | 0,908 | 41 | 24 | 38 | +18,8 | 29,3% | 8,8% | 0,8% | 0,0 | 636 | 1,6 | 12,5 |
| K 180 nelle prime 3 | 0,947 | 34 | 36 | 30 | +24,1 | 34,2% | 14,0% | 4,4% | 0,0 | 676 | 9,9 | 10,0 |
| K 120 nelle prime 5 | 0,939 | 31 | 28 | 31 | +20,7 | 31,5% | 12,2% | 2,5% | 0,0 | 663 | 6,8 | 10,6 |
| Niente +5 di benvenuto | 0,946 | 31 | 27 | 30 | +2,2 | 31,8% | 14,8% | 1,1% | 0,0 | 648 | 5,6 | 10,9 |
| +5 solo nelle prime 5 gare | 0,943 | 30 | 29 | 29 | +16,9 | 31,7% | 12,2% | 2,2% | 0,0 | 658 | 5,5 | 10,6 |
| Pavimento a −200 | 0,941 | 30 | 29 | 28 | +18,9 | 31,7% | 12,1% | 2,2% | 0,0 | 659 | 5,3 | 10,5 |
| Risultato atteso su scala 400 | 0,937 | 33 | 32 | 33 | +20,4 | 33,3% | 13,4% | 3,2% | 0,0 | 668 | 8,6 | 10,5 |
| Partenza fino a 700 (10 km in 28') | 0,938 | 31 | 29 | 29 | +20,2 | 32,7% | 11,8% | 1,9% | 0,0 | 670 | 5,3 | 10,5 |
| Partenza da 50 a 700 | 0,938 | 31 | 29 | 30 | +20,3 | 32,8% | 12,9% | 1,9% | 0,0 | 670 | 5,1 | 10,5 |
| Minimo 4 classificati | 0,945 | 31 | 29 | 29 | +22,5 | 20,4% | 12,1% | 2,9% | 0,0 | 665 | 6,8 | 10,4 |
| Minimo 3 classificati | 0,949 | 31 | 29 | 28 | +24,6 | 10,5% | 11,1% | 3,9% | 0,0 | 686 | 9,0 | 10,5 |
| Soglie più basse in alto (Vetta da 600, PEAQ da 700) | 0,935 | 30 | 29 | 28 | +19,9 | 35,0% | 12,1% | 3,3% | 0,0 | 624 | 5,0 | 10,6 |
| Margine di retrocessione 50 | 0,935 | 30 | 29 | 28 | +21,5 | 30,0% | 5,8% | 2,3% | 0,0 | 660 | 1,5 | 11,6 |
| Nessuna gara protetta | 0,943 | 31 | 29 | 28 | +20,3 | 31,7% | 12,1% | 2,2% | 0,0 | 659 | 7,3 | 10,5 |
| Partenze piccole unite (sotto 5 iscritti) | 0,949 | 31 | 25 | 30 | +25,0 | 1,8% | 12,9% | 3,2% | 0,0 | 702 | 4,4 | 14,6 |
| Partenze piccole unite (sotto 8 iscritti) | 0,949 | 32 | 24 | 33 | +24,4 | 0,0% | 13,4% | 2,6% | 0,0 | 688 | 2,4 | 19,5 |
| Partenze unite + partenza fino a 700 | 0,949 | 33 | 24 | 34 | +24,4 | 0,0% | 13,4% | 2,9% | 0,0 | 712 | 2,4 | 19,5 |
| (ipotesi) giornata meno variabile: ±2,5% | 0,947 | 28 | 27 | 27 | +20,8 | 31,5% | 12,1% | 2,5% | 0,0 | 660 | 5,8 | 10,3 |
| (ipotesi) giornata più variabile: ±6% | 0,934 | 33 | 31 | 29 | +19,9 | 30,6% | 11,2% | 2,0% | 0,0 | 657 | 4,6 | 10,7 |

**300 atleti**

| Variante | Ordine giusto a fine anno | Distanza dopo 3 gare, chi ha dichiarato male | Distanza dopo 3 gare, chi ha dichiarato giusto | Distanza dopo 5 gare, chi si è dichiarato più veloce | Rating medio in un anno | Gare senza rating | In Valle | In Vetta o PEAQ | Atleti in PEAQ per città | Rating più alto | Su e giù (ogni 100) | Distacco nelle partenze, ultimi 3 mesi (min) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Regole di oggi | 0,958 | 30 | 26 | 28 | +26,0 | 3,8% | 9,9% | 4,2% | 0,0 | 713 | 7,7 | 10,0 |
| K 40 (80 nelle prime 3) | 0,945 | 34 | 23 | 36 | +23,9 | 3,7% | 9,0% | 3,0% | 0,0 | 674 | 2,7 | 10,4 |
| K 90 (180 nelle prime 3) | 0,961 | 33 | 31 | 27 | +31,6 | 3,8% | 11,3% | 6,4% | 0,5 | 783 | 15,1 | 9,6 |
| Niente K doppio all'inizio (60 sempre) | 0,934 | 41 | 22 | 38 | +22,3 | 3,3% | 9,2% | 2,5% | 0,0 | 673 | 3,6 | 10,9 |
| K 180 nelle prime 3 | 0,962 | 33 | 32 | 26 | +31,9 | 3,8% | 11,1% | 6,1% | 0,4 | 776 | 13,6 | 9,6 |
| K 120 nelle prime 5 | 0,956 | 30 | 26 | 30 | +26,5 | 4,0% | 10,0% | 4,6% | 0,1 | 717 | 9,4 | 10,0 |
| Niente +5 di benvenuto | 0,960 | 30 | 25 | 27 | +3,9 | 3,1% | 13,7% | 2,8% | 0,0 | 685 | 8,7 | 10,2 |
| +5 solo nelle prime 5 gare | 0,960 | 29 | 26 | 29 | +20,5 | 3,5% | 10,5% | 3,9% | 0,0 | 712 | 8,1 | 10,0 |
| Pavimento a −200 | 0,959 | 29 | 26 | 26 | +24,3 | 3,8% | 10,3% | 4,2% | 0,0 | 713 | 7,7 | 9,9 |
| Risultato atteso su scala 400 | 0,953 | 33 | 29 | 32 | +27,1 | 3,8% | 11,0% | 5,4% | 0,1 | 737 | 12,2 | 10,0 |
| Partenza fino a 700 (10 km in 28') | 0,957 | 30 | 26 | 28 | +25,9 | 4,5% | 10,0% | 4,3% | 0,1 | 722 | 7,6 | 9,9 |
| Partenza da 50 a 700 | 0,957 | 31 | 27 | 28 | +26,2 | 4,0% | 11,6% | 4,2% | 0,1 | 722 | 7,2 | 9,8 |
| Minimo 4 classificati | 0,958 | 30 | 26 | 28 | +26,3 | 2,6% | 9,7% | 4,1% | 0,1 | 733 | 8,0 | 10,1 |
| Minimo 3 classificati | 0,958 | 30 | 26 | 28 | +26,6 | 1,4% | 9,6% | 4,1% | 0,1 | 761 | 8,2 | 10,1 |
| Soglie più basse in alto (Vetta da 600, PEAQ da 700) | 0,957 | 30 | 26 | 29 | +25,9 | 5,6% | 9,9% | 7,7% | 1,9 | 713 | 8,1 | 9,9 |
| Margine di retrocessione 50 | 0,956 | 29 | 26 | 27 | +26,0 | 4,9% | 6,9% | 4,2% | 0,0 | 709 | 2,2 | 10,3 |
| Nessuna gara protetta | 0,958 | 30 | 26 | 28 | +25,8 | 3,9% | 10,3% | 4,0% | 0,0 | 712 | 10,2 | 10,0 |
| Partenze piccole unite (sotto 5 iscritti) | 0,958 | 29 | 25 | 28 | +26,5 | 0,3% | 9,8% | 3,6% | 0,1 | 756 | 7,4 | 10,8 |
| Partenze piccole unite (sotto 8 iscritti) | 0,957 | 29 | 25 | 28 | +26,3 | 0,0% | 11,2% | 3,6% | 0,1 | 752 | 5,7 | 11,9 |
| Partenze unite + partenza fino a 700 | 0,957 | 30 | 25 | 28 | +26,3 | 0,0% | 11,2% | 4,0% | 0,3 | 775 | 5,5 | 11,9 |
| (ipotesi) giornata meno variabile: ±2,5% | 0,962 | 27 | 23 | 27 | +26,3 | 4,0% | 10,0% | 4,4% | 0,1 | 712 | 9,0 | 9,8 |
| (ipotesi) giornata più variabile: ±6% | 0,951 | 33 | 28 | 31 | +25,3 | 3,9% | 9,6% | 3,8% | 0,0 | 703 | 6,1 | 10,1 |

**1.000 atleti**

| Variante | Ordine giusto a fine anno | Distanza dopo 3 gare, chi ha dichiarato male | Distanza dopo 3 gare, chi ha dichiarato giusto | Distanza dopo 5 gare, chi si è dichiarato più veloce | Rating medio in un anno | Gare senza rating | In Valle | In Vetta o PEAQ | Atleti in PEAQ per città | Rating più alto | Su e giù (ogni 100) | Distacco nelle partenze, ultimi 3 mesi (min) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Regole di oggi | 0,960 | 29 | 25 | 28 | +26,4 | 1,7% | 10,5% | 3,7% | 0,2 | 771 | 7,8 | 10,2 |
| K 40 (80 nelle prime 3) | 0,945 | 35 | 22 | 37 | +24,1 | 1,8% | 9,0% | 3,0% | 0,0 | 699 | 2,4 | 10,9 |
| K 90 (180 nelle prime 3) | 0,965 | 31 | 32 | 27 | +31,9 | 1,9% | 11,7% | 6,0% | 2,3 | 820 | 14,9 | 9,8 |
| Niente K doppio all'inizio (60 sempre) | 0,935 | 42 | 22 | 39 | +22,2 | 1,6% | 9,6% | 2,6% | 0,0 | 706 | 3,3 | 11,4 |
| K 180 nelle prime 3 | 0,966 | 31 | 32 | 26 | +32,5 | 1,9% | 11,8% | 5,7% | 2,0 | 818 | 12,8 | 9,7 |
| K 120 nelle prime 5 | 0,959 | 29 | 24 | 30 | +26,9 | 1,7% | 10,7% | 4,1% | 0,3 | 782 | 9,6 | 10,2 |
| Niente +5 di benvenuto | 0,963 | 29 | 24 | 27 | +3,9 | 1,7% | 14,4% | 2,6% | 0,0 | 704 | 8,4 | 10,4 |
| +5 solo nelle prime 5 gare | 0,962 | 29 | 25 | 29 | +20,7 | 1,8% | 11,6% | 3,6% | 0,2 | 764 | 8,4 | 10,3 |
| Pavimento a −200 | 0,961 | 29 | 25 | 26 | +24,6 | 1,7% | 10,8% | 3,7% | 0,2 | 771 | 7,9 | 10,2 |
| Risultato atteso su scala 400 | 0,956 | 33 | 28 | 33 | +27,5 | 1,8% | 11,8% | 5,3% | 1,7 | 800 | 13,1 | 10,3 |
| Partenza fino a 700 (10 km in 28') | 0,960 | 29 | 25 | 29 | +26,4 | 2,0% | 10,5% | 4,1% | 0,8 | 787 | 8,0 | 10,1 |
| Partenza da 50 a 700 | 0,961 | 30 | 26 | 29 | +26,9 | 1,9% | 12,1% | 4,1% | 0,8 | 787 | 7,3 | 9,7 |
| Minimo 4 classificati | 0,960 | 29 | 25 | 28 | +26,5 | 1,2% | 10,4% | 3,7% | 0,5 | 785 | 7,9 | 10,2 |
| Minimo 3 classificati | 0,960 | 29 | 25 | 29 | +26,6 | 0,7% | 10,4% | 3,6% | 1,2 | 803 | 8,0 | 10,2 |
| Soglie più basse in alto (Vetta da 600, PEAQ da 700) | 0,960 | 29 | 26 | 28 | +26,4 | 2,2% | 10,5% | 7,9% | 10,2 | 723 | 8,7 | 9,9 |
| Margine di retrocessione 50 | 0,958 | 29 | 25 | 28 | +26,4 | 2,2% | 6,8% | 3,8% | 0,2 | 770 | 2,1 | 10,6 |
| Nessuna gara protetta | 0,961 | 29 | 24 | 28 | +26,2 | 1,8% | 10,7% | 3,6% | 0,2 | 769 | 9,7 | 10,1 |
| Partenze piccole unite (sotto 5 iscritti) | 0,960 | 29 | 24 | 28 | +26,5 | 0,1% | 10,6% | 3,5% | 0,5 | 804 | 7,8 | 10,4 |
| Partenze piccole unite (sotto 8 iscritti) | 0,960 | 29 | 24 | 29 | +26,3 | 0,0% | 10,6% | 3,4% | 0,3 | 791 | 7,3 | 10,8 |
| Partenze unite + partenza fino a 700 | 0,960 | 29 | 24 | 30 | +26,3 | 0,0% | 10,6% | 3,8% | 1,3 | 816 | 7,2 | 10,8 |
| (ipotesi) giornata meno variabile: ±2,5% | 0,963 | 27 | 23 | 27 | +26,8 | 1,7% | 10,6% | 4,1% | 0,3 | 791 | 8,8 | 9,9 |
| (ipotesi) giornata più variabile: ±6% | 0,954 | 33 | 28 | 31 | +25,8 | 1,8% | 9,9% | 3,4% | 0,0 | 760 | 6,1 | 10,5 |

## 5. K 120 nelle prime tre gare (città da 1.000)

| Variante | Dichiarato male: dopo 1 | dopo 2 | dopo 3 | dopo 5 | Dichiarato giusto: dopo 1 | dopo 3 | dopo 5 |
|---|---|---|---|---|---|---|---|
| Niente K doppio all'inizio (60 sempre) | 62 | 50 | 42 | 30 | 21 | 22 | 25 |
| Regole di oggi | 51 | 36 | 29 | 23 | 23 | 25 | 22 |
| K 180 nelle prime 3 | 45 | 33 | 31 | 23 | 28 | 32 | 24 |
| K 120 nelle prime 5 | 52 | 36 | 29 | 26 | 23 | 24 | 26 |

## 6. Promozioni e retrocessioni

| Città | Promozioni (ogni 100 atleti in classifica) | Retrocessioni | Atleti promossi almeno una volta | Retrocessi almeno una volta | Su e giù (promossi e retrocessi) | Promossi 2 volte o più |
|---|---|---|---|---|---|---|
| 100 atleti | 33 | 15 | 31,3% | 14,4% | 5,3% | 1,4% |
| 300 atleti | 41 | 16 | 37,6% | 14,3% | 7,7% | 3,0% |
| 1.000 atleti | 39 | 16 | 36,2% | 14,8% | 7,8% | 3,1% |

Chi fa su e giù (città da 1.000): Dichiara giusto (entro il 5%) 9,2% · Si dichiara più lento 4,2% · Si dichiara più veloce 9,0% · «Non lo so» 7,9% · Salta la domanda 5,3% · gare fatte in media: 10,5 (tutti: 5,0)

Promozioni arrivate nelle prime 3 gare (K 120): 71%

## 7. Conviene barare? (40 atleti forti, 40'–48' sui 10 km, 10 gare l'anno, in una città da 1.000)

| Comportamento | Iscrizioni | Gare partite | Ritiri | Podi | Vittorie | Promozioni | Rating a fine anno | Lega più frequente | XP in un anno | Tappa (mediana) | Gare a metà prezzo | Gare gratis |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Onesto | 9,9 | 9,3 | 0,1 | 0,7 | 0,2 | 0,7 | 519 | Cresta | 1571 | 6 | 1,02 | 0,00 |
| Dichiara 70' (parte in Valle) | 9,3 | 8,7 | 0,1 | 4,2 | 1,6 | 2,1 | 430 | Passo | 2190 | 7 | 1,25 | 0,00 |
| Si ritira per non salire | 9,5 | 8,9 | 2,1 | 1,4 | 0,3 | 0,0 | 476 | Passo | 1352 | 5 | 1,00 | 0,00 |
| Dichiara 70' e si ritira per non salire | 9,9 | 9,3 | 4,5 | 3,1 | 1,1 | 0,0 | 165 | Valle | 1370 | 5 | 1,01 | 0,00 |
| Parte solo se è tra i primi 3 della griglia | 9,8 | 0,4 | 0,0 | 0,2 | 0,0 | 0,3 | 477 | Cresta | 145 | 1 | 0,29 | 0,00 |

Nella popolazione normale (chi ha fatto almeno 4 gare): podi ogni 10 gare, chi si è dichiarato più lento 2,4, chi ha dichiarato giusto 1,2; XP a gara 200 contro 168

**Dichiarare lento con regole diverse** (stessi 40 atleti: onesti contro chi dichiara 70')

| Regole | Podi: onesto | Podi: furbo | XP: onesto | XP: furbo | Vantaggio in XP | Rating a fine anno: onesto | furbo |
|---|---|---|---|---|---|---|---|
| Regole di oggi | 0,7 | 4,2 | 1571 | 2190 | +39% | 519 | 430 |
| K 180 nelle prime 3 | 0,9 | 3,7 | 1640 | 2223 | +36% | 529 | 469 |
| K 120 nelle prime 5 | 0,8 | 3,9 | 1603 | 2260 | +41% | 521 | 456 |
| K 180 nelle prime 5 | 1,0 | 3,4 | 1686 | 2304 | +37% | 531 | 504 |
| Niente XP per la promozione | 0,7 | 4,2 | 1468 | 1879 | +28% | 519 | 430 |
| XP del podio dimezzati (30 / 20 / 12) | 0,7 | 4,2 | 1557 | 2098 | +35% | 519 | 430 |
| XP per punto di rating dimezzati (1 per punto, massimo 50) | 0,7 | 4,2 | 1475 | 1930 | +31% | 519 | 430 |
| Niente XP promozione + XP per punto dimezzati | 0,7 | 4,2 | 1372 | 1619 | +18% | 519 | 430 |

## 8. Tappe e costo dei premi

XP medi (città da 1.000): prima gara 286 · gare successive 163 (senza podio 144, con podio 273)

| Tappa | XP totali | Gare necessarie (simulate, mediana) | Gare necessarie (stima) | Anni con 3,5 gare l'anno | Anni con 8 | Anni con 16 | Atleti in classifica che ci arrivano nel primo anno |
|---|---|---|---|---|---|---|---|
| 2 | 200 | 1 | 1 | 0,3 | 0,1 | 0,1 | 99,7% |
| 3 | 450 | 3 | 3 | 0,9 | 0,4 | 0,2 | 75,7% |
| 5 | 1100 | 6 | 7 | 2,0 | 0,9 | 0,4 | 29,7% |
| 6 | 1500 | 9 | 9 | 2,6 | 1,1 | 0,6 | 16,0% |
| 8 | 2450 | 15 | 15 | 4,3 | 1,9 | 0,9 | 3,6% |
| 10 | 3600 | – | 22 | 6,3 | 2,8 | 1,4 | 0,2% |
| 12 | 4950 | – | 30 | 8,6 | 3,8 | 1,9 | 0,0% |
| 15 | 7350 | – | 45 | 12,9 | 5,6 | 2,8 | 0,0% |
| 18 | 10200 | – | 62 | 17,7 | 7,8 | 3,9 | 0,0% |
| 20 | 12350 | – | 76 | 21,7 | 9,5 | 4,8 | 0,0% |

**Costo dei premi nel primo anno**

| Città | Iscrizioni in un anno | Metà prezzo ricevute (ogni 100 atleti che hanno corso) | usate | Gratis ricevute | usate | Incasso perso | Sconto medio per atleta che ha corso |
|---|---|---|---|---|---|---|---|
| 100 atleti | 478 | 105,2 | 88,6 | 0,0 | 0,0 | 8,2% | 6,65 € |
| 300 atleti | 1437 | 103,8 | 88,0 | 0,0 | 0,0 | 8,2% | 6,60 € |
| 1.000 atleti | 4713 | 103,4 | 86,2 | 0,0 | 0,0 | 8,1% | 6,46 € |

Premi che costano: Tappa 2 metà prezzo, Tappa 8 metà prezzo, Tappa 12 gara gratis, Tappa 18 gara gratis. Prezzo ipotizzato: 15 € a gara.

## 10. E dopo tre anni? (stessi atleti, nessun nuovo iscritto)


**300 atleti**

| Lega | Alla registrazione | Dopo 1 anno | Dopo 2 anni | Dopo 3 anni |
|---|---|---|---|---|
| Valle | 12,9% | 10,8% | 10,6% | 10,3% |
| Collina | 43,9% | 37,3% | 32,4% | 30,0% |
| Passo | 30,7% | 32,1% | 33,3% | 33,0% |
| Cresta | 12,5% | 16,2% | 17,4% | 19,0% |
| Vetta | 0,0% | 3,6% | 6,2% | 7,2% |
| PEAQ | 0,0% | 0,0% | 0,1% | 0,5% |

Rating medio: 331 → 355 → 370 → 380 · rating più alto dopo 3 anni (media): 803 · atleti a 800+ per città: 1,3 · fermi sul pavimento: 3,4%

Tappe dopo 3 anni: alla 5 o più 75% · alla 8 o più 33% · alla 10 o più 18,6% · alla 12 o più 8,9% · alla 20 0,0% · Tappa più alta 17

Premi in 3 anni, ogni 100 atleti in classifica: metà prezzo 132,4 · gratis 8,9 · incasso perso 4,7%

**1.000 atleti**

| Lega | Alla registrazione | Dopo 1 anno | Dopo 2 anni | Dopo 3 anni |
|---|---|---|---|---|
| Valle | 14,1% | 11,0% | 10,5% | 10,6% |
| Collina | 42,4% | 37,4% | 32,5% | 29,9% |
| Passo | 30,9% | 32,5% | 34,0% | 33,7% |
| Cresta | 12,6% | 15,6% | 17,2% | 18,7% |
| Vetta | 0,0% | 3,4% | 5,5% | 6,2% |
| PEAQ | 0,0% | 0,0% | 0,3% | 0,8% |

Rating medio: 331 → 355 → 370 → 380 · rating più alto dopo 3 anni (media): 814 · atleti a 800+ per città: 8,3 · fermi sul pavimento: 4,1%

Tappe dopo 3 anni: alla 5 o più 74% · alla 8 o più 31% · alla 10 o più 17,3% · alla 12 o più 8,9% · alla 20 0,0% · Tappa più alta 19

Premi in 3 anni, ogni 100 atleti in classifica: metà prezzo 131,2 · gratis 9,0 · incasso perso 4,6%
