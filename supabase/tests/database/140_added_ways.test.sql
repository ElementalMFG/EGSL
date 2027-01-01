-- 006 T043 (US4 scenario 2, US3 scenarios 7 and 8): the email about a new way to sign in, and the sessions that our
-- server opens for Apple.
begin;
\ir support/sign_in.psql
select plan(41);

-- The rights of the functions: 001 has the list of who may call what.
select is_empty(
  $$ select p.proname from pg_proc p
      where p.pronamespace = 'public'::regnamespace
        and p.proname in ('open_apple_session', 'forget_apple_accounts', 'tell_added_provider')
        and not (p.prosecdef and 'search_path=""' = any (p.proconfig)) $$,
  'all are security definer with search_path=""');
select is(
  (select string_agg(has_function_privilege(r, 'public.open_apple_session(uuid, uuid, text, boolean, text)', 'execute')::text, ' ' order by n)
     from unnest(array['anon', 'authenticated', 'service_role']) with ordinality as u(r, n)),
  'false false true', 'only our server opens a session for Apple');

create function pg_temp.person(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-0000000014' || lpad(n::text, 2, '0'))::uuid $$;
create function pg_temp.join(n int, confirmed timestamptz default now()) returns void language sql as $$
  insert into auth.users (id, email, email_confirmed_at, created_at)
  values (pg_temp.person(n), 'way' || n || '-140@example.test', confirmed, now()) $$;
create function pg_temp.identity(n int, name text, id text default gen_random_uuid()::text) returns void
language sql as $$
  insert into auth.identities (provider_id, user_id, provider, identity_data)
  values (id, pg_temp.person(n), name, jsonb_build_object('email', 'way' || n || '-140@example.test',
    'email_verified', true, 'custom_claims', jsonb_build_object('xms_edov', true))) $$;
create function pg_temp.told(n int) returns text language sql as $$
  select coalesce(string_agg(payload ->> 'provider', ',' order by id), '') from public.jobs
   where kind = 'provider_added' and payload ->> 'user_id' = pg_temp.person(n)::text $$;

-- Google and Microsoft -----------------------------------------------------------------------------

select pg_temp.join(1);
select pg_temp.identity(1, 'email');
select is(pg_temp.told(1), '', 'our own way in is no news');
select pg_temp.identity(1, 'google', 'g1');
select is(pg_temp.told(1), 'google', 'Google, added to an account that was there');
select pg_temp.identity(1, 'azure');
select is(pg_temp.told(1), 'google,azure', 'then Microsoft');
select results_eq(
  $$ select j.key, j.payload from public.jobs j where j.kind = 'provider_added'
        and j.payload ->> 'user_id' = pg_temp.person(1)::text and j.payload ->> 'provider' = 'google' $$,
  $$ select 'provider_added:' || i.id, jsonb_build_object('user_id', pg_temp.person(1), 'provider', 'google')
       from auth.identities i where i.provider_id = 'g1' $$,
  'the job names the identity, the person and the provider');
update auth.identities set last_sign_in_at = now(), identity_data = identity_data || '{"name": "Ann"}' where provider_id = 'g1';
select is(pg_temp.told(1), 'google,azure', 'a later sign-in is no news');
delete from auth.identities where provider_id = 'g1';
select pg_temp.identity(1, 'google', 'g1');
select is(pg_temp.told(1), 'google,azure,google', 'a way that was taken away and comes back is');

-- The service makes the account, then the identity, and confirms the address last.
select pg_temp.join(2, null);
select pg_temp.identity(2, 'google');
update auth.users set email_confirmed_at = now() where id = pg_temp.person(2);
select is(pg_temp.told(2), '', 'a new account is not told');
select is((select count(*) from public.jobs where key = 'welcome:' || pg_temp.person(2)), 1::bigint, 'but welcomed');
insert into auth.identities (provider_id, user_id, provider, identity_data) values ('e1', pg_temp.person(1), 'google', '{}');
select is(pg_temp.told(1), 'google,azure,google', 'an emptied identity is no way in');

-- Apple --------------------------------------------------------------------------------------------

-- A session as the service opens it; `methods` are its marks.
create function pg_temp.open(n int, methods text[] default '{otp}') returns uuid language plpgsql as $$
declare session uuid := gen_random_uuid();
begin
  insert into auth.sessions (id, user_id, created_at, updated_at, aal)
  values (session, pg_temp.person(n), now(), now(), 'aal1');
  insert into auth.mfa_amr_claims (id, session_id, created_at, updated_at, authentication_method)
  select gen_random_uuid(), session, now(), now(), m from unnest(methods) m;
  return session;
end; $$;
create function pg_temp.apple(n int, session uuid, apple text default 'sub-1', is_new boolean default false,
                              name text default null) returns void language plpgsql as $$
begin
  perform tests.as_server();
  perform public.open_apple_session(pg_temp.person(n), session, apple, is_new, name);
  reset role;
end; $$;
create function pg_temp.marks(session uuid) returns text language sql as $$
  select string_agg(authentication_method, ',' order by authentication_method)
    from auth.mfa_amr_claims where session_id = session $$;
select pg_temp.join(3), pg_temp.join(4);
create temp table s as select pg_temp.open(3) as mine, pg_temp.open(3) as other, pg_temp.open(4) as theirs,
  pg_temp.open(3, '{password}') as password, pg_temp.open(3, '{}') as bare, pg_temp.open(3, '{otp,password}') as both_ways,
  pg_temp.open(3, '{otp,recovery}') as recovery, gen_random_uuid() as none;

select pg_temp.apple(3, (select mine from s));
select is(pg_temp.marks((select mine from s)), 'oauth', 'the session no longer counts as one from an emailed code');
select is(pg_temp.marks((select other from s)) || ' ' || pg_temp.marks((select theirs from s)), 'otp otp',
  'no other session changes, of this person or another');
select is(pg_temp.told(3), 'apple', 'the person is told');
select pg_temp.apple(3, (select other from s));
select is(pg_temp.told(3), 'apple', 'once');
select pg_temp.apple(3, pg_temp.open(3), 'sub-2');
select is(pg_temp.told(3), 'apple,apple', 'another Apple account is news again');

select throws_ok(format('select pg_temp.apple(%s, %L, %L)', v.n, v.session, 'sub-9'), '55000', null, v.about)
  from (select 3 as n, theirs as session, 'not the session of somebody else' as about from s
        union all select 3, password, 'not a session with a password' from s
        union all select 3, bare, 'not one without a mark' from s
        union all select 3, both_ways, 'not one that has the password as well' from s
        union all select 3, recovery, 'not one with a second mark of an email' from s
        union all select 3, none, 'not one that does not exist' from s
        union all select 3, mine, 'not the same one twice' from s) v;
select is(pg_temp.marks((select both_ways from s)) || ' ' || pg_temp.marks((select recovery from s)) || ' '
    || (select count(*) from public.apple_accounts where apple_id = 'sub-9'),
  'otp,password otp,recovery 0', 'a refusal changes nothing');

-- A new account.
select pg_temp.join(5);
select pg_temp.apple(5, pg_temp.open(5), 'sub-5', true, 'Ann Lee');
select is(pg_temp.told(5) || '|' || (select name from public.customers where id = pg_temp.person(5)), '|Ann Lee',
  'a new account gets the name and no such email');
select pg_temp.apple(5, pg_temp.open(5), 'sub-5', false, 'Other');
select is(pg_temp.told(5) || '|' || (select name from public.customers where id = pg_temp.person(5)), '|Ann Lee',
  'nor later, and the name stays');
select pg_temp.apple(4, pg_temp.open(4), 'sub-4', false, 'Mallory');
select is((select name from public.customers where id = pg_temp.person(4)), null, 'an account that was there gets no name');
select pg_temp.join(6);
select lives_ok($$ select pg_temp.apple(6, pg_temp.open(6), 'sub-6', true, U&'\202E') $$, 'an unreadable name stops nobody');
select is((select name from public.customers where id = pg_temp.person(6)), null, 'and is left out');

-- Another address.
update auth.users set email = 'WAY3-140@example.test' where id = pg_temp.person(3);
select is((select count(*) from public.apple_accounts where user_id = pg_temp.person(3)), 2::bigint,
  'the same address in capitals changes nothing');
update auth.users set email = 'moved3-140@example.test' where id = pg_temp.person(3);
select is((select count(*) from public.apple_accounts where user_id = pg_temp.person(3)), 0::bigint,
  'a new address ends the way in by Apple');
select is((select count(*) from public.apple_accounts where user_id = pg_temp.person(4)), 1::bigint, 'for this person only');
select pg_temp.apple(3, pg_temp.open(3));
select is(pg_temp.told(3), 'apple,apple,apple', 'and coming back with it is told again');

select is_empty($$ select 1 from public.audit_log where table_name = 'apple_accounts'
  and concat(record_id, old_row, new_row) like '%sub-%' $$, 'the log has no id of Apple');

-- Who sees it.
select tests.sign_in(pg_temp.person(4));
select is((select count(*) from public.apple_accounts where user_id is not null), 1::bigint, 'a person sees only their own');
select throws_ok('select apple_id from public.apple_accounts', '42501', null, 'without the id of Apple');
select throws_ok('delete from public.apple_accounts', '42501', null, 'and cannot change it');
reset role;
set local role anon;
select throws_ok('select user_id from public.apple_accounts', '42501', null, 'a visitor sees none');
reset role;

-- Faults in telling.
alter table public.jobs add constraint broken check (kind <> 'provider_added') not valid;
select lives_ok($$ select pg_temp.join(7), pg_temp.identity(7, 'google') $$, 'a fault in queueing stops no provider');
select pg_temp.join(8);
create temp table faulty as select pg_temp.open(8) as session;
select lives_ok($$ select pg_temp.apple(8, (select session from faulty), 'sub-8') $$, 'nor Apple');
select is(pg_temp.marks((select session from faulty)) || ' '
    || (select count(*) from public.apple_accounts where apple_id = 'sub-8'), 'oauth 0',
  'the mark of the code is gone all the same, and the next time tries to tell again');
select * from finish();
rollback;
