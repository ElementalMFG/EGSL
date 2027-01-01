-- 006 Task 4 (T011; FR-024, FR-025, SC-006): the list of jobs and the log of emails.
-- now() stands still inside this transaction, so times are compared exactly and moved by hand.
begin;
\ir support/sign_in.psql
select plan(106);

-- Objects and rights -------------------------------------------------------------------------------

select columns_are(
  'public', 'jobs',
  array['id', 'kind', 'key', 'payload', 'state', 'tries', 'next_try_at', 'locked_until', 'last_error',
        'address_removed', 'created_at', 'done_at'],
  'jobs has the data-model columns, and the mark that an address was removed'
);
select columns_are(
  'public', 'email_log',
  array['id', 'at', 'kind', 'user_id', 'result', 'provider_id'],
  'email_log has the data-model columns: no address, no content'
);

select results_eq(
  $$ select c.relname::text collate "default", a.grantee::regrole::text, a.privilege_type
       from pg_class c, aclexplode(c.relacl) a
      where c.oid in ('public.jobs'::regclass, 'public.email_log'::regclass)
        and a.grantee in (0, 'anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole)
      order by 1, 2, 3 $$,
  $$ values ('email_log', 'authenticated', 'SELECT'), ('email_log', 'service_role', 'SELECT'),
            ('jobs', 'authenticated', 'SELECT'), ('jobs', 'service_role', 'SELECT') $$,
  'the API roles may only read both tables, and anon not even that'
);
select is_empty(
  $$ select r.name, s.name, p.name
       from unnest(array['anon', 'authenticated', 'service_role']) as r(name),
            unnest(array['public.jobs_id_seq', 'public.email_log_id_seq']) as s(name),
            unnest(array['usage', 'select', 'update']) as p(name)
      where has_sequence_privilege(r.name, s.name, p.name) $$,
  'no API role can touch the id sequences'
);
select results_eq(
  $$ select f.name, has_function_privilege('anon', f.name, 'execute'),
            has_function_privilege('authenticated', f.name, 'execute'),
            has_function_privilege('service_role', f.name, 'execute')
       from unnest(array[
              'public.business_timezone()', 'public.claim_jobs(int, bigint)',
              'public.enqueue_job(text, text, jsonb, timestamptz)', 'public.finish_job(bigint, int, text)',
              'public.job_pause(int)', 'public.log_email(text, uuid, text, text)',
              'public.retry_job(bigint)']) with ordinality as f(name, position)
      order by f.position $$,
  $$ values ('public.business_timezone()', false, false, false),
            ('public.claim_jobs(int, bigint)', false, false, true),
            ('public.enqueue_job(text, text, jsonb, timestamptz)', false, false, true),
            ('public.finish_job(bigint, int, text)', false, false, true),
            ('public.job_pause(int)', false, false, false),
            ('public.log_email(text, uuid, text, text)', false, false, true),
            ('public.retry_job(bigint)', false, true, false) $$,
  'the server makes, takes and finishes jobs; a signed-in person may only ask for a retry'
);
select results_eq(
  $$ select proname::text collate "default" from pg_proc
      where pronamespace = 'public'::regnamespace and prosecdef
        and 'search_path=""' = any (proconfig)
        and proname in ('business_timezone', 'claim_jobs', 'enqueue_job', 'finish_job', 'log_email',
                        'retry_job')
      order by 1 $$,
  $$ values ('business_timezone'), ('claim_jobs'), ('enqueue_job'), ('finish_job'), ('log_email'),
            ('retry_job') $$,
  'the functions are security definer with search_path=""'
);

-- Only rows of this test. The rollback brings the others back.
delete from public.jobs;
delete from public.email_log;

-- ...a001 is an admin member, ...a002 is not.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000a001', 'admin-100@example.test'),
  ('00000000-0000-4000-8000-00000000a002', 'outsider-100@example.test');
insert into public.admin_users (user_id) values ('00000000-0000-4000-8000-00000000a001');

-- Every test of the runner acts as our server and reads as the owner.
create function pg_temp.claim(n int default 10, job_id bigint default null) returns setof public.jobs language plpgsql as $$
begin
  perform tests.as_server();
  return query select * from public.claim_jobs(n, job_id);
  reset role;
end;
$$;
-- Ends the try that is running, or the one that is named.
create function pg_temp.finish(job text, error text default null, try_no int default null) returns text
language plpgsql as $$
declare
  job_id bigint;
  state text;
begin
  reset role;
  select id, coalesce(try_no, tries) into job_id, try_no from public.jobs where key = job;
  perform tests.as_server();
  state := public.finish_job(job_id, try_no, error);
  reset role;
  return state;
end;
$$;
create function pg_temp.id_of(job text) returns bigint language sql as
  'select id from public.jobs where key = job';

-- Making a job -------------------------------------------------------------------------------------

select tests.as_server();
create temp table made as
  select public.enqueue_job('welcome', 'k1', '{"user_id":"u1"}') as first_id,
         null::bigint as second_id;
update made set second_id = public.enqueue_job('welcome', 'k1', '{"user_id":"other"}');
reset role;

select results_eq(
  $$ select id, kind, key, payload, state, tries, next_try_at, locked_until, last_error, address_removed,
            created_at, done_at from public.jobs $$,
  $$ select first_id, 'welcome', 'k1', '{"user_id":"u1"}'::jsonb, 'waiting', 0, now(), null::timestamptz,
            null::text, false, now(), null::timestamptz from made $$,
  'a new job waits, is due now and has no tries; the same key makes no second job and changes nothing'
);
select is((select second_id from made), null, 'a key that exists gives null');

select tests.as_server();
select public.enqueue_job('reminder', 'later', '{}', now() + interval '1 second');
reset role;
select is((select next_try_at from public.jobs where key = 'later'), now() + interval '1 second',
  'a job can be made for a later time');

select tests.as_server();
select lives_ok(
  $$ select public.enqueue_job('reminder', 'full', jsonb_build_object('a', repeat('x', 4096 - 9)),
                               now() + interval '1 day') $$,
  'a payload of 4096 bytes is taken');
select throws_ok(
  $$ select public.enqueue_job('reminder', 'x', jsonb_build_object('a', repeat('x', 4097 - 9))) $$,
  '23514', null, 'one byte more is refused');
select throws_ok(
  $$ select public.enqueue_job('reminder', 'x', jsonb_build_object('a', repeat('é', 2044))) $$,
  '23514', null, 'bytes count, not characters');
select throws_ok(
  format($$ select public.enqueue_job('reminder', 'x', %L) $$, v.payload),
  '23514', null, format('a payload that is no object is refused: %s', v.payload))
  from (values ('[]'), ('"text"'), ('null')) as v(payload);
select throws_ok($$ select public.enqueue_job('reminder', 'x', null) $$, '23502', null,
  'a missing payload is refused');
select throws_ok($$ select public.enqueue_job('Not a kind', 'x', '{}') $$, '23514', null,
  'a kind is one lower-case word');
select throws_ok($$ select public.enqueue_job('reminder', '', '{}') $$, '23514', null,
  'an empty key is refused');
select throws_ok($$ select public.enqueue_job('reminder', 'welcome:ann@example.test', '{}') $$, '23514', null,
  'a key cannot hold an email address');
reset role;

-- Functions of later features run with their owner's rights, whoever calls them.
create function public.zz100_books() returns bigint
language sql security definer set search_path = ''
as $$ select public.enqueue_job('reminder', 'by-function', '{}', now() + interval '1 day') $$;
grant execute on function public.zz100_books() to authenticated;
select tests.sign_in('00000000-0000-4000-8000-00000000a002');
select isnt(public.zz100_books(), null, 'another security definer function can make a job');
select throws_ok($$ select public.enqueue_job('reminder', 'x', '{}') $$, '42501', null,
  'the person who called it cannot');
reset role;

-- Taking jobs --------------------------------------------------------------------------------------

select results_eq(
  $$ select key, state, tries, locked_until from pg_temp.claim() $$,
  $$ values ('k1', 'running', 1, now() + interval '10 minutes') $$,
  'only the due job is taken: running, one try counted, locked for ten minutes'
);
select is_empty($$ select * from pg_temp.claim() $$, 'a running job is not taken again');

select is(pg_temp.finish('k1'), 'done', 'a job without an error is done');
select results_eq(
  $$ select state, tries, locked_until, last_error, done_at from public.jobs where key = 'k1' $$,
  $$ values ('done', 1, null::timestamptz, null::text, now()) $$,
  'and says when'
);
select is(pg_temp.finish('k1', 'too late'), 'done', 'finishing it again returns its state');
select is((select last_error from public.jobs where key = 'k1'), null, 'and changes nothing');
select is(pg_temp.finish('later'), 'waiting', 'a job that was never taken cannot be finished');
select results_eq(
  $$ select state, done_at, tries from public.jobs where key = 'later' $$,
  $$ values ('waiting', null::timestamptz, 0) $$, 'it still waits');
select is(pg_temp.finish('no such job'), null, 'a job that does not exist has no state');

delete from public.jobs;
select public.enqueue_job('reminder', 'third', '{}', now() - interval '1 minute');
select public.enqueue_job('reminder', 'first', '{}', now() - interval '3 minutes');
select public.enqueue_job('reminder', 'second', '{}', now() - interval '2 minutes');
select results_eq($$ select key from pg_temp.claim(2) $$, $$ values ('first'), ('second') $$,
  'the limit holds, and the longest due come first');
select results_eq($$ select key from pg_temp.claim(2) $$, $$ values ('third') $$,
  'the next call takes the rest');
select throws_ok(format('select * from pg_temp.claim(%s)', v.n), '22023', null,
  format('a limit of %s is refused', v.n))
  from (values ('0'), ('-1'), ('null')) as v(n);

-- One job by its id, for work that somebody waits for.
delete from public.jobs;
select public.enqueue_job('reminder', 'backlog', '{}', now() - interval '1 hour');
select public.enqueue_job('welcome', 'wanted', '{}');
select public.enqueue_job('welcome', 'not-yet', '{}', now() + interval '1 second');
select public.enqueue_job('welcome', 'given-up', '{}');
update public.jobs set state = 'running', tries = 6, locked_until = now() where key = 'given-up';
select results_eq($$ select key, tries from pg_temp.claim(1, pg_temp.id_of('wanted')) $$,
  $$ values ('wanted', 1) $$, 'a job named by its id is taken before older ones');
select is_empty($$ select * from pg_temp.claim(10, pg_temp.id_of('wanted')) $$,
  'not while it is running');
select is_empty($$ select * from pg_temp.claim(10, pg_temp.id_of('not-yet')) $$,
  'not before it is due');
select is_empty($$ select * from pg_temp.claim(10, -1) $$, 'an id that does not exist takes nothing');
select results_eq(
  $$ select key, state from public.jobs where key <> 'wanted' order by key $$,
  $$ values ('backlog', 'waiting'), ('given-up', 'running'), ('not-yet', 'waiting') $$,
  'and all other jobs are left alone');
select is_empty($$ select * from pg_temp.claim(10, pg_temp.id_of('given-up')) $$,
  'a job that lost its last try is not taken by its id either');
select is((select state from public.jobs where key = 'given-up'), 'failed', 'it has failed');

-- Pauses -------------------------------------------------------------------------------------------

delete from public.jobs;
select public.enqueue_job('welcome', 'fails', '{"user_id":"u1","address":"gone@example.test"}');

create function pg_temp.fail_all(job text) returns table (try int, state text, pause interval, kept boolean)
language plpgsql as $$
begin
  for round in 1..6 loop
    try := round;
    perform pg_temp.claim();
    state := pg_temp.finish(job, 'error ' || try);
    select j.next_try_at - now(), j.payload ? 'address' into pause, kept
      from public.jobs j where j.key = job;
    return next;
    -- As if the pause were over.
    update public.jobs j set next_try_at = now() where j.key = job and j.state = 'waiting';
  end loop;
end;
$$;
select results_eq(
  $$ select try, state, case when state = 'waiting' then pause end, kept from pg_temp.fail_all('fails') $$,
  $$ values (1, 'waiting', interval '1 minute', true), (2, 'waiting', interval '5 minutes', true),
            (3, 'waiting', interval '30 minutes', true), (4, 'waiting', interval '2 hours', true),
            (5, 'waiting', interval '12 hours', true), (6, 'failed', null, false) $$,
  'five growing pauses, then failed; the address is kept until then'
);
select results_eq(
  $$ select state, tries, locked_until, last_error, payload, address_removed, done_at from public.jobs $$,
  $$ values ('failed', 6, null::timestamptz, 'error 6', '{"user_id":"u1"}'::jsonb, true,
             null::timestamptz) $$,
  'a failed job keeps its last error and its other fields'
);
select is_empty($$ select * from pg_temp.claim() $$, 'a failed job is not taken');
select is(pg_temp.finish('fails'), 'failed', 'and cannot be finished');

-- A pause is really waited for.
select public.enqueue_job('welcome', 'waits', '{"address":"a@example.test"}');
select count(*) from pg_temp.claim();
select is(pg_temp.finish('waits', repeat('é', 501)), 'waiting', 'a failed try waits again');
select is_empty($$ select * from pg_temp.claim() $$, 'and is not due before its pause is over');
select is((select last_error from public.jobs where key = 'waits'), repeat('é', 500),
  'the error is cut to 500 characters');
update public.jobs set next_try_at = now() where key = 'waits';
select count(*) from pg_temp.claim();
select is(pg_temp.finish('waits'), 'done', 'the second try succeeds');
select results_eq(
  $$ select payload, address_removed, last_error, tries from public.jobs where key = 'waits' $$,
  $$ values ('{}'::jsonb, true, null::text, 2) $$,
  'a done job has no address and no error');

select public.enqueue_job('welcome', 'empty', '{}');
select count(*) from pg_temp.claim();
select is(pg_temp.finish('empty', ''), 'waiting', 'an empty error is still an error');

select throws_ok(
  $$ insert into public.jobs (kind, key, payload, state, done_at)
     values ('welcome', 'x', '{"address":"a@example.test"}', 'done', now()) $$,
  '23514', null, 'the table itself refuses an address on a done job');

-- A runner that died -------------------------------------------------------------------------------

delete from public.jobs;
select public.enqueue_job('welcome', 'stuck', '{"address":"a@example.test"}');
select count(*) from pg_temp.claim();
update public.jobs set locked_until = now() + interval '1 second';
select is_empty($$ select * from pg_temp.claim() $$, 'a locked job is left alone');
update public.jobs set locked_until = now();
select results_eq(
  $$ select key, state, tries, locked_until, last_error is not null from pg_temp.claim() $$,
  $$ values ('stuck', 'running', 2, now() + interval '10 minutes', true) $$,
  'after its lock a stuck job is taken again, and the lost try counts'
);

-- The first runner was only slow, and reports while the second one works.
create temp table second_try as select * from public.jobs;
select is(pg_temp.finish('stuck', 'late error', 1), 'running', 'the error of an old try is not taken');
select is(pg_temp.finish('stuck', null, 1), 'running', 'nor its success');
select is(pg_temp.finish('stuck', null, 3), 'running', 'nor a try that has not been');
select is(public.finish_job(pg_temp.id_of('stuck'), null, null), 'running', 'nor one without a number');
select results_eq('select * from public.jobs', 'select * from second_try',
  'the try that is running is untouched by all of them');

create temp table lost (round int, taken int);
do $$
begin
  for round in 1..10 loop
    update public.jobs set locked_until = now() where state = 'running';
    insert into lost select round, count(*) from pg_temp.claim();
  end loop;
end;
$$;
select is((select sum(taken) from lost), 4::bigint, 'six tries in all, however often the runner dies');
select results_eq(
  $$ select state, tries, locked_until, last_error is not null, payload, address_removed from public.jobs $$,
  $$ values ('failed', 6, null::timestamptz, true, '{}'::jsonb, true) $$,
  'then the job has failed, says why and has no address'
);

-- A new runner's own report still counts.
select public.enqueue_job('welcome', 'taken-over', '{}');
select count(*) from pg_temp.claim();
update public.jobs set locked_until = now() where key = 'taken-over';
select count(*) from pg_temp.claim();
select pg_temp.finish('taken-over', 'late error', 1);
select is(pg_temp.finish('taken-over', null, 2), 'done', 'the success of the new try counts');

-- A lost last try must not use up the place of a job that can run.
select public.enqueue_job('welcome', 'healthy', '{}');
update public.jobs set state = 'running', locked_until = now() - interval '1 hour' where key = 'stuck';
select results_eq($$ select key from pg_temp.claim(1) $$, $$ values ('healthy') $$,
  'a job that is given up takes no place in the limit');

-- Retry --------------------------------------------------------------------------------------------

delete from public.jobs;
insert into public.jobs (kind, key, payload, state, tries, last_error, address_removed) values
  ('welcome', 'retry-me', '{"user_id":"u1"}', 'failed', 6, 'the error', false),
  ('welcome', 'no-address', '{"user_id":"u1"}', 'failed', 6, 'the error', true),
  ('welcome', 'waiting', '{}', 'waiting', 2, 'the error', false);
update public.jobs set next_try_at = now() - interval '2 days';
create temp table ids as select key, id from public.jobs;
grant select on ids to anon, authenticated;
create function pg_temp.retry(job text) returns void language sql as
  'select public.retry_job((select id from ids where key = job))';

select tests.sign_in('00000000-0000-4000-8000-00000000a002', 'aal2');
select throws_ok($$ select pg_temp.retry('retry-me') $$, '42501', null, 'a customer cannot retry a job');
select tests.as_admin('00000000-0000-4000-8000-00000000a001', 'aal1');
select throws_ok($$ select pg_temp.retry('retry-me') $$, '42501', null,
  'nor an admin without the second step');
select tests.as_admin('00000000-0000-4000-8000-00000000a001');
select lives_ok($$ select pg_temp.retry('retry-me') $$, 'an admin can');
select throws_ok($$ select pg_temp.retry('retry-me') $$, '55000', 'this job has not failed',
  'but not twice');
select throws_ok($$ select pg_temp.retry('waiting') $$, '55000', 'this job has not failed',
  'and not a job that still waits');
select throws_ok($$ select pg_temp.retry('no-address') $$, '55000',
  'the address of this job was removed, so it cannot be sent again',
  'a job whose address is gone is refused');
select throws_ok($$ select public.retry_job(-1) $$, 'P0002', 'no such job', 'so is one that does not exist');
reset role;
select results_eq(
  $$ select key, state, tries, next_try_at, last_error from public.jobs order by key $$,
  $$ values ('no-address', 'failed', 6, now() - interval '2 days', 'the error'),
            ('retry-me', 'waiting', 0, now(), 'the error'),
            ('waiting', 'waiting', 2, now() - interval '2 days', 'the error') $$,
  'the retried job is due now with no tries; the refused ones are as before'
);

-- The log of emails --------------------------------------------------------------------------------

create function pg_temp.log(result text, provider_id text default null) returns int language plpgsql as $$
declare
  sent int;
begin
  perform tests.as_server();
  sent := public.log_email('sign_in', '00000000-0000-4000-8000-00000000a002', result, provider_id);
  reset role;
  return sent;
end;
$$;
create function pg_temp.set_timezone(zone jsonb) returns void language sql as $$
  insert into public.business_settings (key, value, status)
  values ('business.timezone', coalesce(zone, '"TODO(owner)"'),
          case when zone is null then 'todo_owner' else 'set' end)
  on conflict (key) do update set value = excluded.value, status = excluded.status;
$$;
-- One email at midnight of that zone and one just before it.
create function pg_temp.around_midnight(zone text) returns void language sql as $$
  delete from public.email_log;
  insert into public.email_log (kind, result, at)
  values ('sign_in', 'sent', date_trunc('day', now(), zone)),
         ('sign_in', 'sent', date_trunc('day', now(), zone) - interval '1 microsecond');
$$;

select pg_temp.set_timezone(null);
select is(pg_temp.log('sent', 'id-1'), 1, 'the number includes the email just written');
select is(pg_temp.log('failed'), 1, 'a failed one does not count');
select is(pg_temp.log('sent', 'id-2'), 2, 'the next one does');
select results_eq(
  $$ select at between now() and clock_timestamp(), kind, user_id, result, provider_id
       from public.email_log order by id $$,
  $$ values (true, 'sign_in', '00000000-0000-4000-8000-00000000a002'::uuid, 'sent', 'id-1'),
            (true, 'sign_in', '00000000-0000-4000-8000-00000000a002', 'failed', null),
            (true, 'sign_in', '00000000-0000-4000-8000-00000000a002', 'sent', 'id-2') $$,
  'each attempt is a row'
);
select throws_ok($$ select pg_temp.log('open') $$, '23514', null, 'another result is refused');
reset role;
select tests.as_server();
select lives_ok($$ select public.log_email('sign_in', null, 'sent', null) $$, 'an unknown person is fine');
select lives_ok(
  $$ select public.log_email('sign_in', '00000000-0000-4000-8000-00000000afff', 'sent', null) $$,
  'so is one whose account is gone: the email went out, and the log must not fail');
reset role;

-- The allowance goes by the UTC day, whatever the time zone of the business is.
create function pg_temp.sent_since_midnight(zone jsonb) returns int language plpgsql as $$
begin
  perform pg_temp.set_timezone(zone);
  perform pg_temp.around_midnight('UTC');
  return pg_temp.log('sent');
end;
$$;
select is(pg_temp.sent_since_midnight(z.zone), 2,
    'the count begins at midnight UTC, with the time zone ' || coalesce(z.zone::text, 'missing'))
  from (values (null::jsonb), ('"Pacific/Kiritimati"'), ('"Pacific/Honolulu"'), ('"Nowhere/Town"'), ('5')) as z(zone);
select pg_temp.set_timezone(null);

-- Midnight passes between the start of the transaction and the email. From here to the rollback, the day of the
-- emails begins at the next full second after now().
create temp table midnight as select date_trunc('second', now()) + interval '1 second' as at;
do $do$
begin
  execute format($sql$
    create or replace function public.email_day(p_at timestamptz, out day date, out starts_at timestamptz)
    language sql stable set search_path = '' as $$
      select case when p_at >= %1$L then date '2001-01-02' else date '2001-01-01' end,
             case when p_at >= %1$L then %1$L::timestamptz else %1$L::timestamptz - interval '1 day' end
    $$ $sql$, (select at from midnight));
end;
$do$;
delete from public.email_log;
insert into public.email_log (kind, result, at)
select 'sign_in', 'sent', at - interval '1 microsecond' from midnight;
select pg_sleep_until(at) from midnight;
select is(pg_temp.log('sent'), 1, 'a call that waited over midnight counts the new day');
select is((select count(*) from public.email_log e, midnight m where e.at >= m.at), 1::bigint,
  'and its row stands in the new day');
insert into public.email_log (kind, result) values ('sign_in', 'sent');

-- Who reads and who writes -------------------------------------------------------------------------

select tests.as_admin('00000000-0000-4000-8000-00000000a001');
select results_eq(
  $$ select (select count(*) from public.jobs), (select count(*) from public.email_log) $$,
  $$ values (3::bigint, 3::bigint) $$, 'an admin reads both tables');
select tests.as_admin('00000000-0000-4000-8000-00000000a001', 'aal1');
select results_eq(
  $$ select (select count(*) from public.jobs), (select count(*) from public.email_log) $$,
  $$ values (0::bigint, 0::bigint) $$, 'an admin without the second step reads nothing');
select tests.sign_in('00000000-0000-4000-8000-00000000a002', 'aal2');
select results_eq(
  $$ select (select count(*) from public.jobs), (select count(*) from public.email_log) $$,
  $$ values (0::bigint, 0::bigint) $$, 'a customer reads nothing, not even about themselves');
reset role;

create temp table writes (n int, statement text);
insert into writes values
  (1, $$ insert into public.jobs (kind, key, payload) values ('a', 'a', '{}') $$),
  (2, $$ update public.jobs set tries = 0 $$),
  (3, $$ delete from public.jobs $$),
  (4, $$ insert into public.email_log (kind, result) values ('a', 'sent') $$),
  (5, $$ update public.email_log set result = 'failed' $$),
  (6, $$ delete from public.email_log $$);
grant select on writes to anon, authenticated, service_role;
select tests.as_admin('00000000-0000-4000-8000-00000000a001');
select throws_ok(statement, '42501', null, format('an admin cannot: %s', btrim(statement)))
  from writes order by n;
select tests.as_server();
select throws_ok(statement, '42501', null, format('nor our server directly: %s', btrim(statement)))
  from writes order by n;
reset role;
set local role anon;
select throws_ok('select 1 from public.jobs', '42501', null, 'a visitor cannot read the jobs');
select throws_ok('select 1 from public.email_log', '42501', null, 'nor the log of emails');
reset role;

-- Cheap to run -------------------------------------------------------------------------------------

select public.enqueue_job('reminder', 'many-' || n, '{}', now() + n * interval '1 minute')
  from generate_series(1, 5) as n;
set local enable_seqscan = off;
-- EXPLAIN does not look inside a function, so the first query is a reduced form of the choice in
-- claim_jobs(): when that one changes, look whether this one must.
create function pg_temp.plan_of(query text) returns text language plpgsql as $$
declare
  line text;
  lines text := '';
begin
  for line in execute 'explain ' || query loop
    lines := lines || line || e'\n';
  end loop;
  return lines;
end;
$$;
select matches(
  pg_temp.plan_of($$ select id from public.jobs
                      where state in ('waiting', 'running') and coalesce(locked_until, next_try_at) <= now()
                      order by coalesce(locked_until, next_try_at) limit 5 $$),
  'jobs_due', 'taking jobs uses an index of the unfinished ones');
select matches(
  pg_temp.plan_of($$ select id from public.jobs
                      where state = 'done' and done_at < now() - interval '90 days' $$),
  'jobs_done', 'deleting old jobs uses an index');
select matches(
  pg_temp.plan_of($$ select id from public.email_log where at < now() - interval '90 days' $$),
  'email_log_at', 'so do deleting old log rows and counting the day');

select * from finish();
rollback;
