-- 006 Task 5 (T009; US1, US5, FR-002, FR-018 to FR-021, SC-002, SC-009): who is an admin, the set-up with a
-- code, the two apps, the fresh code for each change, and the admin who stays. Calls at the same moment:
-- tests/db (T013).
begin;
\ir support/sign_in.psql
select plan(280);

-- Objects and rights -------------------------------------------------------------------------------

select columns_are('public', 'admin_users', array['user_id', 'created_at', 'created_by', 'setup_done_at'],
  'admin_users knows whether the set-up is finished');
select columns_are('public', 'admin_setup',
  array['user_id', 'code_hash', 'expires_at', 'tries', 'accepted_at', 'accepted_session_id'],
  'admin_setup has the data-model columns');
select columns_are('public', 'admin_apps', array['factor_id', 'user_id', 'name', 'added_at'],
  'admin_apps has the data-model columns');
select columns_are('public', 'admin_sessions',
  array['session_id', 'user_id', 'factor_id', 'started_at', 'last_used_at', 'fresh_code_at'],
  'admin_sessions has the data-model columns');
select columns_are('public', 'admin_used_codes', array['factor_id', 'code_hash', 'used_at'],
  'admin_used_codes has the data-model columns');
select results_eq(
  $$ select c.relname::text collate "default", a.grantee::regrole::text, a.privilege_type
       from pg_class c, aclexplode(c.relacl) a
      where c.oid in ('public.admin_setup'::regclass, 'public.admin_apps'::regclass,
                      'public.admin_sessions'::regclass, 'public.admin_used_codes'::regclass)
        and a.grantee in (0, 'anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole)
      order by 1, 2, 3 $$,
  $$ values ('admin_apps', 'authenticated', 'SELECT'), ('admin_apps', 'service_role', 'SELECT') $$,
  'the apps may be read; set-up codes, used codes and sessions are open to no API role');

-- anon, authenticated, service_role.
create temp table rights (name text, rights text);
insert into rights values
  ('is_admin()', 'true true false'),
  ('my_access()', 'false true false'),
  ('touch_admin_session()', 'false true false'),
  ('grant_admin(text, uuid)', 'false true true'),
  ('revoke_admin(uuid, uuid)', 'false true true'),
  ('reset_admin_apps(uuid, uuid)', 'false true true'),
  ('accept_setup_code(uuid, uuid, text)', 'false false true'),
  ('setup_code_is_dead(uuid)', 'false false true'),
  ('add_admin_app(uuid, uuid, uuid, text)', 'false false true'),
  ('remove_admin_app(uuid, uuid, uuid)', 'false false true'),
  ('register_admin_session(uuid, uuid, uuid)', 'false false true'),
  ('use_app_code(uuid, bytea)', 'false false true'),
  ('record_fresh_code(uuid, uuid)', 'false false true'),
  ('change_customer_email(uuid, uuid, text)', 'false false true'),
  ('admin_session_is_open(uuid, text)', 'false false false'),
  ('session_password_at(uuid, uuid)', 'false false false'),
  ('setup_is_open(uuid, uuid)', 'false false false'),
  ('begin_admin_change(uuid)', 'false false false'),
  ('use_fresh_code(uuid, text)', 'false false false'),
  ('start_admin_setup(uuid)', 'false false false'),
  ('setup_code_hash(uuid, text)', 'false false false'),
  ('tell_admins(text, uuid, text, text)', 'false false false'),
  ('audit_actor()', 'false false false'),
  ('lock_admins()', 'false false false'),
  ('keep_last_admin()', 'false false false'),
  ('admin_leaves_with_user()', 'false false false');
select is(
  (select string_agg(has_function_privilege(r, 'public.' || name, 'execute')::text, ' ' order by n)
     from unnest(array['anon', 'authenticated', 'service_role']) with ordinality as u(r, n)),
  rights, 'rights of ' || name) from rights;
select is_empty(
  $$ select r.name from rights r join pg_proc p on p.oid = ('public.' || r.name)::regprocedure
      where not (p.prosecdef and 'search_path=""' = any (p.proconfig)) $$,
  'all of them are security definer with search_path=""');
select volatility_is('public', 'is_admin', array[]::text[], 'stable', 'is_admin is stable');
select volatility_is('public', 'my_access', array[]::text[], 'stable', 'so is my_access');

-- People and helpers -------------------------------------------------------------------------------

-- Only rows of this test. The rollback brings the others back.
delete from public.jobs;
alter table public.admin_users disable trigger keep_last_admin;
delete from public.admin_users;
alter table public.admin_users enable trigger keep_last_admin;

-- adi and ada are or become admins, cy is an admin's row as 001 left it, ben and dee are customers.
insert into auth.users (id, email, email_confirmed_at, created_at) values
  ('00000000-0000-4000-8000-000000009001', 'adi-090@example.test', now(), now()),
  ('00000000-0000-4000-8000-000000009002', 'ada-090@example.test', now(), now()),
  ('00000000-0000-4000-8000-000000009003', 'cy-090@example.test', now(), now()),
  ('00000000-0000-4000-8000-000000009004', 'ben-090@example.test', now(), now()),
  ('00000000-0000-4000-8000-000000009005', 'dee-090@example.test', now(), now());

create function pg_temp.person(who text) returns uuid language sql immutable as $$
  select case who when 'adi' then '00000000-0000-4000-8000-000000009001'::uuid
                  when 'ada' then '00000000-0000-4000-8000-000000009002'
                  when 'cy' then '00000000-0000-4000-8000-000000009003'
                  when 'ben' then '00000000-0000-4000-8000-000000009004'
                  when 'dee' then '00000000-0000-4000-8000-000000009005' end;
$$;

-- Opens a session the way the service does and goes on as that person. `methods` are the ways it was opened.
create function pg_temp.enter(who text, methods text[] default '{password}', aal text default 'aal1',
                              age interval default '0', factor uuid default null) returns uuid
language plpgsql as $$
declare
  session uuid := gen_random_uuid();
begin
  reset role;
  insert into auth.sessions (id, user_id, created_at, updated_at, aal, factor_id)
  values (session, pg_temp.person(who), now() - age, now(), aal::auth.aal_level, factor);
  insert into auth.mfa_amr_claims (id, session_id, created_at, updated_at, authentication_method)
  select gen_random_uuid(), session, now() - age, now(), method from unnest(methods) as method;
  return tests.sign_in(pg_temp.person(who), aal, session);
end;
$$;

-- One statement as our server, and its first value as text.
create function pg_temp.server(statement text, variadic args text[] default '{}') returns text
language plpgsql as $$
declare
  answer text;
begin
  perform tests.as_server();
  execute format(statement, variadic args) into answer;
  reset role;
  return answer;
end;
$$;

-- A factor in the service that our page did not add.
create function pg_temp.factor(who text, status text default 'verified') returns uuid language sql as $$
  insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret)
  values (gen_random_uuid(), pg_temp.person(who), 'totp', status::auth.factor_status, now(), now(), 'x')
  returning id;
$$;
create function pg_temp.app(who text, n int default 1) returns uuid language sql stable as $$
  select factor_id from public.admin_apps where user_id = pg_temp.person(who) order by name offset n - 1 limit 1;
$$;
-- The same two for statements that run as the server, which cannot reach those tables itself.
create function pg_temp.factor_of(who text) returns uuid language sql security definer as 'select pg_temp.factor(who)';
create function pg_temp.app_of(who text) returns uuid language sql security definer as 'select pg_temp.app(who)';
create function pg_temp.access() returns text language sql as 'select public.my_access()';

