-- 006 T043 (US4 scenario 2): the email about a new way to sign in, by Google or Microsoft.
begin;
select plan(15);

select results_eq(
  $$ select p.prosecdef, 'search_path=""' = any (p.proconfig), p.proacl::text ~ '(^\{|,)(anon|authenticated|service_role)?='
       from pg_proc p where p.oid = 'public.tell_added_provider()'::regprocedure $$,
  $$ values (true, true, false) $$, 'the function has search_path="", and no API role may call it');
select results_eq(
  $$ select to_regclass('public.apple_accounts')::text, (select count(*) from pg_proc where proname ~ 'apple'),
            (select count(*) from pg_trigger where tgname ~ 'apple') $$,
  $$ values (null::text, 0::bigint, 0::bigint) $$, 'nothing is left for Apple, which is postponed (research R9)');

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
-- Somebody with a company at Microsoft can have any number of accounts with the same address.
select pg_temp.identity(1, 'azure') from generate_series(1, 3);
select is(pg_temp.told(1), 'google,azure,google', 'a fourth way on one day is not told');
select is((select count(*) from auth.identities where user_id = pg_temp.person(1) and provider = 'azure'), 4::bigint,
  'but works');

-- A fault in telling.
alter table public.jobs add constraint broken check (kind <> 'provider_added') not valid;
select pg_temp.join(3);
select lives_ok($$ select pg_temp.identity(3, 'google') $$, 'a fault in queueing stops nobody');
select is((select count(*) from auth.identities where user_id = pg_temp.person(3)), 1::bigint, 'the way is there all the same');
select * from finish();
rollback;
