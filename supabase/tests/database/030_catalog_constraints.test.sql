-- Task 3 (T008, T010): catalog columns, constraints, the serialized-only rule and access rules.
-- Every row used here is created here (zz030 keys), so seed data does not matter.
-- Users: ...3001 is an admin member, ...3002 is not.
begin;
select plan(195);

-- Shape ------------------------------------------------------------------------------------------

select has_table('public', t, t || ' exists')
  from unnest(array['equipment_categories', 'equipment', 'equipment_units', 'kits', 'kit_items']) as t;

select columns_are('public', 'equipment_categories',
  array['id', 'slug', 'name', 'sort_order', 'active'],
  'equipment_categories has the data-model columns');
select columns_are('public', 'equipment',
  array['id', 'import_key', 'category_id', 'name', 'description', 'tracking', 'pool_quantity',
        'booking_mode', 'price_cents', 'price_period', 'needs_photo', 'status', 'created_at',
        'updated_at'],
  'equipment has the data-model columns');
select columns_are('public', 'equipment_units',
  array['id', 'equipment_id', 'label', 'status', 'notes'],
  'equipment_units has the data-model columns');
select columns_are('public', 'kits',
  array['id', 'import_key', 'name', 'description', 'booking_mode', 'price_cents', 'price_period',
        'status'],
  'kits has the data-model columns');
select columns_are('public', 'kit_items',
  array['kit_id', 'equipment_id', 'quantity'],
  'kit_items has the data-model columns');

select col_type_is('public', 'equipment', 'price_cents', 'bigint', 'equipment.price_cents is bigint');
select col_type_is('public', 'kits', 'price_cents', 'bigint', 'kits.price_cents is bigint');
select col_type_is('public', 'equipment', 'created_at', 'timestamp with time zone',
  'equipment.created_at is timestamptz');
select col_type_is('public', 'equipment', 'updated_at', 'timestamp with time zone',
  'equipment.updated_at is timestamptz');

select col_is_pk('public', t, 'id', t || ' is keyed on id')
  from unnest(array['equipment_categories', 'equipment', 'equipment_units', 'kits']) as t;
select col_is_pk('public', 'kit_items', array['kit_id', 'equipment_id'],
  'kit_items is keyed on (kit_id, equipment_id)');

select fk_ok('public', 'equipment', 'category_id', 'public', 'equipment_categories', 'id');
select fk_ok('public', 'equipment_units', 'equipment_id', 'public', 'equipment', 'id');
select fk_ok('public', 'kit_items', 'kit_id', 'public', 'kits', 'id');
select fk_ok('public', 'kit_items', 'equipment_id', 'public', 'equipment', 'id');

-- Fixtures ---------------------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000003001', 'member-030@example.com'),
  ('00000000-0000-4000-8000-000000003002', 'outsider-030@example.com');
insert into public.admin_users (user_id) values ('00000000-0000-4000-8000-000000003001');

-- Categories: c1 active, c2 inactive, c3 active with no equipment.
insert into public.equipment_categories (id, slug, name, active) values
  ('00000000-0000-4000-8000-0000000030c1', 'zz030-cat', 'Cat', true),
  ('00000000-0000-4000-8000-0000000030c2', 'zz030-cat-off', 'Cat off', false),
  ('00000000-0000-4000-8000-0000000030c3', 'zz030-cat-spare', 'Cat spare', true);

-- Equipment: e1 serialized with a unit, e2 pooled, e3 retired, e4 serialized with nothing attached.
insert into public.equipment
  (id, import_key, category_id, name, tracking, pool_quantity, booking_mode, status)
