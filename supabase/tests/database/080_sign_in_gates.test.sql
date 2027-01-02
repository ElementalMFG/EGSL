-- 006 Task 3 (T007; US1, US2, US6, FR-013, FR-016, FR-017, FR-028, SC-004): the record of sign-in attempts,
-- the limits and pauses, the alerts and the clean-up. Tries at the same moment: tests/db (T013).
begin;
\ir support/sign_in.psql
select plan(318);

-- Objects and rights -------------------------------------------------------------------------------

select columns_are('public', 'sign_in_events',
  array['id', 'at', 'kind', 'result', 'user_id', 'address_hash', 'ip', 'device', 'new_device',
        'mark_hash', 'email_kind', 'by_app_code'],
  'sign_in_events has the data-model columns, the mark that counts, its kind and the kind of email');
select columns_are('public', 'browser_marks', array['mark_hash', 'user_id', 'last_used_at', 'by_app_code'],
  'browser_marks has the data-model columns');
select col_is_pk('public', 'browser_marks', array['mark_hash', 'user_id'], 'a mark and a person are one key');

select results_eq(
  $$ select c.relname::text collate "default", a.grantee::regrole::text, a.privilege_type
       from pg_class c, aclexplode(c.relacl) a
      where c.oid in ('public.sign_in_events'::regclass, 'public.browser_marks'::regclass)
        and a.grantee in (0, 'anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole)
      order by 1, 2, 3 $$,
  $$ values ('sign_in_events', 'authenticated', 'SELECT'), ('sign_in_events', 'service_role', 'SELECT') $$,
  'events may only be read, and not by visitors; marks by no API role');
select results_eq(
  $$ select f.name, has_function_privilege('anon', f.name, 'execute'),
            has_function_privilege('authenticated', f.name, 'execute'),
            has_function_privilege('service_role', f.name, 'execute'),
            has_function_privilege('supabase_auth_admin', f.name, 'execute')
       from unnest(array[
              'public.sign_in_gate(text, bytea, uuid, inet, bytea, boolean)',
              'public.sign_in_result(bigint, text, uuid, text, bytea)',
              'public.email_gate(text, bytea, inet, boolean)', 'public.clean_up_sign_in()',
              'public.auth_sends_nothing(jsonb)', 'public.sign_in_setting(text)',
              'public.sign_in_is_paused(public.sign_in_events, timestamptz)',
              'public.tell_about_pause(public.sign_in_events, timestamptz)',
              'public.business_day(timestamptz)', 'public.emails_sent_today(timestamptz)',
              'public.email_passes_gate(text)', 'public.email_requests_today()',
              'public.email_day(timestamptz)', 'public.follow_password()',
              'public.lock_person(uuid)', 'public.forget_browsers(uuid)',
              'public.tell_person(text, text, jsonb)'
            ]) with ordinality as f(name, position)
      order by f.position $$,
  $$ values ('public.sign_in_gate(text, bytea, uuid, inet, bytea, boolean)', false, false, true, false),
            ('public.sign_in_result(bigint, text, uuid, text, bytea)', false, false, true, false),
            ('public.email_gate(text, bytea, inet, boolean)', false, false, true, false),
            ('public.clean_up_sign_in()', false, false, true, false),
            ('public.auth_sends_nothing(jsonb)', false, false, false, true),
            ('public.sign_in_setting(text)', false, false, false, false),
            ('public.sign_in_is_paused(public.sign_in_events, timestamptz)', false, false, false, false),
            ('public.tell_about_pause(public.sign_in_events, timestamptz)', false, false, false, false),
            ('public.business_day(timestamptz)', false, false, false, false),
            ('public.emails_sent_today(timestamptz)', false, false, false, false),
            ('public.email_passes_gate(text)', false, false, false, false),
            ('public.email_requests_today()', false, false, true, false),
            ('public.email_day(timestamptz)', false, false, false, false),
            ('public.follow_password()', false, false, false, false),
            ('public.lock_person(uuid)', false, false, false, false),
            ('public.forget_browsers(uuid)', false, false, false, false),
            ('public.tell_person(text, text, jsonb)', false, false, false, false) $$,
  'the server calls the gates, the sign-in service only its hook, and nobody the parts');

-- The send-email hook ------------------------------------------------------------------------------

-- As the owner: this role cannot become the service's.
select is(public.auth_sends_nothing('{"user": {"id": "x"}, "email_data": {"token": "1"}}'), '{}'::jsonb,
  'the hook of the sign-in service answers with nothing');

-- People and helpers -------------------------------------------------------------------------------

-- Only rows of this test. The rollback brings the others back.
delete from public.jobs;
delete from public.email_log;
delete from public.sign_in_events;
delete from public.browser_marks;
update public.business_settings set value = '"TODO(owner)"', status = 'todo_owner', is_public = false
 where key = 'business.timezone';

-- ...8001 ann and ...8002 ben are customers, ...8003 and ...8004 are admins.
insert into auth.users (id, email, email_confirmed_at, created_at) values
  ('00000000-0000-4000-8000-000000008001', 'ann-080@example.test', now(), now()),
  ('00000000-0000-4000-8000-000000008002', 'ben-080@example.test', now(), now()),
  ('00000000-0000-4000-8000-000000008003', 'adi-080@example.test', now(), now()),
  ('00000000-0000-4000-8000-000000008004', 'ada-080@example.test', now(), now());
insert into public.admin_users (user_id) values
  ('00000000-0000-4000-8000-000000008003'), ('00000000-0000-4000-8000-000000008004');

create function pg_temp.person(who text) returns uuid language sql immutable as $$
  select case who when 'ann' then '00000000-0000-4000-8000-000000008001'::uuid
                  when 'ben' then '00000000-0000-4000-8000-000000008002'
                  when 'adi' then '00000000-0000-4000-8000-000000008003'
                  when 'ada' then '00000000-0000-4000-8000-000000008004'
                  else case when who ~ '^k[0-9]+$'
                            then ('00000000-0000-4000-8000-0000000081' || lpad(substr(who, 2), 2, '0'))::uuid end end;
$$;
create function pg_temp.hash(what text) returns bytea language sql immutable as
  $$ select sha256(what::bytea) $$;

-- One try as our server. `who` stands for the address; people who are not in the list above are unknown.
-- Without a result the try stays open. Returns the decision. Where nobody looks at it, count() hides it: a
-- printed "ok" would be taken for a passed test.
create function pg_temp.try(who text, visitor int, result text default 'wrong', mark text default null,
                            kind text default 'password') returns text
language plpgsql as $$
declare
  gate record;
begin
  perform tests.as_server();
  select * into gate from public.sign_in_gate(kind,
    case when kind not in ('app_code', 'setup_code') then pg_temp.hash(who) end,
    pg_temp.person(who), ('10.0.0.' || visitor)::inet, pg_temp.hash(mark));
  perform set_config('t.event', gate.event_id::text, true);
  if gate.decision = 'ok' and result is not null then
    perform set_config('t.new', public.sign_in_result(gate.event_id, result, pg_temp.person(who),
      'Firefox on Linux', pg_temp.hash(mark))::text, true);
  end if;
  reset role;
  return gate.decision;
end;
$$;
-- The decisions of several tries in a row.
create function pg_temp.tries(n int, who text, visitor int, result text default 'wrong',
                              mark text default null, kind text default 'password') returns text
language sql as $$
  select string_agg(pg_temp.try(who, visitor, result, mark, kind), ' ') from generate_series(1, n);
$$;
create function pg_temp.pass(pause interval) returns void language sql as
  'update public.sign_in_events set at = at - pause';
create function pg_temp.start_over() returns void language sql as $$
  delete from public.sign_in_events;
  delete from public.browser_marks;
  delete from public.jobs;
$$;
create function pg_temp.setting(name text, new_value jsonb) returns void language sql as $$
  insert into public.business_settings (key, value, status) values (name, new_value, 'set')
  on conflict (key) do update set value = excluded.value, status = excluded.status;
$$;
create function pg_temp.today() returns text language sql as
  $$ select to_char(now() at time zone 'UTC', 'YYYY-MM-DD') $$;

-- What is written ----------------------------------------------------------------------------------

select is(pg_temp.try('ann', 1, null), 'ok', 'a first try may go on');
select results_eq(
  $$ select kind, result, user_id, address_hash, host(ip), device, new_device, mark_hash,
            at between now() and clock_timestamp()
       from public.sign_in_events $$,
  $$ values ('password', 'open', pg_temp.person('ann'), pg_temp.hash('ann'), '10.0.0.1', null::text,
             false, null::bytea, true) $$,
  'and is written as open at once');

select tests.as_server();
select is(public.sign_in_result(current_setting('t.event')::bigint, 'wrong', null, repeat('x', 200), null),
  false, 'its result closes it');
select is(public.sign_in_result(current_setting('t.event')::bigint, 'ok', pg_temp.person('ann'), 'y',
  pg_temp.hash('m')), false, 'a second result changes nothing');
reset role;
select results_eq(
  $$ select result, user_id, device, (select count(*) from public.browser_marks) from public.sign_in_events $$,
  $$ values ('wrong', pg_temp.person('ann'), repeat('x', 120), 0::bigint) $$,
  'the event keeps its first result, its person and 120 characters of the device');

select count(pg_temp.try('ann', 1, null));
select set_config('t.first', current_setting('t.event'), true);
select count(pg_temp.try('ann', 1, null));
select tests.as_server();
select public.sign_in_result(current_setting('t.first')::bigint, 'refused', null, null, null);
reset role;
select results_eq(
  $$ select id = current_setting('t.first')::bigint, result from public.sign_in_events
      where result <> 'wrong' order by id $$,
  $$ values (true, 'refused'), (false, 'open') $$, 'of two open tries the named one is closed');

select tests.as_server();
select throws_ok(format('select public.sign_in_result(%s, %L, null, null, null)',
    current_setting('t.event'), v.result), '22023', null, format('no result of a try: %s', v.result))
  from (values ('open'), ('paused'), ('nonsense'), (null)) as v(result);
select throws_ok(format('select public.sign_in_result(%s, ''ok'', null, null, null)', e.id), '22023', null,
  'a success needs a person')
  from (select (public.sign_in_gate('code', pg_temp.hash('nobody'), null, '10.0.0.9', null)).event_id as id) e;
select throws_ok($$ select public.sign_in_result(-1, 'ok', null, null, null) $$, 'P0002', null,
  'a try that does not exist cannot be closed');
select throws_ok(format('select * from public.sign_in_gate(%s, ''10.0.0.1'', null)', v.args), v.code, null,
  format('refused: %s', v.args))
  from (values ('''email_request'', pg_temp.hash(''ann''), null', '22023'),
               ('''password'', null, null', '22023'), ('''code'', null, null', '22023'),
               ('''app_code'', pg_temp.hash(''ann''), null', '22023'), ('''setup_code'', null, null', '22023'),
               ('''nonsense'', null, null', '23514'), ('null, null, null', '23502'),
               ('''password'', ''ann@example.test'', null', '23514')) as v(args, code);
select throws_ok(
  $$ select * from public.sign_in_gate('link', null, null, '2001:db8:1:2:3::', null) $$, '23514', null,
  'an IPv6 address that is not the one of its /64 is refused');
select lives_ok(
  $$ select * from public.sign_in_gate('link', null, null, '2001:db8:1:2::', null) $$, 'its /64 is taken');
reset role;

-- Five wrong tries of one visitor for one address ---------------------------------------------------

select pg_temp.start_over();
select is(pg_temp.tries(6, 'ann', 1), 'ok ok ok ok ok paused', 'after five wrong passwords the sixth is paused');
select is(pg_temp.try('ann', 2), 'ok', 'another visitor is not');
select is(pg_temp.try('ben', 1), 'ok', 'nor another address');
select is(pg_temp.try('ann', 1, kind => 'code'), 'ok', 'nor the code from an email');
select is(pg_temp.try('ann', 1, kind => 'link'), 'ok', 'nor the link');
select is(pg_temp.try('ann', 1, kind => 'google'), 'ok', 'nor another way');
select is(
  (select count(*) from public.sign_in_events where result = 'paused'), 1::bigint, 'the paused try is written');
select pg_temp.pass('14 minutes 50 seconds');
select is(pg_temp.try('ann', 1), 'paused', 'the pause lasts 15 minutes');
select pg_temp.pass('15 seconds');
select is(pg_temp.try('ann', 1), 'ok', 'and not longer, whatever was tried during it');

-- The pause counts from the fifth, not from the first.
select pg_temp.start_over();
select count(pg_temp.tries(4, 'ann', 1));
select pg_temp.pass('14 minutes');
select is(pg_temp.tries(2, 'ann', 1), 'ok paused', 'five within 15 minutes pause');
select pg_temp.pass('14 minutes');
select is(pg_temp.try('ann', 1), 'paused', 'for 15 minutes from the fifth, though four are older now');
select pg_temp.start_over();
select count(pg_temp.tries(4, 'ann', 1));
select pg_temp.pass('15 minutes 1 second');
select is(pg_temp.tries(5, 'ann', 1), 'ok ok ok ok ok', 'four older ones do not count');

select pg_temp.start_over();
select is(pg_temp.tries(6, 'ann', 1, null), 'ok ok ok ok ok paused', 'open tries count as wrong');
select pg_temp.start_over();
select is(pg_temp.tries(8, 'ann', 1, 'refused'), repeat('ok ', 7) || 'ok',
  'tries the service could not judge do not count');
select is(pg_temp.tries(8, 'ann', 1, 'ok'), repeat('ok ', 7) || 'ok', 'nor right ones');

select pg_temp.start_over();
select is(pg_temp.tries(6, 'nobody', 1), 'ok ok ok ok ok paused', 'an unknown address gets the same');
select results_eq(
  $$ select result, count(*), bool_and(user_id is null) from public.sign_in_events group by 1 order by 1 $$,
  $$ values ('paused', 1::bigint, true), ('wrong', 5::bigint, true) $$, 'and the same events, without a person');

select pg_temp.start_over();
select is(pg_temp.tries(6, 'ann', 1, kind => 'code'), 'ok ok ok ok ok paused', 'codes from emails pause too');
select is(pg_temp.try('ann', 1), 'ok', 'and not the password');
select is((select count(*) from public.jobs), 0::bigint, 'without an email');

-- Fifty an hour from everywhere, and marked browsers -----------------------------------------------

select pg_temp.start_over();
select count(pg_temp.try('ann', 200, 'ok', 'anns'));
select count(pg_temp.try('ben', 201, 'ok', 'bens'));
select is((select string_agg(distinct pg_temp.tries(5, 'ann', v), ' ') from generate_series(1, 9) v),
  'ok ok ok ok ok', '45 wrong passwords from nine visitors');
select count(pg_temp.tries(4, 'ann', 10));
select count(pg_temp.try('ann', 1, mark => 'anns'));
select is(pg_temp.tries(2, 'ann', 11), 'ok paused', 'the fiftieth in an hour pauses every visitor; one of a marked browser was not counted');
select is(pg_temp.try('ann', 12, mark => 'bens'), 'paused', 'also one with the mark of somebody else');
select is(pg_temp.try('ann', 13, mark => 'made-up'), 'paused', 'or a mark nobody gave');
select is(pg_temp.try('ann', 1, mark => 'anns'), 'ok', 'a browser with the mark is not, even at a paused address');
select is(pg_temp.try('ben', 12), 'ok', 'nor is another address');
select is(pg_temp.tries(4, 'ann', 14, mark => 'anns'), 'ok ok ok paused',
  'a marked browser has five tries of its own, wherever it is');
select pg_temp.pass('15 minutes 1 second');
select is(pg_temp.try('ann', 15), 'paused', 'the count of the hour goes on');
select pg_temp.pass('45 minutes');
select is(pg_temp.try('ann', 15), 'ok', 'and ends with it');

select pg_temp.start_over();
select count(pg_temp.try('ann', 1, 'ok', 'anns'));
select is(pg_temp.tries(6, 'ann', 1, mark => 'anns'), 'ok ok ok ok ok paused', 'a marked browser is paused');
select is(pg_temp.try('ann', 1), 'ok', 'and takes nothing from others at the same address');

select pg_temp.start_over();
select count(pg_temp.tries(5, 'nobody', v)) from generate_series(1, 10) v;
select is(pg_temp.try('nobody', 11), 'paused', 'fifty for an unknown address pause too');
select pg_temp.start_over();
select count(pg_temp.tries(5, 'ann', v, kind => 'code')) from generate_series(1, 10) v;
select is(pg_temp.try('ann', 11, kind => 'code'), 'paused', 'fifty wrong codes for one address pause');

-- App codes count per person -----------------------------------------------------------------------

select pg_temp.start_over();
select is(pg_temp.tries(6, 'adi', 1, kind => 'app_code'), 'ok ok ok ok ok paused', 'five wrong app codes pause');
select is(pg_temp.try('ada', 1, kind => 'app_code'), 'ok', 'only for that person');
select is(pg_temp.try('adi', 2, kind => 'app_code'), 'ok', 'and that visitor');
select is((select string_agg(distinct pg_temp.tries(4, 'adi', v, kind => 'app_code'), ' ')
             from generate_series(3, 13) v), 'ok ok ok ok', '44 more from other visitors');
select is(pg_temp.try('adi', 20, kind => 'app_code'), 'paused', 'fifty in an hour pause every visitor');
select is(pg_temp.try('adi', 20, 'ok', kind => 'password'), 'ok', 'not the password');
insert into public.browser_marks (mark_hash, user_id) values (pg_temp.hash('adis'), pg_temp.person('adi'));
select is(pg_temp.try('adi', 21, mark => 'adis', kind => 'app_code'), 'paused',
  'a mark from a password, a mailbox or the time as a customer does not lift it');
select is((select mark_hash from public.sign_in_events where id = current_setting('t.event')::bigint), null,
  'and is not taken for one that does');
update public.browser_marks set by_app_code = true;
select is(pg_temp.try('adi', 21, 'ok', 'adis', 'app_code'), 'ok', 'one from an app code does');
update public.browser_marks set by_app_code = false;
select is(pg_temp.tries(6, 'adi', 30, kind => 'setup_code'), 'ok ok ok ok ok paused', 'set-up codes pause too');

-- Marks and new devices ----------------------------------------------------------------------------

select pg_temp.start_over();
select count(pg_temp.try('ann', 1, 'wrong', 'laptop'));
select is((select count(*) from public.browser_marks), 0::bigint, 'a wrong try marks no browser');
select count(pg_temp.try('ann', 1, 'ok', 'laptop', 'code'));
select is(current_setting('t.new'), 'false', 'the first sign-in of a person is not a new device');
select results_eq(
  $$ select mark_hash, user_id, last_used_at between now() and clock_timestamp() from public.browser_marks $$,
  $$ values (pg_temp.hash('laptop'), pg_temp.person('ann'), true) $$, 'a success marks the browser');
select count(pg_temp.try('ann', 2, 'ok', 'phone', 'google'));
select is(current_setting('t.new'), 'true', 'the next browser is new');
select results_eq(
  $$ select new_device, device from public.sign_in_events where id = current_setting('t.event')::bigint $$,
  $$ values (true, 'Firefox on Linux') $$, 'the event says so');
select results_eq(
  'select kind, key, payload from public.jobs',
  $$ select 'new_device', 'new_device:' || current_setting('t.event'),
            jsonb_build_object('user_id', pg_temp.person('ann'),
                               'event_id', current_setting('t.event')::bigint) $$,
  'and the person is told by one job that holds ids only');
update public.browser_marks set last_used_at = now() - interval '9 days';
select count(pg_temp.try('ann', 3, 'ok', 'phone', 'password'));
select is(current_setting('t.new'), 'false', 'a marked browser is not new, whatever the way');
select is((select last_used_at >= now() from public.browser_marks where mark_hash = pg_temp.hash('phone')),
  true, 'and its mark was used just now');
select count(pg_temp.try('ann', 3, 'ok', null, 'link'));
select is(current_setting('t.new'), 'true', 'a browser without any mark is new');
select count(pg_temp.try('ben', 1, 'ok', 'laptop'));
select is(current_setting('t.new'), 'false', 'the first sign-in of another person in the same browser is not');
select is((select count(*) from public.browser_marks where mark_hash = pg_temp.hash('laptop')), 2::bigint,
  'one browser can carry the mark of two people');

-- An account older than the history: nobody can tell whether it is the first time, so the person hears.
select pg_temp.start_over();
update auth.users set email_confirmed_at = now() - interval '91 days' where id = pg_temp.person('ben');
select count(pg_temp.try('ben', 1, 'ok', 'tablet'));
select is(current_setting('t.new'), 'true', 'an old account without any history counts as a new device');

select pg_temp.start_over();
select count(pg_temp.try('ann', 1, 'ok', 'laptop'));
select count(pg_temp.try('ann', 1, 'ok', 'phone'));
select count(pg_temp.try('ben', 1, 'ok', 'laptop'));
select count(pg_temp.try('ann', 1, 'ok', 'phone', 'sign_out_everywhere'));
select is(current_setting('t.new'), 'false', 'signing out everywhere is no sign-in');
select results_eq(
  'select mark_hash, user_id from public.browser_marks order by user_id',
  $$ values (pg_temp.hash('phone'), pg_temp.person('ann')), (pg_temp.hash('laptop'), pg_temp.person('ben')) $$,
  '"everywhere else" takes the marks of all other browsers of this person');
select count(pg_temp.try('ann', 1, 'ok', null, 'sign_out_everywhere'));
select is((select count(*) from public.browser_marks where user_id = pg_temp.person('ann')), 0::bigint,
  'and "everywhere" takes them all');
select count(pg_temp.try('ann', 1, 'ok', 'laptop'));
select count(pg_temp.try('ann', 1, 'ok', 'tablet'));
select count(pg_temp.try('ann', 1, 'wrong', 'phone', 'password_set'));
select is((select count(*) from public.browser_marks where user_id = pg_temp.person('ann')), 2::bigint,
  'a new password that was refused changes no mark');
select count(pg_temp.try('ann', 1, 'ok', 'phone', 'password_set'));
select is(current_setting('t.new'), 'false', 'setting a password is no sign-in');
select results_eq(
  'select mark_hash, user_id from public.browser_marks order by user_id',
  $$ values (pg_temp.hash('phone'), pg_temp.person('ann')), (pg_temp.hash('laptop'), pg_temp.person('ben')) $$,
  'a new password takes the marks of the person and marks this browser');
select count(pg_temp.try('ann', 1, 'ok', null, 'password_set'));
select is((select count(*) from public.browser_marks where user_id = pg_temp.person('ann')), 0::bigint,
  'without a mark it takes them all');

-- An admin's browser is marked by the password already: otherwise strangers could keep the password paused on
-- every browser the admin has. Only an app code gives a mark that counts for app codes.
create function pg_temp.flags() returns text language sql as $$
  select string_agg(by_app_code::text, ' ') from public.browser_marks where user_id = pg_temp.person('adi');
$$;
select pg_temp.start_over();
select count(pg_temp.try('adi', 1, 'ok', 'desk', 'password'));
select is(pg_temp.flags(), 'false', 'the password marks the browser of an admin');
select count(pg_temp.tries(5, 'adi', v)) from generate_series(20, 29) v;
select is(pg_temp.try('adi', 30), 'paused', 'ten strangers pause the password');
select is(pg_temp.try('adi', 1, 'ok', 'desk'), 'ok', 'but not in the browser of the admin');
select count(pg_temp.tries(5, 'adi', v, kind => 'app_code')) from generate_series(20, 29) v;
select is(pg_temp.try('adi', 1, 'ok', 'desk', 'app_code'), 'paused',
  'with the password alone nobody gets past the limit of app codes');
select is(pg_temp.flags(), 'false', 'nor to a better mark');
select pg_temp.pass('61 minutes');
select count(pg_temp.try('adi', 1, 'ok', 'desk', 'app_code'));
select is(pg_temp.flags(), 'true', 'a right app code makes the mark count for app codes');
select is(current_setting('t.new'), 'false', 'and tells nobody about a device');
select count(pg_temp.try('adi', 1, 'ok', 'desk', 'password'));
select is(pg_temp.flags(), 'true', 'signing in again keeps it so');
select count(pg_temp.tries(5, 'adi', v, kind => 'app_code')) from generate_series(20, 29) v;
select is(pg_temp.try('adi', 1, 'wrong', 'desk', 'app_code'), 'ok', 'now strangers do not pause it');
select count(pg_temp.try('adi', 2, 'ok', 'other', 'link'));
select is(current_setting('t.new'), 'true', 'an admin hears about a browser without a mark');

-- A changed password -------------------------------------------------------------------------------

-- US3 scenario 6: told in the transaction of the sign-in service itself, so it holds also when our server
-- hears nothing more. As the role of the service: tests/db.
select ok((select prosecdef and proconfig::text = '{"search_path=\"\""}' from pg_proc
            where oid = 'public.follow_password()'::regprocedure),
  'the trigger runs as its owner, with an empty search_path');
create function pg_temp.set_password(who text, hash text) returns void language sql as
  $$ update auth.users set encrypted_password = hash where id = pg_temp.person(who) $$;
-- The job for a person, and when their password was set: "now", "before" or "never".
create function pg_temp.password_state(who text) returns text language sql as $$
  select (select count(*) from public.jobs where kind = 'password_changed'
             and payload = jsonb_build_object('user_id', pg_temp.person(who))) || ' told, set '
      || (select case when c.password_set_at is null then 'never' when c.password_set_at >= now() then 'now'
                      else 'before' end
            from public.customers c where c.id = pg_temp.person(who));
$$;

-- A first password of ann's, confirmed so many minutes ago, with an event of our gate so many seconds ago.
create function pg_temp.first_password(confirmed int, gate int, answer text default 'open',
  kind text default 'password_set', who text default 'ann') returns text language plpgsql as $$
begin
  perform pg_temp.start_over();
  -- The age of the account is not that of its row in customers, and it may have waited to be confirmed.
  update auth.users set encrypted_password = null, created_at = now() - interval '6 days',
         email_confirmed_at = now() - make_interval(mins => confirmed)
   where id = pg_temp.person('ann');
  update public.customers set password_set_at = null, created_at = now() where id = pg_temp.person('ann');
  insert into public.sign_in_events (kind, result, user_id, ip, at)
  select kind, answer, pg_temp.person(who), '10.0.0.1', now() - make_interval(secs => gate) where gate is not null;
  perform pg_temp.set_password('ann', 'first');
  return pg_temp.password_state('ann');
end;
$$;
select is(pg_temp.first_password(14, 45), '0 told, set now',
  'the first password on our page, right after confirming the address, is part of registering');
select pg_temp.set_password('ann', 'second');
select is(pg_temp.password_state('ann'), '1 told, set now', 'the second one is told, however new the account');
select pg_temp.set_password('ann', 'third');
select is(pg_temp.password_state('ann'), '2 told, set now', 'and every further one by a job of its own');
select is(pg_temp.first_password(16, 45), '1 told, set now',
  'the first one of an older account is told, also when its row in customers is new');
select is(pg_temp.first_password(14, null), '1 told, set now', 'so is one that our gate knows nothing of');
select is(pg_temp.first_password(14, 75), '1 told, set now', 'or was asked about too long ago');
select is(pg_temp.first_password(14, 45, 'refused'), '1 told, set now', 'or that is over at our gate');
select is(pg_temp.first_password(14, 45, 'open', 'code'), '1 told, set now', 'or a try of another kind');
select is(pg_temp.first_password(14, 45, 'open', 'password_set', 'ben'), '1 told, set now', 'or of another person');
select pg_temp.set_password('ann', 'third');

update public.customers set password_set_at = now() - interval '9 days' where id = pg_temp.person('ann');
select pg_temp.start_over();
select pg_temp.set_password('ann', 'third');
update auth.users set last_sign_in_at = now() where id = pg_temp.person('ann');
select is(pg_temp.password_state('ann'), '0 told, set before', 'the same value, or another column, is no change');
select pg_temp.set_password('ann', '');
select pg_temp.set_password('ann', null);
select is(pg_temp.password_state('ann'), '0 told, set before', 'nor is a password that is taken away');
select pg_temp.set_password('ann', 'fourth');
select is(pg_temp.password_state('ann'), '1 told, set now', 'one after that is');

insert into auth.users (id, email, created_at)
  values (pg_temp.person('k99'), 'k99-080@example.test', now());
select lives_ok($$ select pg_temp.set_password('k99', 'first') $$,
  'somebody without a row in customers can be given a password');
select is((select count(*) from public.jobs where payload ->> 'user_id' = pg_temp.person('k99')::text), 1::bigint,
  'and it is told, as nobody knows that it is the first');

-- The marks. Our server asks the gate, the service changes the password, and our server gives the result.
create function pg_temp.result(answer text, who text, mark text) returns void language plpgsql as $$
begin
  perform tests.as_server();
  perform public.sign_in_result(current_setting('t.event')::bigint, answer, pg_temp.person(who), 'Firefox',
    pg_temp.hash(mark));
  reset role;
end;
$$;
create function pg_temp.marks(who text) returns text language sql as $$
  select coalesce(string_agg(name || case when m.by_app_code then '+' else '' end, ' ' order by name), 'none')
    from public.browser_marks m join unnest(array['desk', 'laptop', 'phone']) name on pg_temp.hash(name) = m.mark_hash
   where m.user_id = pg_temp.person(who);
$$;
select pg_temp.start_over();
select count(pg_temp.try(w, 1, 'ok', m)) from unnest(array['ann', 'ben']) w, unnest(array['laptop', 'phone']) m;
select count(pg_temp.try('ann', 1, null, 'phone', 'password_set'));
select pg_temp.set_password('ann', 'fifth');
select is(pg_temp.marks('ann') || ', ' || pg_temp.marks('ben'), 'none, laptop phone',
  'without any result all marks of the person are gone, and nobody else''s');
select pg_temp.result('refused', 'ann', 'phone');
select is(pg_temp.marks('ann'), 'none', 'also when our server took the change for refused');
select count(pg_temp.try('ann', 1, 'ok', 'laptop'));
select is(current_setting('t.new'), 'true', 'so the next sign-in of an old browser is told');

select count(pg_temp.try('ann', 1, null, 'phone', 'password_set'));
select pg_temp.set_password('ann', 'sixth');
select pg_temp.result('ok', 'ann', 'phone');
select is(pg_temp.marks('ann'), 'phone', 'with the result the present browser has its mark again, and only that');
select count(pg_temp.try('ann', 1, 'ok', 'phone'));
select is(current_setting('t.new'), 'false', 'it does not count as new');

-- An admin's browser that had given an app code keeps the mark that counts for app codes.
select pg_temp.start_over();
select count(pg_temp.try('adi', 1, 'ok', 'desk', 'app_code'));
select count(pg_temp.try('adi', 1, 'ok', 'phone', 'password'));
select count(pg_temp.try('adi', 1, null, 'desk', 'password_set'));
select pg_temp.set_password('adi', 'first');
select pg_temp.result('ok', 'adi', 'desk');
select is(pg_temp.marks('adi'), 'desk+', 'the mark of an app code comes back as one');
select count(pg_temp.try('adi', 1, 'ok', 'phone', 'password'));
select count(pg_temp.try('adi', 1, null, 'phone', 'password_set'));
select pg_temp.set_password('adi', 'second');
select pg_temp.result('ok', 'adi', 'phone');
select is(pg_temp.marks('adi'), 'phone', 'a mark of the password alone does not become one');
select count(pg_temp.try('adi', 1, 'ok', 'desk', 'app_code'));
select count(pg_temp.try('adi', 1, null, 'desk', 'password_set'));
select pg_temp.set_password('adi', 'third');
select pg_temp.result('ok', 'adi', 'laptop');
select is(pg_temp.marks('adi'), 'laptop', 'nor does the mark of another browser than the one at the gate');

-- Somebody else than the person of the gate gets no mark for app codes.
select pg_temp.start_over();
select count(pg_temp.try('adi', 1, 'ok', 'desk', 'app_code'));
select count(pg_temp.try('adi', 1, null, 'desk', 'password_set'));
select pg_temp.result('ok', 'ada', 'desk');
select is(pg_temp.marks('ada'), 'desk', 'the kind of the mark belongs to the person of the gate');

-- A try from before the change may have used the old password.
create function pg_temp.late_result(try_kind text, in_time boolean) returns text language plpgsql as $$
begin
  perform pg_temp.start_over();
  if in_time then
    perform pg_temp.set_password('adi', gen_random_uuid()::text);
  end if;
  perform pg_temp.try('adi', 1, null, 'desk', try_kind);
  if not in_time then
    perform pg_temp.set_password('adi', gen_random_uuid()::text);
  end if;
  perform pg_temp.result('ok', 'adi', 'desk');
  return pg_temp.marks('adi');
end;
$$;
select is(pg_temp.late_result(kind, false), 'none', 'no mark after a change of the password in between: ' || kind)
  from unnest(array['password', 'code', 'link', 'google', 'apple', 'azure', 'app_code']) kind;
select is(pg_temp.late_result('password', true), 'desk', 'a try that began after the change gives one');

-- When admin access ends or begins anew, an open try cannot bring back a mark for app codes.
create function pg_temp.mark_after(change text, try_kind text) returns text language plpgsql as $$
declare
  session uuid := gen_random_uuid();
  code text;
begin
  perform pg_temp.start_over();
  insert into public.admin_users (user_id) values (pg_temp.person('adi')) on conflict do nothing;
  if change = 'accept' then
    code := public.start_admin_setup(pg_temp.person('adi'));
    insert into auth.sessions (id, user_id, created_at) values (session, pg_temp.person('adi'), now());
    insert into auth.mfa_amr_claims (id, session_id, created_at, updated_at, authentication_method)
    values (gen_random_uuid(), session, now(), now(), 'password');
  end if;
  perform pg_temp.try('adi', 1, 'ok', 'desk', 'app_code');
  perform pg_temp.try('adi', 1, null, 'desk', try_kind);
  case change
    when 'reset' then perform public.start_admin_setup(pg_temp.person('adi'));
    when 'removal' then perform public.revoke_admin(pg_temp.person('adi'));
    when 'accept' then
      if not public.accept_setup_code(pg_temp.person('adi'), session, code) then
        return 'the code was refused';
      end if;
  end case;
  perform pg_temp.result('ok', 'adi', 'desk');
  return pg_temp.marks('adi');
end;
$$;
select is(pg_temp.mark_after(change, kind), 'desk', format('no mark for app codes: %s during %s', change, kind))
  from unnest(array['reset', 'removal', 'accept']) change, unnest(array['app_code', 'password_set']) kind;
insert into public.admin_users (user_id) values (pg_temp.person('adi')) on conflict do nothing;
delete from public.admin_setup;

-- Emails about pauses ------------------------------------------------------------------------------

select pg_temp.start_over();
select count(pg_temp.tries(7, 'ann', 1));
select count(pg_temp.tries(7, 'ann', 2));
select count(pg_temp.tries(7, 'nobody', 1));
select results_eq(
  $$ select kind, key, payload ->> 'user_id', payload - 'user_id' - 'event_id' from public.jobs $$,
  $$ values ('pause_notice', 'pause_notice:password:' || pg_temp.person('ann') || ':' || pg_temp.today(),
             pg_temp.person('ann')::text, '{}'::jsonb) $$,
  'the owner of a known address is told once a day, with ids only; for an unknown one nobody is');

-- One visitor cannot use up the emails of the day with the addresses of others.
insert into auth.users (id, email, email_confirmed_at, created_at)
  select pg_temp.person('k' || n), 'k' || n || '-080@example.test', now(), now() from generate_series(1, 14) n;
create function pg_temp.told() returns text language sql as $$
  select string_agg(p.who, ' ' order by p.who)
    from public.jobs j
    join (select 'k' || n as who from generate_series(1, 9) n) p
      on pg_temp.person(p.who)::text = j.payload ->> 'user_id';
$$;
select pg_temp.start_over();
select count(pg_temp.tries(6, 'k' || n, 1)) from generate_series(1, 5) n;
select is(pg_temp.told(), 'k1 k2 k3', 'one visitor causes at most three such emails a day');
select is((select count(*) from public.sign_in_events where result = 'paused'), 5::bigint,
  'the other pauses stand in the history all the same');
select count(pg_temp.tries(6, 'k4', 2));
select is(pg_temp.told(), 'k1 k2 k3 k4', 'another visitor still causes one');
update public.jobs set created_at = created_at - interval '1 day';
update public.sign_in_events set at = at - interval '1 day';
select count(pg_temp.tries(6, 'k5', 1));
select is(pg_temp.told(), 'k1 k2 k3 k4 k5', 'and the next day the same one');
-- Ten a day for the whole site, so that the emails of the day last, however many visitors there are.
select pg_temp.start_over();
select count(pg_temp.tries(6, 'k' || n, n)) from generate_series(1, 12) n;
select is((select count(*) from public.jobs), 10::bigint, 'twelve visitors cause ten such emails in all');
update public.jobs set state = 'done', done_at = now();
select count(pg_temp.tries(6, 'k13', 13));
select is((select count(*) from public.jobs), 10::bigint, 'also when they have gone out');
select count(pg_temp.tries(6, 'adi', 1, kind => 'app_code'));
select is((select count(*) from public.jobs where payload ? 'about_user_id'),
  (select count(*) from public.admin_users), 'admins still hear about their app codes');
update public.jobs set created_at = created_at - interval '1 day';
select count(pg_temp.try('k13', 13));
select is((select count(*) from public.jobs where created_at >= now()), 1::bigint, 'the next day begins at zero');
select pg_temp.start_over();
select count(pg_temp.tries(6, 'adi', 1, kind => 'app_code'));
select pg_temp.setting('email.daily_allowance', '8');
select count(pg_temp.tries(6, 'k' || n, n)) from generate_series(1, 4) n;
select is((select count(*) from public.jobs where not payload ? 'about_user_id'), 2::bigint,
  'with a small allowance a quarter of it, not counting those about app codes');
select pg_temp.setting('email.daily_allowance', '100');

-- The day is the one of the business.
select pg_temp.start_over();
select pg_temp.setting('business.timezone', '"Pacific/Kiritimati"');
select count(pg_temp.tries(6, 'ann', 1));
select pg_temp.setting('business.timezone', '"Pacific/Pago_Pago"');
select count(pg_temp.tries(6, 'ann', 2));
select is((select count(distinct key) from public.jobs), 2::bigint,
  'where it is another day at the same moment, it is another email');
select ok(exists (select 1 from public.jobs where key like
    '%:' || to_char(now() at time zone 'Pacific/Kiritimati', 'YYYY-MM-DD')), 'the day of its time zone');
update public.business_settings set value = '"TODO(owner)"', status = 'todo_owner'
 where key = 'business.timezone';

select pg_temp.start_over();
select count(pg_temp.tries(5, 'adi', 1, kind => 'app_code'));
select results_eq(
  $$ select kind, payload ->> 'user_id', payload ->> 'about_user_id', payload ? 'event_id'
       from public.jobs order by 2 $$,
  $$ select 'pause_notice', a.user_id::text, pg_temp.person('adi')::text, true
       from public.admin_users a order by 2 $$,
  'with the fifth wrong app code every admin has a job of their own');

-- The settings --------------------------------------------------------------------------------------

select results_eq(
  $$ select key, value, status, is_public, coalesce(description, '') <> '' from public.business_settings
      where key like 'auth.%' or key like 'email.%' order by key collate "C" $$,
  $$ values ('auth.admin_idle_minutes', '120'::jsonb, 'set', false, true),
            ('auth.admin_max_hours', '12', 'set', false, true),
            ('auth.customer_idle_days', '30', 'set', false, true),
            ('auth.history_days', '90', 'set', false, true),
            ('auth.password_tries', '5', 'set', false, true),
            ('auth.password_tries_per_address', '50', 'set', false, true),
            ('auth.pause_minutes', '15', 'set', false, true),
            ('email.daily_allowance', '100', 'set', false, true) $$,
  'the seeded settings of sign-in');
create temp table seeded as
  select key, value from public.business_settings where key like 'auth.%' or key like 'email.%';
-- Stricter values count, looser ones do not: otherwise an open admin session could switch off its own limits.
create temp table bounds (key text, stricter int, looser int, looser_gives int);
insert into bounds values
  ('auth.admin_max_hours', 11, 13, 12), ('auth.admin_idle_minutes', 119, 121, 120),
  ('auth.customer_idle_days', 29, 31, 30), ('auth.password_tries', 4, 6, 5),
  ('auth.password_tries_per_address', 49, 51, 50), ('auth.pause_minutes', 16, 14, 15),
  ('auth.history_days', 89, 91, 91), ('email.daily_allowance', 99, 101, 101);
select set_eq('select key from bounds', 'select key from seeded', 'each setting of sign-in has a bound or is free');
select pg_temp.setting(key, to_jsonb(stricter)) from bounds;
select is(public.sign_in_setting(key), stricter, 'a stricter setting counts: ' || key) from bounds;
select pg_temp.setting(key, to_jsonb(looser)) from bounds;
select is(public.sign_in_setting(key), looser_gives, 'a looser one only where it is free: ' || key) from bounds;
select pg_temp.setting(key, case key when 'auth.pause_minutes' then '1' else '999999' end::jsonb) from bounds;
select is(public.sign_in_setting(key), case when looser_gives = looser then 999999 else looser_gives end,
  'nor a much looser one: ' || key) from bounds;
-- Too strict would lock out the people it protects.
create temp table extremes (key text, value int, gives int);
insert into extremes values
  ('auth.pause_minutes', 999999, 1440), ('auth.pause_minutes', 1441, 1440), ('auth.pause_minutes', 1440, 1440),
  ('auth.admin_idle_minutes', 1, 5), ('auth.admin_idle_minutes', 4, 5), ('auth.admin_idle_minutes', 5, 5),
  ('auth.admin_idle_minutes', 6, 6);
create function pg_temp.with_setting(name text, new_value int) returns int language plpgsql as $$
begin
  perform pg_temp.setting(name, to_jsonb(new_value));
  return public.sign_in_setting(name);
end;
$$;
select is(pg_temp.with_setting(key, value), gives, format('%s: %s gives %s', key, value, gives)) from extremes;
select pg_temp.setting(s.key, v.value) from seeded s, (values ('"7"'::jsonb)) v(value);
select is(public.sign_in_setting(key), value::text::int, 'unusable text means the seeded value: ' || key)
  from seeded;
create function pg_temp.days_with(new_value jsonb) returns int language plpgsql as $$
begin
  perform pg_temp.setting('auth.history_days', new_value);
  return public.sign_in_setting('auth.history_days');
end;
$$;
select is(pg_temp.days_with('999999'), 999999, 'the largest number, where it is free');
select is(pg_temp.days_with(v.value), 90, format('unusable: %s', v.value))
  from unnest(array['0', '-3', '2.5', '1000000', 'true', '[5]']::jsonb[]) as v(value);
delete from public.business_settings where key in (select key from seeded);
select is(public.sign_in_setting(key), value::text::int, 'a missing one too: ' || key) from seeded;
select throws_ok($$ select public.sign_in_setting('auth.no_such') $$, '22023', null,
  'a name with a typing error is an error, not "no limit"');

select pg_temp.start_over();
select pg_temp.setting('auth.password_tries', '2');
select pg_temp.setting('auth.password_tries_per_address', '4');
select pg_temp.setting('auth.pause_minutes', '20');
select is(pg_temp.tries(3, 'ann', 1), 'ok ok paused', 'the limit per visitor follows its setting');
select count(pg_temp.tries(2, 'ann', 2));
select is(pg_temp.try('ann', 3), 'paused', 'and the one per address');
select pg_temp.start_over();
select count(pg_temp.tries(3, 'ann', 1));
select pg_temp.pass('19 minutes 50 seconds');
select is(pg_temp.try('ann', 1), 'paused', 'and the length of the pause');
select pg_temp.pass('15 seconds');
select is(pg_temp.try('ann', 1), 'ok', 'which then ends');

-- Settings that would switch the limits off.
select pg_temp.setting('auth.password_tries', '999999');
select pg_temp.setting('auth.password_tries_per_address', '999999');
select pg_temp.setting('auth.pause_minutes', '1');
select pg_temp.start_over();
select is(pg_temp.tries(6, 'ann', 1), 'ok ok ok ok ok paused', 'five wrong tries pause, whatever the setting');
select pg_temp.pass('14 minutes 50 seconds');
select is(pg_temp.try('ann', 1), 'paused', 'for 15 minutes, whatever the setting');
select pg_temp.start_over();
select count(pg_temp.tries(5, 'ann', v)) from generate_series(1, 10) v;
select is(pg_temp.try('ann', 11), 'paused', 'and fifty pause everybody, whatever the setting');
delete from public.business_settings where key in (select key from seeded);
insert into public.business_settings (key, value, status) select key, value, 'set' from seeded;

-- Emails that people cause themselves --------------------------------------------------------------

-- Three of a kind a day, or one account could use up the emails of everybody.
create function pg_temp.told(who text, what text) returns bigint language sql as $$
  select count(*) from public.jobs where kind = what and payload ->> 'user_id' = pg_temp.person(who)::text;
$$;
select pg_temp.start_over();
select count(pg_temp.try('ann', 1, 'ok', 'own', 'password'));
select count(pg_temp.try('ann', v, 'ok', 'new' || v, 'password')) from generate_series(2, 4) v;
select is(pg_temp.told('ann', 'new_device'), 3::bigint, 'the third new browser of a day is told');
update public.jobs set state = 'done', done_at = now() where key = (select min(key) from public.jobs where kind = 'new_device');
update public.jobs set state = 'failed' where key = (select max(key) from public.jobs where kind = 'new_device');
select count(pg_temp.try('ann', 5, 'ok', 'new5', 'password'));
select is(current_setting('t.new'), 'true', 'the fourth is a new browser');
select is((select count(*) from public.sign_in_events where new_device and user_id = pg_temp.person('ann')), 4::bigint,
  'and in the history');
select is(pg_temp.told('ann', 'new_device'), 3::bigint, 'but not told, whatever became of the three');
select count(pg_temp.try('ben', v, 'ok', 'new' || v, 'password')) from generate_series(1, 2) v;
select is(pg_temp.told('ben', 'new_device'), 2::bigint, 'another person has their own count');
select pg_temp.set_password('ann', 'day' || n) from generate_series(1, 3) n;
select is(pg_temp.told('ann', 'password_changed'), 3::bigint, 'so has another kind');
select pg_temp.set_password('ann', 'day4');
select is(pg_temp.told('ann', 'password_changed'), 3::bigint, 'the fourth new password of a day is not told');
select is((select count(*) from public.browser_marks where user_id = pg_temp.person('ann')), 0::bigint,
  'but ends the marks as always');
update public.jobs set created_at = (public.email_day(now())).starts_at - interval '1 microsecond';
select count(pg_temp.try('ann', 6, 'ok', 'new6', 'password'));
select is(pg_temp.told('ann', 'new_device'), 4::bigint, 'the next day a new browser is told again');
select pg_temp.set_password('ann', 'day5');
select is(pg_temp.told('ann', 'password_changed'), 4::bigint, 'and a new password');

-- Emails that strangers can ask for ----------------------------------------------------------------

create function pg_temp.ask(who text, visitor int, strict boolean default false, kind text default 'sign_in',
                            n int default 1) returns text
language plpgsql as $$
declare
  answers text[];
begin
  perform tests.as_server();
  for i in 1..n loop
    answers := answers || public.email_gate(kind, pg_temp.hash(who), ('10.0.1.' || visitor)::inet, strict);
  end loop;
  reset role;
  return array_to_string(answers, ' ');
end;
$$;

select pg_temp.start_over();
select is(pg_temp.ask('ann', 1, n => 4), 'ok ok ok quiet', 'three emails of a kind an hour for one address');
select is(pg_temp.ask('ann', 2), 'quiet', 'whoever asks');
select is(pg_temp.ask('ann', 1, kind => 'reset'), 'ok', 'another kind has its own count');
select is(pg_temp.ask('nobody', 1, n => 4), 'ok ok ok quiet', 'an unknown address gets the same');
select results_eq(
  $$ select result, email_kind, count(*) from public.sign_in_events
      where kind = 'email_request' and address_hash = pg_temp.hash('ann') and user_id is null
      group by 1, 2 order by 1, 2 $$,
  $$ values ('ok', 'reset', 1::bigint), ('ok', 'sign_in', 3::bigint), ('refused', 'sign_in', 2::bigint) $$,
  'every request is written, with its answer');
select pg_temp.pass('50 minutes');
select is(pg_temp.ask('ann', 1, n => 3), 'quiet quiet quiet', 'still too many');
select pg_temp.pass('11 minutes');
select is(pg_temp.ask('ann', 1), 'ok', 'quiet requests do not prolong it');

-- Asking for emails does not use up tries, nor the other way round.
select is(pg_temp.tries(6, 'ann', 1), 'ok ok ok ok ok paused', 'the tries count on their own');

select pg_temp.start_over();
select is((select string_agg(pg_temp.ask('p' || i, 1), ' ') from generate_series(1, 21) i),
  repeat('ok ', 20) || 'quiet', 'twenty an hour for one visitor');
select is(pg_temp.ask('p21', 2), 'ok', 'another visitor may go on');

-- The limit of the day, at a made-up noon: the time zone is moved so that it is between 12 and 13 there.
select pg_temp.setting('business.timezone', to_jsonb(
  'XXX' || to_char((extract(hour from now() at time zone 'UTC')::int - 12), 'FMSG00')));
select is(extract(hour from now() at time zone public.business_timezone())::int, 12, 'it is noon');
select pg_temp.start_over();
select count(pg_temp.ask('p' || i, 1)) from generate_series(1, 20) i;
select pg_temp.pass('61 minutes');
select is((select string_agg(pg_temp.ask('q' || i, 1), ' ') from generate_series(1, 11) i),
  repeat('ok ', 10) || 'quiet', 'thirty a day for one visitor');
select pg_temp.pass('13 hours');
select is(pg_temp.ask('q12', 1), 'ok', 'the next day begins at zero');

select pg_temp.start_over();
select is(pg_temp.ask('ann', 1, true, n => 3), 'ok ok quiet', 'without a robot check: two an hour for an address');
select pg_temp.start_over();
select is((select string_agg(pg_temp.ask('p' || i, 1, true), ' ') from generate_series(1, 11) i),
  repeat('ok ', 10) || 'quiet', 'ten an hour for a visitor');
select pg_temp.pass('61 minutes');
select is((select string_agg(pg_temp.ask('q' || i, 1, true), ' ') from generate_series(1, 6) i),
  repeat('ok ', 5) || 'quiet', 'and fifteen a day');
select pg_temp.start_over();
select is(pg_temp.ask('ann', 1, null, n => 3), 'ok ok quiet', 'an unknown form of the check is the strict one');

-- The allowance of the day.
select pg_temp.start_over();
insert into public.email_log (kind, result) select 'welcome', 'sent' from generate_series(1, 81);
insert into public.email_log (kind, result) select 'welcome', 'failed' from generate_series(1, 50);
insert into public.email_log (kind, result, at)
  select 'welcome', 'sent', date_trunc('day', now(), 'UTC') - interval '1 second' from generate_series(1, 50);
insert into public.sign_in_events (kind, result, email_kind, address_hash, ip, at)
  select 'email_request', 'ok', 'sign_in', pg_temp.hash('yesterday'), '10.0.2.1',
         date_trunc('day', now(), 'UTC') - interval '1 second' from generate_series(1, 95);
select is(pg_temp.ask('ann', 1, n => 4), 'ok ok ok quiet', '81 emails sent and three let through');
select tests.as_server();
select is(public.email_requests_today(), 84,
  'the server can ask for the number: of today, without what failed or was refused');
reset role;
select is(pg_temp.ask('ben', 1), 'ok', 'the 85th');
select is(pg_temp.ask('nobody', 2), 'used_up', 'the last 15 are kept for warnings and for admins');
select is(pg_temp.ask('ann', 1), 'used_up', 'which is said first, so it tells nothing about an address');
select is(pg_temp.ask('adi', 3), 'used_up', 'not even that it is an admin''s');
select is((select count(*) from public.sign_in_events where result = 'refused'), 4::bigint,
  'these requests are written too');
delete from public.email_log;
select pg_temp.start_over();
insert into public.email_log (kind, result) select 'welcome', 'sent' from generate_series(1, 64);
select is(pg_temp.ask('ann', 1, true), 'ok', 'without a passed check the 65th may go');
select is(pg_temp.ask('ben', 2, true) || ' ' || pg_temp.ask('ben', 2, null), 'used_up used_up',
  'then 20 are left that only the others can use');
select is(pg_temp.ask('ben', 2), 'ok', 'and they can');
insert into public.email_log (kind, result) select 'welcome', 'sent' from generate_series(1, 30);
select pg_temp.setting('email.daily_allowance', '200');
select is(pg_temp.ask('nobody', 2), 'ok', 'a higher allowance counts at once');
select pg_temp.setting('email.daily_allowance', '100');

-- A whole day of requests, each by a visitor and for an address of its own, until the answer is `used_up`.
-- For known addresses the emails really go out, and every warning they cause too. With pauses, each request
-- up to the 14th comes with a paused password. Returns how many were let through.
create function pg_temp.whole_day(known boolean, pauses boolean) returns int language plpgsql as $$
declare
  job record;
begin
  perform pg_temp.start_over();
  delete from public.email_log;
  for n in 1..200 loop
    if pauses and n <= 14 then
      perform pg_temp.tries(6, case when known then 'k' else 'unknown' end || n, n);
    end if;
    if pg_temp.ask('day' || n, n) = 'used_up' then
      return n - 1;
    end if;
    if known then
      perform public.log_email('sign_in', null, 'sent', null);
    end if;
    for job in update public.jobs set state = 'done', done_at = now() where state = 'waiting' returning kind loop
      perform public.log_email(job.kind, null, 'sent', null);
    end loop;
  end loop;
end;
$$;
select is(pg_temp.whole_day(known, pauses), 85,
  format('85 requests a day, addresses known: %s, with pauses: %s', known, pauses))
  from unnest(array[false, true]) known, unnest(array[false, true]) pauses;
select count(pg_temp.whole_day(true, true));
select is((select count(*) from public.email_log where result = 'sent'), 85::bigint + 10
            + (select count(*) from public.admin_users),
  'and with 85 to known addresses, ten warnings and the alarm of the admins, the allowance is kept');
select is((select pg_temp.whole_day(false, false) from pg_temp.setting('email.daily_allowance', to_jsonb(v.allowance))),
    v.let_through, format('an allowance of %s lets %s through', v.allowance, v.let_through))
  from (values (21, 6), (20, 5), (19, 5), (10, 3), (4, 1), (1, 1)) as v(allowance, let_through);
select pg_temp.setting('email.daily_allowance', '100');
delete from public.email_log;

select tests.as_server();
select throws_ok($$ select public.email_gate('sign_in', null, '10.0.0.1', false) $$, '22023', null,
  'a request without an address is refused');
select throws_ok($$ select public.email_gate('Not a kind', pg_temp.hash('ann'), '10.0.0.1', false) $$,
  '22023', null, 'so is a kind that is none');
select throws_ok($$ select public.email_gate('welcome', pg_temp.hash('ann'), '10.0.0.1', false) $$,
  '22023', null, 'or one that strangers cannot ask for: it would be counted twice');
select throws_ok($$ select public.email_gate(null, pg_temp.hash('ann'), '10.0.0.1', false) $$,
  '22023', null, 'or a missing one');
reset role;

-- At 80% every admin is told, once a day.
delete from public.jobs;
delete from public.email_log;
insert into public.email_log (kind, result) select 'sign_in', 'sent' from generate_series(1, 78);
create function pg_temp.sent(result text default 'sent') returns int language plpgsql as $$
declare
  n int;
begin
  perform tests.as_server();
  n := public.log_email('sign_in', null, result, null);
  reset role;
  return n;
end;
$$;
select is(pg_temp.sent(), 79, 'the 79th email of a hundred');
select is((select count(*) from public.jobs), 0::bigint, 'tells nobody');
select is(pg_temp.sent(), 80, 'the 80th');
select results_eq(
  'select kind, key, payload from public.jobs order by key',
  $$ select 'email_allowance',
            'email_allowance:' || pg_temp.today()
              || ':' || a.user_id,
            jsonb_build_object('user_id', a.user_id)
       from public.admin_users a order by 2 $$,
  'tells every admin, by a job for each');
select count(pg_temp.sent());
select is((select count(*) from public.jobs), (select count(*) from public.admin_users), 'and only once a day');

-- The day of the email service ---------------------------------------------------------------------

-- Its quota goes by the UTC day, wherever the business is. Limits for visitors go by the day of the business.

-- At fixed moments, with a session in another zone as well: 23:59 and 00:00 UTC, then 23:59 and 00:00 in Denver.
set local timezone = 'Pacific/Honolulu';
select results_eq(
  $$ select d.day, d.starts_at from unnest(array['2026-07-01 23:59:59.999999+00', '2026-07-02 00:00+00',
       '2026-07-02 06:00+00']::timestamptz[]) with ordinality m(at, position), public.email_day(m.at) d
      order by m.position $$,
  $$ values ('2026-07-01'::date, '2026-07-01 00:00+00'::timestamptz), ('2026-07-02', '2026-07-02 00:00+00'),
            ('2026-07-02', '2026-07-02 00:00+00') $$,
  'the day of the emails is the UTC day');
set local timezone = 'UTC';
select pg_temp.setting('business.timezone', '"America/Denver"');
delete from public.email_log;
create function pg_temp.count_at(n int, moment timestamptz) returns int language plpgsql as $$
begin
  insert into public.email_log (kind, result, at) select 'welcome', 'sent', moment from generate_series(1, n);
  return public.emails_sent_today(moment);
end;
$$;
select is(pg_temp.count_at(1, '2026-07-01 23:59:59.999999+00'), 1, 'one email just before midnight UTC');
select is(pg_temp.count_at(2, '2026-07-02 00:00+00'), 2, 'at midnight UTC the count begins at zero');
select is(pg_temp.count_at(4, '2026-07-02 05:59:59.999999+00'), 6, 'it goes on until midnight in Denver');
select is(pg_temp.count_at(8, '2026-07-02 06:00+00'), 14, 'and after it');

-- The others read the clock. At every hour the two midnights below are hours apart, and the one of the business
-- is more than an hour ago, so that the limits of an hour play no part.
select pg_temp.setting('business.timezone', to_jsonb(
  case when extract(hour from now() at time zone 'America/Denver') = 0 then 'America/New_York'
       else 'America/Denver' end));
create temp table midnights as
  select date_trunc('day', now(), 'UTC') as utc, date_trunc('day', now(), public.business_timezone()) as local;
create function pg_temp.emails(n int, moment timestamptz) returns void language sql as $$
  insert into public.email_log (kind, result, at) select 'welcome', 'sent', moment from generate_series(1, n);
$$;
create function pg_temp.requests(n int, moment timestamptz, visitor int default 99) returns void language sql as $$
  insert into public.sign_in_events (kind, result, email_kind, address_hash, ip, at)
  select 'email_request', 'ok', 'sign_in', pg_temp.hash('earlier' || i), ('10.0.1.' || visitor)::inet, moment
    from generate_series(1, n) i;
$$;

-- Numbers that show by their sum which ones were counted.
select pg_temp.start_over();
delete from public.email_log;
select count(pg_temp.emails(1, utc - interval '1 microsecond')), count(pg_temp.emails(2, utc)),
       count(pg_temp.emails(4, local - interval '1 microsecond')), count(pg_temp.emails(8, local)),
       count(pg_temp.requests(16, utc - interval '1 microsecond')), count(pg_temp.requests(32, utc)),
       count(pg_temp.requests(64, local - interval '1 microsecond')), count(pg_temp.requests(128, local))
  from midnights;
select is(public.email_requests_today(), (select 34 + case when local > utc then 204 else 0 end from midnights),
  'the number for the check against robots goes by the UTC day');

select pg_temp.start_over();
delete from public.email_log;
select pg_temp.requests(85, utc - interval '1 microsecond') from midnights;
select is(pg_temp.ask('ann', 1), 'ok', 'what was used up before midnight UTC is free again');
select pg_temp.start_over();
select pg_temp.requests(85, utc) from midnights;
select is(pg_temp.ask('ann', 1), 'used_up', 'and what was used since then is used up');

select pg_temp.start_over();
select pg_temp.requests(30, local - interval '1 microsecond', 9) from midnights;
select is(pg_temp.ask('ann', 9), 'ok', 'the thirty a day of a visitor begin again at midnight of the business');
select pg_temp.start_over();
select pg_temp.requests(30, local, 9) from midnights;
select is(pg_temp.ask('ann', 9), 'quiet', 'and not at midnight UTC');

-- The alarm.
select pg_temp.start_over();
select pg_temp.emails(79, utc - interval '1 microsecond') from midnights;
select is(pg_temp.sent(), 1, 'an email after midnight UTC is the first of the day');
select is((select count(*) from public.jobs), 0::bigint, 'and no alarm');
delete from public.email_log;
select pg_temp.emails(79, utc) from midnights;
select is(pg_temp.sent(), 80, 'the 80th since midnight UTC');
select is((select count(*) from public.jobs), (select count(*) from public.admin_users), 'is one');
-- In a zone that has another date than UTC at this hour.
select pg_temp.setting('business.timezone', to_jsonb(
  case when extract(hour from now() at time zone 'UTC') >= 10 then 'Pacific/Kiritimati'
       else 'Pacific/Pago_Pago' end));
select isnt((public.business_day(now())).day::text, pg_temp.today(), 'where it is another day');
delete from public.jobs;
select count(pg_temp.sent());
select results_eq('select distinct split_part(key, '':'', 2) from public.jobs', 'select pg_temp.today()',
  'the alarm has the UTC day in its key, so there is one for each day of the allowance');

-- Notices about pauses: one a day for a person and three for a visitor by the day of the business, but ten in
-- all by the UTC day, as ten emails of its allowance are kept for them.
select pg_temp.setting('business.timezone', to_jsonb(
  case when extract(hour from now() at time zone 'America/Denver') = 0 then 'America/New_York'
       else 'America/Denver' end));
create function pg_temp.notices(n int, moment timestamptz, visitor int default null) returns void
language plpgsql as $$
declare
  event bigint;
begin
  for i in 1..n loop
    insert into public.sign_in_events (kind, result, address_hash, ip, at)
    values ('password', 'paused', pg_temp.hash('told' || i), ('10.0.0.' || coalesce(visitor, 100 + i))::inet, moment)
    returning id into event;
    insert into public.jobs (kind, key, payload, created_at)
    values ('pause_notice', 'pause_notice:password:earlier' || i, jsonb_build_object('event_id', event), moment);
  end loop;
end;
$$;
-- Whether a pause of ann's password, caused by this visitor, is told to her.
create function pg_temp.ann_is_told(visitor int) returns boolean language plpgsql as $$
begin
  perform pg_temp.tries(6, 'ann', visitor);
  return exists (select 1 from public.jobs where payload ->> 'user_id' = pg_temp.person('ann')::text);
end;
$$;
select pg_temp.start_over();
select pg_temp.notices(10, utc - interval '1 microsecond') from midnights;
select ok(pg_temp.ann_is_told(1), 'ten notices before midnight UTC leave room for the next');
select pg_temp.start_over();
select pg_temp.notices(10, utc) from midnights;
select ok(not pg_temp.ann_is_told(1), 'ten since then do not');
select pg_temp.start_over();
select pg_temp.notices(3, local - interval '1 microsecond', 1) from midnights;
select ok(pg_temp.ann_is_told(1), 'three by one visitor before midnight of the business leave room');
select pg_temp.start_over();
select pg_temp.notices(3, local, 1) from midnights;
select ok(not pg_temp.ann_is_told(1), 'three since then do not');
update public.business_settings set value = '"TODO(owner)"', status = 'todo_owner'
 where key = 'business.timezone';

-- Who reads what -----------------------------------------------------------------------------------

select pg_temp.start_over();
insert into public.sign_in_events (kind, result, user_id, address_hash, ip)
  select 'password', r.result, pg_temp.person(p.who), pg_temp.hash(p.who), '10.0.0.1'
    from unnest(array['open', 'ok', 'wrong', 'paused', 'refused']) as r(result),
         unnest(array['ann', 'ben', 'nobody']) as p(who);
select set_config('t.session', tests.sign_in(pg_temp.person('ann'))::text, true);
select results_eq(
  $$ select result, user_id from public.sign_in_events order by result $$,
  $$ values ('ok', '00000000-0000-4000-8000-000000008001'::uuid),
            ('paused', '00000000-0000-4000-8000-000000008001'),
            ('wrong', '00000000-0000-4000-8000-000000008001') $$,
  'a person reads their own events that are over: right, wrong, paused');
select throws_ok(s.statement, '42501', null, 'a person cannot: ' || s.statement)
  from unnest(array[
    'update public.sign_in_events set result = ''ok''', 'delete from public.sign_in_events',
    'insert into public.sign_in_events (kind, result, ip) values (''link'', ''ok'', ''10.0.0.1'')',
    'select 1 from public.browser_marks',
    'select public.clean_up_sign_in()',
    'select public.auth_sends_nothing(''{}'')']) as s(statement);
reset role;
delete from auth.sessions where id = current_setting('t.session')::uuid;
set local role authenticated;
select is_empty('select 1 from public.sign_in_events', 'nothing is readable once the session is gone');
reset role;
select tests.as_admin(pg_temp.person('adi'));
select is((select count(*) from public.sign_in_events), 15::bigint, 'an admin reads all events');
select throws_ok('select 1 from public.browser_marks', '42501', null, 'but no marks');
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok('select 1 from public.sign_in_events', '42501', null, 'a visitor reads no events');
reset role;
select tests.as_server();
select is((select count(*) from public.sign_in_events), 15::bigint, 'the server reads them');
select throws_ok('delete from public.sign_in_events', '42501', null, 'and cannot delete one');
reset role;

-- The clean-up -------------------------------------------------------------------------------------

select pg_temp.start_over();
delete from public.email_log;
insert into public.sign_in_events (kind, result, ip, device, at) values
  ('link', 'ok', '10.0.0.1', 'old', now() - interval '90 days 1 second'),
  ('link', 'ok', '10.0.0.1', 'kept', now() - interval '89 days 23 hours');
insert into public.browser_marks (mark_hash, user_id, last_used_at) values
  (pg_temp.hash('old'), pg_temp.person('ann'), now() - interval '400 days 1 second'),
  (pg_temp.hash('kept'), pg_temp.person('ann'), now() - interval '399 days 23 hours');
insert into public.jobs (kind, key, payload, state, done_at, created_at) values
  ('welcome', 'old', '{}', 'done', now() - interval '90 days 1 second', now() - interval '91 days'),
  ('welcome', 'kept', '{}', 'done', now() - interval '89 days 23 hours', now() - interval '91 days'),
  ('welcome', 'failed', '{}', 'failed', null, now() - interval '91 days'),
  ('welcome', 'waiting', '{}', 'waiting', null, now() - interval '91 days');
insert into public.email_log (kind, result, provider_id, at) values
  ('welcome', 'sent', 'old', now() - interval '90 days 1 second'),
  ('welcome', 'sent', 'kept', now() - interval '89 days 23 hours');

insert into auth.users (id, email, email_confirmed_at, created_at, recovery_sent_at) values
  ('00000000-0000-4000-8000-000000008011', 'u11-080@example.test', null, now() - interval '7 days 1 second', null),
  ('00000000-0000-4000-8000-000000008012', 'u12-080@example.test', null, now() - interval '6 days 23 hours', null),
  ('00000000-0000-4000-8000-000000008013', 'u13-080@example.test', null, now() - interval '9 days', null),
  ('00000000-0000-4000-8000-000000008014', 'u14-080@example.test', now(), now() - interval '9 days', null),
  ('00000000-0000-4000-8000-000000008015', 'u15-080@example.test', null, now() - interval '9 days',
   now() - interval '1 minute');
insert into public.admin_users (user_id) values ('00000000-0000-4000-8000-000000008013');

delete from auth.sessions;
-- refreshed_at has no time zone and holds UTC.
insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at) values
  ('00000000-0000-4000-8000-000000008021', pg_temp.person('ann'), now() - interval '30 days 1 second', now(), null),
  ('00000000-0000-4000-8000-000000008022', pg_temp.person('ann'), now() - interval '29 days 23 hours', now(), null),
  ('00000000-0000-4000-8000-000000008023', pg_temp.person('ann'), now() - interval '300 days', now(),
   (now() - interval '30 days 1 second') at time zone 'UTC'),
  ('00000000-0000-4000-8000-000000008024', pg_temp.person('ann'), now() - interval '300 days', now(),
   (now() - interval '29 days 23 hours') at time zone 'UTC');
update public.customers set email = 'left-behind-080@example.test' where id = pg_temp.person('ben');

-- Another time zone of the connection must not move the limit of a session.
set local timezone = 'Pacific/Honolulu';
select tests.as_server();
select lives_ok('select public.clean_up_sign_in()', 'the server cleans up');
reset role;
set local timezone = 'UTC';
select results_eq('select device from public.sign_in_events', $$ values ('kept') $$, 'events go after 90 days');
select results_eq('select mark_hash from public.browser_marks', $$ values (pg_temp.hash('kept')) $$,
  'marks after 400 days without use');
select results_eq($$ select key from public.jobs where key not like 'welcome:%' order by key $$, $$ values ('failed'), ('kept'), ('waiting') $$,
  'done jobs after 90 days, no others');
select results_eq('select provider_id from public.email_log', $$ values ('kept') $$, 'the log of emails too');
select results_eq(
  $$ select right(id::text, 2) from auth.users where email like 'u1_-080@example.test' order by 1 $$,
  $$ values ('12'), ('13'), ('14'), ('15') $$,
  'unconfirmed accounts after 7 days, but no admin and nobody who has just asked for a code');
select results_eq('select right(id::text, 2) from auth.sessions order by 1', $$ values ('22'), ('24') $$,
  'sessions that were not renewed for 30 days');
select is((select email from public.customers where id = pg_temp.person('ben')), 'ben-080@example.test',
  'and customers that differ are mended');

select pg_temp.setting('auth.history_days', '10');
select pg_temp.setting('auth.customer_idle_days', '20');
select public.clean_up_sign_in();
select is((select count(*) from public.sign_in_events) + (select count(*) from auth.sessions), 0::bigint,
  'history and sessions follow their settings');

-- In portions: what is left goes with the next run.
insert into public.sign_in_events (kind, result, ip, at)
  select 'link', 'ok', '10.0.0.1', now() - interval '91 days' from generate_series(1, 5001);
select public.clean_up_sign_in();
select is((select count(*) from public.sign_in_events), 1::bigint, 'one run deletes at most 5000 events');
select public.clean_up_sign_in();
select is((select count(*) from public.sign_in_events), 0::bigint, 'the next one the rest');

-- A person who is deleted leaves events without a person.
select count(pg_temp.try('ann', 1, 'ok', 'laptop'));
delete from auth.users where id = pg_temp.person('ann');
select results_eq(
  $$ select user_id, (select count(*) from public.browser_marks) from public.sign_in_events $$,
  $$ values (null::uuid, 0::bigint) $$, 'deleting a person takes the marks and the name from the events');

select * from finish();
rollback;
