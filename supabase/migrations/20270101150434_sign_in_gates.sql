-- The record of sign-in attempts, the limits and pauses, the limits of emails strangers can ask for, and the
-- clean-up (sign-in and accounts, 006; research R2, R6, R7, R8, R11). Neither table is audited (R13).

create table public.sign_in_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('password', 'code', 'link', 'google', 'apple', 'azure', 'app_code',
    'setup_code', 'email_request', 'password_set', 'sign_out_everywhere')),
  -- `open` counts as wrong until the result is known. `refused`: neither right nor wrong, or for an email
  -- request, that nothing was sent.
  result text not null check (result in ('open', 'ok', 'wrong', 'paused', 'refused')),
  user_id uuid references auth.users (id) on delete set null,
  -- A keyed hash. The length keeps a readable address out.
  address_hash bytea check (octet_length(address_hash) = 32),
  -- An IPv6 address must be the first of its /64, as lib/auth/visitor.ts gives it, or one household would
  -- have any number of counts.
  ip inet not null
    check (family(ip) = 4 or host(ip) = host(network(set_masklen(host(ip)::inet, 64)))),
  device text check (char_length(device) <= 120),
  new_device boolean not null default false,
  -- Set only when the browser carried a mark of this person at that time: such tries count on their own.
  mark_hash bytea check (octet_length(mark_hash) = 32),
  -- Which email was asked for.
  email_kind text check (email_kind ~ '^[a-z][a-z0-9_]{0,59}$'),
  constraint sign_in_events_email_has_kind check ((kind = 'email_request') = (email_kind is not null))
);

create index sign_in_events_address on public.sign_in_events (address_hash, at);
create index sign_in_events_user on public.sign_in_events (user_id, at);
create index sign_in_events_email_visitor on public.sign_in_events (ip, at) where kind = 'email_request';
-- For deleting old rows.
create index sign_in_events_at on public.sign_in_events (at);

-- Browsers in which a person signed in before. The browser has the random value, we only its hash.
create table public.browser_marks (
  mark_hash bytea not null check (octet_length(mark_hash) = 32),
  user_id uuid not null references auth.users (id) on delete cascade,
  last_used_at timestamptz not null default now(),
  primary key (mark_hash, user_id)
);

create index browser_marks_user on public.browser_marks (user_id);
create index browser_marks_last_used on public.browser_marks (last_used_at);

-- Access -------------------------------------------------------------------------------------------

alter table public.sign_in_events enable row level security;
alter table public.browser_marks enable row level security;

revoke all on table public.sign_in_events, public.browser_marks
  from public, anon, authenticated, service_role;
revoke all on sequence public.sign_in_events_id_seq from public, anon, authenticated, service_role;
grant select on table public.sign_in_events to authenticated, service_role;

create policy "people read their own sign-in events" on public.sign_in_events
  for select to authenticated
  using (user_id = (select auth.uid()) and result in ('ok', 'wrong', 'paused')
         and (select public.session_is_live()));
create policy "admins read sign_in_events" on public.sign_in_events
  for select to authenticated using ((select public.is_admin()));
-- Only the functions below use the marks, with the rights of their owner.
create policy "nobody reads or writes browser_marks" on public.browser_marks
  for all to anon, authenticated using (false) with check (false);

-- Settings and days --------------------------------------------------------------------------------

-- A whole number from 1 to 999999 out of the settings. When it is missing or anything else, the value of
-- supabase/seed/10-settings.sql: a typing error must not switch a limit off.
create function public.sign_in_setting(p_key text) returns int
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  fallback int := case p_key
    when 'auth.admin_max_hours' then 12
    when 'auth.admin_idle_minutes' then 120
    when 'auth.customer_idle_days' then 30
    when 'auth.password_tries' then 5
    when 'auth.password_tries_per_address' then 50
    when 'auth.pause_minutes' then 15
    when 'auth.history_days' then 90
    when 'email.daily_allowance' then 100
  end;
begin
  if fallback is null then
    raise exception 'no such setting: %', p_key using errcode = '22023';
  end if;
  return coalesce(
    (select s.value::text::int from public.business_settings s
      where s.key = p_key and s.value::text ~ '^[1-9][0-9]{0,5}$'),
    fallback);
end;
$$;

