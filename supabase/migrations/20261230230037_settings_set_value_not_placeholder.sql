-- A missing fact cannot be marked as set (data foundation, 001): it would leave the launch-readiness
-- list and, when public, be published.

alter table public.business_settings
  add constraint business_settings_set_value_is_real
  check (status <> 'set' or value not in ('"TODO(owner)"'::jsonb, 'null'::jsonb));
