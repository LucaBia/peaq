# Confronto dell'app con Figma e accessibilità: le scelte da fare

Aggiornato al 9 dicembre 2026. Otto agenti hanno confrontato ogni schermata dell'app con Figma «App Finale» (italiano e inglese) e con il pannello «Admin», e ne hanno controllato l'accessibilità. Le correzioni chiare sono già nel branch `Giometto`; qui restano solo le scelte da fare, con una proposta per ognuna. Aree: A accesso e registrazione, B profilo, S impostazioni e documenti, C eventi e iscrizione, D lobby e risultati, G classifiche e club, E pannello admin, F componenti comuni, barra delle schede e sito (sezione 7).

**Stato al 9 dicembre notte**: tutte le 103 scelte sono decise (la decisione è accanto a ogni voce) e quelle «prima della pilota» sono costruite in `Giometto`. La parte nel database è attiva (script 36, 37, 39, 40 e 42 eseguiti il 9 dicembre, `docs/00-per-luca.md`); Figma è allineato: le ultime sei voci (52, 59, 83, 87, 93 nazionalità, 95 fasce) sono state fatte il 9 dicembre sera, versioni di prima in Archivio, sezione «9 dicembre 2026 · ultime sei voci». Resta una differenza voluta da decidere: nelle pagine di iscrizione C3 Figma ha ancora la riga «Contatto di emergenza · Aggiungi ›» che apre un foglio, mentre l'app ha i due campi nella pagina. Le piccole scelte prese costruendo sono in `docs/06`.

Come leggere ogni voce: la domanda, cosa mostra Figma e cosa fa l'app, la proposta, chi serve (testo / Betty / Luca e database / avvocato), il link a Figma e tra parentesi la lettera dell'area. Le cose già decise (registro delle decisioni) non sono riproposte: se l'app le segue e Figma è rimasto indietro, stanno in fondo in «Figma da aggiornare».

---

## Le 10 più importanti (decise il 9 dicembre)

Cambiano di più per gli atleti o servono prima della gara pilota del 31 gennaio 2027. Giovanni le ha decise il 9 dicembre: la decisione è scritta accanto al titolo e in `docs/06`.

**1. Tutorial, pagina 5: testo della pilota o testo di Figma?** (A) → **Deciso: subito il testo di Figma.**
- Figma: «Dall'iscrizione alla partenza» (ci si iscrive in Eventi, la lobby apre 24 ore prima, il check-in lo fa lo staff). L'app: «Dalla conferma alla partenza» (una sola partenza, tutti da 250, un giro per la squadra), scelto il 28 novembre perché allora iscrizione e lobby non c'erano.
- Proposta: tornare al testo di Figma dopo la pilota; se vuoi, anche subito.
- Serve: solo testo. [Figma 1485-19737](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-19737)

**2. Il genere è facoltativo o obbligatorio?** (A, S) → **Deciso: come oggi, obbligatorio con «Preferisco non dirlo»; Figma da aggiornare.**
- Figma scrive «Genere (facoltativo)». L'app lo chiede sempre (c'è «Preferisco non dirlo»).
- Proposta: tenerlo come ora. Se lo vuoi facoltativo, va accettato anche dal database e va scritto «(facoltativo)».
- Serve: solo testo; Luca se diventa facoltativo. [Figma 1485-928](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-928) [Figma 1485-6363](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-6363)

**3. La password va scritta due volte?** (A) → **Deciso: una volta sola, con «Mostra».**
- Figma: solo email e password, con «Mostra». L'app: la password due volte.
- Proposta: togliere il secondo campo (una cosa in meno per i 25 invitati della pilota).
- Serve: solo testo. [Figma 1485-870](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-870)

**4. Schermata «Scegli la lingua» prima della registrazione** (A) → **Deciso: niente schermata; alla prima apertura la lingua del telefono, poi l'interruttore IT/EN.**
- Figma (solo nel blocco inglese): schermata con «English» e «Italiano». L'app: interruttore IT/EN in alto, e parte sempre in italiano anche se il telefono è in inglese.
- Proposta: tenere l'interruttore, senza schermata in più; se vuoi, l'app parte in inglese quando il telefono è in inglese.
- Serve: solo testo. [Figma 1652-965](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1652-965)

**5. «Prossime gare» nel Profilo: le mie o tutte?** (B) → **Deciso: le mie gare, come Figma, prima della pilota.**
- Figma mostra le mie gare: card blu «La tua prossima gara», «Lobby ›», «In lista d'attesa · 5°»; chi non ha gare vede «Ancora nessuna gara… Trova la tua prima gara». L'app mostra le prossime 3 gare pubblicate, anche se non sei iscritto.
- Proposta: fare come Figma (l'app legge già le mie iscrizioni), possibilmente prima della pilota.
- Serve: solo testo e pagina. [Figma 1657-965](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1657-965) [Figma 1657-2295](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1657-2295)

**6. «Le mie gare»: variazione del rating e XP** (B) → **Deciso: sì, pronti per i risultati della pilota (script di sola lettura).**
- Figma: due pagine (gare passate e prossime), riepilogo (Gare, Podi, XP), gare per mese con la variazione («+24», «Cresta · 588 › 612»). L'app: una pagina con due schede, senza variazione né XP perché il database non li dà nella stessa lettura.
- Proposta: aggiungere variazione e XP quando il database li dà; tenere le due schede.
- Serve: Luca e database. [Figma 1657-1271](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1657-1271) [Figma 1658-2441](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1658-2441)

**7. Il regolamento si accetta in ogni iscrizione?** (C) → **Deciso: sì, in ogni iscrizione; da far vedere all'avvocato.**
- Figma: «Accetto il regolamento di gara · Leggi ›» in ogni iscrizione. L'app lo chiede solo per la gara pilota. Il regolamento generale PEAQ ora esiste.
- Proposta: sì, in tutte le gare con iscrizione (il pulsante dice «Accetta il regolamento di gara» finché la casella è vuota).
- Serve: solo testo; avvocato per sicurezza. [Figma 1485-2888](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-2888)

**8. Elimina account: che fine fanno le iscrizioni future?** (S) → **Deciso: prima si annullano le iscrizioni, con le regole di sempre; l'app lo chiede prima di eliminare.**
- Figma promette: «Le iscrizioni alle prossime gare vengono annullate e rimborsate». L'app non dice niente delle iscrizioni (i risultati restano senza nome, pettorale libero subito) e i rimborsi li fa un admin a mano.
- Proposta: decidere se l'eliminazione annulla le iscrizioni e mette i pagamenti «da rimborsare», poi scriverlo nel foglio di conferma.
- Serve: Luca e database; avvocato per la promessa di rimborso. [Figma 1672-1304](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1672-1304)

**9. Di quanto è salito o sceso il rating (classifiche)** (G) → **Deciso: sì, dopo la pilota.**
- Figma: «▲ 14 in 30 giorni» in alto, una freccetta accanto a ogni atleta, «▲ 21 dopo Night 10K» dopo una gara. L'app non ha il numero: il database dà solo il rating di oggi.
- Proposta: chiedere a Luca di calcolarlo dai risultati degli ultimi 30 giorni, oppure toglierlo da Figma.
- Serve: Luca e database. [Figma 1657-2111](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1657-2111)

**10. Giorno di gara al banco: cosa serve davvero allo staff** (E) → **Deciso: per la pilota basta così; il funzionamento senza rete è una richiesta per Luca dopo la pilota.**
- Figma: «pettorale consegnato» (prima gara o nuova lega), «non partito», funzionamento senza rete, lista di partenza esportabile. L'app: check-in, «Ritirato» (deciso l'8 dicembre) e CSV negli Iscritti.
- Domande: con il pettorale stampato per ogni gara serve ancora «pettorale consegnato»? Serve «non partito» al banco? Serve il funzionamento senza rete (campo senza copertura a Le Chiuse)?
- Proposta: per la pilota basta quello che c'è; tenere «senza rete» come richiesta per Luca.
- Serve: Luca e database. [Figma 1175-554](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1175-554) [Figma 1175-730](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1175-730) [Figma 1175-781](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1175-781)

