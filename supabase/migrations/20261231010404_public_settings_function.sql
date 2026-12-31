-- Public settings without their editor, and stricter `set` values (data foundation, 001).

-- Row-level security cannot hide a column, and business_settings.updated_by holds an admin's user id.
-- So the public reads settings only through this function, and the table is for admins.
create function public.public_settings() returns table (key text, value jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select s.key, s.value
    from public.business_settings s
   where s.is_public and s.status = 'set';
$$;

revoke execute on function public.public_settings() from public, anon, authenticated, service_role;
grant execute on function public.public_settings() to anon, authenticated;

drop policy "anyone reads public settings that are set" on public.business_settings;
revoke select on table public.business_settings from anon;

-- A placeholder with a note, or an empty list or object, is not a value either: it would leave the
-- launch-readiness list and could be published. As in business_settings_value_not_blank, \s does not
-- cover the non-breaking space in every locale.
alter table public.business_settings
  add constraint business_settings_set_value_is_filled_in
  check (
    status <> 'set'
    or (value not in ('[]'::jsonb, '{}'::jsonb)
        and (jsonb_typeof(value) <> 'string'
             or (value #>> '{}') !~* '^[\s\u00a0]*TODO\(owner\)'))
  );
