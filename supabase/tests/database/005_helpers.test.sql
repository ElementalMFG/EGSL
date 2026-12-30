-- Task 2 (T005, T006): btree_gist, the updated_at/updated_by triggers, audit_row() and audit_log.
-- Scratch tables live only inside this transaction.
begin;
select plan(39);

-- Extension ------------------------------------------------------------------------------------

select is(
  (select n.nspname::text from pg_extension e join pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'btree_gist'),
  'extensions',
  'btree_gist is installed in schema extensions'
);

-- Objects --------------------------------------------------------------------------------------

select has_function('public', 'set_updated_at', array[]::text[], 'set_updated_at() exists');
select has_function('public', 'set_updated_by', array[]::text[], 'set_updated_by() exists');
select has_function('public', 'audit_row', array[]::text[], 'audit_row() exists');
select has_table('public', 'audit_log', 'audit_log exists');

select columns_are(
  'public', 'audit_log',
  array['id', 'at', 'actor', 'table_name', 'record_id', 'action', 'old_row', 'new_row'],
  'audit_log has the data-model columns'
);

-- set_updated_at (the table has no updated_by column: the function must not need one) -----------

create table public.zz_touch_at (id int primary key, note text, updated_at timestamptz);
create trigger touch_at before update on public.zz_touch_at
  for each row execute function public.set_updated_at();

insert into public.zz_touch_at values (1, 'a', '2000-01-01T00:00:00Z');
update public.zz_touch_at set note = 'b' where id = 1;

select is(
  (select updated_at from public.zz_touch_at where id = 1),
  now(),
  'set_updated_at sets updated_at = now() on update'
);

-- set_updated_by -------------------------------------------------------------------------------

create table public.zz_touch_by (id int primary key, note text, updated_by uuid);
create trigger touch_by before update on public.zz_touch_by
  for each row execute function public.set_updated_by();

insert into public.zz_touch_by values (1, 'a', null);
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000051","role":"authenticated"}', true);
update public.zz_touch_by set note = 'b' where id = 1;

select is(
  (select updated_by from public.zz_touch_by where id = 1),
  '00000000-0000-4000-8000-000000000051'::uuid,
  'set_updated_by sets updated_by to the JWT sub'
);

select set_config('request.jwt.claims', '', true);
update public.zz_touch_by set note = 'c' where id = 1;

select is(
  (select updated_by from public.zz_touch_by where id = 1),
  null::uuid,
  'set_updated_by sets updated_by to null when there is no JWT (service role, seed)'
);

-- audit_row: definition ------------------------------------------------------------------------

select is(
  (select prosecdef from pg_proc where oid = to_regprocedure('public.audit_row()')),
  true,
  'audit_row is security definer'
);

select ok(
  (select 'search_path=""' = any (proconfig) from pg_proc
    where oid = to_regprocedure('public.audit_row()')),
  'audit_row has search_path=""'
);

-- audit_row: behaviour, two-column key, written by a role with no insert grant on audit_log ----

create table public.zz_pair (left_key text, right_key text, note text,
  primary key (left_key, right_key));
grant select, insert, update, delete on public.zz_pair to authenticated;
create trigger audit after insert or update or delete on public.zz_pair
  for each row execute function public.audit_row('left_key', 'right_key');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000052","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.zz_pair values ('a', 'b', 'first') $$,
  'an authenticated write to an audited table succeeds'
);
update public.zz_pair set note = 'second';
delete from public.zz_pair;

reset role;

select results_eq(
  $$ select action, record_id, actor from public.audit_log
      where table_name = 'zz_pair' order by id $$,
  $$ values
      ('insert', 'a:b', '00000000-0000-4000-8000-000000000052'::uuid),
      ('update', 'a:b', '00000000-0000-4000-8000-000000000052'::uuid),
      ('delete', 'a:b', '00000000-0000-4000-8000-000000000052'::uuid) $$,
  'audit_row records each action, the key as a:b and the actor from the JWT'
);

select results_eq(
  $$ select action, old_row ->> 'note', new_row ->> 'note' from public.audit_log
      where table_name = 'zz_pair' order by id $$,
  $$ values
      ('insert', null::text, 'first'),
      ('update', 'first', 'second'),
      ('delete', 'second', null::text) $$,
  'audit_row stores the old and new rows'
);

select is(
  (select count(*) from public.audit_log
    where table_name = 'zz_pair'
      and ((action = 'insert' and old_row is not null)
        or (action = 'delete' and new_row is not null))),
  0::bigint,
  'old_row is SQL null on insert and new_row is SQL null on delete'
);

select set_config('request.jwt.claims', '', true);
insert into public.zz_pair values ('c', 'd', 'seeded');

select results_eq(
  $$ select actor, at from public.audit_log
      where table_name = 'zz_pair' and record_id = 'c:d' $$,
  $$ values (null::uuid, now()) $$,
  'without a JWT the actor is null, and at defaults to now()'
);

select throws_ok(
  $$ insert into public.audit_log (table_name, record_id, action)
     values ('zz_pair', 'x', 'truncate') $$,
  '23514',
  null,
  'audit_log.action only allows insert, update and delete'
);

-- audit_log grants -----------------------------------------------------------------------------

select ok(
  not has_table_privilege(r.role_name, 'public.audit_log', p.privilege),
  format('%s has no %s on audit_log', r.role_name, p.privilege)
)
from unnest(array['anon', 'authenticated', 'service_role']) with ordinality as r(role_name, i),
     unnest(array['insert', 'update', 'delete', 'truncate']) with ordinality as p(privilege, j)
order by r.i, p.j;

select results_eq(
  $$ select a.grantee::regrole::text, a.privilege_type
       from pg_class c, aclexplode(c.relacl) a
      where c.oid = 'public.audit_log'::regclass
        and a.grantee in (0, 'anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole)
      order by 1, 2 $$,
  $$ values ('authenticated', 'SELECT'), ('service_role', 'SELECT') $$,
  'the only API-role grants on audit_log are select for authenticated and service_role'
);

-- Trigger functions cannot be called directly ---------------------------------------------------

select ok(
  not has_function_privilege(r.role_name, f.signature, 'execute'),
  format('%s cannot execute %s', r.role_name, f.signature)
)
from unnest(array['anon', 'authenticated', 'service_role']) with ordinality as r(role_name, i),
     unnest(array['public.set_updated_at()', 'public.set_updated_by()', 'public.audit_row()'])
       with ordinality as f(signature, j)
order by r.i, f.j;

select * from finish();
rollback;
