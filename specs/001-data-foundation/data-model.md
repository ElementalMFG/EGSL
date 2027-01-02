# Data model: Data foundation (001)

All tables are in `public`, have RLS enabled, and are audited by `audit_row(<pk columns>)`, except `audit_log` itself. Grants are explicit: `select` on catalog tables goes to `anon` and `authenticated`; the public reads settings only through `public_settings()`; writes go to `authenticated` only where an admin policy allows them; `audit_log` gets no insert, update or delete grant for `anon`, `authenticated` or `service_role`. Supabase's default privileges grant everything, including `truncate` (which RLS does not cover), so each migration first revokes all from `anon`, `authenticated` and `service_role`, then grants what is listed; functions revoke `execute` the same way. Money is `bigint` cents. Timestamps are `timestamptz`, defaulting to `now()`. `updated_at` is maintained by a trigger.

## admin_users

| Column     | Type        | Rules                                                              |
| ---------- | ----------- | ------------------------------------------------------------------ |
| user_id    | uuid PK     | FK → `auth.users(id)` on delete cascade                            |
| created_at | timestamptz | default now()                                                      |
| created_by | uuid null   | `auth.uid()` of the granter; null when granted by the service role |

RLS: select for admins only. No insert, update or delete policies: writes go through `grant_admin()` (service role) or a future admin UI (019).

## business_settings

| Column                 | Type                   | Rules                                                                                                                                                                                               |
| ---------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| key                    | text PK                | check `key ~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+)*$'`                                                                                                                                                    |
| value                  | jsonb                  | not null; `"TODO(owner)"` when status = todo_owner; when status = set, never text that starts with `TODO(owner)` (any letter case, after leading whitespace), JSON `null`, blank text, `[]` or `{}` |
| status                 | text                   | check in (`set`, `todo_owner`)                                                                                                                                                                      |
| is_public              | boolean                | default false                                                                                                                                                                                       |
| description            | text                   | what the setting is for                                                                                                                                                                             |
| updated_at, updated_by | timestamptz, uuid null | set by the `set_updated_at()` and `set_updated_by()` triggers                                                                                                                                       |

RLS: admins can select, insert, update and delete all rows; nobody else sees any row, and `anon` has no grant on the table. Everyone else reads the public settings through `public_settings()`, which leaves out `updated_by`, an admin's user id.

Seeded keys (from `docs/rebuild/business-facts.md`):

- **set, public:** `business.name`, `business.tagline`, `business.mission`, `business.vision`, `business.value`, `social.facebook`, `social.instagram`
- **todo_owner:** `contact.phone`, `contact.email`, `contact.address`, `business.service_area`, `business.timezone`, `hours.weekly`, `alerts.recipients`, `business.years_in_business`, and the rental policy values of FR-012 (owner inputs O5, O6; used by 009 to 012): `policy.deposit`, `policy.damage_waiver`, `policy.late_fee`, `policy.cancellation`, `policy.pickup_return`, `policy.delivery`, `policy.vetting_threshold`, `policy.id_insurance`