-- The day of the business that a moment belongs to. The only place that knows when a day begins.
create function public.business_day(p_at timestamptz, out day date, out starts_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  zone text := public.business_timezone();
begin
  day := (p_at at time zone zone)::date;
  starts_at := date_trunc('day', p_at, zone);
end;
$$;

create function public.emails_sent_today(p_now timestamptz) returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.email_log e
   where e.result = 'sent' and e.at >= (select d.starts_at from public.business_day(p_now) d);
$$;

-- As before, and from 80% of the day's allowance on, one job for every admin and day.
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
begin
  -- One at a time: two emails at the same moment must not both be told the same number.
  perform pg_advisory_xact_lock(hashtextextended('public.email_log', 0));
  -- Not now(), which is the time before the wait: midnight may have passed.
  written_at := clock_timestamp();

  insert into public.email_log (at, kind, user_id, result, provider_id)
  values (written_at, p_kind, p_user_id, p_result, p_provider_id);

  sent := public.emails_sent_today(written_at);
  if sent * 100 >= public.sign_in_setting('email.daily_allowance') * 80 then
    perform public.enqueue_job('email_allowance',
              format('email_allowance:%s:%s', (public.business_day(written_at)).day, a.user_id),
              jsonb_build_object('user_id', a.user_id))
       from public.admin_users a;
  end if;
  return sent;
end;
$$;

-- Signing in ---------------------------------------------------------------------------------------

-- Whether tries like this event are paused. Two limits, for each kind on its own:
-- - auth.password_tries wrong ones within auth.pause_minutes, by one visitor for one address, or by one
--   marked browser for its person: paused for as long again, counted from the last of them.
-- - auth.password_tries_per_address wrong ones in an hour by all others together: paused for every browser
--   without the person's mark, until fewer than that lie within the hour.
-- App codes and set-up codes count per person, because no address is typed there.
create function public.sign_in_is_paused(p_event public.sign_in_events, p_now timestamptz) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  by_person boolean := p_event.kind in ('app_code', 'setup_code');
  tries int := public.sign_in_setting('auth.password_tries');
  tries_by_all int := public.sign_in_setting('auth.password_tries_per_address');
  pause interval := make_interval(mins => public.sign_in_setting('auth.pause_minutes'));
  since timestamptz := p_now - greatest(pause * 2, interval '1 hour');
begin
  if p_event.kind not in ('password', 'code', 'app_code', 'setup_code') then
    return false;
  end if;

  return (
    with wrong as (
      select e.id, e.at, e.ip, e.mark_hash from public.sign_in_events e
       where not by_person and e.address_hash = p_event.address_hash
         and e.kind = p_event.kind and e.result in ('open', 'wrong') and e.at > since
      union all
      select e.id, e.at, e.ip, e.mark_hash from public.sign_in_events e
       where by_person and e.user_id = p_event.user_id
         and e.kind = p_event.kind and e.result in ('open', 'wrong') and e.at > since
    ), own as (
      -- Each with the one that began its row of `tries`.
      select w.at, lag(w.at, tries - 1) over (order by w.at, w.id) as first_at
        from wrong w
       where case when p_event.mark_hash is null then w.mark_hash is null and w.ip = p_event.ip
                  else w.mark_hash = p_event.mark_hash end
    )
    select exists (select 1 from own where own.at > p_now - pause and own.at - own.first_at < pause)
        or (p_event.mark_hash is null
            and (select count(*) from wrong w
                  where w.mark_hash is null and w.at > p_now - interval '1 hour') >= tries_by_all)
  );
end;
$$;

-- The email about a pause, at most one a day for each person and kind: about the password to the person
-- (US6), about app codes to every admin (US1). Nobody is told about codes from emails.
create function public.tell_about_pause(p_event public.sign_in_events, p_now timestamptz) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  key text;
begin
  if p_event.user_id is null or p_event.kind not in ('password', 'app_code') then
    return;
  end if;

  key := format('pause_notice:%s:%s:%s', p_event.kind, p_event.user_id, (public.business_day(p_now)).day);
  if p_event.kind = 'password' then
    perform public.enqueue_job('pause_notice', key,
      jsonb_build_object('user_id', p_event.user_id, 'event_id', p_event.id));
  else
    perform public.enqueue_job('pause_notice', key || ':' || a.user_id,
              jsonb_build_object('user_id', a.user_id, 'about_user_id', p_event.user_id,
                                 'event_id', p_event.id))
       from public.admin_users a;
  end if;
end;
$$;

-- Asked before every try: `ok` or `paused`. Writes the event, which sign_in_result() closes. An address
-- without an account takes the same way: p_user_id is null then, and nobody can be told about a pause.
create function public.sign_in_gate(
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
    from public.browser_marks m where m.mark_hash = p_mark_hash and m.user_id = p_user_id;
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
create function public.sign_in_result(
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
  signs_in boolean;
  for_admin boolean;
begin
  if p_result is null or p_result not in ('ok', 'wrong', 'refused') then
    raise exception 'a result is ok, wrong or refused' using errcode = '22023';
  end if;
  select * into event from public.sign_in_events e where e.id = p_event_id for update;
  if not found then
    raise exception 'no such sign-in event' using errcode = 'P0002';
  elsif event.result <> 'open' then
    return event.new_device;
  end if;

  -- The person of an app code is the one the gate counted for.
  if event.kind not in ('app_code', 'setup_code') then
    event.user_id := coalesce(p_user_id, event.user_id);
  end if;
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

    -- A mark lifts the limit of all visitors together. An admin's password or mailbox alone must not give
    -- one, or whoever has it could go through the app codes with ever new browsers.
    for_admin := exists (select 1 from public.admin_users a where a.user_id = event.user_id);
    if p_mark_hash is not null and (event.kind = 'app_code' or (signs_in and not for_admin)) then
      insert into public.browser_marks (mark_hash, user_id, last_used_at)
      values (p_mark_hash, event.user_id, moment)
      on conflict (mark_hash, user_id) do update set last_used_at = excluded.last_used_at;
    end if;
    -- With a mark given, that browser stays: "everywhere else".
    if event.kind = 'sign_out_everywhere' then
      delete from public.browser_marks m
       where m.user_id = event.user_id and m.mark_hash is distinct from p_mark_hash;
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

-- Emails strangers can ask for ---------------------------------------------------------------------

-- `ok`; `quiet`: send nothing and show the same screen; `used_up`: no email can go out today. The allowance
-- comes first, so `used_up` is the same for every address. p_strict: no check against robots was possible.
create function public.email_gate(p_kind text, p_address_hash bytea, p_ip inet, p_strict boolean)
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
  end if;

  -- Always in this order, so that two requests never wait for each other.
  perform pg_advisory_xact_lock(hashtextextended('email:visitor:' || host(p_ip), 0));
  perform pg_advisory_xact_lock(hashtextextended('email:address:' || encode(p_address_hash, 'hex'), 0));
  moment := clock_timestamp();
  day_start := (public.business_day(moment)).starts_at;

  -- Only requests that were let through count, or asking again and again would prolong the limit for ever.
  answer := case
    when public.emails_sent_today(moment)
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

-- Clean-up -----------------------------------------------------------------------------------------

-- Deletes what is past its time. In portions, so that no lock lasts long: what is left goes with the next
-- run. Rows somebody is working on are skipped. The lists are arrays, so that each is made only once.
create function public.clean_up_sign_in() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  history interval := make_interval(days => public.sign_in_setting('auth.history_days'));
  idle interval := make_interval(days => public.sign_in_setting('auth.customer_idle_days'));
begin
  -- A second run at the same moment has nothing to do.
  if not pg_try_advisory_xact_lock(hashtextextended('public.clean_up_sign_in', 0)) then
    return;
  end if;

  delete from public.sign_in_events where id = any (array(
    select e.id from public.sign_in_events e where e.at < now() - history
     order by e.at limit 5000 for update skip locked));

  delete from public.browser_marks m
   using (select old.mark_hash, old.user_id from public.browser_marks old
           where old.last_used_at < now() - interval '400 days'
           order by old.last_used_at limit 5000) as old
   where m.mark_hash = old.mark_hash and m.user_id = old.user_id
     -- Again, for a mark that is being used at this moment.
     and m.last_used_at < now() - interval '400 days';

  delete from public.jobs where id = any (array(
    select j.id from public.jobs j where j.state = 'done' and j.done_at < now() - interval '90 days'
     order by j.done_at limit 5000 for update skip locked));

  delete from public.email_log where id = any (array(
    select e.id from public.email_log e where e.at < now() - interval '90 days'
     order by e.at limit 5000 for update skip locked));

  -- Accounts nobody confirmed. From the last code on, so that nobody loses one that was just sent.
  delete from auth.users where id = any (array(
    select u.id from auth.users u
     where u.confirmed_at is null
       and greatest(u.created_at, u.confirmation_sent_at, u.recovery_sent_at) < now() - interval '7 days'
       and not exists (select 1 from public.admin_users a where a.user_id = u.id)
     order by u.created_at limit 500 for update skip locked));

  -- For everybody: an admin's session ends much sooner anyway. refreshed_at has no time zone and holds UTC.
  delete from auth.sessions where id = any (array(
    select s.id from auth.sessions s
     where greatest(s.created_at, s.refreshed_at at time zone 'UTC') < now() - idle
     order by s.created_at limit 500 for update skip locked));

  perform public.repair_customers();
end;
$$;

-- The send-email hook of the sign-in service (supabase/config.jsonc): it does nothing, so the service can
-- never send an email itself, whoever calls it. We send every email (R2).
create function public.auth_sends_nothing(event jsonb) returns jsonb
language sql
immutable
set search_path = ''
as $$
  select '{}'::jsonb;
$$;

revoke execute on function
  public.sign_in_setting(text),
  public.business_day(timestamptz),
  public.emails_sent_today(timestamptz),
  public.sign_in_is_paused(public.sign_in_events, timestamptz),
  public.tell_about_pause(public.sign_in_events, timestamptz),
  public.sign_in_gate(text, bytea, uuid, inet, bytea),
  public.sign_in_result(bigint, text, uuid, text, bytea),
  public.email_gate(text, bytea, inet, boolean),
  public.clean_up_sign_in(),
  public.auth_sends_nothing(jsonb)
  from public, anon, authenticated, service_role;

grant execute on function
  public.sign_in_gate(text, bytea, uuid, inet, bytea),
  public.sign_in_result(bigint, text, uuid, text, bytea),
  public.email_gate(text, bytea, inet, boolean),
  public.clean_up_sign_in()
  to service_role;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.auth_sends_nothing(jsonb) to supabase_auth_admin;
