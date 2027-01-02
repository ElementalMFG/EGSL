-- Customers: one row for every person with a confirmed address, an audit trigger that keeps no personal
-- values, and the check that a token's session still exists (sign-in and accounts, 006).

-- Like audit_row(), for tables with personal data: the log gets the names of the columns, never a value.
-- Insert and delete name the columns that are filled in. updated_at is left out, as it always changes.
-- The trigger arguments are the primary-key columns. Their values are stored, so a key must not be personal.
create function public.audit_changes() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_data jsonb;
  new_data jsonb;
  changed jsonb;
begin
  if tg_op <> 'INSERT' then
    old_data := to_jsonb(old);
  end if;
  if tg_op <> 'DELETE' then
    new_data := to_jsonb(new);
  end if;

  select jsonb_build_object('changed', coalesce(jsonb_agg(c.name order by c.name), '[]'::jsonb))
    into changed
    from jsonb_object_keys(coalesce(new_data, old_data)) as c(name)
   where c.name <> 'updated_at'
     and case when tg_op = 'UPDATE'
           then old_data -> c.name is distinct from new_data -> c.name
           else coalesce(new_data, old_data) ->> c.name is not null
         end;

  insert into public.audit_log (actor, table_name, record_id, action, old_row, new_row)
  values (
    auth.uid(),
    tg_table_name,
    (select string_agg(coalesce(new_data, old_data) ->> k.name, ':' order by k.position)
       from unnest(tg_argv) with ordinality as k(name, position)),
    lower(tg_op),
    case when tg_op <> 'INSERT' then changed end,
    case when tg_op <> 'DELETE' then changed end
  );
  return null;
end;
$$;

revoke execute on function public.audit_changes() from public, anon, authenticated, service_role;

-- A token lives for an hour after its session was ended, so policies ask for the session itself.
-- Compared as text: an id that is no uuid is false, not an error.
-- security definer: the API roles cannot read auth.sessions.
create function public.session_is_live() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions s
     where s.user_id = (select auth.uid())
       and s.id::text = (select auth.jwt()) ->> 'session_id'
  );
$$;

revoke execute on function public.session_is_live() from public, anon, authenticated, service_role;
grant execute on function public.session_is_live() to authenticated;

create table public.customers (
  id uuid primary key references auth.users (id) on delete cascade,
  -- The confirmed address. Only sync_customer() writes it.
  email text not null,
  name text check (char_length(name) <= 120 and char_length(btrim(name)) >= 1),
  phone text check (char_length(phone) <= 40 and char_length(btrim(phone)) >= 5),
  company text check (char_length(company) <= 120 and char_length(btrim(company)) >= 1),
  -- Null means no.
  news_consent_at timestamptz,
  -- Null: has no password of their own. The sign-in service cannot tell, as we give it a random one.
  password_set_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index customers_email_key on public.customers (lower(email));

alter table public.customers enable row level security;

revoke all on table public.customers from public, anon, authenticated, service_role;
grant select on table public.customers to authenticated, service_role;
grant update (name, phone, company, news_consent_at) on table public.customers to authenticated;
grant update (password_set_at) on table public.customers to service_role;

create trigger set_updated_at before update on public.customers
  for each row execute function public.set_updated_at();
create trigger audit after insert or update or delete on public.customers
  for each row execute function public.audit_changes('id');

create policy "people read their own customer row" on public.customers
  for select to authenticated
  using (id = (select auth.uid()) and (select public.session_is_live()));

create policy "people change their own customer row" on public.customers
  for update to authenticated
  using (id = (select auth.uid()) and (select public.session_is_live()))
  with check (id = (select auth.uid()) and (select public.session_is_live()));

create policy "admins read customers" on public.customers
  for select to authenticated using ((select public.is_admin()));

-- Makes the row of a user with a confirmed address, or brings its address up to date.
--
-- The name comes only from a provider that confirmed this same address. auth.users.raw_user_meta_data is
-- not read: anybody can register with somebody else's address and type a name, and it stays there when the
-- owner of the address confirms it (US3 scenario 8).
--
-- This runs inside signing in, so it must not fail there. The service keeps addresses unique, except for
-- company sign-on accounts. If two accounts do have one address, the first keeps its row and its address;
-- the other gets no row, or keeps the address it had. A row never goes to another account.
create function public.sync_customer(user_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  address text;
  provider_name text;
begin
  select lower(u.email) into address
    from auth.users u
   where u.id = sync_customer.user_id and u.email_confirmed_at is not null and u.email <> '';
  if address is null then
    return;
  end if;

  -- Control characters and spaces of every kind become one space; invisible characters and those that
  -- turn the direction of the text go. The two joiners stay, because some scripts need them.
  select n.name into provider_name
    from auth.identities i
    cross join lateral (values (1, i.identity_data -> 'full_name'), (2, i.identity_data -> 'name'))
      as given(position, value)
    cross join lateral (
      select rtrim(left(btrim(regexp_replace(
               regexp_replace(given.value #>> '{}',
                 '[\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]', '', 'g'),
               '[\u0001-\u0020\u007f-\u00a0\u2000-\u200a\u2028\u2029\u202f\u3000]+', ' ', 'g')), 120)) as name
    ) as n
   where i.user_id = sync_customer.user_id
     and i.provider not in ('email', 'phone')
     and lower(i.identity_data ->> 'email') = address
     and i.identity_data ->> 'email_verified' = 'true'
     and jsonb_typeof(given.value) = 'string'
     and n.name <> ''
   order by i.created_at desc nulls last, given.position
   limit 1;

  begin
    insert into public.customers (id, email, name)
    values (sync_customer.user_id, address, provider_name)
    on conflict do nothing;
    if not found then
      update public.customers c
         set email = address
       where c.id = sync_customer.user_id and c.email <> address;
    end if;
  exception when unique_violation then
    null; -- The address is taken: this row keeps the one it had.
  end;

  if not exists (select 1 from public.customers c
                  where c.id = sync_customer.user_id and c.email = address) then
    raise warning 'customers: the address of user % belongs to another row', sync_customer.user_id;
  end if;
end;
$$;

revoke execute on function public.sync_customer(uuid) from public, anon, authenticated, service_role;

create function public.follow_auth_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.sync_customer(new.id);
  return null;
end;
$$;

revoke execute on function public.follow_auth_user() from public, anon, authenticated, service_role;

create trigger customer_follows_user
  after insert or update of email, email_confirmed_at on auth.users
  for each row when (new.email_confirmed_at is not null)
  execute function public.follow_auth_user();

-- Everybody who was there before this table.
do $$
declare
  known record;
begin
  for known in select u.id from auth.users u where u.email_confirmed_at is not null order by u.created_at, u.id
  loop
    perform public.sync_customer(known.id);
  end loop;
end;
$$;
