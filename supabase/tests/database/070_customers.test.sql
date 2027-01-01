-- 006 Task 2 (T005; FR-014, FR-018, US3 scenario 8): customers, session_is_live() and audit_changes().
begin;
\ir support/sign_in.psql
select plan(80);

-- Objects and rights -------------------------------------------------------------------------------

select columns_are(
  'public', 'customers',
  array['id', 'email', 'name', 'phone', 'company', 'news_consent_at', 'password_set_at',
        'created_at', 'updated_at'],
  'customers has the data-model columns'
);
select col_is_pk('public', 'customers', 'id', 'customers is keyed on id');
select fk_ok('public', 'customers', 'id', 'auth', 'users', 'id', 'customers.id references auth.users');

select results_eq(
  $$ select a.grantee::regrole::text, a.privilege_type
       from pg_class c, aclexplode(c.relacl) a
      where c.oid = 'public.customers'::regclass
        and a.grantee in (0, 'anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole)
      order by 1, 2 $$,
  $$ values ('authenticated', 'SELECT'), ('service_role', 'SELECT') $$,
  'on the whole table the API roles may only read, and anon not even that'
);
select results_eq(
  $$ select a.grantee::regrole::text, t.attname::text collate "default", a.privilege_type
       from pg_attribute t, aclexplode(t.attacl) a
      where t.attrelid = 'public.customers'::regclass
      order by 1, 2 $$,
  $$ values ('authenticated', 'company', 'UPDATE'), ('authenticated', 'name', 'UPDATE'),
            ('authenticated', 'news_consent_at', 'UPDATE'), ('authenticated', 'phone', 'UPDATE'),
            ('service_role', 'password_set_at', 'UPDATE') $$,
  'a person may change four columns, the server one'
);

select results_eq(
  $$ select proname::text collate "default", prosecdef, coalesce('search_path=""' = any (proconfig), false)
       from pg_proc
      where pronamespace = 'public'::regnamespace
        and proname in ('session_is_live', 'audit_changes', 'sync_customer', 'follow_auth_user')
      order by 1 $$,
  $$ values ('audit_changes', true, true), ('follow_auth_user', true, true),
            ('session_is_live', true, true), ('sync_customer', true, true) $$,
  'the functions are security definer with search_path=""'
);
select function_returns('public', 'session_is_live', array[]::text[], 'boolean',
  'session_is_live returns boolean');
select volatility_is('public', 'session_is_live', array[]::text[], 'stable', 'session_is_live is stable');

-- When a row appears, and with what ----------------------------------------------------------------

-- ...7001 registers and confirms later, ...7002 is confirmed from the start, ...7003 comes by a provider.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000007001', 'ann-070@example.test');
select is_empty($$ select 1 from public.customers where id = '00000000-0000-4000-8000-000000007001' $$,
  'an unconfirmed address has no row');
update auth.users set last_sign_in_at = now(), raw_user_meta_data = '{"a":1}'
 where id = '00000000-0000-4000-8000-000000007001';
select is_empty($$ select 1 from public.customers where id = '00000000-0000-4000-8000-000000007001' $$,
  'and gets none by any other change');

update auth.users set email_confirmed_at = now() where id = '00000000-0000-4000-8000-000000007001';
select results_eq(
  $$ select email, name, phone, company, news_consent_at, password_set_at, created_at, updated_at
       from public.customers where id = '00000000-0000-4000-8000-000000007001' $$,
  $$ values ('ann-070@example.test', null::text, null::text, null::text, null::timestamptz,
             null::timestamptz, now(), now()) $$,
  'confirming the address makes the row: no consent, no password, nothing filled in'
);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000007002', 'Ben-070@Example.test', now());
select is(
  (select email from public.customers where id = '00000000-0000-4000-8000-000000007002'),
  'ben-070@example.test',
  'a user added with a confirmed address has a row at once, with the address in lower case'
);

-- The order of the sign-in service: user, identity, confirmation.
create function pg_temp.by_provider(person uuid, address text, identity jsonb, provider text default 'google')
returns text language plpgsql as $$
begin
  insert into auth.users (id, email) values (person, address);
  insert into auth.identities (provider_id, user_id, provider, identity_data)
  values (person::text, person, provider,
          '{"email_verified": true}'::jsonb || jsonb_build_object('email', address) || identity);
  update auth.users set email_confirmed_at = now() where id = person;
  return (select coalesce(name, '(none)') from public.customers where id = person);
end;
$$;

select is(pg_temp.by_provider('00000000-0000-4000-8000-000000007003', 'cleo-070@example.test',
    '{"full_name": "Cleo Example", "name": "cleo"}'),
  'Cleo Example', 'a provider fills in the name, full_name first');
select is(pg_temp.by_provider('00000000-0000-4000-8000-000000007010', 'p10-070@example.test',
    '{"full_name": "  ", "name": "Dora"}', 'azure'),
  'Dora', 'name is used when full_name is blank');
select is(pg_temp.by_provider('00000000-0000-4000-8000-000000007011', 'p11-070@example.test',
    jsonb_build_object('name', E'  Eve\r\n\tBcc:\u0007 x\u202E\u200By\u00a0 ')),
  'Eve Bcc: xy', 'control and invisible characters and spare spaces are removed');
select is(pg_temp.by_provider('00000000-0000-4000-8000-000000007012', 'p12-070@example.test',
    jsonb_build_object('name', repeat('é', 119) || ' ' || repeat('x', 500))),
  repeat('é', 119), 'a long name is cut to 120 characters, without a space at the end');
select is(pg_temp.by_provider('00000000-0000-4000-8000-000000007013', 'p13-070@example.test',
    '{"full_name": {"first": "F"}, "name": 7}'),
  '(none)', 'a name that is no text is left out');
select is(pg_temp.by_provider('00000000-0000-4000-8000-000000007014', 'p14-070@example.test', '{}'),
  '(none)', 'a provider without a name leaves it empty');

-- US3 scenario 8: nothing that somebody typed before the address was confirmed reaches the row.
select is(pg_temp.by_provider('00000000-0000-4000-8000-000000007015', 'p15-070@example.test',
    '{"full_name": "Stranger"}', 'email'),
  '(none)', 'a name typed at registration is not taken');
select is(pg_temp.by_provider('00000000-0000-4000-8000-000000007016', 'p16-070@example.test',
    '{"full_name": "Stranger", "email_verified": false}', 'azure'),
  '(none)', 'nor one from a provider that did not confirm the address');
select is(pg_temp.by_provider('00000000-0000-4000-8000-000000007017', 'p17-070@example.test',
    '{"full_name": "Stranger", "email": "other-070@example.test"}', 'azure'),
  '(none)', 'nor one from a provider account with another address');
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000007018', 'p18-070@example.test',
   '{"full_name": "Stranger", "name": "Stranger", "phone": "5550100", "company": "Stranger Inc"}');