---

## 1. Funzioni che Figma mostra e l'app non ha (servono database o Luca)

**11. Amici iscritti sui manifesti e nella lista Eventi** (C) → **Deciso il 9 dicembre: dopo la pilota.**
- Figma: «Elena, Giulia e altri 9 amici» sul manifesto e un numerino in ogni riga. L'app sa chi conosci solo dentro la pagina della gara.
- Proposta: funzione nuova del database dopo la pilota; intanto niente.
- Serve: Luca e database. [Figma 1657-1507](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1657-1507) [Figma 1658-1974](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1658-1974)

**12. Elenco «I tuoi inviti» e «Gare gratis da usare»** (S) → **Deciso il 9 dicembre: dopo la pilota.**
- Figma: chi si è iscritto col tuo link («Prima gara fatta · Gara gratis ✓» o «In attesa») e «1 di 3 quest'anno». L'app mostra solo il link.
- Proposta: aggiungerlo con Luca dopo la pilota.
- Serve: Luca e database. [Figma 1700-1191](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1700-1191)

**13. Proporre nomi utente e numeri liberi quando sono occupati** (A) → **Deciso il 9 dicembre: più avanti.**
- Figma: «Nome utente già preso. Prova giometto96.» e «Già preso. Questi sono liberi: 201 · 236 · 1001». L'app dice solo «Già preso» (per il numero c'è «Sceglilo tu per me»).
- Proposta: più avanti.
- Serve: Luca e database. [Figma 1765-989](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1765-989) [Figma 1485-20175](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-20175)

**14. Notifiche scritte come in Figma** (B) → **Deciso il 9 dicembre: dopo la pilota, un tipo alla volta.**
- Figma: titolo e riga di dettaglio («Colli Euganei 10K: sei arrivato 3°, +24 rating, +223 XP»), tempo relativo («2 min», «3 g»), icone colorate, molti tipi (sorpassi, amici iscritti, riepilogo del lunedì, club, gara confermata o annullata…). L'app: una riga con la data; la notifica non porta posto, rating, XP e Tappa.
- Proposta: aggiungere i dati alla notifica e i tipi uno alla volta dopo la pilota.
- Serve: Luca e database. [Figma 1485-2173](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-2173)

**15. «Nuova Tappa»: XP e gara, e la descrizione dei dieci premi** (B) → **Deciso il 9 dicembre: prima della pilota (10 testi dei premi da far approvare, dati nel database).**
- Figma: «+252 XP da Night 10K» e sotto il premio («Vale per una gara a tua scelta»). L'app non ha XP e gara nella notifica e le descrizioni dei dieci premi non esistono.
- Proposta: scrivere le dieci descrizioni (testi nuovi, da approvare) e aggiungere i dati.
- Serve: Luca e database. [Figma 1485-20560](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-20560)

**16. «Migliori risultati» in bici per tipo di gara (Salita, Gravel, Crono)** (B) → **Deciso il 9 dicembre: lasciare così (Figma da aggiornare).**
- Figma: record per tipo di gara con il posto. L'app: record di tempo per distanza, come la corsa; il tipo di gara non esiste nei dati.
- Proposta: lasciare così, o aggiungere il tipo di gara alla gara.
- Serve: Luca e database. [Figma 1658-3142](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1658-3142)

**17. Riga del club nel Profilo: sport, posizione, ruolo** (B) → **Deciso il 9 dicembre: dopo la pilota.**
- Figma: «Club di corsa · #3 a Milano» e «Capitano»; chi non ha club: «Entra in un club · Gareggia per un club, o crea il tuo». L'app: «Club · Whyrun Milano» o «Entra in un club».
- Proposta: aggiungere i dati quando il database li dà.
- Serve: Luca e database. [Figma 1657-965](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1657-965)

**18. Scheda del club nel risultato della gara** (D) → **Deciso il 9 dicembre: subito, senza la posizione in città (punti club e compagni in gara).**
- Figma: «Whyrun Milano · +10 punti club · #3 a Milano · Compagni in gara: Elena 3ª, Luca 4° · Classifica club ›». L'app non la mostra. Punti e compagni si ricavano già; la posizione in città no.
- Proposta: aggiungerla senza «#3 a Milano», oppure dopo la pilota.
- Serve: Luca e database. [Figma 1485-3527](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-3527)

**19. «Seguiti» quando non segui nessuno** (G) → **Deciso il 9 dicembre: subito (testo di Figma e «Cerca atleti» quando segui zero persone).**
- Figma: «Non segui ancora nessuno · Segui i tuoi amici…» con «Cerca atleti». L'app dice che nessuno tra chi segui è in classifica, perché non distingue i due casi.
- Proposta: leggere anche quante persone segui e mostrare il testo di Figma quando sono zero.
- Serve: Luca e database. [Figma 1658-2818](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1658-2818)

