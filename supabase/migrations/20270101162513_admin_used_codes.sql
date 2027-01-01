-- Used app codes are remembered themselves, not their time step (sign-in and accounts, 006). The sign-in
-- service takes a code one step early or late, takes it twice, and does not say which step it was. With the
-- step alone an app had to rest for up to 90 seconds after every code.

create table public.admin_used_codes (
  factor_id uuid not null references public.admin_apps (factor_id) on delete cascade,
  -- Hashed by our server with its key: six digits would be found from a plain hash at once.
  code_hash bytea not null check (octet_length(code_hash) = 32),
  used_at timestamptz not null,
  primary key (factor_id, code_hash)
);

alter table public.admin_used_codes enable row level security;
revoke all on table public.admin_used_codes from public, anon, authenticated, service_role;
-- Only use_app_code() uses it, with the rights of its owner.
create policy "nobody reads or writes admin_used_codes" on public.admin_used_codes
  for all to anon, authenticated using (false) with check (false);

-- Whether this code of this app is new, and remembers it. Two minutes cover the three steps of 30 seconds in
-- which the service takes one code; later the same digits can come again by chance.
create function public.use_app_code(p_factor uuid, p_code_hash bytea) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Held until the end, so that the app is not removed in between.
  perform 1 from public.admin_apps a where a.factor_id = p_factor for key share;
  if not found or p_code_hash is null then
    return false;
  end if;

  delete from public.admin_used_codes u
   where u.factor_id = p_factor and u.used_at <= clock_timestamp() - interval '2 minutes';
  -- Of two calls at the same moment the second waits here for the first, and then finds its row.
  insert into public.admin_used_codes (factor_id, code_hash, used_at)
  values (p_factor, p_code_hash, clock_timestamp())
  on conflict (factor_id, code_hash) do nothing;
  return found;
end;
$$;

revoke execute on function public.use_app_code(uuid, bytea) from public, anon, authenticated, service_role;
grant execute on function public.use_app_code(uuid, bytea) to service_role;

-- What served only the step. Without it every change to an app is one for the audit log again.
drop function public.use_app_code(uuid, bigint);
alter table public.admin_apps drop column last_step;
drop trigger audit on public.admin_apps;
create trigger audit after insert or update or delete on public.admin_apps
  for each row execute function public.audit_row('factor_id');
