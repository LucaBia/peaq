-- PEAQ Race · blocco 56 · Accende le sfide tra atleti (decisione di Giovanni del 16 dicembre 2026: «accendi i vari
-- comandi, voglio che si veda già tutto»). Le sfide sono nel blocco 55, costruite spente.
-- Prova: docs/sql/prove/56-prova-a-secco.sql.
--
-- Cosa fa: peaq_challenges_on() risponde true invece di false. Da quel momento le funzioni delle sfide rispondono agli
-- atleti (crea, accetta, apri, check-in, ordine d'arrivo…) e my_challenge_status dice on: true. Più una riga nel registro
-- attività («system.challenges_switch», senza autore perché lo script si esegue dall'editor SQL). Nient'altro: nessuna
-- tabella, nessun dato degli atleti, nessun permesso; la funzione resta stable, security definer, chiusa all'app.
--
-- Chi vede le sfide: solo un'app con CHALLENGES_OPEN = true (src/lib/app/challenges.ts, acceso il 16 dicembre nel
-- branch Giometto). Il sito pubblicato oggi (main) non ha le pagine delle sfide: finché Luca non fa il merge e pubblica,
-- gli atleti non vedono niente. Chi chiamasse le funzioni a mano potrebbe già creare una sfida: la vedrebbe PEAQ nel
-- pannello (Sfide da approvare), come tutte.
--
-- Per SPEGNERLE in fretta, senza pubblicare niente (gli atleti non le vedono più; le sfide già create restano e il
-- pannello le mostra ancora), dall'editor SQL:
--   create or replace function public.peaq_challenges_on() returns boolean language sql stable security definer set search_path = public as $f$ select false $f$;
--   select public.log_activity('system.challenges_switch', null, null, jsonb_build_object('on', false));
--
-- Si può eseguire più volte: il risultato è sempre «accese» (con una riga in più nel registro). Tutto o niente.
begin;

create or replace function public.peaq_challenges_on()
returns boolean language sql stable security definer set search_path = public as $$ select true $$;

select public.log_activity('system.challenges_switch', null, null, jsonb_build_object('on', true));

commit;
