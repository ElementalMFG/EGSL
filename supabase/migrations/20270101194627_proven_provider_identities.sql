-- Sign-in and accounts (006, US4 scenario 3, US3 scenario 8): the database stores no identity of a provider whose
-- address is not proven.
--
-- Why here: the sign-in service joins a Microsoft account to the existing account with the same address before our
-- server hears of it, and anybody can send a browser through the service without our server. Microsoft lets
-- every company write any address into its accounts. Only the claim xms_edov says that the company owns the domain,
-- and the service takes an address WITHOUT that claim for confirmed (v2.200.0, AzureIDTokenClaims.IsEmailVerified).
--
-- What the service stores: its own judgement in identity_data.email_verified, always a boolean, and for Microsoft
-- the claim as it came in identity_data.custom_claims.xms_edov: true, "1" or "true" when it is proven.
create function public.refuse_unproven_identity() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- A list of what is right, so that a provider that is switched on later is refused until somebody thought about
  -- it. The names are exact: the service also answers to "AZURE" and stores the name as the caller wrote it.
  if coalesce(
       new.provider in ('google', 'apple', 'azure')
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

revoke execute on function public.refuse_unproven_identity() from public, anon, authenticated, service_role;

comment on function public.refuse_unproven_identity() is
  'Trigger on auth.identities: an identity of a provider is stored only with an address that the provider proved.';

-- Also when it changes: the service writes identity_data anew at every sign-in, and looks for the account of an
-- address among the identities too. An unproven address there would lead its owner into a stranger's account.
-- 'email' is our own way in, where a code or link proves the address after the identity is made.
create trigger refuse_unproven_identity
  before insert or update of provider, identity_data on auth.identities
  for each row when (new.provider <> 'email')
  execute function public.refuse_unproven_identity();
