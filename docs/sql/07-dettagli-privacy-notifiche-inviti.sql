-- PEAQ · blocco 7 · nome e contatto di emergenza, scelte di privacy, notifiche, codice invito
-- Tabelle e funzioni nuove; aggiorna tre funzioni dei blocchi 1-4 perche' rispettino le scelte di privacy.
begin;

create table public.athlete_details (
  user_id uuid primary key references public.athlete_profiles(user_id) on delete cascade,
  first_name text check (char_length(first_name) <= 60),
  last_name text check (char_length(last_name) <= 60),
  emergency_contact_name text check (char_length(emergency_contact_name) <= 120),
  emergency_contact_phone text check (char_length(emergency_contact_phone) <= 30),
  updated_at timestamptz not null default now()
);
create table public.athlete_settings (
  user_id uuid primary key references public.athlete_profiles(user_id) on delete cascade,
  public_profile boolean not null default true,
  show_in_rankings boolean not null default true,
  accept_followers boolean not null default true,
  photo_consent boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.athlete_profiles(user_id) on delete cascade,
  kind text not null check (kind in ('new_follower')),
  actor_id uuid references public.athlete_profiles(user_id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

revoke all on public.athlete_details, public.athlete_settings, public.notifications from anon, authenticated;
grant all on public.athlete_details, public.athlete_settings, public.notifications to service_role;
grant select on public.athlete_details, public.athlete_settings, public.notifications to authenticated;
alter table public.athlete_details enable row level security;
alter table public.athlete_settings enable row level security;
alter table public.notifications enable row level security;
create policy "Own details read" on public.athlete_details for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));
create policy "Own settings read" on public.athlete_settings for select to authenticated using (user_id = auth.uid());
create policy "Own notifications read" on public.notifications for select to authenticated using (user_id = auth.uid());

-- ── Nome, cognome e contatto di emergenza
create or replace function public.my_details()
returns table (first_name text, last_name text, emergency_contact_name text, emergency_contact_phone text)
language sql stable security definer set search_path = public as $$
  select d.first_name, d.last_name, d.emergency_contact_name, d.emergency_contact_phone from public.athlete_details d where d.user_id = auth.uid();
$$;
create or replace function public.save_details(_first_name text, _last_name text, _emergency_name text, _emergency_phone text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid) then raise exception 'profile_missing'; end if;
  insert into public.athlete_details (user_id, first_name, last_name, emergency_contact_name, emergency_contact_phone)
  values (uid, nullif(trim(_first_name), ''), nullif(trim(_last_name), ''), nullif(trim(_emergency_name), ''), nullif(trim(_emergency_phone), ''))
  on conflict (user_id) do update set first_name = excluded.first_name, last_name = excluded.last_name,
    emergency_contact_name = excluded.emergency_contact_name, emergency_contact_phone = excluded.emergency_contact_phone, updated_at = now();
  perform public.log_activity('athlete.save_details', 'athlete', uid::text);
end $$;

-- ── Privacy
create or replace function public.my_privacy()
returns table (public_profile boolean, show_in_rankings boolean, accept_followers boolean, photo_consent boolean)
language sql stable security definer set search_path = public as $$
  select coalesce(s.public_profile, true), coalesce(s.show_in_rankings, true), coalesce(s.accept_followers, true), coalesce(s.photo_consent, false)
  from (select auth.uid() as uid) me left join public.athlete_settings s on s.user_id = me.uid where me.uid is not null;
$$;
create or replace function public.save_privacy(_public_profile boolean, _show_in_rankings boolean, _accept_followers boolean, _photo_consent boolean)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid) then raise exception 'profile_missing'; end if;
  insert into public.athlete_settings (user_id, public_profile, show_in_rankings, accept_followers, photo_consent)
  values (uid, coalesce(_public_profile, true), coalesce(_show_in_rankings, true), coalesce(_accept_followers, true), coalesce(_photo_consent, false))
  on conflict (user_id) do update set public_profile = excluded.public_profile, show_in_rankings = excluded.show_in_rankings,
    accept_followers = excluded.accept_followers, photo_consent = excluded.photo_consent, updated_at = now();
  perform public.log_activity('athlete.save_privacy', 'athlete', uid::text, jsonb_build_object('public', _public_profile, 'rankings', _show_in_rankings, 'followers', _accept_followers, 'photos', _photo_consent));
end $$;

