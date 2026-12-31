-- Closes gaps in the launch-readiness check, the admin grant and the settings values (data
-- foundation, 001). `create or replace` keeps the owner and the grants of both functions.

-- Blank text cannot be marked as set: it would leave the launch-readiness list. \s does not cover the
-- non-breaking space in every locale.
alter table public.business_settings
  add constraint business_settings_value_not_blank
  check (jsonb_typeof(value) <> 'string' or (value #>> '{}') ~ '[^\s\u00a0]');

-- What still blocks a launch. Runs with the caller's rights. Anyone but an admin gets an error,
-- because no rows means "ready". A new required setting is added here and in
-- supabase/seed/10-settings.sql; pgTAP 020 fails when the two lists differ.
create or replace function public.launch_readiness() returns table (item text, reason text)
language plpgsql
stable
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'only an admin signed in with MFA can check launch readiness'
      using errcode = '42501';
  end if;

  return query
  select blocker.item, blocker.reason
    from (
      select required.key, 'missing'
        from unnest(array[
          'alerts.recipients',
          'business.mission',
          'business.name',
          'business.service_area',
          'business.tagline',
          'business.timezone',
          'business.value',
          'business.vision',
          'business.years_in_business',
          'contact.address',
          'contact.email',
          'contact.phone',
          'hours.weekly',
          'policy.cancellation',
          'policy.damage_waiver',
          'policy.delivery',
          'policy.deposit',
          'policy.id_insurance',
          'policy.late_fee',
          'policy.pickup_return',
          'policy.vetting_threshold',
          'social.facebook',
          'social.instagram'
        ]) as required(key)
       where not exists (select 1 from public.business_settings s where s.key = required.key)
      union all
      select s.key, 'waiting for the owner'
        from public.business_settings s
       where s.status = 'todo_owner'
      union all
      select 'inventory', 'not approved'
       where not exists (select 1 from public.equipment e where e.status = 'active')
    ) as blocker(item, reason)
   order by blocker.item;
end;
$$;

-- Idempotent. No error includes the address. An unconfirmed email proves nothing about who signed up
-- with it, and an SSO account can share its email with another account.
create or replace function public.grant_admin(user_email text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  matches uuid[];
  target_id uuid;
begin
  select array_agg(u.id) into matches
    from auth.users u
   where lower(u.email) = lower(grant_admin.user_email);

  if matches is null then
    raise exception 'no auth user with that email';
  end if;
  if cardinality(matches) > 1 then
    raise exception 'more than one auth user with that email';
  end if;

  select u.id into target_id
    from auth.users u
   where u.id = matches[1] and u.email_confirmed_at is not null;

  if target_id is null then
    raise exception 'that email address is not confirmed';
  end if;

  insert into public.admin_users (user_id, created_by)
  values (target_id, auth.uid())
  on conflict (user_id) do nothing;

  return target_id;
end;
$$;