`business.timezone` is public from the start (006: the times on a customer's account page), so `public_settings()` gives it out as soon as the owner has set it.

## equipment_categories

| Column     | Type        | Rules                                     |
| ---------- | ----------- | ----------------------------------------- |
| id         | uuid PK     | default gen_random_uuid()                 |
| slug       | text unique | check `slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'` |
| name       | text        | not null                                  |
| sort_order | int         | default 0                                 |
| active     | boolean     | default true                              |

RLS: anyone can select active rows; admins have full access. Seeded by `supabase/seed/15-categories.sql` (static, from the sheet's headings, including the six typed inside item cells), with `sort_order` 10, 20, … in this order:

`audio` Audio · `mixers` Mixers · `microphones` Microphones · `dj-gear` DJ Gear · `power-distribution` Power Distribution · `lighting` Lighting · `video-wall` Video Wall · `projectors` Projectors · `truss` Truss · `domes` Domes · `lasers` Lasers · `hazers` Hazers · `lifts` Lifts · `projection-stages` Projection Stages · `cryo` Cryo

## equipment

| Column                 | Type                 | Rules                                                   |
| ---------------------- | -------------------- | ------------------------------------------------------- |
| id                     | uuid PK              |                                                         |
| import_key             | text unique not null | stable slug from the approved file                      |
| category_id            | uuid                 | FK → equipment_categories, not null                     |
| name                   | text                 | not null                                                |
| description            | text null            |                                                         |
| tracking               | text                 | check in (`serialized`, `pooled`)                       |
| pool_quantity          | int null             | check: pooled → not null and ≥ 0; serialized → null     |
| booking_mode           | text                 | check in (`self_serve`, `quote_only`)                   |
| price_cents            | bigint null          | check ≥ 0                                               |
| price_period           | text null            | check in (`day`); not null when price_cents is not null |
| needs_photo            | boolean              | default true                                            |
| status                 | text                 | check in (`active`, `retired`)                          |
| created_at, updated_at | timestamptz          |                                                         |

RLS: anyone can select `status = 'active'` rows; admins have full access.

## equipment_units

| Column       | Type      | Rules                                       |
| ------------ | --------- | ------------------------------------------- |
| id           | uuid PK   |                                             |
| equipment_id | uuid      | FK → equipment on delete restrict           |
| label        | text      | unique per equipment (e.g. `M32-01`)        |
| status       | text      | check in (`available`, `repair`, `retired`) |
| notes        | text null |                                             |

Only items with tracking = serialized may have units (trigger check on units, and a matching trigger on equipment that refuses switching an item with units to `pooled`). The inventory seed creates `quantity` units per serialized item, labelled `<IMPORT_KEY>-NN` (the import key in upper case, NN from 01), with status `repair` when the row is flagged `repair`. RLS: admins only. Public availability comes later through 008's functions.

## kits / kit_items

`kits`: id, import_key (unique, same format as equipment), name (not null), description, booking_mode (check in `self_serve`, `quote_only`), price_cents (bigint ≥ 0, nullable), price_period (check in `day`; not null when price_cents is not null), status (check in `active`, `retired`). Kits are schema-only in 001; their composition is defined in 007 (admin inventory). Package rows from the sheet are not seeded as kits. `kit_items`: kit_id (FK), equipment_id (FK), quantity (int > 0), PK (kit_id, equipment_id).

RLS: anyone can select active kits and their items; admins have full access.

## audit_log

| Column           | Type               | Rules                                        |
| ---------------- | ------------------ | -------------------------------------------- |
| id               | bigint identity PK |                                              |
| at               | timestamptz        | default now()                                |
| actor            | uuid null          | `auth.uid()`; null for service role and seed |
| table_name       | text               |                                              |
| record_id        | text               | primary key of the changed row, as text      |
| action           | text               | check in (`insert`, `update`, `delete`)      |
| old_row, new_row | jsonb null         |                                              |

RLS: admins can select. No other policies; only the `audit_row()` trigger writes.

## Functions

- `is_admin() → boolean`: stable, `security definer set search_path = ''`. Returns true only when the session is MFA-verified (`auth.jwt() ->> 'aal' = 'aal2'`, constitution VII) **and** `exists (select 1 from public.admin_users where user_id = (select auth.uid()))`. Executable by `anon` and `authenticated`, because policies call it.
- `grant_admin(user_email text) → uuid`: `security definer`; executable by `service_role` only (revoked from public, anon and authenticated). Raises if no auth user has that email, if more than one has it, or if its email is not confirmed (`email_confirmed_at` is null). Idempotent.
- `public_settings() → table(key text, value jsonb)`: `security definer set search_path = ''`; executable by `anon` and `authenticated`. Returns the rows where `is_public and status = 'set'`, without the other columns.
- `launch_readiness() → table(item text, reason text)`: admins only; anyone else gets an error with code `42501`, because no rows means ready. Returns each required key (the seeded keys above, listed in the function) that has no row as `missing`, each `todo_owner` setting as `waiting for the owner`, plus `inventory` / `not approved` when no active equipment exists.
- `audit_row()`: trigger function (`security definer set search_path = ''`). It takes the table's primary-key column names as trigger arguments (e.g. `'user_id'`, `'key'`, `'kit_id','equipment_id'`) and stores them joined with `:` in `record_id`.
- `set_updated_at()`: trigger function. Sets `updated_at = now()`. A separate `set_updated_by()` trigger, attached only to `business_settings`, sets `updated_by = auth.uid()`.

## Storage

- Bucket `equipment-images`: public read by URL (`public = true`, no anonymous listing policy); only admins may insert, update or delete.
- Bucket `private-files`: not public. Admins may read and write. Files are served through signed URLs created server-side with a short expiry (default 300 s). Customer access rules arrive with 010.

## Extensions

`btree_gist` (in schema `extensions`), for 008's exclusion constraints.

## Seeding rules

Seeds upsert on `import_key` with `on conflict … do update … where (row) is distinct from excluded`, so re-seeding identical data changes no rows, timestamps or audit entries (SC-004). Items missing from the approved file are set to `retired`, never deleted. Settings use `on conflict (key) do nothing`, so re-seeding never overwrites a value an admin has edited.