-- What a statement as our server answers after a change to the data, or its sqlstate. Everything is undone.
-- In both texts {s} is the session and {1}, {2} are the apps of adi, who has just signed in.
create function pg_temp.after(change text, question text, registered boolean default true,
                              role text default 'server') returns text
language plpgsql as $$
declare
  session uuid;
  answer text;
begin
  begin
    if registered then
      session := tests.as_admin(pg_temp.person('adi'));
    else
      perform tests.make_admin(pg_temp.person('adi'));
      session := pg_temp.enter('adi', '{password,totp}', 'aal2', factor => pg_temp.app('adi'));
    end if;
    reset role;
    change := replace(replace(replace(change, '{s}', session::text),
                              '{1}', pg_temp.app('adi')::text), '{2}', pg_temp.app('adi', 2)::text);
    question := replace(replace(replace(question, '{s}', session::text),
                                '{1}', pg_temp.app('adi')::text), '{2}', pg_temp.app('adi', 2)::text);
    execute change;
    if role = 'server' then
      perform tests.as_server();
    else
      set local role authenticated;
    end if;
    execute question into answer;
  exception when others then
    return sqlstate;
  end;
  raise exception using errcode = 'ZZ090', message = coalesce(answer, '(null)');
exception when sqlstate 'ZZ090' then
  return sqlerrm;
end;
$$;

-- A row without a finished set-up gives nothing ----------------------------------------------------

insert into public.admin_users (user_id) values (pg_temp.person('cy'));
select is((select setup_done_at from public.admin_users), null, 'a row from before has no finished set-up');
select pg_temp.enter('cy', '{password,totp}', 'aal2', factor => pg_temp.factor('cy'));
select is(public.is_admin(), false, 'nor does it open anything, even with a second factor');
select is(pg_temp.access(), 'admin_setup_code', 'but asks for a set-up code');
reset role;
select is(
  pg_temp.server('select public.register_admin_session(%L, %L, %L)', pg_temp.person('cy')::text,
    (select id::text from auth.sessions where user_id = pg_temp.person('cy')),
    (select id::text from auth.mfa_factors where user_id = pg_temp.person('cy'))),
  'false', 'and its session cannot be registered');
delete from public.admin_users;

-- is_admin(): each condition alone -----------------------------------------------------------------

select tests.make_admin(pg_temp.person('adi'));
select tests.make_admin(pg_temp.person('ada'));
reset role;

create function pg_temp.token(change jsonb) returns text language sql as $$
  select format('select set_config(''request.jwt.claims'', %L, true)',
    (jsonb_build_object('sub', pg_temp.person('adi'), 'role', 'authenticated', 'aal', 'aal2',
                        'session_id', '{s}') || change)::text);
$$;
select is(pg_temp.after(c.change, 'select public.is_admin()', role => 'person'), c.expected, 'is_admin: ' || c.what)
  from (values
    ('true', 'password, code and a registered session', 'select 1'),
    ('true', 'the same by its token', pg_temp.token('{}')),
    ('false', 'the token is from before the code', pg_temp.token('{"aal": "aal1"}')),
    ('false', 'the token says nothing about the code', pg_temp.token('{"aal": null}')),
    ('false', 'not on the list', 'delete from public.admin_users where user_id = pg_temp.person(''adi'')'),
    ('false', 'the set-up is open',
      'update public.admin_users set setup_done_at = null where user_id = pg_temp.person(''adi'')'),
    ('false', 'the session is not registered', 'delete from public.admin_sessions where session_id = ''{s}'''),
    ('false', '12 hours are over', 'update public.admin_sessions set started_at = now() - interval ''12 hours'''),
    ('true', 'just before that',
      'update public.admin_sessions set started_at = now() - interval ''11 hours 59 minutes'''),
    ('false', '2 hours unused', 'update public.admin_sessions set last_used_at = now() - interval ''2 hours'''),
    ('true', 'just before that, too',
      'update public.admin_sessions set last_used_at = now() - interval ''119 minutes'''),
    ('false', 'the session has ended', 'delete from auth.sessions where id = ''{s}'''),
    ('false', 'the session is another person''s',
      'update auth.sessions set user_id = pg_temp.person(''ben'') where id = ''{s}'''),
    ('false', 'its app was removed',
      'delete from public.admin_apps where factor_id = ''{1}'''),
    ('false', 'another session of the same admin', pg_temp.token('{"session_id": "00000000-0000-4000-8000-00000000900f"}')),
    ('false', 'a session id that is none', pg_temp.token('{"session_id": "nonsense"}')),
    ('false', 'no session id', pg_temp.token('{"session_id": null}')),
    ('false', 'the session of another admin',
      pg_temp.token(jsonb_build_object('sub', pg_temp.person('ada')))),
    ('false', 'no person', pg_temp.token('{"sub": null}')),
    ('false', 'a shorter time in the settings', $c$
      update public.business_settings set value = '1' where key = 'auth.admin_max_hours';
      update public.admin_sessions set started_at = now() - interval '61 minutes' $c$),
    ('false', 'a longer time in the settings does not count', $c$
      update public.business_settings set value = '999999' where key = 'auth.admin_max_hours';
      update public.admin_sessions set started_at = now() - interval '12 hours' $c$),
    ('false', 'nor does a longer pause', $c$
      update public.business_settings set value = '999999' where key = 'auth.admin_idle_minutes';
      update public.admin_sessions set last_used_at = now() - interval '2 hours' $c$),
    ('false', 'a shorter pause in the settings', $c$
      update public.business_settings set value = '5' where key = 'auth.admin_idle_minutes';
      update public.admin_sessions set last_used_at = now() - interval '6 minutes' $c$)
  ) as c(expected, what, change);

-- register_admin_session(): each fact alone --------------------------------------------------------

