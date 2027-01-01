-- Sign-in and accounts (006), after the review of the password notice: one order of locks, a first password is
-- told unless it is set on our page right after registering, and no mark of a browser survives a change.

-- Every change to somebody's sessions, apps or marks begins with this, before lock_admins(). The sign-in
-- service locks the person first, too, when it changes a password or deletes an account. In another order two
-- of them wait for each other, and the database ends one (40P01).
--
-- After it no sign-in of this person is being written down, so its mark is seen and can be deleted.
create function public.lock_person(p_user uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from auth.users u where u.id = p_user for no key update;
  perform pg_advisory_xact_lock(hashtextextended('sign_in:marks:' || p_user, 0));
end;
$$;

revoke execute on function public.lock_person(uuid) from public, anon, authenticated, service_role;

-- Deletes the marks of a person's browsers when their admin access ends or begins anew. A try that is still
-- open must not bring back a mark that counts for app codes. Call lock_person() first.
create function public.forget_browsers(p_user uuid) returns void
language sql
security definer
set search_path = ''
as $$
  update public.sign_in_events e set by_app_code = false
   where e.user_id = p_user and e.result = 'open' and e.by_app_code;
  delete from public.browser_marks b where b.user_id = p_user;
$$;

revoke execute on function public.forget_browsers(uuid) from public, anon, authenticated, service_role;

comment on column public.sign_in_events.by_app_code is
  'Whether a success may give a mark that counts for app codes: an app code, or a new password in a browser that had such a mark at the gate';

-- As before, but it locks the person first.
create or replace function public.change_customer_email(p_user uuid, p_actor uuid, p_old_address text) returns void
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
  perform public.lock_person(p_user);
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

-- As before, but it locks the person first and ends open tries.
create or replace function public.start_admin_setup(p_user uuid) returns text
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

  perform public.lock_person(p_user);
  delete from public.admin_apps a where a.user_id = p_user;
  delete from auth.mfa_factors f where f.user_id = p_user;
  delete from auth.sessions s where s.user_id = p_user;
  perform public.forget_browsers(p_user);

  insert into public.admin_setup (user_id, code_hash, expires_at)
  values (p_user, public.setup_code_hash(p_user, code), clock_timestamp() + interval '1 hour')
  on conflict (user_id) do update
    set code_hash = excluded.code_hash, expires_at = excluded.expires_at, tries = 0,
        accepted_at = null, accepted_session_id = null;
  return code;
end;
$$;

-- The same.
create or replace function public.revoke_admin(p_user uuid, p_actor uuid default null) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid;
begin
  perform public.lock_person(p_user);
  actor := public.begin_admin_change(p_actor);
  if not exists (select 1 from public.admin_users m where m.user_id = p_user) then
    raise exception 'this person is no admin' using errcode = 'P0002';
  end if;
  -- First, so that the removed admin hears of it too.
  perform public.tell_admins('admin_removed', p_user, coalesce(actor::text, 'server'));

  delete from public.admin_users m where m.user_id = p_user;
  delete from auth.mfa_factors f where f.user_id = p_user;
  delete from auth.sessions s where s.user_id = p_user;
  perform public.forget_browsers(p_user);
  perform set_config('app.actor', '', true);
end;
$$;

-- The same.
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
  perform public.lock_person(p_user);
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
  perform public.forget_browsers(p_user);
  update public.admin_setup s set accepted_at = clock_timestamp(), accepted_session_id = p_session
   where s.user_id = p_user;
  perform set_config('app.actor', '', true);
  return true;
end;
$$;

-- As before, but it locks the person first. So do the next two.
create or replace function public.reset_admin_apps(p_user uuid, p_actor uuid default null) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid;
  new_code text;
begin
  perform public.lock_person(p_user);
  actor := public.begin_admin_change(p_actor);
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

create or replace function public.remove_admin_app(p_user uuid, p_session uuid, p_factor uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_person(p_user);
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
  perform public.tell_admins('admin_app_changed', p_user, p_user::text, 'removed');
  perform set_config('app.actor', '', true);
end;
$$;

create or replace function public.add_admin_app(p_user uuid, p_session uuid, p_factor uuid, p_name text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  finished boolean;
  change text;
begin
  perform public.lock_person(p_user);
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
  change := case when finished then 'added' end;
  if not finished and (select count(*) from public.admin_apps a where a.user_id = p_user) >= 2 then
    change := 'finished';
    update public.admin_users m set setup_done_at = now() where m.user_id = p_user;
    delete from public.admin_setup s where s.user_id = p_user;
  end if;
  -- The two apps of a set-up are one event, when it is finished.
  if change is not null then
    perform public.tell_admins('admin_app_changed', p_user, p_user::text, change);
  end if;
  perform set_config('app.actor', '', true);
end;
$$;

-- As before, but an app code is noted in by_app_code, too, so that forget_browsers() can take it back.
create or replace function public.sign_in_gate(
  p_kind text,
  p_address_hash bytea,
  p_user_id uuid,
  p_ip inet,
  p_mark_hash bytea
) returns table (decision text, event_id bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  event public.sign_in_events;
begin
  if p_kind = 'email_request'
     or (p_kind in ('password', 'code') and p_address_hash is null)
     or (p_kind in ('app_code', 'setup_code') and p_user_id is null) then
    raise exception 'a try needs its address or its person, and an email request has email_gate()'
      using errcode = '22023';
  end if;

  -- One at a time for one address or person, or tries at the same moment would not see each other.
  -- Without either there is nothing to count: null takes no lock.
  perform pg_advisory_xact_lock(hashtextextended(
    case when p_kind in ('app_code', 'setup_code') then 'sign_in:person:' || p_user_id
         else 'sign_in:address:' || encode(p_address_hash, 'hex') end, 0));
  -- Not now(), which is the time before the wait.
  event.at := clock_timestamp();
  event.kind := p_kind;
  event.user_id := p_user_id;
  event.address_hash := p_address_hash;
  event.ip := p_ip;
  -- These two may give a mark of an app code. forget_browsers() must see their event, or come first.
  if p_kind in ('app_code', 'password_set') and p_user_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('sign_in:marks:' || p_user_id, 0));
  end if;
  select m.mark_hash, m.by_app_code into event.mark_hash, event.by_app_code
    from public.browser_marks m
   where m.mark_hash = p_mark_hash and m.user_id = p_user_id
     and (m.by_app_code or p_kind not in ('app_code', 'setup_code'));
  event.by_app_code := p_kind = 'app_code' or (p_kind = 'password_set' and coalesce(event.by_app_code, false));
  event.result := case when public.sign_in_is_paused(event, event.at) then 'paused' else 'open' end;

  insert into public.sign_in_events (at, kind, result, user_id, address_hash, ip, mark_hash, by_app_code)
  values (event.at, event.kind, event.result, event.user_id, event.address_hash, event.ip, event.mark_hash,
          event.by_app_code)
  returning id into event.id;

  if event.result = 'paused' then
    perform public.tell_about_pause(event, event.at);
  end if;
  return query select case event.result when 'paused' then 'paused' else 'ok' end, event.id;
end;
$$;

-- As before, but a try from before the last change of the password gives no mark, and a mark for app codes
-- needs the person of the gate.
create or replace function public.sign_in_result(
  p_event_id bigint,
  p_result text,
  p_user_id uuid,
  p_device text,
  p_mark_hash bytea
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  event public.sign_in_events;
  moment timestamptz := clock_timestamp();
  person uuid;
  signs_in boolean;
  for_app_codes boolean;
begin
  if p_result is null or p_result not in ('ok', 'wrong', 'refused') then
    raise exception 'a result is ok, wrong or refused' using errcode = '22023';
  end if;
  select * into event from public.sign_in_events e where e.id = p_event_id;
  if not found then
    raise exception 'no such sign-in event' using errcode = 'P0002';
  end if;
  -- The person of an app code is the one the gate counted for.
  person := case when event.kind in ('app_code', 'setup_code') then event.user_id
                 else coalesce(p_user_id, event.user_id) end;

  -- Always in this order: the person, their marks, the event. Deleting a person locks them first and then
  -- wants the other two. Somebody deleted meanwhile is nobody here.
  select u.id into person from auth.users u where u.id = person for key share;
  if p_result = 'ok' then
    perform pg_advisory_xact_lock(hashtextextended('sign_in:marks:' || person, 0));
  end if;
  select * into event from public.sign_in_events e where e.id = p_event_id for update;
  if event.result is distinct from 'open' then
    return coalesce(event.new_device, false);
  end if;
  -- A new password gives this browser the kind of mark it had at the gate: follow_password() has deleted it.
  -- Only to the person of the gate, whose mark it was.
  for_app_codes := event.by_app_code and event.user_id is not distinct from person
                 and (event.kind = 'app_code' or event.mark_hash is not distinct from p_mark_hash);
  event.user_id := person;
  if p_result = 'ok' and event.user_id is null then
    raise exception 'a success needs its person' using errcode = '22023';
  end if;
  event.result := p_result;
  event.device := nullif(left(btrim(p_device), 120), '');
  signs_in := event.kind in ('password', 'code', 'link', 'google', 'apple', 'azure');

  if p_result = 'ok' then
    event.new_device :=
      signs_in
      and not exists (select 1 from public.browser_marks m
                       where m.mark_hash = p_mark_hash and m.user_id = event.user_id)
      -- The first sign-in of a person is not new. But an account older than the history only looks as if it
      -- were the first time.
      and (exists (select 1 from public.sign_in_events e where e.user_id = event.user_id and e.result = 'ok')
           or exists (select 1 from public.browser_marks m where m.user_id = event.user_id)
           or exists (select 1 from auth.users u
                       where u.id = event.user_id
                         and u.email_confirmed_at
                             < moment - make_interval(days => public.sign_in_setting('auth.history_days'))));

    -- A new password and "sign out everywhere" end the other browsers. With a mark given, that one stays:
    -- "everywhere else".
    if event.kind in ('sign_out_everywhere', 'password_set') then
      delete from public.browser_marks m
       where m.user_id = event.user_id and m.mark_hash is distinct from p_mark_hash;
    end if;
    -- Any way of signing in marks the browser, also an admin's: strangers cannot pause the password there.
    -- Only an app code makes the mark count for app codes, or whoever has an admin's password or mailbox
    -- could go through them with ever new browsers.
    --
    -- A try that began before the last change of the password gives none: it may have used the old one.
    if p_mark_hash is not null and (signs_in or event.kind in ('app_code', 'password_set'))
       and (event.kind = 'password_set'
            or not exists (select 1 from public.customers c
                            where c.id = event.user_id and c.password_set_at > event.at)) then
      insert into public.browser_marks as m (mark_hash, user_id, last_used_at, by_app_code)
      values (p_mark_hash, event.user_id, moment, for_app_codes)
      on conflict (mark_hash, user_id) do update
        set last_used_at = excluded.last_used_at, by_app_code = m.by_app_code or excluded.by_app_code;
    end if;
  end if;

  update public.sign_in_events e
     set result = event.result, user_id = event.user_id, device = event.device, new_device = event.new_device
   where e.id = event.id;

  if event.new_device then
    perform public.enqueue_job('new_device', 'new_device:' || event.id,
      jsonb_build_object('user_id', event.user_id, 'event_id', event.id));
  end if;
  -- The pause begins here. Told now, as there may be no further try.
  if p_result = 'wrong' and public.sign_in_is_paused(event, moment) then
    perform public.tell_about_pause(event, moment);
  end if;
  return event.new_device;
end;
$$;

-- As before, but a first password is told too, unless the person is registering on our page: our gate was asked
-- in the last minute, and the address was confirmed in the last 15. A direct call to the service is always told.
--
-- The time of confirming counts, not that of the account: an account can wait unconfirmed for days, as anybody
-- can ask for a code for any address. Nor does that of customers: repair_customers() can make that row anew.
--
-- customers.password_set_at stays null for an account that the admin API creates with a password. Auth
-- v2.200.0 makes up a random password when none is given there, and in generateLink() for a new address. It
-- stores all of them in the same way, so the database cannot tell which one a person chose.
create or replace function public.follow_password() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  registers boolean;
begin
  -- The update has locked the person already. A sign-in that is being written down is waited for, or its mark
  -- would stay.
  perform public.lock_person(new.id);
  delete from public.browser_marks m where m.user_id = new.id;

  -- Without a row in customers it stays null, and the person is told.
  select c.password_set_at is null
         and new.email_confirmed_at > clock_timestamp() - interval '15 minutes'
         and exists (select 1 from public.sign_in_events e
                      where e.user_id = new.id and e.kind = 'password_set' and e.result = 'open'
                        and e.at > clock_timestamp() - interval '1 minute')
    into registers
    from public.customers c where c.id = new.id for update;
  -- Not now(): sign_in_result() compares it with the times of the gate.
  update public.customers c set password_set_at = clock_timestamp() where c.id = new.id;

  if registers is not true then
    -- Unique for the change: the update locks the person, so there is one at a time.
    perform public.enqueue_job('password_changed',
      format('password_changed:%s:%s', new.id,
             to_char(clock_timestamp() at time zone 'UTC', 'YYYYMMDDHH24MISSUS')),
      jsonb_build_object('user_id', new.id));
  end if;
  return null;
end;
$$;

-- Only follow_password() writes it now.
revoke update (password_set_at) on table public.customers from service_role;
