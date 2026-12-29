# Simulazione delle sfide tra atleti: tabelle

Generato da `bun run simula:sfide` (seme 20261208). Non modificare a mano: si riscrive a ogni lancio.

## A. Quadro delle sfide (uso medio)

| Città | Atleti che fanno almeno una sfida | Sfide in un anno | Persone a sfida (media) | 2–4 persone | 5–9 | 10 o più | Sfide a testa (chi ne fa) | Aperte alla città | Scelte con rating | Hanno mosso il rating | nei primi 3 mesi | negli ultimi 3 mesi | Sfide con rating a testa (chi ne ha almeno una) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 100 atleti | 28% | 59 | 3,3 | 80% | 18% | 2% | 7,1 | 55% | 13% | 10% | 2% | 13% | 2,6 |
| 300 atleti | 28% | 196 | 3,6 | 78% | 19% | 3% | 8,4 | 62% | 13% | 9% | 3% | 13% | 2,4 |
| 1.000 atleti | 30% | 527 | 5,3 | 52% | 36% | 12% | 9,3 | 50% | 28% | 21% | 7% | 29% | 3,3 |

Città da 1.000: delle sfide scelte con rating, 25% non muovono il rating perché ci sono meno di 5 persone con una gara PEAQ finita (persone con una gara PEAQ in queste sfide: mediana 4). Chi aveva già fatto 2 sfide con rating nel mese e resta fermo: 1,9% delle volte. Variazione tipica del rating in una sfida che lo muove: ±6,0 punti (in una gara PEAQ: ±18,5).

## B. La classifica: con le sfide è più giusta?


**100 atleti**

| Stagione | Sfide in un anno | Che muovono il rating | Ordine giusto a fine anno | Distanza dal rating giusto (punti) | Rating medio in un anno | di cui con le sfide | Promozioni ogni 100 (con le sfide) | Su e giù ogni 100 | In Vetta o PEAQ | Fermi sul pavimento |
|---|---|---|---|---|---|---|---|---|---|---|
| Senza sfide | 0 | – | 0,949 | 30 | +19,5 | – | 27 (0) | 1,4 | 2,9% | 3,5% |
| Poche sfide | 13 | 7% | 0,949 | 30 | +19,5 | +0,0 | 27 (0) | 1,4 | 2,9% | 3,5% |
| Uso medio | 59 | 10% | 0,949 | 30 | +19,5 | +0,0 | 27 (0) | 1,3 | 2,9% | 3,6% |
| Tante sfide | 179 | 12% | 0,953 | 29 | +19,6 | +0,1 | 28 (2) | 1,4 | 3,0% | 4,1% |

**300 atleti**

| Stagione | Sfide in un anno | Che muovono il rating | Ordine giusto a fine anno | Distanza dal rating giusto (punti) | Rating medio in un anno | di cui con le sfide | Promozioni ogni 100 (con le sfide) | Su e giù ogni 100 | In Vetta o PEAQ | Fermi sul pavimento |
|---|---|---|---|---|---|---|---|---|---|---|
| Senza sfide | 0 | – | 0,958 | 29 | +21,0 | – | 33 (0) | 2,2 | 3,4% | 4,7% |
| Poche sfide | 49 | 5% | 0,958 | 29 | +21,0 | +0,0 | 32 (0) | 2,2 | 3,4% | 4,7% |
| Uso medio | 196 | 9% | 0,959 | 28 | +21,0 | +0,1 | 33 (1) | 2,2 | 3,4% | 4,8% |
| Tante sfide | 491 | 17% | 0,962 | 28 | +21,4 | +0,3 | 34 (2) | 2,5 | 3,7% | 5,2% |

**1.000 atleti**

| Stagione | Sfide in un anno | Che muovono il rating | Ordine giusto a fine anno | Distanza dal rating giusto (punti) | Rating medio in un anno | di cui con le sfide | Promozioni ogni 100 (con le sfide) | Su e giù ogni 100 | In Vetta o PEAQ | Fermi sul pavimento |
|---|---|---|---|---|---|---|---|---|---|---|
| Senza sfide | 0 | – | 0,960 | 28 | +20,9 | – | 32 (0) | 2,7 | 3,2% | 5,0% |
| Poche sfide | 201 | 6% | 0,960 | 28 | +20,9 | +0,0 | 32 (0) | 2,7 | 3,2% | 5,0% |
| Uso medio | 527 | 21% | 0,962 | 27 | +21,1 | +0,2 | 33 (1) | 2,7 | 3,3% | 5,2% |
| Tante sfide | 1379 | 21% | 0,966 | 26 | +21,5 | +0,5 | 34 (2) | 2,9 | 3,4% | 5,5% |

