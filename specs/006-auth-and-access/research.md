# Research: Sign-in and accounts

Broad evidence, with sources: `.specify/assessments/006-auth-and-access/research.md`. This file holds the decisions for building. "Trial" means run on 2027-01-01 against a throwaway copy of the sign-in service (Auth v2.200.0) with the robot check on.

## R1: The trial of FR-029: passed

| Question                                                          | Result                                                                                                                                                                                                                |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Direct calls with the public key, right passwords, real addresses | 24 of 24 refused with `captcha_failed`: password, sign-up, reset, code, link, resend (4 each)                                                                                                                         |
| The same through our server with the secret key                   | password, link and reset work; no robot token needed                                                                                                                                                                  |
| Direct guessing of an emailed code                                | the 31st try in 5 minutes from one address gets 429. Eight digits, one hour. Someone with about 2,800 addresses would have 1% an hour on one account; to be measured with IPv6 (T046) and told to the owner           |
| Direct guessing of an app code                                    | the same per address, but **no limit across many addresses**. Closed by R3                                                                                                                                            |
| Direct change of address by a signed-in person                    | accepted by the service, stays unconfirmed, and nothing is sent (R2). The answer `email_exists` tells a signed-in customer that an address has an account. The service offers no way to close this; told to the owner |
| Visitor addresses through `sb-forwarded-for` with the secret key  | visitor A is stopped at try 32, visitor B has a count of their own                                                                                                                                                    |