update auth.users set email_confirmed_at = now() where id = '00000000-0000-4000-8000-000000007018';
select results_eq(
  $$ select name, phone, company from public.customers
      where id = '00000000-0000-4000-8000-000000007018' $$,
  $$ values (null::text, null::text, null::text) $$,
  'nor anything in the metadata of the user'
);

-- No email at all, and a longer one than people have: signing in goes on.
select lives_ok(
  $$ insert into auth.users (id, phone, phone_confirmed_at, email_confirmed_at)
     values ('00000000-0000-4000-8000-000000007019', '15550100', now(), now()) $$,
  'a user without an address does not fail');
select is_empty($$ select 1 from public.customers where id = '00000000-0000-4000-8000-000000007019' $$,
  'and has no row');
select lives_ok(
  $$ insert into auth.users (id, email, email_confirmed_at)
     values ('00000000-0000-4000-8000-00000000701a', repeat('a', 242) || '@example.test', now()) $$,
  'an address of 255 characters, the most the service keeps, does not fail');

-- The address follows -----------------------------------------------------------------------------

update public.customers set name = 'Typed by Cleo' where id = '00000000-0000-4000-8000-000000007003';
update auth.users set email_change = 'cleo-new-070@example.test'
 where id = '00000000-0000-4000-8000-000000007003';
