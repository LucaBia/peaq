# Decisioni aperte

Aggiornato al 16 dicembre 2026. Prima di implementare una di queste parti, chiedere a Giovanni.

## Sfide tra atleti: decise il 15 dicembre, accese il 16 dicembre

Idea di Giovanni: ogni atleta crea una **sfida** di corsa, dove e quando vuole, e invita chi vuole; PEAQ fa da tramite e approva ogni sfida. Più occasioni per correre e un rating usato più spesso, anche tra una gara PEAQ e l'altra. **Decisa il 15 dicembre: entra prima della gara pilota** (regole in `docs/01-prodotto-e-regole.md`, «Sfide tra atleti»). Da guardare:
- Figma, pagina [«Sfide · proposta»](https://www.figma.com/design/7upVVj7BL6fikDjYCEcSpX/PEAQ?node-id=2060-695): 20 schermate cliccabili in quattro parti (Crea e invita, Accetta e approvazione, Il giorno della sfida, Altri casi), con una nota gialla sotto ognuna. Rifatte il 15 dicembre nello stile dell'app. Vanno portate in «App Finale» (italiano e inglese) quando l'app è costruita.
- Prova nel browser, solo su questo Mac: `src/routes/anteprima-sfide.tsx` (escluso da git), indirizzo `/anteprima-sfide` con l'app avviata in locale. Le stesse 20 schermate di Figma, rifatte il 15 dicembre: a sinistra l'elenco, a destra la nota e il link a Figma; `#5` o `#A` in fondo all'indirizzo apre una schermata, le frecce ← → passano alla successiva. Dati finti, niente database.

Scelte di Giovanni (12 dicembre):
- Per gli amici e per chi non si conosce ma ha lo stesso livello.
- Il rating conta, ma pesa meno di una gara PEAQ e solo con delle garanzie.
- PEAQ approva ogni sfida, una per una.
- Si corre tutti insieme, nel posto scelto da chi crea la sfida.
- La sfida si crea da Eventi, che ha «Gare PEAQ» e «Sfide» una accanto all'altra.
- Gli inviti partono subito: chi li riceve vede «In attesa di PEAQ», e la sfida diventa ufficiale quando PEAQ la approva.

Decise da Giovanni il 15 dicembre:
- Le sfide entrano **prima della gara pilota**. Nel Perimetro v1.
- **Fino alla pilota solo amichevoli**: le amichevoli le crea chiunque abbia il pettorale, quelle con rating solo chi ha finito una gara PEAQ. Prima del 31 gennaio nessuno ha una gara PEAQ, quindi ci sono solo amichevoli; dopo la pilota quelle con rating si aprono da sole.
- I **numeri** della proposta (qui sotto) vanno bene, ma prima si provano con una simulazione come in `docs/07`. Fatta il 15 dicembre: due cambi, più sotto.
- Niente **uno contro uno con rating**; per contare nel rating basta **1 gara PEAQ** finita; una sfida **non dà punti al club**; dopo **3 rifiuti** di PEAQ una sfida non si può più mandare.
- Si **accendono appena pronte**, con regolamento delle sfide, Privacy e Termini pubblicati prima del controllo dell'avvocato (come il 2 dicembre). UISP e avvocato li guardano dopo.

Come funziona (numeri della proposta, provati con la simulazione del 15 dicembre e cambiati in due punti):
1. **Due tipi.** «Amichevole»: da 2 persone, il rating non si muove. «Con rating»: il rating si muove la metà di una gara PEAQ (K 30 invece di 60, stessa formula).
2. **Garanzie per il rating.** Contano solo gli arrivati che hanno già finito una gara PEAQ. Ne servono almeno 5, altrimenti la sfida vale come amichevole. Al massimo 2 sfide con rating al mese per atleta. Tra una gara PEAQ e l'altra le sfide spostano il rating al massimo di 50 punti, in su o in giù (aggiunto dopo la simulazione).
3. **XP.** 50 a sfida finita, per al massimo 2 sfide al mese (dopo la simulazione; prima 4). Niente podio né bonus.
4. **Chi la crea**: l'amichevole chiunque abbia il pettorale; quella con rating chi ha già finito una gara PEAQ. La crea almeno 3 giorni prima; i posti vanno da 5 a 20 (da 2 a 20 per l'amichevole).
5. **Chi entra.** Solo gli invitati (link su WhatsApp, chi segui, il proprio club), oppure anche gli atleti della stessa città con un rating vicino (± 60 punti), che la vedono in Eventi.
6. **PEAQ approva** dal pannello (Sfide da approvare, anche in «Da sistemare»): posto pubblico e senza traffico, di giorno, percorso misurato e sicuro, testi corretti. Se rifiuta scrive il motivo; chi l'ha creata la cambia e la manda di nuovo, al massimo dopo 3 rifiuti.
7. **Il giorno della sfida** chi l'ha creata fa il check-in con il QR del pettorale di ognuno. Chi non fa il check-in non entra nell'ordine d'arrivo.
8. **Dopo l'arrivo** chi l'ha creata scrive l'ordine d'arrivo e gli altri lo confermano entro 24 ore (poi vale così). Con «Non è giusto» decide PEAQ, e intanto il rating non si muove.
9. **Avvisi dentro l'app**: invito ricevuto, sfida approvata o rifiutata, chi ha accettato, promemoria del giorno prima, ordine da confermare, risultato.
10. **Rivincita**: una sfida nuova con le stesse persone.

