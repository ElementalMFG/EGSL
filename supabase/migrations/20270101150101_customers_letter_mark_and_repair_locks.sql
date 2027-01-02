-- Customers, last points of the review (sign-in and accounts, 006): one more character that turns the
-- direction of the text, and a repair that never waits for an account that is being changed.

-- U+061C, the Arabic letter mark, belongs to the characters of customers_*_is_readable. Beside those
-- constraints, not in them: replacing them would mean dropping them first.
alter table public.customers
  add constraint customers_name_without_letter_mark check (name !~ '\u061c'),
  add constraint customers_phone_without_letter_mark check (phone !~ '\u061c'),
  add constraint customers_company_without_letter_mark check (company !~ '\u061c');

-- As before, and U+061C goes from a provider's name too.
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
                 '[\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]', '', 'g'),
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

comment on function public.follow_auth_user() is
  'Stops no sign-in, except when the statement is cancelled (57014, a timeout): "others" does not include '
  'that, on purpose. Catching it would let a statement run on that somebody has given up. '
  'The same holds for repair_customers().';

-- Mends rows that differ from auth.users, and returns how many. Part of the regular clean-up. Two accounts
-- with one address are no fault: the one without it is left alone until the address is free.
--
-- Deleting a person, or changing their address, locks auth.users first and customers second. So does this,
-- or both would wait for each other. Accounts that somebody is changing at this moment are skipped: that
-- change brings the row up to date itself, or the next run does. At most 500 of each kind in one run, so that
-- nobody waits long at sign-in for the locks; the next run goes on.
create or replace function public.repair_customers() returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_row record;
  account record;
  mended uuid[] := array[]::uuid[];
begin
  -- First what must go, so that every address left behind is free for its owner.
  for found_row in
    select c.id
      from public.customers c
      join auth.users u on u.id = c.id
     where u.deleted_at is not null
        or (c.email is not null
            and c.email is distinct from
                case when u.email_confirmed_at is not null then nullif(lower(u.email), '') end)
     order by c.id
     limit 500
  loop
    begin
      -- Read again under the lock: the list above may be out of date by now.
      select u.deleted_at is not null as deleted,
             case when u.email_confirmed_at is not null then nullif(lower(u.email), '') end as address
        into account
        from auth.users u
       where u.id = found_row.id
         for share skip locked;
      continue when not found;

      if account.deleted then
        delete from public.customers c where c.id = found_row.id;
      else
        update public.customers c set email = null
         where c.id = found_row.id and c.email is not null and c.email is distinct from account.address;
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
     limit 500
  loop
    begin
      perform 1 from auth.users u where u.id = found_row.id for share skip locked;
      continue when not found;

      -- It reads the account again itself.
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