select is((select email from public.customers where id = '00000000-0000-4000-8000-000000007003'),
  'cleo-070@example.test', 'a new address that is not confirmed yet changes nothing');
update auth.users set email = 'Cleo-New-070@example.test', email_change = ''
 where id = '00000000-0000-4000-8000-000000007003';
select results_eq(
  $$ select email, name from public.customers where id = '00000000-0000-4000-8000-000000007003' $$,
  $$ values ('cleo-new-070@example.test', 'Typed by Cleo') $$,
  'the row follows the changed address and keeps the name the person typed');
update auth.users set email = 'cleo-open-070@example.test', email_confirmed_at = null
 where id = '00000000-0000-4000-8000-000000007003';
select is((select email from public.customers where id = '00000000-0000-4000-8000-000000007003'),
  'cleo-new-070@example.test', 'an address that is set but not confirmed is not followed');
update auth.users set email_confirmed_at = now() where id = '00000000-0000-4000-8000-000000007003';
select is((select email from public.customers where id = '00000000-0000-4000-8000-000000007003'),
  'cleo-open-070@example.test', 'until it is confirmed');

-- Two accounts with one address (only a company sign-on account can do that): nobody fails, and no row
-- changes hands.
select throws_ok(
  $$ update public.customers set email = 'ANN-070@example.test'
      where id = '00000000-0000-4000-8000-000000007002' $$,
  '23505', null, 'one address has one row, whatever its case');
select lives_ok(
  $$ insert into auth.users (id, email, email_confirmed_at, is_sso_user)
     values ('00000000-0000-4000-8000-000000007020', 'ANN-070@example.test', now(), true) $$,
  'a second account with an address that is taken does not fail');
select lives_ok(
  $$ insert into auth.users (id, email, email_confirmed_at, is_sso_user)
     values ('00000000-0000-4000-8000-000000007021', 'fay-070@example.test', now(), true);
     update auth.users set email = 'ann-070@example.test'
      where id = '00000000-0000-4000-8000-000000007021' $$,
  'nor does changing to an address that is taken');
select results_eq(
  $$ select id, email from public.customers
      where id in ('00000000-0000-4000-8000-000000007001', '00000000-0000-4000-8000-000000007020',
                   '00000000-0000-4000-8000-000000007021') order by id $$,
  $$ values ('00000000-0000-4000-8000-000000007001'::uuid, 'ann-070@example.test'),
            ('00000000-0000-4000-8000-000000007021'::uuid, 'fay-070@example.test') $$,
  'the first keeps the row, the second gets none, the third keeps its own with the address it had');

-- The migration uses the same function for the users who were there before it.
delete from public.customers where id = '00000000-0000-4000-8000-000000007002';
select public.sync_customer('00000000-0000-4000-8000-000000007002');
select is((select email from public.customers where id = '00000000-0000-4000-8000-000000007002'),
  'ben-070@example.test', 'sync_customer makes the row of a user who was there before');

-- session_is_live() and a person's own row ---------------------------------------------------------

create temp table sessions (who text primary key, id uuid);
grant select, insert on sessions to authenticated;

insert into sessions select 'ann', tests.sign_in('00000000-0000-4000-8000-000000007001');
select is(public.session_is_live(), true, 'the session of the token exists');
select results_eq('select id from public.customers',
  $$ values ('00000000-0000-4000-8000-000000007001'::uuid) $$, 'a person reads their own row only');

select lives_ok(
  $$ update public.customers set name = 'Ann Secretname', phone = '555-0170', company = 'Ann Hidden Ltd',
            news_consent_at = '2026-05-06T07:08:09Z' $$,
  'a person changes name, phone, company and news');
select results_eq(
  'select name, phone, company, news_consent_at from public.customers',
  $$ values ('Ann Secretname', '555-0170', 'Ann Hidden Ltd', '2026-05-06T07:08:09Z'::timestamptz) $$,
  'and reads the change');

select throws_ok(format('update public.customers set %s', change), '42501', null,
  format('a person cannot write: %s', change))