values
  ('00000000-0000-4000-8000-0000000030e1', 'zz030-serial', '00000000-0000-4000-8000-0000000030c1',
   'Serial', 'serialized', null, 'self_serve', 'active'),
  ('00000000-0000-4000-8000-0000000030e2', 'zz030-pool', '00000000-0000-4000-8000-0000000030c1',
   'Pool', 'pooled', 4, 'self_serve', 'active'),
  ('00000000-0000-4000-8000-0000000030e3', 'zz030-retired', '00000000-0000-4000-8000-0000000030c1',
   'Retired', 'serialized', null, 'quote_only', 'retired'),
  ('00000000-0000-4000-8000-0000000030e4', 'zz030-spare', '00000000-0000-4000-8000-0000000030c1',
   'Spare', 'serialized', null, 'self_serve', 'active');

insert into public.equipment_units (id, equipment_id, label, status) values
  ('00000000-0000-4000-8000-0000000030a1', '00000000-0000-4000-8000-0000000030e1',
   'ZZ030-SERIAL-01', 'available');

-- Kits: k1 active, k2 retired, k3 active with no items.
insert into public.kits (id, import_key, name, booking_mode, status) values
  ('00000000-0000-4000-8000-0000000030b1', 'zz030-kit', 'Kit', 'self_serve', 'active'),
  ('00000000-0000-4000-8000-0000000030b2', 'zz030-kit-retired', 'Kit retired', 'quote_only', 'retired'),
  ('00000000-0000-4000-8000-0000000030b3', 'zz030-kit-spare', 'Kit spare', 'self_serve', 'active');

insert into public.kit_items (kit_id, equipment_id, quantity) values
  ('00000000-0000-4000-8000-0000000030b1', '00000000-0000-4000-8000-0000000030e2', 2),
  ('00000000-0000-4000-8000-0000000030b2', '00000000-0000-4000-8000-0000000030e2', 1);

-- Defaults ---------------------------------------------------------------------------------------

select results_eq(
  $$ select sort_order, active from public.equipment_categories where slug = 'zz030-cat-spare' $$,
  $$ values (0, true) $$,
  'category sort_order defaults to 0');
insert into public.equipment_categories (slug, name) values ('zz030-defaults-2', 'Defaults');
select results_eq(
  $$ select id is not null, sort_order, active from public.equipment_categories
      where slug = 'zz030-defaults-2' $$,
  $$ values (true, 0, true) $$,
  'category id, sort_order and active have defaults');
select results_eq(
  $$ select needs_photo, created_at = now(), updated_at = now() from public.equipment
      where import_key = 'zz030-serial' $$,
  $$ values (true, true, true) $$,
  'equipment needs_photo, created_at and updated_at have defaults');

-- Constraints ------------------------------------------------------------------------------------
-- Each rejected statement breaks exactly one rule.

-- Builds a one-row insert from valid values with the given columns replaced; omitted ids come from
-- the column default.
create function pg_temp.ins(tbl text, base jsonb, changes jsonb) returns text
language sql as $f$
  select format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, %L)',
                tbl, string_agg(quote_ident(k), ', '), string_agg(quote_ident(k), ', '), tbl,
                base || changes)
    from jsonb_object_keys(base || changes) as k
$f$;

create function pg_temp.equipment_ins(changes jsonb) returns text
language sql as $f$
  select pg_temp.ins('equipment',
    '{"import_key":"zz030-new","category_id":"00000000-0000-4000-8000-0000000030c1","name":"New",
      "tracking":"serialized","booking_mode":"self_serve","status":"active"}', changes)
$f$;

create function pg_temp.kit_ins(changes jsonb) returns text
language sql as $f$
  select pg_temp.ins('kits',
    '{"import_key":"zz030-kit-new","name":"New","booking_mode":"self_serve","status":"active"}',
    changes)
$f$;

-- Categories
select throws_ok(
  pg_temp.ins('equipment_categories', '{"name":"Bad"}', jsonb_build_object('slug', s)),
  '23514', null, format('category slug %L is rejected', s))
  from unnest(array['ZZ030-Upper', 'zz030 space', 'zz030_underscore', '-zz030', 'zz030-',
                    'zz030--double', '']) as s;
select throws_ok(
  $$ insert into public.equipment_categories (slug, name) values ('zz030-cat', 'Dup') $$,
  '23505', null, 'a duplicate category slug is rejected');
