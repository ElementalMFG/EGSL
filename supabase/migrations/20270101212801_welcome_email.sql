-- Sign-in and accounts (006): a welcome email, once for each new account (FR-015, R-353).
--
-- Here and not in our server: the row of customers appears once, when the address is confirmed, whether by a code, a
-- link, a provider or a direct call to the service.
--
-- Takes no lock of a person: it only adds a job (see the comment on lock_person()).
create function public.welcome_customer() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- repair_customers() can also make the row of an old account anew, when the job that had the key is long deleted.
  if exists (select 1 from auth.users u
              where u.id = new.id and u.email_confirmed_at > now() - interval '7 days') then
    perform public.enqueue_job('welcome', 'welcome:' || new.id, jsonb_build_object('user_id', new.id));
  end if;
  return null;
exception when others then
  -- This runs inside signing in, which a missing email must not stop.
  raise warning 'welcome: no job for user %, sqlstate %', new.id, sqlstate;
  return null;
end;
$$;

revoke execute on function public.welcome_customer() from public, anon, authenticated, service_role;

create trigger customer_is_welcomed after insert on public.customers
  for each row execute function public.welcome_customer();
