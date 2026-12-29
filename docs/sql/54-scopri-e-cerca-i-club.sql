-- PEAQ Race · blocco 54 · «Scopri i club» e la ricerca dei club per nome, per la scheda «Club» della barra in basso
-- (decisione di Giovanni del 10 dicembre 2026).
-- Prova: docs/sql/prove/54-prova-a-secco.sql.
-- SOLO LETTURA: una funzione nuova che legge. Nessuna tabella o colonna nuova, nessun dato scritto, nessuna funzione
-- esistente toccata (club_ranking, peaq_club_scores, club_detail, my_club e peaq_text_fold restano come sono). Finché
-- questo script non è eseguito l'app resta com'è: «Scopri i club» usa l'elenco di sempre (club_ranking), senza copertina
-- e descrizione, e il campo di ricerca non compare.
--
-- Cosa c'è:
--  discover_clubs(_discipline, _city_id, _query): un elenco di club (jsonb), in due modi.
--   A. Senza testo da cercare (_query vuoto o di soli spazi): i club di una città per uno sport, cioè lo stesso elenco di
--      club_ranking (blocco 22) con in più quello che serve alle schede grandi: città, descrizione e copertina (blocco 52).
--      Stesso ordine (prima quelli in classifica, poi gli altri per numero di membri e nome), stesso massimo di 200.
--   B. Con un testo di almeno 2 caratteri: i club di TUTTE le città e di tutti gli sport il cui nome contiene quel testo,
--      al massimo 30. Il confronto non distingue maiuscole e accenti (peaq_text_fold, blocco 49: «BÈTA» trova «Beta»);
--      «%», «_» e «\» scritti nella ricerca valgono come caratteri normali, non come jolly; gli spazi in più si tolgono e
--      il testo si ferma a 40 caratteri (il nome più lungo di un club). Con un solo carattere l'elenco è vuoto.
--      Ordine: prima i club della città indicata (_city_id: la città di chi cerca), poi quelli il cui nome comincia con
--      il testo, poi per nome. Posizione e punteggio sono quelli del club nella classifica della SUA città, per il suo
--      sport (per un club «corsa e bici» lo sport chiesto: come club_detail).
--   Ogni club: club_id, name, slug, color, sport, entry_mode, city_id, city, description, cover_path, discipline (lo
--   sport della classifica guardata), members, score, rank (vuoti sotto il minimo di membri), mine (è il mio club),
--   requested (ho una richiesta in attesa).
--
-- Chi vede cosa: gli stessi filtri di club_ranking (blocco 22) e di peaq_club_scores (blocco 43), che non cambiano:
--   · solo chi ha fatto l'accesso (senza accesso la risposta è null; per «anon» la funzione non è chiamabile);
--   · solo i club attivi (mai quelli sospesi o chiusi);
--   · mai i club che chi guarda ha nascosto («Nascondi questo club», tabella content_hides);
--   · i club «solo su invito» ci sono, come in club_ranking: l'app mostra l'etichetta e nessun pulsante, e join_club
--     continua a rifiutare chi non ha il link;
--   · uno sport che non è «run» o «bike» dà un elenco vuoto.
--   Mai nomi di persone, mai il link di invito, mai il gruppo WhatsApp: solo quello che la pagina web pubblica del club
--   mostra già a tutti (blocco 52), più «mine» e «requested» di chi guarda.
--
-- Costo: nella ricerca la posizione si calcola con peaq_club_scores per ognuno dei club trovati (al massimo 30); con i
-- club di oggi è trascurabile. Se un giorno i club saranno migliaia, la posizione nella ricerca si può togliere.
--
-- Compatibilità con il sito pubblicato (main): il sito di main non chiama questa funzione. Nessuna firma cambia, nessun
-- permesso esistente cambia. La gara pilota non è toccata: niente qui scrive.
-- Si può rieseguire (create or replace, permessi). Tutto o niente.
begin;