Ancora aperto: chi risponde se qualcuno si fa male in una sfida approvata da PEAQ (UISP e avvocato, dopo l'accensione).

Scelte prese costruendo l'esempio (da confermare):
- «PEAQ guarda ogni sfida di solito entro 48 ore»; il messaggio per WhatsApp lo prepara l'app e si può cambiare; chi ha accettato può scrivere «Non vengo più» fino al via.
- Il regolamento delle sfide si accetta a ogni sfida, mai già spuntato. In Figma la casella è spuntata solo per mostrare il pulsante acceso; nel browser parte vuota.
- **In palio per te** (15 dicembre): chi apre una sfida con rating vede quanti punti farebbe in ogni posizione, con la formula vera a metà peso, calcolati su chi c'è in quel momento.
- **Per il rating** (15 dicembre): un contatore con quante persone con una gara PEAQ ci sono già, su 5.
- Copertina della sfida con giorno, conto alla rovescia e chi c'è; diventa grigia (#6B7080, per il contrasto del testo bianco) se PEAQ rifiuta.
- Dopo «Accetto la sfida»: «Aggiungi al calendario», come per le gare. «Leggi» apre il regolamento in breve (6 righe).
- **Pannello**: prima di approvare si spuntano cinque controlli, con la mappa del ritrovo e del percorso e la scheda di chi ha creato la sfida. Per rifiutare il motivo è obbligatorio: si sceglie (posto, orario, percorso, testi, altro) e si scrive.
- Il motivo del rifiuto lo vede solo chi ha creato la sfida; nella sfida il campo da cambiare è segnato in rosso. Quando la manda di nuovo, chi aveva già accettato riceve un avviso con le novità.
- Il check-in si apre un'ora prima del via. Il promemoria arriva il giorno prima alle 18.
- L'ordine d'arrivo si scrive con le frecce su e giù.
- Idea nuova: **Condividi** crea un'immagine per le storie con posto, rating e pettorale.

**Simulazione dei numeri (15 dicembre, fatta)**: risultati in `docs/07-simulazione-rating.md`, «Sfide tra atleti (15 dicembre)». In breve:
- La classifica regge: le sfide la rendono un po' più giusta e quasi non alzano il rating medio (+0,2 punti in un anno).
- Le sfide con rating saranno poche: a 1.000 atleti muovono il rating 21 sfide su 100, e una su quattro scelta «con rating» non arriva a 5 persone con una gara PEAQ.
- Gli XP delle sfide fanno salire le Tappe (Tappa 5 nel primo anno: dal 25% al 34% degli atleti) e costano poco (incasso perso dall'8,0% all'8,3%). Con 4 sfide si arriva alla Tappa 2, quindi qualcuno paga la sua prima gara a metà prezzo.
- Due problemi: cinque amici d'accordo portano uno di loro da 436 a 592 in un anno (da Passo a Cresta); due amici con un'amichevole finta a settimana arrivano alla Tappa 8 in un anno.

Decise da Giovanni il 15 dicembre, dopo la simulazione:
1. **Limite al rating delle sfide**: tra una gara PEAQ e l'altra le sfide spostano il rating al massimo di 50 punti, in su o in giù; nel pannello un avviso quando le stesse persone fanno vincere sempre lo stesso. Chi bara senza correre si ferma a +50, e quasi nessun onesto viene toccato (0,5% in un anno, 1,6% in tre). Scartato «±100 in tutto»: ferma anche chi bara correndo le gare PEAQ, ma tocca qualche onesto in più negli anni (2,1% in tre anni) e si spiega peggio.
2. **XP per al massimo 2 sfide al mese** invece di 4: chi segna sfide finte prende la metà degli XP, gli onesti il 7% in meno.
3. **Gli altri numeri restano**: K 30, almeno 5 con una gara PEAQ, 2 sfide con rating al mese, 50 XP a sfida.

Scelte prese nella simulazione, confermate da Giovanni il 15 dicembre:
- Una sfida con rating non conta tra le «prime 3 gare» (K doppio) né tra le 5 dei +5 di benvenuto.
- Il pavimento (mai più di 100 sotto il rating di partenza) vale anche nelle sfide.
- Una sfida con rating può far salire o scendere di lega, con le stesse protezioni di una gara, ma senza i +150 XP della promozione.
- Chi si ritira è ultimo, come nelle gare. Chi ha già fatto 2 sfide con rating nel mese resta un avversario, ma il suo rating non si muove.

Da costruire, in quest'ordine: ~~la simulazione dei numeri~~ (fatta il 15 dicembre); ~~lo script del database~~ (script **55**, eseguito il 16 dicembre); ~~le pagine dell'app e del pannello, gli avvisi, l'inglese~~ (costruite il 16 dicembre: più sotto); ~~il regolamento delle sfide e la nuova versione di Privacy e Termini (da riaccettare)~~ (scritti il 16 dicembre: più sotto); Figma «App Finale». Costruite **spente** e **accese il 16 dicembre** (più sotto, «Accese il 16 dicembre»).

**Script del database (scritto il 15 dicembre, provato a secco ed eseguito il 16 dicembre)**: script **55**, con la sua prova a secco (`docs/sql/prove/55-prova-a-secco.sql`, 48 controlli, tutti come attesi nella prova sul database vero del 16 dicembre, che non ha lasciato niente: una sfida con rating dall'invito al risultato, una che vale come amichevole, rifiuti, annullamenti, «Non è giusto», lavoro automatico, permessi). Un interruttore tiene le sfide spente: l'app non vede niente finché non si accende. Le regole di gioco passano alla versione 5, che per le gare è identica alla 4.

Scelte prese scrivendo lo script (da confermare):
- Per creare una sfida con rating, e per contare nel suo rating, serve una gara PEAQ finita nello stesso sport (oggi le sfide sono solo di corsa).
- Chi si ritira in una sfida è ultimo ma non prende XP (in una gara prende 30 XP più i km).
- L'ordine d'arrivo vale con almeno un arrivato e almeno due tra arrivati e ritirati.
- Una sfida con rating consuma una delle 3 gare protette dopo una promozione.
- Check-in da un'ora prima a mezz'ora dopo il via. L'ordine d'arrivo si scrive entro 48 ore dal via; senza, la sfida finisce «senza risultato».
- La sfida si cambia solo prima dell'approvazione. Quando si rimanda dopo un rifiuto devono mancare ancora almeno 3 giorni; al terzo rifiuto si annulla da sola.
- Al massimo 3 sfide in programma per chi le crea, 60 inviti per sfida, percorso da 1 a 50 km.
- Si invitano chi segui, i membri del tuo club e chi ha già fatto una sfida con te.
- **Privacy**: chi apre una sfida (invitato, con il link o da Eventi) vede chi ha accettato, con nome utente, pettorale, lega e rating, anche chi ha il profilo non pubblico; mai chi è bloccato. Nelle gare invece «Chi partecipa» non mostra mai i profili non pubblici.
- L'accettazione del regolamento delle sfide si salva, con data e ora, per ognuno. «Di giorno» lo controlla PEAQ: il database non mette limiti di orario.
- Chi crea la sfida fa il check-in anche a sé stesso, con il suo QR. Anche chi risulta «non partito» conferma l'ordine d'arrivo (se non lo fa, vale dopo 24 ore).
- Un risultato applicato non si annulla.
- Il ±50 parte dal rating dopo l'ultima gara PEAQ, cioè quella con il via più recente. La correzione di una gara vecchia non sposta questo punto di partenza.
- Dopo una sfida con rating, le gare precedenti dei suoi atleti non si annullano più dal pannello: si correggono, e la correzione tiene quello che la sfida ha mosso (come con le gare venute dopo).
- Il link Komoot deve avere la lingua in minuscolo («it-it»), come nelle gare: l'app lo sistema da sola.
- Limite noto, rarissimo: se i risultati di una gara si inseriscono proprio mentre si calcola una sfida degli stessi atleti, un calcolo può non vedere l'altro.
- Più avanti, nell'app: le sfide nel grafico del rating e in «Scarica i miei dati».

**Pagine dell'app e del pannello (costruite il 16 dicembre, spente)**: le schermate di Figma «Sfide · proposta», in italiano e in inglese. Nell'app: «Gare PEAQ | Sfide» in Eventi, crea (amichevole o con rating), inviti (WhatsApp, chi segui, il tuo club, chi ha già fatto una sfida con te), pagina della sfida (accetta con il regolamento mai già spuntato, «Non vengo più», «In palio per te», «Per il rating», calendario, segnala), rifiuto con il motivo e nuovo invio, sfide aperte vicino al tuo rating, check-in, ordine d'arrivo, conferma o «Non è giusto», risultato, rivincita, avvisi nella campanella. Nel pannello: «Sfide» con i filtri, la pagina di una sfida (cinque controlli, ritrovo e percorso, scheda di chi l'ha creata, rifiuto, annullamento, ordine da decidere, segnalazioni, avvisi) e quattro righe in «Da sistemare». Prove con il database finto: `src/test/percorsi/sfide.test.tsx` (una sfida dall'invito al risultato, più il pannello) e `sfideSpente.test.tsx` (a sfide spente app e pannello restano come prima).

**Accese il 16 dicembre** (deciso da Giovanni: «prepara i testi e tutte le cose necessarie, e accendi i vari comandi, voglio che si veda già tutto»). I due interruttori:
1. nel codice `CHALLENGES_OPEN = true` in `src/lib/app/challenges.ts` (branch `Giometto`): gli atleti le vedono quando Luca fa il merge e pubblica;
2. nel database lo script **56** (`peaq_challenges_on()` che risponde `true`), provato a secco (9 controlli su 9) ed eseguito dall'editor SQL di Supabase, con una riga nel registro attività («Interruttore delle sfide nel database»).
Per rispegnerle in fretta basta la riga scritta in testa allo script 56, con `false`: gli atleti non le vedono più, senza pubblicare niente (le sfide già create restano, e il pannello le mostra). Rimettendo `CHALLENGES_OPEN = false` nel codice, app e pannello tornano come prima (`sfideSpente.test.tsx`).

Scelte prese costruendo le pagine (da confermare):
- **Eventi › Sfide**, dall'alto: «Crea una sfida» (spento dice perché: manca il pettorale, o ci sono già 3 sfide in programma), «Le tue sfide», «Come funzionano» con il regolamento, «Aperte nella tua città», «Passate» (le ultime 10).
- **Crea**: si parte da 4 posti (amichevole) o 6 (con rating); ora del via a passi di 5 minuti; distanza anche con la virgola («5,5»). Il regolamento si accetta quando la si crea, non quando la si cambia.
- **Rivincita**: apre il modulo con la sfida di prima, senza giorno e ora. Appena creata, l'invito parte da solo per chi aveva accettato, tranne chi non si può più invitare (per esempio chi si è bloccato), senza fermare gli altri. Se chi la crea non può fare una sfida con rating, la rivincita diventa amichevole.
- **Rispondere**: chi è invitato ha «Non posso»; chi la vede in Eventi per il rating vicino ha «Non mi interessa» (non la vede più); chi ha solo il link non ha né l'uno né l'altro, e legge «La vedi perché ti hanno mandato il link».
- **Check-in**: il QR di ognuno è nella pagina della sfida, dall'approvazione alla chiusura del check-in. Sotto il QR c'è il codice («Mostra il codice», «Copia il codice»): sul sito l'iPhone di solito non legge i QR, quindi chi ha creato la sfida può scriverlo a mano. Il proprio check-in si fa con «Fai il tuo check-in»; «Togli» lo annulla finché il check-in è aperto.
- **Ordine d'arrivo**: parte da chi ha fatto il check-in (prima chi ha creato la sfida, poi in ordine alfabetico); per ognuno «Arrivato», «Ritirato» o «Non partito», più le frecce. Si può cambiare finché il risultato non vale, entro 48 ore dal via.
- **Conferma**: «Confermo» per chi è nell'ordine; «Non è giusto» per chiunque avesse accettato, anche chi non è nell'ordine, con un motivo («Il mio posto», «Manca qualcuno», «Altro») e un testo facoltativo che legge solo PEAQ. Chi ha creato la sfida non conferma: vale già il suo ordine.
- **Risultato**: posto, rating prima e dopo, XP (o perché no), la classifica della sfida con il movimento di rating di ognuno, «Rivincita». **Calendario**: Google Calendar o file per l'iPhone, 2 ore, come le gare.
- **Campanella**: un testo per ogni avviso (anche «cambiata», con l'elenco delle novità, e «rifiutata», con il testo di PEAQ). L'avviso di una sfida che non si può più aprire non compare.
- **Pannello**: «Sfide» sta nel gruppo «Gare». Il ritrovo è un testo libero, quindi la mappa del ritrovo è un link che lo cerca su Google Maps; il giro Komoot si carica al tocco, come nell'app. Il motivo del rifiuto si sceglie (posto, orario, percorso, testi, altro) e si scrive, fino a 300 caratteri; al terzo rifiuto il pannello avvisa che la sfida si annulla. Per annullare serve una nota, che resta nella sfida. Per decidere l'ordine: «Vale così» oppure «Riscrivi l'ordine» con chiunque avesse accettato, anche senza check-in; il risultato si applica subito. Le segnalazioni si gestiscono come quelle dei club.
- **«Da sistemare»**: sfide da approvare (con la data della più vecchia), con «Non è giusto», segnalate, avvisi; ogni riga porta ad Admin › Sfide.

Limiti e cose da fare:
- **Figma «App Finale»**: le schermate delle sfide sono ancora solo in «Sfide · proposta». UISP e avvocato guardano regolamento, Privacy e Termini dopo l'accensione (deciso il 15 dicembre; domanda 14 nelle note per l'avvocato).
- **Mai provate dal vivo**, solo con il database finto e con la prova a secco dello script 55. Dopo la pubblicazione conviene una prova in due sul sito (punto 6 della prova in `docs/00-per-luca.md`): crea, approva dal pannello, accetta; check-in, ordine e conferma il giorno della sfida.
- **QR sul sito**: la fotocamera legge i QR solo dove il browser lo permette (Chrome su Android). Sull'iPhone serve il codice scritto a mano, oppure l'app con Capacitor. Un check-in a mano dall'elenco, senza QR né codice, chiederebbe una funzione nuova nel database: da decidere.
- Gli avvisi arrivano solo dentro l'app (le notifiche sul telefono non ci sono ancora).
- Non fatti: «Condividi» con l'immagine per le storie (idea del 15 dicembre), le sfide nel grafico del rating e in «Scarica i miei dati».

**Testi per l'accensione (scritti il 16 dicembre)**:
- **Regolamento delle sfide** per intero, in italiano e in inglese: 15 sezioni (cos'è una sfida, i due tipi, creare, inviti, approvazione, accettare, chi vede chi, il giorno della sfida, in corsa, ordine d'arrivo, conferma o «Non è giusto», rating, limiti, XP, rispetto). Si apre da «Leggi» (crea e accetta) e da «Leggi il regolamento» (Eventi › Sfide e in fondo alla pagina Regolamento dell'Aiuto). Lo stesso testo è l'**allegato C** dei Termini.
- **Termini**: nuovo punto 12 «Sfide tra atleti» (i punti dopo scalano di uno) e allegato C. **Privacy**: nuova sezione 2.5 «Sfide tra atleti» (i punti dopo scalano di uno), chi vede chi nelle sfide, a cosa servono i dati, quanto si tengono. Note per l'avvocato aggiornate (domanda 14).
- **Versione 2026-12-16**: tutti riaccettano Privacy e Termini al prossimo accesso, Giovanni compreso. Nel database non cambia niente (`accept_legal` accetta qualsiasi data).

Scelte prese scrivendo i testi (da confermare):
- Nel regolamento e nei Termini: **il giorno della sfida PEAQ non è presente** (niente staff, segnaletica, assistenza) e **l'approvazione guarda la descrizione** (posto, orario, percorso, testi), non il posto. Chi partecipa lo fa di sua volontà, in condizioni fisiche adatte, con il Codice della strada; niente scorciatoie, aiuti esterni o comportamenti pericolosi (come nelle gare). **Chi risponde se qualcuno si fa male resta aperto**: nei Termini c'è una nota per l'avvocato, nessuna esclusione di responsabilità.
- Nella Privacy: chi crea la sfida vede chi ha invitato e come ha risposto; dopo la sfida chi la apre vede l'ordine d'arrivo e il movimento di rating di ognuno; con l'account eliminato la partecipazione alle sfide si cancella, le sfide in programma create da quell'account si annullano e quelle già corse restano per gli altri, senza nome; gli inviti con WhatsApp partono dal telefono di chi li manda; PEAQ può cercare il ritrovo su Google Maps. In più una riga su «Aggiungi al calendario» (con Google Calendar i dati della gara o della sfida passano a Google), che valeva già per le gare.
- Il **certificato medico** nelle sfide non è nominato: resta la domanda a UISP e all'avvocato.

## Profilo (11 dicembre)

Deciso da Giovanni e costruito: nel Profilo i numeri (Gare, Follower, Seguiti) stanno **sopra Corsa/Bici**, subito sotto il pettorale, come nel profilo di un altro atleta: valgono per tutti e due gli sport. Tolta la **riga del club** («Club · nome del club ›» e «Entra in un club»): il club ha la sua scheda in basso. Cambia la scelta del 9 dicembre «Profilo nell'ordine di Figma»; Figma B1 aggiornato (vecchie versioni in Archivio).

## Sito più semplice (11 dicembre)

Deciso da Giovanni e costruito:
1. «Sali se batti chi è più forte» (prima «Sale»).
2. Tolte dal sito, **messe da parte** per rimetterle in futuro:
   - **Promozioni protette** (il riquadro nelle leghe): testo in `src/lib/i18n.tsx`, `leagues.factsLater`; si rimette spostandolo in `leagues.facts`.
   - **Tappe e premi** (sezione e link «Tappe» nel menu): `src/components/peaq/Stages.tsx`, non più nella pagina; si rimette aggiungendo `<Stages />` in `src/routes/index.tsx` e il link `#stages` in `Nav.tsx`.
   - **Invita un amico**: la sezione di prima è in `src/components/peaq/CommunityInvite.tsx` (`CommunityWithInvite`), testi in `community.invite`.
3. **«Club e amici» nuova**: un club da provare (nome, uno dei 7 colori, membri da 1 a 8: dal terzo «entra in classifica») e, accanto, Bacheca, Uscite e Classifica disegnate con quel club. Nel menu «Club» al posto di «Tappe».
4. Nello stesso giro: la copertina vera della pilota, la quarta scheda «Club» nei telefoni del sito e nel tutorial, «Rimborso se la gara viene annullata» (non «automatico»), «Ti iscrivi dall'app in pochi tocchi» (non «paghi nell'app»).

5. **Privacy da riaccettare**: la Privacy aggiornata l'11 dicembre (club, pagina web del club, token per le notifiche; anche la pagina dei Cookie) è la versione **2026-12-11**. Chi aveva accettato quella del 9 dicembre la riaccetta al prossimo accesso.

Scelte prese costruendo (da confermare):
- Nel club da provare la posizione in classifica è un esempio (più membri, più in alto), non il calcolo vero.
- I tre club di esempio sono di Padova e inventati (Argine Runners, Bassanello Crew, Portello Track), come gli atleti di esempio.

## Sito: «Scarica l'app» quando c'è l'App Store (10 dicembre)

Chiesto da Giovanni e preparato, spento: quando l'app è sull'App Store basta scrivere il suo indirizzo in `VITE_APP_STORE_URL` (lo fa Luca in Cloudflare) e i pulsanti principali del sito («Crea il pettorale», «Apri l'app») diventano «Scarica l'app», con il link allo store. Fino a quel giorno il sito resta com'è.

Scelte prese costruendo (da confermare):
- Il pulsante porta allo store per tutti, anche da computer e da Android (dove si apre la pagina web dello store).
- L'app nel browser resta raggiungibile dalla barra in alto: «Accedi», o «Apri l'app» per chi è già entrato.

## Identità ed eventi dei club (10 dicembre)

Decise da Giovanni e costruite (script **52** eseguito, 905 prove verdi):
1. **Identità del club**: oltre a nome, logo e colore, una **descrizione** breve (fino a 300 caratteri, con il filtro delle parole vietate), un'**immagine di copertina** e un **sito web** come quarto link. Restano i 7 colori fissi.
2. **Scheda «Eventi»** sulla pagina del club, tra Bacheca e Classifica: uscite in programma e ultime 10 passate, visibile anche a chi non è membro. Le uscite restano riservate ai membri e non contano per il rating.
3. **Pagina web pubblica** con copertina, logo, descrizione, sito, Instagram e Strava.

Scelte prese costruendo (da confermare):
- Chi non è membro non vede il **ritrovo**, né chi partecipa, né quanti sono; vede anche le uscite annullate.
- Gli eventi li vede chiunque abbia fatto l'accesso, anche nei club «su richiesta» e «solo su invito» (la loro pagina si apre già così).
- Sulla pagina web **non c'è il link WhatsApp**.
- Solo il **capitano** cambia copertina, descrizione e sito; un admin toglie la copertina con un motivo (non descrizione e sito: c'è «Sospendi club»).
- Se alla creazione del club la descrizione contiene una parola vietata, il club nasce lo stesso e l'app avvisa.
- In Bacheca resta solo la prossima uscita, con «Tutti gli eventi».

Da fare: una riga nella Privacy (descrizione, sito e copertina sono pubblici sulla pagina web: avvocato); Figma (crea club, pagina del club, pagina web); guardare la pagina di un club dal vivo, perché nel database non ce n'è ancora nessuno. Più avanti, se serve: uscite aperte anche a chi non è del club e gare organizzate dai club (regole e responsabilità da decidere).

## Scheda «Club» nella barra in basso (10 dicembre)

Decise da Giovanni e costruite (script **54** eseguito, sola lettura; 956 prove verdi):
1. **Quarta voce «Club»** nella barra in basso, visibile subito. La classifica dei club resta in «Classifiche».
2. **Chi ha un club** atterra sulla pagina del suo club, con «Altri club» in alto.
3. **Chi non ha un club** vede «Scopri i club»: schede grandi con copertina, logo, descrizione, membri e «Entra»; in cima «Crea il tuo club».
4. **Cerca un club** per nome, anche di altre città.
5. **Azioni rapide** per capitano e vice: «Scrivi», «Nuova uscita», «Invita», e le richieste in attesa in evidenza.
Non scelti: «mi piace» ai post e scorrere di lato tra le sezioni.

Scelte prese costruendo (da confermare):
- Tolti due doppioni per capitano e vice: «Invita» accanto ai membri e la riga «Scrivi al tuo club…» in bacheca (ora nelle azioni rapide).
- La ricerca ignora Corsa/Bici (lo sport è scritto sulla scheda) e mostra anche i club «solo su invito», senza pulsante.
- Chi è già in un club vede gli altri senza «Entra» né «Crea il tuo club»; il proprio è segnato «Il tuo club».
- Dopo «Lascia il club» e dopo «Entra» si arriva alla scheda Club; «Nascondi questo club» porta ancora alla classifica, dove c'è l'elenco dei nascosti.
- Nel sito, i telefoni disegnati mostrano la quarta voce.

Da fare: Figma (barra con quattro voci in tutte le schermate, «Scopri i club», azioni rapide); guardare la scheda con un club vero.

## Club più vivi (10 dicembre)

Decise da Giovanni e costruite (script **53** eseguito, sola lettura; 920 prove verdi):
1. **I numeri del club** in cima alla Bacheca: gare finite, km in gara e podi degli ultimi 6 mesi; «In salita», il membro cresciuto di più negli ultimi 30 giorni.
2. **Riepiloghi delle gare** in Bacheca, da soli, mescolati ai post («4 di noi al traguardo, 3 podi, +50 punti club»).
3. **«Chi viene?»**: i membri vedono chi del club è iscritto alla prossima gara, con «Vengo anch'io» che apre la pagina della gara.
4. **Sfide tra club**: solo l'annuncio «In arrivo». Le regole sono da decidere prima di costruirle.

Scelte prese costruendo (da confermare):
- I numeri contano i **membri di oggi**; i punti di un riepilogo sono quelli portati al club quel giorno (possono non essere «N × 10»).
- «N di noi» conta solo chi è arrivato. Nel riepilogo compare il nome solo di chi è sul podio; mai i tempi.
- I podi nel conteggio comprendono chi ha il profilo non pubblico (il numero sì, il nome no).
- «Chi viene?» elenca solo i posti confermati (chi deve pagare conta nel numero), al massimo 8 nomi; mai chi ha nascosto la sua prossima gara.
- In un club «corsa e bici» i riepiloghi mostrano tutti gli sport; i numeri seguono lo sport scelto.
- «In salita» rispetta «Mostrami nelle classifiche».

## Punti non garantiti, uno per uno (9 dicembre, notte)

1. **Mai provato dal vivo**: fatta la prova dal vivo con l'account di Giovanni sul database vero (gara di prova, conferma con nome e cognome, lobby, chat, check-in dal pannello, annullamento; la gara di prova è stata poi tolta dal database). Ha fatto trovare e correggere il pettorale della lobby con la lega sbagliata nelle gare con una sola partenza. Resta la prova in due sul sito online dopo il merge: i passi sono in `docs/00-per-luca.md`, «Prova in due, 15 minuti». Accesso con Apple e Google e pagamenti si possono provare solo lì.
2. **Limiti rari**: corretti nell'app lo squalificato nella lobby e il link di cambio email scaduto; gli altri tre (bonus della prima gara dopo una correzione, risultato di un account eliminato visibile nel pannello, logo di un club sospeso) sono nello script **48**.
3. **App Store**: la tabella per l'App Store (ora in `docs/09-app-store.md`) è stata confrontata con le linee guida di Apple. Apple chiede (regola 1.2) un filtro che fermi i contenuti offensivi prima della pubblicazione: **deciso e costruito** (script **49**, eseguito il 9 dicembre, prova a secco 37/37). Chat della lobby, post e nome del club, uscite e nome utente rifiutano un testo con una parola dell'elenco (47 parole, comprese «negro», «troia», «figa», «culo», «finocchio» per decisione di Giovanni, anche se fermano cognomi e usi innocenti); l'elenco si allunga o si accorcia dal pannello › Segnalazioni › Parole vietate. Limiti: ferma solo la parola intera scritta giusta (non «str0nzo» né le bestemmie in due parole) e solo i testi nuovi o cambiati. Resta da fare con Luca un account dimostrativo per chi fa la revisione.
4. **Figma e Notion**: nella schermata Notifiche la riga dice «Nuove gare» (italiano e inglese, versioni di prima in Archivio); le decisioni del 9 dicembre sono nel Registro decisioni; la Scaletta è aggiornata.

## Limiti noti e cose da fare a mano (spostati qui il 10 dicembre dalle note per Luca)

Da fare a mano dal pannello:
- I certificati scaduti da cancellare (pannello › Documenti; «Da sistemare» li conta).
- I pagamenti «da pagare»: non hanno una scadenza automatica.
- La maglia della Tappa 10 e il numero 51–100 della Tappa 20.

Limiti noti, rari:
- Il +100 della prima gara si sposta solo su una gara finita successiva: se l'unica altra gara finita è precedente, una correzione lo fa perdere.
- Un pari merito con il risultato di un account eliminato non si può inserire; l'importazione da CSV non conosce quella riga, e il conflitto va sistemato a mano.
- L'anteprima di una correzione non mostra lo spostamento del +100, che avviene alla pubblicazione.
- Annullare una pubblicazione non toglie il premio dell'invito (scelta dell'8 dicembre).
- Chi ha un posto in una gara futura con più partenze non può correggere il tempo dichiarato: lo impedisce l'app, non il database.

## Controllo finale prima del merge (9 dicembre, notte)

Rilettura indipendente di tutte le modifiche del 9 dicembre (script 43–46, app, pannello, sito), controllo del database vero (tutte le funzioni e le tabelle usate dall'app esistono, ogni tabella ha le sue protezioni) e giro di circa 50 pagine nel browser a misura di telefono, in italiano e in inglese: nessun problema grave. Corretti una ventina di casi medi o piccoli; quelli nel database sono nello script **47** (eseguito il 9 dicembre, prova a secco 27/27). I limiti rari rimasti sono elencati qui sotto, in «Limiti noti e cose da fare a mano».

Scelte prese correggendo (da confermare):
- **Pagamento «non arrivato» che arriva dopo**: si può segnare solo se l'iscrizione è chiusa; se l'atleta si è iscritto di nuovo, si segna il pagamento nuovo.
- **«Rimetti in gara»** c'è anche per le iscrizioni scadute e per quelle chiuse dall'annullamento della gara. Se lo sconto dell'iscrizione veniva da un credito o da un codice usato nel frattempo altrove, il database rifiuta e l'atleta si iscrive di nuovo (script 47).
- **Account sospeso**: può aprire anche la pagina di una gara, solo per annullare l'iscrizione ed eliminare l'account.
- **Gare con «data da definire»** (script 47): chi annulla è sempre rimborsato; la lista d'attesa non offre posti finché la data non c'è.
- **Pannello**: nelle gare con una sola partenza elenco e file dicono «Partenza unica» al posto della lega.

Deciso da Giovanni (9 dicembre, notte): **tempo dichiarato corretto dopo un'iscrizione** → chi ha un posto in una gara futura con più partenze non può correggere il tempo finché non annulla l'iscrizione (o scrive a PEAQ). Costruito nell'app; una gara con una sola partenza, come la pilota, non blocca.

## Decise il 9 dicembre sera: gara pilota e ultime scelte

Decise da Giovanni e costruite (844 prove verdi; script **46** eseguito; prova generale della pilota rifatta a secco, 66 controlli coerenti):
1. **Regola unica per il rating di partenza**: in ogni gara, pilota compresa, ognuno parte dal rating del suo profilo (tempo dichiarato; km a settimana con «Non lo so»; 250 se salta). Finisce l'eccezione «nella pilota tutti da 250» del 2 dicembre. Nel pannello › Risultati non c'è più l'interruttore «Rating di partenza dalla lega scelta» (nel database il parametro resta, spento). Nella prova generale il più veloce fa +26, l'ultimo −11, chi arriva dove dice il suo tempo resta fermo; i 25 restano sparsi su 4 leghe.
2. **«Partenza unica»**: nelle gare con una sola partenza l'app scrive «Partenza unica» al posto del nome della lega (pagina della gara, conferma, Eventi, Profilo, «Le mie gare»).
3. **Chi non si presenta alla pilota** non conta come assenza: si toglie con «Togli dalla gara» prima di salvare i risultati. Nessun cambio nell'app.
4. **Il 26° a gara piena** resta rifiutato: la conferma gratuita non ha lista d'attesa; se qualcuno rinuncia il posto torna libero.
5. **Fasce**: chi ha risposto «Non lo so» ha i km a settimana nel pannello › Iscritti e nel file dei pettorali (colonna `km_a_settimana`), in fondo all'elenco, chi corre di più prima (script 46, sola lettura).
6. **Notifiche**: un solo interruttore «Nuove gare»; tolto «Nuove gare del tuo livello» (Figma da aggiornare).
7. **Testi dei premi delle Tappe** approvati, con cinque più precisi: Tappa 5 «passi davanti a chi non ha ancora la Tappa 5»; 6 «fino a 24 ore prima del via, invece di 48»; 8 «Si applica da solo alla tua prossima iscrizione. Vale 12 mesi.»; 10 «Ti scriviamo noi per la taglia» (promessa da mantenere a mano); 20 «scrivici e te lo assegniamo».

Resta un consiglio, non una decisione: per la pilota mandare il link della gara e non il link personale di invito (altrimenti chi lo manda riceve +100 XP per ogni amico).

## Controllo del 9 dicembre (pomeriggio)

25 agenti hanno controllato app, pannello, sito e database e fatto un giro nel browser. Ogni problema trovato è stato verificato da uno scettico. Risultato: 101 problemi segnalati, 82 confermati (19 medi, 63 piccoli, nessuno grave). Sono stati corretti nel codice, negli script **43**, **44** e **45** (eseguiti il 9 dicembre, prove a secco 57/57, 56/56 e 28/28). Riepilogo completo in `Claude outputs/controllo-9-dicembre/` (solo su questo Mac).

Decise da Giovanni il 9 dicembre:
1. **Privacy e Termini** allineati alle decisioni già prese: il pettorale torna libero subito, le segnalazioni si guardano entro 48 ore, nome e cognome li vede solo l'organizzazione, nella Privacy ci sono gli interruttori veri, i dati della richiesta di tessera restano finché esiste l'account. Nuova versione **2026-12-09**: tutti riaccettano al prossimo accesso.
2. **Gara pilota**: tolti dal briefing gli orari, che erano già nel programma della giornata. Il giro (1) c'era già, quindi i km danno XP.
3. **«Togli dalla gara»** funziona anche per chi deve pagare, è in lista d'attesa o ha un posto offerto.
4. **Avvisi dentro l'app sempre visibili**: gli interruttori delle notifiche valgono solo per le notifiche sul telefono. Cambia la decisione del 2 dicembre su «Risultati» e «Nuovi follower» e chiude la domanda della pilota sull'avviso dei risultati.
5. **Punteggio dei club**: nei migliori 5 rating contano solo i membri con almeno una gara che ha mosso il rating.
6. **«Prossima gara insieme»** non conta chi ha nascosto la sua prossima gara.
7. **Annullare la pubblicazione** con «rating dalla lega scelta» rimette rating e lega di prima della gara (script 45).
8. La **lega scelta** cambia il rating solo con almeno 5 classificati nella partenza (script 45).
9. Il risultato di chi **elimina l'account** resta, senza nome, come avversario fisso nelle correzioni (script 45).
10. **«Rimetti in gara»** in una gara a pagamento: il pagamento «da rimborsare» torna «pagato», con credito e codice; se era già rimborsato, l'atleta torna «da pagare» (script 45).
11. **Documenti senza scadenza** arrivati dal sito vecchio: «da caricare di nuovo»; la scadenza è obbligatoria per tutti i documenti, tessere di altri enti comprese.
12. Un **account sospeso** può eliminarsi da solo, come oggi.
13. **Pari merito al 5° posto** nel club: va bene così, tutti e due hanno il segno.

Scelte prese costruendo le correzioni (da confermare):
- L'avviso **«nuove gare»** arriva quando si apre la finestra d'iscrizione dell'atleta (con l'anticipo delle Tappe 3 e 15), solo a chi era già iscritto a PEAQ in quel momento; chi si registra dopo trova la gara in Eventi.
- **«Annulla la gara»** nel pannello dice quante persone avvisa e quanti pagamenti passano «da rimborsare». Se c'è qualcuno coinvolto, va scritto il nome della gara. Anche «Riporta in bozza» chiede conferma.
- Un **pagamento arrivato dopo l'annullamento** si segna «Arrivato dopo · da rimborsare».
- La lista d'attesa promette **«fino a 12 ore, mai oltre la chiusura delle iscrizioni»**.
- La **registrazione** scrive nel registro attività come «Dati del profilo salvati».
- La **classifica dei club** di questa settimana è stata fotografata lunedì con la regola vecchia: fino a lunedì 14 dicembre le frecce ▲▼ possono mostrare spostamenti dovuti solo al cambio di regola.
- **«Scarica i miei dati»** comprende inviti, codici, club, uscite e post. Restano fuori la chat delle gare, le segnalazioni fatte e i file dei documenti, e il messaggio lo dice.

- **«Rimetti in gara»** in una gara a pagamento: chi torna «da pagare» paga lo stesso importo di prima, anche se intanto ha usato quel credito o quel codice in un'altra gara, e non riceve un avviso (lo vede nell'app). «Aggiungi» non propone più chi ha annullato o è stato tolto: si rimette dalla sua riga.
- **Documenti senza scadenza**: risultano «Da caricare di nuovo · Manca la scadenza» anche quelli ancora da controllare; nel pannello › Controlli «Approva» è spento («Manca la scadenza») e resta «Rifiuta». Nel database la scadenza resta facoltativa finché il sito vecchio è online.
- **Risultato di un account eliminato**: nel pannello non si vede, quindi nella tabella dei risultati il suo posto risulta «mancante»; l'avviso chiede conferma e si va avanti.

Ancora aperto: le segnalazioni su un post del club cancellato restano aperte in «Da sistemare» (`delete_club_post`); il certificato «per le gare con rating» resta da chiarire con UISP.

## Confronto con Figma e accessibilità (9 dicembre)

Ogni schermata dell'app è stata confrontata con Figma «App Finale» (italiano e inglese) e con il pannello «Admin», e ne è stata controllata l'accessibilità (contrasto, testo da 11 pt, zone da toccare di 44 pt, nomi per i lettori di schermo, tastiera). Le differenze chiare sono già corrette; le 103 scelte rimaste, con una proposta per ognuna e i link a Figma, sono in `docs/08-confronto-figma.md` (le prime 10 sono decise, qui sotto; le altre sono ancora aperte).

Decise da Giovanni il 9 dicembre (da costruire):
1. **Tutorial, pagina 5**: subito il testo di Figma («Dall'iscrizione alla partenza»: iscrizione in Eventi, lobby 24 ore prima, check-in dello staff), anche per gli invitati della pilota.
2. **Genere**: resta obbligatorio, con «Preferisco non dirlo» (come oggi). Figma da aggiornare: togliere «(facoltativo)».
3. **Password nella registrazione**: una volta sola, con «Mostra»; si toglie «Ripeti la password».
4. **Lingua**: niente schermata «Scegli la lingua»; alla prima apertura l'app parte nella lingua del telefono (inglese o italiano), poi vale l'interruttore IT/EN. Figma da aggiornare: togliere A2b.
5. **«Prossime gare» nel Profilo**: le gare dell'atleta come Figma (card «La tua prossima gara» con la lobby, lista d'attesa, «Trova la tua prima gara» per chi non ne ha), prima della pilota.
6. **«Le mie gare»**: variazione del rating e XP di ogni gara, con il riepilogo, pronti per i risultati della pilota (script di sola lettura nel database).
7. **Regolamento**: casella «Accetto il regolamento di gara · Leggi ›» in ogni iscrizione, mai già spuntata; da far vedere all'avvocato.
8. **Eliminare l'account con gare future**: prima si annullano le iscrizioni, con le regole di sempre (rimborso solo nei tempi); l'app lo chiede prima di eliminare. Oggi le iscrizioni spariscono con l'account e il pagamento resta senza nome né gara (script nel database). Figma da aggiornare: togliere «vengono annullate e rimborsate».
9. **Movimento del rating nelle classifiche** («▲ 14 in 30 giorni», frecce, «dopo Night 10K»): sì, dopo la pilota (script di sola lettura nel database).
10. **Banco del giorno di gara**: per la pilota basta quello che c'è (check-in con il QR, «Ritirato», CSV; «non partito» con i risultati); niente «pettorale consegnato», perché il pettorale si stampa per ogni gara. Il funzionamento senza rete resta una richiesta per Luca dopo la pilota.

Scelte già applicate dal confronto (da confermare): barra delle schede senza icone, come Figma; grigio #8A8F9C per interruttori spenti e caselle vuote (quello di Figma non arriva a 3:1); avvisi brevi in basso come Figma; titolo delle pagine a 28 pt; schede chiare dei club al 4% invece dell'8% perché il grigio si legga.

Scelte prese costruendo le decisioni del 9 dicembre (da confermare):
- **Regolamento**: la casella accende solo il pulsante; l'accettazione non si salva nel database (come già nella pilota). Se l'avvocato vuole una prova dell'accettazione, serve uno script.
- **Lingua del telefono**: conta la prima lingua del telefono; la scelta con l'interruttore si salva solo quando la fa l'atleta.
- **Elimina account** (script 35): blocca anche un **rimborso ancora da fare**, altrimenti il pagamento resterebbe senza nome; la gara già partita senza risultati non blocca (non si può più annullare); la gara con data da definire e quella tornata in bozza bloccano; il check-in fatto blocca fino al via; l'offerta della lista d'attesa scaduta non blocca.
- **Profilo**: la card blu è solo per un posto confermato; lista d'attesa, posto offerto e da pagare vanno nell'elenco sotto; con due sport le gare seguono l'interruttore Corsa/Bici.
- **Le mie gare**: restano le due schede Prossime / Fatte; una gara che non ha mosso il rating (meno di 5 classificati) dice «invariato».

## Decise il 9 dicembre mattina: tutte le altre scelte del confronto

Tutte le 103 scelte di `docs/08` sono decise (la decisione è accanto a ogni voce). In breve:
- **Da costruire prima della pilota, solo nell'app**:
  - Profilo nell'ordine di Figma (Rating e Tappa prima di contatori e club); «Seguiti» quando non segui nessuno; club con il ruolo nel profilo di un altro atleta; «1° · 1° · 3°» sotto i podi.
  - Pagina della gara come Figma (data senza anno, «Tutte · 4 leghe», «10 km · 2 giri», «Data in arrivo» ovunque); «Orari decisi a iscrizioni chiuse»; «Gratis fino al termine indicato nella gara» dove è vero.
  - Lobby: menu «…» come la gara, «Iscrizioni chiuse» a lobby aperta, cerchi della chat nel colore della lega.
  - Club e classifiche: scheda del club nel risultato (senza la posizione in città), post con «oggi / ieri / 2 giorni fa», frase per le leghe con meno di 10 atleti, bordo verde più un segno per «lo segui» sulla montagna.
  - Inglese: «Registered» per le gare («Sign up» solo per l'account); testi di Figma per club, premi, XP e leghe, nell'app e nel sito.
  - Altro: FAQ con assenze e griglie; via «Nome utente» dalle Impostazioni; «Annulla» accanto alla ricerca; pulsanti principali alti 64 px con il testo a 20; fascia del pettorale come Figma (da guardare insieme); pulsante «Pausa» sul nastro delle leghe nel sito.
- **Da costruire prima della pilota, con il database**: avviso «Nuova Tappa» con XP, gara e premio (i 10 testi dei premi da approvare); avviso «lobby aperta» (e testo di Figma nelle notifiche vuote); avviso «nuove gare» (testo di Figma sotto la pilota); dislivello e tipo di percorso nella gara; nel pannello stato delle gare, colonne «Pagato» e «Rating», Panoramica con grafico e azioni rapide; registro attività tenuto 24 mesi; logo del club (stemma con Betty); foto della gara (da definire: chi le carica e come si sa in quali compari).
- **Dopo la pilota o più avanti**: amici iscritti sui manifesti, «I tuoi inviti», nomi e numeri liberi, notifiche come Figma, riga del club nel Profilo, città nella scheda Club, utenti e scheda atleta nel pannello, moderazione automatica, importazione da Excel, strumenti dei club; con Stripe i pagamenti; con l'App Store «Vota PEAQ» e le notifiche sul telefono; con UISP certificato e tessera.
- **Per l'avvocato**: consenso dati a ogni iscrizione (proposta: non aggiungerlo), registro attività di 24 mesi da scrivere nella Privacy, «Esporta i dati» dell'atleta, accettazione del regolamento non salvata.
- **Figma da aggiornare**: le voci 81–95 di `docs/08` e quelle decise «come l'app»; #8A8F9C come «Comando spento» nella tavola degli stili; togliere il bollino verde e «Dillo a Whyrun Milano». Già fatte il 9 dicembre: scelte 2, 4 e 8.

**Costruite il 9 dicembre notte** (in `Giometto`, 763 prove verdi): tutte le voci «da costruire prima della pilota», più la 47 («Register / Registration» in tutto l'inglese delle gare). Quelle con il database funzionano dopo gli script **36** (club di un atleta), **37** (avvisi «Nuova Tappa», «lobby aperta», «nuove gare»), **39** (logo del club), **40** (stato delle gare, colonne e grafico del pannello, percorso, registro di 24 mesi) e **42** (foto della gara): scritti, provati a secco ed **eseguiti sul database vero il 9 dicembre**. Figma aggiornato per le voci 81–95 e quelle «come l'app» (le sei saltate, 59, 87, 93 nazionalità, 83 logo, 52 numerazione per lega e 95 contrasto delle fasce, sono state fatte il 9 dicembre sera; in Figma restano con il foglio solo le pagine di iscrizione C3 per il contatto di emergenza).

Da confermare (scelte prese costruendo):
- ~~**Due interruttori simili**~~: deciso il 9 dicembre sera, resta solo «Nuove gare».
- **Testi dei premi delle Tappe** (approvati il 9 dicembre sera, cinque cambiati: vedi in cima). Com'erano: Tappa 2 «Si applica da solo alla tua prossima iscrizione. Vale 12 mesi.» · 3 «Ti iscrivi alle gare un giorno prima degli altri.» · 5 «Se una gara è piena, nella lista d'attesa passi davanti agli altri.» · 6 «Annulli l'iscrizione gratis fino a 24 ore prima del via.» · 8 e 12/18 «Vale per una gara a tua scelta…» · 10 «Ti regaliamo una maglia PEAQ.» · 15 «…due giorni prima degli altri.» · 20 «Puoi scegliere un numero di pettorale da 51 a 100. Resta tuo per sempre.»
- **Scheda del club nel risultato**: «+N punti club» è il totale portato al club da quella gara (membri arrivati × 10).
- **Foto della gara**: le vedono solo gli iscritti a quella gara; il pettorale si tagga solo con il consenso alle foto (chi lo toglie dopo non conta più «con te»); gli atleti non vedono i pettorali taggati. Serve una riga nella Privacy (avvocato).
- **Logo del club**: lo carica il capitano (anche il vice per il database, ma la pagina Modifica è solo del capitano); un admin lo toglie dal pannello.
- **Pannello**: «Finita» 6 ore dopo il via o con i risultati pubblicati; «In arrivo» comprende «In corso»; «Importa risultati» porta alla pagina della gara.
- **Pulsanti principali** alti 64 px: crescono se il testo va su due righe. **Fascia del pettorale** come Figma, con un'altezza massima perché in Vetta e PEAQ non copra il numero (da guardare insieme).

## Prova generale della gara pilota (8 dicembre sera)

Prova a secco nel database (`docs/sql/prove/gara-pilota.sql`, 66 controlli: tutto come atteso) e prova dell'app e del pannello (`src/test/percorsi/garaPilota.test.tsx`). Il programma della giornata è stato copiato dal briefing nella gara vera (deciso da Giovanni).

Scelte applicate (da confermare):
- **Pettorale**: il campo accetta 4 cifre solo per dire «Scegli un numero da 101 a 999» invece di tagliare la quarta cifra.
- **La pilota si riconosce dal suo id** (come il regolamento): classifica con il testo «conta il tempo del tuo giro»; nella lobby testi della staffetta («Zona del cambio», «Sono con la mia squadra», «La staffetta parte alle 16:05») e griglie senza il rating del profilo, con la nota «tutti partono da 250, squadre sorteggiate al ritrovo».
- **Link della gara nell'email di conferma**: chi apre l'invito su WhatsApp e conferma l'email in un altro browser finisce la registrazione sulla gara.
- **CSV dello staff**: data di iscrizione in ora italiana; telefoni di sole cifre con uno spazio dopo il prefisso, così Excel non li trasforma in numeri.
- **Risultati da CSV**: «non partito», «NP» o «ritirato» scritti al posto del tempo valgono come esito (se manca la colonna «esito»); il modello ha la colonna «tempo»; l'anteprima mostra il tempo letto (solo a schermo).
- **Pubblicazione**: la domanda di conferma dice da dove parte il rating (Valle 150, Collina 250, Passo 350, o il profilo) e quanti iscritti restano senza esito.
- **Lista di controllo**: nuovo consiglio «Distanza, oppure anello e giri» (senza, i km non danno XP); non blocca.

Da decidere:
- ~~**Chi non si presenta alla pilota**~~: deciso il 9 dicembre sera (si toglie dalla gara prima dei risultati).
- ~~**Il 26° a gara piena**~~: deciso il 9 dicembre sera (va bene così).
- ~~**Fasce**~~: deciso il 9 dicembre sera (km a settimana nell'elenco e nel file).
- ~~**Dopo la pilota tutti in Collina**~~: superato il 9 dicembre sera dalla regola unica (ognuno parte dal suo rating).
- **Inviti**: se tutti si iscrivono con il link personale di una sola persona, alla pubblicazione quella persona riceve +100 XP per ognuno (le gare gratis si fermano a 3). Per la pilota conviene mandare il link della gara.
- ~~**Avviso dei risultati**~~: deciso il 9 dicembre, gli avvisi dentro l'app si vedono sempre.

## Da confermare: scelte già applicate nel codice

Queste cose oggi funzionano in un certo modo perché serviva una scelta per andare avanti. Se la scelta non va bene, si cambia.

- **Regole del punteggio.** Sono in funzione le regole versione 2 di Notion e della guida «Motore rating» (K 60 e 120 nelle prime 3 gare, almeno 5 classificati, pavimento, +5 di benvenuto; XP: prima gara +100, promozione +150, ritirato 30). I numeri sono in `docs/01-prodotto-e-regole.md` e nella tabella `game_rules`. Il tutorial diceva «+250 XP dopo la prima gara»: è stato corretto in «Dopo la prima gara sei già alla Tappa 2».
- **Chi salta la domanda sul passo parte da 250** (decisione del 18 novembre; prima il database dava 300).
- **Gara pilota: conta il tempo del giro** (staffetta del 31 gennaio, `docs/05`): i posti si ricavano dai tempi, come in ogni gara con i soli tempi. «Tutti da 250» è stato tolto il 9 dicembre sera (regola unica).
- **La gara pilota muove il rating** (piano del 27 novembre: «i risultati danno il primo rating»), anche se è una gara tra amici senza certificato.
- **Numeri di pettorale.** L'atleta sceglie un numero libero da 101 a 999 (30 novembre: tre cifre, stampate sui pettorali della gara pilota, tutti uguali). Un admin può dare qualsiasi numero libero da 1 a 9999 da Admin › Utenti. L'atleta non può cambiarlo da solo.
- **Chi può confermare una gara su invito**: chiunque abbia finito la registrazione, finché le conferme sono aperte e ci sono posti. «Su invito» oggi nasconde solo la gara a chi non ha fatto l'accesso.
- **Elenco di chi partecipa a una gara**: lo vedono solo gli admin; gli atleti vedono quanti posti sono presi e il proprio risultato.
- **Percorso delle gare da Komoot** (29 novembre): link di un giro Komoot nel modulo della gara; la mappa si carica solo dopo il tocco su «Mostra la mappa», perché Komoot è un altro sito con i suoi cookie (già scritto in Privacy e Cookie).
- **Cosa si vede di un altro atleta**: chi ha fatto l'accesso vede rating, posizione in città, gare, podi, km, andamento del rating e ultime gare con il piazzamento (come in Figma B9); mai i tempi, mai chi non è partito o è stato squalificato. Chi ha il profilo non pubblico o ha bloccato non mostra niente. La «Prossima gara» di Figma B9 non c'è, perché direbbe a tutti dove sarà una persona: da decidere.
- **Contatto di emergenza**: facoltativo; la conferma gratuita non lo chiede. Se c'è, servono nome e telefono insieme.
- **Nome e cognome**: facoltativi e visibili solo all'organizzazione. La regola scritta dice «obbligatori ma si possono nascondere».
- **Inviti finti, prima difesa**: niente inviti incrociati e niente invito a chi ha già finito una gara. I premi degli inviti non sono ancora automatici.
- **Elimina account**: i risultati restano senza nome; il pettorale torna libero subito (la bozza della privacy parla di un anno di blocco: allineare).
- **Prezzo e sport di una gara** si possono cambiare anche dopo la pubblicazione.
- **Inglese**: app e landing hanno già il cambio lingua. Descrizione e briefing di una gara e i testi legali sono solo in italiano.

## Da confermare: scelte applicate il 7 dicembre (pagine nuove)

Fatte per andare avanti costruendo le schermate di Figma che mancavano. Se una non va bene, si cambia.

- **Pagamento**: link esterno scritto sulla gara; l'iscrizione resta «da pagare» e tiene il posto finché un admin la segna pagata o «non arrivato». Nessuna scadenza automatica.
- **Tempi dei rimborsi**: Figma promette «entro 5 giorni lavorativi»; l'app dice solo che PEAQ rimborsa.
- **Contatto di emergenza**: obbligatorio nell'iscrizione completa (non nella conferma gratuita); l'app lo copia anche nei Dati personali, dove lo legge lo staff.
- **Classifica della gara**: dopo la pubblicazione chi ha fatto l'accesso vede chi è arrivato o si è ritirato, con posto e variazione di rating; mai tempi, mai non partiti o squalificati, mai chi ha il profilo non pubblico o ha bloccato. Cambia la scelta «l'elenco di chi partecipa lo vedono solo gli admin».
- **Griglie della lobby**: gli iscritti vedono gli altri iscritti (nome utente, pettorale, rating) a lobby aperta. Niente posizioni in griglia: sarebbero una regola nuova.
- **Chat della lobby**: 500 caratteri a messaggio, 5 messaggi al minuto; chi ha il profilo non pubblico non può scrivere; si fissano solo gli annunci dell'organizzatore, uno alla volta.
- **Segnalazioni**: Figma promette una risposta «entro 24 ore»; l'app dice solo che il team guarda ogni segnalazione.
- **«Non lo so»**: fasce di Figma (corsa: meno di 10, 10–25, 25–50, più di 50 km a settimana; bici: meno di 50, 50–150, 150–300, più di 300). Sono nelle regole versione 3.
- **Chiusura della registrazione** («Che la salita abbia inizio!»): messa in fondo, dopo le notifiche; Figma la mette prima del tutorial.
- **«Scarica i miei dati»**: scarica subito un file; Figma dice «via email entro 48 ore».
- **Aiuto**: Figma scrive `hello@peaqrace.com` e «entro 24 h»; l'app usa peaqrace@gmail.com e «entro 2 giorni lavorativi», come i Termini.
- **Interruttori nuovi delle notifiche** (sorpassi, amici iscritti, riepilogo del lunedì, novità): spenti in partenza; quelle notifiche non esistono ancora.
- **Club**: chiunque crea un club (Figma in due schermate dice «dalla Tappa 3»); punteggio sugli ultimi 6 mesi (una nota di Figma parla di stagioni) e per lo sport della scheda; un solo vice; nome unico in tutta Italia; la bacheca dei club aperti la legge chiunque abbia fatto l'accesso; chi è stato rimosso può rientrare subito in un club aperto; il link di invito fa entrare in qualsiasi club.
- **Pagina web pubblica del club**: mostra a tutti nome, città, sport, numero di membri, posizione e punteggio; niente nomi dei membri. Da aggiungere alla Privacy.
- **Privacy e Termini**: da aggiungere il link di pagamento esterno e il contatto di emergenza obbligatorio, prima della prima gara a pagamento.

## Da confermare: scelte applicate l'8 dicembre (Eventi e pannello)

- **«4 in lista d'attesa» visibile a tutti** nella pagina di una gara piena (è in Figma; è solo un numero).
- **Annullare l'iscrizione solo dal menu «…»** quando si è già iscritti (come in Figma); con il pagamento in attesa il pulsante resta anche in basso.
- **Giorni neri del calendario**: solo le gare con il posto confermato, non quelle in lista d'attesa o da pagare.
- **Ricerca delle gare**: solo per nome e luogo; niente filtri per distanza, periodo o tipo.
- **Risultati da CSV**: se il file ha i tempi e nessun posto, i posti si ricavano dai tempi, partenza per partenza (pari tempo, stesso posto); i tempi non si salvano. Serve per la gara pilota: da confermare come regola per le altre gare.
- **Messaggio agli iscritti**: va a chi ha un posto (anche chi deve ancora pagare o ha già un risultato), non alla lista d'attesa; 500 caratteri; solo dentro l'app; nessun limite di frequenza.
- **«Da sistemare» nel pannello**: avvisa per iscrizioni chiuse a meno di 30 giorni dal via, gara sotto il minimo a meno di 48 ore, risultati mancanti negli ultimi 90 giorni. I 30 e i 90 giorni sono una scelta per andare avanti.
- **Lista di controllo della gara**: è un aiuto, non blocca la pubblicazione (Figma dice che dovrebbe bloccarla).
- **Numeri da 1 a 100**: la nota «tenuto per…» è un promemoria per il team, non blocca l'assegnazione.

Non costruito perché manca una regola: «Chi partecipa» e amici iscritti, programma della giornata, «Aggiungi al calendario», sospensione di un account e modifica a mano del rating, reclami sui risultati, creazione e unione automatica delle partenze, contenuti (FAQ e regolamento) dal pannello, avviso e conteggio delle assenze, posizioni in griglia, pettorale consegnato e ritiri segnati sul posto, premi automatici degli inviti.

## Da confermare: scelte applicate l'8 dicembre sera (ultime schermate di Figma)

- **Uscite di club**: le creano capitano e vice; campi come Figma (cosa, quando entro 90 giorni, ritrovo, distanza e passo, sport, giro Komoot facoltativo); al massimo 10 in programma per club; si cambiano o si annullano solo prima dell'inizio; un'uscita annullata resta visibile con «Annullata». Tolti «Fissa in alto» e «Avvisa i membri» (le notifiche dei club non esistono). Chi partecipa lo vedono i membri, con le stesse regole di privacy dell'elenco dei membri.
- **«Prossima gara insieme»** in bacheca: la prima gara futura dello sport del club con almeno 2 membri iscritti; solo il numero, visibile anche a chi guarda un club aperto.
- **«Il mio club» nella classifica della gara**: ognuno tiene il posto della sua partenza (Figma li numera di seguito).
- **Codice sconto**: non si somma a un credito, vale lo sconto migliore (a parità il codice, così il credito resta; la gara gratis, se scelta, vince sempre). Si usa solo con un posto libero (non in lista d'attesa né nelle gare gratuite). Torna usabile se l'iscrizione si chiude con rimborso. Percentuale arrotondata al centesimo per eccesso. Nessun limite ai tentativi: usare codici lunghi.
- **Ricevuta**: «la manda il servizio del link di pagamento, PEAQ non manda ricevute» (Figma: «arriva via email»).
- **Giorno di gara**: «Pronto al via» negli ultimi 15 minuti prima della propria partenza, «Gara in corso» fino a 6 ore dopo il via; il tocco su «In griglia» non si salva. «Minimo raggiunto» senza «gara confermata» (niente controlla il minimo).
- **Condividi**: pettorale oppure una foto scelta dall'atleta, che resta nel telefono; un sito non può aprire direttamente le Storie di Instagram, quindi c'è la condivisione del telefono.
- **Profili social** nel briefing: instagram.com/peaqrace, tiktok.com/@peaqrace, strava.com/clubs/peaqrace (Strava: da verificare se club o profilo).
- **Tessera PEAQ**: si chiedono nome e cognome, data e luogo di nascita, codice fiscale (obbligatorio: chi non è italiano oggi non può chiederla), residenza, più due consensi mai già spuntati. L'ente non è nominato. Niente pagamento: un admin la segna «fatta» con il numero (scadenza tra un anno se non scritta) o «rifiutata» con il motivo. Tolte da Figma le promesse che l'app non mantiene («il costo si aggiunge alla prossima iscrizione», «te lo ricordiamo un mese prima», «entro 24 ore»). I dati della richiesta restano finché esiste l'account.
- **Certificati**: uno per sport (atletica, ciclismo); quelli già caricati senza sport valgono per l'atletica; la scadenza è obbligatoria.
- **Unità**: km o miglia, kg o libbre, salvate nel browser; registrazione, soglie e XP restano in km.

Non fatte: frecce ▲▼ della classifica dei club (manca lo storico delle posizioni); avviso nelle notifiche quando la tessera è pronta; richieste di tessera in «Da sistemare».

## Proposte dalla simulazione del rating (8 dicembre)

Dettagli e numeri in `docs/07-simulazione-rating.md`. Nessuna è applicata.

- **Partenze piccole**: unire le leghe vicine quando una ha meno di 5 iscritti (a 100 atleti una gara su tre oggi non muove il rating).
- **Vetta e PEAQ**: abbassare le soglie (600 e 700 al posto di 650 e 800) o accettare che PEAQ resti vuota per anni.
- **Chi si dichiara lento apposta** ci guadagna in podi e XP: togliere i +150 XP della promozione e dimezzare gli XP per punto di rating.
- **Margine di retrocessione** da 25 a 50 punti, per ridurre chi fa su e giù.
- **+5 di benvenuto** per 5 gare al posto di 10 (oggi il rating medio sale di circa 26 punti l'anno).
- **Tempo dichiarato**: bloccarlo dopo la prima gara corsa, anche se quella gara non ha mosso il rating.
- **Regole scritte diverse dal calcolo**: «prime 3» e «prime 10 gare» contano solo le gare che hanno mosso il rating; i +5 vanno solo a chi arriva; il podio dà XP anche sotto i 5 classificati.

## App: ancora da decidere

- Pettorale da riusare tra una gara e l'altra o nuovo a ogni cambio di lega (dipende dal materiale).
- A chi dare i numeri da 1 a 100 (amici e famiglia, futuri organizzatori nelle città, premi della Tappa 20).
- +50 XP per ogni mese di fila con una gara: non è nel calcolo; va definito con precisione.
- Tabelle di conversione tempo → rating e W/kg → rating: prima stima, da rivedere dopo le prime gare vere.
- Correzione di un risultato: ricalcolare solo quella gara (proposta) o anche le successive. Oggi si può solo annullare la pubblicazione dell'ultima gara.
- Certificato medico e tessera: per quali gare servono, e se una gara con rating è «competitiva» (domanda aperta con UISP).
- Tessera per chi non è italiano (senza codice fiscale) e quali dati servono davvero: dipende dall'ente.
- Gara annullata: le iscrizioni si chiudono e i pagamenti passano a «da rimborsare» (il rimborso lo fa un admin); gli iscritti non ricevono ancora un avviso.
- Minimo di partecipanti: il numero si salva, ma niente lo controlla.
- Due assenze senza avviso: lo stato «non partito» viene scritto, ma niente conta le assenze.
- Prima della prima gara a pagamento: quali documenti servono e quale fornitore per il link di pagamento.
- Segnalazioni: oggi non hanno un motivo e non sospendono nessuno (Apple chiede una risposta in tempi certi).
- Premi degli inviti: chi li assegna e con quale strumento, finché non sono automatici.
- Cambio di città «una volta ogni 6 mesi»: non è applicato.
- Nessun limite di frequenza su segui, blocca e segnala.
- Stima dei tempi (Luca).

## Decise l'8 dicembre (costruite l'8 dicembre sera)

Risposte di Giovanni alle 37 domande dell'8 dicembre. Tutte costruite (script 29, 30, 31) tranne l'avviso automatico di Stripe, che arriva quando c'è l'account. «Da costruire» resta scritto solo come storia.

- **Strava**: «peaqrace» è un club (strava.com/clubs/peaqrace).
- **Certificato e tessera**: per la pilota e le gare tra amici niente; per le gare con rating decide UISP: chiedere prima della Gravel Crit di marzo.
- **Tessera senza codice fiscale**: per ora solo con il codice fiscale; chi non ce l'ha scrive a peaqrace@gmail.com.
- **Regole di gioco, versione 4** (da costruire): leghe vicine unite quando una ha meno di 5 iscritti alla chiusura, con conferma dell'admin; XP per punto di rating dimezzati (1 per punto, massimo 50), +150 della promozione invariati; margine di retrocessione 50 punti; +5 di benvenuto per 5 gare; tempo dichiarato bloccato dopo la prima gara corsa. Soglie di Vetta e PEAQ invariate, da rivedere dopo 3 mesi di gare vere. Tabelle tempo → rating da rivedere dopo la pilota.
- **Testi delle regole allineati al calcolo**: «prime 3» e «prime 10» gare sono quelle che muovono il rating; i +5 solo a chi arriva; il podio dà XP anche sotto i 5 classificati.
- **+50 XP per mese di fila**: tolto dalla v1.
- **Minimo di partecipanti**: decide l'admin, avvisato in «Da sistemare»; l'annullamento automatico dopo la v1.
- **Gara annullata**: messaggio automatico dentro l'app a chi ha un posto (da costruire).
- **Due assenze senza avviso** in 6 mesi = una settimana senza iscrizioni; annullare, anche fuori tempo, non conta; avviso dopo la prima (da costruire).
- **Posizioni in griglia**: dentro ogni partenza, in ordine di rating (il più alto davanti); non nella pilota (da costruire).
- **«Chi partecipa»**: a chi ha fatto l'accesso, solo le persone che segue e i membri del suo club; mai chi ha il profilo non pubblico (da costruire).
- **«Prossima gara» nel profilo di un altro atleta**: sì, con un interruttore per nasconderla (da costruire).
- **Programma della giornata**: campo di testo libero nel modulo della gara (da costruire).
- **«Aggiungi al calendario»**: link a Google Calendar e file per il calendario dell'iPhone (da costruire).
- **Regolamento**: uno generale PEAQ, più un campo «Regole di questa gara» nel modulo (da costruire).
- **Correzione di un risultato**: si ricalcola solo quella gara; le successive restano, con una nota nel registro (da costruire).
- **Lista di controllo**: blocca la pubblicazione solo se mancano data, posti o partenze (da costruire).
- **Risultati da CSV**: con i soli tempi, i posti si ricavano dai tempi in tutte le gare (già così).
- **Ritiri sul posto**: pulsante «Ritirato» nel check-in per lo staff (da costruire).
- **Sospensione di un account**: dall'admin con il motivo; il sospeso non si iscrive, non scrive in chat, il profilo sparisce. Il rating non si cambia mai a mano (da costruire).
- **Segnalazioni**: con il motivo (offese, spam, profilo falso, altro); risposta promessa entro 48 ore (da costruire).
- **Limiti**: al massimo 50 «segui» e 20 segnalazioni al giorno (da costruire).
- **Premi degli inviti**: automatici alla pubblicazione dei risultati della prima gara dell'invitato: gara gratis (massimo 3 all'anno) e 100 XP a chi ha invitato (da costruire).
- **Elimina account**: il pettorale torna libero subito; correggere la privacy.
- **Pettorale fisico**: il numero resta per sempre; si stampa per ogni gara nel colore della lega di quel giorno.
- **Numeri da 1 a 100**: 1–50 ad amici, 51–100 premio della Tappa 20 (oggi la Tappa 20 dice «numero da 1 a 100»: da allineare).
- **Tessera PEAQ pronta**: avviso dentro l'app e richieste aperte in «Da sistemare» (da costruire).

- **Pagamenti**: Stripe (Payment Links). Più avanti «pagato» si segna da solo con l'avviso di Stripe al database (webhook).
- **Città e classifiche**: ognuno ha una città di casa, cambiabile al massimo ogni 6 mesi; compare anche, con il segno «ospite», nelle classifiche delle città dove ha corso negli ultimi 6 mesi. Il rating è uno solo: lo muove una gara in qualsiasi città (da costruire).
- **Nome e cognome**: facoltativi alla registrazione, obbligatori alla prima conferma o iscrizione a una gara; visibili solo all'organizzazione (da costruire).
- **Frecce ▲▼ della classifica dei club**: ogni lunedì si salva la classifica; le frecce mostrano il cambio rispetto al lunedì prima (da costruire).

### Scelte prese costruendole (da confermare)

- **Nome e cognome**: nel database il controllo è spento finché il sito vecchio è online; l'app nuova li chiede già. Servono anche per entrare in lista d'attesa.
- **Partenze unite**: la proposta compare a iscrizioni chiuse per partenze da 1 a 4 atleti; si unisce alla lega più vicina con una partenza, a parità quella sopra; prende l'orario della partenza in cui entra.
- **Correzione con gare dopo**: la lega segue il nuovo rating senza XP di promozione; le gare protette non cambiano.
- **Premio dell'invito**: una volta sola; annullare la pubblicazione non lo toglie; nessun avviso a chi invita (quella notifica non esiste ancora).
- **Assenze**: la settimana di pausa parte dal giorno della gara saltata; blocca anche lista d'attesa e posti offerti; cambiare lega di un posto che si ha resta permesso.
- **Gara annullata**: il messaggio va a chi aveva un posto (anche un'offerta valida), non a chi era solo in lista d'attesa.
- **Griglie**: 2 atleti per fila, come Figma; le posizioni contano anche chi ha il profilo nascosto.
- **«Chi partecipa»**: il filtro si chiama «Seguiti» (Figma: «Amici»).
- **Calendario**: durata fissa di 2 ore.
- **Ritirato**: solo per chi ha fatto il check-in; annullare il check-in toglie anche il ritiro.
- **Sospensione**: il sospeso non vede il motivo; le iscrizioni già prese restano; un admin non si può sospendere.
- **Limiti**: contati nelle ultime 24 ore; le segnalazioni di profili, lobby, club e post contano insieme.
- **Città**: il primo cambio dopo la registrazione è libero; «ospite» vale per sport; un admin può sempre cambiarla.
- **Frecce dei club**: confronto con la prima lettura della settimana (da lunedì); chi apre per primo vede «–».
- **Prossima gara**: solo posti confermati in gare future con data; interruttore acceso in partenza.
- **Privacy**: aggiornata (pettorale libero subito, classifiche da ospite, prossima gara) e fatta riaccettare a tutti (deciso l'8 dicembre: versione 2026-12-08).

## Decise il 2 dicembre (dopo il controllo)

- Consenso alle foto chiesto alla conferma della gara (casella mai già spuntata, la gara si conferma anche senza).
- Privacy, Termini e Cookie pubblicati prima del controllo dell'avvocato; l'accettazione si salva con data e versione, anche con Apple e Google; chi non li ha accettati vede una schermata prima di entrare nell'app.
- Niente segno «pilota» nel profilo; niente riga sui pettorali special edition nella guida.
- Sport aggiunto dopo: si chiede tempo o W/kg come alla registrazione.
- Classifica della città: si entra dopo una gara con rating; il profilo non pubblico non toglie dalla classifica (è l'interruttore «Mostrami nelle classifiche»).
- Montagna: chi non è ancora in classifica aspetta nella fascia della sua lega.
- Gare con data da definire dopo quelle con la data.
- Nazionalità tolta. CSV del giorno di gara in due file: pettorali (numero, nome utente, tempo dichiarato, lega) e completo solo per lo staff.
- Certificati: consenso esplicito al caricamento; cancellati 30 giorni dopo la scadenza o il rifiuto (dal pannello, Admin › Documenti › Da cancellare).
- Segnalazioni conservate 2 anni, senza nome se l'account viene eliminato.
- Caratteri serviti dall'app, niente Google Fonts.
- Interruttori «Risultati» e «Nuovi follower» valgono anche per le notifiche dentro l'app. *(Superata il 9 dicembre: dentro l'app gli avvisi si vedono sempre, gli interruttori valgono solo per il telefono.)*
- Una gara con risultati pubblicati non si ritira né si annulla.
- Titoli delle pagine in italiano e inglese.
- Crediti (gare gratis, sconti): scadono 12 mesi dopo averli ricevuti.
- Si parte solo con la propria lega (tranne nelle gare con una sola partenza).
- Invito valido solo per un account creato da meno di 7 giorni.

## Fuori dall'app ma con effetti sull'app

- Forma giuridica di PEAQ (associazione sportiva con sede a Padova affiliata a UISP è l'ipotesi più avanti) e ente sportivo.
- Logo finale (scelta con Betty in corso): i colori dell'app potrebbero cambiare.
- Ricerca sul marchio prima di rendere pubblico il nome.
