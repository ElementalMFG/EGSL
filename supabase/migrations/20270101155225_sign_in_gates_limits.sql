-- Limits of sign-in after the review (sign-in and accounts, 006): one visitor cannot use up the emails of the
-- day with pauses, nor strangers keep an admin from the password; `used_up` tells nothing about an address;
-- signing in and deleting a person do not wait for each other.

-- An app code was given in this browser. Only such a mark counts for app codes and set-up codes.
alter table public.browser_marks add column by_app_code boolean not null default false;

-- The tries that count are few, because a paused one is not open. The refused ones can be many, and the count
-- is made under a lock, so it must not walk through them.
drop index public.sign_in_events_address;
drop index public.sign_in_events_email_visitor;
create index sign_in_events_wrong_address on public.sign_in_events (address_hash, kind, at)
  where result in ('open', 'wrong');
create index sign_in_events_wrong_user on public.sign_in_events (user_id, kind, at)
  where result in ('open', 'wrong');
-- For all three limits of emails: the allowance keeps a day's rows below its own number.
create index sign_in_events_email_sent on public.sign_in_events (at)
  where kind = 'email_request' and result = 'ok';
create index jobs_pause_notices on public.jobs (created_at) where kind = 'pause_notice';

-- Which emails go out only after email_gate() let them through, by the kind they have in email_log. The one
-- for `sign_up` is called `account_exists` when the address has an account already.
create function public.email_passes_gate(p_kind text) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_kind in ('sign_in', 'sign_up', 'account_exists', 'reset');
$$;

revoke execute on function public.email_passes_gate(text) from public, anon, authenticated, service_role;

-- As before, with the admins in a fixed order.
create or replace function public.log_email(
  p_kind text,
  p_user_id uuid,
  p_result text,
  p_provider_id text
) returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  written_at timestamptz;
  sent int;
  recipient uuid;
begin
  -- One at a time: two emails at the same moment must not both be told the same number.
  perform pg_advisory_xact_lock(hashtextextended('public.email_log', 0));
  -- Not now(), which is the time before the wait: midnight may have passed.
  written_at := clock_timestamp();

  insert into public.email_log (at, kind, user_id, result, provider_id)
  values (written_at, p_kind, p_user_id, p_result, p_provider_id);

  sent := public.emails_sent_today(written_at);
  if sent * 100 >= public.sign_in_setting('email.daily_allowance') * 80 then
    -- In a fixed order, so that two transactions never wait for each other.
    for recipient in select a.user_id from public.admin_users a order by a.user_id loop
      perform public.enqueue_job('email_allowance',
        format('email_allowance:%s:%s', (public.business_day(written_at)).day, recipient),
        jsonb_build_object('user_id', recipient));
    end loop;
  end if;
  return sent;
end;
$$;

-- The email about a pause, at most one a day for each person and kind: about the password to the person
-- (US6), about app codes to every admin (US1). Nobody is told about codes from emails.
--
-- Strangers cause those about passwords, so they have limits: three a day by one visitor, and none once the
-- emails sent today and the notices still waiting reach half of the allowance. The event stays in the history.
create or replace function public.tell_about_pause(p_event public.sign_in_events, p_now timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  today record;
  job_key text;
  recipient uuid;
begin
  if p_event.user_id is null or p_event.kind not in ('password', 'app_code') then
    return;
  end if;
  select * into today from public.business_day(p_now);
  job_key := format('pause_notice:%s:%s:%s', p_event.kind, p_event.user_id, today.day);

  if p_event.kind = 'app_code' then
    -- In a fixed order, so that two transactions never wait for each other.
    for recipient in select a.user_id from public.admin_users a order by a.user_id loop
      perform public.enqueue_job('pause_notice', job_key || ':' || recipient,
        jsonb_build_object('user_id', recipient, 'about_user_id', p_event.user_id, 'event_id', p_event.id));
    end loop;
    return;
  end if;

  -- Told already: the many tries that follow need not wait for the lock.
  if exists (select 1 from public.jobs j where j.key = job_key) then
    return;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('public.tell_about_pause', 0));
  if (select count(*) from public.jobs j
        join public.sign_in_events e on e.id = (j.payload ->> 'event_id')::bigint
       where j.kind = 'pause_notice' and j.created_at >= today.starts_at
         and e.kind = 'password' and e.ip = p_event.ip) >= 3
     or 2 * (public.emails_sent_today(p_now)
             + (select count(*) from public.jobs j
                 where j.kind = 'pause_notice' and j.state in ('waiting', 'running')))
        >= public.sign_in_setting('email.daily_allowance') then
    return;
  end if;
  perform public.enqueue_job('pause_notice', job_key,
    jsonb_build_object('user_id', p_event.user_id, 'event_id', p_event.id));
