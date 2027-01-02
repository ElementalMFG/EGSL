-- The welcome email (sign-in and accounts, 006): once for each new account, and never in the way of signing in.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public, pg_temp;
select plan(10);

create function pg_temp.person(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-0000000012' || lpad(n::text, 2, '0'))::uuid $$;
create function pg_temp.join(n int, confirmed timestamptz) returns void language sql as $$
  insert into auth.users (id, email, email_confirmed_at, aud, role, instance_id)
  values (pg_temp.person(n), 'welcome' || n || '@example.test', confirmed, 'authenticated', 'authenticated',
          '00000000-0000-0000-0000-000000000000') $$;
create function pg_temp.welcomes(n int) returns bigint language sql as $$
  select count(*) from public.jobs where kind = 'welcome' and payload = jsonb_build_object('user_id', pg_temp.person(n))
     and key = 'welcome:' || pg_temp.person(n) $$;

select pg_temp.join(1, null);
select is(pg_temp.welcomes(1), 0::bigint, 'no welcome before the address is confirmed');
update auth.users set email_confirmed_at = now() where id = pg_temp.person(1);
select is(pg_temp.welcomes(1), 1::bigint, 'one when it is confirmed');
update auth.users set email = 'welcome1b@example.test', email_confirmed_at = now() where id = pg_temp.person(1);
select is(pg_temp.welcomes(1), 1::bigint, 'no other one for a new address');
select pg_temp.join(2, now());
select is(pg_temp.welcomes(2), 1::bigint, 'one for an account that begins confirmed, as with a provider');

update auth.users set deleted_at = now() where id = pg_temp.person(2);
update auth.users set deleted_at = null where id = pg_temp.person(2);
select is((select count(*) from public.customers where id = pg_temp.person(2)) || ' ' || pg_temp.welcomes(2), '1 1',
  'no other one when a deleted account comes back');
-- The service allows a second account with an address only for company sign-on. Its row has no address.
select pg_temp.join(4, null);
update auth.users set is_sso_user = true, email = 'welcome2@example.test', email_confirmed_at = now()
 where id = pg_temp.person(4);
select is((select count(*) from public.customers where id = pg_temp.person(4) and email is null) || ' '
  || pg_temp.welcomes(4) || ' ' || pg_temp.welcomes(2), '1 1 1', 'one for each of two accounts with one address');

delete from public.customers where id = pg_temp.person(1);
delete from public.jobs;
update auth.users set email_confirmed_at = now() - interval '8 days' where id = pg_temp.person(1);
select is((select count(*) from public.customers where id = pg_temp.person(1)) || ' ' || pg_temp.welcomes(1), '1 0',
  'none for an old account whose row is made anew');

alter table public.jobs add constraint broken check (kind <> 'welcome') not valid;
select lives_ok('select pg_temp.join(3, now())', 'a fault in queueing stops nobody');
select is((select count(*) from public.customers where id = pg_temp.person(3)), 1::bigint, 'who has an account');

select is(has_function_privilege('authenticated', 'public.welcome_customer()', 'execute')
       or has_function_privilege('service_role', 'public.welcome_customer()', 'execute'), false, 'nobody calls it');
select * from finish();
rollback;
