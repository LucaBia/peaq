-- PEAQ Race · blocco 13 · statistiche pubbliche di un atleta (29 novembre 2026).
-- Serve alla pagina «profilo di un altro atleta»: gare, podi, km, andamento del rating, ultime gare, posizione in città.
-- Solo lettura: una funzione nuova. Nessuna tabella nuova, nessun dato cambiato.
-- Regole:
--  · risponde solo a chi ha fatto l'accesso;
--  · niente (null) se l'atleta non è visibile: non ha finito la registrazione, ha il profilo non pubblico,
--    oppure uno dei due ha bloccato l'altro (stessa regola di athlete_public);
--  · solo risultati pubblicati e solo di chi ha preso il via (arrivato o ritirato): mai «non partito» o «squalificato»;
--  · mai tempi di gara, email, nome vero, data di nascita o documenti;
--  · la posizione in città è quella della classifica (city_ranking): chi non è in classifica non ne ha una.
begin;

create or replace function public.athlete_stats(_user_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'member_since', p.created_at,
    'follows_me', exists (select 1 from public.follows f where f.follower_id = _user_id and f.followed_id = auth.uid()),
    'city_rank', coalesce((select jsonb_object_agg(d.discipline, c.rank)
      from (values ('run'), ('bike')) d(discipline)
      join lateral public.city_ranking(d.discipline, p.city_id) c on c.user_id = _user_id), '{}'::jsonb),
    'points', coalesce((select jsonb_agg(jsonb_build_object('discipline', h.discipline, 'at', h.created_at, 'rating', h.rating_after,
        'delta', h.rating_after - h.rating_before, 'event_title', e.title) order by h.created_at, h.id)
      from public.rating_history h left join public.events e on e.id = h.event_id
      where h.user_id = _user_id and h.reason = 'race'), '[]'::jsonb),
    -- km: quelli del risultato (gara a eliminazione: i giri fatti); altrimenti la distanza della gara.
    'results', coalesce((select jsonb_agg(jsonb_build_object('discipline', r.discipline, 'status', r.status, 'position', r.position_wave,
        'km', coalesce(r.km, e.distance_m / 1000.0), 'delta', r.rating_after - r.rating_before, 'event_title', e.title, 'at', e.starts_at)
        order by e.starts_at desc nulls last, r.created_at desc)
      from public.results r join public.events e on e.id = r.event_id
      where r.user_id = _user_id and r.state = 'published' and r.status in ('finished', 'dnf')), '[]'::jsonb))
  from public.athlete_profiles p
  where p.user_id = _user_id and auth.uid() is not null and public.athlete_visible(_user_id);
$$;

revoke execute on function public.athlete_stats(uuid) from public, anon;
grant execute on function public.athlete_stats(uuid) to authenticated;

commit;