select is(
  pg_temp.after(c.change, format('select public.register_admin_session(pg_temp.person(%L), ''{s}'', %L)', c.who, c.app),
                registered => false),
  c.expected, 'registering: ' || c.what)
  from (values
    ('true', 'password and a code of an app from our page', 'select 1', 'adi', '{1}'),
    ('false', 'not on the list',
      'delete from public.admin_users where user_id = pg_temp.person(''adi'')', 'adi', '{1}'),
    ('false', 'the set-up is open',
      'update public.admin_users set setup_done_at = null where user_id = pg_temp.person(''adi'')', 'adi', '{1}'),
    ('false', 'no code was given', 'update auth.sessions set aal = ''aal1'' where id = ''{s}''', 'adi', '{1}'),
    ('false', 'the code was of another app', 'select 1', 'adi', '{2}'),
    ('false', 'the service knows no app for it',
      'update auth.sessions set factor_id = null where id = ''{s}''', 'adi', '{1}'),
    ('false', 'the password is missing', $c$
      update auth.mfa_amr_claims set authentication_method = 'otp'
       where session_id = '{s}' and authentication_method = 'password' $c$, 'adi', '{1}'),
    ('false', 'only the code left a trace', $c$
      delete from auth.mfa_amr_claims where session_id = '{s}' and authentication_method = 'password' $c$,
      'adi', '{1}'),
    ('false', 'a provider instead of the password', $c$
      update auth.mfa_amr_claims set authentication_method = 'oauth'
       where session_id = '{s}' and authentication_method = 'password' $c$, 'adi', '{1}'),
    ('false', 'opened by an emailed code, with a password later', $c$
      insert into auth.mfa_amr_claims (id, session_id, created_at, updated_at, authentication_method)
      values (gen_random_uuid(), '{s}', now(), now(), 'otp') $c$, 'adi', '{1}'),
    ('false', 'no method at all', 'delete from auth.mfa_amr_claims where session_id = ''{s}''', 'adi', '{1}'),
    ('false', 'the password is 15 minutes old', $c$
      update auth.mfa_amr_claims set created_at = now() - interval '15 minutes'
       where session_id = '{s}' and authentication_method = 'password' $c$, 'adi', '{1}'),
    ('true', 'just before that', $c$
      update auth.mfa_amr_claims set created_at = now() - interval '14 minutes'
       where session_id = '{s}' and authentication_method = 'password' $c$, 'adi', '{1}'),
    ('false', 'the session has ended', 'delete from auth.sessions where id = ''{s}''', 'adi', '{1}'),
    ('false', 'the session of another admin', 'select 1', 'ada', '{1}'),
    ('false', 'the session of a customer, for an admin',
      'update auth.sessions set user_id = pg_temp.person(''ben'') where id = ''{s}''', 'adi', '{1}'),
    ('false', 'a customer', 'update auth.sessions set user_id = pg_temp.person(''ben'') where id = ''{s}''',
      'ben', '{1}'),
    ('false', 'registered before', 'select public.register_admin_session(pg_temp.person(''adi''), ''{s}'', ''{1}'')',
      'adi', '{1}'),
    ('false', 'registered before, 13 hours ago', $c$
      select public.register_admin_session(pg_temp.person('adi'), '{s}', '{1}');
      update public.admin_sessions set started_at = now() - interval '13 hours' $c$, 'adi', '{1}')
  ) as c(expected, what, change, who, app);

select pg_temp.enter('adi', '{password,totp}', 'aal2', factor => pg_temp.factor('adi')) as session \gset
reset role;
select is(
  pg_temp.server('select public.register_admin_session(%L, %L, %L)', pg_temp.person('adi')::text, :'session',
    (select factor_id::text from auth.sessions where id = :'session')),
  'false', 'registering: an app that was added by a direct call');
select pg_temp.enter('adi', '{password,totp}', 'aal2', factor => pg_temp.app('ada')) as session \gset
reset role;
select is(
  pg_temp.server('select public.register_admin_session(%L, %L, %L)', pg_temp.person('adi')::text, :'session',
    pg_temp.app('ada')::text),
  'false', 'registering: the app of another admin');
select is(pg_temp.server('select public.register_admin_session(null, null, null)'), 'false', 'registering: nothing given');
-- Two sessions alike: only the one that is named counts.
select pg_temp.enter('adi', '{password,totp}', 'aal2', factor => pg_temp.app('adi'));
reset role;
select pg_temp.enter('adi', '{password,totp}', 'aal2', factor => pg_temp.app('adi')) as session \gset
reset role;
delete from public.admin_sessions;
select pg_temp.server('select public.register_admin_session(%L, %L, %L)', pg_temp.person('adi')::text, :'session',
  pg_temp.app('adi')::text);
select results_eq('select session_id from public.admin_sessions', format('values (%L::uuid)', :'session'),
  'registering: only the session that is named');

-- touch_admin_session() ----------------------------------------------------------------------------

create function pg_temp.unused(session uuid) returns int language sql security definer as $$
  select round(extract(epoch from now() - last_used_at))::int from public.admin_sessions where session_id = session;
