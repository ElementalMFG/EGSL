-- Admin rights after the review (sign-in and accounts, 006): settings cannot loosen the limits of sign-in, the
-- set-up code clears browser marks, app codes stay out of the audit log, and admins hear of every change to
-- code apps.

-- A whole number from 1 to 999999 out of the settings. When it is missing or anything else, the value of the
-- spec, which is also in supabase/seed/10-settings.sql: a typing error must not switch a limit off.
--
-- A setting can make a rule stricter than the spec, never looser. Every open admin session can write settings
-- without a fresh app code, and could otherwise switch off its own limits.
create or replace function public.sign_in_setting(p_key text) returns int
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  by_spec int := case p_key
    when 'auth.admin_max_hours' then 12
    when 'auth.admin_idle_minutes' then 120
    when 'auth.customer_idle_days' then 30
    when 'auth.password_tries' then 5
    when 'auth.password_tries_per_address' then 50
    when 'auth.pause_minutes' then 15
    when 'auth.history_days' then 90
    when 'email.daily_allowance' then 100
  end;
  chosen int;
begin
  if by_spec is null then
    raise exception 'no such setting: %', p_key using errcode = '22023';
  end if;
  select s.value::text::int into chosen
    from public.business_settings s
   where s.key = p_key and s.value::text ~ '^[1-9][0-9]{0,5}$';

  -- least() and greatest() leave out a null. A new setting is strict until it is named here.
  return case
    when p_key in ('auth.history_days', 'email.daily_allowance') then coalesce(chosen, by_spec)
    when p_key = 'auth.pause_minutes' then greatest(chosen, by_spec)
    else least(chosen, by_spec)
  end;
end;
$$;

-- last_step changes with every app code; sign_in_events has those. Everything else about an app is logged.
drop trigger audit on public.admin_apps;
create trigger audit after insert or delete or update of factor_id, user_id, name on public.admin_apps
  for each row execute function public.audit_row('factor_id');

-- One job for every admin. In the order of their ids, as everywhere else: two transactions that tell the same
-- admins in different orders could each wait for the other (a deadlock). No test shows this.
create or replace function public.tell_admins(p_kind text, p_about uuid, p_by text) returns void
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

-- Checks the set-up code and binds the set-up to this session, which the password must have opened. All other
-- sessions, every app and every browser mark of the person go, also apps somebody added by direct calls. Until both apps are
-- there the code works again within its hour, and starts over. A wrong code returns false, not an error, or
-- its count would be undone.
create or replace function public.accept_setup_code(p_user uuid, p_session uuid, p_code text) returns boolean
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
  delete from public.browser_marks b where b.user_id = p_user;
  update public.admin_setup s set accepted_at = clock_timestamp(), accepted_session_id = p_session
   where s.user_id = p_user;
  perform set_config('app.actor', '', true);
  return true;
end;
$$;

-- Adds an app that our page enrolled and the service confirmed with a code. During the set-up only in the
-- session that gave the set-up code, and the second app finishes it. Later it uses up a fresh code.
create or replace function public.add_admin_app(p_user uuid, p_session uuid, p_factor uuid, p_name text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  finished boolean;
  changed boolean;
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
  changed := finished;
  if not finished and (select count(*) from public.admin_apps a where a.user_id = p_user) >= 2 then
    changed := true;
    update public.admin_users m set setup_done_at = now() where m.user_id = p_user;
    delete from public.admin_setup s where s.user_id = p_user;
  end if;
  -- The two apps of a set-up are one event, when it is finished.
  if changed then
    perform public.tell_admins('admin_app_changed', p_user, p_user::text);
  end if;
  perform set_config('app.actor', '', true);
end;
$$;

-- Removes an app of this admin with every session opened with it. Uses up a fresh code. The last one stays.
create or replace function public.remove_admin_app(p_user uuid, p_session uuid, p_factor uuid) returns void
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
  perform public.tell_admins('admin_app_changed', p_user, p_user::text);
  perform set_config('app.actor', '', true);
end;
$$;

-- Each code works once: the service itself takes the same one again. One statement, so of two calls at once
-- the second waits and then finds the new step. A step far ahead of the clock can only be a mistake, and would
-- block the app until then.
create or replace function public.use_app_code(p_factor uuid, p_step bigint) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.admin_apps a set last_step = p_step
   where a.factor_id = p_factor and p_step > coalesce(a.last_step, -1)
     and p_step <= floor(extract(epoch from clock_timestamp()) / 30) + 2;
  return found;
end;
$$;

comment on function public.revoke_admin(uuid, uuid) is
  'When the same account is deleted in the sign-in service at the same moment, the two can wait for each '
  'other, and Postgres ends one of them (40P01). What is left is right either way: the person is no admin. '
  'Our server tries once more after 40P01.';