**20. Città anche nella scheda Club** (G) → **Deciso il 9 dicembre: dopo la pilota, «Il tuo club» sempre in alto.**
- Figma: «Milano ▾» si tocca anche tra i club. L'app mostra solo i club della tua città. Va deciso cosa succede a «Il tuo club» guardando un'altra città.
- Proposta: stessa scelta di città di Atleti, con «Il tuo club» sempre in alto.
- Serve: Luca e database. [Figma 1658-2080](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1658-2080)

**21. «Giometto ti ha invitato in…» sulla pagina web del club** (G) → **Deciso il 9 dicembre: lasciare così.**
- Figma: nome di chi ha invitato. L'app scrive «Sei stato invitato in», perché la pagina non sa chi ha mandato il link.
- Proposta: lasciare così; il nome richiede un dato in più.
- Serve: Luca e database. [Figma 1485-23350](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-23350)

**22. Logo del club** (G) → **Deciso il 9 dicembre: prima della pilota (caricamento del logo: database e storage; stemma con Betty).**
- Figma: «+ logo», «Cambia logo». L'app non fa caricare un logo (stemma = iniziali sul colore).
- Proposta: confermare che il logo arriva dopo la v1.
- Serve: Luca e database; Betty per lo stemma. [Figma 1658-2302](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1658-2302)

**23. Foto della gara nel risultato** (D) → **Deciso il 9 dicembre: prima della pilota (lavoro grosso con Luca: chi carica, come si sa «con te», consensi già chiesti all'iscrizione; da definire).**
- Figma: «Foto della gara · 48 foto · 6 con te · Vedi tutte ›». Nell'app le foto non esistono.
- Proposta: toglierla da Figma o metterla dopo la v1.
- Serve: Luca e database. [Figma 1485-3527](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-3527)

**24. Menu «…» in alto a destra nella lobby** (D) → **Deciso il 9 dicembre: subito, lo stesso menu della pagina della gara.**
- Figma lo ha; l'app no.
- Proposta: lo stesso menu della pagina della gara, o toglierlo da Figma.
- Serve: solo testo e pagina. [Figma 1485-3138](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-3138)

**25. «Avvisami prima della partenza · 15 min prima del via»** (D) → **Deciso il 9 dicembre: dopo la v1.**
- Richiede notifiche sul telefono, che non esistono.
- Proposta: dopo la v1.
- Serve: Luca e database. [Figma 1485-3367](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-3367)

**26. Chat della lobby: «Visto» e cerchi colorati** (D) → **Deciso il 9 dicembre: subito, cerchi nel colore della lega di ognuno; niente «Visto».**
- Figma: «Visto» sotto i miei messaggi e cerchi con colori che non seguono una regola (un utente di Cresta ha il cerchio blu). «Visto» richiede di sapere chi ha letto, e l'app non lo sa.
- Proposta: non farlo.
- Serve: Luca e database. [Figma 1485-3138](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-3138)

**27. «Superati» nella nuova posizione** (D) → **Deciso il 9 dicembre: non ora.**
- Figma: «superati» accanto a chi hai passato. Servirebbe la posizione di ognuno prima della gara, che non c'è.
- Proposta: non farlo ora.
- Serve: Luca e database. Figma E5 (vedi la pagina «La tua nuova posizione»).

**28. Dislivello e tipo di percorso nella gara** (C) → **Deciso il 9 dicembre: prima della pilota (campi nel modulo della gara, database, chip nella pagina).**
- Figma: chip «20 m disl.», «salita», «piatto» sotto la mappa. La gara non ha questi dati.
- Proposta: un campo «dislivello» nel modulo della gara dopo la v1, oppure togliere i chip da Figma.
- Serve: Luca e database. [Figma 1485-2811](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-2811)

**29. «Dillo a Whyrun Milano»** (C) → **Deciso il 9 dicembre: toglierlo da Figma.**
- Un invito a parlare della gara nel proprio club: non esiste la funzione.
- Proposta: toglierlo da Figma o pensarlo insieme alla bacheca del club.
- Serve: Luca e database. [Figma 1799-1525](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1799-1525) [Figma 1485-6067](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-6067)

---

## 2. Pannello admin: cosa Figma mostra e l'app non ha

**30. Stato delle gare nell'elenco Eventi** (E) → **Deciso il 9 dicembre: prima della pilota (calcolato dai dati, filtri «In arrivo» e «Finite»).**
- Figma: «Confermata», «Esaurita», «Iscrizioni aperte», «Apre il 14 nov», «Finita», filtri «Tutte · In arrivo · Finite · Bozze» ed «Esporta CSV». L'app: «Bozza · Pubblicato · Annullato». Va detto cosa vuol dire «Confermata» (minimo raggiunto?); il minimo oggi non si controlla (deciso).
- Proposta: calcolare lo stato dai dati e aggiungere «In arrivo» e «Finite».
- Serve: Luca e database. [Figma 1038-80](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1038-80)

**31. Utenti: rating, lega, gare, sospesi** (E) → **Deciso il 9 dicembre: dopo la pilota.**
- Figma: rating e lega per sport, numero di gare, stato, filtri Corsa/Bici/Sospesi, azioni su più righe, pagine da 10, «Esporta CSV». L'app: nome, email, pettorale, sport, città, stato della registrazione. La sospensione è decisa ma ancora da costruire.
- Proposta: aggiungere rating per sport e filtro «Sospesi».
- Serve: Luca e database. [Figma 1176-554](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1176-554)

**32. Scheda dell'atleta: note interne, esporta dati, email password, unisci account, chat** (E) → **Deciso il 9 dicembre: dopo la pilota (le altre tre no; «Esporta» all'avvocato).**
- L'app non li ha (assistenza solo via email, deciso; il rating non si cambia a mano, deciso).
- Proposta: quali servono? Prudente: solo note interne ed «Esporta i dati» dopo la pilota.
- Serve: Luca e database; avvocato per «Esporta i dati». [Figma 1176-765](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1176-765)

**33. Moderazione della lobby: nascondi da sole, «silenzio» a tempo** (E) → **Deciso il 9 dicembre: decidere dopo la pilota.**
- Figma: 3 segnalazioni nascondono il messaggio; «silenzio» per 24 ore, 7 giorni o fino a sblocco; «Elimina + silenzio 24 h». L'app: nascondi a mano o «Va bene così».
- Proposta: regole nuove: per la pilota non servono; decidere dopo.
- Serve: Luca e database. [Figma 1175-1049](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1175-1049)

**34. Iscritti: colonne rating, partenza, pagato, certificato, tessera, nuovo pettorale** (E) → **Deciso il 9 dicembre: prima della pilota.**
- Certificato e tessera non servono per la pilota (deciso). «Pagato» e «Rating» si possono aggiungere con dati nuovi.
- Proposta: aggiungere solo «Pagato» e «Rating».
- Serve: Luca e database. [Figma 1038-251](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1038-251)

