-- Task 2 (T007, T009): admin_users, is_admin() (MFA-gated) and grant_admin().
-- Users: ...101 is made a member directly, ...102 is never a member, ...103 is granted through
-- grant_admin(). ...105 is unconfirmed. ...106 to ...109 are two pairs sharing an email, which only an
-- SSO account can do.
begin;
select plan(44);

insert into auth.users (id, email, email_confirmed_at, is_sso_user) values
  ('00000000-0000-4000-8000-000000000101', 'member-010@example.com', now(), false),
  ('00000000-0000-4000-8000-000000000102', 'outsider-010@example.com', now(), false),
  ('00000000-0000-4000-8000-000000000103', 'granted-010@example.com', now(), false),
  ('00000000-0000-4000-8000-000000000104', 'second-010@example.com', now(), false),
  ('00000000-0000-4000-8000-000000000105', 'unconfirmed-010@example.com', null, false),
  ('00000000-0000-4000-8000-000000000106', 'shared-010@example.com', now(), false),
  ('00000000-0000-4000-8000-000000000107', 'shared-010@example.com', now(), true),
  ('00000000-0000-4000-8000-000000000108', 'mixed-010@example.com', null, false),
  ('00000000-0000-4000-8000-000000000109', 'mixed-010@example.com', now(), true);

-- Objects and definitions ------------------------------------------------------------------------

select has_table('public', 'admin_users', 'admin_users exists');
select has_function('public', 'is_admin', array[]::text[], 'is_admin() exists');
select has_function('public', 'grant_admin', array['text'], 'grant_admin(text) exists');

select columns_are(
  'public', 'admin_users', array['user_id', 'created_at', 'created_by'],
  'admin_users has the data-model columns'
);
select col_is_pk('public', 'admin_users', 'user_id', 'admin_users is keyed on user_id');
select fk_ok(
  'public', 'admin_users', 'user_id', 'auth', 'users', 'id',
  'admin_users.user_id references auth.users'
);

select function_returns('public', 'is_admin', array[]::text[], 'boolean', 'is_admin returns boolean');
select volatility_is('public', 'is_admin', array[]::text[], 'stable', 'is_admin is stable');
select results_eq(
  $$ select proname::text collate "default", prosecdef, coalesce('search_path=""' = any (proconfig), false)
       from pg_proc
      where oid in (to_regprocedure('public.is_admin()'),
                    to_regprocedure('public.grant_admin(text)'))
      order by 1 $$,
  $$ values ('grant_admin', true, true), ('is_admin', true, true) $$,
  'is_admin and grant_admin are security definer with search_path=""'
);
select function_returns('public', 'grant_admin', array['text'], 'uuid', 'grant_admin returns uuid');

-- Execute grants ---------------------------------------------------------------------------------

select ok(has_function_privilege('anon', 'public.is_admin()', 'execute'),
  'anon can execute is_admin');
select ok(has_function_privilege('authenticated', 'public.is_admin()', 'execute'),
  'authenticated can execute is_admin');
select ok(not has_function_privilege('anon', 'public.grant_admin(text)', 'execute'),
  'anon cannot execute grant_admin');
select ok(not has_function_privilege('authenticated', 'public.grant_admin(text)', 'execute'),
  'authenticated cannot execute grant_admin');
select ok(has_function_privilege('service_role', 'public.grant_admin(text)', 'execute'),
  'service_role can execute grant_admin');

-- is_admin() -------------------------------------------------------------------------------------

insert into public.admin_users (user_id) values ('00000000-0000-4000-8000-000000000101');

set local role authenticated;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}', true);
select is(public.is_admin(), true, 'a member at aal2 is an admin');

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal1"}', true);
select is(public.is_admin(), false, 'a member at aal1 is not an admin');

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated"}', true);
select is(public.is_admin(), false, 'a member with no aal claim gets false, not null');

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2"}', true);
select is(public.is_admin(), false, 'a non-member at aal2 is not an admin');

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2","email":"member-010@example.com"}',
  true);
select is(public.is_admin(), false, 'a non-member carrying an admin''s email is not an admin');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(public.is_admin(), false, 'anon is not an admin');

-- grant_admin() is refused to API users ----------------------------------------------------------

select throws_ok(
  $$ select public.grant_admin('outsider-010@example.com') $$,
  '42501', null,
  'calling grant_admin as anon is refused'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}', true);
select throws_ok(
  $$ select public.grant_admin('outsider-010@example.com') $$,
  '42501', null,
  'calling grant_admin as authenticated is refused, even for an admin'
);

-- grant_admin() as the service role --------------------------------------------------------------

reset role;
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

select is(
  public.grant_admin('granted-010@example.com'),
  '00000000-0000-4000-8000-000000000103'::uuid,
  'grant_admin returns the user id'
);
select is(
  public.grant_admin('granted-010@example.com'),
  '00000000-0000-4000-8000-000000000103'::uuid,
  'granting again returns the same id'
);
select is(
  public.grant_admin('Granted-010@Example.COM'),
  '00000000-0000-4000-8000-000000000103'::uuid,
  'grant_admin matches the email case-insensitively'
);

