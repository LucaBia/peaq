-- PEAQ Race · pulizia dell'account di prova (9 dicembre 2026, con il sì di Giovanni). Eseguito una volta sola: resta qui
-- come traccia. Nel database vero c'era un solo account con email «…@peaqrace.test», creato il 27 novembre, senza profilo,
-- pettorale, iscrizioni, risultati né club (era nel passo 7 delle note per Luca). Lo script lo cancella e si ferma, senza
-- cambiare niente, se gli account di prova non sono esattamente uno o se quell'account ha un profilo.
begin;
do $$
declare d integer;
begin
  if exists (select 1 from auth.users u join public.athlete_profiles p on p.user_id = u.id where u.email ilike '%@peaqrace.test') then
    raise exception 'account_di_prova_con_un_profilo';
  end if;
  delete from auth.users u where u.email ilike '%@peaqrace.test';
  get diagnostics d = row_count;
  if d <> 1 then raise exception 'attesi 1 account di prova, trovati %', d; end if;
end $$;
commit;
