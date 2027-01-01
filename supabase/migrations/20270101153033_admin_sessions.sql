-- Who is an admin: a finished set-up, a session our server registered, and two time limits. With the set-up
-- code, the code apps, and the fresh code that each change to admins uses up (sign-in and accounts, 006;
-- research R3, R13; data-model.md).

create extension if not exists pgcrypto with schema extensions;

-- No value means no access, also for the rows that were there before.
alter table public.admin_users add column setup_done_at timestamptz;

-- The open set-up of an admin. The row goes when the set-up is finished.
create table public.admin_setup (
  user_id uuid primary key references public.admin_users (user_id) on delete cascade,
  code_hash bytea not null check (octet_length(code_hash) = 32),
  expires_at timestamptz not null,
  tries int not null default 0 check (tries between 0 and 5),
  accepted_at timestamptz,
  accepted_session_id uuid,
  constraint admin_setup_accepted_by_a_session
    check ((accepted_at is null) = (accepted_session_id is null))
);

-- The code apps that count: only those added on our page.
create table public.admin_apps (
  -- Without a cascade. The service lets a signed-in person delete a factor by a direct call; that would go
  -- past the fresh code and past "the last one stays". Deferred, because deleting an account deletes the
  -- factors before the admin.
  factor_id uuid primary key references auth.mfa_factors (id) deferrable initially deferred,
  user_id uuid not null references public.admin_users (user_id) on delete cascade,
  name text not null check (
    char_length(name) <= 40 and name ~ '[^\s\u00a0]'
    -- Control characters and those that turn the direction of the text, as in customers.
    and name !~ '[\u0001-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]'),
  added_at timestamptz not null default now(),
  -- The time step of the last accepted code.
  last_step bigint
);

create index admin_apps_user on public.admin_apps (user_id);

-- Sessions in which our server itself checked the password and the app code.
create table public.admin_sessions (
  -- Without a foreign key: is_admin() asks for the session itself.
  session_id uuid primary key,
  user_id uuid not null references public.admin_users (user_id) on delete cascade,
  -- The app it was opened with. The service changes its own factor_id with every later code.
  factor_id uuid not null references public.admin_apps (factor_id) on delete cascade,
  started_at timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  -- When an app code was given for a change. The change clears it.
  fresh_code_at timestamptz
);

create index admin_sessions_user on public.admin_sessions (user_id);
create index admin_sessions_factor on public.admin_sessions (factor_id);

-- Access -------------------------------------------------------------------------------------------

alter table public.admin_setup enable row level security;
alter table public.admin_apps enable row level security;
alter table public.admin_sessions enable row level security;

revoke all on table public.admin_setup, public.admin_apps, public.admin_sessions
  from public, anon, authenticated, service_role;
grant select on table public.admin_apps to authenticated, service_role;

create policy "admins read admin_apps" on public.admin_apps
  for select to authenticated using ((select public.is_admin()));
-- Only the functions below use these two, with the rights of their owner.
create policy "nobody reads or writes admin_setup" on public.admin_setup
  for all to anon, authenticated using (false) with check (false);
create policy "nobody reads or writes admin_sessions" on public.admin_sessions
  for all to anon, authenticated using (false) with check (false);

-- Who did it ---------------------------------------------------------------------------------------

-- The signed-in person, or the one our server named: app.actor is set only by the functions below, and
-- counts only when nobody is signed in.
create function public.audit_actor() returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.uid(), nullif(current_setting('app.actor', true), '')::uuid);
$$;

-- As before, with audit_actor().
create or replace function public.audit_row() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_data jsonb;
  new_data jsonb;
begin
  if tg_op <> 'INSERT' then
    old_data := to_jsonb(old);
  end if;
  if tg_op <> 'DELETE' then
    new_data := to_jsonb(new);
  end if;

  insert into public.audit_log (actor, table_name, record_id, action, old_row, new_row)
  values (
    public.audit_actor(),
    tg_table_name,
    (select string_agg(coalesce(new_data, old_data) ->> k.name, ':' order by k.position)
       from unnest(tg_argv) with ordinality as k(name, position)),
    lower(tg_op),
    old_data,
    new_data
  );
  return null;
