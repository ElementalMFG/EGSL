-- Sign-in and accounts (006): which identities of providers the database stores, round 1 of the review.
--
-- Apple: none. The service (v2.200.0, parseAppleIDToken) calls every address of Apple verified, also when Apple's
-- own token says email_verified false. So its word proves nothing, and anybody can hand it a token without our
-- server. Our server checks Apple's token itself and opens the session with a link that it makes and uses up in
-- the same request (specs/006 research R9). The service's own way for Apple stays switched off, and this holds if
-- somebody switches it on.
--
-- Soft deletion: the service empties identity_data to {} and then replaces provider_id by a hash that holds the
-- account's id. That row has no address and no id that a provider gives out, so no sign-in finds it again.
create or replace function public.refuse_unproven_identity() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.identity_data = '{}' then
    return new;
  end if;
  -- A list of what is right, so that a provider that is switched on later is refused until somebody thought about
  -- it. The names are exact: the service also answers to "AZURE" and stores the name as the caller wrote it.
  -- 'apple' and 'phone' are left out on purpose: see above, and we offer no way in by phone.
  if coalesce(
       new.provider in ('google', 'azure')
       and new.identity_data ->> 'email' <> ''
       and new.identity_data -> 'email_verified' = 'true'
       and (new.provider <> 'azure'
            or new.identity_data #> '{custom_claims,xms_edov}' in ('true', '"1"', '"true"')),
       false) then
    return new;
  end if;
  -- An error, as the service would sign the person in if the row were only left out. It undoes everything of this
  -- sign-in, also a new account. finishProvider() in lib/auth/providers.ts knows this sentence.
  raise exception 'the provider did not confirm this address' using errcode = 'check_violation';
end;
$$;

comment on function public.refuse_unproven_identity() is
  'Trigger on auth.identities: stores an identity of Google or Microsoft only with an address that the provider proved, and none of Apple, a phone or any other provider, on purpose. {} is what soft deletion leaves. Takes no locks.';

-- As before, and also when a row goes to another account.
create or replace trigger refuse_unproven_identity
  before insert or update of user_id, provider, identity_data on auth.identities
  for each row when (new.provider <> 'email')
  execute function public.refuse_unproven_identity();
