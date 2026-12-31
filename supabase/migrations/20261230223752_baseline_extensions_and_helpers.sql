-- Extensions, the shared trigger functions and the audit log (data foundation, 001).
-- Supabase's default privileges grant everything to the API roles, so every object revokes first.

create extension if not exists btree_gist with schema extensions;

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  table_name text not null,
  record_id text not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  old_row jsonb,
  new_row jsonb
);

-- No insert, update or delete policy: only audit_row() writes. The admin select policy comes with
-- is_admin() in the next migration.
alter table public.audit_log enable row level security;

revoke all on table public.audit_log from public, anon, authenticated, service_role;
grant select on table public.audit_log to authenticated, service_role;
-- audit_row() is security definer, so writes by these roles still get an id.
revoke all on sequence public.audit_log_id_seq from public, anon, authenticated, service_role;

create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create function public.set_updated_by() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_by := auth.uid();
  return new;
end;
$$;

-- Trigger arguments are the table's primary-key column names; their values are joined with ':'.
-- security definer: the writing role has no insert grant on audit_log.
create function public.audit_row() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_data jsonb;
  new_data jsonb;
begin
  if tg_op <> 'INSERT' then
    old_data := to_jsonb(old);
  end if;
  if tg_op <> 'DELETE' then
    new_data := to_jsonb(new);
  end if;

  insert into public.audit_log (actor, table_name, record_id, action, old_row, new_row)
  values (
    auth.uid(),
    tg_table_name,
    (select string_agg(coalesce(new_data, old_data) ->> k.name, ':' order by k.position)
       from unnest(tg_argv) with ordinality as k(name, position)),
    lower(tg_op),
    old_data,
    new_data
  );
  return null;
end;
$$;

revoke execute on function public.set_updated_at() from public, anon, authenticated, service_role;
revoke execute on function public.set_updated_by() from public, anon, authenticated, service_role;
revoke execute on function public.audit_row() from public, anon, authenticated, service_role;