end;
$$;

create trigger audit after insert or update or delete on public.admin_apps
  for each row execute function public.audit_row('factor_id');

-- is_admin() ---------------------------------------------------------------------------------------

-- Whether this is the open admin session of this admin. Compared as text: an id that is no uuid is false,
-- not an error.
create function public.admin_session_is_open(p_user uuid, p_session text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.admin_users m
      join public.admin_sessions a on a.user_id = m.user_id
      join auth.sessions s on s.id = a.session_id and s.user_id = a.user_id
     where m.user_id = p_user
       and m.setup_done_at is not null
       and a.session_id::text = p_session
       and a.started_at > now() - make_interval(hours => public.sign_in_setting('auth.admin_max_hours'))
       and a.last_used_at > now() - make_interval(mins => public.sign_in_setting('auth.admin_idle_minutes'))
  );
$$;

-- False, never null. The policies call it once for each statement, as (select public.is_admin()).
create or replace function public.is_admin() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal' = 'aal2', false)
     and public.admin_session_is_open((select auth.uid()), (select auth.jwt()) ->> 'session_id');
$$;

-- Facts about a session ----------------------------------------------------------------------------

-- When the password was given in this session; null when the session was opened in any other way. The service
-- writes one claim for each method. A session from an emailed code, a link or a provider keeps that claim
-- and gets none for a password that is set in it later.
create function public.session_password_at(p_user uuid, p_session uuid) returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select min(c.created_at) filter (where c.authentication_method = 'password')
    from auth.sessions s
    join auth.mfa_amr_claims c on c.session_id = s.id
   where s.id = p_session and s.user_id = p_user
  having bool_and(c.authentication_method in ('password', 'totp'));
$$;

-- Whether apps can be added in this session: it gave the set-up code, not more than an hour ago.
create function public.setup_is_open(p_user uuid, p_session uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_setup s
     where s.user_id = p_user and s.accepted_session_id = p_session
       and s.accepted_at > now() - interval '1 hour'
  ) and public.session_password_at(p_user, p_session) is not null;
$$;

-- The one next step of the signed-in person: `none` (no session), `customer`, or for an admin
-- `admin_password`, `admin_setup_code`, `admin_apps`, `admin_code` and at last `admin`.
create function public.my_access() returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  person uuid := auth.uid();
  session uuid;
  password_at timestamptz;
  finished boolean;
begin
  -- refreshed_at has no time zone and holds UTC.
  select s.id into session
    from auth.sessions s
   where s.user_id = person and s.id::text = auth.jwt() ->> 'session_id'
     and greatest(s.created_at, s.refreshed_at at time zone 'UTC')
         > now() - make_interval(days => public.sign_in_setting('auth.customer_idle_days'));
  if not found then
    return 'none';
  end if;

  select m.setup_done_at is not null into finished from public.admin_users m where m.user_id = person;
  if not found then
    return 'customer';
  elsif public.is_admin() then
    return 'admin';
  end if;

  password_at := public.session_password_at(person, session);
  return case
    when password_at is null then 'admin_password'
    when not finished and public.setup_is_open(person, session) then 'admin_apps'
    when not finished then 'admin_setup_code'
    -- What register_admin_session() would refuse begins again with the password.
    when password_at > now() - interval '15 minutes'
         and not exists (select 1 from public.admin_sessions a where a.session_id = session) then 'admin_code'
    else 'admin_password'
  end;
end;
$$;

-- Parts of the changes -----------------------------------------------------------------------------

-- Every change to admins goes one after the other, or two of them could each take the other for the admin
-- who stays. Taken before any row is locked.
create function public.lock_admins() returns void
language sql
security definer
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended('public.admin_users', 0));
$$;

