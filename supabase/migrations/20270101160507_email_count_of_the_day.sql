-- Sign-in and accounts (006), after the review: the emails of the day are counted so that the moment they are
-- used up is the same for known and unknown addresses, the job about code apps says what changed, and
-- settings cannot be so strict that they lock people out.

-- What counts for the day: every request that email_gate() let through, whether an email followed or not,
-- and the other emails that were sent. Left out are those that only known addresses can cause: notices about
-- pauses and the alarm at 80%. Otherwise `used_up` would come sooner for known addresses. Our server asks
-- for the number too: from 50 on, everybody gets the check against robots (research R8).
create function public.email_requests_today() returns int
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  day_start timestamptz := (public.business_day(clock_timestamp())).starts_at;
begin
  return (select count(*) from public.sign_in_events e
           where e.kind = 'email_request' and e.result = 'ok' and e.at >= day_start)
       + (select count(*) from public.email_log l
           where l.result = 'sent' and l.at >= day_start and not public.email_passes_gate(l.kind)
             and l.kind not in ('pause_notice', 'email_allowance'));
end;
$$;

revoke execute on function public.email_requests_today() from public, anon, authenticated, service_role;
grant execute on function public.email_requests_today() to service_role;

-- `ok`; `quiet`: send nothing and show the same screen; `used_up`: no email can go out today. The allowance
-- comes first, so `used_up` is the same for every address. p_strict: no check against robots was possible.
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

  -- Kept back: 10 for notices about pauses and 5 for admins. Of an allowance below 20 that would leave too
  -- little or nothing, so strangers always have a quarter of it, rounded up.
  --
  -- Only requests let through count for the limits, or asking on would prolong them for ever.
  answer := case
    when public.email_requests_today() >= greatest(allowance - 15, ceil(allowance / 4.0)) then 'used_up'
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

-- The email about a pause, at most one a day for each person and kind: about the password to the person
-- (US6), about app codes to every admin (US1). Nobody is told about codes from emails.
--
-- Strangers cause those about passwords, so they have limits: three a day by one visitor and ten in all, or a
-- quarter of an allowance below 40. The event stays in the history.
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
  by_all int;
  by_visitor int;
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
  -- The keys of the notices about app codes begin in another way: those do not count here.
  select count(*), count(*) filter (where e.ip = p_event.ip) into by_all, by_visitor
    from public.jobs j
    left join public.sign_in_events e on e.id = (j.payload ->> 'event_id')::bigint
   where j.kind = 'pause_notice' and j.created_at >= today.starts_at
     and starts_with(j.key, 'pause_notice:password:');
  if by_visitor >= 3 or by_all >= least(10, public.sign_in_setting('email.daily_allowance') / 4) then
    return;
  end if;
  perform public.enqueue_job('pause_notice', job_key,
    jsonb_build_object('user_id', p_event.user_id, 'event_id', p_event.id));
end;
$$;

-- As before, with a word for what changed, where the kind does not say it. Dropped, not replaced: with
-- another parameter the old one would stay beside it.
drop function public.tell_admins(text, uuid, text);
create function public.tell_admins(p_kind text, p_about uuid, p_by text, p_change text default null)
returns void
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
      jsonb_strip_nulls(jsonb_build_object('user_id', recipient, 'about_user_id', p_about, 'by', p_by,
                                            'change', p_change)));
  end loop;
end;
$$;

revoke execute on function public.tell_admins(text, uuid, text, text)
  from public, anon, authenticated, service_role;

-- As before. The change is `added`, or `finished` for the two apps of a set-up.
create or replace function public.add_admin_app(p_user uuid, p_session uuid, p_factor uuid, p_name text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  finished boolean;
  change text;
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

-- As before. The change is `removed`.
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
  perform public.tell_admins('admin_app_changed', p_user, p_user::text, 'removed');
  perform set_config('app.actor', '', true);
end;
$$;

-- As before: settings can only be stricter than the spec. Two of them have an end on that side too:
-- - A pause lasts a day at most. Its length is also the time in which wrong tries count together, so a few
--   typing errors over weeks would pause a person for months.
-- - An admin session may rest for 5 minutes at least. touch_admin_session() writes once a minute, so with 1 it
--   would end in the middle of the work.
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
    when p_key = 'auth.pause_minutes' then least(greatest(chosen, by_spec), 1440)
    when p_key = 'auth.admin_idle_minutes' then greatest(least(chosen, by_spec), 5)
    else least(chosen, by_spec)
  end;
end;
$$;
