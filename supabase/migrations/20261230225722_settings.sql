-- Business settings and the launch-readiness check (data foundation, 001).
-- Supabase's default privileges grant everything to the API roles, so every object revokes first.

create table public.business_settings (
  key text primary key check (key ~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+)*$'),
  value jsonb not null,
  status text not null check (status in ('set', 'todo_owner')),
  is_public boolean not null default false,
  description text,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint business_settings_todo_owner_value
    check (status <> 'todo_owner' or value = '"TODO(owner)"'::jsonb)
);

-- On insert too, so a client cannot choose who or when.
create trigger set_updated_at before insert or update on public.business_settings
  for each row execute function public.set_updated_at();
create trigger set_updated_by before insert or update on public.business_settings
  for each row execute function public.set_updated_by();

create trigger audit after insert or update or delete on public.business_settings
  for each row execute function public.audit_row('key');

-- Access -------------------------------------------------------------------------------------------

alter table public.business_settings enable row level security;

revoke all on table public.business_settings from public, anon, authenticated, service_role;
grant select on table public.business_settings to anon;
-- Writes are limited to admins by the policy below.
grant select, insert, update, delete on table public.business_settings to authenticated;
grant select on table public.business_settings to service_role;

create policy "anyone reads public settings that are set" on public.business_settings
  for select to anon, authenticated using (is_public and status = 'set');

create policy "admins manage settings" on public.business_settings
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Launch readiness ---------------------------------------------------------------------------------

-- What still blocks a launch. Runs with the caller's rights; anyone but an admin gets no rows.
create function public.launch_readiness() returns table (item text, reason text)
language sql
stable
set search_path = ''
as $$
  select blocker.item, blocker.reason
    from (
      select s.key, 'waiting for the owner'
        from public.business_settings s
       where s.status = 'todo_owner'
      union all
      select 'inventory', 'not approved'
       where not exists (select 1 from public.equipment e where e.status = 'active')
    ) as blocker(item, reason)
   where (select public.is_admin())
   order by blocker.item;
$$;

revoke execute on function public.launch_readiness() from public, anon, authenticated, service_role;
grant execute on function public.launch_readiness() to authenticated;
