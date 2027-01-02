-- What staff do for a customer, and signing out everywhere (sign-in and accounts, 006, FR-021, US6 scenario 3).
begin;
\ir support/sign_in.psql
select plan(22);

create function pg_temp.person(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-0000000014' || lpad(n::text, 2, '0'))::uuid $$;
insert into auth.users (id, email, email_confirmed_at, aud, role, instance_id)
select pg_temp.person(n), 'find' || n || '-140@example.test', now(), 'authenticated', 'authenticated',
       '00000000-0000-0000-0000-000000000000'
  from generate_series(1, 30) n;
update public.customers c set name = v.name, phone = '555 140140', company = 'Company-140'
  from (values (1, 'Ann O''Hara-140'), (2, '140%_*,"\x'), (3, '140abcde'), (4, 'Admin-140-Ann')) as v(n, name)
 where c.id = pg_temp.person(v.n);
-- Goes on in no role. Person 4 is the admin.
select set_config('t.session', tests.as_admin(pg_temp.person(4))::text, true);
reset role;

create function pg_temp.found(what text) returns text language plpgsql as $$
declare answer text;
begin
  perform tests.sign_in(pg_temp.person(4), 'aal2', current_setting('t.session')::uuid);
  select string_agg(right(f.id::text, 2), ',' order by f.id) into answer from public.find_customers(what) f;
  reset role;
  return coalesce(answer, 'nobody');
end;
$$;

select is(pg_temp.found('find1-140@example.test'), '01', 'by the whole address');
select is(pg_temp.found('  FIND1-14 '), '01', 'by a part of it, in any letter case, with spaces around');
select is((select pg_get_function_result('public.find_customers(text)'::regprocedure)),
  'TABLE(id uuid, email text, name text)', 'it gives no more than the page shows');
select is(pg_temp.found('o''hara'), '01', 'by a part of the name, with a quote');
select is(pg_temp.found('140%_*,"\X'), '02', 'every character stands for itself');
select is(pg_temp.found('140%'), '02', 'a percent sign');
select is(pg_temp.found('140_'), 'nobody', 'an underscore');
select is(pg_temp.found('140*'), 'nobody', 'a star');
select is(pg_temp.found(',"'), '02', 'a comma and a double quote');
select is(pg_temp.found('\'), '02', 'a backslash');
select is(pg_temp.found('admin-140'), 'nobody', 'an admin is left out');
select is(pg_temp.found('   ') || ' ' || pg_temp.found(null), 'nobody nobody', 'nothing typed finds nobody');
select is(cardinality(string_to_array(pg_temp.found('-140@example.test'), ',')), 20, 'at most 20');

select tests.sign_in(pg_temp.person(1));
select is((select string_agg(email, ',') from public.find_customers('-140@example.test')), 'find1-140@example.test',
  'a customer finds only what they may read anyway');
reset role;

-- Signing out everywhere.
insert into public.browser_marks (mark_hash, user_id, by_app_code)
values (sha256('a-140'), pg_temp.person(4), true), (sha256('b-140'), pg_temp.person(1), false);
select tests.sign_in(pg_temp.person(4), 'aal2', current_setting('t.session')::uuid);
select is(public.is_admin(), true, 'the admin is in');
select tests.as_server();
select lives_ok(format('select public.sign_out_everywhere(%L)', pg_temp.person(4)), 'the server signs a person out');
reset role;
select is((select count(*) from auth.sessions where user_id = pg_temp.person(4)), 0::bigint, 'no session is left');
select is((select count(*) from public.browser_marks where user_id = pg_temp.person(4)), 0::bigint, 'nor a mark');
select set_config('role', 'authenticated', true);
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(4), 'role', 'authenticated',
  'aal', 'aal2', 'session_id', current_setting('t.session')::uuid)::text, true);
select is(public.is_admin(), false, 'an admin is out at once, also with a token that is still good');
reset role;
select is((select count(*) from auth.sessions where user_id = pg_temp.person(1)) || ' '
  || (select count(*) from public.browser_marks where user_id = pg_temp.person(1)), '1 1', 'nobody else is touched');
select lives_ok(format('select public.sign_out_everywhere(%L)', gen_random_uuid()),
  'a person who is gone is no fault');

-- The times on the account page: a customer may not read the table, but this one setting.
update public.business_settings set value = '"America/Denver"', status = 'set' where key = 'business.timezone';
select tests.sign_in(pg_temp.person(1));
select is((select value from public.public_settings() where key = 'business.timezone'), '"America/Denver"'::jsonb,
  'a customer reads the time zone of the business once the owner has set it');
reset role;

select * from finish();
rollback;