select throws_ok(
  $$ insert into public.equipment_categories (name) values ('No slug') $$,
  '23502', null, 'a category needs a slug');
select throws_ok(
  $$ insert into public.equipment_categories (slug) values ('zz030-noname') $$,
  '23502', null, 'a category needs a name');

-- Equipment
select lives_ok(
  pg_temp.equipment_ins('{"import_key":"zz030-ok-2","price_cents":0,"price_period":"day"}'),
  'a valid item with price 0 per day is accepted');
select lives_ok(
  pg_temp.equipment_ins('{"import_key":"zz030-ok-pool","tracking":"pooled","pool_quantity":0}'),
  'a pooled item with quantity 0 is accepted');
select throws_ok(
  pg_temp.equipment_ins(jsonb_build_object('import_key', s)),
  '23514', null, format('equipment import_key %L is rejected', s))
  from unnest(array['ZZ030-Upper', 'zz030 space', 'zz030-', '']) as s;
select throws_ok(pg_temp.equipment_ins('{"import_key":"zz030-serial"}'),
  '23505', null, 'a duplicate equipment import_key is rejected');
select throws_ok(pg_temp.equipment_ins('{"tracking":"counted"}'),
  '23514', null, 'an unknown tracking value is rejected');
select throws_ok(pg_temp.equipment_ins('{"booking_mode":"instant"}'),
  '23514', null, 'an unknown equipment booking_mode is rejected');
select throws_ok(pg_temp.equipment_ins('{"status":"draft"}'),
  '23514', null, 'an unknown equipment status is rejected');
select throws_ok(pg_temp.equipment_ins('{"price_cents":-1,"price_period":"day"}'),
  '23514', null, 'equipment price_cents -1 is rejected');
select throws_ok(pg_temp.equipment_ins('{"price_cents":100,"price_period":"week"}'),
  '23514', null, 'equipment price_period week is rejected');
select throws_ok(pg_temp.equipment_ins('{"price_cents":100}'),
  '23514', null, 'an equipment price without a period is rejected');
select throws_ok(pg_temp.equipment_ins('{"tracking":"pooled"}'),
  '23514', null, 'a pooled item without a quantity is rejected');
select throws_ok(pg_temp.equipment_ins('{"tracking":"pooled","pool_quantity":-1}'),
  '23514', null, 'a pooled item with quantity -1 is rejected');
select throws_ok(pg_temp.equipment_ins('{"pool_quantity":1}'),
  '23514', null, 'a serialized item with a quantity is rejected');
select throws_ok(
  pg_temp.equipment_ins(jsonb_build_object(c, null)),
  '23502', null, format('equipment.%s cannot be null', c))
  from unnest(array['import_key', 'category_id', 'name', 'tracking', 'booking_mode', 'status']) as c;
select throws_ok(
  pg_temp.equipment_ins('{"category_id":"00000000-0000-4000-8000-0000000030ff"}'),
  '23503', null, 'equipment needs an existing category');

update public.equipment set updated_at = '2000-01-01T00:00:00Z'
 where id = '00000000-0000-4000-8000-0000000030e4';
select is(
  (select updated_at from public.equipment where id = '00000000-0000-4000-8000-0000000030e4'),
  now(), 'updating equipment sets updated_at');

-- Units
select throws_ok(
  $$ insert into public.equipment_units (equipment_id, label, status)
     values ('00000000-0000-4000-8000-0000000030e1', 'ZZ030-SERIAL-02', 'lost') $$,
  '23514', null, 'an unknown unit status is rejected');
select throws_ok(
  $$ insert into public.equipment_units (equipment_id, label, status)
     values ('00000000-0000-4000-8000-0000000030e1', 'ZZ030-SERIAL-01', 'available') $$,
  '23505', null, 'a duplicate unit label on one item is rejected');
select lives_ok(
  $$ insert into public.equipment_units (equipment_id, label, status)
     values ('00000000-0000-4000-8000-0000000030e3', 'ZZ030-SERIAL-01', 'repair') $$,
  'the same label on another item is accepted');