$$;
select is(
  pg_temp.after(format('update public.admin_sessions set last_used_at = now() - interval %L', c.unused),
    'with touched as materialized (select public.touch_admin_session() as done)
     select done from touched', role => 'person'),
  c.expected, 'touch: ' || c.what)
  from (values ('30 seconds', 'true', 'an open session may go on'),
               ('2 hours', 'false', 'an old one may not')) as c(unused, expected, what);
select tests.as_admin(pg_temp.person('adi')) as session \gset
reset role;
create function pg_temp.touched_after(session uuid, pause interval) returns int language plpgsql as $$
begin
  reset role;
  update public.admin_sessions set last_used_at = now() - pause where session_id = session;
  set local role authenticated;
  perform public.touch_admin_session();
  reset role;
  return pg_temp.unused(session);
end;
$$;
select is(pg_temp.touched_after(:'session', '30 seconds'), 30, 'the use is written at most once a minute');
select is(pg_temp.touched_after(:'session', '61 seconds'), 0, 'and then it is now');
select is(pg_temp.touched_after(:'session', '2 hours'), 7200, 'an old session stays old');
select pg_temp.enter('ben');
select is(public.touch_admin_session(), false, 'a customer gets no');
reset role;

-- App codes and fresh codes ------------------------------------------------------------------------

select set_config('t.audited', (select count(*) from public.audit_log)::text, true);
-- One code of an app after the other: "a" stands for the keyed hash of a code.
create function pg_temp.use(app uuid, variadic codes text[]) returns text language sql as $$
  select string_agg(pg_temp.server('select public.use_app_code(%L, %L)', app::text, sha256(c.code::bytea)::text), ' '
                    order by c.n)
    from unnest(codes) with ordinality as c(code, n);
$$;
create function pg_temp.pass_codes(pause interval) returns void language sql as
  'update public.admin_used_codes set used_at = used_at - pause';
select is(pg_temp.use(pg_temp.app('adi'), 'a', 'a', 'b', 'a', 'b'), 'true false true false false',
  'an app code works once, and the next one at once');
select is(pg_temp.use(pg_temp.app('adi', 2), 'a'), 'true', 'each app counts on its own');
select is(pg_temp.use(pg_temp.factor('adi'), 'a'), 'false', 'an app our page did not add is refused');
select is(pg_temp.server('select public.use_app_code(null, sha256(''a''))'), 'false', 'so is no app');
select is(pg_temp.use(pg_temp.app('adi'), null), 'false', 'and no code');
select throws_ok($$ select pg_temp.server('select public.use_app_code(%L, %L)', pg_temp.app('adi')::text, '123456') $$,
  '23514', null, 'a code that is not hashed is not kept');
select pg_temp.pass_codes('1 minute 55 seconds');
select is(pg_temp.use(pg_temp.app('adi'), 'a'), 'false', 'a used code is refused for two minutes');
select pg_temp.pass_codes('6 seconds');
select is(pg_temp.use(pg_temp.app('adi'), 'a'), 'true', 'after that the same digits are a new code');
select results_eq(
  $$ select factor_id = pg_temp.app('adi'), count(*) from public.admin_used_codes group by 1 order by 1 $$,
  $$ values (false, 1::bigint), (true, 1::bigint) $$, 'and the old ones of this app are gone, not those of others');
select is((select count(*) from public.audit_log), current_setting('t.audited')::bigint,
  'an app code writes nothing into the audit log');
update public.admin_apps set name = 'Renamed' where factor_id = pg_temp.app('ada', 2);
select is((select count(*) from public.audit_log), current_setting('t.audited')::bigint + 1, 'a new name does');

select is(pg_temp.after(c.change, format('select public.record_fresh_code(''{s}'', %L)', c.app)), c.expected,
    'fresh code: ' || c.what)
  from (values
    ('true', 'the app of the session', 'select 1', '{1}'), ('true', 'the other app of the admin', 'select 1', '{2}'),
    ('false', 'the app of another admin', 'select 1', pg_temp.app('ada')::text),
    ('false', 'a session that is not registered', 'delete from public.admin_sessions', '{1}'),
    ('false', 'a session that is over', 'update public.admin_sessions set last_used_at = now() - interval ''2 hours''', '{1}')
  ) as c(expected, what, change, app);

-- Changes to admins: who may ask -------------------------------------------------------------------

select is(pg_temp.after('select 1', c.statement, role => 'person'), '42501', 'without a fresh code: ' || c.statement)
  from unnest(array[
    'select setup_code from public.grant_admin(''ben-090@example.test'')',
    'select public.revoke_admin(pg_temp.person(''ada''))',
    'select public.reset_admin_apps(pg_temp.person(''ada''))']) as c(statement);
select is(
  pg_temp.after($c$ select public.record_fresh_code('{s}', '{1}');
      select set_config('request.jwt.claims', 
        (current_setting('request.jwt.claims')::jsonb || '{"aal": "aal1"}')::text, true) $c$,
    'select public.revoke_admin(pg_temp.person(''ada''))', role => 'person'), '42501',
  'a fresh code does not help a token from before the code');
select is(
  pg_temp.after(c.change, 'select public.revoke_admin(pg_temp.person(''ada''))', role => 'person'), c.expected,
  'a fresh code: ' || c.what)
  from (values
    ('', 'given just now', 'select public.record_fresh_code(''{s}'', ''{1}'')'),
    ('', 'not two minutes old',
      'update public.admin_sessions set fresh_code_at = clock_timestamp() - interval ''119 seconds'''),
    ('42501', 'two minutes old',
      'update public.admin_sessions set fresh_code_at = clock_timestamp() - interval ''2 minutes'''),
    ('42501', 'in another session of the same admin', $c$
      insert into public.admin_sessions (session_id, user_id, factor_id, fresh_code_at)
      select gen_random_uuid(), pg_temp.person('adi'), '{1}', now() $c$),
    ('42501', 'in a session that is over', $c$
      update public.admin_sessions set fresh_code_at = clock_timestamp(), started_at = now() - interval '12 hours' $c$)
  ) as c(expected, what, change);

select pg_temp.enter('ben', '{password,totp}', 'aal2');
select throws_ok(c.statement, '42501', null, 'a customer cannot: ' || c.statement)
  from unnest(array[
    'select public.grant_admin(''ben-090@example.test'')',
    'select public.revoke_admin(pg_temp.person(''ada''))',
    'select public.reset_admin_apps(pg_temp.person(''ada''))',
    'select public.grant_admin(''ben-090@example.test'', pg_temp.person(''ada''))',
    'select public.accept_setup_code(pg_temp.person(''ben''), gen_random_uuid(), ''x'')',
    'select public.add_admin_app(pg_temp.person(''ben''), gen_random_uuid(), gen_random_uuid(), ''x'')',
    'select public.remove_admin_app(pg_temp.person(''ada''), gen_random_uuid(), gen_random_uuid())',
    'select public.register_admin_session(pg_temp.person(''ben''), gen_random_uuid(), gen_random_uuid())',
    'select public.use_app_code(gen_random_uuid(), sha256(''a''))', 'select 1 from public.admin_used_codes',
    'select public.record_fresh_code(gen_random_uuid(), gen_random_uuid())',
    'select public.change_customer_email(pg_temp.person(''dee''), pg_temp.person(''ben''), ''x@example.test'')',
    'select 1 from public.admin_setup', 'select 1 from public.admin_sessions',
    'insert into public.admin_apps (factor_id, user_id, name) values (gen_random_uuid(), auth.uid(), ''x'')',
    'update public.admin_users set setup_done_at = now()', 'delete from public.admin_users'
  ]) as c(statement);
select is_empty('select 1 from public.admin_apps', 'and sees no apps');
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(public.is_admin(), false, 'a visitor is no admin');
select throws_ok(c.statement, '42501', null, 'a visitor cannot: ' || c.statement)
  from unnest(array['select public.my_access()', 'select public.touch_admin_session()',
    'select public.grant_admin(''ben-090@example.test'')', 'select 1 from public.admin_apps']) as c(statement);
reset role;
select tests.as_admin(pg_temp.person('adi'));
select is((select count(*) from public.admin_apps), 4::bigint, 'an admin reads the apps of all');
select throws_ok(c.statement, '42501', null, 'not even an admin can: ' || c.statement)
  from unnest(array['select 1 from public.admin_setup', 'select 1 from public.admin_sessions',
    'delete from public.admin_apps', 'update public.admin_apps set name = ''x''', 'select 1 from public.admin_used_codes',
    'select public.remove_admin_app(pg_temp.person(''adi''), gen_random_uuid(), gen_random_uuid())']) as c(statement);
reset role;

-- grant_admin() with an admin's own token ----------------------------------------------------------

select pg_temp.enter('ben');
reset role;
insert into public.browser_marks (mark_hash, user_id) values (sha256('ben'), pg_temp.person('ben'));
select pg_temp.factor('ben');
delete from public.jobs;

select tests.as_admin(pg_temp.person('adi')) as session \gset
reset role;
select pg_temp.server('select public.record_fresh_code(%L, %L)', :'session', pg_temp.app('adi')::text);
select tests.sign_in(pg_temp.person('adi'), 'aal2', :'session');
-- Somebody else named as the actor changes nothing.
select user_id as granted, setup_code as code from public.grant_admin('Ben-090@Example.test', pg_temp.person('ada')) \gset
select throws_ok($$ select public.revoke_admin(pg_temp.person('ben')) $$, '42501', null,
  'one fresh code is for one change');
reset role;
select is(:'granted'::uuid, pg_temp.person('ben'), 'an admin adds a person');
select ok(:'code' ~ '^[ACDEFGHJKMNPQRTVWXY34679]{12}$', 'the set-up code has 12 characters without look-alikes');
select results_eq(
  $$ select created_by, setup_done_at from public.admin_users where user_id = pg_temp.person('ben') $$,
  $$ values (pg_temp.person('adi'), null::timestamptz) $$, 'by their own name, with the set-up open');
select results_eq(
  $$ select tries, accepted_at, expires_at between clock_timestamp() + interval '59 minutes'
                                               and clock_timestamp() + interval '1 hour'
       from public.admin_setup where user_id = pg_temp.person('ben') $$,
  $$ values (0, null::timestamptz, true) $$, 'the code is valid for an hour');
select is(
  (select count(*) from auth.sessions where user_id = pg_temp.person('ben'))
    + (select count(*) from auth.mfa_factors where user_id = pg_temp.person('ben'))
    + (select count(*) from public.browser_marks where user_id = pg_temp.person('ben')),
  0::bigint, 'sessions, apps and marks from the time as a customer are gone');
select results_eq(
  $$ select kind, payload from public.jobs order by payload ->> 'user_id' $$,
  $$ select 'admin_added', jsonb_build_object('user_id', a.user_id, 'about_user_id', pg_temp.person('ben'),
                                              'by', pg_temp.person('adi'))
       from public.admin_users a order by a.user_id $$,
  'every admin has a job of their own, with who did it');
select is((select count(distinct key) from public.jobs where key like 'admin\_added:%'), 3::bigint,
  'whose key names the event');
select results_eq(
  $$ select action, actor from public.audit_log
      where table_name = 'admin_users' and record_id = pg_temp.person('ben')::text $$,
  $$ values ('insert', pg_temp.person('adi')) $$, 'and the log says who');
create function pg_temp.kept_anywhere(code text) returns boolean language sql as $$
  select exists (select 1 from public.audit_log l where l::text like '%' || code || '%')
      or exists (select 1 from public.jobs j where j::text like '%' || code || '%')
      or exists (select 1 from public.admin_setup s where s::text like '%' || code || '%');
$$;
select is(pg_temp.kept_anywhere(:'code'), false, 'the code itself is kept nowhere');

-- The set-up ---------------------------------------------------------------------------------------

select pg_temp.enter('ben', '{otp}') as mailbox \gset
select is(pg_temp.access(), 'admin_password', 'who came by link is asked for the password first');
reset role;
select throws_ok(
  format($$ select pg_temp.server('select public.accept_setup_code(%%L, %%L, %%L)', %L, %L, %L) $$,
    pg_temp.person('ben'), :'mailbox', :'code'),
  '42501', null, 'the right code in a session opened by link is refused');
select is((select tries from public.admin_setup where user_id = pg_temp.person('ben')), 0, 'and is no wrong try');
select throws_ok(
  format($$ select pg_temp.server('select public.accept_setup_code(%%L, %%L, %%L)', %L, %L, %L) $$,
    pg_temp.person('ben'), :'session', :'code'),
  '42501', null, 'so is the session of somebody else');

select pg_temp.enter('ben') as other \gset
select pg_temp.enter('ben') as mine \gset
select is(pg_temp.access(), 'admin_setup_code', 'after the password comes the set-up code');
reset role;
insert into public.browser_marks (mark_hash, user_id, by_app_code) values (sha256('ben'), pg_temp.person('ben'), true);
-- Apps added by direct calls before the code.
select pg_temp.factor('ben') as early \gset
select is(pg_temp.server('select public.accept_setup_code(%L, %L, %L)', pg_temp.person('ben')::text, :'mine', 'WRONG'),
  'false', 'a wrong code is refused');
select is((select tries from public.admin_setup where user_id = pg_temp.person('ben')), 1, 'and counted');
select throws_ok(
  format($$ select pg_temp.server('select public.add_admin_app(%%L, %%L, %%L, %%L)', %L, %L, %L, 'x') $$,
    pg_temp.person('ben'), :'mine', :'early'),
  '42501', null, 'no app before the code');
select is(
  pg_temp.server('select public.accept_setup_code(%L, %L, %L)', pg_temp.person('ben')::text, :'mine',
    ' ' || lower(left(:'code', 4)) || ' ' || lower(substr(:'code', 5, 4)) || '-' || right(:'code', 4) || ' '),
  'true', 'the right one counts, also in small letters with spaces');
select results_eq(
  $$ select accepted_session_id, accepted_at is not null from public.admin_setup
      where user_id = pg_temp.person('ben') $$,
  format($$ values (%L::uuid, true) $$, :'mine'), 'the set-up belongs to this session');
select results_eq($$ select id from auth.sessions where user_id = pg_temp.person('ben') $$,
  format($$ values (%L::uuid) $$, :'mine'), 'the other sessions of the person are closed');
select is_empty($$ select 1 from auth.mfa_factors where user_id = pg_temp.person('ben') $$,
  'and all apps from before are gone');
select is_empty($$ select 1 from public.browser_marks where user_id = pg_temp.person('ben') $$,
  'and the marks of their browsers');

select tests.sign_in(pg_temp.person('ben'), 'aal1', :'mine');
select is(pg_temp.access(), 'admin_apps', 'now come the apps');
select pg_temp.enter('ben') as thief \gset
select is(pg_temp.access(), 'admin_setup_code', 'only in this session: another one is asked for the code');
reset role;
select pg_temp.factor('ben') as app1 \gset
create function pg_temp.adding(who text, session text, factor uuid, name text) returns text language sql as $$
  select format($q$ select pg_temp.server('select public.add_admin_app(%%L, %%L, %%L, %%L)', %L, %L, %L, %L) $q$,
    pg_temp.person(who), session, factor, name);
$$;
select throws_ok(pg_temp.adding('ben', :'thief', :'app1', 'x'), '42501', null, 'which cannot add an app');
select throws_ok(pg_temp.adding('ben', :'mine', pg_temp.factor('ben', 'unverified'), 'x'), 'P0002', null,
  'an app that was not confirmed with a code is refused');
select throws_ok(pg_temp.adding('ben', :'mine', pg_temp.factor('adi'), 'x'), 'P0002', null,
  'so is the app of somebody else');
select throws_ok(pg_temp.adding('ben', :'mine', :'app1', v.name), '23514', null, 'refused as a name: ' || v.what)
  from (values ('', 'nothing'), ('  ', 'spaces'), (repeat('x', 41), '41 characters'),
               (E'a\nb', 'a line break'), (E'a\u202eb', 'a turned direction')) as v(name, what);
select throws_ok(pg_temp.adding('dee', :'mine', :'app1', 'x'), 'P0002', null, 'or for somebody who is no admin');
update public.admin_setup set accepted_at = now() - interval '1 hour' where user_id = pg_temp.person('ben');
select throws_ok(pg_temp.adding('ben', :'mine', :'app1', 'x'), '42501', null, 'an hour after the code it is too late');
update public.admin_setup set accepted_at = now() where user_id = pg_temp.person('ben');
create function pg_temp.adding_after_the_end(session uuid, statement text) returns text language plpgsql as $$
begin
  delete from auth.sessions where id = session;
  execute statement;
  return 'added';
exception when others then
  return sqlstate;
end;
$$;
select is(pg_temp.adding_after_the_end(:'mine', pg_temp.adding('ben', :'mine', :'app1', 'x')), '42501',
  'nor in a session that has ended');
select lives_ok(pg_temp.adding('ben', :'mine', :'app1', ' Phone '), 'the first app');
select is((select setup_done_at from public.admin_users where user_id = pg_temp.person('ben')), null,
  'does not finish the set-up');
update auth.sessions set aal = 'aal2', factor_id = :'app1' where id = :'mine';
select tests.sign_in(pg_temp.person('ben'), 'aal2', :'mine');
select is(pg_temp.access(), 'admin_apps', 'the second is still missing');
reset role;
select is(pg_temp.server('select public.register_admin_session(%L, %L, %L)', pg_temp.person('ben')::text, :'mine', :'app1'),
  'false', 'and nothing opens with one');
-- The same code again within its hour, as after a closed browser: it starts over.
select is(pg_temp.server('select public.accept_setup_code(%L, %L, %L)', pg_temp.person('ben')::text, :'thief', :'code'),
  'true', 'until both apps are there, the code can be given again within its hour');
select results_eq(
  $$ select (select count(*) from public.admin_apps where user_id = pg_temp.person('ben')),
            (select count(*) from auth.mfa_factors where user_id = pg_temp.person('ben')),
            (select count(*) from auth.sessions where user_id = pg_temp.person('ben')) $$,
  $$ values (0::bigint, 0::bigint, 1::bigint) $$, 'which starts over, in one session');
select pg_temp.factor('ben') as app1, pg_temp.factor('ben') as app2 \gset
delete from public.jobs;
select lives_ok(pg_temp.adding('ben', :'thief', :'app1', ' Phone '), 'the first app again');
select is((select count(*) from public.jobs), 0::bigint, 'tells nobody');
select throws_ok(pg_temp.adding('ben', :'thief', :'app1', 'Same'), '23505', null, 'the same app is not a second one');
select lives_ok(pg_temp.adding('ben', :'thief', :'app2', 'Tablet'), 'the second app');
create function pg_temp.told_about_apps_of(who text, change text) returns text language sql as $$
  select results_eq(
    'select kind, payload from public.jobs order by payload ->> ''user_id''',
    format($q$ select 'admin_app_changed', jsonb_build_object('user_id', a.user_id, 'about_user_id', %1$L::uuid,
                                                              'by', %1$L::uuid, 'change', %2$L::text)
                 from public.admin_users a order by a.user_id $q$, pg_temp.person(who), change),
    format('every admin is told once about the apps of %s: %s', who, change));
$$;
select pg_temp.told_about_apps_of('ben', 'finished');
select is_empty($$ select 1 from public.jobs where key !~ '^admin_app_changed:[0-9a-f-]{36}:[0-9]{20}:[0-9a-f-]{36}$' $$,
  'by a key that names the event');
select results_eq(
  $$ select m.setup_done_at is not null, (select string_agg(a.name, ',' order by a.name) from public.admin_apps a
                                           where a.user_id = m.user_id),
            exists (select 1 from public.admin_setup s where s.user_id = m.user_id)
       from public.admin_users m where m.user_id = pg_temp.person('ben') $$,
  $$ values (true, 'Phone,Tablet', false) $$, 'finishes it, and the code is gone');
select is(pg_temp.server('select public.accept_setup_code(%L, %L, %L)', pg_temp.person('ben')::text, :'thief', :'code'),
  'false', 'so it works no more');
select results_eq(
  $$ select distinct actor from public.audit_log where table_name = 'admin_apps' and action = 'insert'
        and new_row ->> 'user_id' = pg_temp.person('ben')::text $$,
  $$ values (pg_temp.person('ben')) $$, 'the log says who added the apps');
update auth.sessions set aal = 'aal2', factor_id = :'app2' where id = :'thief';
select tests.sign_in(pg_temp.person('ben'), 'aal2', :'thief');
select is(pg_temp.access(), 'admin_code', 'then an app code is asked for');
reset role;
select is(pg_temp.server('select public.register_admin_session(%L, %L, %L)', pg_temp.person('ben')::text, :'thief', :'app2'),
  'true', 'the session of the set-up can be registered');
select tests.sign_in(pg_temp.person('ben'), 'aal2', :'thief');
select is(pg_temp.access(), 'admin', 'and opens the admin area');
select is(public.is_admin(), true, 'in the database too');

-- my_access(), the rest ----------------------------------------------------------------------------

reset role;
update public.admin_sessions set last_used_at = now() - interval '2 hours' where session_id = :'thief';
set local role authenticated;
select is(pg_temp.access(), 'admin_password', 'a session that is over begins again with the password');
select pg_temp.enter('ben');
select is(pg_temp.access(), 'admin_code', 'the password was given: the code');
select pg_temp.enter('ben', age => '15 minutes');
select is(pg_temp.access(), 'admin_password', 'a password 15 minutes ago is too old');
select pg_temp.enter('ben', '{otp}');
select is(pg_temp.access(), 'admin_password', 'an admin who came by link is asked for the password');
select pg_temp.enter('ben', '{otp,totp}', 'aal2', factor => pg_temp.app('ben'));
select is(pg_temp.access(), 'admin_password', 'also when the link was followed by a code');
select pg_temp.enter('dee');
select is(pg_temp.access(), 'customer', 'a customer is a customer');
select pg_temp.enter('dee', '{otp,totp}', 'aal2');
select is(pg_temp.access(), 'customer', 'also with a second factor');
select pg_temp.enter('dee', age => '29 days 23 hours');
select is(pg_temp.access(), 'customer', 'for 30 days');
select pg_temp.enter('dee', age => '30 days') as session \gset
select is(pg_temp.access(), 'none', 'and then no more');
reset role;
update public.business_settings set value = '999999' where key = 'auth.customer_idle_days';
set local role authenticated;
select is(pg_temp.access(), 'none', 'whatever the setting');
reset role;
update public.business_settings set value = '30' where key = 'auth.customer_idle_days';
update auth.sessions set refreshed_at = (now() - interval '29 days') at time zone 'UTC' where id = :'session';
set local timezone = 'Pacific/Honolulu';
set local role authenticated;
select is(pg_temp.access(), 'customer', 'unless it was renewed, in whatever time zone');
reset role;
set local timezone = 'UTC';
delete from auth.sessions where id = :'session';
set local role authenticated;
select is(pg_temp.access(), 'none', 'a session that has ended is none');
select set_config('request.jwt.claims', '{"role":"authenticated","session_id":"nonsense"}', true);
select is(pg_temp.access(), 'none', 'nor is a token without a person');
reset role;

-- Wrong and old set-up codes -----------------------------------------------------------------------

delete from public.jobs;
select pg_temp.server('select public.reset_admin_apps(%L)', pg_temp.person('ben')::text) as code \gset
select results_eq(
  $$ select m.setup_done_at, (select count(*) from public.admin_apps a where a.user_id = m.user_id),
            (select count(*) from auth.mfa_factors f where f.user_id = m.user_id),
            (select count(*) from auth.sessions s where s.user_id = m.user_id)
       from public.admin_users m where m.user_id = pg_temp.person('ben') $$,
  $$ values (null::timestamptz, 0::bigint, 0::bigint, 0::bigint) $$,
  'a reset opens the set-up again and takes apps and sessions');
select results_eq(
  $$ select distinct kind, payload ->> 'by', payload ->> 'about_user_id' from public.jobs $$,
  $$ values ('admin_reset', 'server', pg_temp.person('ben')::text) $$, 'the server is named when nobody is');
select is((select count(*) from public.jobs), 3::bigint, 'to every admin');
select pg_temp.enter('ben') as mine \gset
reset role;
create function pg_temp.codes(session text, variadic codes text[]) returns text language sql as $$
  select string_agg(pg_temp.server('select public.accept_setup_code(%L, %L, %L)', pg_temp.person('ben')::text,
                                   session, c.code), ' ' order by c.n)
    from unnest(codes) with ordinality as c(code, n);
$$;
delete from public.jobs;
select is(pg_temp.codes(:'mine', 'A', '', null, 'ACDEFGHJKMNP'), 'false false false false', 'four wrong codes');
select is((select count(*) from public.jobs), 0::bigint, 'tell nobody');
select is(pg_temp.server('select public.setup_code_is_dead(%L)', pg_temp.person('ben')::text), 'false', 'and leave the code alive');
update public.admin_setup set expires_at = now() where user_id = pg_temp.person('ben');
select is(pg_temp.codes(:'mine', :'code'), 'false', 'after an hour the right one is refused');
update public.admin_setup set expires_at = now() + interval '1 minute' where user_id = pg_temp.person('ben');
select is(pg_temp.codes(:'mine', 'A', :'code', 'A'), 'false false false', 'after the fifth wrong one too');
select is((select tries from public.admin_setup where user_id = pg_temp.person('ben')), 5, 'five is the end');
select is(pg_temp.server('select public.setup_code_is_dead(%L)', pg_temp.person('ben')::text), 'true', 'which our server can ask for');
select results_eq(
  $$ select kind, payload from public.jobs order by payload ->> 'user_id' $$,
  $$ select 'setup_code_dead', jsonb_build_object('user_id', a.user_id, 'about_user_id', pg_temp.person('ben'))
       from public.admin_users a order by a.user_id $$,
  'every admin is told once that the code is dead');
-- Every function that gives a code clears the marks: one from before would lift the limit on app codes.
insert into public.browser_marks (mark_hash, user_id) values (sha256('ben'), pg_temp.person('ben'));
select pg_temp.server('select setup_code from public.grant_admin(%L, %L)', 'ben-090@example.test',
  pg_temp.person('ada')::text) as code \gset
select is(pg_temp.server('select public.setup_code_is_dead(%L)', pg_temp.person('ben')::text), 'false', 'a new code is alive');
select is((select count(*) from public.browser_marks where user_id = pg_temp.person('ben')), 0::bigint, 'granting clears marks');
select pg_temp.enter('ben') as mine \gset
reset role;
select is(pg_temp.codes(:'mine', :'code'), 'true', 'an open set-up gets a new code by adding the person again');
select results_eq(
  $$ select action, actor from public.audit_log where table_name = 'admin_users'
        and record_id = pg_temp.person('ben')::text order by id desc limit 1 $$,
  $$ values ('update', pg_temp.person('ada')) $$, 'which is recorded with the actor the server named');
select results_eq($$ select distinct kind from public.jobs where payload ->> 'by' = pg_temp.person('ada')::text $$,
  $$ values ('admin_reset') $$, 'and told as a new start');
insert into public.browser_marks (mark_hash, user_id) values (sha256('ben'), pg_temp.person('ben'));
select pg_temp.server('select public.reset_admin_apps(%L)', pg_temp.person('ben')::text) as code2 \gset
select is((select count(*) from public.browser_marks where user_id = pg_temp.person('ben')), 0::bigint, 'so does a reset');
select isnt(:'code2'::text, :'code'::text, 'each time it is another code');
select throws_ok($$ select pg_temp.server('select public.reset_admin_apps(%L)', pg_temp.person('dee')::text) $$,
  'P0002', null, 'who is no admin cannot be reset');

-- A finished admin is not touched by being added again.
select results_eq(
  $$ select user_id, setup_code from public.grant_admin('ada-090@example.test') $$,
  $$ values (pg_temp.person('ada'), null::text) $$, 'adding a finished admin gives no code');
select is((select count(*) from public.admin_apps where user_id = pg_temp.person('ada')), 2::bigint, 'and leaves their apps');

-- An admin and their own apps ----------------------------------------------------------------------

select is(
  pg_temp.after('select public.record_fresh_code(''{s}'', ''{1}'')',
    'select public.reset_admin_apps(pg_temp.person(''adi''))', role => 'person'),
  '42501', 'an admin cannot reset themself: they would have no way in');
select is(pg_temp.after(c.change, c.statement), c.expected, 'apps: ' || c.what)
  from (values
    ('42501', 'adding one needs a fresh code', 'select 1',
      $q$ select public.add_admin_app(pg_temp.person('adi'), '{s}', pg_temp.factor_of('adi'), 'New') $q$),
    ('', 'with one it is added', 'select public.record_fresh_code(''{s}'', ''{1}'')',
      $q$ select public.add_admin_app(pg_temp.person('adi'), '{s}', pg_temp.factor_of('adi'), 'New') $q$),
    ('42501', 'removing one needs a fresh code', 'select 1',
      $q$ select public.remove_admin_app(pg_temp.person('adi'), '{s}', '{2}') $q$),
    ('', 'with one it is removed', 'select public.record_fresh_code(''{s}'', ''{1}'')',
      $q$ select public.remove_admin_app(pg_temp.person('adi'), '{s}', '{2}') $q$),
    ('42501', 'the code of a session that is over does not count',
      'update public.admin_sessions set fresh_code_at = clock_timestamp(), started_at = now() - interval ''12 hours''',
      $q$ select public.remove_admin_app(pg_temp.person('adi'), '{s}', '{2}') $q$),
    ('42501', 'nor does one in the session of another admin', 'select public.record_fresh_code(''{s}'', ''{1}'')',
      $q$ select public.remove_admin_app(pg_temp.person('ada'), '{s}', pg_temp.app_of('ada')) $q$),
    ('P0002', 'the app of another admin is not theirs', 'select public.record_fresh_code(''{s}'', ''{1}'')',
      $q$ select public.remove_admin_app(pg_temp.person('adi'), '{s}', pg_temp.app_of('ada')) $q$),
    ('55000', 'the last one stays', $c$
      delete from public.admin_apps where factor_id = '{2}';
      select public.record_fresh_code('{s}', '{1}') $c$,
      $q$ select public.remove_admin_app(pg_temp.person('adi'), '{s}', '{1}') $q$)
  ) as c(expected, what, change, statement);

select tests.as_admin(pg_temp.person('adi')) as first \gset
reset role;
select pg_temp.app('adi', 2) as lost \gset
select pg_temp.enter('adi', '{password,totp}', 'aal2', factor => :'lost') as stolen \gset
reset role;
select pg_temp.server('select public.register_admin_session(%L, %L, %L)', pg_temp.person('adi')::text, :'stolen', :'lost');
-- A fresh code by the other app: the service then names that one in the session.
update auth.sessions set factor_id = pg_temp.app('adi', 1) where id = :'stolen';
select pg_temp.enter('adi', '{otp,totp}', 'aal2', factor => :'lost') as halfway \gset
reset role;
select pg_temp.server('select public.record_fresh_code(%L, %L)', :'first', pg_temp.app('adi')::text);
delete from public.jobs;
select count(pg_temp.use(:'lost', 'a'));
select pg_temp.server('select public.remove_admin_app(%L, %L, %L)', pg_temp.person('adi')::text, :'first', :'lost');
select is((select count(*) from public.admin_used_codes where factor_id = :'lost'), 0::bigint, 'its used codes go with it');
select pg_temp.told_about_apps_of('adi', 'removed');
select is_empty(format('select 1 from auth.mfa_factors where id = %L', :'lost'), 'a removed app is gone from the service');
select is_empty(format('select 1 from auth.sessions where id in (%L, %L)', :'stolen', :'halfway'),
  'with every session opened with it, registered or not');
select isnt_empty(format('select 1 from auth.sessions where id = %L', :'first'), 'the session of the other app goes on');
select results_eq(
  format($$ select actor from public.audit_log where table_name = 'admin_apps' and action = 'delete'
             and record_id = %L $$, :'lost'),
  $$ values (pg_temp.person('adi')) $$, 'and the log says who removed it');
select pg_temp.factor('adi') as extra \gset
select throws_ok(pg_temp.adding('adi', :'first', :'extra', 'New'), '42501', null, 'the code was used up by that');

delete from public.jobs;
select pg_temp.server('select public.record_fresh_code(%L, %L)', :'first', pg_temp.app('adi')::text);
select lives_ok(pg_temp.adding('adi', :'first', :'extra', 'New'), 'a further app, with a new code');
select pg_temp.told_about_apps_of('adi', 'added');
select pg_temp.factor('adi') as extra \gset

-- Past our page: the service lets an admin delete an app by a direct call, and it may not.
select throws_ok(
  format('delete from auth.mfa_factors where id = %L; set constraints all immediate', pg_temp.app('adi')),
  '23503', null, 'an app of an admin cannot be deleted past our page');
set constraints all deferred;
select lives_ok(format('delete from auth.mfa_factors where id = %L; set constraints all immediate', :'extra'),
  'an app that does not count can');
set constraints all deferred;

-- The last finished admin --------------------------------------------------------------------------

-- adi and ada are finished, ben is not.
delete from public.jobs;
insert into public.browser_marks (mark_hash, user_id) values (sha256('ada'), pg_temp.person('ada'));
select pg_temp.enter('ada');
reset role;
select pg_temp.server('select public.revoke_admin(%L, %L)', pg_temp.person('ada')::text, pg_temp.person('adi')::text);
select is(
  (select count(*) from auth.sessions where user_id = pg_temp.person('ada'))
    + (select count(*) from auth.mfa_factors where user_id = pg_temp.person('ada'))
    + (select count(*) from public.browser_marks where user_id = pg_temp.person('ada'))
    + (select count(*) from public.admin_users where user_id = pg_temp.person('ada')),
  0::bigint, 'a removed admin is off the list and signed out everywhere');
select results_eq(
  $$ select payload ->> 'user_id' from public.jobs where kind = 'admin_removed' order by 1 $$,
  $$ values (pg_temp.person('adi')::text), (pg_temp.person('ada')::text), (pg_temp.person('ben')::text) $$,
  'every admin is told, and the removed one');
select results_eq(
  $$ select actor from public.audit_log where table_name = 'admin_users' and action = 'delete'
        and record_id = pg_temp.person('ada')::text $$,
  $$ values (pg_temp.person('adi')) $$, 'the log says who');
select pg_temp.enter('ada');
select is(pg_temp.access(), 'customer', 'and is a customer afterwards');
reset role;
select throws_ok($$ select pg_temp.server('select public.revoke_admin(%L)', pg_temp.person('ada')::text) $$,
  'P0002', null, 'who is no admin cannot be removed');
select throws_ok($$ select pg_temp.server('select public.revoke_admin(%L)', pg_temp.person('adi')::text) $$,
  '55000', null, 'the last finished admin cannot be removed, though another has begun');
select throws_ok($$ delete from auth.users where id = pg_temp.person('adi') $$, '55000', null,
  'nor by deleting the account');
select throws_ok($$ update auth.users set deleted_at = now() where id = pg_temp.person('adi') $$, '55000', null,
  'nor by deleting it softly');
select throws_ok($$ delete from public.admin_users $$, '55000', null, 'nor all at once');
select tests.make_admin(pg_temp.person('ada'));
reset role;
select throws_ok(
  $$ delete from auth.users where id in (pg_temp.person('adi'), pg_temp.person('ada')) $$, '55000', null,
  'nor two accounts at once');
select lives_ok($$ select pg_temp.server('select public.revoke_admin(%L)', pg_temp.person('ben')::text) $$,
  'an admin who never finished can go');
select lives_ok(
  $$ update auth.users set deleted_at = now() where id = pg_temp.person('adi'); set constraints all immediate $$,
  'with a second one, an admin''s account can be deleted softly');
set constraints all deferred;
select is_empty($$ select 1 from public.admin_users where user_id = pg_temp.person('adi') $$, 'which takes the rights');
select tests.make_admin(pg_temp.person('ben'));
reset role;
select lives_ok($$ delete from auth.users where id = pg_temp.person('ben'); set constraints all immediate $$,
  'and another one for good');
set constraints all deferred;
select lives_ok($$ select pg_temp.server('select public.reset_admin_apps(%L)', pg_temp.person('ada')::text) $$,
  'the written way back: the server resets the last one');

-- launch_readiness() -------------------------------------------------------------------------------

insert into public.admin_users (user_id) values (pg_temp.person('cy'));
select tests.make_admin(pg_temp.person('dee'));
reset role;
delete from public.admin_apps where factor_id = pg_temp.app('dee', 2);
select tests.sign_in(pg_temp.person('dee'), 'aal2', s.id) from (select tests.as_admin(pg_temp.person('dee')) as id) s;
select results_eq(
  $$ select item, reason from public.launch_readiness() where item like 'admin:%' order by item $$,
  $$ select 'admin:' || a.user_id, 'fewer than two code apps' from public.admin_users a
      where a.user_id <> pg_temp.person('dee') order by 1 $$,
  'the launch check names every admin with fewer than two apps');
reset role;

-- change_customer_email() --------------------------------------------------------------------------

delete from public.jobs;
select set_config('request.jwt.claims', '', true);
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000009006', 'new-090@example.test', now());
insert into auth.identities (provider_id, user_id, provider, identity_data) values
  ('g', '00000000-0000-4000-8000-000000009006', 'google', '{"email": "old-090@example.test", "email_verified": true}'),
  ('e', '00000000-0000-4000-8000-000000009006', 'email', '{}');
insert into auth.sessions (id, user_id) values (gen_random_uuid(), '00000000-0000-4000-8000-000000009006');
insert into public.browser_marks (mark_hash, user_id) values (sha256('eli'), '00000000-0000-4000-8000-000000009006');
select pg_temp.server('select public.change_customer_email(%L, %L, %L)', '00000000-0000-4000-8000-000000009006',
  pg_temp.person('dee')::text, 'Old-090@example.test');
select results_eq(
  $$ select (select string_agg(provider, ',') from auth.identities i where i.user_id = u.id),
            (select count(*) from auth.sessions s where s.user_id = u.id),
            (select count(*) from public.browser_marks b where b.user_id = u.id)
       from auth.users u where u.id = '00000000-0000-4000-8000-000000009006' $$,
  $$ values ('email', 0::bigint, 0::bigint) $$, 'a new address takes the providers, sessions and marks');
select results_eq($$ select kind, payload from public.jobs where kind not in ('welcome', 'provider_added') $$,
  $$ values ('email_changed', '{"user_id": "00000000-0000-4000-8000-000000009006",
                                "address": "old-090@example.test"}'::jsonb) $$,
  'and the old address is told');
select results_eq(
  $$ select actor, old_row, new_row from public.audit_log where table_name = 'customers'
        and record_id = '00000000-0000-4000-8000-000000009006' and actor is not null $$,
  $$ values (pg_temp.person('dee'), '{"changed": ["email"]}'::jsonb, '{"changed": ["email"]}'::jsonb) $$,
  'the log says who changed it, and no address');
select throws_ok(
  format($$ select pg_temp.server('select public.change_customer_email(%%L, %%L, %%L)', %L, %L, %L) $$,
    c.person, c.actor, c.address), c.code, null, 'a change of address: ' || c.what)
  from (values
    ('42501', 'not of an admin', pg_temp.person('cy'), pg_temp.person('dee'), 'old-090@example.test'),
    ('P0002', 'not of nobody', '00000000-0000-4000-8000-0000000090ff', pg_temp.person('dee'), 'old-090@example.test'),
    ('22023', 'not without an actor', '00000000-0000-4000-8000-000000009006', null, 'old-090@example.test'),
    ('22023', 'not without the old address', '00000000-0000-4000-8000-000000009006', pg_temp.person('dee'), null),
    ('55000', 'not before the service has changed it', '00000000-0000-4000-8000-000000009006',
      pg_temp.person('dee'), 'New-090@example.test')
  ) as c(code, what, person, actor, address);
update auth.users set email_confirmed_at = null where id = '00000000-0000-4000-8000-000000009006';
select throws_ok(
  $$ select pg_temp.server('select public.change_customer_email(%L, %L, %L)', '00000000-0000-4000-8000-000000009006',
       pg_temp.person('dee')::text, 'old-090@example.test') $$,
  '55000', null, 'nor before the new one is confirmed');

select * from finish();
rollback;
