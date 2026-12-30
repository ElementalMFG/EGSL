-- Task 3: the serialized-only rule under snapshot isolation. A unit committed after the switching
-- transaction took its snapshot is invisible to it, so the switch to pooled is refused outright.
begin isolation level repeatable read;
select plan(2);

insert into public.equipment_categories (id, slug, name)
values ('00000000-0000-4000-8000-0000000035c1', 'zz035-cat', 'Cat');
insert into public.equipment
  (id, import_key, category_id, name, tracking, booking_mode, status)
values ('00000000-0000-4000-8000-0000000035e1', 'zz035-item', '00000000-0000-4000-8000-0000000035c1',
        'Item', 'serialized', 'self_serve', 'active');

select throws_ok(
  $$ update public.equipment set tracking = 'pooled', pool_quantity = 1
      where id = '00000000-0000-4000-8000-0000000035e1' $$,
  '0A000', null, 'switching to pooled is refused under repeatable read');
select lives_ok(
  $$ update public.equipment set name = 'Renamed'
      where id = '00000000-0000-4000-8000-0000000035e1' $$,
  'other edits are unaffected');

select * from finish();
rollback;