select throws_ok(
  pg_temp.ins('equipment_units',
    '{"equipment_id":"00000000-0000-4000-8000-0000000030e1","label":"ZZ030-NULL",
      "status":"available"}', jsonb_build_object(c, null)),
  '23502', null, format('equipment_units.%s cannot be null', c))
  from unnest(array['equipment_id', 'label', 'status']) as c;

-- Only serialized items have units
select throws_ok(
  $$ insert into public.equipment_units (equipment_id, label, status)
     values ('00000000-0000-4000-8000-0000000030e2', 'ZZ030-POOL-01', 'available') $$,
  '23514', null, 'a unit for a pooled item is refused');
select throws_ok(
  $$ update public.equipment_units set equipment_id = '00000000-0000-4000-8000-0000000030e2'
      where id = '00000000-0000-4000-8000-0000000030a1' $$,
  '23514', null, 'moving a unit to a pooled item is refused');
select throws_ok(
  $$ update public.equipment set tracking = 'pooled', pool_quantity = 1
      where id = '00000000-0000-4000-8000-0000000030e1' $$,
  '23514', null, 'switching an item with units to pooled is refused');
select lives_ok(
  $$ update public.equipment set name = 'Serial renamed'
      where id = '00000000-0000-4000-8000-0000000030e1' $$,
  'an item with units can still be edited');
select lives_ok(
  $$ update public.equipment set tracking = 'pooled', pool_quantity = 1
      where import_key = 'zz030-ok-2' $$,
  'an item without units can be switched to pooled');
select throws_ok(
  $$ delete from public.equipment where id = '00000000-0000-4000-8000-0000000030e1' $$,
  '23503', null, 'deleting an item with units is refused');
select is(
  (select confdeltype::text from pg_constraint
    where conrelid = to_regclass('public.equipment_units') and contype = 'f'
      and confrelid = to_regclass('public.equipment')),
  'r', 'equipment_units.equipment_id is on delete restrict');

-- Kits
select lives_ok(
  pg_temp.kit_ins('{"import_key":"zz030-kit-ok-2","price_cents":0,"price_period":"day"}'),
  'a valid kit with price 0 per day is accepted');
select throws_ok(
  pg_temp.kit_ins(jsonb_build_object('import_key', s)),
  '23514', null, format('kit import_key %L is rejected', s))
  from unnest(array['ZZ030-Upper', 'zz030 space', 'zz030-', '']) as s;
select throws_ok(pg_temp.kit_ins('{"import_key":"zz030-kit"}'),
  '23505', null, 'a duplicate kit import_key is rejected');
select throws_ok(pg_temp.kit_ins('{"booking_mode":"instant"}'),
  '23514', null, 'an unknown kit booking_mode is rejected');
select throws_ok(pg_temp.kit_ins('{"status":"draft"}'),
  '23514', null, 'an unknown kit status is rejected');
select throws_ok(pg_temp.kit_ins('{"price_cents":-1,"price_period":"day"}'),
  '23514', null, 'kit price_cents -1 is rejected');
select throws_ok(pg_temp.kit_ins('{"price_cents":100,"price_period":"week"}'),
  '23514', null, 'kit price_period week is rejected');
select throws_ok(pg_temp.kit_ins('{"price_cents":100}'),
  '23514', null, 'a kit price without a period is rejected');
select throws_ok(
  pg_temp.kit_ins(jsonb_build_object(c, null)),
  '23502', null, format('kits.%s cannot be null', c))
  from unnest(array['import_key', 'name', 'booking_mode', 'status']) as c;

-- Kit items
select throws_ok(
  format($$ insert into public.kit_items (kit_id, equipment_id, quantity)
            values ('00000000-0000-4000-8000-0000000030b1',
                    '00000000-0000-4000-8000-0000000030e1', %s) $$, q),
  '23514', null, format('kit_items.quantity %s is rejected', q))
  from unnest(array[0, -1]) as q;