**35. Panoramica: grafico e azioni rapide** (E) → **Deciso il 9 dicembre: prima della pilota (solo azioni verso pagine che esistono).**
- Figma: «Iscrizioni negli ultimi 14 giorni», «Importa risultati», «Apri il giorno di gara», «Rimborsi», «Regole di gioco». Statistiche e Regole di gioco non esistono come pagine.
- Proposta: dopo la pilota.
- Serve: Luca e database. [Figma 1174-876](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1174-876)

**36. Importa risultati: Excel, abbinare le colonne, azioni sui problemi** (E) → **Deciso il 9 dicembre: dopo la pilota, per le gare cronometrate.**
- Figma accetta anche XLSX, ricorda l'abbinamento colonne per il cronometraggio, e per ogni problema offre «Assegna a un atleta», «Ignora la riga», «Segna ritirato». L'app: solo CSV con nomi di colonna fissi, problemi corretti a mano.
- Proposta: non serve per la pilota (25 posti a mano); serve per le gare con cronometraggio.
- Serve: Luca e database. [Figma 1175-803](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1175-803)

**37. Pagamenti: ID del fornitore, rimborso dal pannello, netto dopo commissioni** (E) → **Deciso il 9 dicembre: con Stripe.**
- Arriveranno con Stripe (deciso l'8 dicembre); oggi si segna a mano. Rimborso dal fornitore: non costruito.
- Proposta: aspettare Stripe.
- Serve: Luca e database. [Figma 1176-918](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1176-918)

**38. Codici sconto: «Solo prima gara» e collocazione nel menu** (E) → **Deciso il 9 dicembre: lasciare così.**
- Figma li mette sotto Pagamenti e ha l'ambito «Prima gara per utente». L'app li ha nel menu e valgono per tutte le gare o per una. «Solo prima gara» è una regola nuova.
- Proposta: lasciare così.
- Serve: Luca e database. [Figma 1176-1211](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1176-1211)

**39. Numeri riservati: «codice invito» e assegnazione automatica dei numeri premio** (E) → **Deciso il 9 dicembre: lasciare a mano.**
- Figma dà un numero anche a chi non è ancora iscritto e assegna da solo i numeri premio. L'app: si dà da Utenti › «Cambia pettorale».
- Proposta: lasciare a mano.
- Serve: Luca e database. [Figma 1203-554](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1203-554)

**40. Ricerca del pannello** (E) → **Deciso il 9 dicembre: lasciare così.**
- Figma cerca anche iscrizioni e messaggi, ha «viste salvate» e la scorciatoia «/» o Ctrl K. L'app cerca atleti, gare, pagamenti.
- Proposta: lasciare così.
- Serve: Luca e database. [Figma 1181-1196](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1181-1196)

**41. Club nel pannello: scrivi al capitano, note, unisci club, togli dalle classifiche, ricalcola** (E) → **Deciso il 9 dicembre: dopo la pilota.**
- Non ci sono. Proposta: dopo la pilota.
- Serve: Luca e database. [Figma 1447-966](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1447-966)

**42. «Manda anche come notifica push» nella lobby del pannello** (E) → **Deciso il 9 dicembre: dopo la v1.**
- Le push non esistono. Proposta: dopo la v1.
- Serve: Luca e database. [Figma 1039-248](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1039-248)

**43. Pagina della gara nel pannello: «Duplica» e «Annulla e rimborsa» in alto** (E) → **Deciso il 9 dicembre: lasciare così (Figma da aggiornare).**
- App: «Annulla la gara» in alto, «Duplica» in fondo alla Panoramica, rimborso a mano. Va bene così?
- Proposta: sì, lasciare.
- Serve: solo testo. [Figma 1174-1029](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1174-1029)

**44. Tavole del pannello senza pagina: Foto, Notifiche, Regole di gioco, Contenuti, Impostazioni e ambiente Live/Test, Assistenza, Statistiche, avvisi** (E) → **Deciso il 9 dicembre: nessuna prima della pilota.**
- Solo da sapere: nessuna ha una pagina (esiste solo il messaggio agli iscritti). Alcune sono già «decise, da costruire» (contenuti dal pannello).
- Proposta: dire quali servono prima della pilota (prudente: nessuna).
- Serve: Luca e database. Figma pagina «Admin».

**45. Per quanto si tiene il registro delle attività?** (E) → **Deciso il 9 dicembre: 24 mesi: lavoro notturno che cancella il più vecchio (script) e riga nella Privacy (avvocato).**
- Figma: filtri per tipo, «Esporta CSV», colonna «prima → dopo» e «conservato 24 mesi». Non è deciso un tempo.
- Proposta: 24 mesi, come scrive Figma, e scriverlo nella Privacy.
- Serve: avvocato e Luca. [Figma 1181-901](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1181-901)

**46. Scelte del pannello da confermare** (E) → **Deciso il 9 dicembre: confermate.**
- Il menu dice «Controlli» invece di «Documenti» (nome di Figma); le etichette sopra i campi sono piccole, grigie e maiuscole (come Figma, un po' meno in evidenza di prima); sotto «Panoramica» c'è la data di oggi al posto di «Lo stato di PEAQ in questo momento».
- Proposta: confermare.
- Serve: solo testo; Betty per le etichette.

---

## 3. Testi e parole da scegliere

**47. In inglese: «Registered» o «Signed up»?** (C) → **Deciso il 9 dicembre: «Registered / Registration», come Figma, in tutta l'app («Sign up» solo per l'account).**
- Figma inglese: «Registered», «Registration closed», «34 registered», «Cancel registration». L'app: «Signed up», «Signups», «Sign up» ovunque.
- Proposta: scegliere una parola e cambiarla in tutta l'app in un colpo solo.
- Serve: solo testo. [Figma 1003-1045](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1003-1045)

**48. «OG member» e i motivi di segnalazione in inglese** (G) → **Deciso il 9 dicembre: testi di Figma («OG member», «Fake club or impersonation», «Something else»), app e pannello.**
- Figma: «OG member», «Remove OG member title», «Fake club or impersonation», «Something else». L'app: «Historic member», «Fake club or imitating another», «Other». Le stesse parole servono al pannello admin.
- Proposta: scegliere i testi e cambiarli insieme in app e pannello.
- Serve: solo testo. [Figma 1471-698](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1471-698)

**49. Data dei post del club** (G) → **Deciso il 9 dicembre: «oggi», «ieri», «2 giorni fa» nella prima settimana, poi la data.**
- Figma: «Capitano · 2 giorni fa». L'app: «13 nov».
- Proposta: «oggi», «ieri», «2 giorni fa» nella prima settimana, poi la data.
- Serve: solo testo. [Figma 1485-23574](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-23574)

**50. «Amico» accanto ai partecipanti di un'uscita** (G) → **Deciso il 9 dicembre: non aggiungerlo.**
- Figma: «Amico · Whyrun Milano». L'app no (il filtro delle gare si chiama «Seguiti»).
- Proposta: non aggiungerlo.
- Serve: solo testo. [Figma 1775-1457](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1775-1457)

**51. Lega quasi vuota: «Solo 3 runner a Milano sono in PEAQ…»** (G) → **Deciso il 9 dicembre: frase per ogni lega con meno di 10 atleti in città.**
- Figma lo scrive per PEAQ. L'app non lo scrive. Vale solo per PEAQ o anche per le altre leghe («da 500 a 649»)?
- Proposta: farlo per tutte le leghe sotto una certa soglia di atleti.
- Serve: solo testo. [Figma 1657-3263](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1657-3263)

**52. Posizione dentro la lega** (G) → **Deciso il 9 dicembre: tenere la posizione in città.**
- Figma, filtrando la tua lega: «La tua posizione · Cresta · Milano #37 su 159» e numerazione da 1 dentro la lega. L'app tiene la posizione in città anche col filtro.
- Proposta: tenere la posizione in città (non cambia mai quando filtri).
- Serve: solo testo. [Figma 1657-3544](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1657-3544)

**53. Pulsante della classifica vuota** (G) → **Deciso il 9 dicembre: «Vedi gli eventi».**
- Figma «Vedi la gara pilota»; l'app «Vedi gli eventi» (dopo la pilota la frase non varrebbe).
- Proposta: lasciare «Vedi gli eventi».
- Serve: solo testo. [Figma 1658-2718](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1658-2718)

**54. Notifiche vuote** (B) → **Deciso il 9 dicembre: testo di Figma («aperture delle lobby, risultati e promozioni») e quindi l'avviso «lobby aperta» da costruire (database, lavoro automatico).**
- Figma: «Qui trovi aperture delle lobby, risultati e promozioni.». L'app: «Qui trovi chi inizia a seguirti e i risultati delle tue gare…» (l'apertura della lobby non è una notifica).
- Proposta: tenere l'app.
- Serve: solo testo. [Figma 1485-20598](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-20598)

