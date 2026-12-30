-- Task 7 (T034, T035; FR-017, User Story 5): the two storage buckets and who may touch them.
-- Users: ...5001 is an admin member, ...5002 is not.
--
-- storage.protect_delete() refuses every direct DELETE with 42501 unless the transaction sets
-- storage.allow_delete_query, which is what the Storage API does before it deletes as the caller.
-- It is set here so that the row-level policies, not that trigger, decide each delete below.
begin;
select plan(53);
set local storage.allow_delete_query = 'true';

-- Buckets ----------------------------------------------------------------------------------------

select is((select public from storage.buckets where id = 'equipment-images'), true,
  'equipment-images exists and is public by URL');
select is((select public from storage.buckets where id = 'private-files'), false,
  'private-files exists and is not public');

-- Fixtures ---------------------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000005001', 'member-050@example.com'),
  ('00000000-0000-4000-8000-000000005002', 'outsider-050@example.com');
insert into public.admin_users (user_id) values ('00000000-0000-4000-8000-000000005001');

-- A third bucket, standing for any bucket these admin policies must not reach.
insert into storage.buckets (id, name) values ('zz050-other', 'zz050-other');

-- One object per bucket. Selecting from buckets keeps a missing bucket from aborting the file.
insert into storage.objects (bucket_id, name)
select id, 'zz050/seed' from storage.buckets where id in ('equipment-images', 'private-files');

create temp view seeded as
  select bucket_id, name from storage.objects
   where bucket_id in ('equipment-images', 'private-files') and name like 'zz050/%'
   order by 1, 2;

select results_eq('select bucket_id, name from seeded',
  $$ values ('equipment-images', 'zz050/seed'), ('private-files', 'zz050/seed') $$,
  'there is an object in each bucket to act on');

-- The number of rows a statement touched, as the current role, or the SQLSTATE that stopped it.
create function pg_temp.outcome(statement text) returns text
language plpgsql as $$
declare
  n bigint;
begin
  execute statement;
  get diagnostics n = row_count;
  return n::text;
exception when others then
  return sqlstate;
end $$;

-- Everything a caller without admin rights must be refused.
create function pg_temp.refusals(who text) returns setof text
language plpgsql as $$
declare
  b text;
begin
  foreach b in array array['equipment-images', 'private-files'] loop
    return next is(
      pg_temp.outcome(format(
        'insert into storage.objects (bucket_id, name) values (%L, %L)', b, 'zz050/intruder')),
      '42501', who || ' cannot upload to ' || b);
    return next is(
      (select count(*) from storage.objects where bucket_id = b),
      0::bigint, who || ' sees no objects in ' || b);
    return next is(
      pg_temp.outcome(format(
        'update storage.objects set name = %L where bucket_id = %L', 'zz050/changed', b)),
      '0', who || ' changes nothing in ' || b);
    return next is(
      pg_temp.outcome(format('delete from storage.objects where bucket_id = %L', b)),
      '0', who || ' deletes nothing from ' || b);
    return next is(
      pg_temp.outcome(format('update storage.buckets set public = not public where id = %L', b)),
      '0', who || ' cannot change the bucket ' || b);
    return next is(
      pg_temp.outcome(format('delete from storage.buckets where id = %L', b)),
      '0', who || ' cannot delete the bucket ' || b);
  end loop;
  return next is(
    pg_temp.outcome($q$ insert into storage.buckets (id, name) values ('zz050-new', 'zz050-new') $q$),
    '42501', who || ' cannot create a bucket');
end $$;

-- anon -------------------------------------------------------------------------------------------

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select pg_temp.refusals('anon');
reset role;

-- A signed-in non-admin, with MFA, so that aal2 alone grants nothing ------------------------------

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000005002","role":"authenticated","aal":"aal2"}', true);
select pg_temp.refusals('a non-admin');
reset role;

-- An admin without MFA ---------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000005001","role":"authenticated","aal":"aal1"}', true);
select pg_temp.refusals('an aal1 admin');
reset role;

select results_eq('select bucket_id, name from seeded',
  $$ values ('equipment-images', 'zz050/seed'), ('private-files', 'zz050/seed') $$,
  'the refused callers left both objects as they were');

-- An admin with MFA ------------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000005001","role":"authenticated","aal":"aal2"}', true);

select is(
  pg_temp.outcome(format(
    'insert into storage.objects (bucket_id, name) values (%L, %L)', b, 'zz050/new')),
  '1', 'an aal2 admin can upload to ' || b)
  from unnest(array['equipment-images', 'private-files']) as b;
select is(
  (select count(*) from storage.objects where bucket_id = b and name like 'zz050/%'),
  2::bigint, 'an aal2 admin reads the objects in ' || b)
  from unnest(array['equipment-images', 'private-files']) as b;
select is(
  pg_temp.outcome(format(
    'update storage.objects set name = %L where bucket_id = %L and name = %L',
    'zz050/renamed', b, 'zz050/new')),
  '1', 'an aal2 admin can change an object in ' || b)
  from unnest(array['equipment-images', 'private-files']) as b;
select is(
  pg_temp.outcome(format(
    'delete from storage.objects where bucket_id = %L and name = %L', b, 'zz050/renamed')),
  '1', 'an aal2 admin can delete from ' || b)
  from unnest(array['equipment-images', 'private-files']) as b;

select is(
  pg_temp.outcome(
    $q$ insert into storage.objects (bucket_id, name) values ('zz050-other', 'zz050/new') $q$),
  '42501', 'the admin rights are scoped to these two buckets');
reset role;

select results_eq('select bucket_id, name from seeded',
  $$ values ('equipment-images', 'zz050/seed'), ('private-files', 'zz050/seed') $$,
  'the admin deleted only what was asked');

select * from finish();
rollback;