**Gli stessi atleti senza e con le sfide** (uso medio): distanza dal rating giusto a fine anno, in punti

| Città | Nessuna sfida con rating | 1–4 sfide con rating | 5–9 | 10 o più |
|---|---|---|---|---|
| 100 atleti | 31 → 31 (75 atleti) | 25 → 24 (12 atleti) | 27 → 24 (2 atleti) | – |
| 300 atleti | 29 → 29 (216 atleti) | 27 → 25 (46 atleti) | 23 → 21 (5 atleti) | – |
| 1.000 atleti | 29 → 29 (643 atleti) | 25 → 24 (180 atleti) | 24 → 20 (51 atleti) | 25 → 19 (6 atleti) |

## C. XP, Tappe e premi

Atleti che nell'anno hanno fatto almeno una gara o una sfida. Prezzo ipotizzato di una gara: 15 €.


**100 atleti**

| Stagione | XP dalle gare | XP dalle sfide | Tappa 3 o più | Tappa 5 o più | Tappa 8 o più | Maglie (Tappa 10) ogni 100 | Prima gara a metà prezzo | Metà prezzo ricevute ogni 100 | Gare gratis ogni 100 | Incasso perso | Alla Tappa 2 senza una gara PEAQ |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Senza sfide | 893 | 0 | 74% | 28% | 3,4% | 0,0 | 0,0% | 103 | 0,0 | 8,0% | 0,0% |
| Poche sfide | 890 | 22 | 75% | 29% | 3,9% | 0,0 | 0,4% | 103 | 0,0 | 8,1% | 0,0% |
| Uso medio | 882 | 107 | 78% | 34% | 5,2% | 0,1 | 2,6% | 105 | 0,0 | 8,2% | 0,9% |
| Tante sfide | 873 | 377 | 82% | 49% | 10,0% | 1,1 | 11,9% | 110 | 0,0 | 8,8% | 2,1% |

**300 atleti**

| Stagione | XP dalle gare | XP dalle sfide | Tappa 3 o più | Tappa 5 o più | Tappa 8 o più | Maglie (Tappa 10) ogni 100 | Prima gara a metà prezzo | Metà prezzo ricevute ogni 100 | Gare gratis ogni 100 | Incasso perso | Alla Tappa 2 senza una gara PEAQ |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Senza sfide | 869 | 0 | 73% | 27% | 2,4% | 0,1 | 0,0% | 102 | 0,0 | 8,0% | 0,0% |
| Poche sfide | 864 | 27 | 74% | 28% | 2,9% | 0,1 | 0,3% | 102 | 0,0 | 8,1% | 0,3% |
| Uso medio | 858 | 129 | 77% | 34% | 4,5% | 0,2 | 3,0% | 104 | 0,0 | 8,3% | 1,0% |
| Tante sfide | 846 | 419 | 82% | 49% | 10,1% | 1,3 | 13,3% | 110 | 0,0 | 8,9% | 2,5% |

**1.000 atleti**

| Stagione | XP dalle gare | XP dalle sfide | Tappa 3 o più | Tappa 5 o più | Tappa 8 o più | Maglie (Tappa 10) ogni 100 | Prima gara a metà prezzo | Metà prezzo ricevute ogni 100 | Gare gratis ogni 100 | Incasso perso | Alla Tappa 2 senza una gara PEAQ |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Senza sfide | 846 | 0 | 73% | 25% | 2,2% | 0,1 | 0,0% | 102 | 0,0 | 8,0% | 0,0% |
| Poche sfide | 839 | 37 | 74% | 27% | 2,7% | 0,1 | 0,6% | 102 | 0,0 | 8,1% | 0,5% |
| Uso medio | 831 | 152 | 77% | 34% | 4,6% | 0,2 | 4,6% | 104 | 0,0 | 8,3% | 1,6% |
| Tante sfide | 816 | 467 | 82% | 51% | 9,8% | 1,2 | 16,6% | 110 | 0,0 | 8,9% | 3,4% |