**55. Gare saltate: «gratis fino a 48 h prima»** (B) → **Deciso il 9 dicembre: testo dell'app.**
- Figma lo scrive; l'app no, perché dalla Tappa 6 sono 24 h e le gare gratuite non hanno rimborso. Inglese «Signups paused until» (Figma «Registrations paused until»).
- Proposta: tenere l'app.
- Serve: solo testo. [Figma 1485-20475](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-20475)

**56. Podi: quali posti scrivere sotto i podi** (B) → **Deciso il 9 dicembre: «1° · 1° · 3°».**
- Figma scrive «1° · 2° · 3°». Con due vittorie scrivere «1° · 3°» o «1° · 1° · 3°»?
- Proposta: «1° · 1° · 3°».
- Serve: solo testo. [Figma 1657-1114](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1657-1114)

**57. Profilo di un altro atleta: club col ruolo e «Prossima gara · ci siete tutti e due»** (B) → **Deciso il 9 dicembre: aggiungere il club con il ruolo.**
- L'app ha un disegno diverso apposta. Mancano il club con il ruolo («Whyrun Milano · Vice») e «Cresta, con te» (la «Prossima gara» con interruttore è decisa). Figma nel foglio segnala/blocca: «Chi è bloccato non può seguirti né scriverti»; l'app: «né vedere il tuo profilo» (è quello che il blocco fa).
- Proposta: tenere l'app; aggiungere il club con il ruolo.
- Serve: solo testo; Luca per il ruolo. [Figma 1485-5897](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-5897)

**58. Parole inglesi comuni con il sito: premi della Tappa, modi di guadagnare XP, descrizioni delle leghe** (B) → **Deciso il 9 dicembre: testi di Figma, app e sito insieme.**
- Figma: «Waitlist priority», «Cancel free up to 24 h before», «PEAQ jersey as a gift», «Every km», «First race ever», «The fastest in town», «The very best». App: altre parole (compaiono anche nel sito, per questo non cambiate). «Waiting list» è una scelta del 28 novembre.
- Proposta: scegliere i testi di Figma e cambiare app e sito insieme.
- Serve: solo testo. [Figma 1485-4831](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-4831) [Figma 1485-5039](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-5039)

**59. Contatto di emergenza: riga che apre un foglio o due campi nella pagina** (S) → **Deciso il 9 dicembre: i campi nella pagina, come l'app.**
- Figma: «Contatto di emergenza · Aggiungi nome e telefono» che apre un foglio. L'app: i due campi sotto un titolo. Funziona uguale.
- Proposta: lasciare come l'app.
- Serve: solo testo. [Figma 1485-6363](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-6363)

**60. Domande frequenti: rimettere quelle tolte** (S) → **Deciso il 9 dicembre: rimettere «E se non posso venire a una gara?» (in 6 mesi, 24 h dalla Tappa 6) e «Come funzionano le griglie di partenza?» (senza «una lega ogni due minuti» e senza «onda»).**
- Il 28 novembre sono state tolte «E se non posso venire a una gara?», «Cosa succede se una gara viene annullata?», «Come funzionano le griglie di partenza?», «Devo avere un mio chip?» perché le funzioni non c'erano. Oggi annullamento, lista d'attesa, assenze e griglie ci sono.
- Proposta: rimettere la prima (con «in 6 mesi» e i 24 h dalla Tappa 6) e la terza (senza «una lega ogni due minuti» e senza «onda»); fuori il rimborso «entro 5 giorni lavorativi» e il chip.
- Serve: solo testo. [Figma 1485-7512](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-7512)

**61. Impostazioni: righe in più e in meno** (S) → **Deciso il 9 dicembre: togliere la riga «Nome utente».**
- L'app ha «Nome utente» (già in Dati personali) e «Invita un amico»; Figma ha «Il mio pettorale» con la freccia e «Notifiche · Attive». «Attive» non direbbe il vero finché non ci sono notifiche sul telefono.
- Proposta: togliere «Nome utente», lasciare il resto.
- Serve: solo testo. [Figma 1657-1414](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1657-1414)

