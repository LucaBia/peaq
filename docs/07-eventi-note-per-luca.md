# Eventi: note per Luca

Aggiornato al 29 novembre 2026. Riguarda la pagina Eventi dell'app (`/app/events`) e il dettaglio di una gara (`/app/events/:id`). Sostituisce la versione del 28 novembre, quando la gara pilota era scritta nel codice.

## Come funziona adesso

- Ogni gara, pilota compresa, è una riga di `events` con le sue partenze in `event_waves`. Si crea e si modifica dal pannello (`docs/12`).
- L'app legge solo le gare pubblicate. Una gara «su invito» la vede solo chi ha fatto l'accesso (`docs/sql/05`).
- La pagina di una gara si costruisce dai campi della riga: data o «Data da definire» (`date_tbd`), anello, distanza, giri, formato, partenze per lega, descrizione, punto di ritrovo, briefing, prezzo, posti.
- **Percorso da Komoot (29 novembre, `docs/sql/14`)**: colonna `route_url`, il link di un giro Komoot (solo `https://(www.)komoot.com|de/(xx-xx/)tour/<numero>`, controllato sia dal database sia da `src/lib/app/komoot.ts`). Nel modulo admin è il campo «Percorso (link Komoot)», sotto «Punto di ritrovo», con l'anteprima della mappa appena il link è giusto. Nella pagina della gara c'è la scheda «Percorso»: la mappa di Komoot (iframe `komoot.com/tour/<id>/embed?profile=1`, con `share_token` se il giro è condiviso con link) si carica **solo dopo il tocco su «Mostra la mappa»**, perché è un altro sito con i suoi cookie; «Apri in Komoot» apre il giro in una scheda nuova. Il giro deve essere pubblico o condiviso con link, altrimenti la mappa resta vuota. `route_url` non è ancora nei tipi generati: è aggiunta a mano in `EventRow` (`lib/app/events.ts`) e in `EventInput` (`lib/admin/extra.ts`) finché non si rigenerano.
- La conferma della presenza c'è per le gare con `signup_mode = 'choose_league'`: gratuite, ognuno sceglie la lega di partenza. Aperta o chiusa lo decide l'admin (`signup_open`). Le righe sono in `registrations`.
- Dopo la pubblicazione dei risultati la pagina mostra «Il tuo risultato» (`docs/13`).

## Cosa c'è nel codice

| File | Cosa fa |
|---|---|
| `src/lib/app/events.ts` | Tipo `AppEvent`, `toAppEvent` (riga → schermata), `eventsService` (elenco, dettaglio, `signup`, `confirm`, `cancel`, `myResult`, `myEventIds`), `isUpcoming`, `byRelevance`, `dateParts`. `sampleEvent()` è una gara di esempio per i telefoni della landing |
| `src/components/app/Events.tsx` | `EventsList` (filtro per sport, locandine, gare passate in fondo), `EventDetail` (biglietto, sezioni, scheda del risultato, barra della conferma) |
| `src/routes/_authenticated/app.events.tsx`, `app.events_.$eventId.tsx` | Le due pagine. Il dettaglio chiede sempre «il mio posto» (`event_signup`), perché un admin può aggiungere atleti a mano a qualsiasi gara |
| `src/routes/_authenticated/app.races.tsx` | «Le mie gare»: prossime = gare pubblicate in cui ho un posto; fatte = risultati pubblicati |

## Stati della conferma

| Stato dell'iscrizione | Cosa vede l'atleta |
|---|---|
| Nessuno, o annullata da lui | «Conferma la presenza» se le conferme sono aperte e ci sono posti; altrimenti un pulsante spento che dice perché («Conferme chiuse per ora», «Posti finiti») |
| `confirmed` | Card verde, «Cambia partenza» (se aperte) e «Annulla la presenza», che chiede conferma e avvisa quando non si può più rientrare |
| `checked_in` | Card verde «Check-in fatto» |
| `cancelled_by_admin` | Pulsante spento «Non sei più tra gli iscritti a questa gara» |
| `finished`, `dnf`, `dns` | Scheda «Il tuo risultato» |

## Limiti da sapere

- «Leggi il regolamento» apre il regolamento della gara pilota e compare sulle gare a eliminazione su invito: il regolamento non è ancora un campo della gara.
- Le tre frasi sulle partenze («corro ogni tanto…», tempi sui 5 km) compaiono solo nelle gare di corsa con scelta della lega e valgono per Valle, Collina e Passo.
- Tutorial, FAQ e landing parlano della gara pilota con testi fissi (compreso «Data da definire» nella landing): quando la data è decisa vanno ritoccati a mano.
- Descrizione e briefing sono un solo testo, quindi solo in italiano.
- La foto della gara pilota del prototipo (`event-pilot.jpg`) resta solo nell'esempio della landing; la gara vera usa la foto caricata dal pannello o, se manca, quella dello sport.
