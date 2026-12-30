-- Catalog: categories, equipment, units, kits and kit items (data foundation, 001).
-- Supabase's default privileges grant everything to the API roles, so every object revokes first.

create table public.equipment_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  sort_order int not null default 0,
  active boolean not null default true
);

create table public.equipment (
  id uuid primary key default gen_random_uuid(),
  import_key text not null unique check (import_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category_id uuid not null references public.equipment_categories (id),
  name text not null,
  description text,
  tracking text not null check (tracking in ('serialized', 'pooled')),
  pool_quantity int,
  booking_mode text not null check (booking_mode in ('self_serve', 'quote_only')),
  price_cents bigint check (price_cents >= 0),
  price_period text check (price_period in ('day')),
  needs_photo boolean not null default true,
  status text not null check (status in ('active', 'retired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint equipment_pool_quantity_matches_tracking check (
    case
      when tracking = 'pooled' then pool_quantity is not null and pool_quantity >= 0
      else pool_quantity is null
    end
  ),
  constraint equipment_price_has_period check (price_cents is null or price_period is not null)
);

create index equipment_category_id_idx on public.equipment (category_id);

create table public.equipment_units (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment (id) on delete restrict,
  label text not null,
  status text not null check (status in ('available', 'repair', 'retired')),
  notes text,
  -- Also the index for the foreign key.
  unique (equipment_id, label)
);

create table public.kits (
  id uuid primary key default gen_random_uuid(),
  import_key text not null unique check (import_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  description text,
  booking_mode text not null check (booking_mode in ('self_serve', 'quote_only')),
  price_cents bigint check (price_cents >= 0),
  price_period text check (price_period in ('day')),
  status text not null check (status in ('active', 'retired')),
  constraint kits_price_has_period check (price_cents is null or price_period is not null)
);

create table public.kit_items (
  kit_id uuid not null references public.kits (id),
  equipment_id uuid not null references public.equipment (id),
  quantity int not null check (quantity > 0),
  primary key (kit_id, equipment_id)
);

create index kit_items_equipment_id_idx on public.kit_items (equipment_id);

-- Only serialized items have units -----------------------------------------------------------------

-- The share lock conflicts with the row lock an update of equipment takes, so adding a unit and
-- switching its item to pooled run one after the other. The foreign key's own lock does not.
create function public.require_serialized_equipment() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  item_tracking text;
begin
  select e.tracking into item_tracking
    from public.equipment e
   where e.id = new.equipment_id
     for share;

  if item_tracking = 'pooled' then
    raise exception 'only serialized equipment can have units' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- The row lock is already held when this runs. Under read committed the query below then sees every
-- committed unit; a transaction-wide snapshot would not, so the switch is refused there.
create function public.refuse_pooling_equipment_with_units() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('transaction_isolation') in ('repeatable read', 'serializable') then
    raise exception 'switching to pooled needs read committed isolation'
      using errcode = 'feature_not_supported';
  end if;

  if exists (select 1 from public.equipment_units u where u.equipment_id = new.id) then
    raise exception 'equipment with units cannot be pooled' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function public.require_serialized_equipment()
  from public, anon, authenticated, service_role;
revoke execute on function public.refuse_pooling_equipment_with_units()
  from public, anon, authenticated, service_role;

create trigger require_serialized_equipment
  before insert or update of equipment_id on public.equipment_units
  for each row execute function public.require_serialized_equipment();

create trigger refuse_pooling_with_units
  before update on public.equipment
  for each row when (new.tracking = 'pooled' and old.tracking <> 'pooled')
  execute function public.refuse_pooling_equipment_with_units();

create trigger set_updated_at before update on public.equipment
  for each row execute function public.set_updated_at();

-- Audit --------------------------------------------------------------------------------------------

create trigger audit after insert or update or delete on public.equipment_categories
  for each row execute function public.audit_row('id');
create trigger audit after insert or update or delete on public.equipment
  for each row execute function public.audit_row('id');
create trigger audit after insert or update or delete on public.equipment_units
  for each row execute function public.audit_row('id');
create trigger audit after insert or update or delete on public.kits
  for each row execute function public.audit_row('id');
create trigger audit after insert or update or delete on public.kit_items
  for each row execute function public.audit_row('kit_id', 'equipment_id');

-- Access -------------------------------------------------------------------------------------------

alter table public.equipment_categories enable row level security;
alter table public.equipment enable row level security;
alter table public.equipment_units enable row level security;
alter table public.kits enable row level security;
alter table public.kit_items enable row level security;

revoke all on table public.equipment_categories, public.equipment, public.equipment_units,
  public.kits, public.kit_items from public, anon, authenticated, service_role;

-- anon has nothing on equipment_units.
grant select on table public.equipment_categories, public.equipment, public.kits, public.kit_items
  to anon;
-- Writes are limited to admins by the policies below.
grant select, insert, update, delete on table public.equipment_categories, public.equipment,
  public.equipment_units, public.kits, public.kit_items to authenticated;
grant select on table public.equipment_categories, public.equipment, public.equipment_units,
  public.kits, public.kit_items to service_role;

create policy "anyone reads active categories" on public.equipment_categories
  for select to anon, authenticated using (active);

create policy "anyone reads active equipment" on public.equipment
  for select to anon, authenticated using (status = 'active');

create policy "anyone reads active kits" on public.kits
  for select to anon, authenticated using (status = 'active');

create policy "anyone reads items of active kits" on public.kit_items
  for select to anon, authenticated using (
    exists (select 1 from public.kits k where k.id = kit_items.kit_id and k.status = 'active')
  );

create policy "admins manage categories" on public.equipment_categories
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "admins manage equipment" on public.equipment
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "admins manage units" on public.equipment_units
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "admins manage kits" on public.kits
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "admins manage kit items" on public.kit_items
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