**Guessing of emailed codes, measured (T046, 2027-01-01):** 100 wrong codes sent straight to the service took 0.12 s, and the right one still worked afterwards. The service counts each full IPv6 address separately, so somebody with very many addresses is not stopped. At the local speed that is about 3% an hour for one account while a code is waiting. An admin account also needs the password and an app code. The owner was told, was offered ten digits (the service's maximum, 100 times harder), and **decided on 2027-01-01 to keep eight**. 018 measures the limits of the hosted service.

**Open until production exists:** the same trial on the hosted service, where forwarding and the robot check are switched on by hand. 018 repeats it. The Supabase command line cannot switch forwarding on locally, so locally only our own limits count per visitor.

## R2: We send every email; the service only makes the code

- **Decision**: `auth.admin.generateLink()` gives the eight-digit code and the link's hash without sending anything. Our server sends the email with Resend and react-email. Supabase gets no mail service.
- **Trial**: works for a new, a known and an unconfirmed address; 0 emails left the service; a link works once; a newer code ends the older one; five wrong tries do not end the code. For an account prepared with a stranger's password, the code signs in and the password no longer works.
- **Rationale**: one look, one log, one daily count (FR-025, FR-028), no second set of templates, and direct calls can send nothing. A reset for an unknown address is an error of the service, which we swallow.
- **Alternatives**: the service's own SMTP with HTML templates (two places for emails, no count); its send-email hook (an answer from our site for each email, and a hook secret).
- **The hook `auth_sends_nothing` is switched on.** Without a mail service, the hosted Supabase would use its own built-in one for team members' addresses, and changing an address or asking for re-confirmation has no robot check. With the hook the service can send nothing at all.
- **Before a code is sent** for an address whose account is not confirmed and has an identity other than email, that account is deleted and made again. A stranger can have prepared it with a provider that claims the address (US3.8); the identity would survive the code.
- **Codes are never stored or logged.** An email with a code is sent at once and not repeated by the job runner; its log row says only kind, time and result. "Send again" is the retry.

## R3: An admin session counts only when our server has registered it

- **Decision**: table `admin_sessions`. After password and app code were checked **by our server**, it writes the session's id, with the app used. Registration checks the facts again in `auth` (data-model.md), so no caller can register an email-link session or an old one. `is_admin()` is true only when: the token is `aal2`; the person is in `admin_users`; the row exists, is at most 12 hours old, was used in the last 2 hours and belongs to a session that still exists in `auth.sessions`.
- **Rationale**: one rule closes four holes: app codes guessed by direct calls, apps added by direct calls, late sign-out (a token lives an hour), and the time limits, all in the database (FR-002, SC-002, SC-009).
- **Three times, not one**: start of the session (12 hours), last use (2 hours), last fresh code (two minutes, used up by one change).
- **App codes**: a per-person cap of 50 wrong codes an hour over all visitors, with the admin's marked browser exempt; the same code is accepted once.
- **Passwords of admins**: the service refuses a new password without the app code once an app exists. So a reset asks an admin for the app code first, and the password is always set with the person's own token, never with the secret key (which would end every session and let a mailbox reader change it).
- **Set-up** belongs to the session that gave the code. `admin_apps` names the factors added through our page after the set-up code. The sign-in accepts only those.
- **Alternatives**: reading the method list (`amr`) of the token (cannot tell our page from a direct call); the service's hooks (Team plan).

## R4: One server module talks to the service

- **Decision**: the secret key for sign-in stays inside the sign-in module: only `lib/auth/service-client.ts` makes the client, and only files of `lib/auth/` named in `tests/auth/guards.test.ts` use it (`service.ts`, `admin-apps.ts`, `providers.ts`, `visit.ts`, `session.ts`, because a renewal names the visitor, and `robots.ts`, which counts the tries of a visitor and hands out only yes or no). Every form is a Server Action or a plain form post; the browser never calls the service. Session cookies are written by `@supabase/ssr`, `HttpOnly`, `SameSite=Lax`, `Secure` in production. The library's own defaults (400 days, readable by scripts) are overridden in every `setAll`, also in `lib/supabase/server.ts` and `proxy.ts`. "Stay signed in" is a cookie of its own; without it, the session cookies get no end date, at each renewal too. Data is read with the person's own token under RLS.
- `lib/supabase/client.ts` (browser client) is removed: nothing uses it, and `HttpOnly` cookies rule it out.
- A lint rule lets only the files named in constitution VII import the secret key client.

## R5: Who is asking

- **Decision**: `proxy.ts` renews the session, sets the no-store headers and guards `/customer` and `/admin`: signed out goes to `/login?next=…`; signed in without admin membership is rewritten to a path that does not exist, so the status is a real 404 (`notFound()` after streaming has begun answers 200); tested for page loads and in-app moves. It runs on every page that shows the header, because a Server Component cannot save a renewed token. Each page, action and route also calls `requireUser()` or `requireAdmin()` from `lib/auth/access.ts`, which use `getClaims()` and `my_access()`. RLS is the last guard.
- `next` is accepted only when it is a path of this site: parsed with the `URL` class against our own origin, no `//`, no backslash, no control characters, same origin afterwards.
- A test lists every `page.tsx`, `route.ts` and `"use server"` function and fails when one is neither on the public list nor calls a guard.

## R6: Limits, marks and the pause

- **Decision**: one database function, `sign_in_gate()`, decides in a transaction with an advisory lock per address, so 20 tries at once count as 20. The event is written as `open` before the check and counts as wrong until its result is known. It reads `sign_in_events`. A browser mark is a random value in a cookie for 400 days; the database keeps only its hash with the person.
- Addresses without an account are kept as a keyed hash. The key is `AUTH_HASH_KEY` in the environment.
- Visitor: `x-vercel-forwarded-for` only on Vercel (`VERCEL=1`), `x-forwarded-for` only when `TRUST_PROXY_HEADER=1`. Otherwise everybody shares one count: an action cannot see the connection. IPv6 counts as its /64.

## R7: The same answer and the same time

- **Decision**: the limits and a health check of the service run first, so "used up" and "down" can be said honestly and do not depend on the address. Then the form answers, and only `generateLink` and the sending run in `after()`. When the limit per address is reached, `generateLink` is not called, because it would end the code the person already has. Password answers wait until at least 600 ms have passed, whatever the result.
- The measured limit is SC-003, a test of 50 tries each.

## R8: Robots

- **Decision**: two Turnstile keys. One protects the service; no page shows its public half. The other stands on our forms, and only when a visitor looks suspicious: three failed tries or three email requests in an hour, and for everybody once 50 emails were asked for that day, whether or not the address is known. Half of the email limits count when the check was due and not passed, as always without scripts, or when nobody can say whether it was due. Our server decides that at the press. The limit of ten wrong passwords counts for everybody without a passed check.
- Without keys (development, tests) the widget is off and the stricter limits count. Cloudflare publishes test keys for both outcomes; the tests use them, with a stand-in for its answer.

## R9: Providers

- **Google, Microsoft**: server redirect with PKCE, back to `/auth/callback`. Microsoft needs `xms_edov`; the database refuses to store an identity without a proven address (trigger `refuse_unproven_identity`), because the service would join it to an existing account before our callback hears of it. The sign-in is undone as a whole and the person is offered the email link.
- **Apple: postponed by the owner on 2027-01-01**; the work is in f9d8747 and fe8cf46, taken out again by the migration `apple_is_postponed`. What it must fulfil:
  - Apple stays switched off at the service, and the trigger goes on refusing its identities: the service calls every address of Apple verified, and anybody can call it directly. So never `signInWithIdToken`.
  - Our server checks the token: RS256 only, Apple's key by `kid` (a pause between fetches for unknown ones), issuer, audience, end, and a nonce from a sealed cookie that counts once. Apple's documents say nothing of hashing the nonce; only a real trial shows how it comes back. An address that is missing or not `email_verified` (true or "true") leads to the email link.
  - Then `generateLink` and `verifyOtp` open the session of that address in the same request. Before any cookie is saved, its mark in `auth.mfa_amr_claims` changes from `otp` to `oauth` and the session is renewed, or it is ended: otherwise a direct `PUT /user` sets a password without the current one (tried with v2.200.0). On the hosted service, first check that role `postgres` may do this.
  - `otp_expired` and `user_banned` mean "start again". The person is told once of each new Apple account, known by its `sub`, and again after a change of address.
  - From the review: a direct `PUT /user` with an Apple session needs a flow of its own; refuse addresses that are not ASCII before they are lowercased (U+212A becomes k); the nonce counts once per browser only; pause between fetches of Apple's keys also after one that failed; test the refused redirect and the time limit.
  - Somebody who changed their address with us and comes with Apple's old one gets a new, empty account: the page says so. Emails to hidden addresses need our domain registered with Apple.
- A provider shows only when its switch is set: `AUTH_PROVIDERS=google,azure`.
- **Tests**: Supabase lets the address of the Microsoft provider be changed, so a small stand-in server plays Microsoft. Google uses the same code and is tried by hand.

## R10: Jobs

- **Decision**: table `jobs` with a unique key, state, tries, next try, last error. `claim_jobs()` takes due rows with `SKIP LOCKED`. Pauses: 1, 5, 30 minutes, 2, 12 hours; then `failed`. The job's key goes to Resend as idempotency key, which covers 24 hours; the whole series ends within 15 hours.
- `POST /api/jobs/tick` runs what is due; header `Authorization: Bearer <JOBS_SECRET>`, compared in constant time. An email someone waits for is tried in the same request through `after()`.
- **Clock**: Supabase Cron calls the route every 5 minutes. It needs the production address, so 018 switches it on; locally `npm run jobs:tick`.

## R11: Emails

- **Decision**: `react-email` 6 (constitution) and the `resend` package already installed. `lib/email/send.ts` has two ways out: Resend, or the local mail catcher over its web address (`MAILPIT_URL`), which needs no package. Outside production, and without either, sending fails loudly.
- Daily allowance: a setting, 100 by default. It goes by the UTC day, as the quota of Resend does (its documentation, 2027-01-01: "a UTC calendar day"; emails received through Resend count too); limits for a visitor or a person go by the day of the business. Each attempt is counted in `email_log`. At 80 a job tells every admin; 15 before the end, emails asked for by strangers stop: 10 are kept for warnings about pauses, 5 for admins. For a visitor who did not pass the check against robots when it was due (`p_strict`) they stop 20 earlier, so that those visitors cannot take the whole day from the others. Without Turnstile keys that is everybody: 65 of 100. With a small allowance, strangers always get at least a quarter of it, and below 40 the warnings get a quarter at most. Below 5 the alarm itself can go over it: such a value makes no sense. Requests count, not only emails sent, so that the moment does not tell whether an address is known.
- Notices that people cause about their own account (`new_device`, `password_changed`, `provider_added`) are queued at most three times a UTC day for each kind and person (`tell_person()`). They count as used emails, so without this one account that signs in from ever new browsers could use up the day for everybody. The history has every event.

## R12: Testing

- pgTAP for tables, rules and functions; Vitest for the module, with the service mocked at its edge; Playwright for the flows.
- **The flows need the real service**, so they have a configuration of their own: `playwright.accounts.config.ts`, against the local stack and the mail catcher, one worker per project because limits are shared. The existing browser tests keep their stand-in.
- **CI**: one more part, `accounts`, in the `browsers` job, with `supabase start`. The gate job already waits for every part. The file needs the owner's unlock.
- App codes in tests are calculated (RFC 6238) with Node's crypto, no package.

## R13: What the audit log keeps

- **Decision**: a second trigger function, `audit_changes()`, writes only the names of changed columns. `customers` uses it. Set-up codes, browser marks, sessions and jobs are not audited.

## R14: Leaving, and what stays behind

- Signing out is a plain form post to a route, followed by a full page load. Next keeps recently visited pages hidden in the browser; a full load drops them. Password and code fields are emptied when a page is hidden.
- The link in the new-device email is ours, not the service's: a sealed value (person, purpose, 7 days) that can only sign out. The new password then goes through the normal reset. The email about a changed password has the same link. It can be used again until it ends; nothing remembers used links.
- A new address by staff (FR-021) also has a link of ours: customer, staff, old and new address, sealed for one hour, and sent only to the new mailbox, so the press proves it. It is over once the address is no longer the old one, or the staff member no admin any more. The service's own token for this does not fit the link it gives out.
- Two limits of the press that stay. The address is set by the service and the rest by `change_customer_email()`, so they are not one step: if our server dies in between, the new address counts, but old devices stay signed in, linked providers stay, the old address is not told and the record lacks the change. Staff then see the new address in the search and can send a reset, which signs out the devices. And an account with the new address that was never confirmed cannot be told from a fault ("try again"), until the clean-up removes it after 7 days.
- The address that an email went to waits in a sealed cookie for two hours: one more than the code, so that the page can say that the code is too old and still has the address (spec, edge cases). Signing in by the code or the link drops it, and so does signing out, because others may use the computer too.
- `/auth/confirm` moves the token from the address into a sealed cookie at once and redirects to the clean address, with `Referrer-Policy: no-referrer`. After signing in, the page says whose account it is, because a stranger can send a link to their own.
- Text typed into a form when the session ends is kept in `sessionStorage` per form, without passwords and codes, and removed after sending. `lib/auth/keep-form.ts` holds it; later features use it.

## R15: Review of this design

Independent review on 2027-01-01, before the database was built: 4 holes and 23 gaps, all worked in above, and two limits that stay and are told to the owner (R1: `email_exists` for signed-in customers, guessing of emailed codes from thousands of addresses).