**62. Aiuto: «Vota PEAQ» e «PEAQ v1.0 (build 1)»** (S) → **Deciso il 9 dicembre: con l'app sull'App Store.**
- Valgono solo per un'app negli store.
- Proposta: aggiungerli quando ci sarà l'app sull'App Store.
- Serve: Luca (app). [Figma 1485-6894](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-6894)

**63. Testi del certificato medico senza regola nell'app** (S) → **Deciso il 9 dicembre: quando risponde UISP.**
- Figma: «Cosa succede quando scade ›»; «Puoi iscriverti subito. Il posto è confermato appena approviamo il certificato»; «Non puoi iscriverti a nuove gare finché non ne carichi uno valido…»; scheda «Se un file viene rifiutato». L'app non blocca le iscrizioni per il certificato (decide UISP).
- Proposta: riprenderli quando UISP risponde (come deciso: chiedere prima della Gravel Crit di marzo).
- Serve: avvocato / UISP. [Figma 1485-20392](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-20392)

**64. Certificato e tessera dentro l'iscrizione** (C) → **Deciso il 9 dicembre: aspettare UISP.**
- Figma: scheda «Certificato e tessera» («✓ In regola», «Carica ›», «Fai la tessera ›», «Totale · iscrizione + tessera PEAQ»). Nell'app non c'è: dipende da UISP.
- Proposta: aspettare UISP.
- Serve: avvocato / UISP. [Figma 1485-2888](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-2888) [Figma 1800-1167](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1800-1167) [Figma 1806-1531](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1806-1531)

**65. «Acconsento al trattamento dei miei dati personali» a ogni iscrizione** (C) → **Deciso il 9 dicembre: non aggiungerlo; domanda per l'avvocato.**
- Figma lo chiede; l'app no (la privacy si accetta alla registrazione; per una gara di solito basta il contratto).
- Proposta: non aggiungerlo; far confermare all'avvocato.
- Serve: avvocato. [Figma 1485-2888](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-2888)

**66. Bollino verde accanto al nome della gara** (C) → **Deciso il 9 dicembre: toglierlo da Figma.**
- Non è detto cosa significhi (gara ufficiale PEAQ? nella v1 lo sono tutte).
- Proposta: toglierlo da Figma, o dirmi cosa significa.
- Serve: solo testo. [Figma 1485-2811](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-2811)

**67. Testo per il nuovo iscritto sotto la pilota** (C) → **Deciso il 9 dicembre: tutto il testo di Figma con l'avviso «nuove gare» da costruire (database).**
- Figma: «Per ora c'è solo la gara pilota. Le prossime gare arrivano dopo. Ti avvisiamo quando aprono le iscrizioni». L'avviso «nuove gare» non esiste (l'interruttore «Novità» è spento).
- Proposta: solo la prima riga, oppure aspettare l'avviso.
- Serve: solo testo. [Figma 1658-2630](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1658-2630)

**68. «Orari decisi a iscrizioni chiuse» e «Gara di piazzamento 1 di 3»** (C) → **Deciso il 9 dicembre: aggiungere «Orari decisi a iscrizioni chiuse», non «Gara di piazzamento».**
- Il primo è vero (le partenze piccole si uniscono a iscrizioni chiuse); il secondo richiede di contare le gare con rating.
- Proposta: aggiungere il primo, non il secondo.
- Serve: solo testo. [Figma 1485-2888](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-2888)

**69. Testo sotto «Annulla iscrizione» nel menu «…»** (C) → **Deciso il 9 dicembre: testo di Figma «Gratis fino al termine indicato nella gara» dove è vero (gare a pagamento prima del termine), altrimenti quello dell'app.**
- Figma: «Gratis fino al termine indicato nella gara». L'app: «Prima ti diciamo cosa succede al tuo posto» (vale anche per gare gratuite e dopo il termine).
- Proposta: tenere l'app.
- Serve: solo testo. [Figma 1773-1571](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1773-1571)

**70. Posto liberato: pagina a sé o in cima alla gara** (C) → **Deciso il 9 dicembre: come l'app.**
- Figma: pagina a sé con «Conferma e paga». L'app: in cima alla pagina della gara con «Prendi il posto», poi modulo e pagamento.
- Proposta: lasciare l'app.
- Serve: solo testo. [Figma 1485-20433](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-20433)

**71. Differenze piccole lasciate** (C) → **Deciso il 9 dicembre: allineare tutto a Figma: data del biglietto senza anno («mar 10 nov»), «Tutte · 4 leghe», distanza e giri insieme («10 km · 2 giri»), «Data in arrivo» ovunque, inglese di Figma («Join the waiting list»…); i numeri giganti dei manifesti restano adatti al telefono.**
- Data nel biglietto con l'anno (Figma «mar 10 nov»); numeri giganti dei manifesti a 88/60/72 px (Figma 150/78/96; docs dice 80; a 150 non ci sta su 375 px); «Leghe: 4 partenze» (Figma «Tutte · 4 leghe»); distanza e giri in due campi (Figma «10 km · 2 giri»); inglese «Join the waiting list», «Have a discount code?» (Figma «Join waiting list», «Have a promo code?»); «Data da definire» (Figma «Data in arrivo»).
- Proposta: lasciare tutto; per «Data in arrivo» decidere una sola formula per tutta l'app.
- Serve: solo testo; Betty per i numeri.

**72. «STASERA» nel briefing: una riga con gli orari** (D) → **Deciso il 9 dicembre: lasciare così.**
- Figma: «Ritiro pettorale 18:30 · Briefing 19:00 · Partenza 19:15». L'app: partenze per lega e «Programma della giornata» scritto a mano (deciso l'8 dicembre).
- Proposta: lasciare così.
- Serve: solo testo. [Figma 1485-3138](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-3138)

**73. Regolamento: promesse di Figma che non sono regole** (D) → **Deciso il 9 dicembre: gara per gara in «Regole di questa gara», se servono.**
- Figma: «Risultati pubblicati entro 1 ora, reclami via email entro 24 ore», chip a ogni giro, meteo «entro le 12:00 del giorno prima», rimborso o posto nella nuova data. L'app: regolamento generale più «Regole di questa gara».
- Proposta: se servono, scriverle gara per gara nel campo «Regole di questa gara» (anche «Casco obbligatorio» per la bici).
- Serve: solo testo; avvocato per le promesse. [Figma 1485-7324](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-7324)

**74. «Iscrizioni chiuse» accanto a «Minimo di 20 raggiunto» nella lobby** (D) → **Deciso il 9 dicembre: sempre a lobby aperta.**
- La lobby non sa lo stato delle iscrizioni; per regola si chiudono 24 ore prima, quando apre la lobby.
- Proposta: scriverlo sempre a lobby aperta (da verificare per le gare su invito come la pilota).
- Serve: solo testo. [Figma 1485-3138](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-3138)

