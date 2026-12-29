-- PEAQ Race · blocco 14 · percorso di una gara da Komoot (29 novembre 2026).
-- Una colonna nuova su events: route_url, il link di un giro Komoot. Nient'altro cambia; nessun dato toccato.
-- Regole:
--  · facoltativo (null = nessun percorso);
--  · solo link https di un giro Komoot: komoot.com o komoot.de, con o senza lingua (it-it/…), tour/<numero>,
--    più eventuali parametri (share_token per i giri condivisi con link). Massimo 500 caratteri;
--  · lo scrivono solo gli admin (le regole di events valgono già per tutte le colonne); chi vede la gara vede anche il link;
--  · il cambio finisce nel registro come «event.update» (trigger events_log del blocco 10).
begin;

alter table public.events
  add column route_url text check (route_url is null or (char_length(route_url) <= 500
    and route_url ~ '^https://(www\.)?komoot\.(com|de)/([a-z]{2}-[a-z]{2}/)?tour/[0-9]+([/?#].*)?$'));

commit;
