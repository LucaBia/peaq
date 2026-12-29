-- PEAQ Race · blocco 33 · lavori automatici con pg_cron (8 dicembre 2026). Prima queste cose succedevano solo quando
-- qualcuno apriva l'app o il pannello; ora il database le fa da solo, a orari fissi.
--
--  1. Lista d'attesa, ogni 15 minuti: le offerte scadute (12 ore senza risposta) si chiudono e il posto passa al
--     successivo, con il suo avviso nell'app. È la stessa funzione di prima (peaq_waitlist_offer, blocco 19), che finora
--     partiva solo alla prima azione sulla gara.
--  2. Classifica dei club, ogni lunedì all'inizio della giornata (domenica 23:05 UTC = lunedì 00:05 in inverno e 01:05
--     in estate, ora di Roma): si salva la classifica della settimana per l'Italia e per ogni città con club attivi,
--     corsa e bici, come faceva la prima lettura del lunedì (save_club_week, blocco 31: resta, e non salva due volte).
--  3. Conservazione, ogni notte alle 02:30 UTC: si cancellano le segnalazioni (di atleti e di contenuti) e le
--     sospensioni già tolte di più di 2 anni, come dice la Privacy («Segnalazioni e provvedimenti: 2 anni»).
--     Le sospensioni in corso non si toccano mai.
--
-- Restano a mano, dal pannello: i certificati da cancellare (sono file: Supabase li cancella solo dallo Storage, non dal
-- database; «Da sistemare» li conta già) e i pagamenti «da pagare» (nessuna scadenza automatica, decisione del 7 dicembre).
-- Ogni lavoro che cambia qualcosa lo scrive nel registro attività (senza autore: è il sistema).
-- Si rieseguono senza danni: i tre lavori vengono riprogrammati con lo stesso nome.
begin;

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

-- ── 1. Lista d'attesa. Quante gare avevano offerte scadute.
create or replace function public.peaq_cron_waitlist()
returns integer language plpgsql security definer set search_path = public as $$
declare ev uuid; k integer; n integer := 0;
begin
  for ev, k in
    select r.event_id, count(*)::int from public.registrations r
    where r.status = 'offered' and r.offered_until <= now() group by r.event_id
  loop
    perform public.peaq_waitlist_offer(ev);
    perform public.log_activity('system.waitlist_expired', 'event', ev::text, jsonb_build_object('expired', k));
    n := n + 1;
  end loop;
  return n;
end $$;

-- ── 2. Classifica dei club della settimana. Quanti club salvati (0 se era già salvata).
create or replace function public.peaq_cron_club_weeks()
returns integer language plpgsql security definer set search_path = public as $$
declare w date := public.peaq_week_start(); d text; c text; k text; n integer; tot integer := 0;
begin
  foreach d in array array['run', 'bike'] loop
    for c in select null::text union select distinct cl.city_id from public.clubs cl where cl.status = 'active' and cl.city_id is not null loop
      k := coalesce(c, '');
      insert into public.club_rank_week_runs (week, discipline, city_key) values (w, d, k) on conflict do nothing;
      if found then
        insert into public.club_rank_weeks (week, discipline, city_key, club_id, rank, score)
          select w, d, k, s.club_id, s.rank::int, s.score from public.peaq_club_scores(d, c) s where s.rank is not null;
        get diagnostics n = row_count;
        tot := tot + n;
        perform public.log_activity('club.week_snapshot', 'club_ranking', k, jsonb_build_object('discipline', d, 'week', w, 'clubs', n, 'by', 'cron'));
      end if;
    end loop;
  end loop;
  return tot;
end $$;

-- ── 3. Conservazione: quante righe cancellate per tipo.
create or replace function public.peaq_cron_retention()
returns jsonb language plpgsql security definer set search_path = public as $$
declare a integer; c integer; s integer;
begin
  delete from public.athlete_reports where created_at < now() - interval '2 years';
  get diagnostics a = row_count;
  delete from public.content_reports where created_at < now() - interval '2 years';
  get diagnostics c = row_count;
  delete from public.account_suspensions where lifted_at is not null and lifted_at < now() - interval '2 years';
  get diagnostics s = row_count;
  if a + c + s > 0 then
    perform public.log_activity('system.retention', null, null, jsonb_build_object('athlete_reports', a, 'content_reports', c, 'suspensions', s));
  end if;
  return jsonb_build_object('athlete_reports', a, 'content_reports', c, 'suspensions', s);
end $$;

revoke execute on function public.peaq_cron_waitlist(), public.peaq_cron_club_weeks(), public.peaq_cron_retention() from public, anon, authenticated;

-- ── I tre lavori (stesso nome: una nuova esecuzione dello script li riprogramma).
select cron.unschedule(jobname) from cron.job where jobname in ('peaq-lista-attesa', 'peaq-club-settimana', 'peaq-conservazione');
select cron.schedule('peaq-lista-attesa', '*/15 * * * *', 'select public.peaq_cron_waitlist()');
select cron.schedule('peaq-club-settimana', '5 23 * * 0', 'select public.peaq_cron_club_weeks()');
select cron.schedule('peaq-conservazione', '30 2 * * *', 'select public.peaq_cron_retention()');

commit;
