-- Customers after the review (sign-in and accounts, 006): a row never keeps an address that is no longer
-- its own, a fault never stops the sign-in service, soft deletion removes the row, and text typed past our
-- forms is checked too.

-- Null: there is no confirmed address any more, or another account holds it.
alter table public.customers alter column email drop not null;

-- Our forms clean what people type; an update sent directly does not pass them. Refused: control characters,
-- line separators, characters that turn the direction of the text, and values that show nothing.
-- Written out in each constraint: a function would have to be executable by everybody who updates a row.
do $$
declare
  field text;
begin
  foreach field in array array['name', 'phone', 'company'] loop
    execute format(
      'alter table public.customers add constraint %I check (%I !~ %L and %I ~ %L)',
      'customers_' || field || '_is_readable',
      field, '[\u0001-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069]',
      field, '[^\s\u00a0\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u2000-\u200f\u2028-\u202f\u205f-\u206f\u2800\u3000\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff9-\ufffb\U000E0000-\U000E0FFF]'
    );
  end loop;
end;
$$;

-- Brings the row of a user in line with auth.users: makes it, updates or clears its address, or deletes it.
--
-- The name comes only from a provider that confirmed this same address. auth.users.raw_user_meta_data is
-- not read: anybody can register with somebody else's address and type a name, and it stays there when the
-- owner of the address confirms it (US3 scenario 8).
--
-- The service keeps addresses unique, except for company sign-on accounts. If two accounts do have one
-- address, the first holds it and the other has a row without one. A row never goes to another account.
create or replace function public.sync_customer(user_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  address text;
  deleted boolean;
  provider_name text;
begin
  -- Locked, so that a repair does not write back an address that is being changed.
  select case when u.email_confirmed_at is not null then nullif(lower(u.email), '') end,
         u.deleted_at is not null
    into address, deleted
    from auth.users u
   where u.id = sync_customer.user_id
     for share;

  if deleted then
    delete from public.customers c where c.id = sync_customer.user_id;
    return;
  end if;
  if address is null then
    update public.customers c set email = null
     where c.id = sync_customer.user_id and c.email is not null;
    return;
  end if;

  -- Control characters and spaces of every kind become one space; invisible characters and those that
  -- turn the direction of the text go. The two joiners stay, because some scripts need them.
  -- The last condition is that of customers_name_is_readable.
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
     and n.name ~ '[^\s\u00a0\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u2000-\u200f\u2028-\u202f\u205f-\u206f\u2800\u3000\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff9-\ufffb\U000E0000-\U000E0FFF]'
   order by i.created_at desc nulls last, given.position
   limit 1;

  begin
    insert into public.customers as c (id, email, name)
    values (sync_customer.user_id, address, provider_name)
    on conflict (id) do update set email = excluded.email
      where c.email is distinct from excluded.email;
  exception when unique_violation then
    -- Another row holds the address.
    insert into public.customers as c (id, email, name)
    values (sync_customer.user_id, null, provider_name)
    on conflict (id) do update set email = null
      where c.email is not null;
    raise warning 'customers: the address of user % belongs to another row', sync_customer.user_id;
  end;
end;
$$;

-- This runs inside signing in, confirming, changing an address and soft deletion, and must stop none of
-- them. repair_customers() mends what a fault leaves. The warning is without sqlerrm, which can hold
-- personal values.
create or replace function public.follow_auth_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.sync_customer(new.id);
  return null;
exception when others then
  raise warning 'customers: no update for user %, sqlstate %', new.id, sqlstate;
  return null;
end;
$$;

-- Without a condition: a confirmation that is taken back and a soft deletion count too.
drop trigger customer_follows_user on auth.users;
create trigger customer_follows_user
  after insert or update of email, email_confirmed_at, deleted_at on auth.users
  for each row execute function public.follow_auth_user();

-- Deleting a user for good removes the row through its foreign key, past follow_auth_user(). There a failing
-- audit entry does stop the deletion, on purpose: a deletion nobody recorded is worse than one to repeat.

-- Mends rows that differ from auth.users, and returns how many. Part of the regular clean-up. Two accounts
-- with one address are no fault: the one without it is left alone until the address is free.
create function public.repair_customers() returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_row record;
  mended uuid[] := array[]::uuid[];
begin
  -- First what must go, so that every address left behind is free for its owner.
  for found_row in
    select c.id, c.email, u.deleted_at is not null as deleted
      from public.customers c
      join auth.users u on u.id = c.id
     where u.deleted_at is not null
        or (c.email is not null
            and c.email is distinct from
                case when u.email_confirmed_at is not null then nullif(lower(u.email), '') end)
  loop
    begin
      if found_row.deleted then
        delete from public.customers c where c.id = found_row.id;
      else
        update public.customers c set email = null
         where c.id = found_row.id and c.email = found_row.email;
      end if;
      if found then
        mended := mended || found_row.id;
      end if;
    exception when others then
      raise warning 'customers: no repair for user %, sqlstate %', found_row.id, sqlstate;
    end;
  end loop;

  -- Then confirmed people without a row, or without an address that nobody holds.
  for found_row in
    select u.id, c.id is null as missing
      from auth.users u
      left join public.customers c on c.id = u.id
     where u.deleted_at is null
       and u.email_confirmed_at is not null
       and u.email <> ''
       and c.email is null
       and (c.id is null
            or not exists (select 1 from public.customers other where lower(other.email) = lower(u.email)))
     order by u.created_at, u.id
  loop
    begin
      perform public.sync_customer(found_row.id);
      if found_row.id <> all (mended)
         and exists (select 1 from public.customers c
                      where c.id = found_row.id and (found_row.missing or c.email is not null)) then
        mended := mended || found_row.id;
      end if;
    exception when others then
      raise warning 'customers: no repair for user %, sqlstate %', found_row.id, sqlstate;
    end;
  end loop;

  return cardinality(mended);
end;
$$;

revoke execute on function public.repair_customers() from public, anon, authenticated, service_role;
grant execute on function public.repair_customers() to service_role;

-- Rows made under the old rules.
select public.repair_customers();