-- Chi ha spento «profilo pubblico» lo vede solo lui.
create or replace function public.athlete_visible(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.athlete_profiles p where p.user_id = _user_id and p.onboarding_completed_at is not null)
    and (_user_id = auth.uid() or coalesce((select s.public_profile from public.athlete_settings s where s.user_id = _user_id), true))
    and not exists (select 1 from public.athlete_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = _user_id) or (b.blocker_id = _user_id and b.blocked_id = auth.uid()));
$$;

-- Chi ha spento «mostrami nelle classifiche» non compare (il rating resta, e conta per le partenze).
create or replace function public.city_ranking(_discipline text, _city_id text)
returns table (user_id uuid, username text, rating integer, league text, rank bigint)
language sql stable security definer set search_path = public as $$
  select p.user_id, p.username, r.rating, r.league, rank() over (order by r.rating desc) as rank
  from public.athlete_ratings r join public.athlete_profiles p on p.user_id = r.user_id
  where auth.uid() is not null
    and r.discipline = _discipline and p.city_id = _city_id
    and p.onboarding_completed_at is not null
    and r.placement_races_completed > 0
    and coalesce((select s.show_in_rankings from public.athlete_settings s where s.user_id = p.user_id), true)
  order by r.rating desc, p.username
  limit 200;
$$;

-- Seguire: rispetta «accetta nuovi follower» e avvisa chi viene seguito.
create or replace function public.follow_athlete(_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if _user_id is null or _user_id = uid then raise exception 'invalid_user'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid and onboarding_completed_at is not null) then raise exception 'incomplete_profile'; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(uid, _user_id)::text || greatest(uid, _user_id)::text, 0));
  if not public.athlete_visible(_user_id) then raise exception 'user_not_found'; end if;
  if not coalesce((select s.accept_followers from public.athlete_settings s where s.user_id = _user_id), true) then raise exception 'not_accepting'; end if;
  insert into public.follows (follower_id, followed_id) values (uid, _user_id) on conflict do nothing;
  if found then
    insert into public.notifications (user_id, kind, actor_id) values (_user_id, 'new_follower', uid);
    perform public.log_activity('athlete.follow', 'athlete', _user_id::text);
  end if;
end $$;

-- ── Notifiche: le ultime 50, e «segna tutto come letto»
create or replace function public.my_notifications()
returns table (id uuid, kind text, actor_id uuid, actor_username text, unread boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select n.id, n.kind, n.actor_id, p.username, n.read_at is null, n.created_at
  from public.notifications n left join public.athlete_profiles p on p.user_id = n.actor_id
  where n.user_id = auth.uid()
  order by n.created_at desc limit 50;
$$;
create or replace function public.mark_notifications_read()
returns void language sql security definer set search_path = public as $$
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null;
$$;

-- ── Inviti: il mio codice (creato alla prima richiesta) e «sono stato invitato da questo codice»
create or replace function public.my_invite_code()
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select code into c from public.invite_codes where user_id = uid;
  if c is not null then return c; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid and onboarding_completed_at is not null) then raise exception 'incomplete_profile'; end if;
  loop
    c := substr(md5(gen_random_uuid()::text), 1, 8);
    begin insert into public.invite_codes (user_id, code) values (uid, c); return c; exception when unique_violation then
      select code into c from public.invite_codes where user_id = uid; if c is not null then return c; end if;
    end;
  end loop;
end $$;
-- Vale una volta sola, per chi non ha ancora un invitante. I premi arrivano quando l'invitato finisce la prima gara (non ancora automatico).
create or replace function public.accept_invite(_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); inviter uuid; fresh boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.athlete_profiles where user_id = uid) then return false; end if;
  select user_id into inviter from public.invite_codes where code = lower(trim(_code));
  if inviter is null or inviter = uid then return false; end if;
  insert into public.invites (inviter_id, invited_user_id) values (inviter, uid) on conflict do nothing;
  fresh := found;
  if fresh then perform public.log_activity('invite.accept', 'athlete', inviter::text); end if;
  return fresh;
end $$;

revoke execute on function public.my_details(), public.save_details(text, text, text, text), public.my_privacy(), public.save_privacy(boolean, boolean, boolean, boolean),
  public.my_notifications(), public.mark_notifications_read(), public.my_invite_code(), public.accept_invite(text) from public, anon;
grant execute on function public.my_details(), public.save_details(text, text, text, text), public.my_privacy(), public.save_privacy(boolean, boolean, boolean, boolean),
  public.my_notifications(), public.mark_notifications_read(), public.my_invite_code(), public.accept_invite(text) to authenticated;

commit;
