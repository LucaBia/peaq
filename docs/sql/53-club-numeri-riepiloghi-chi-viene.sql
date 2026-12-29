-- PEAQ Race · blocco 53 · la pagina del club più viva: «I numeri del club», i riepiloghi delle gare in bacheca e
-- «Chi viene?» sulla prossima gara insieme (decisione di Giovanni del 10 dicembre 2026).
-- Prova: docs/sql/prove/53-prova-a-secco.sql.
-- SOLO LETTURA: tre funzioni nuove che leggono. Nessuna tabella o colonna nuova, nessun dato scritto, nessuna funzione
-- esistente toccata (club_next_race, peaq_club_scores, club_board, event_my_club e la pubblicazione dei risultati restano
-- come sono). Finché questo script non è eseguito l'app resta com'è: i tre riquadri non compaiono.
--
-- Cosa c'è, una funzione per cosa:
--  A. club_numbers(_club_id, _discipline): il riquadro «I numeri del club». La legge chi può aprire la pagina del club
--     (chi ha fatto l'accesso, club attivo: come club_detail); altrimenti null. Per lo sport della scheda (in un club
--     «corsa e bici» quello chiesto, altrimenti la corsa: come club_detail). Contano i membri di OGGI e gli ultimi 6 mesi
--     (lo stesso periodo del punteggio del club: «window_months» di peaq_club_rules, contato sulla data della gara):
--     · races     gare finite dai membri (risultati pubblicati con «arrivato»);
--     · km        km di quelle gare: quelli del risultato, altrimenti la distanza della gara (come athlete_stats, blocco
--                 13); una gara senza distanza non conta;
--     · podiums   1°, 2° e 3° posto nel proprio gruppo di partenza (position_wave, come li conta il profilo);
--     · rising    «In salita»: il membro con il maggiore aumento di rating negli ultimi 30 giorni (righe «gara» e
--                 «correzione» dello storico del rating), solo se l'aumento è positivo. Tra gli altri membri compare solo
--                 chi è visibile (athlete_visible, blocco 31: registrazione finita, profilo pubblico, nessun blocco con
--                 chi guarda, account non sospeso) e non ha spento «Mostrami nelle classifiche»: gli stessi due controlli
--                 di club_member_ranking (blocco 43), senza l'eccezione per capitano e vice. Chi guarda vede sempre sé
--                 stesso. null se non c'è nessuno.
--     I tre numeri sono somme senza nomi: contano anche i membri che chi guarda non può vedere.
--  B. club_race_recaps(_club_id, _discipline): i riepiloghi delle gare per la bacheca, CALCOLATI alla lettura (non sono
--     post, niente si salva). La legge chi legge la bacheca (i membri; tutti, se il club è aperto: come club_board);
--     altrimenti null. Una riga per ogni gara pubblicata degli ultimi 6 mesi, con la data, in cui almeno un membro di oggi
--     è arrivato, per gli sport del club (con _discipline solo quello); al massimo le ultime 10, la più recente prima:
--     · event_id, title, starts_at, discipline;
--     · finishers  quanti membri di oggi sono arrivati («N di noi»);
--     · podiums    quanti di loro sul podio del proprio gruppo di partenza;
--     · podium     nome utente e posto di chi è salito sul podio, solo chi è visibile a chi guarda (athlete_visible) più
--                  sempre sé stessi: la stessa regola di event_ranking (blocco 20). Mai tempi, mai ritirati, non partiti o
--                  squalificati, mai gli altri nomi;
--     · points     i punti portati al club da quella gara: gare finite × «finish_points», contate come in event_my_club
--                  (blocco 26, «+N punti club») e in peaq_club_scores: conta chi era nel club il giorno della gara, anche
--                  se poi è uscito. Può quindi essere diverso da «N di noi» × 10 (chi è entrato dopo la gara non porta punti).
--  C. club_next_race_members(_club_id): «Chi viene?». Solo per i membri del club; chi non è membro riceve null e continua
--     a vedere il solo numero di club_next_race, che non cambia. La gara è scelta con la stessa regola di club_next_race
--     (blocco 43): la prima gara futura pubblicata, con la data, dello sport del club, con almeno 2 membri iscritti che non
--     hanno spento «Mostra la mia prossima gara». Restituisce event_id, title, starts_at, discipline, members (lo stesso
--     numero di club_next_race), me_in, e:
--     · signup_open  true se chi guarda può iscriversi adesso: conferme o iscrizioni aperte e, per l'iscrizione completa,
--                    dentro la sua finestra (peaq_signup_opens / peaq_signup_closes, blocco 19). Serve solo a mostrare
--                    «Vengo anch'io», che apre la pagina della gara: qui nessuno viene iscritto;
--     · people       nome utente, pettorale e lega (quella del rating nello sport della gara) dei membri con un posto
--                    confermato o il check-in fatto (mai lista d'attesa né pagamento in sospeso: come athlete_next_race,
--                    blocco 31), che non hanno spento «Mostra la mia prossima gara» e sono visibili a chi guarda
--                    (athlete_visible: profilo pubblico, nessun blocco, non sospesi). Vale anche per la propria riga: è
--                    l'elenco come lo vedono gli altri membri. «members» può quindi essere più grande dell'elenco.
--
-- Compatibilità con il sito pubblicato (main): il sito di main non chiama nessuna di queste funzioni. Nessuna firma
-- cambia, nessun permesso esistente cambia. La gara pilota non è toccata: niente qui scrive.
-- Si può rieseguire (create or replace, permessi). Tutto o niente.
begin;

