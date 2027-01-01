-- Sign-in and accounts (006): signing in with Apple is postponed until after launch (owner, 2027-01-01; research R9).
-- This takes out what only Apple used. The refusal of its identities stays.
drop trigger apple_ends_with_address on auth.users;
drop function public.forget_apple_accounts();
drop function public.open_apple_session(uuid, uuid, text, boolean, text);
drop table public.apple_accounts;

comment on function public.refuse_unproven_identity() is
  'Trigger on auth.identities: stores an identity of Google or Microsoft only with an address that the provider proved. Apple is not offered, and neither are phones or other providers: their identities are refused. Apple must stay in this refusal even when it is offered one day, as the service calls every address of Apple verified (research R9). {} is what soft deletion leaves. Takes no locks.';
