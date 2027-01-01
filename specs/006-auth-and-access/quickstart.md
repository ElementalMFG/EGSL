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

The trial of research R1 on the hosted service; each real provider once; emails to real inboxes; the clock of research R10.
