-- Task 4 (T023): the static category seed (supabase/seed/15-categories.sql).
-- Asserts on seed data, so run it after `supabase db reset`.
begin;
select plan(1);

select results_eq(
  $$ select slug collate "default", name collate "default", sort_order, active
       from public.equipment_categories
      order by sort_order, slug collate "C" $$,
  $$ values
       ('audio', 'Audio', 10, true),
       ('mixers', 'Mixers', 20, true),
       ('microphones', 'Microphones', 30, true),
       ('dj-gear', 'DJ Gear', 40, true),
       ('power-distribution', 'Power Distribution', 50, true),
       ('lighting', 'Lighting', 60, true),
       ('video-wall', 'Video Wall', 70, true),
       ('projectors', 'Projectors', 80, true),
       ('truss', 'Truss', 90, true),
       ('domes', 'Domes', 100, true),
       ('lasers', 'Lasers', 110, true),
       ('hazers', 'Hazers', 120, true),
       ('lifts', 'Lifts', 130, true),
       ('projection-stages', 'Projection Stages', 140, true),
       ('cryo', 'Cryo', 150, true) $$,
  'the seeded categories are exactly the 15 in the data model');

select * from finish();
rollback;
