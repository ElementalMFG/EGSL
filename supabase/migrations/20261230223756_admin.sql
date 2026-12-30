-- Admin membership and the MFA-gated admin check (data foundation, 001).

create table public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid
);

alter table public.admin_users enable row level security;

revoke all on table public.admin_users from public, anon, authenticated, service_role;
grant select on table public.admin_users to authenticated, service_role;

create trigger audit after insert or update or delete on public.admin_users
  for each row execute function public.audit_row('user_id');

-- True only for a member whose session is MFA-verified; false, never null, otherwise.
-- security definer: the admin_users policy calls it, so it must read the table without RLS.
create function public.is_admin() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal' = 'aal2', false)
     and exists (select 1 from public.admin_users where user_id = (select auth.uid()));
$$;

revoke execute on function public.is_admin() from public, anon, authenticated, service_role;
grant execute on function public.is_admin() to anon, authenticated;

-- Idempotent. The error never includes the address.
create function public.grant_admin(user_email text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_id uuid;
begin
  select u.id into target_id
    from auth.users u
   where lower(u.email) = lower(grant_admin.user_email);

  if target_id is null then
    raise exception 'no auth user with that email';
  end if;

  insert into public.admin_users (user_id, created_by)
  values (target_id, auth.uid())
  on conflict (user_id) do nothing;

  return target_id;
end;
$$;

revoke execute on function public.grant_admin(text) from public, anon, authenticated, service_role;
grant execute on function public.grant_admin(text) to service_role;

create policy "admins read admin_users" on public.admin_users
  for select to authenticated using ((select public.is_admin()));

create policy "admins read audit_log" on public.audit_log
  for select to authenticated using ((select public.is_admin()));