from unnest(array[
  'password_set_at = now()',
  'email = ''else-070@example.test''',
  'id = ''00000000-0000-4000-8000-00000000709f''',
  'created_at = now()',
  'updated_at = now()'
]) as change;
select throws_ok(
  $$ insert into public.customers (id, email)
     values ('00000000-0000-4000-8000-000000007001', 'else-070@example.test') $$,
  '42501', null, 'a person cannot add a row');
select throws_ok('delete from public.customers', '42501', null, 'a person cannot delete a row');
select throws_ok('truncate public.customers', '42501', null, 'nor empty the table');
select throws_ok(
  $$ select public.sync_customer('00000000-0000-4000-8000-000000007001') $$,
  '42501', null, 'a person cannot call sync_customer');

-- The limits of the columns.
select throws_ok(format('update public.customers set %s', change), '23514', null,
  format('refused: %s', left(change, 30)))
from unnest(array[
  'name = ''''', 'name = ''   ''', format('name = %L', repeat('x', 121)),
  'phone = ''1234''', 'phone = ''1       ''', format('phone = %L', repeat('1', 41)),
  'company = ''''', format('company = %L', repeat('x', 121))
]) as change;
select lives_ok(
  format('update public.customers set name = %L, phone = %L, company = %L',
    repeat('n', 120), repeat('1', 40), repeat('c', 120)),
  'the longest values fit');
select lives_ok(
  $$ update public.customers set name = 'A', phone = '12345', company = 'C' $$, 'and the shortest');
select lives_ok(
  $$ update public.customers set name = null, phone = null, company = null, news_consent_at = null $$,
  'and every one of them can be empty');

-- Somebody else's row, by a statement that names it.
update public.customers set name = 'Changed by Ann' where id = '00000000-0000-4000-8000-000000007002';
reset role;
select is((select name from public.customers where id = '00000000-0000-4000-8000-000000007002'), null,
  'a person cannot change the row of somebody else');

-- Claims that do not stand for an open session of this person.
select tests.sign_in('00000000-0000-4000-8000-000000007002');
select set_config('request.jwt.claims', claims, true) from (values (
  '{"sub":"00000000-0000-4000-8000-000000007001","role":"authenticated","aal":"aal1"}')) as c(claims);
select is(public.session_is_live(), false, 'a token without a session is false, not null');
select is_empty('select 1 from public.customers', 'and reads nothing');
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000007001","role":"authenticated","session_id":"nonsense"}', true);
select is(public.session_is_live(), false, 'a session id that is no id is false, not an error');
select set_config('request.jwt.claims', json_build_object('role', 'authenticated',
  'sub', '00000000-0000-4000-8000-000000007002', 'session_id', (select id from sessions))::text, true);
select is(public.session_is_live(), false, 'the session of somebody else does not count');
select is_empty('select 1 from public.customers', 'and reads nothing');

-- Another open session of the same person does not help the ended one.
select tests.sign_in('00000000-0000-4000-8000-000000007001');
reset role;
delete from auth.sessions where id = (select id from sessions where who = 'ann');
select set_config('request.jwt.claims', json_build_object('role', 'authenticated',
  'sub', '00000000-0000-4000-8000-000000007001', 'session_id', (select id from sessions))::text, true);
set local role authenticated;
select is(public.session_is_live(), false, 'a session that was ended is not live, though the token still is');
select is_empty('select 1 from public.customers', 'nothing is readable once the session is gone');
update public.customers set name = 'After the end';
reset role;
select is((select name from public.customers where id = '00000000-0000-4000-8000-000000007001'), null,
  'and nothing can be changed');

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok('select 1 from public.customers', '42501', null, 'a visitor cannot read customers');
select throws_ok('select public.session_is_live()', '42501', null, 'nor call session_is_live');
reset role;

-- Admins and the server ----------------------------------------------------------------------------

insert into public.admin_users (user_id) values ('00000000-0000-4000-8000-000000007002');
select tests.sign_in('00000000-0000-4000-8000-000000007002', 'aal2');
select ok((select count(*) from public.customers where email like '%-070@example.test') > 5,
  'an admin reads every customer');
update public.customers set name = 'Changed by admin' where id = '00000000-0000-4000-8000-000000007001';
reset role;
select is((select name from public.customers where id = '00000000-0000-4000-8000-000000007001'), null,
  'an admin cannot change the row of a customer directly');
select tests.sign_in('00000000-0000-4000-8000-000000007002', 'aal1');
select results_eq('select id from public.customers',
  $$ values ('00000000-0000-4000-8000-000000007002'::uuid) $$,
  'an admin without the second factor reads only their own row');

select tests.as_server();
select lives_ok(
  $$ update public.customers set password_set_at = '2026-05-06T07:08:09Z'
      where id = '00000000-0000-4000-8000-000000007001' $$,
  'the server writes password_set_at');
select throws_ok($$ update public.customers set email = 'x-070@example.test' $$, '42501', null,
  'the server cannot change the address here: it follows the sign-in service');
reset role;

-- What the audit log keeps -------------------------------------------------------------------------

select is_empty(
  $$ select t.tgname from pg_trigger t
      where t.tgrelid = 'public.customers'::regclass
        and t.tgfoid = to_regprocedure('public.audit_row()') $$,
  'customers does not use audit_row, which copies whole rows');

select set_config('request.jwt.claims', '', true);
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000007030', 'gus-070@example.test');
update auth.users set email_confirmed_at = now() where id = '00000000-0000-4000-8000-000000007030';
select tests.sign_in('00000000-0000-4000-8000-000000007030');
update public.customers set name = 'Gus Secretname', phone = '555-0171';
update public.customers set name = 'Gus Secretname', company = 'Gus Hidden Ltd', phone = null;
reset role;
select set_config('request.jwt.claims', '', true);
update auth.users set email = 'gus-new-070@example.test'
 where id = '00000000-0000-4000-8000-000000007030';
select lives_ok($$ delete from auth.users where id = '00000000-0000-4000-8000-000000007030' $$,
  'deleting a person works');
select is_empty($$ select 1 from public.customers where id = '00000000-0000-4000-8000-000000007030' $$,
  'and deletes their row');

select results_eq(
  $$ select action, actor, old_row, new_row from public.audit_log
      where table_name = 'customers' and record_id = '00000000-0000-4000-8000-000000007030'
      order by id $$,
  $$ values
      ('insert', null::uuid, null::jsonb, '{"changed": ["created_at", "email", "id"]}'::jsonb),
      ('update', '00000000-0000-4000-8000-000000007030',
       '{"changed": ["name", "phone"]}', '{"changed": ["name", "phone"]}'),
      ('update', '00000000-0000-4000-8000-000000007030',
       '{"changed": ["company", "phone"]}', '{"changed": ["company", "phone"]}'),
      ('update', null, '{"changed": ["email"]}', '{"changed": ["email"]}'),
      ('delete', null, '{"changed": ["company", "created_at", "email", "id", "name"]}', null) $$,
  'the log holds who, when and the names of the columns, also for the deletion');
select is_empty(
  $$ select 1 from public.audit_log l
      where l.table_name = 'customers'
        and l::text ~* '(example\.test|secretname|hidden|555-01|2026-05-06|typed by|cleo example)' $$,
  'and no value of anybody');

-- Columns of the key, as for audit_row().
create table public.zz070_pair (left_key int, right_key int, note text, primary key (left_key, right_key));
create trigger audit after insert or update or delete on public.zz070_pair
  for each row execute function public.audit_changes('left_key', 'right_key');
insert into public.zz070_pair values (1, 2, 'hidden');
update public.zz070_pair set note = 'hidden';
select results_eq(
  $$ select record_id, action, new_row from public.audit_log where table_name = 'zz070_pair' order by id $$,
  $$ values ('1:2', 'insert', '{"changed": ["left_key", "note", "right_key"]}'::jsonb),
            ('1:2', 'update', '{"changed": []}') $$,
  'audit_changes joins a key of two columns, and a change of nothing names nothing');

select * from finish();
rollback;
