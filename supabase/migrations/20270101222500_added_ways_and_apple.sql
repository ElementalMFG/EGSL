-- Sign-in and accounts (006): the person is told when a way to sign in is added to their account (US4 scenario 2),
-- and sessions that our server opens for Apple (research R9).

-- Apple accounts -----------------------------------------------------------------------------------

-- Apple has no identity at the sign-in service, so this table remembers who came by Apple, for the account page and
-- so that the email about a new way goes out once. Nobody is signed in by it: that goes by the proven address.
create table public.apple_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- `sub` of Apple's token: the same for this person on all our pages, and for nobody else.
  apple_id text not null check (char_length(apple_id) between 1 and 255),
  created_at timestamptz not null default now(),
  unique (user_id, apple_id)
);

alter table public.apple_accounts enable row level security;

-- Names of columns only, so never Apple's id.
create trigger audit after insert or update or delete on public.apple_accounts
  for each row execute function public.audit_changes('id');

-- Only functions write it. The person sees that there is one, not Apple's id.
revoke all on table public.apple_accounts from public, anon, authenticated, service_role;
grant select (id, user_id, created_at) on table public.apple_accounts to authenticated;

create policy "people read their own apple accounts" on public.apple_accounts
  for select to authenticated
  using (user_id = (select auth.uid()) and (select public.session_is_live()));

-- A new address ends all ways in by a provider, as change_customer_email() does with the identities. Here, so that it
-- holds however the address changes, also by soft deletion. The update has locked the person already.
create function public.forget_apple_accounts() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.apple_accounts a where a.user_id = new.id;
  return null;
end;
$$;

revoke execute on function public.forget_apple_accounts() from public, anon, authenticated, service_role;

create trigger apple_ends_with_address
  after update of email on auth.users
  for each row when (lower(old.email) is distinct from lower(new.email))
  execute function public.forget_apple_accounts();

-- For our server, between verifyOtp() and the first cookie, and before the session is renewed.
--
-- To the service a session from a link looks like one of somebody who forgot the password: v2.200.0 then sets a new
-- one without the current one, also by a direct call. Apple proves the address but is no such email, so the session
-- gets the mark of a provider. Everything else makes this an error, and our server ends the session.
create function public.open_apple_session(
  p_user uuid,
  p_session uuid,
  p_apple_id text,
  p_is_new boolean,
  p_name text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  link_id uuid;
begin
  -- First, as in every change to somebody's sessions: see the comment on it.
  perform public.lock_person(p_user);

  update auth.mfa_amr_claims c set authentication_method = 'oauth'
    from auth.sessions s
   where s.id = p_session and s.user_id = p_user
     and c.session_id = s.id and c.authentication_method = 'otp';
  if not found
     or exists (select 1 from auth.mfa_amr_claims c
                 where c.session_id = p_session and c.authentication_method <> 'oauth') then
    raise exception 'this is no session from a link' using errcode = '55000';
  end if;

  begin
    insert into public.apple_accounts (user_id, apple_id) values (p_user, p_apple_id)
    on conflict (user_id, apple_id) do nothing
    returning id into link_id;
    -- The welcome email is enough for a new account.
    if link_id is not null and p_is_new is not true then
      perform public.enqueue_job('provider_added', 'provider_added:' || link_id,
        jsonb_build_object('user_id', p_user, 'provider', 'apple'));
    end if;
  exception when others then
    -- Undoes the row too, so the next sign-in tries again. It must not stop this one.
    raise warning 'apple: no note for user %, sqlstate %', p_user, sqlstate;
  end;

  if p_is_new and p_name is not null then
    begin
      update public.customers c set name = p_name where c.id = p_user and c.name is null;
    exception when others then
      -- A name that the rules of the table refuse is left out.
      raise warning 'apple: no name for user %, sqlstate %', p_user, sqlstate;
    end;
  end if;
end;
$$;

revoke execute on function public.open_apple_session(uuid, uuid, text, boolean, text)
  from public, anon, authenticated, service_role;
grant execute on function public.open_apple_session(uuid, uuid, text, boolean, text) to service_role;

-- Google and Microsoft -----------------------------------------------------------------------------

-- Here and not in our server: the service joins an identity to an account also after a direct call.
--
-- The service makes a new account, adds the identity and only then confirms the address. So an account with a
-- confirmed address was there before. One that was never confirmed gets the welcome email instead.
--
-- Takes no lock of a person: it only adds a job (see the comment on lock_person()).
create function public.tell_added_provider() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from auth.users u where u.id = new.user_id and u.email_confirmed_at is not null) then
    perform public.enqueue_job('provider_added', 'provider_added:' || new.id,
      jsonb_build_object('user_id', new.user_id, 'provider', new.provider));
  end if;
  return null;
exception when others then
  -- This runs inside signing in, which a missing email must not stop.
  raise warning 'provider_added: no job for user %, sqlstate %', new.user_id, sqlstate;
  return null;
end;
$$;

revoke execute on function public.tell_added_provider() from public, anon, authenticated, service_role;

create trigger added_provider_is_told
  after insert on auth.identities
  for each row when (new.provider in ('google', 'azure') and new.identity_data <> '{}')
  execute function public.tell_added_provider();
