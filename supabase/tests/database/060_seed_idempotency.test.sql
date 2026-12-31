-- Task 9 (T020, T032): the generated inventory seed is safe to re-run (SC-004).
-- The SQL between the markers is tests/fixtures/inventory/approved.sample.sql, byte for byte
-- (tests/inventory/build-seed.test.ts compares them). It needs the category seed.
-- Its last statement retires every other item, so only rows created here are asserted on.
begin;
select plan(12);

create function pg_temp.apply_seed() returns void language plpgsql as $apply$
begin
-- >>> approved.sample.sql
-- Inventory, generated from the owner-approved review file by `npm run inventory:seed`. Do not edit.
-- Re-run: unchanged rows are not touched; items no longer in the file are retired, never deleted.

-- Skipped package rows (kits are defined in 007):
--   sample-domes-projections

insert into public.equipment (import_key, category_id, name, tracking, pool_quantity, booking_mode, price_cents, price_period, needs_photo, status)
select v.import_key, c.id, v.name, v.tracking, v.pool_quantity::int, v.booking_mode, v.price_cents::bigint, v.price_period, v.needs_photo, 'active'
from (values
  ('sample-audio-speaker', 'audio', 'Sample speaker', 'pooled', 4, 'self_serve', 5000, 'day', true),
  ('sample-lighting-dj-s-par', 'lighting', 'Sample DJ''s 24" par', 'pooled', 8, 'self_serve', 1000, 'day', false),
  ('sample-mixers-console', 'mixers', 'Sample console', 'serialized', null, 'self_serve', 20000, 'day', true),
  ('sample-mixers-stagebox', 'mixers', 'Sample stagebox', 'serialized', null, 'self_serve', null, null, true)
) as v (import_key, category_slug, name, tracking, pool_quantity, booking_mode, price_cents, price_period, needs_photo)
join public.equipment_categories as c on c.slug = v.category_slug
on conflict (import_key) do update
set category_id = excluded.category_id,
  name = excluded.name,
  tracking = excluded.tracking,
  pool_quantity = excluded.pool_quantity,
  booking_mode = excluded.booking_mode,
  price_cents = excluded.price_cents,
  price_period = excluded.price_period,
  needs_photo = excluded.needs_photo,
  status = excluded.status
where (equipment.category_id, equipment.name, equipment.tracking, equipment.pool_quantity, equipment.booking_mode, equipment.price_cents, equipment.price_period, equipment.needs_photo, equipment.status)
  is distinct from (excluded.category_id, excluded.name, excluded.tracking, excluded.pool_quantity, excluded.booking_mode, excluded.price_cents, excluded.price_period, excluded.needs_photo, excluded.status);

insert into public.equipment_units (equipment_id, label, status)
select e.id, v.label, v.status
from (values
  ('sample-mixers-console', 'SAMPLE-MIXERS-CONSOLE-01', 'available'),
  ('sample-mixers-console', 'SAMPLE-MIXERS-CONSOLE-02', 'available'),
  ('sample-mixers-stagebox', 'SAMPLE-MIXERS-STAGEBOX-01', 'repair')
) as v (import_key, label, status)
join public.equipment as e on e.import_key = v.import_key
on conflict (equipment_id, label) do nothing;

update public.equipment_units as u
set status = 'retired'
from public.equipment as e
join (values
  ('sample-mixers-console', 2),
  ('sample-mixers-stagebox', 1)
) as v (import_key, quantity) on v.import_key = e.import_key
where u.equipment_id = e.id
  and u.status <> 'retired'
  and substring(u.label from ('^' || upper(v.import_key) || '-([0-9]+)$'))::numeric > v.quantity;

update public.equipment
set status = 'retired'
where status <> 'retired'
  and import_key not in (
    'sample-audio-speaker',
    'sample-lighting-dj-s-par',
    'sample-mixers-console',
    'sample-mixers-stagebox'
  );
-- <<< approved.sample.sql
end;
$apply$;

create function pg_temp.equipment_state() returns setof jsonb language sql as $$
  select to_jsonb(e) from public.equipment e
   where e.import_key like 'sample-%' or e.import_key = 'zz060-absent'
   order by e.import_key collate "C"
$$;

create function pg_temp.unit_state() returns setof jsonb language sql as $$
  select to_jsonb(u) from public.equipment_units u
    join public.equipment e on e.id = u.equipment_id
   where e.import_key like 'sample-%' or e.import_key = 'zz060-absent'
   order by u.label collate "C"
$$;

-- The set_updated_at trigger would undo a backdating, so it is off for this one statement. now() is
-- constant in a transaction: only a date in the past can show that a later run rewrote a row.
-- (ALTER TABLE is transactional; the rollback below restores everything.)
create function pg_temp.backdate() returns void language plpgsql as $$
begin
  alter table public.equipment disable trigger set_updated_at;
  update public.equipment set updated_at = '2000-01-01 00:00:00+00'
   where import_key like 'sample-%' or import_key = 'zz060-absent';
  alter table public.equipment enable trigger set_updated_at;
end;
$$;

-- An item the file does not have, with a unit.
insert into public.equipment (import_key, category_id, name, tracking, booking_mode, status)
select 'zz060-absent', id, 'Absent from the file', 'serialized', 'self_serve', 'active'
  from public.equipment_categories where slug = 'audio';
insert into public.equipment_units (equipment_id, label, status)
select id, 'ZZ060-ABSENT-01', 'available' from public.equipment where import_key = 'zz060-absent';

-- First run -----------------------------------------------------------------------------------------

