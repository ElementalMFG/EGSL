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
