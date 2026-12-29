-- PROVA A SECCO del blocco 39 (logo del club). Si esegue in coda al blocco 39 senza il suo «commit» finale.
-- Crea un club finto con capitano, vice, membro e un admin, finge i file nello storage e prova ogni funzione.
-- Alla fine un errore apposta annulla ogni cosa, blocco 39 compreso («ESITO {...}»). Valori attesi in fondo.
do $$
declare
  cap uuid := gen_random_uuid(); vic uuid := gen_random_uuid(); mem uuid := gen_random_uuid(); adm uuid := gen_random_uuid(); ext uuid := gen_random_uuid();
  k uuid; esito text; o jsonb := '{}'::jsonb; p1 text; p2 text;
begin
  insert into auth.users (id, email, created_at) values
    (cap, 'prova39-cap@peaq.invalid', now()), (vic, 'prova39-vic@peaq.invalid', now()), (mem, 'prova39-mem@peaq.invalid', now()),
    (adm, 'prova39-adm@peaq.invalid', now()), (ext, 'prova39-ext@peaq.invalid', now());
  insert into public.athlete_profiles (user_id, username, city_id, discipline, onboarding_completed_at) values
    (cap, 'prova39_cap', 'it-padova', 'run', now()), (vic, 'prova39_vic', 'it-padova', 'run', now()), (mem, 'prova39_mem', 'it-padova', 'run', now()),
    (adm, 'prova39_adm', 'it-padova', 'run', now()), (ext, 'prova39_ext', 'it-padova', 'run', now());
  insert into public.user_roles (user_id, role) values (adm, 'admin');
  insert into public.clubs (name, city_id) values ('Prova 39 Club', 'it-padova') returning id into k;
  insert into public.club_members (club_id, user_id, role) values (k, cap, 'captain'), (k, vic, 'vice'), (k, mem, 'member');
  p1 := k::text || '/logo1.png'; p2 := k::text || '/logo2.webp';
  insert into storage.objects (bucket_id, name, owner) values ('club-logos', p1, cap), ('club-logos', p2, cap);

  o := o || jsonb_build_object('01_bucket', (select jsonb_build_object('pubblico', public, 'max', file_size_limit) from storage.buckets where id = 'club-logos'));

  perform set_config('role', 'authenticated', true);
  -- Il capitano salva il logo.
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  begin perform public.set_club_logo(k, p1); esito := 'salvato'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('02_capitano', esito);
  -- Il vice lo cambia.
  perform set_config('request.jwt.claims', json_build_object('sub', vic, 'role', 'authenticated')::text, true);
  begin perform public.set_club_logo(k, p2); esito := 'salvato'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('03_vice', esito);
  -- Un membro semplice e un estraneo no.
  perform set_config('request.jwt.claims', json_build_object('sub', mem, 'role', 'authenticated')::text, true);
  begin perform public.set_club_logo(k, p1); esito := 'salvato'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('04_membro', esito);
  perform set_config('request.jwt.claims', json_build_object('sub', ext, 'role', 'authenticated')::text, true);
  begin perform public.set_club_logo(k, p1); esito := 'salvato'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('05_estraneo', esito);
  -- Percorsi sbagliati: altra cartella, estensione non ammessa, file che non esiste.
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  begin perform public.set_club_logo(k, gen_random_uuid()::text || '/logo1.png'); esito := 'salvato'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('06_altra_cartella', esito);
  begin perform public.set_club_logo(k, k::text || '/logo1.gif'); esito := 'salvato'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('07_estensione', esito);
  begin perform public.set_club_logo(k, k::text || '/manca.png'); esito := 'salvato'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('08_file_assente', esito);
  -- L'elenco, anche senza accesso.
  perform set_config('role', 'anon', true);
  o := o || jsonb_build_object('09_elenco_anon', (select jsonb_agg(logo_path) from public.club_logos() where club_id = k));
  perform set_config('role', 'authenticated', true);
  -- L'admin toglie il logo; senza motivo no; un capitano non può usare la funzione dell'admin.
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  begin perform public.admin_remove_club_logo(k, 'prova'); esito := 'tolto'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('10_capitano_come_admin', esito);
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  begin perform public.admin_remove_club_logo(k, ''); esito := 'tolto'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('11_admin_senza_motivo', esito);
  begin perform public.admin_remove_club_logo(k, 'Immagine non adatta'); esito := 'tolto'; exception when others then esito := sqlerrm; end;
  o := o || jsonb_build_object('12_admin', esito);
  -- Il capitano toglie un logo che non c'è più: niente da fare, nessun errore. Poi lo rimette e lo toglie con null.
  perform set_config('request.jwt.claims', json_build_object('sub', cap, 'role', 'authenticated')::text, true);
  perform public.set_club_logo(k, p1);
  perform public.set_club_logo(k, null);
  perform set_config('role', 'postgres', true);
  o := o || jsonb_build_object('13_dopo_null', (select logo_path from public.clubs where id = k));
  o := o || jsonb_build_object('14_registro', (select jsonb_agg(a.action order by a.created_at, a.id) from public.activity_log a where a.target_id = k::text and a.action like 'club.logo%'));
  o := o || jsonb_build_object('15_permessi', jsonb_build_object(
    'set_anon', has_function_privilege('anon', 'public.set_club_logo(uuid, text)', 'execute'),
    'set_atleti', has_function_privilege('authenticated', 'public.set_club_logo(uuid, text)', 'execute'),
    'elenco_anon', has_function_privilege('anon', 'public.club_logos()', 'execute'),
    'admin_anon', has_function_privilege('anon', 'public.admin_remove_club_logo(uuid, text)', 'execute')));
  raise exception 'ESITO %', o;
end $$;

-- VALORI ATTESI
--  01_bucket               {"max": 1048576, "pubblico": true}
--  02_capitano             "salvato"
--  03_vice                 "salvato"
--  04_membro               "forbidden"
--  05_estraneo             "forbidden"
--  06_altra_cartella       "invalid_logo"
--  07_estensione           "invalid_logo"
--  08_file_assente         "logo_not_found"
--  09_elenco_anon          ["<club>/logo2.webp"]
--  10_capitano_come_admin  "forbidden"
--  11_admin_senza_motivo   "reason_required"
--  12_admin                "tolto"
--  13_dopo_null            null
--  14_registro             ["club.logo_set", "club.logo_set", "club.logo_remove", "club.logo_set", "club.logo_remove"]
--  15_permessi             {"set_anon": false, "set_atleti": true, "elenco_anon": true, "admin_anon": false}
