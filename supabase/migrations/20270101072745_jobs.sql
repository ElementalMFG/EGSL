-- The list of jobs and the log of emails (sign-in and accounts, 006). Later features use both too.
-- Neither table is audited (research R13): only functions write them, and each is a log of its own.

create table public.jobs (
  id bigint generated always as identity primary key,
  -- Which kinds exist is known to the code that runs them.
  kind text not null check (kind ~ '^[a-z][a-z0-9_]{0,59}$'),
  -- Names the event, so that the same one never makes two jobs.
  key text not null unique check (char_length(key) between 1 and 200),
  -- Ids only. The one exception is `address`, for an email to an address that is stored nowhere else.
  payload jsonb not null
    check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 4096),
  state text not null default 'waiting' check (state in ('waiting', 'running', 'done', 'failed')),
  -- Counted when a try begins, so that one whose runner died counts too.
  tries int not null default 0 check (tries >= 0),
  next_try_at timestamptz not null default now(),
  locked_until timestamptz,
  -- No personal data.
  last_error text check (char_length(last_error) <= 500),
  -- Without its address a failed job cannot run again. This remembers that it had one.
  address_removed boolean not null default false,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  constraint jobs_locked_while_running check ((state = 'running') = (locked_until is not null)),
  constraint jobs_done_has_time check ((state = 'done') = (done_at is not null)),
  constraint jobs_ended_without_address
    check (state not in ('done', 'failed') or not payload ? 'address')
);

-- For claim_jobs(). A running job is due again when its lock ends.
create index jobs_due on public.jobs (coalesce(locked_until, next_try_at))
  where state in ('waiting', 'running');
-- For deleting old rows.
create index jobs_done on public.jobs (done_at) where state = 'done';

create table public.email_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check (kind ~ '^[a-z][a-z0-9_]{0,59}$'),
  -- No foreign key: when the account is gone, the email went out all the same. An error here would make
  -- the job send it again.
  user_id uuid,
  result text not null check (result in ('sent', 'failed')),
  provider_id text
);

-- For the count of the day and for deleting old rows.
create index email_log_at on public.email_log (at);

-- Access -------------------------------------------------------------------------------------------

alter table public.jobs enable row level security;
alter table public.email_log enable row level security;

revoke all on table public.jobs, public.email_log from public, anon, authenticated, service_role;
revoke all on sequence public.jobs_id_seq, public.email_log_id_seq
  from public, anon, authenticated, service_role;
grant select on table public.jobs, public.email_log to authenticated, service_role;

create policy "admins read jobs" on public.jobs
  for select to authenticated using ((select public.is_admin()));
create policy "admins read email_log" on public.email_log
  for select to authenticated using ((select public.is_admin()));

-- Jobs ---------------------------------------------------------------------------------------------

-- How long to wait after this many failed tries; null when there is no further try. The only place that
-- knows the pauses, and so the number of tries.
create function public.job_pause(p_tries int) returns interval
language sql
immutable
set search_path = ''
as $$
  select (array[interval '1 minute', interval '5 minutes', interval '30 minutes',
                interval '2 hours', interval '12 hours'])[p_tries];
$$;

-- Returns null when the key exists. For our server and for other security definer functions.
create function public.enqueue_job(
  p_kind text,
  p_key text,
  p_payload jsonb,
  p_at timestamptz default now()
) returns bigint
language sql
security definer
set search_path = ''
as $$
  insert into public.jobs (kind, key, payload, next_try_at)
  values (p_kind, p_key, p_payload, p_at)
  on conflict (key) do nothing
  returning id;
$$;

-- Takes up to p_limit due jobs for ten minutes. Runners at the same moment skip each other's rows.
create function public.claim_jobs(p_limit int) returns setof public.jobs
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Null would mean no limit at all.
  if p_limit is null or p_limit < 1 then
    raise exception 'the limit must be at least 1' using errcode = '22023';
  end if;

  -- The runner died during the last try: give up, or the job would come back for ever.
  with lost as materialized (
    select j.id from public.jobs j
     where j.state = 'running' and coalesce(j.locked_until, j.next_try_at) <= now()
       and public.job_pause(j.tries) is null
       for update skip locked
  )
  update public.jobs j
     set state = 'failed', locked_until = null, last_error = 'the last try did not finish',
         address_removed = j.address_removed or j.payload ? 'address', payload = j.payload - 'address'
    from lost
   where j.id = lost.id;

  -- Materialized, so that the rows are chosen and locked once. The lost ones another runner is just
  -- giving up are left out here too.
  return query
    with due as materialized (
      select j.id, coalesce(j.locked_until, j.next_try_at) as due_at
        from public.jobs j
       where j.state in ('waiting', 'running')
         and coalesce(j.locked_until, j.next_try_at) <= now()
         and (j.state = 'waiting' or public.job_pause(j.tries) is not null)
       order by coalesce(j.locked_until, j.next_try_at), j.id
       limit p_limit
         for update skip locked
    ), claimed as (
      update public.jobs j
         set state = 'running', tries = j.tries + 1, locked_until = now() + interval '10 minutes',
             last_error = case when j.state = 'running' then 'the try before did not finish'
                               else j.last_error end
        from due
       where j.id = due.id
      returning j.*
    )
    select claimed.* from claimed join due using (id) order by due.due_at, due.id;
