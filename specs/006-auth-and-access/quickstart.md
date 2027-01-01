# Quickstart: check sign-in and accounts

## Prerequisites

`npx supabase start`, `npx supabase db reset`, `.env.local` from `.env.example` ([contracts/env.md](./contracts/env.md)). Mail: http://127.0.0.1:54324.

## Automatic checks

1. `npm run check`, `npm run test:db`.
2. `npm run test:e2e` (pages, look, accessibility, with the stand-in).
3. `npm run test:accounts` (the flows, with the real service and the mail catcher).

## By hand

1. Register, sign out, sign in with a code, a link and a password; reset and change the password. Once with scripts off.
2. `npm run --silent admin:grant -- <address>` prints a set-up code. Sign in, give the code, add two apps, open `/admin`.
3. Way back 1: remove one app and add another. Way back 2: a second admin resets the first. Way back 3: [docs/runbooks/admin-lockout.md](../../docs/runbooks/admin-lockout.md), from the text only, with a clock. Write date and minutes into the file.
4. Stop the service (`docker stop supabase_auth_eg-platform`): public pages work, `/login` says so. Start it again.
5. `npm run jobs:tick` twice: no email comes twice.

## Before launch (018)

The first request of a link from an email still has its token in the address (`/auth/confirm?token=…`); only the redirect after it takes it out. Check what the host's request log keeps of addresses, for how long and who reads it (FR-025). A token is worth nothing once it is used, or after an hour.

The trial of research R1 on the hosted service; each real provider once; emails to real inboxes; the clock of research R10.

Providers on the hosted service, before any is offered:

1. The migrations apply, and the trigger is enabled. This gives `O`:
   `select tgenabled from pg_trigger where tgname = 'refuse_unproven_identity' and tgrelid = 'auth.identities'::regclass;`
2. No row from before breaks the rule. Look at what this lists; it should be nothing, and each Microsoft row needs its proof:
   `select id, provider, identity_data -> 'email_verified', identity_data #> '{custom_claims,xms_edov}' from auth.identities where provider <> 'email' and identity_data <> '{}';`
3. The optional claim `xms_edov` is switched on in Entra. A work account and a personal account were both tried.
4. Direct calls with an unproven address are refused, and the account with that address has no new identity or session.
5. Manual linking is off. At the service only email and the providers in use are on; Apple, phone and anonymous stay off, also when our site offers Apple.
6. After every update of the service: `npm run test:accounts -- provider-identity`. Our server knows its refusals by their wording.
7. Before Apple is offered: the role `postgres` may change the marks of sessions. This gives `t`: `select has_table_privilege('postgres', 'auth.mfa_amr_claims', 'update');` Then sign in by Apple and send `PUT /auth/v1/user` with the token and a new password: `current_password_required`. Repeat this after every update of the service.
