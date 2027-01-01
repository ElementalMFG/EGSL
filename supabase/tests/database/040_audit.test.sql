-- Task 3 (T011): every table is audited, by its whole primary key, and nobody writes the log
-- directly. Users: ...4001 is an admin member, ...4002 is not.
begin;
\ir support/sign_in.psql
select plan(23);

-- Coverage, read from the catalog so that a future table cannot be missed -------------------------

-- Enabled, unconditional, AFTER ... FOR EACH ROW triggers with audit_row(), or with audit_changes() on a
-- table of personal data. tgtype bits: 1 row, 2 before, 4 insert, 8 delete, 16 update, 64 instead of.
create temp view audit_triggers as
  select t.tgrelid, t.tgname, t.tgtype, t.tgnargs, t.tgargs
    from pg_trigger t
   where not t.tgisinternal
     and (t.tgfoid = to_regprocedure('public.audit_row()')
          or (t.tgfoid = to_regprocedure('public.audit_changes()')
              and t.tgrelid = to_regclass('public.customers')));

create temp view public_tables as
  select c.oid, c.relname::text collate "C" as name
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition;

-- jobs and email_log are left out on purpose: only functions write them, they change all the time, and
-- each is a log of its own (006 research R13). The same holds for sign_in_events. browser_marks only says
-- which browsers are known, and a line for each sign-in would say nothing that sign_in_events does not.
-- The same holds for admin_sessions. admin_setup holds the hash of a code, which no log may keep; who gave a
-- code is logged with admin_users.
select is_empty(
  $$ select p.name from public_tables p
      where p.name not in ('audit_log', 'jobs', 'email_log', 'sign_in_events', 'browser_marks',
                           'admin_setup', 'admin_sessions')
        and coalesce((select bit_or(t.tgtype::int & 28) from audit_triggers t
                        join pg_trigger g on g.tgrelid = t.tgrelid and g.tgname = t.tgname
                       where t.tgrelid = p.oid and t.tgtype::int & 67 = 1
                         and g.tgenabled in ('O', 'A') and g.tgqual is null
                         and (cardinality(g.tgattr::int2[]) = 0 or p.name = 'admin_apps')), 0) <> 28 $$,
  'every public table except the logs, jobs, marks, set-up codes and sessions audits insert, update and delete'
);

-- admin_apps is no exception, except for last_step: every app code writes it, and sign_in_events has the code.
select results_eq(
  $$ select a.attname::text collate "default" from pg_attribute a
      where a.attrelid = 'public.admin_apps'::regclass and a.attnum > 0 and not a.attisdropped
        and not exists (select 1 from pg_trigger g join audit_triggers t on t.tgrelid = g.tgrelid and t.tgname = g.tgname
                         where g.tgrelid = a.attrelid and a.attnum = any (g.tgattr::int2[]))
      order by 1 $$,
  $$ values ('added_at'), ('last_step') $$,
  'the audit of admin_apps leaves out only when the app was added and its last code'
);

select set_eq(
  $$ select p.name from public_tables p join audit_triggers t on t.tgrelid = p.oid
      where p.name in ('equipment_categories', 'equipment', 'equipment_units', 'kits', 'kit_items') $$,
  array['equipment_categories', 'equipment', 'equipment_units', 'kits', 'kit_items'],
  'the five catalog tables have an audit_row trigger'
);

select is_empty(
  $$ select p.name, t.tgname::text, k.args, k.pk
       from audit_triggers t
       join public_tables p on p.oid = t.tgrelid
       cross join lateral (
         select (string_to_array(encode(t.tgargs, 'escape'), '\000'))[1:t.tgnargs] as args,
                (select array_agg(a.attname::text order by u.position)
                   from pg_index i
                   cross join lateral unnest(i.indkey::int2[]) with ordinality as u(attnum, position)
                   join pg_attribute a on a.attrelid = i.indrelid and a.attnum = u.attnum
                  where i.indrelid = t.tgrelid and i.indisprimary
                    and u.position <= i.indnkeyatts) as pk
       ) k
      where k.args is distinct from k.pk $$,
  'every audit trigger is given exactly the primary-key columns, in order'
);

-- Nobody writes audit_log directly ----------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000004001', 'member-040@example.com'),
  ('00000000-0000-4000-8000-000000004002', 'outsider-040@example.com');
select tests.make_admin('00000000-0000-4000-8000-000000004001');

create temp table log_writes (n int, verb text, statement text);
insert into log_writes values
  (1, 'insert', $$ insert into public.audit_log (table_name, record_id, action)
                   values ('zz040', 'x', 'insert') $$),
  (2, 'update', $$ update public.audit_log set actor = null $$),
  (3, 'delete', $$ delete from public.audit_log $$);
grant select on log_writes to anon, authenticated, service_role;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok(statement, '42501', null, format('anon cannot %s audit_log', verb))
  from log_writes order by n;
reset role;

select tests.as_admin('00000000-0000-4000-8000-000000004001');
select throws_ok(statement, '42501', null,
    format('authenticated cannot %s audit_log, even as an admin', verb))
  from log_writes order by n;
reset role;

set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select throws_ok(statement, '42501', null, format('service_role cannot %s audit_log', verb))
  from log_writes order by n;
reset role;

-- One audit row per write on equipment ------------------------------------------------------------

insert into public.equipment_categories (id, slug, name)
values ('00000000-0000-4000-8000-0000000040c1', 'zz040-cat', 'Cat');