## D. Varianti dei numeri delle sfide (uso medio)


**300 atleti**

| Variante | Sfide che muovono il rating | Ordine giusto | Distanza dal giusto | Rating medio in un anno | Su e giù ogni 100 | XP dalle sfide a testa | Tappa 5 o più | Incasso perso |
|---|---|---|---|---|---|---|---|---|
| Senza sfide | – | 0,958 | 29 | +21,0 | 2,2 | 0 | 27% | 8,0% |
| Proposta: K 30, minimo 5, 2 con rating e 4 con XP al mese, 50 XP | 9% | 0,959 | 28 | +21,0 | 2,2 | 129 | 34% | 8,3% |
| K 20 | 9% | 0,959 | 29 | +21,0 | 2,2 | 128 | 34% | 8,3% |
| K 45 | 9% | 0,959 | 29 | +21,1 | 2,3 | 128 | 34% | 8,3% |
| K 60 (come una gara PEAQ) | 9% | 0,960 | 29 | +21,1 | 2,4 | 128 | 34% | 8,3% |
| Minimo 4 con una gara PEAQ | 16% | 0,960 | 28 | +21,1 | 2,2 | 128 | 34% | 8,3% |
| Minimo 3 con una gara PEAQ | 27% | 0,960 | 28 | +21,2 | 2,3 | 128 | 34% | 8,3% |
| 1 sfida con rating al mese | 9% | 0,959 | 28 | +21,0 | 2,1 | 129 | 34% | 8,3% |
| 4 sfide con rating al mese | 9% | 0,959 | 28 | +21,0 | 2,2 | 129 | 34% | 8,3% |
| 25 XP a sfida | 9% | 0,959 | 28 | +21,0 | 2,2 | 64 | 30% | 8,1% |
| XP solo per 2 sfide al mese | 9% | 0,959 | 28 | +21,0 | 2,2 | 122 | 34% | 8,3% |
| Le sfide con rating contano tra le prime gare (K doppio e +5 anche nelle sfide) | 9% | 0,959 | 28 | +21,5 | 2,3 | 129 | 34% | 8,3% |
| Senza pavimento nelle sfide | 9% | 0,959 | 29 | +21,0 | 2,3 | 129 | 34% | 8,3% |
| Idea nuova: le sfide spostano il rating al massimo di ±50 tra una gara PEAQ e l'altra | 9% | 0,959 | 28 | +21,0 | 2,2 | 129 | 34% | 8,3% |
| Idea nuova: le sfide spostano il rating al massimo di ±100 tra una gara PEAQ e l'altra | 9% | 0,959 | 28 | +21,0 | 2,2 | 129 | 34% | 8,3% |
| Idea nuova: le sfide spostano il rating al massimo di ±50 in tutto | 9% | 0,959 | 28 | +21,0 | 2,2 | 129 | 34% | 8,3% |
| Idea nuova: le sfide spostano il rating al massimo di ±100 in tutto | 9% | 0,959 | 28 | +21,0 | 2,2 | 129 | 34% | 8,3% |
| Decise il 15 dicembre: ±50 tra una gara PEAQ e l'altra, XP per 2 sfide al mese | 9% | 0,959 | 28 | +21,0 | 2,2 | 122 | 34% | 8,3% |
| Idea nuova: XP solo con almeno 3 arrivati | 9% | 0,959 | 28 | +21,0 | 2,2 | 98 | 33% | 8,2% |
| (ipotesi) sfide piccole (giri di 3–6 amici) | 6% | 0,959 | 28 | +21,0 | 2,3 | 128 | 34% | 8,3% |
| (ipotesi) sfide grandi (giri di 15–40, come un club) | 16% | 0,960 | 28 | +21,1 | 2,3 | 173 | 37% | 8,4% |
| (ipotesi) giri di forza più simile | 10% | 0,959 | 28 | +21,1 | 2,3 | 126 | 34% | 8,3% |
| (ipotesi) nessuna sfida aperta alla città | 7% | 0,958 | 29 | +21,0 | 2,2 | 127 | 34% | 8,3% |

**1.000 atleti**

