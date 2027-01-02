-- Sign-in and accounts (006): the allowance of emails goes by the UTC day. The quota of the email service
-- (Resend) is "a UTC calendar day (00:00-24:00 UTC)". By the day of the business, an evening and the next
-- morning could use up one quota without a warning and without `used_up`, and codes would not arrive.
--
-- Limits for a visitor or a person stay on the day of the business. email_gate() needs no change: it takes the
-- allowance from email_requests_today(), and its own day only limits the visitor.

-- The only place that knows when the day of the allowance begins.
create function public.email_day(p_at timestamptz, out day date, out starts_at timestamptz)
language sql
stable
set search_path = ''
as $$
  select (p_at at time zone 'UTC')::date, date_trunc('day', p_at, 'UTC');
$$;

revoke execute on function public.email_day(timestamptz) from public, anon, authenticated, service_role;

create or replace function public.emails_sent_today(p_now timestamptz) returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.email_log e
   where e.result = 'sent' and e.at >= (select d.starts_at from public.email_day(p_now) d);
$$;

-- As before, by the day of the allowance: every request that email_gate() let through, and the other emails
-- that were sent, without those that only known addresses can cause.
create or replace function public.email_requests_today() returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  day_start timestamptz := (public.email_day(clock_timestamp())).starts_at;
begin
  return (select count(*) from public.sign_in_events e
           where e.kind = 'email_request' and e.result = 'ok' and e.at >= day_start)
       + (select count(*) from public.email_log l
           where l.result = 'sent' and l.at >= day_start and not public.email_passes_gate(l.kind)
             and l.kind not in ('pause_notice', 'email_allowance'));
end;
$$;

-- As before. The alarm at 80% comes once for each day of the allowance.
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
        format('email_allowance:%s:%s', (public.email_day(written_at)).day, recipient),
        jsonb_build_object('user_id', recipient));
    end loop;
  end if;
  return sent;
end;
$$;

-- As before: at most one a day for each person and kind, and three by one visitor, by the day of the business.
-- The limit of ten in all goes by the day of the allowance: the emails kept for these notices are counted so.
create or replace function public.tell_about_pause(p_event public.sign_in_events, p_now timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  today record;
  -- The ten in all protect the allowance, so they go by its day.
  allowance_from timestamptz := (public.email_day(p_now)).starts_at;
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
  select count(*) filter (where j.created_at >= allowance_from),
         count(*) filter (where j.created_at >= today.starts_at and e.ip = p_event.ip)
    into by_all, by_visitor
    from public.jobs j
    left join public.sign_in_events e on e.id = (j.payload ->> 'event_id')::bigint
   where j.kind = 'pause_notice' and j.created_at >= least(today.starts_at, allowance_from)
     and starts_with(j.key, 'pause_notice:password:');
  if by_visitor >= 3 or by_all >= least(10, public.sign_in_setting('email.daily_allowance') / 4) then
    return;
  end if;
  perform public.enqueue_job('pause_notice', job_key,
    jsonb_build_object('user_id', p_event.user_id, 'event_id', p_event.id));
end;
$$;