-- ══ A. «I numeri del club». null se chi chiama non ha fatto l'accesso o il club non è attivo.
create or replace function public.club_numbers(_club_id uuid, _discipline text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); k public.clubs%rowtype; sp text; mesi integer := (public.peaq_club_rules()->>'window_months')::int;
  n_gare integer; n_km numeric; n_podi integer; salita jsonb;
begin
  if uid is null then return null; end if;
  select * into k from public.clubs where id = _club_id and status = 'active';
  if k.id is null then return null; end if;
  sp := case when k.sport = 'both' then case when _discipline in ('run','bike') then _discipline else 'run' end else k.sport end;
  -- Gare finite, km e podi dei membri di oggi negli ultimi 6 mesi (sulla data della gara, come il punteggio del club).
  select count(*)::int, coalesce(sum(coalesce(rs.km, e.distance_m / 1000.0)), 0), (count(*) filter (where rs.position_wave between 1 and 3))::int
  into n_gare, n_km, n_podi
  from public.club_members m
  join public.results rs on rs.user_id = m.user_id and rs.state = 'published' and rs.status = 'finished' and rs.discipline = sp
  join public.events e on e.id = rs.event_id
  where m.club_id = k.id and e.starts_at > now() - make_interval(months => mesi);
  -- «In salita»: il maggiore aumento di rating negli ultimi 30 giorni, tra chi può comparire (come club_member_ranking).
  select jsonb_build_object('user_id', t.user_id, 'username', t.username, 'gain', t.gain) into salita
  from (
    select m.user_id, p.username, sum(h.rating_after - h.rating_before)::int as gain
    from public.club_members m
    join public.athlete_profiles p on p.user_id = m.user_id
    join public.rating_history h on h.user_id = m.user_id and h.discipline = sp and h.reason in ('race','correction')
      and h.created_at > now() - interval '30 days'
    where m.club_id = k.id
      and (m.user_id = uid
        or (public.athlete_visible(m.user_id) and coalesce((select s.show_in_rankings from public.athlete_settings s where s.user_id = m.user_id), true)))
    group by m.user_id, p.username
  ) t
  where t.gain > 0
  order by t.gain desc, t.username
  limit 1;
  return jsonb_build_object('discipline', sp, 'window_months', mesi, 'races', n_gare, 'km', round(n_km, 1), 'podiums', n_podi, 'rising', salita);
end $$;
revoke execute on function public.club_numbers(uuid, text) from public, anon;
grant execute on function public.club_numbers(uuid, text) to authenticated;