create or replace function public.discover_clubs(_discipline text, _city_id text, _query text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid();
  sp text := case when _discipline in ('run','bike') then _discipline end;
  -- Il testo cercato: minuscole senza accenti, senza spazi intorno, uno spazio solo tra le parole.
  cerca text := regexp_replace(btrim(public.peaq_text_fold(_query)), '\s+', ' ', 'g');
  modello text; esito jsonb;
begin
  if uid is null then return null; end if;
  if sp is null then return '[]'::jsonb; end if;

  -- ══ A. I club di una città per uno sport: come club_ranking, con città, descrizione e copertina.
  if cerca = '' then
    select coalesce(jsonb_agg(to_jsonb(t) - 'n' order by t.n), '[]'::jsonb) into esito
    from (
      select c.id as club_id, c.name, c.slug, c.color, c.sport, c.entry_mode, c.city_id, ci.name as city, c.description, c.cover_path,
        sp as discipline, s.members, s.score, s.rank,
        exists (select 1 from public.club_members m where m.club_id = c.id and m.user_id = uid) as mine,
        exists (select 1 from public.club_join_requests jr where jr.club_id = c.id and jr.user_id = uid and jr.status = 'pending') as requested,
        row_number() over (order by s.rank nulls last, s.members desc, c.name) as n
      from public.peaq_club_scores(sp, _city_id) s
      join public.clubs c on c.id = s.club_id
      left join public.cities ci on ci.id = c.city_id
      where not exists (select 1 from public.content_hides h where h.user_id = uid and h.target_type = 'club' and h.target_id = c.id)
      order by n
      limit 200
    ) t;
    return esito;
  end if;

  -- ══ B. La ricerca per nome, in tutte le città. Serve un testo di almeno 2 caratteri.
  if char_length(cerca) < 2 then return '[]'::jsonb; end if;
  cerca := left(cerca, 40);
  -- «\», «%» e «_» scritti da chi cerca sono caratteri normali.
  modello := replace(replace(replace(cerca, '\', '\\'), '%', '\%'), '_', '\_');
  select coalesce(jsonb_agg(to_jsonb(t) - 'n' order by t.n), '[]'::jsonb) into esito
  from (
    select f.id as club_id, f.name, f.slug, f.color, f.sport, f.entry_mode, f.city_id, ci.name as city, f.description, f.cover_path,
      f.d as discipline,
      coalesce(s.members, (select count(*)::int from public.club_members m where m.club_id = f.id)) as members, s.score, s.rank,
      exists (select 1 from public.club_members m where m.club_id = f.id and m.user_id = uid) as mine,
      exists (select 1 from public.club_join_requests jr where jr.club_id = f.id and jr.user_id = uid and jr.status = 'pending') as requested,
      f.n
    from (
      select c.id, c.name, c.slug, c.color, c.sport, c.entry_mode, c.city_id, c.description, c.cover_path,
        -- Lo sport della classifica da guardare: quello del club; per un club «corsa e bici» quello chiesto.
        case when c.sport = 'both' then sp else c.sport end as d,
        row_number() over (order by (c.city_id is not distinct from _city_id) desc,
          (public.peaq_text_fold(c.name) like modello || '%' escape '\') desc, public.peaq_text_fold(c.name), c.id) as n
      from public.clubs c
      where c.status = 'active'
        and public.peaq_text_fold(c.name) like '%' || modello || '%' escape '\'
        and not exists (select 1 from public.content_hides h where h.user_id = uid and h.target_type = 'club' and h.target_id = c.id)
      order by n
      limit 30
    ) f
    left join public.cities ci on ci.id = f.city_id
    -- Membri, punteggio e posizione nella classifica della città del club (gli stessi numeri di club_ranking).
    left join lateral (select x.members, x.score, x.rank from public.peaq_club_scores(f.d, f.city_id) x where x.club_id = f.id) s on true
  ) t;
  return esito;
end $$;
revoke execute on function public.discover_clubs(text, text, text) from public, anon;
grant execute on function public.discover_clubs(text, text, text) to authenticated;

commit;
