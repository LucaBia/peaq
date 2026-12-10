# App Store: scheda dell'app, privacy e note per la revisione (bozza)

Preparata il 9 dicembre 2026. È una **bozza da confermare**: i testi li decide Giovanni, le risposte sulla privacy vanno viste dall'avvocato, e misure e regole vanno ricontrollate in App Store Connect il giorno dell'invio (Apple le cambia spesso). La parte tecnica è in `docs/00-per-luca.md`, «App per l'App Store».

## Cosa serve prima di inviare

| Cosa | Chi | Stato |
|---|---|---|
| Account Apple Developer (99 € l'anno), intestato a chi organizza le gare | Giovanni | da fare, dopo la forma giuridica |
| App costruita con Capacitor, con push e lettura del QR | Luca | preparazione fatta, vedi `docs/00` |
| Account dimostrativo per chi fa la revisione, con una gara di prova visibile | Giovanni e Luca | da fare |
| Privacy e Termini visti dall'avvocato, con il token delle notifiche nominato | Giovanni | da fare |
| Icona 1024 × 1024 senza trasparenza e schermate | Betty | dopo il logo finale |
| Verifica con Apple del pagamento con link esterno | Luca | prima della prima gara a pagamento |

## Scheda dell'app

- **Nome** (massimo 30 caratteri): `PEAQ Race`
- **Sottotitolo** (massimo 30): `Gare di corsa e bici per lega` · inglese `Run and bike races by league`
- **Categoria**: Sport. Seconda categoria: Salute e fitness.
- **Parole chiave** (massimo 100 caratteri, separate da virgole): `corsa,bici,gare,running,ciclismo,classifica,rating,milano,padova,club,pettorale,gravel`
- **URL dell'informativa privacy**: `https://peaqrace.com/privacy` · **URL di assistenza**: una pagina con il contatto peaqrace@gmail.com.

**Descrizione (italiano)**

> PEAQ Race organizza gare brevi di corsa e bici in città, a Milano e Padova. Parti sempre con persone del tuo livello.
>
> • Un pettorale tuo per sempre: scegli il numero, resta tuo.
> • Un rating da 0 a 1000 per ogni sport: sale e scende in base a chi batti, non al tempo.
> • Sei leghe, da Valle a PEAQ: la tua lega decide con chi parti.
> • Le Tappe premiano chi partecipa: sconti, iscrizione anticipata, gare gratis.
> • Classifiche della tua città e dei club.
> • Il giorno della gara: lobby con briefing, griglie e chat, check-in con il QR.
>
> Serve avere 18 anni.

**Descrizione (inglese)**

> PEAQ Race runs short running and cycling races in the city, in Milan and Padua. You always start with people at your level.
>
> • A bib that is yours for good: pick your number and keep it.
> • A 0–1000 rating for each sport: it moves with who you beat, not with your time.
> • Six leagues, from Valle to PEAQ: your league decides who you start with.
> • Stages reward taking part: discounts, early registration, free races.
> • Rankings for your city and for clubs.
> • On race day: a lobby with briefing, start grids and chat, and QR check-in.
>
> You must be 18 or older.

**Schermate**: almeno 3, sul formato iPhone più grande che App Store Connect chiede quel giorno. Proposta, dalle schermate di Figma «App Finale»: Profilo con pettorale e rating; pagina di una gara; classifica della città (la montagna); lobby con le griglie; Tappe e premi. Niente persone riconoscibili senza consenso, niente testi finti.

## Etichette privacy (cosa raccoglie l'app)

Nessun tracciamento e nessuna pubblicità: l'app non usa strumenti di analisi né identificatori pubblicitari. Tutti i dati sono **collegati all'utente** e servono solo al **funzionamento dell'app**.

| Categoria di Apple | Cosa, nell'app |
|---|---|
| Informazioni di contatto | Email; nome e cognome (visibili solo all'organizzazione); telefono del contatto di emergenza |
| Salute e fitness | Tempo dichiarato sui 5 o 10 km, W/kg, km a settimana; risultati delle gare |
| Informazioni sensibili / salute | Certificato medico caricato dall'atleta (file e scadenza) |
| Contenuti dell'utente | Foto delle gare, messaggi della chat della lobby, post e logo del club, segnalazioni |
| Identificatori | Id dell'account; token del telefono per le notifiche push |
| Altri dati | Data di nascita, genere, città; per la tessera: luogo di nascita, codice fiscale, residenza |
| Acquisti | Stato del pagamento di un'iscrizione (nessun dato di carta: lo tiene il servizio di pagamento) |

Non raccolti: posizione, contatti della rubrica, cronologia di navigazione, dati di utilizzo a fini di analisi. Da confermare con l'avvocato come vanno classificati il certificato medico e il codice fiscale.

## Età e contenuti

- L'app è per chi ha **18 anni compiuti** (controllati alla registrazione): nel questionario sull'età rispondere di conseguenza.
- Contenuti scritti dagli utenti (chat, post, nomi dei club): dichiarare che ci sono, con filtro delle parole, segnalazione, blocco e contatto (regola 1.2).
- Niente gioco d'azzardo, niente concorsi a premi in denaro: i premi delle Tappe sono sconti e iscrizioni.

## Note per chi fa la revisione (da incollare in App Store Connect, in inglese)

> PEAQ Race is the app of a sports organiser that runs short running and cycling races in Milan and Padua. Athletes register, pick a permanent bib number, sign up for races and check in on race day with a QR code.
>
> Demo account: [email] / [password]. It is already registered and signed up for a test race, so the race lobby, start grids, chat and QR code are visible.
>
> Payments: race entry fees pay for a real-world service (taking part in an in-person race), so they are not in-app purchases (guideline 3.1.3(e)).
>
> User-generated content (lobby chat, club posts, club names): a word filter rejects offensive text before it is published; every message, post, club and profile has "Report" and "Block"; reports are reviewed within 48 hours; contact: peaqrace@gmail.com.
>
> Account deletion: Settings › Delete account, inside the app.
>
> Camera: used only by race staff to read an athlete's check-in QR code. Notifications: optional; the app works without them.

## Motivi di rifiuto più probabili, e come evitarli

1. **App che è solo un sito (4.2)**: devono funzionare almeno le notifiche push e la lettura del QR con la fotocamera.
2. **Account dimostrativo che non funziona (2.1)**: provarlo il giorno dell'invio; la gara di prova deve avere la lobby aperta.
3. **Accesso (4.8)**: con «Continua con Google» deve esserci «Accedi con Apple», che c'è.
4. **Pagamenti (3.1)**: nessun testo che inviti a pagare fuori dall'app per contenuti digitali; l'iscrizione è un servizio dal vivo.
5. **Permessi (5.1.1)**: chiedere fotocamera e notifiche solo quando servono, con un testo che spiega perché.
6. **Privacy (5.1.1)**: link all'informativa raggiungibile dall'app e dalla scheda; etichette fedeli a quello che l'app fa.

## Regole di Apple, punto per punto

Confrontata il 9 dicembre 2026 con le [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) (tra parentesi il numero della regola). Le regole 4.8, 5.1.1 e 5.6.1 sono state lette in riassunto: vanno rilette prima di inviare l'app.

| Tema | Oggi | Per l'App Store |
|---|---|---|
| Contratti con il database | Ogni scrittura passa da funzioni `security definer`; le tabelle danno ai client solo `select` | Si riusano uguali |
| Testi | `src/lib/app/i18n.tsx`, italiano e inglese, separati dalla landing | Si riusano |
| Accesso (4.8) | Email e password, Apple, Google | Con Google serve anche un accesso equivalente che rispetti la privacy: «Accedi con Apple» c'è già. Aggiungere gli URL di ritorno dell'app in Supabase |
| Elimina account (5.1.1(v)) | Impostazioni › Elimina account, con scarico dei dati | Richiesto: c'è |
| Contenuti degli utenti (1.2) | Segnala, blocca, nascondi; risposta entro 48 ore; sospensione dal pannello; contatto peaqrace@gmail.com | Richiesti filtro, segnalazione, blocco e contatto: ci sono. Il filtro (script 49) rifiuta chat, post, nome del club, uscite e nome utente con una parola dell'elenco; l'elenco si cambia dal pannello › Segnalazioni › Parole vietate. Ferma solo la parola intera scritta giusta: le varianti si aggiungono a mano |
| Pagamenti (3.1.3(e)) | Link esterno (Stripe Payment Links), «pagato» segnato da un admin | L'iscrizione a una gara dal vivo è un servizio fuori dall'app: niente acquisti in-app. La via più sicura è pagare dentro l'app (Apple Pay o carta); un link verso una pagina esterna va verificato con Apple. Collegare il webhook di Stripe |
| Involucro di un sito (4.2) | Sito in React | Un'app che è solo il sito in una vista web rischia il rifiuto: servono funzioni da app (notifiche, fotocamera per il QR, pagamento nativo) |
| Notifiche (4.5.4) | Solo dentro l'app; preferenze già salvate in `notification_preferences` | Push (APNs): l'app deve funzionare anche senza; quelle promozionali solo con un sì esplicito e un modo per spegnerle (gli interruttori ci sono già) |
| Check-in | QR mostrato dall'atleta; lo staff su iPhone cerca per nome o pettorale | Lettura del QR con la fotocamera, con il testo che spiega perché si chiede il permesso (5.1.1(ii)); funzionamento senza rete (richiesta di Giovanni) |
| Privacy (5.1.1(i), 2.3) | Informativa e Termini in `docs/legale/`, raggiungibili dall'app, ancora da far vedere all'avvocato | Link all'informativa anche in App Store Connect; etichette privacy compilate in modo fedele |
| Età (2.3.6) | 18 anni compiuti, controllati alla registrazione | Rispondere con sincerità al questionario sull'età; immagini e testi della scheda adatti a tutti (2.3.8) |
| Revisione (2.1) | — | Un account dimostrativo già registrato per chi fa la revisione, con una gara di prova visibile |
| «Vota PEAQ» (5.6.1) | Non c'è | Solo con la finestra di sistema di Apple, mai obbligatoria |
| Link | `/confirm?next=…` (email), `/club/…` (inviti), pagine delle gare | Link universali verso l'app |