-- ══ B. I riepiloghi delle gare per la bacheca. null se chi chiama non può leggere la bacheca (come club_board: i membri;
-- tutti, se il club è aperto). Un elenco vuoto se non c'è ancora nessuna gara.
create or replace function public.club_race_recaps(_club_id uuid, _discipline text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); k public.clubs%rowtype; rules jsonb := public.peaq_club_rules(); punti integer; esito jsonb;
begin
  if uid is null then return null; end if;
  select * into k from public.clubs where id = _club_id and status = 'active';
  if k.id is null then return null; end if;
  if public.peaq_club_role(k.id, uid) is null and k.entry_mode <> 'open' then return null; end if;
  punti := (rules->>'finish_points')::int;
  with arrivi as (  -- i membri di oggi arrivati, negli sport che contano per il club
    select rs.event_id, rs.user_id, rs.position_wave
    from public.results rs
    join public.club_members m on m.club_id = k.id and m.user_id = rs.user_id
    where rs.state = 'published' and rs.status = 'finished' and k.sport in (rs.discipline, 'both')
      and (_discipline is null or _discipline not in ('run','bike') or rs.discipline = _discipline)
  ), gare as (  -- le ultime 10 gare degli ultimi 6 mesi con almeno un arrivato
    select e.id, e.title, e.starts_at, e.discipline, count(distinct a.user_id)::int as finishers,
      (count(distinct a.user_id) filter (where a.position_wave between 1 and 3))::int as podiums
    from arrivi a
    join public.events e on e.id = a.event_id
    where e.status = 'published' and not coalesce(e.date_tbd, false)
      and e.starts_at > now() - make_interval(months => (rules->>'window_months')::int)
    group by e.id
    order by e.starts_at desc, e.id
    limit 10
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'event_id', g.id, 'title', g.title, 'starts_at', g.starts_at, 'discipline', g.discipline,
      'finishers', g.finishers, 'podiums', g.podiums,
      -- Come «counted» di event_my_club (blocco 26): le gare finite da chi era nel club quel giorno.
      'points', punti * (select count(*)::int from public.results rs
        where rs.event_id = g.id and rs.status = 'finished' and rs.state = 'published' and k.sport in (rs.discipline, 'both')
          and (exists (select 1 from public.club_members x where x.club_id = k.id and x.user_id = rs.user_id and x.joined_at <= g.starts_at)
            or exists (select 1 from public.club_member_history hs where hs.club_id = k.id and hs.user_id = rs.user_id and hs.joined_at <= g.starts_at and g.starts_at < hs.left_at))),
      -- Chi è salito sul podio: solo chi è visibile a chi guarda, più sempre sé stessi (come event_ranking, blocco 20).
      'podium', coalesce((select jsonb_agg(jsonb_build_object('user_id', a.user_id, 'username', p.username, 'place', a.position_wave) order by a.position_wave, p.username)
        from arrivi a
        join public.athlete_profiles p on p.user_id = a.user_id
        where a.event_id = g.id and a.position_wave between 1 and 3 and (a.user_id = uid or public.athlete_visible(a.user_id))), '[]'::jsonb))
    order by g.starts_at desc, g.id), '[]'::jsonb)
  into esito
  from gare g;
  return esito;
end $$;
revoke execute on function public.club_race_recaps(uuid, text) from public, anon;
grant execute on function public.club_race_recaps(uuid, text) to authenticated;

-- ══ C. «Chi viene?» sulla prossima gara insieme: solo per i membri. null se chi chiama non è nel club, il club non è
-- attivo o nessuna gara futura ha 2 membri iscritti. La gara è scelta come in club_next_race (blocco 43), che non cambia.
create or replace function public.club_next_race_members(_club_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); k public.clubs%rowtype; g public.events%rowtype; gid uuid; quanti integer; sp text;
begin
  if uid is null then return null; end if;
  select * into k from public.clubs where id = _club_id and status = 'active';
  if k.id is null then return null; end if;
  if public.peaq_club_role(k.id, uid) is null then return null; end if;
  select ev.id, count(*)::int into gid, quanti
  from public.events ev
  join public.registrations r on r.event_id = ev.id and r.status in ('pending_payment','confirmed','checked_in')
  join public.club_members m on m.club_id = k.id and m.user_id = r.user_id
  where ev.status = 'published' and not coalesce(ev.date_tbd, false) and ev.starts_at > now()
    and (k.sport = 'both' or ev.discipline in (k.sport, 'both'))
    and coalesce((select s.show_next_race from public.athlete_settings s where s.user_id = r.user_id), true)
  group by ev.id
  having count(*) >= 2
  order by ev.starts_at, ev.id
  limit 1;
  if gid is null then return null; end if;
  select * into g from public.events ev where ev.id = gid;
  -- La lega del pettorale: quella del rating nello sport della gara (per una gara «corsa e bici», lo sport del club).
  sp := case when g.discipline in ('run','bike') then g.discipline when k.sport in ('run','bike') then k.sport else 'run' end;
  return jsonb_build_object(
    'event_id', g.id, 'title', g.title, 'starts_at', g.starts_at, 'discipline', g.discipline, 'members', quanti,
    'me_in', exists (select 1 from public.registrations r where r.event_id = g.id and r.user_id = uid and r.status in ('pending_payment','confirmed','checked_in')),
    'signup_open', coalesce(g.signup_open and g.signup_mode <> 'none'
      and (g.signup_mode <> 'register' or (public.peaq_signup_opens(g, uid) <= now() and now() < public.peaq_signup_closes(g))), false),
    'people', coalesce((select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'username', p.username, 'bib', p.bib_number,
        'league', coalesce(a.league, r.league_snapshot), 'is_me', r.user_id = uid) order by (r.user_id = uid) desc, p.username)
      from public.registrations r
      join public.club_members m on m.club_id = k.id and m.user_id = r.user_id
      join public.athlete_profiles p on p.user_id = r.user_id
      left join public.athlete_ratings a on a.user_id = r.user_id and a.discipline = sp
      where r.event_id = g.id and r.status in ('confirmed','checked_in')
        and coalesce((select s.show_next_race from public.athlete_settings s where s.user_id = r.user_id), true)
        and public.athlete_visible(r.user_id)), '[]'::jsonb));
end $$;
revoke execute on function public.club_next_race_members(uuid) from public, anon;
grant execute on function public.club_next_race_members(uuid) to authenticated;

commit;
