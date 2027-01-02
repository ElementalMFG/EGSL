-- Sign-in and accounts (006), from the security review: notices that people can cause themselves have a limit (FR-028).
-- They count as used emails (email_requests_today), so one account that signs in from ever new browsers could have
-- used up the day for everybody.

-- An email about somebody's own account, at most three of a kind a day: the UTC day, by which the allowance goes.
-- What happened stays in the history. Jobs count whatever became of them. Call it with a lock on the
-- person for this kind (two of them have that of the marks), or two events at the same moment would not see each other.
create function public.tell_person(p_kind text, p_key text, p_payload jsonb) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.jobs j
       where j.kind = p_kind and j.payload ->> 'user_id' = p_payload ->> 'user_id'
         and j.created_at >= (public.email_day(clock_timestamp())).starts_at) < 3 then
    perform public.enqueue_job(p_kind, p_key, p_payload);
  end if;
end;
$$;

revoke execute on function public.tell_person(text, text, jsonb) from public, anon, authenticated, service_role;

create index jobs_of_a_person on public.jobs (kind, (payload ->> 'user_id'), created_at);

-- As before, with tell_person().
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
    perform public.tell_person('new_device', 'new_device:' || event.id,
      jsonb_build_object('user_id', event.user_id, 'event_id', event.id));
  end if;
  -- The pause begins here. Told now, as there may be no further try.
  if p_result = 'wrong' and public.sign_in_is_paused(event, moment) then
    perform public.tell_about_pause(event, moment);
  end if;
  return event.new_device;
end;
$$;

-- The same.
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
    perform public.tell_person('password_changed',
      format('password_changed:%s:%s', new.id,
             to_char(clock_timestamp() at time zone 'UTC', 'YYYYMMDDHH24MISSUS')),
      jsonb_build_object('user_id', new.id));
  end if;
  return null;
end;
$$;

-- The same, and with a lock.
create or replace function public.tell_added_provider() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from auth.users u where u.id = new.user_id and u.email_confirmed_at is not null) then
    -- Of its own. The service changes the person after this, so the lock of the marks would come in the wrong order.
    perform pg_advisory_xact_lock(hashtextextended('provider_added:' || new.user_id, 0));
    perform public.tell_person('provider_added', 'provider_added:' || new.id,
      jsonb_build_object('user_id', new.user_id, 'provider', new.provider));
  end if;
  return null;
exception when others then
  -- This runs inside signing in, which a missing email must not stop.
  raise warning 'provider_added: no job for user %, sqlstate %', new.user_id, sqlstate;
  return null;
end;
$$;

-- As before, and a visitor without a passed check against robots stops 20 emails earlier.
create or replace function public.email_gate(p_kind text, p_address_hash bytea, p_ip inet, p_strict boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowance constant int := public.sign_in_setting('email.daily_allowance');
  -- Half, rounded up.
  divisor constant int := case when p_strict is false then 1 else 2 end;
  -- Kept back: 10 for notices about pauses and 5 for admins. And 20 that only a visitor who passed the check against
  -- robots, or was not due for it, can use: the others cannot take the whole day from them.
  kept_back constant int := 15 + case when p_strict is false then 0 else 20 end;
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

  -- Of a small allowance that would leave too little or nothing, so strangers always have a quarter of it, rounded
  -- up.
  --
  -- Only requests let through count for the limits, or asking on would prolong them for ever.
  answer := case
    when public.email_requests_today() >= greatest(allowance - kept_back, ceil(allowance / 4.0)) then 'used_up'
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