---

## 4. Ordine e aspetto delle pagine

**75. Ordine dei passi della registrazione** (A) → **Deciso il 9 dicembre: quello dell'app.**
- Figma: dati → numero → sport → quanto sei veloce → certificato. App: dati → sport → numero → quanto sei veloce → certificato.
- Proposta: tenere l'ordine dell'app (cambiarlo tocca la ripresa di una registrazione lasciata a metà).
- Serve: solo testo. [Figma 1485-20131](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-20131) [Figma 1658-2954](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1658-2954)

**76. Ordine del Profilo** (B) → **Deciso il 9 dicembre: quello di Figma: Corsa/Bici, Rating, Tappa, poi contatori e club, poi le prossime gare.**
- Figma: Corsa/Bici, Rating, Tappa, poi i contatori (Gare, Follower, Seguiti) e il club, poi le prossime gare. L'app: contatori e club subito sotto il pettorale (scelta del 28 novembre: «si vedono sempre»).
- Proposta: seguire Figma (spostamento semplice), o tenere l'app e aggiornare Figma.
- Serve: solo testo e pagina. [Figma 1657-965](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1657-965)

**77. Pulsanti «Avanti» al posto di «Crea pettorale» e «Vai al mio profilo»** (A) → **Deciso il 9 dicembre: «Avanti».**
- Il pettorale esiste già a quel punto; dopo il tutorial vengono notifiche e chiusura (deciso il 7 dicembre).
- Proposta: lasciare «Avanti» in tutti e due.
- Serve: solo testo. [Figma 1485-976](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-976)

---

## 5. Grafica da vedere con Betty

**78. Fascia colorata del pettorale** (A) → **Deciso il 9 dicembre: come Figma, subito: due strati, forma per lega; poi da guardare insieme a schermo.**
- Figma: fascia a due strati (uno chiaro al 28%, uno pieno) che cambia forma con la lega (Collina bassa, Vetta e PEAQ molto più alta). App: stessa onda per tutte, un solo strato. Il pettorale di Valle manca in Figma.
- Proposta: lavoro a parte, guardando il risultato a schermo (compare in profilo, lobby, risultato, sito; nelle leghe alte arriva vicino al numero).
- Serve: Betty. [Figma 1485-976](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-976)

**79. Schede chiare dei club al 4% invece dell'8%** (G) → **Deciso il 9 dicembre: tenere il 4%.**
- Per il contrasto ho schiarito il fondo di «Prossima gara insieme», «Prossima uscita» e del conto del punteggio. Se a Betty sembrano troppo chiare, l'alternativa è tenere l'8% e scrivere in nero.
- Proposta: farle vedere a Betty.
- Serve: Betty. [Figma 1485-23693](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-23693)

**80. Bordo verde sulla montagna** (G) → **Deciso il 9 dicembre: «lo segui»: bordo verde più un piccolo segno.**
- Figma: alcuni atleti hanno il bordo verde invece che blu, forse «lo segui», ma non è scritto. Il solo colore non basta a chi vede male i colori.
- Proposta: dire cosa significa; se è «lo segui», bordo verde più un piccolo segno.
- Serve: Betty. [Figma 1821-989](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1821-989)

---

## 6. Figma da aggiornare (l'app segue già una decisione)

Nessuna scelta da fare: bastano Betty o Giovanni su Figma.

**81. Registrazione** (A): «Da 101 a 9999» e «Da 1 a 100 sono premi» (deciso 101–999; 1–50 amici, 51–100 premio Tappa 20); «+250 XP dopo la prima gara» (deciso «Dopo la prima gara sei già alla Tappa 2») e «Ogni tappa sblocca un premio» (l'app: «Le Tappe sbloccano premi»); «divise per livello» (l'app «per lega»); «Almeno 8 caratteri» (la regola chiede anche maiuscola, minuscola e numero); «Accedendo accetti i Termini…» (l'app usa la casella); «Per le gare con rating servono certificato e tessera» (decide UISP: l'app dice «Alcune gare»); consenso alle foto spostato alla conferma gara; «qualcuno ti supera in classifica» (notifica che non esiste ancora); «Il resto dopo» (l'app lascia «Avanti»); inglese «Which team are you?» (l'app tiene «on?»).

**82. Nome e cognome nel primo passo** (A): Figma «decidi tu chi li vede»; è deciso che sono facoltativi alla registrazione, obbligatori alla prima conferma e visibili solo all'organizzazione. [Figma 1485-928](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-928)

**83. Logo in alto nelle pagine di accesso** (A): Figma ha solo la freccia; l'app ha il logo al centro (scelto l'8 dicembre). Figma da aggiornare.

**84. Pettorale nella pagina d'iscrizione** (C): Figma «Portalo il giorno della gara. Colore nuovo quando cambi lega» / «Te lo diamo al ritiro… Poi è tuo». Deciso l'8 dicembre: il numero resta per sempre e si stampa per ogni gara nel colore della lega di quel giorno. Se vuoi una riga nell'app: «Lo ritiri al ritrovo, stampato nel colore della tua lega». [Figma 1485-2888](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-2888) [Figma 1485-9452](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-9452)

**85. Credito a metà prezzo «Vuoi tenerlo per dopo? Cambia ›»** (C): il credito si applica da solo (deciso). Togliere «Cambia». [Figma 1806-1679](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1806-1679)

**86. Iscrizioni in pausa** (C): in Figma il pulsante «Iscriviti» è blu; nell'app è spento come vuole la regola (una settimana). [Figma 1485-20518](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-20518)

**87. Giorno di gara** (D): Figma mostra l'ora di ogni passo, il luogo del check-in e un pulsante blu «Vai alla partenza»; l'app non salva i tocchi e passa da sola a «Pronto al via» negli ultimi 15 minuti (deciso l'8 dicembre). [Figma 1485-22205](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-22205)

**88. Nota delle Griglie «Collina ha meno di 5 runner…»** (D): in lobby le iscrizioni sono chiuse e l'unione la decide l'admin (versione 4): togliere da Figma o spostare nella pagina della gara. [Figma 1485-3367](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-3367)

**89. «Segui già»** (B): Figma scrive «Seguiti» anche sul pulsante; l'app usa «Segui già» (28 novembre) e «Seguiti» solo per l'elenco. [Figma 1485-4526](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-4526)

**90. Testi vecchi in Figma del profilo e delle regole** (B): «Numero di pettorale da 1 a 100» (51–100); «+2 l'uno» (ora +1, massimo 50); «Ogni mese di fila +50» e «Serie: 3 mesi di fila» (tolti l'8 dicembre); «Podio nella tua lega» (podio della partenza); «25 punti» (50); «prime 10 gare» (5); «due volte più in fretta»; «Sei leghe, dalla valle alla vetta»; «Guarda com'è una promozione ›»; Cresta con testo nero sul rosso (la regola vuole il bianco); filtro «Tutti» (app «Tutte»). [Figma 1485-4831](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-4831) [Figma 1485-5039](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-5039) [Figma 1536-1091](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1536-1091)