end;
$$;

-- As before, but for app codes and set-up codes only a mark from an app code counts.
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
  select m.mark_hash into event.mark_hash
    from public.browser_marks m
   where m.mark_hash = p_mark_hash and m.user_id = p_user_id
     and (m.by_app_code or p_kind not in ('app_code', 'setup_code'));
  event.result := case when public.sign_in_is_paused(event, event.at) then 'paused' else 'open' end;

  insert into public.sign_in_events (at, kind, result, user_id, address_hash, ip, mark_hash)
  values (event.at, event.kind, event.result, event.user_id, event.address_hash, event.ip, event.mark_hash)
  returning id into event.id;

  if event.result = 'paused' then
    perform public.tell_about_pause(event, event.at);
  end if;
  return query select case event.result when 'paused' then 'paused' else 'ok' end, event.id;
end;
$$;

-- Closes the open event with `ok`, `wrong` or `refused` (the service could not judge it). After a success
-- it marks the browser, and returns whether the device is new, which the person is told by email. An event
-- that is closed already stays as it is.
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
      values (p_mark_hash, event.user_id, moment, event.kind = 'app_code')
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

-- `ok`; `quiet`: send nothing and show the same screen; `used_up`: no email can go out today. The allowance
-- comes first, so `used_up` is the same for every address. p_strict: no check against robots was possible.
create or replace function public.email_gate(p_kind text, p_address_hash bytea, p_ip inet, p_strict boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  kept_for_admins constant int := 5;
  -- Half, rounded up.
  divisor constant int := case when p_strict is false then 1 else 2 end;
  per_address_hour constant int := ceil(3.0 / divisor);
  per_visitor_hour constant int := ceil(20.0 / divisor);
  per_visitor_day constant int := ceil(30.0 / divisor);
  moment timestamptz;
  day_start timestamptz;
  answer text;
begin
  if p_address_hash is null or p_ip is null then
    raise exception 'an email request needs its address and its visitor' using errcode = '22023';
  elsif public.email_passes_gate(p_kind) is not true then
    raise exception 'not an email that strangers can ask for' using errcode = '22023';
  end if;

  -- One request at a time, or several at once could each take the last email of the day.
  perform pg_advisory_xact_lock(hashtextextended('public.email_gate', 0));
  moment := clock_timestamp();
  day_start := (public.business_day(moment)).starts_at;

  -- Every request let through counts for the day, whether an email followed or not: that can depend on
  -- whether the address is known. Otherwise only the emails that did not come from here count.
  -- For the limits, too, only requests let through count, or asking on would prolong them for ever.
  answer := case
    when (select count(*) from public.sign_in_events e
           where e.kind = 'email_request' and e.result = 'ok' and e.at >= day_start)
       + (select count(*) from public.email_log l
           where l.result = 'sent' and l.at >= day_start and not public.email_passes_gate(l.kind))
         >= public.sign_in_setting('email.daily_allowance') - kept_for_admins then 'used_up'
    when (select count(*) from public.sign_in_events e
           where e.kind = 'email_request' and e.result = 'ok' and e.address_hash = p_address_hash
             and e.email_kind = p_kind and e.at > moment - interval '1 hour') >= per_address_hour
      or (select count(*) from public.sign_in_events e
           where e.kind = 'email_request' and e.result = 'ok' and e.ip = p_ip
             and e.at > moment - interval '1 hour') >= per_visitor_hour
      or (select count(*) from public.sign_in_events e
           where e.kind = 'email_request' and e.result = 'ok' and e.ip = p_ip
             and e.at >= day_start) >= per_visitor_day then 'quiet'
    else 'ok' end;

  insert into public.sign_in_events (at, kind, result, address_hash, ip, email_kind)
  values (moment, 'email_request', case answer when 'ok' then 'ok' else 'refused' end,
          p_address_hash, p_ip, p_kind);
  return answer;
end;
$$;