select lives_ok('select pg_temp.apply_seed()', 'the seed applies');

select results_eq(
  $$ select e.import_key collate "default", c.slug collate "default", e.name collate "default",
            e.tracking collate "default", e.pool_quantity, e.booking_mode collate "default",
            e.price_cents, e.price_period collate "default", e.needs_photo,
            e.status collate "default"
       from public.equipment e
       join public.equipment_categories c on c.id = e.category_id
      where e.import_key like 'sample-%'
      order by e.import_key collate "C" $$,
  $$ values
       ('sample-audio-speaker', 'audio', 'Sample speaker', 'pooled', 4, 'self_serve',
        5000::bigint, 'day', true, 'active'),
       ('sample-lighting-dj-s-par', 'lighting', 'Sample DJ''s 24" par', 'pooled', 8, 'self_serve',
        1000::bigint, 'day', false, 'active'),
       ('sample-mixers-console', 'mixers', 'Sample console', 'serialized', null::int, 'self_serve',
        20000::bigint, 'day', true, 'active'),
       ('sample-mixers-stagebox', 'mixers', 'Sample stagebox', 'serialized', null::int,
        'self_serve', null::bigint, null::text, true, 'active') $$,
  'the items match the file, and the package row is not seeded');

select results_eq(
  $$ select u.label collate "default", u.status collate "default"
       from public.equipment_units u
       join public.equipment e on e.id = u.equipment_id
      where e.import_key like 'sample-%'
      order by u.label collate "C" $$,
  $$ values
       ('SAMPLE-MIXERS-CONSOLE-01', 'available'),
       ('SAMPLE-MIXERS-CONSOLE-02', 'available'),
       ('SAMPLE-MIXERS-STAGEBOX-01', 'repair') $$,
  'each serialized item has its units, and the repair item''s unit is in repair');

select results_eq(
  $$ select e.status collate "default", u.status collate "default"
       from public.equipment e
       join public.equipment_units u on u.equipment_id = e.id
      where e.import_key = 'zz060-absent' $$,
  $$ values ('retired', 'available') $$,
  'an item absent from the file is retired, not deleted, and keeps its unit');

-- Second run, after an admin changed two units ------------------------------------------------------

update public.equipment_units set status = 'retired' where label = 'SAMPLE-MIXERS-CONSOLE-02';
update public.equipment_units set status = 'available' where label = 'SAMPLE-MIXERS-STAGEBOX-01';
select pg_temp.backdate();

create temp table equipment_before as select s from pg_temp.equipment_state() as s;
create temp table unit_before as select s from pg_temp.unit_state() as s;
create temp table counts_before as
select (select count(*) from public.equipment) as equipment,
       (select count(*) from public.equipment_units) as units,
       (select count(*) from public.audit_log) as audit;

select lives_ok('select pg_temp.apply_seed()', 'the seed applies a second time');

select results_eq(
  $$ select (select count(*) from public.equipment),
            (select count(*) from public.equipment_units) $$,
  $$ select equipment, units from counts_before $$,
  'the second run adds and removes no rows');
select results_eq(
  'select s from pg_temp.equipment_state() as s', 'select s from equipment_before',
  'the second run leaves every item as it was, updated_at included');
select results_eq(
  'select s from pg_temp.unit_state() as s', 'select s from unit_before',
  'units an admin retired or repaired keep that status');
select is(
  (select count(*) from public.audit_log), (select audit from counts_before),
  'the second run writes no audit entry');

-- Third run, over differences the file does correct -------------------------------------------------

update public.equipment set price_cents = 1 where import_key = 'sample-audio-speaker';
update public.equipment set status = 'retired' where import_key = 'sample-lighting-dj-s-par';
-- A third console unit, as left by an approved quantity of 3, and one an admin labelled by hand.
insert into public.equipment_units (equipment_id, label, status)
select e.id, l.label, 'available'
  from public.equipment e,
       (values ('SAMPLE-MIXERS-CONSOLE-03'), ('SPARE-9')) as l (label)
 where e.import_key = 'sample-mixers-console';
select pg_temp.backdate();

select pg_temp.apply_seed();

select results_eq(
  $$ select import_key collate "default", price_cents, status collate "default"
       from public.equipment
      where import_key in ('sample-audio-speaker', 'sample-lighting-dj-s-par')
      order by import_key collate "C" $$,
  $$ values ('sample-audio-speaker', 5000::bigint, 'active'),
            ('sample-lighting-dj-s-par', 1000::bigint, 'active') $$,
  'a price that differs from the file is restored, and an item in the file is active');
select results_eq(
  $$ select import_key collate "default", updated_at = now()
       from public.equipment
      where import_key like 'sample-%'
      order by import_key collate "C" $$,
  $$ values ('sample-audio-speaker', true), ('sample-lighting-dj-s-par', true),
            ('sample-mixers-console', false), ('sample-mixers-stagebox', false) $$,
  'only the rows that differed are rewritten');
select results_eq(
  $$ select u.label collate "default", u.status collate "default"
       from public.equipment_units u
       join public.equipment e on e.id = u.equipment_id
      where e.import_key = 'sample-mixers-console'
      order by u.label collate "C" $$,
  $$ values
       ('SAMPLE-MIXERS-CONSOLE-01', 'available'),
       ('SAMPLE-MIXERS-CONSOLE-02', 'retired'),
       ('SAMPLE-MIXERS-CONSOLE-03', 'retired'),
       ('SPARE-9', 'available') $$,
  'a unit numbered above the approved quantity is retired; a hand-labelled unit is not');

select * from finish();
rollback;
