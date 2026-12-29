-- PEAQ Race · blocco 36 · il club di un altro atleta nel suo profilo, con il ruolo (decisione di Giovanni del 9 dicembre
-- 2026, voce 57 di docs/08-confronto-figma.md; Figma B9: «Whyrun Milano · Vice»).
-- Solo lettura: una funzione nuova. Nessuna tabella nuova, nessun dato cambiato, nessuna funzione esistente toccata: il sito
-- pubblicato da `main` non la conosce e continua come prima. L'app nuova, finché questo blocco non è eseguito, non mostra
-- la riga del club nel profilo di un altro atleta (senza errori).
--
-- athlete_club(_user_id): il club dell'atleta, o null. Stesse regole di privacy dell'elenco dei membri del club
-- (club_member_ranking, blocco 22): chi lo vede deve poter vedere il profilo (athlete_visible: profilo pubblico, non
-- bloccato), il club deve essere attivo, e l'atleta compare solo se
--   · chi guarda è l'atleta stesso, oppure
--   · chi guarda è capitano o vice di quel club, oppure
--   · l'atleta non ha spento «Mostrami nelle classifiche» (show_in_rankings).
-- Restituisce id, nome, colore del club e ruolo (captain, vice, og, member). Mai altro: niente membri, niente conteggi.
-- Chi non ha fatto l'accesso non la può chiamare. Si riesegue senza danni (create or replace). Tutto o niente.
begin;

create or replace function public.athlete_club(_user_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('club_id', c.id, 'name', c.name, 'color', c.color, 'role', m.role)
  from public.club_members m
  join public.clubs c on c.id = m.club_id
  where auth.uid() is not null and m.user_id = _user_id
    and c.status = 'active'
    and public.athlete_visible(_user_id)
    and (m.user_id = auth.uid()
      or exists (select 1 from public.club_members x where x.club_id = c.id and x.user_id = auth.uid() and x.role in ('captain','vice'))
      or coalesce((select s.show_in_rankings from public.athlete_settings s where s.user_id = m.user_id), true));
$$;
revoke execute on function public.athlete_club(uuid) from public, anon;
grant execute on function public.athlete_club(uuid) to authenticated;

commit;