-- Rows logged for the admin after the fixtures: the actor filter ignores every other writer.
create temp view admin_log as
  select * from public.audit_log where actor = '00000000-0000-4000-8000-000000004001';
grant select on admin_log to authenticated;
create temp table states (step text primary key, row_state jsonb);
grant select, insert on states to authenticated;

select tests.as_admin('00000000-0000-4000-8000-000000004001');

insert into public.equipment
  (id, import_key, category_id, name, tracking, pool_quantity, booking_mode, status)
values ('00000000-0000-4000-8000-0000000040e1', 'zz040-item', '00000000-0000-4000-8000-0000000040c1',
        'Before', 'pooled', 3, 'self_serve', 'active');
insert into states select 'inserted', to_jsonb(e) from public.equipment e
  where e.id = '00000000-0000-4000-8000-0000000040e1';

reset role;
select results_eq(
  $$ select table_name, record_id, action from public.audit_log
      where actor = '00000000-0000-4000-8000-000000004001' order by id $$,
  $$ values ('equipment', '00000000-0000-4000-8000-0000000040e1', 'insert') $$,
  'inserting equipment writes exactly one audit_log row with the admin as actor'
);
set local role authenticated;

update public.equipment set name = 'After' where id = '00000000-0000-4000-8000-0000000040e1';
insert into states select 'updated', to_jsonb(e) from public.equipment e
  where e.id = '00000000-0000-4000-8000-0000000040e1';

reset role;
select results_eq(
  $$ select table_name, record_id, action from public.audit_log
      where actor = '00000000-0000-4000-8000-000000004001' order by id $$,
  $$ values ('equipment', '00000000-0000-4000-8000-0000000040e1', 'insert'),
            ('equipment', '00000000-0000-4000-8000-0000000040e1', 'update') $$,
  'updating equipment writes exactly one more row'
);
set local role authenticated;

delete from public.equipment where id = '00000000-0000-4000-8000-0000000040e1';

reset role;
select results_eq(
  $$ select table_name, record_id, action from public.audit_log
      where actor = '00000000-0000-4000-8000-000000004001' order by id $$,
  $$ values ('equipment', '00000000-0000-4000-8000-0000000040e1', 'insert'),
            ('equipment', '00000000-0000-4000-8000-0000000040e1', 'update'),
            ('equipment', '00000000-0000-4000-8000-0000000040e1', 'delete') $$,
  'deleting equipment writes exactly one more row'
);

select results_eq(
  $$ select old_row, new_row from admin_log where action = 'insert' and table_name = 'equipment' $$,
  $$ select null::jsonb, row_state from states where step = 'inserted' $$,
  'the insert stores no old row and the new row'
);
select results_eq(
  $$ select old_row, new_row from admin_log where action = 'update' and table_name = 'equipment' $$,
  $$ select (select row_state from states where step = 'inserted'),
            (select row_state from states where step = 'updated') $$,
  'the update stores the old and new rows'
);
select results_eq(
  $$ select old_row, new_row from admin_log where action = 'delete' and table_name = 'equipment' $$,
  $$ select row_state, null::jsonb from states where step = 'updated' $$,
  'the delete stores the old row and no new row'
);
select is(
  (select new_row ->> 'name' from admin_log where action = 'update' and table_name = 'equipment'),
  'After', 'the stored new row carries the changed value'
);

-- Composite key: kit_items ------------------------------------------------------------------------

insert into public.equipment
  (id, import_key, category_id, name, tracking, pool_quantity, booking_mode, status)
values ('00000000-0000-4000-8000-0000000040e2', 'zz040-part', '00000000-0000-4000-8000-0000000040c1',
        'Part', 'pooled', 3, 'self_serve', 'active');
insert into public.kits (id, import_key, name, booking_mode, status)
values ('00000000-0000-4000-8000-0000000040b1', 'zz040-kit', 'Kit', 'self_serve', 'active');

select tests.as_admin('00000000-0000-4000-8000-000000004001');
insert into public.kit_items (kit_id, equipment_id, quantity)
values ('00000000-0000-4000-8000-0000000040b1', '00000000-0000-4000-8000-0000000040e2', 1);
update public.kit_items set quantity = 2 where kit_id = '00000000-0000-4000-8000-0000000040b1';
delete from public.kit_items where kit_id = '00000000-0000-4000-8000-0000000040b1';
reset role;

select results_eq(
  $$ select action, record_id, old_row ->> 'quantity', new_row ->> 'quantity'
       from admin_log where table_name = 'kit_items' order by id $$,
  $$ select v.action,
            '00000000-0000-4000-8000-0000000040b1:00000000-0000-4000-8000-0000000040e2',
            v.old_quantity, v.new_quantity
       from (values (1, 'insert', null, '1'), (2, 'update', '1', '2'), (3, 'delete', '2', null))
            as v(n, action, old_quantity, new_quantity)
      order by v.n $$,
  'kit_items changes are recorded as <kit_id>:<equipment_id>'
);

-- Only admins read the log ------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000004002","role":"authenticated","aal":"aal2"}', true);
select is_empty('select 1 from public.audit_log', 'a non-admin reads no audit_log rows');

select tests.as_admin('00000000-0000-4000-8000-000000004001');
select isnt_empty(
  $$ select 1 from public.audit_log
      where record_id = '00000000-0000-4000-8000-0000000040e1' $$,
  'an admin reads the catalog audit rows'
);
reset role;

select * from finish();
rollback;
