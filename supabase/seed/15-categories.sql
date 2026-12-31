-- Equipment categories: the headings of the owner's inventory sheet, including the six typed inside
-- item cells, as listed in specs/001-data-foundation/data-model.md.
-- Re-run: matched on slug. Name and sort order follow this file; a row that already matches is not
-- touched (no audit entry). 'active' is set only on insert, so a hidden category stays hidden.

insert into public.equipment_categories as c (slug, name, sort_order)
values
  ('audio', 'Audio', 10),
  ('mixers', 'Mixers', 20),
  ('microphones', 'Microphones', 30),
  ('dj-gear', 'DJ Gear', 40),
  ('power-distribution', 'Power Distribution', 50),
  ('lighting', 'Lighting', 60),
  ('video-wall', 'Video Wall', 70),
  ('projectors', 'Projectors', 80),
  ('truss', 'Truss', 90),
  ('domes', 'Domes', 100),
  ('lasers', 'Lasers', 110),
  ('hazers', 'Hazers', 120),
  ('lifts', 'Lifts', 130),
  ('projection-stages', 'Projection Stages', 140),
  ('cryo', 'Cryo', 150)
on conflict (slug) do update
  set name = excluded.name, sort_order = excluded.sort_order
  where (c.name, c.sort_order) is distinct from (excluded.name, excluded.sort_order);