**91. Profilo pubblico** (S): Figma «Tutti possono vedere pettorale, rating e gare»; l'app «Gli altri atleti possono aprire il tuo profilo» (più giusto: pettorale e lega si vedono anche con il profilo non pubblico, solo a chi ha fatto l'accesso). [Figma 1485-6828](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-6828)

**92. «Assistenza – Chat con PEAQ»** (S): assistenza solo via email (deciso); togliere o archiviare i due frame. [Figma 1485-7376](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-7376)

**93. Altre differenze già decise** (S): nazionalità tolta; nome e cognome solo all'organizzazione (niente «Pubblico» e «Mostra nome e cognome nel profilo»); niente «Mostrami nella pagina pubblica del club»; email peaqrace@gmail.com ed «entro 2 giorni lavorativi» (Figma hello@peaqrace.com, 24 h); «Scarica i miei dati» scarica subito (Figma «via email entro 48 ore»); tessera senza costo e senza «te lo ricordiamo un mese prima»; certificato senza «Lo controlliamo entro 24 ore»; Privacy e Termini aprono i testi completi; «Valido fino al» (tessera: «Valida»); refuso «questall'anno» in B7b.

**94. Pagamenti e numeri riservati** (E): «il vecchio numero resta bloccato un anno» è superato (torna libero subito); «gli stati si aggiornano da soli dal fornitore» vale solo con Stripe (più avanti). [Figma 1203-554](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1203-554) [Figma 1176-918](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1176-918)

**95. Foto della lobby, ricevuta, rimborsi** (D, C): gara annullata senza motivo né «entro 5 giorni lavorativi»; ricevuta mandata dal servizio del link di pagamento; «Condividi» con la condivisione del telefono (niente «Storie di Instagram»); tempi degli altri mai visibili; le fasce con più leghe sfumate e testo bianco su giallo e verde non passano il contrasto (l'app le fa nere con un pallino per lega).

## 7. Componenti comuni, barra delle schede e sito

**96. Misura dei pulsanti principali.** Figma ne usa di due tipi: 67 pulsanti alti 64 px con il testo a 22 px normale (registrazione, impostazioni: «Avanti», «Salva»), una trentina alti 52–56 px con il testo a 18–20 px (gara, pagamento, certificati). L'app li ha tutti alti 56 px con il testo a 18 px. A e S chiedono 64/22. Non l'ho cambiato perché tocca tutte le pagine e i pulsanti spenti che dicono cosa manca («Aggiungi il contatto e spunta le caselle») a 22 px andrebbero su due righe. Proposta: tutti alti 64 px con il testo a 20 px. Esempio: https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-810 (A4 – Log in, 64/22) e https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-2961 (C4 – Pagamento, 52/20). → **Deciso il 9 dicembre: 64 px con il testo a 20.**

**97. Come si chiude un foglio.** Figma usa quattro modi diversi: «Chiudi» in fondo (menu della gara), «Annulla» in fondo (azioni del club, uscita), «Fatto» in blu in alto a destra (scelta della città), niente (Genere, Contatto di emergenza, Segnala). L'app ha sempre la X in alto a destra (il lettore di schermo la legge «Chiudi»), più Esc e il tocco fuori dal foglio. Proposta: tenere un modo solo, la X, oppure scrivere «Chiudi» in blu al suo posto. https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-10097 (E4 – Scelta città) e https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-9324 (C – Menu evento). → **Deciso il 9 dicembre: sempre la X (Figma da aggiornare).**

**98. Grigio dei comandi spenti.** In Figma l'interruttore spento (#E0E0E0) e la casella vuota (#B0B0B8) sono così chiari che quasi non si vedono (1,3:1 e 2,2:1 sul bianco; per i comandi le regole chiedono almeno 3:1). Ho messo #8A8F9C (3,2:1) per tutti e due. Se preferisci il grigio chiaro di Figma basta cambiare una riga (`--control` in `src/styles.css`), ma chi vede poco li distingue peggio. Proposta: aggiungere #8A8F9C alla tavola «Stili e regole per Luca» come «Comando spento». https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-6464 → **Deciso il 9 dicembre: confermato; aggiungerlo in Figma alla tavola «Stili e regole per Luca» come «Comando spento».**

**99. Barra delle schede senza icone.** Ora è come in Figma: solo i tre nomi, quello acceso con la lineetta sotto. Prima aveva le icone (persona, calendario, coppa) con il testo piccolo. Se le icone ti piacevano si torna indietro con un commit. https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1657-2543 → **Deciso il 9 dicembre: confermata.**

**100. Il nastro delle leghe che scorre nella landing** non si ferma mai (si ferma solo per chi ha chiesto al telefono di ridurre le animazioni). Le regole di accessibilità chiedono un modo per fermare ciò che si muove da solo per più di 5 secondi. Proposte: un piccolo pulsante «Pausa», oppure fermarlo dopo qualche giro, oppure lasciarlo fermo. → **Deciso il 9 dicembre: piccolo pulsante «Pausa».**

**101. Pagina d'errore.** In Figma ha la freccia indietro e la barra delle schede; la pagina d'errore vera non sa dove tornare e non ha la barra, quindi ha «Riprova» e sotto «Torna alla pagina iniziale». Va bene così? → **Deciso il 9 dicembre: va bene così (Figma da aggiornare).**

**102. Avvisi in basso.** Come in Figma, gli avvisi brevi (es. «Link copiato») ora compaiono in basso sopra la barra delle schede; nelle pagine con i pulsanti in fondo (registrazione) coprono i pulsanti per qualche secondo. Prima erano in alto. Va bene? → **Deciso il 9 dicembre: confermati.**

**103. «Annulla» accanto alla ricerca** (B6 · tastiera, segnalato da B): Figma mostra «Annulla» in blu accanto al campo mentre si cerca; l'app non ce l'ha (nei fogli c'è la X). Aggiungerlo? https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=1485-7614 → **Deciso il 9 dicembre: sì, come Figma.**