-- Expected messages are compared exactly, so they cannot contain the address.
select throws_ok(
  $$ select public.grant_admin('nobody-010@example.com') $$,
  null::char(5),
  'no auth user with that email',
  'an unknown email raises without echoing the address'
);
select throws_ok(
  $$ select public.grant_admin('unconfirmed-010@example.com') $$,
  null::char(5),
  'that email address is not confirmed',
  'an account with an unconfirmed email is refused'
);
select throws_ok(
  $$ select public.grant_admin('shared-010@example.com') $$,
  null::char(5),
  'more than one auth user with that email',
  'an email shared by two confirmed accounts is refused'
);
select throws_ok(
  $$ select public.grant_admin('mixed-010@example.com') $$,
  null::char(5),
  'more than one auth user with that email',
  'a shared email is refused even when only one account is confirmed'
);

reset role;

select is_empty(
  $$ select 1 from public.admin_users
      where user_id between '00000000-0000-4000-8000-000000000105'
                        and '00000000-0000-4000-8000-000000000109' $$,
  'the refused accounts are not admins'
);

select results_eq(
  $$ select count(*), count(created_by), bool_and(created_at = now()) from public.admin_users
      where user_id = '00000000-0000-4000-8000-000000000103' $$,
  $$ values (1::bigint, 0::bigint, true) $$,
  'repeated grants leave one row, with created_by null for the service role'
);

select results_eq(
  $$ select action, actor, new_row ->> 'user_id' from public.audit_log
      where table_name = 'admin_users'
        and record_id = '00000000-0000-4000-8000-000000000103' $$,
  $$ values ('insert', null::uuid, '00000000-0000-4000-8000-000000000103') $$,
  'grant_admin writes exactly one audit_log row, an insert'
);

-- created_by records the granter when the call carries a subject.
set local role service_role;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000101","role":"service_role"}', true);
select public.grant_admin('second-010@example.com');
reset role;

select is(
  (select created_by from public.admin_users
    where user_id = '00000000-0000-4000-8000-000000000104'),
  '00000000-0000-4000-8000-000000000101'::uuid,
  'created_by is auth.uid() of the granter'
);

-- Row-level security -----------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2"}', true);
select is_empty('select 1 from public.admin_users', 'a non-admin reads no admin_users rows');
select is_empty('select 1 from public.audit_log', 'a non-admin reads no audit_log rows');

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal1"}', true);
select is(
  (select count(*) from public.admin_users) + (select count(*) from public.audit_log),
  0::bigint,
  'a member without MFA reads no admin_users or audit_log rows'
);

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}', true);
select is(
  (select count(*) from public.admin_users
    where user_id in ('00000000-0000-4000-8000-000000000101',
                      '00000000-0000-4000-8000-000000000103')),
  2::bigint,
  'an admin reads admin_users'
);
select isnt_empty(
  $$ select 1 from public.audit_log
      where table_name = 'admin_users'
        and record_id = '00000000-0000-4000-8000-000000000103' $$,
  'an admin reads audit_log'
);
select throws_ok(
  $$ insert into public.admin_users (user_id)
     values ('00000000-0000-4000-8000-000000000102') $$,
  '42501', null,
  'an admin cannot insert into admin_users directly'
);

reset role;

select results_eq(
  $$ select c.relname::text collate "default", a.grantee::regrole::text, a.privilege_type
       from pg_class c, aclexplode(c.relacl) a
      where c.oid = 'public.admin_users'::regclass
        and a.grantee in (0, 'anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole)
      order by 2, 3 $$,
  $$ values ('admin_users', 'authenticated', 'SELECT'), ('admin_users', 'service_role', 'SELECT') $$,
  'the only API-role grants on admin_users are select for authenticated and service_role'
);

select results_eq(
  $$ select tablename::text collate "default", cmd, coalesce(qual ~* 'select\s+(public\.)?is_admin\(\)', false)
       from pg_policies
      where schemaname = 'public' and tablename in ('admin_users', 'audit_log')
      order by 1, 2 $$,
  $$ values ('admin_users', 'SELECT', true), ('audit_log', 'SELECT', true) $$,
  'each table has only a select policy, using (select public.is_admin())'
);

-- Removal is audited, and membership follows the auth user ---------------------------------------

delete from auth.users where id = '00000000-0000-4000-8000-000000000103';

select is_empty(
  $$ select 1 from public.admin_users where user_id = '00000000-0000-4000-8000-000000000103' $$,
  'deleting the auth user removes the membership'
);
select isnt_empty(
  $$ select 1 from public.audit_log
      where table_name = 'admin_users' and action = 'delete'
        and record_id = '00000000-0000-4000-8000-000000000103' $$,
  'the removed membership is audited'
);

select * from finish();
rollback;