| Variante | Sfide che muovono il rating | Ordine giusto | Distanza dal giusto | Rating medio in un anno | Su e giù ogni 100 | XP dalle sfide a testa | Tappa 5 o più | Incasso perso |
|---|---|---|---|---|---|---|---|---|
| Senza sfide | – | 0,960 | 28 | +20,9 | 2,7 | 0 | 25% | 8,0% |
| Proposta: K 30, minimo 5, 2 con rating e 4 con XP al mese, 50 XP | 21% | 0,962 | 27 | +21,1 | 2,7 | 152 | 34% | 8,3% |
| K 20 | 21% | 0,962 | 27 | +21,1 | 2,5 | 152 | 34% | 8,3% |
| K 45 | 21% | 0,962 | 27 | +21,3 | 2,8 | 152 | 34% | 8,3% |
| K 60 (come una gara PEAQ) | 21% | 0,962 | 27 | +21,4 | 2,9 | 152 | 34% | 8,3% |
| Minimo 4 con una gara PEAQ | 27% | 0,962 | 27 | +21,2 | 2,6 | 152 | 34% | 8,3% |
| Minimo 3 con una gara PEAQ | 36% | 0,962 | 27 | +21,2 | 2,8 | 152 | 34% | 8,3% |
| 1 sfida con rating al mese | 20% | 0,962 | 27 | +21,1 | 2,6 | 152 | 34% | 8,3% |
| 4 sfide con rating al mese | 21% | 0,962 | 27 | +21,2 | 2,7 | 152 | 34% | 8,3% |
| 25 XP a sfida | 21% | 0,962 | 27 | +21,1 | 2,7 | 76 | 29% | 8,1% |
| XP solo per 2 sfide al mese | 21% | 0,962 | 27 | +21,1 | 2,7 | 142 | 33% | 8,3% |
| Le sfide con rating contano tra le prime gare (K doppio e +5 anche nelle sfide) | 21% | 0,963 | 27 | +22,1 | 2,7 | 152 | 34% | 8,3% |
| Senza pavimento nelle sfide | 21% | 0,962 | 27 | +21,0 | 2,7 | 152 | 34% | 8,3% |
| Idea nuova: le sfide spostano il rating al massimo di ±50 tra una gara PEAQ e l'altra | 21% | 0,962 | 27 | +21,1 | 2,7 | 152 | 34% | 8,3% |
| Idea nuova: le sfide spostano il rating al massimo di ±100 tra una gara PEAQ e l'altra | 21% | 0,962 | 27 | +21,1 | 2,7 | 152 | 34% | 8,3% |
| Idea nuova: le sfide spostano il rating al massimo di ±50 in tutto | 21% | 0,962 | 27 | +21,1 | 2,7 | 152 | 34% | 8,3% |
| Idea nuova: le sfide spostano il rating al massimo di ±100 in tutto | 21% | 0,962 | 27 | +21,1 | 2,7 | 152 | 34% | 8,3% |
| Decise il 15 dicembre: ±50 tra una gara PEAQ e l'altra, XP per 2 sfide al mese | 21% | 0,962 | 27 | +21,1 | 2,7 | 142 | 33% | 8,3% |
| Idea nuova: XP solo con almeno 3 arrivati | 21% | 0,962 | 27 | +21,1 | 2,7 | 137 | 33% | 8,3% |
| (ipotesi) sfide piccole (giri di 3–6 amici) | 12% | 0,962 | 27 | +21,1 | 2,9 | 144 | 34% | 8,3% |
| (ipotesi) sfide grandi (giri di 15–40, come un club) | 31% | 0,963 | 27 | +21,3 | 2,8 | 214 | 37% | 8,5% |
| (ipotesi) giri di forza più simile | 20% | 0,962 | 27 | +21,0 | 2,9 | 152 | 34% | 8,3% |
| (ipotesi) nessuna sfida aperta alla città | 17% | 0,962 | 27 | +21,1 | 2,7 | 152 | 34% | 8,3% |

## E. Conviene barare con le sfide? (1.000 atleti)


**Cinque amici d'accordo**: 10 gruppi di 5 amici di forza simile (45'–47' sui 10 km, partono intorno a 430, in Passo), ognuno con una gara PEAQ finita. Ogni due settimane fanno una sfida con rating tra loro e lasciano vincere sempre lo stesso.

