-- What the API roles may do in the public schema, beyond row-level security. Supabase's default
-- privileges grant them everything on each new object, so a migration that forgets to revoke fails
-- here. A function meant for an API role must be added to the allowlist below.
begin;
select plan(4);

create temp table allowed_functions (api_role text, func text);
insert into allowed_functions values
  ('anon', 'is_admin()'),
  ('anon', 'public_settings()'),
  ('authenticated', 'grant_admin(text, uuid)'),
  ('authenticated', 'is_admin()'),
  ('authenticated', 'launch_readiness()'),
  ('authenticated', 'my_access()'),
  ('authenticated', 'public_settings()'),
  ('authenticated', 'reset_admin_apps(uuid, uuid)'),
  ('authenticated', 'retry_job(bigint)'),
  ('authenticated', 'revoke_admin(uuid, uuid)'),
  ('authenticated', 'session_is_live()'),
  ('authenticated', 'find_customers(text)'),
  ('authenticated', 'touch_admin_session()'),
  ('service_role', 'accept_setup_code(uuid, uuid, text)'),
  ('service_role', 'add_admin_app(uuid, uuid, uuid, text)'),
  ('service_role', 'change_customer_email(uuid, uuid, text)'),
  ('service_role', 'claim_jobs(integer, bigint)'),
  ('service_role', 'clean_up_sign_in()'),
  ('service_role', 'email_gate(text, bytea, inet, boolean)'),
  ('service_role', 'email_requests_today()'),
  ('service_role', 'enqueue_job(text, text, jsonb, timestamp with time zone)'),
  ('service_role', 'finish_job(bigint, integer, text)'),
  ('service_role', 'grant_admin(text, uuid)'),
  ('service_role', 'log_email(text, uuid, text, text)'),
  ('service_role', 'record_fresh_code(uuid, uuid)'),
  ('service_role', 'register_admin_session(uuid, uuid, uuid)'),
  ('service_role', 'remove_admin_app(uuid, uuid, uuid)'),
  ('service_role', 'repair_customers()'),
  ('service_role', 'reset_admin_apps(uuid, uuid)'),
  ('service_role', 'revoke_admin(uuid, uuid)'),
  ('service_role', 'setup_code_is_dead(uuid)'),
  ('service_role', 'sign_in_gate(text, bytea, uuid, inet, bytea, boolean)'),
  ('service_role', 'sign_in_result(bigint, text, uuid, text, bytea)'),
  ('service_role', 'sign_out_everywhere(uuid)'),
  ('service_role', 'use_app_code(uuid, bytea)');

-- Privileges reached through PUBLIC count too. Functions that belong to an extension are ignored.
create function pg_temp.unlisted_functions() returns table (api_role text, func text)
language sql as $f$
  select r.name, f.signature
    from unnest(array['anon', 'authenticated', 'service_role']) as r(name),
         (select p.oid, format('%s(%s)', p.proname, oidvectortypes(p.proargtypes)) as signature
            from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and not exists (select 1 from pg_depend d
                              where d.classid = 'pg_proc'::regclass and d.objid = p.oid
                                and d.deptype = 'e')) as f
   where has_function_privilege(r.name, f.oid, 'execute')
     and not exists (select 1 from allowed_functions a
                      where a.api_role = r.name and a.func = f.signature)
$f$;

create function pg_temp.truncatable_tables() returns table (api_role text, tbl text)
language sql as $f$
  select r.name, c.relname::text
    from unnest(array['anon', 'authenticated', 'service_role']) as r(name), pg_class c
   where c.relnamespace = 'public'::regnamespace
     and c.relkind in ('r', 'p', 'f')
     and has_table_privilege(r.name, c.oid, 'truncate')
$f$;

select is_empty('select * from pg_temp.unlisted_functions()',
  'API roles can execute only the allowlisted public functions');
select is_empty('select * from pg_temp.truncatable_tables()',
  'API roles cannot truncate any public table');

-- The two checks above do catch objects left with the default privileges.
create function public.zz001_probe(n int) returns int language sql as 'select n';
create table public.zz001_probe (id int);

select results_eq(
  'select * from pg_temp.unlisted_functions() order by 1',
  $$ values ('anon', 'zz001_probe(integer)'), ('authenticated', 'zz001_probe(integer)'),
            ('service_role', 'zz001_probe(integer)') $$,
  'a new function with default privileges is caught for every API role');
select results_eq(
  'select * from pg_temp.truncatable_tables() order by 1',
  $$ values ('anon', 'zz001_probe'), ('authenticated', 'zz001_probe'),
            ('service_role', 'zz001_probe') $$,
  'a new table with default privileges is caught for every API role');

select * from finish();
rollback;