end;
$$;

-- Ends a try: no error means done. Returns the state afterwards. A job that is not running stays as it
-- is, and one that does not exist gives null.
create function public.finish_job(p_id bigint, p_error text) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  job public.jobs;
  new_state text;
begin
  select * into job from public.jobs j where j.id = p_id for update;
  if job.state is distinct from 'running' then
    return job.state;
  end if;

  new_state := case when p_error is null then 'done'
                    when public.job_pause(job.tries) is null then 'failed'
                    else 'waiting' end;

  update public.jobs j
     set state = new_state,
         locked_until = null,
         last_error = left(p_error, 500),
         next_try_at = case when new_state = 'waiting' then now() + public.job_pause(job.tries)
                            else j.next_try_at end,
         done_at = case when new_state = 'done' then now() end,
         payload = case when new_state = 'waiting' then j.payload else j.payload - 'address' end,
         address_removed = new_state <> 'waiting' and j.payload ? 'address'
   where j.id = p_id;
  return new_state;
end;
$$;

-- "Retry" of an admin on a failed job: due now, with all its tries again. The old error stays until the
-- next result. Each refusal is an error, so that a screen cannot take it for a success.
create function public.retry_job(p_id bigint) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  job public.jobs;
begin
  if not public.is_admin() then
    raise exception 'only an admin can retry a job' using errcode = '42501';
  end if;

  select * into job from public.jobs j where j.id = p_id for update;
  if not found then
    raise exception 'no such job' using errcode = 'P0002';
  elsif job.state <> 'failed' then
    raise exception 'this job has not failed' using errcode = '55000';
  elsif job.address_removed then
    raise exception 'the address of this job was removed, so it cannot be sent again'
      using errcode = '55000';
  end if;

  update public.jobs j set state = 'waiting', tries = 0, next_try_at = now() where j.id = p_id;
end;
$$;

-- Emails -------------------------------------------------------------------------------------------

-- The business's time zone from the settings; UTC while it is missing or is not a time zone.
create function public.business_timezone() returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  zone text;
begin
  select s.value #>> '{}' into zone
    from public.business_settings s
   where s.key = 'business.timezone' and s.status = 'set' and jsonb_typeof(s.value) = 'string';
  perform now() at time zone zone;
  return coalesce(zone, 'UTC');
exception when invalid_parameter_value then
  raise warning 'the setting business.timezone is not a time zone: UTC is used';
  return 'UTC';
end;
$$;

-- Writes down one attempt and returns how many emails were sent today, this one included.
create function public.log_email(p_kind text, p_user_id uuid, p_result text, p_provider_id text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- One at a time: two emails at the same moment must not both be told the same number, or the number
  -- that raises the alarm could be passed over.
  perform pg_advisory_xact_lock(hashtextextended('public.email_log', 0));

  insert into public.email_log (kind, user_id, result, provider_id)
  values (p_kind, p_user_id, p_result, p_provider_id);

  return (select count(*) from public.email_log e
           where e.result = 'sent' and e.at >= date_trunc('day', now(), public.business_timezone()));
end;
$$;

revoke execute on function
  public.job_pause(int),
  public.enqueue_job(text, text, jsonb, timestamptz),
  public.claim_jobs(int),
  public.finish_job(bigint, text),
  public.retry_job(bigint),
  public.business_timezone(),
  public.log_email(text, uuid, text, text)
  from public, anon, authenticated, service_role;

grant execute on function
  public.enqueue_job(text, text, jsonb, timestamptz),
  public.claim_jobs(int),
  public.finish_job(bigint, text),
  public.log_email(text, uuid, text, text)
  to service_role;
grant execute on function public.retry_job(bigint) to authenticated;
