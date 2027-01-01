-- Jobs and the log of emails, after review (sign-in and accounts, 006): a finished job names its try, one
-- job can be claimed by its id, and an email is counted on the day it is written down.

-- A key is kept for as long as its job and goes to the email service, so it holds no address.
alter table public.jobs add constraint jobs_key_without_address check (key !~ '@');

-- Dropped, not replaced: with other parameters, the old ones would stay beside the new ones.
drop function public.claim_jobs(int);
drop function public.finish_job(bigint, text);

-- Takes up to p_limit due jobs for ten minutes. Runners at the same moment skip each other's rows.
-- With p_id only that job, if it is due: work that somebody waits for does not queue behind the others.
create function public.claim_jobs(p_limit int, p_id bigint default null) returns setof public.jobs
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
       and (p_id is null or j.id = p_id)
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
         and (p_id is null or j.id = p_id)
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

-- Ends the try p_try, which is the `tries` that claim_jobs() gave; no error means done. Returns the state
-- afterwards. Nothing changes when that try is not the running one: its lock ended and another runner took
-- over, or the job has ended. A job that does not exist gives null.
create function public.finish_job(p_id bigint, p_try int, p_error text) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  job public.jobs;
  new_state text;
begin
  select * into job from public.jobs j where j.id = p_id for update;
  if job.state is distinct from 'running' or job.tries is distinct from p_try then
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

-- Writes down one attempt and returns how many emails were sent today, this one included.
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
begin
  -- One at a time: two emails at the same moment must not both be told the same number, or the number
  -- that raises the alarm could be passed over.
  perform pg_advisory_xact_lock(hashtextextended('public.email_log', 0));
  -- Not now(), which is the time before the wait: midnight may have passed.
  written_at := clock_timestamp();

  insert into public.email_log (at, kind, user_id, result, provider_id)
  values (written_at, p_kind, p_user_id, p_result, p_provider_id);

  return (select count(*) from public.email_log e
           where e.result = 'sent'
             and e.at >= date_trunc('day', written_at, public.business_timezone()));
end;
$$;

revoke execute on function public.claim_jobs(int, bigint), public.finish_job(bigint, int, text)
  from public, anon, authenticated, service_role;
grant execute on function public.claim_jobs(int, bigint), public.finish_job(bigint, int, text)
  to service_role;
