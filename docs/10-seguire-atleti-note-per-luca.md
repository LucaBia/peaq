# Seguire altri atleti, ricerca e profili: note per Luca

> **Aggiornamento 28 novembre:** tabelle e funzioni sono state create sul database (`docs/sql/02`) e `socialService` le chiama già. `SOCIAL_OPEN` è `true` dal 28 novembre sera (segui, blocca e segnala provati solo a secco, con un atleta solo sul database). Vedi `docs/11`.

Aggiornato al 28 novembre 2026. Riguarda Follower e Seguiti (Figma B6), la ricerca atleti e il profilo degli altri atleti (Figma B9) con «Segnala o blocca».

## Stato (29 novembre)

**Acceso dal 28 novembre** (`SOCIAL_OPEN = true` in `src/lib/app/social.ts`). Tabelle e funzioni sono nel database (`docs/sql/02`, `04`, `07`, `12`) e `socialService` le chiama. Provato dal vivo solo in lettura con un atleta; segui, blocca, segnala e notifica sono passati dalle prove a secco. La sezione «Cosa serve dal database» qui sotto è la proposta di partenza: quello che esiste davvero è negli script.

**Profilo di un altro atleta (29 novembre, terza versione: semplice e con le statistiche).** La pagina è in un file suo, `src/components/app/AthleteProfile.tsx`. Parte da Figma B9 ma è composta in modo diverso dal proprio Profilo, come una pagina pubblica: una fascia bassa nel colore della lega con l'etichetta «lega · sport», il numero di pettorale su un riquadro al centro, nome, città, sport, «Ti segue», i tre numeri in colonna e sotto il pulsante «Segui» a tutta larghezza (staccato dalla fascia colorata). Poi le schede: il rating, l'unica scheda colorata (una tinta leggera della lega, sempre con testo nero: lega, punti alla lega dopo, variazione nell'ultima gara, posizione nella classifica della città, confronto con il rating di chi guarda); **Statistiche** (le stesse sei voci di «I miei numeri», ognuna in un riquadro con la sua icona: gare, podi, km in gara, piazzamento medio, rating massimo, gara migliore; chi non ha gare ha un solo riquadro «Ancora nessuna gara»); il grafico del rating (ultime 10 gare); le **ultime gare** (5, con il piazzamento in un tondo, nero per il podio, e la variazione del rating); la Tappa (senza XP, come in Figma) con «Su PEAQ da …». I dati in più arrivano da una funzione nuova del database, `athlete_stats` (`docs/sql/13-statistiche-atleta.sql`), letta con una richiesta a parte (`statsService.athlete` in `src/lib/app/stats.ts`): la pagina si apre subito e le statistiche compaiono appena arrivano. Mai i tempi di gara, mai chi non è partito o è stato squalificato. Il grafico e le sei caselle sono gli stessi componenti di «I miei numeri» (`RatingChart` e `useStatCells` in `Stats.tsx`). **Non c'è la «Prossima gara» di Figma B9**: oggi l'elenco di chi partecipa a una gara lo vedono solo gli admin (vedi `docs/06`). La montagna, il pettorale che si gira e i pallini della seconda versione sono stati tolti.

## Cosa c'è nel codice

| File | Cosa fa |
|---|---|
| `src/lib/app/social.ts` | `SOCIAL_OPEN`, tipi `AthleteRow` e `AthletePublic`, `socialService` che chiama le funzioni del database |
| `src/components/app/Athletes.tsx` | `AthletesScreen` (Follower / Seguiti con la ricerca), `Counters`, `AthleteLink` |
| `src/components/app/AthleteProfile.tsx` | `AthleteScreen` (profilo di un altro atleta: rating, statistiche, grafico, ultime gare, Segui, Segnala o blocca) |
| `src/lib/app/stats.ts` | oltre ai propri numeri, `statsService.athlete` e `toAthleteStats`: le statistiche pubbliche di un altro atleta |
| `src/routes/_authenticated/app.athletes.tsx` | `/app/athletes?tab=followers` oppure `following` |
| `src/routes/_authenticated/app.athletes_.$userId.tsx` | `/app/athletes/:userId` |
| `Profile.tsx`, `app.index.tsx` | Contatori Gare / Follower / Seguiti sotto il pettorale; diventano collegamenti quando è acceso |
| `Rankings.tsx`, `RankingsMountain.tsx` | I nomi aprono il profilo dell'atleta, quando è acceso |
| `src/lib/app/i18n.tsx` | Testi: blocco `soc`, italiano e inglese |

## Cosa serve dal database

Proposta, nello stile delle funzioni che ci sono già (tabelle in sola lettura, scritture solo da funzioni `security definer`):

```sql
create table public.follows (
  follower_id uuid not null references public.athlete_profiles(user_id) on delete cascade,
  followed_id uuid not null references public.athlete_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);
create index follows_followed_idx on public.follows (followed_id);

create table public.athlete_blocks (
  blocker_id uuid not null references public.athlete_profiles(user_id) on delete cascade,
  blocked_id uuid not null references public.athlete_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

create table public.athlete_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid(),
  reported_id uuid not null references public.athlete_profiles(user_id) on delete cascade,
  status text not null default 'open' check (status in ('open','reviewed','dismissed')),
  created_at timestamptz not null default now()
);
-- RLS attiva su tutte e tre, nessuna policy per i client: si passa solo dalle funzioni.
```

Funzioni che `socialService` si aspetta (nomi liberi, basta collegarli):

| Funzione | Restituisce |
|---|---|
| `follow_athlete(_user_id)`, `unfollow_athlete(_user_id)` | niente; rifiuta se uno dei due ha bloccato l'altro |
| `follow_counts(_user_id)` | `followers`, `following` |
| `list_followers(_user_id)`, `list_following(_user_id)` | righe atleta (vedi sotto) |
| `search_athletes(_q)` | righe atleta il cui nome utente contiene `_q`, massimo 20 |
| `athlete_public(_user_id)` | riga atleta + rating per sport, Tappa, XP, gare finite, numero di follower e seguiti |
| `report_athlete(_user_id)`, `block_athlete(_user_id)` | niente; il blocco toglie anche i due «segui» |

Una **riga atleta** contiene solo dati pubblici per regola di prodotto: `user_id`, `username`, `bib_number`, lega (dello sport principale), `discipline`, nome della città, e `following` (se chi chiama lo segue). Mai email, data di nascita, genere, documenti.

Tutte le funzioni di lettura devono escludere chi non ha finito la registrazione e chi ha bloccato o è stato bloccato da chi chiama.

## Da decidere con Giovanni

- **Nome e cognome**: la regola dice «pubblici di partenza, con un interruttore per nasconderli». Oggi si raccolgono in Dati personali, sono facoltativi e li vede solo l'organizzazione (`docs/06`).
- **Segnalazioni**: si vedono in Admin › Segnalazioni, senza motivo scritto e senza sospensione. Resta da decidere in quanto tempo si risponde (Apple lo chiede).
- **Notifiche**: quella di chi inizia a seguirti c'è (una per persona); mancano i sorpassi «solo da chi segui».

## Non ancora fatto

Rispetto a Figma mancano, perché servono altri dati: «+22 nell'ultima gara», «Prossima gara · ci siete tutti e due», «Le sue ultime gare», la riga del club, il filtro «Seguiti» nelle Classifiche.