select throws_ok(
  $$ insert into public.kit_items (kit_id, equipment_id)
     values ('00000000-0000-4000-8000-0000000030b1', '00000000-0000-4000-8000-0000000030e1') $$,
  '23502', null, 'kit_items.quantity is required');
select throws_ok(
  $$ insert into public.kit_items (kit_id, equipment_id, quantity)
     values ('00000000-0000-4000-8000-0000000030b1',
             '00000000-0000-4000-8000-0000000030e2', 1) $$,
  '23505', null, 'an item appears once per kit');

-- Grants -----------------------------------------------------------------------------------------

select ok(
  not has_table_privilege(r, 'public.' || t, 'truncate'),
  format('%s has no truncate on %s', r, t))
  from unnest(array['anon', 'authenticated', 'service_role']) as r,
       unnest(array['equipment_categories', 'equipment', 'equipment_units', 'kits', 'kit_items']) as t;

-- anon select on equipment_units may or may not be granted: RLS returns it no rows either way.
select results_eq(
  format($$ select a.grantee::regrole::text collate "default", a.privilege_type::text collate "default"
              from pg_class c, aclexplode(c.relacl) a
             where c.oid = 'public.%1$I'::regclass
               and a.grantee in (0, 'anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole)
               and not (%1$L = 'equipment_units' and a.grantee = 'anon'::regrole
                        and a.privilege_type = 'SELECT')
             order by a.grantee::regrole::text collate "C", a.privilege_type::text collate "C" $$, t),
  format($$ select g collate "default", p collate "default" from (values
              ('anon', 'SELECT'),
              ('authenticated', 'DELETE'), ('authenticated', 'INSERT'),
              ('authenticated', 'SELECT'), ('authenticated', 'UPDATE'),
              ('service_role', 'SELECT')) as v(g, p)
             where not (%L = 'equipment_units' and g = 'anon')
             order by g collate "C", p collate "C" $$, t),
  format('API-role grants on %s are exactly those listed', t))
  from unnest(array['equipment_categories', 'equipment', 'equipment_units', 'kits', 'kit_items']) as t;

-- Row-level security: reads ----------------------------------------------------------------------

-- What the current role sees of the fixtures. A refused select counts as nothing seen.
create function pg_temp.seen(query text) returns text[]
language plpgsql as $f$
declare result text[];
begin
  execute format('select coalesce(array_agg(v order by v), ''{}'') from (%s) as q(v)', query)
    into result;
  return result;
exception when insufficient_privilege then
  return '{}';
end $f$;

create temp table reads (n int, what text, query text, public_sees text[], admin_sees text[]);
insert into reads values
  (1, 'categories',
   $$ select slug from public.equipment_categories where slug in
        ('zz030-cat', 'zz030-cat-off', 'zz030-cat-spare') $$,
   '{zz030-cat,zz030-cat-spare}', '{zz030-cat,zz030-cat-off,zz030-cat-spare}'),
  (2, 'equipment',
   $$ select import_key from public.equipment where import_key in
        ('zz030-serial', 'zz030-pool', 'zz030-retired', 'zz030-spare') $$,
   '{zz030-pool,zz030-serial,zz030-spare}',
   '{zz030-pool,zz030-retired,zz030-serial,zz030-spare}'),
  (3, 'kits',
   $$ select import_key from public.kits where import_key in
        ('zz030-kit', 'zz030-kit-retired', 'zz030-kit-spare') $$,
   '{zz030-kit,zz030-kit-spare}', '{zz030-kit,zz030-kit-retired,zz030-kit-spare}'),
  (4, 'kit_items',
   $$ select right(kit_id::text, 2) from public.kit_items where kit_id in
        ('00000000-0000-4000-8000-0000000030b1', '00000000-0000-4000-8000-0000000030b2') $$,
   '{b1}', '{b1,b2}'),
  (5, 'equipment_units',
   $$ select id::text from public.equipment_units
       where id = '00000000-0000-4000-8000-0000000030a1' $$,
   '{}', '{00000000-0000-4000-8000-0000000030a1}');
grant select on reads to anon, authenticated;

-- Row-level security: writes ---------------------------------------------------------------------

-- 'refused' means 42501 or zero rows affected.
create function pg_temp.outcome(statement text) returns text
language plpgsql as $f$
declare n bigint;
begin
  execute statement;
  get diagnostics n = row_count;
  return case when n = 0 then 'refused' else format('wrote %s', n) end;
exception
  when insufficient_privilege then return 'refused';
  when others then return format('error %s: %s', sqlstate, sqlerrm);
end $f$;

-- Every statement is valid and hits one row when an admin runs it (proven at the end).
create temp table writes (n int, what text, statement text);
insert into writes values
  (1, 'insert a category',
   $$ insert into public.equipment_categories (slug, name) values ('zz030-w-cat', 'W') $$),
  (2, 'insert equipment',
   $$ insert into public.equipment (import_key, category_id, name, tracking, booking_mode, status)
      values ('zz030-w-item', '00000000-0000-4000-8000-0000000030c1', 'W', 'serialized',
              'self_serve', 'active') $$),
  (3, 'insert a unit',
   $$ insert into public.equipment_units (equipment_id, label, status)
      values ('00000000-0000-4000-8000-0000000030e1', 'ZZ030-W-01', 'available') $$),
  (4, 'insert a kit',
   $$ insert into public.kits (import_key, name, booking_mode, status)
      values ('zz030-w-kit', 'W', 'self_serve', 'active') $$),
  (5, 'insert a kit item',
   $$ insert into public.kit_items (kit_id, equipment_id, quantity)
      values ('00000000-0000-4000-8000-0000000030b1',
              '00000000-0000-4000-8000-0000000030e1', 1) $$),
  (6, 'update a category',
   $$ update public.equipment_categories set name = 'changed'
       where id = '00000000-0000-4000-8000-0000000030c1' $$),
  (7, 'update equipment',
   $$ update public.equipment set name = 'changed'
       where id = '00000000-0000-4000-8000-0000000030e1' $$),
  (8, 'update a unit',
   $$ update public.equipment_units set notes = 'changed'
       where id = '00000000-0000-4000-8000-0000000030a1' $$),
  (9, 'update a kit',
   $$ update public.kits set name = 'changed'
       where id = '00000000-0000-4000-8000-0000000030b1' $$),
  (10, 'update a kit item',
   $$ update public.kit_items set quantity = 9
       where kit_id = '00000000-0000-4000-8000-0000000030b1'
         and equipment_id = '00000000-0000-4000-8000-0000000030e2' $$),
  (11, 'delete a kit item',
   $$ delete from public.kit_items
       where kit_id = '00000000-0000-4000-8000-0000000030b1'
         and equipment_id = '00000000-0000-4000-8000-0000000030e2' $$),
  (12, 'delete a unit',
   $$ delete from public.equipment_units where id = '00000000-0000-4000-8000-0000000030a1' $$),
  (13, 'delete a kit',
   $$ delete from public.kits where id = '00000000-0000-4000-8000-0000000030b3' $$),
  (14, 'delete equipment',
   $$ delete from public.equipment where id = '00000000-0000-4000-8000-0000000030e4' $$),
  (15, 'delete a category',
   $$ delete from public.equipment_categories
       where id = '00000000-0000-4000-8000-0000000030c3' $$);
grant select on writes to anon, authenticated;

create function pg_temp.snapshot() returns jsonb
language sql as $f$
  select jsonb_build_object(
    'categories', (select jsonb_agg(to_jsonb(t) order by t.slug)
                     from public.equipment_categories t where t.slug like 'zz030-%'),
    'equipment', (select jsonb_agg(to_jsonb(t) order by t.import_key)
                    from public.equipment t where t.import_key like 'zz030-%'),
    'units', (select jsonb_agg(to_jsonb(t) order by t.equipment_id, t.label)
                from public.equipment_units t where t.label like 'ZZ030-%'),
    'kits', (select jsonb_agg(to_jsonb(t) order by t.import_key)
               from public.kits t where t.import_key like 'zz030-%'),
    'kit_items', (select jsonb_agg(to_jsonb(t) order by t.kit_id, t.equipment_id)
                    from public.kit_items t where t.kit_id::text like '%-0000000030b_'))
$f$;

create temp table before_writes as select pg_temp.snapshot() as state;

-- anon
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(pg_temp.seen(query), public_sees, 'anon reads the public rows of ' || what)
  from reads order by n;
select is(pg_temp.outcome(statement), 'refused', 'anon cannot ' || what)
  from writes order by n;
reset role;
select is(pg_temp.snapshot(), (select state from before_writes), 'anon changed nothing');

-- signed in with MFA, not a member
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000003002","role":"authenticated","aal":"aal2"}', true);
select is(pg_temp.seen(query), public_sees, 'a non-admin reads the public rows of ' || what)
  from reads order by n;
select is(pg_temp.outcome(statement), 'refused', 'a non-admin cannot ' || what)
  from writes order by n;
reset role;
select is(pg_temp.snapshot(), (select state from before_writes), 'the non-admin changed nothing');

-- member without MFA
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000003001","role":"authenticated","aal":"aal1"}', true);
select is(pg_temp.seen(query), public_sees, 'an aal1 admin reads only the public rows of ' || what)
  from reads order by n;
select is(pg_temp.outcome(statement), 'refused', 'an aal1 admin cannot ' || what)
  from writes order by n;
reset role;
select is(pg_temp.snapshot(), (select state from before_writes), 'the aal1 admin changed nothing');

-- admin
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000003001","role":"authenticated","aal":"aal2"}', true);
select is(pg_temp.seen(query), admin_sees, 'an aal2 admin reads every row of ' || what)
  from reads order by n;
-- One statement at a time, in order: the deletes follow the inserts and updates.
select is(pg_temp.outcome((select statement from writes where n = 1)), 'wrote 1',
  'an aal2 admin can insert a category');
select is(pg_temp.outcome((select statement from writes where n = 2)), 'wrote 1',
  'an aal2 admin can insert equipment');
select is(pg_temp.outcome((select statement from writes where n = 3)), 'wrote 1',
  'an aal2 admin can insert a unit');
select is(pg_temp.outcome((select statement from writes where n = 4)), 'wrote 1',
  'an aal2 admin can insert a kit');
select is(pg_temp.outcome((select statement from writes where n = 5)), 'wrote 1',
  'an aal2 admin can insert a kit item');
select is(pg_temp.outcome((select statement from writes where n = 6)), 'wrote 1',
  'an aal2 admin can update a category');
select is(pg_temp.outcome((select statement from writes where n = 7)), 'wrote 1',
  'an aal2 admin can update equipment');
select is(pg_temp.outcome((select statement from writes where n = 8)), 'wrote 1',
  'an aal2 admin can update a unit');
select is(pg_temp.outcome((select statement from writes where n = 9)), 'wrote 1',
  'an aal2 admin can update a kit');
select is(pg_temp.outcome((select statement from writes where n = 10)), 'wrote 1',
  'an aal2 admin can update a kit item');
select is(pg_temp.outcome((select statement from writes where n = 11)), 'wrote 1',
  'an aal2 admin can delete a kit item');
select is(pg_temp.outcome((select statement from writes where n = 12)), 'wrote 1',
  'an aal2 admin can delete a unit');
select is(pg_temp.outcome((select statement from writes where n = 13)), 'wrote 1',
  'an aal2 admin can delete a kit');
select is(pg_temp.outcome((select statement from writes where n = 14)), 'wrote 1',
  'an aal2 admin can delete equipment');
select is(pg_temp.outcome((select statement from writes where n = 15)), 'wrote 1',
  'an aal2 admin can delete a category');
reset role;

select * from finish();
rollback;