-- Uses up the fresh code of this open admin session, or refuses.
create function public.use_fresh_code(p_user uuid, p_session text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.admin_session_is_open(p_user, p_session) then
    update public.admin_sessions a set fresh_code_at = null
     where a.session_id::text = p_session and a.user_id = p_user
       and a.fresh_code_at > clock_timestamp() - interval '2 minutes';
    if found then
      return;
    end if;
  end if;
  raise exception 'a fresh app code is needed' using errcode = '42501';
end;
$$;

-- Begins a change that admins ask for with their own token and our server with its key. An admin uses up a
-- fresh code and is the actor, whoever is named. The server names the actor, or nobody.
--
-- `role` is the role of the request. It cannot be forged by a claim, and security definer does not change
-- it. `none` is a direct connection of the owner; the API always sets a role.
create function public.begin_admin_change(p_actor uuid) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := p_actor;
begin
  if current_setting('role') in ('service_role', 'postgres', 'none') then
    perform public.lock_admins();
  else
    if not public.is_admin() then
      raise exception 'only an admin can do this' using errcode = '42501';
    end if;
    perform public.lock_admins();
    -- Looks at the session again: while this waited, another admin may have removed this one.
    perform public.use_fresh_code(auth.uid(), auth.jwt() ->> 'session_id');
    actor := auth.uid();
  end if;
  perform set_config('app.actor', coalesce(actor::text, ''), true);
  return actor;
end;
$$;

-- One job for every admin. Always in the same order, so that two transactions never wait for each other.
create function public.tell_admins(p_kind text, p_about uuid, p_by text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Unique for the event, as lock_admins() lets only one change run.
  event text := to_char(clock_timestamp() at time zone 'UTC', 'YYYYMMDDHH24MISSUS');
  recipient uuid;
begin
  for recipient in select m.user_id from public.admin_users m order by m.user_id loop
    perform public.enqueue_job(p_kind, format('%s:%s:%s:%s', p_kind, p_about, event, recipient),
      jsonb_strip_nulls(jsonb_build_object('user_id', recipient, 'about_user_id', p_about, 'by', p_by)));
  end loop;
end;
$$;

-- As it is typed: in any case, with spaces or hyphens. The person is part of it, so that equal codes do not
-- have equal hashes.
create function public.setup_code_hash(p_user uuid, p_code text) returns bytea
language sql
immutable
security definer
set search_path = ''
as $$
  select sha256(convert_to(
    p_user || ':' || upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')), 'UTF8'));
$$;

-- Opens the set-up of an admin from the beginning and returns the new code, which is kept nowhere. Whatever
-- was there before goes: apps, sessions, and marks, which would lift the limit on app codes.
create function public.start_admin_setup(p_user uuid) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Without 0 O, 1 I L, 2 Z, 5 S, 8 B and U, which looks like V.
  letters constant text := 'ACDEFGHJKMNPQRTVWXY34679';
  code text := '';
  byte int;
begin
  while length(code) < 12 loop
    byte := get_byte(extensions.gen_random_bytes(1), 0);
    -- 240 is the largest multiple of 24 in a byte: above it some letters would come more often.
    if byte < 240 then
      code := code || substr(letters, byte % 24 + 1, 1);
    end if;
  end loop;

  delete from public.admin_apps a where a.user_id = p_user;
  delete from auth.mfa_factors f where f.user_id = p_user;
  delete from auth.sessions s where s.user_id = p_user;
  delete from public.browser_marks b where b.user_id = p_user;

  insert into public.admin_setup (user_id, code_hash, expires_at)
  values (p_user, public.setup_code_hash(p_user, code), clock_timestamp() + interval '1 hour')
  on conflict (user_id) do update
    set code_hash = excluded.code_hash, expires_at = excluded.expires_at, tries = 0,
        accepted_at = null, accepted_session_id = null;
  return code;
end;
$$;

-- The last finished admin stays --------------------------------------------------------------------

-- A trigger, because deleting the account goes past revoke_admin(). Each statement in it sees what others
-- have committed meanwhile (read committed, the isolation of the service and the API).
create function public.keep_last_admin() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.setup_done_at is not null then
    perform public.lock_admins();
    if not exists (select 1 from public.admin_users m
                    where m.setup_done_at is not null and m.user_id <> old.user_id) then
      raise exception 'the last admin cannot be removed' using errcode = '55000';
    end if;
  end if;
  return old;
end;
$$;

create trigger keep_last_admin before delete on public.admin_users
  for each row execute function public.keep_last_admin();

-- A softly deleted account keeps its row in auth.users, so no foreign key takes the rights away.
create function public.admin_leaves_with_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.admin_users m where m.user_id = new.id;
  return null;
end;
$$;

create trigger admin_leaves_with_user after update of deleted_at on auth.users
  for each row when (new.deleted_at is not null)
  execute function public.admin_leaves_with_user();

-- Changes to admins --------------------------------------------------------------------------------

-- Dropped, not replaced: it returns something else now.
drop function public.grant_admin(text);

-- Makes the person an admin with an open set-up and returns the set-up code, once. For an admin whose set-up
-- is still open it starts over with a new code. A finished admin stays as they are, and the code is null.
-- No error includes the address. An unconfirmed email proves nothing about who signed up with it, and an SSO
-- account can share its email with another account.
create function public.grant_admin(user_email text, p_actor uuid default null)
returns table (user_id uuid, setup_code text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  actor uuid := public.begin_admin_change(p_actor);
  matches uuid[];
  target_id uuid;
  is_new boolean;
  new_code text;
begin
  select array_agg(u.id) into matches
    from auth.users u
   where lower(u.email) = lower(grant_admin.user_email) and u.deleted_at is null;

  if matches is null then
    raise exception 'no auth user with that email';
  end if;
  if cardinality(matches) > 1 then
    raise exception 'more than one auth user with that email';
  end if;

  select u.id into target_id
    from auth.users u
   where u.id = matches[1] and u.email_confirmed_at is not null;

  if target_id is null then
    raise exception 'that email address is not confirmed';
  end if;

  insert into public.admin_users (user_id, created_by)
  values (target_id, actor)
  on conflict (user_id) do nothing;
  is_new := found;

  if not exists (select 1 from public.admin_users m
                  where m.user_id = target_id and m.setup_done_at is not null) then
    if not is_new then
      -- Changes no value: it puts the new code, and who gave it, into the audit log.
      update public.admin_users m set setup_done_at = null where m.user_id = target_id;
    end if;
    new_code := public.start_admin_setup(target_id);
    perform public.tell_admins(case when is_new then 'admin_added' else 'admin_reset' end, target_id,
                               coalesce(actor::text, 'server'));
  end if;

  perform set_config('app.actor', '', true);
  return query select target_id, new_code;
end;
$$;

-- Takes the rights away and signs the person out everywhere. The apps go too: a customer has none.
create function public.revoke_admin(p_user uuid, p_actor uuid default null) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := public.begin_admin_change(p_actor);
begin
  if not exists (select 1 from public.admin_users m where m.user_id = p_user) then
    raise exception 'this person is no admin' using errcode = 'P0002';
  end if;
  -- First, so that the removed admin hears of it too.
  perform public.tell_admins('admin_removed', p_user, coalesce(actor::text, 'server'));

  delete from public.admin_users m where m.user_id = p_user;
  delete from auth.mfa_factors f where f.user_id = p_user;
  delete from auth.sessions s where s.user_id = p_user;
  delete from public.browser_marks b where b.user_id = p_user;
  perform set_config('app.actor', '', true);
end;
$$;

-- For an admin who lost both apps: a new set-up with a new code, which is returned once. Nobody resets
-- themself with their own token, or the last finished admin could go this way; our server can, as the
-- written way back.
create function public.reset_admin_apps(p_user uuid, p_actor uuid default null) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := public.begin_admin_change(p_actor);
  new_code text;
begin
  if p_user = auth.uid() then
    raise exception 'an admin cannot reset their own apps' using errcode = '42501';
  end if;
  -- Also for a set-up that is still open: it puts the reset into the audit log.
  update public.admin_users m set setup_done_at = null where m.user_id = p_user;
  if not found then
    raise exception 'this person is no admin' using errcode = 'P0002';
  end if;
  new_code := public.start_admin_setup(p_user);
  perform public.tell_admins('admin_reset', p_user, coalesce(actor::text, 'server'));
  perform set_config('app.actor', '', true);
  return new_code;
end;
$$;

-- The set-up and the apps --------------------------------------------------------------------------

-- Checks the set-up code and binds the set-up to this session, which the password must have opened. All other
-- sessions and every app of the person go, also those somebody added by direct calls. Until both apps are
-- there the code works again within its hour, and starts over. A wrong code returns false, not an error, or
-- its count would be undone.
create function public.accept_setup_code(p_user uuid, p_session uuid, p_code text) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  setup public.admin_setup;
  -- Both hashes are hashed again with a key for this one call, so the time of comparing them tells nothing.
  key bytea := extensions.gen_random_bytes(32);
begin
  perform public.lock_admins();
  if public.session_password_at(p_user, p_session) is null then
    raise exception 'the password must be given in this session first' using errcode = '42501';
  end if;

  select * into setup from public.admin_setup s where s.user_id = p_user;
  if not found or setup.tries >= 5 or setup.expires_at <= clock_timestamp() then
    return false;
  end if;

  if extensions.hmac(public.setup_code_hash(p_user, p_code), key, 'sha256')
     <> extensions.hmac(setup.code_hash, key, 'sha256') then
    update public.admin_setup s set tries = s.tries + 1 where s.user_id = p_user;
    if setup.tries + 1 = 5 then
      perform public.tell_admins('setup_code_dead', p_user, null);
    end if;
    return false;
  end if;

  perform set_config('app.actor', p_user::text, true);
  delete from public.admin_apps a where a.user_id = p_user;
  delete from auth.mfa_factors f where f.user_id = p_user;
  delete from auth.sessions s where s.user_id = p_user and s.id <> p_session;
  update public.admin_setup s set accepted_at = clock_timestamp(), accepted_session_id = p_session
   where s.user_id = p_user;
  perform set_config('app.actor', '', true);
  return true;
end;
$$;

-- Adds an app that our page enrolled and the service confirmed with a code. During the set-up only in the
-- session that gave the set-up code, and the second app finishes it. Later it uses up a fresh code.
create function public.add_admin_app(p_user uuid, p_session uuid, p_factor uuid, p_name text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  finished boolean;
begin
  perform public.lock_admins();
  select m.setup_done_at is not null into finished from public.admin_users m where m.user_id = p_user;
  if not found then
    raise exception 'this person is no admin' using errcode = 'P0002';
  elsif finished then
    perform public.use_fresh_code(p_user, p_session::text);
  elsif not public.setup_is_open(p_user, p_session) then
    raise exception 'the set-up code must be given in this session first' using errcode = '42501';
  end if;

  if not exists (select 1 from auth.mfa_factors f
                  where f.id = p_factor and f.user_id = p_user
                    and f.factor_type = 'totp' and f.status = 'verified') then
    raise exception 'no such confirmed app' using errcode = 'P0002';
  end if;

  perform set_config('app.actor', p_user::text, true);
  insert into public.admin_apps (factor_id, user_id, name) values (p_factor, p_user, btrim(p_name));
  if not finished and (select count(*) from public.admin_apps a where a.user_id = p_user) >= 2 then
    update public.admin_users m set setup_done_at = now() where m.user_id = p_user;
    delete from public.admin_setup s where s.user_id = p_user;
  end if;
  perform set_config('app.actor', '', true);
end;
$$;

-- Removes an app of this admin with every session opened with it. Uses up a fresh code. The last one stays.
create function public.remove_admin_app(p_user uuid, p_session uuid, p_factor uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_admins();
  perform public.use_fresh_code(p_user, p_session::text);
  if not exists (select 1 from public.admin_apps a where a.factor_id = p_factor and a.user_id = p_user) then
    raise exception 'no such app' using errcode = 'P0002';
  elsif (select count(*) from public.admin_apps a where a.user_id = p_user) < 2 then
    raise exception 'the last app cannot be removed' using errcode = '55000';
  end if;

  perform set_config('app.actor', p_user::text, true);
  -- The service names the app of the last code, admin_sessions the one the session was opened with.
  delete from auth.sessions s
   where s.user_id = p_user
     and (s.factor_id = p_factor
          or s.id in (select a.session_id from public.admin_sessions a where a.factor_id = p_factor));
  delete from public.admin_apps a where a.factor_id = p_factor;
  delete from auth.mfa_factors f where f.id = p_factor;
  perform set_config('app.actor', '', true);
end;
$$;

-- Signing in as an admin ---------------------------------------------------------------------------

-- Called after our server checked the password and the app code. Checks the facts for itself, so that no
-- mistake there can register a session that began in another way.
create function public.register_admin_session(p_user uuid, p_session uuid, p_factor uuid) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_admins();

  -- Sessions that ended. One that only ran out of time stays, as it must not be registered again.
  delete from public.admin_sessions a
   where not exists (select 1 from auth.sessions s where s.id = a.session_id);

  insert into public.admin_sessions (session_id, user_id, factor_id)
  select s.id, m.user_id, a.factor_id
    from public.admin_users m
    join public.admin_apps a on a.user_id = m.user_id
    join auth.sessions s on s.factor_id = a.factor_id
   where m.user_id = p_user
     and m.setup_done_at is not null
     and a.factor_id = p_factor
     and s.id = p_session
     and s.aal = 'aal2'
     -- Also whether it is this person's session.
     and public.session_password_at(m.user_id, s.id) > clock_timestamp() - interval '15 minutes'
  on conflict (session_id) do nothing;
  return found;
end;
$$;

-- Called with every page and action of the admin area: false for a session that is over.
create function public.touch_admin_session() returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    return false;
  end if;
  update public.admin_sessions a set last_used_at = now()
   where a.session_id::text = auth.jwt() ->> 'session_id'
     and a.last_used_at < now() - interval '1 minute';
  return true;
end;
$$;

-- Each code works once: the service itself takes the same one again. One statement, so of two calls at once
-- the second waits and then finds the new step.
create function public.use_app_code(p_factor uuid, p_step bigint) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.admin_apps a set last_step = p_step
   where a.factor_id = p_factor and p_step > coalesce(a.last_step, -1);
  return found;
end;
$$;

-- Called after our server checked an app code for a change.
create function public.record_fresh_code(p_session uuid, p_factor uuid) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.admin_sessions a set fresh_code_at = clock_timestamp()
    from public.admin_apps p
   where a.session_id = p_session
     and p.factor_id = p_factor and p.user_id = a.user_id
     and public.admin_session_is_open(a.user_id, a.session_id::text);
  return found;
end;
$$;

-- A customer's address -----------------------------------------------------------------------------

-- Called after the customer confirmed the new address and the service has written it. The service keeps no
-- trace of the old one, so our server reads it before and gives it here. What belonged to the old address
-- goes: linked providers, all sessions, the marks. The old address is told.
create function public.change_customer_email(p_user uuid, p_actor uuid, p_old_address text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_address text := lower(btrim(p_old_address));
  new_address text;
begin
  if p_actor is null or old_address is null or old_address !~ '^[^@\s]+@[^@\s]+$' then
    raise exception 'a change of address needs its actor and the old address' using errcode = '22023';
  end if;
  -- Nobody becomes an admin in between.
  perform public.lock_admins();
  if exists (select 1 from public.admin_users m where m.user_id = p_user) then
    raise exception 'the address of an admin is not changed here' using errcode = '42501';
  end if;
  select case when u.email_confirmed_at is not null then lower(u.email) end into new_address
    from auth.users u where u.id = p_user and u.deleted_at is null;
  if not found then
    raise exception 'no such person' using errcode = 'P0002';
  elsif new_address is null or new_address = old_address then
    raise exception 'the new address is not confirmed yet' using errcode = '55000';
  end if;

  delete from auth.identities i where i.user_id = p_user and i.provider <> 'email';
  delete from auth.sessions s where s.user_id = p_user;
  delete from public.browser_marks b where b.user_id = p_user;

  -- The row of customers followed the service, which cannot say who asked.
  insert into public.audit_log (actor, table_name, record_id, action, old_row, new_row)
  values (p_actor, 'customers', p_user::text, 'update', '{"changed": ["email"]}', '{"changed": ["email"]}');
  perform public.enqueue_job('email_changed',
    format('email_changed:%s:%s', p_user, to_char(clock_timestamp() at time zone 'UTC', 'YYYYMMDDHH24MISSUS')),
    jsonb_build_object('user_id', p_user, 'address', old_address));
end;
$$;

-- Launch -------------------------------------------------------------------------------------------

-- As before, and every admin with fewer than two code apps. That nobody has finished the set-up needs no row:
-- then nobody is an admin, and this gives an error, which means "not ready" too.
create or replace function public.launch_readiness() returns table (item text, reason text)
language plpgsql
stable
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'only an admin signed in with MFA can check launch readiness'
      using errcode = '42501';
  end if;

  return query
  select blocker.item, blocker.reason
    from (
      select required.key, 'missing'
        from unnest(array[
          'alerts.recipients',
          'business.mission',
          'business.name',
          'business.service_area',
          'business.tagline',
          'business.timezone',
          'business.value',
          'business.vision',
          'business.years_in_business',
          'contact.address',
          'contact.email',
          'contact.phone',
          'hours.weekly',
          'policy.cancellation',
          'policy.damage_waiver',
          'policy.delivery',
          'policy.deposit',
          'policy.id_insurance',
          'policy.late_fee',
          'policy.pickup_return',
          'policy.vetting_threshold',
          'social.facebook',
          'social.instagram'
        ]) as required(key)
       where not exists (select 1 from public.business_settings s where s.key = required.key)
      union all
      select s.key, 'waiting for the owner'
        from public.business_settings s
       where s.status = 'todo_owner'
      union all
      select 'inventory', 'not approved'
       where not exists (select 1 from public.equipment e where e.status = 'active')
      union all
      select 'admin:' || m.user_id, 'fewer than two code apps'
        from public.admin_users m
       where (select count(*) from public.admin_apps a where a.user_id = m.user_id) < 2
    ) as blocker(item, reason)
   order by blocker.item;
end;
$$;

-- Rights -------------------------------------------------------------------------------------------

revoke execute on function
  public.audit_actor(),
  public.admin_session_is_open(uuid, text),
  public.session_password_at(uuid, uuid),
  public.setup_is_open(uuid, uuid),
  public.my_access(),
  public.lock_admins(),
  public.use_fresh_code(uuid, text),
  public.begin_admin_change(uuid),
  public.tell_admins(text, uuid, text),
  public.setup_code_hash(uuid, text),
  public.start_admin_setup(uuid),
  public.keep_last_admin(),
  public.admin_leaves_with_user(),
  public.grant_admin(text, uuid),
  public.revoke_admin(uuid, uuid),
  public.reset_admin_apps(uuid, uuid),
  public.accept_setup_code(uuid, uuid, text),
  public.add_admin_app(uuid, uuid, uuid, text),
  public.remove_admin_app(uuid, uuid, uuid),
  public.register_admin_session(uuid, uuid, uuid),
  public.touch_admin_session(),
  public.use_app_code(uuid, bigint),
  public.record_fresh_code(uuid, uuid),
  public.change_customer_email(uuid, uuid, text)
  from public, anon, authenticated, service_role;

grant execute on function public.my_access(), public.touch_admin_session() to authenticated;
-- These three check for an admin with a fresh code themselves.
grant execute on function
  public.grant_admin(text, uuid),
  public.revoke_admin(uuid, uuid),
  public.reset_admin_apps(uuid, uuid)
  to authenticated, service_role;
grant execute on function
  public.accept_setup_code(uuid, uuid, text),
  public.add_admin_app(uuid, uuid, uuid, text),
  public.remove_admin_app(uuid, uuid, uuid),
  public.register_admin_session(uuid, uuid, uuid),
  public.use_app_code(uuid, bigint),
  public.record_fresh_code(uuid, uuid),
  public.change_customer_email(uuid, uuid, text)
  to service_role;
