# PEAQ Race · Note per l'avvocato

Aggiornata al 16 dicembre 2026 · Giovanni Paolo Ometto

Gentile Avvocato, le mando le bozze di tre documenti per PEAQ Race, un'app (oggi sito web, poi app per iPhone) di gare brevi di corsa e di bici in città, a partire da Milano e Padova. I testi sono scritti sulla base di come funziona davvero l'app e sono già pubblicati dal 2 dicembre, perché servivano prima degli inviti alla prima gara: le chiedo di correggerli e di completare le parti che richiedono una valutazione legale. Le domande sono segnate nel testo con «⚖️» e riassunte qui sotto.

## I documenti

1. **Informativa sulla privacy** (`01-informativa-privacy`)
2. **Termini di servizio**, con il Regolamento delle gare, la Dichiarazione dell'atleta e il Regolamento delle sfide (`02-termini-di-servizio`)
3. **Cookie policy** (`03-cookie-policy`)

Saranno pubblicati su peaqrace.com (pagine `/privacy`, `/termini` e `/cookie`) e nell'app, in italiano; la traduzione inglese verrà dopo (fa fede l'italiano). Servono anche per l'App Store e per l'accesso con Google e Apple. Contatto indicato nei testi: peaqrace@gmail.com.

## PEAQ in breve

- Ogni atleta ha un **pettorale** con un numero personale e permanente, un **rating** da 0 a 1000 per sport che sale o scende in base agli avversari battuti, una **lega** che dipende dal rating (Valle, Collina, Passo, Cresta, Vetta, PEAQ) e una **Tappa** che sale con la partecipazione e sblocca premi (sconti, gare gratis, iscrizione anticipata).
- Si parte divisi per lega, ognuno con la propria. Ci sono classifiche per città, profili da seguire, segnalazioni e blocchi, inviti con premi, chat della gara e club.
- **Sfide tra atleti** (dicembre 2026): un atleta crea una corsa nel posto e all'ora che sceglie e invita chi vuole. PEAQ approva ogni sfida guardandone la descrizione (posto pubblico, di giorno, percorso misurato, testi), ma il giorno della sfida non è presente: check-in e ordine d'arrivo li fa chi l'ha creata. Nelle sfide «con rating» il rating si muove la metà di una gara. Regole nell'allegato C dei Termini.
- Età minima 18 anni. Oggi le gare sono gratuite; dalla primavera a pagamento (ipotesi 15–20 €) tramite un fornitore esterno.
- La prima gara («gara pilota») è una staffetta tra 25 invitati a Padova, domenica 31 gennaio 2027, senza certificato né tessera.

## Situazione attuale

- **PEAQ non è ancora una società né un'associazione.** Il titolare del trattamento e la controparte dei contratti oggi sono io come persona fisica. L'ipotesi più avanzata è un'associazione sportiva dilettantistica con sede a Padova, affiliata a UISP; ne sto parlando con il commercialista.
- **Ente sportivo:** in contatto con UISP Padova e Milano, CSI e AICS. UISP ha indicato che il rating che sale o scende potrebbe rendere le gare «competitive», con obbligo di certificato agonistico.
- **Fornitori tecnici:** Supabase (database, account, file; server in Irlanda), Cloudflare (sito), Resend (email), Apple e Google (accesso), Komoot (mappa del percorso, caricata solo su richiesta), poi un fornitore di pagamenti e uno per le notifiche push. I caratteri del sito sono serviti da noi.
- **Nessuno strumento di statistica o pubblicità** sul sito.

## Domande principali

1. **Titolare e ente.** Cosa scrivere finché PEAQ non è un ente? Come gestire il passaggio all'associazione? Serve pubblicare un indirizzo fisico?
2. **Certificati medici (dati sanitari).** Base giuridica (consenso esplicito o obbligo di legge), conservare il file o solo scadenza ed esito del controllo, chi può vederli, serve una valutazione d'impatto (DPIA) o un DPO?
3. **Gare competitive o no.** Le gare con rating sono «agonistiche»? Che certificato serve? Le gare «amichevoli» senza certificato sono possibili?
4. **Responsabilità e assicurazione.** Clausola di responsabilità, valore della dichiarazione dell'atleta, polizza evento per i non tesserati, responsabilità per le uscite organizzate dai club.
5. **Diritto di recesso.** Confermare l'esclusione per l'iscrizione a gare in data specifica (art. 59, lett. n, Codice del consumo).
6. **Pagamenti.** Una persona fisica può incassare le quote? IVA? Crediti e gare gratis come premi: hanno implicazioni fiscali o di concorsi a premio?
7. **Profilo pubblico.** Va bene che il profilo (nome utente, rating, gare) sia pubblico per impostazione predefinita, con la possibilità di nasconderlo? Nome e cognome li vede solo l'organizzazione.
8. **Foto e video delle gare.** Consenso o legittimo interesse? Pubblicazione sui social?
9. **Rating automatico.** Confermare che non è una decisione automatizzata ai sensi dell'art. 22 GDPR.
10. **Contenuti degli utenti.** Chat, club e segnalazioni: obblighi (anche Digital Services Act) e tempi di risposta (Apple richiede una risposta entro 24 ore).
11. **Tempi di conservazione.** Verificare le durate proposte, compresi i risultati anonimizzati conservati nelle classifiche storiche.
12. **Trasferimenti extra UE.** Verificare fornitori e accordi (DPA, Data Privacy Framework).
13. **Marchio.** È in corso la ricerca di anteriorità su «PEAQ Race» (classi 9 e 41); esiste un marchio PEAQ di un'altra azienda per bevande.
14. **Sfide tra atleti.** Chi risponde se qualcuno si fa male in una sfida approvata da PEAQ? L'approvazione rende PEAQ organizzatore? Servono una dichiarazione dell'atleta, un'assicurazione, un certificato medico per le sfide con rating? Va bene che nella sfida i partecipanti si vedano anche con il profilo non pubblico?

Resto a disposizione per spiegare in dettaglio come funziona l'app.

Giovanni Paolo Ometto · peaqrace@gmail.com

---

## Nota tecnica (per chi aggiorna i testi)

Le pagine del sito leggono direttamente i file `01`, `02` e `03` di questa cartella. Per pubblicare il testo definitivo: sostituire il contenuto dei tre file tenendo la stessa forma (titoli con `#`, elenchi, tabelle) e cambiare `LEGAL_VERSION` in `src/lib/app/legalVersion.ts`, così tutti riaccettano la versione nuova. Le righe che iniziano con `> ⚖️` o `> **BOZZA` non compaiono mai sul sito.