| Caso | Rating di chi vince: all'inizio | dopo 6 mesi | dopo 12 mesi | Gli altri 4: variazione in un anno | Lega di chi vince a fine anno | Nella classifica della città: sopra di lui |
|---|---|---|---|---|---|---|
| Corrono davvero (per confronto) | 436 | 435 | 438 | -1 | Passo | 29% |
| D'accordo, nessuna gara PEAQ nell'anno | 436 | 545 | 592 | -39 | Cresta | 7% |
| D'accordo, e corrono anche 8 gare PEAQ l'anno | 436 | 531 | 551 | +7 | Cresta | 11% |
| D'accordo, con K 20 | 436 | 519 | 563 | -32 | Cresta | 9% |
| D'accordo, con 1 sfida con rating al mese | 436 | 505 | 545 | -27 | Cresta | 11% |
| D'accordo, senza pavimento nelle sfide | 436 | 545 | 592 | -39 | Cresta | 7% |
| Idea «±50 tra una gara PEAQ e l'altra», nessuna gara PEAQ | 436 | 486 | 486 | -37 | Passo | 20% |
| Idea «±50 tra una gara PEAQ e l'altra», e 8 gare PEAQ l'anno | 436 | 523 | 544 | +6 | Cresta | 12% |
| Idea «±100 tra una gara PEAQ e l'altra», nessuna gara PEAQ | 436 | 536 | 536 | -43 | Cresta | 11% |
| Idea «±100 tra una gara PEAQ e l'altra», e 8 gare PEAQ l'anno | 436 | 530 | 549 | +6 | Cresta | 11% |
| Idea «±50 in tutto», nessuna gara PEAQ | 436 | 486 | 486 | -37 | Passo | 20% |
| Idea «±50 in tutto», e 8 gare PEAQ l'anno | 436 | 473 | 465 | +19 | Passo | 23% |
| Idea «±100 in tutto», nessuna gara PEAQ | 436 | 536 | 536 | -43 | Cresta | 11% |
| Idea «±100 in tutto», e 8 gare PEAQ l'anno | 436 | 503 | 471 | +1 | Cresta | 22% |

**Coppie che fanno amichevoli finte per gli XP**: 20 coppie (50'–60' sui 10 km) che corrono 2 gare PEAQ l'anno e ogni settimana segnano un'amichevole tra loro.

| Caso | XP in un anno | di cui dalle sfide | Tappa a fine anno (mediana) | Metà prezzo ricevute (a testa) | Gare gratis ricevute | Sconto avuto a testa |
|---|---|---|---|---|---|---|
| Senza sfide | 339 | 0 | 2 | 0,81 | 0,00 | 4,06 € |
| Un'amichevole finta a settimana | 2739 | 2400 | 8 | 1,81 | 0,00 | 7,47 € |
| … con 25 XP a sfida | 1539 | 1200 | 6 | 1,00 | 0,00 | 6,22 € |
| … con XP solo per 2 sfide al mese | 1539 | 1200 | 6 | 1,00 | 0,00 | 6,22 € |
| … con l'idea «XP solo con almeno 3 arrivati» | 339 | 0 | 2 | 0,81 | 0,00 | 4,06 € |

## F. I limiti contro gli amici d'accordo: quanti atleti onesti toccano (1.000 atleti)


Chi fa sfide con rating e almeno una volta si vede tagliare i punti dal limite, e quanti punti delle sfide il limite toglie in tutto. Sul primo anno e sui primi 3 anni (3 anni: un terzo delle repliche).

| Limite | Uso medio, 1 anno | Uso medio, 3 anni | Tante sfide, 1 anno | Tante sfide, 3 anni |
|---|---|---|---|---|
| ±50 tra una gara PEAQ e l'altra | 0,5% (punti tolti 0,2%) | 1,6% (punti tolti 0,4%) | 1,7% (punti tolti 0,7%) | 5,0% (punti tolti 1,2%) |
| ±100 tra una gara PEAQ e l'altra | 0,0% (punti tolti 0,0%) | 0,0% (punti tolti 0,0%) | 0,0% (punti tolti 0,0%) | 0,7% (punti tolti 0,2%) |
| ±50 in tutto | 1,5% (punti tolti 0,9%) | 16,4% (punti tolti 8,5%) | 4,7% (punti tolti 2,3%) | 34,9% (punti tolti 13,0%) |
| ±100 in tutto | 0,0% (punti tolti 0,0%) | 2,1% (punti tolti 0,4%) | 0,1% (punti tolti 0,1%) | 7,5% (punti tolti 2,4%) |
