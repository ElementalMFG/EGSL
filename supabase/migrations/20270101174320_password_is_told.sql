-- Sign-in and accounts (006, US3 scenario 6): a changed password is always told. The database does it in the
-- transaction of the sign-in service, so nothing is lost when our server gets no answer or dies.

-- Whether the mark that the gate saw had been given by an app code. sign_in_result() needs it after
-- follow_password() has deleted the marks.
alter table public.sign_in_events add column by_app_code boolean not null default false;

-- Notes when the password was set, ends the marks of all browsers and tells the person. sign_in_result()
-- gives the browser that set the password its mark again. If that call fails, that browser counts as new too.
--
-- The first password of an account less than an hour old is part of registering and is not told.
--
-- Known limit: the sign-in service (Auth v2.200.0) also writes this column when it only stores the same
-- password in another form. That happens at a sign-in with the password, once for each person, after its
-- database encryption (GOTRUE_SECURITY_DB_ENCRYPTION_*) is switched on or its key id changes. Both are off
-- here. Each person would then be told without a cause, and all their browsers would count as new: drop or
-- disable this trigger for that time. The database cannot tell such a write from a change. Without that
-- encryption a sign-in never writes the column: a hash of another bcrypt cost is renewed in memory only.
create function public.follow_password() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  registers boolean;
begin
  -- The same order as in sign_in_result(): the person, whom the update has locked, then their marks. A
  -- sign-in that is being written down is waited for, or its mark would stay.
  perform pg_advisory_xact_lock(hashtextextended('sign_in:marks:' || new.id, 0));
  delete from public.browser_marks m where m.user_id = new.id;

  -- Without a row in customers it stays null, and the person is told.
  select c.password_set_at is null and c.created_at > now() - interval '1 hour' into registers
    from public.customers c where c.id = new.id for update;
  update public.customers c set password_set_at = now() where c.id = new.id;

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

revoke execute on function public.follow_password() from public, anon, authenticated, service_role;

-- For every way: our own page, the admin API and a direct call to the service. An empty or missing password
-- is none.
create trigger password_is_told
  after update of encrypted_password on auth.users
  for each row
  when (new.encrypted_password <> '' and new.encrypted_password is distinct from old.encrypted_password)
  execute function public.follow_password();

-- service_role keeps its right to write customers.password_set_at until lib/auth/service.ts no longer does.
-- Then a later migration can take it back:
--   revoke update (password_set_at) on table public.customers from service_role;

-- As before, and the event remembers whether the mark was given by an app code.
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
  select m.mark_hash, m.by_app_code into event.mark_hash, event.by_app_code
    from public.browser_marks m
   where m.mark_hash = p_mark_hash and m.user_id = p_user_id
     and (m.by_app_code or p_kind not in ('app_code', 'setup_code'));
  event.result := case when public.sign_in_is_paused(event, event.at) then 'paused' else 'open' end;

  insert into public.sign_in_events (at, kind, result, user_id, address_hash, ip, mark_hash, by_app_code)
  values (event.at, event.kind, event.result, event.user_id, event.address_hash, event.ip, event.mark_hash,
          coalesce(event.by_app_code, false))
  returning id into event.id;

  if event.result = 'paused' then
    perform public.tell_about_pause(event, event.at);
  end if;
  return query select case event.result when 'paused' then 'paused' else 'ok' end, event.id;
end;
$$;

-- As before, but a new password gives this browser the kind of mark that it had at the gate.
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
    if p_mark_hash is not null and (signs_in or event.kind in ('app_code', 'password_set')) then
      insert into public.browser_marks as m (mark_hash, user_id, last_used_at, by_app_code)
      values (p_mark_hash, event.user_id, moment,
              -- follow_password() has deleted the mark of this browser. The gate saw it before.
              event.kind = 'app_code'
              or (event.kind = 'password_set' and event.by_app_code and event.mark_hash = p_mark_hash))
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
