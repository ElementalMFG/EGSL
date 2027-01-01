# Research: Sign-in and accounts

Broad evidence, with sources: `.specify/assessments/006-auth-and-access/research.md`. This file holds the decisions for building. "Trial" means run on 2027-01-01 against a throwaway copy of the sign-in service (Auth v2.200.0) with the robot check on.

## R1: The trial of FR-029: passed

| Question                                                          | Result                                                                                        |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Direct calls with the public key, right passwords, real addresses | 24 of 24 refused with `captcha_failed`: password, sign-up, reset, code, link, resend (4 each) |
| The same through our server with the secret key                   | password, link and reset work; no robot token needed                                          |
| Direct guessing of an emailed code                                | the 31st try in 5 minutes from one address gets 429. Eight digits, one hour: no real chance   |
| Direct guessing of an app code                                    | the same per address, but **no limit across many addresses**. Closed by R3                    |
| Direct change of address by a signed-in person                    | accepted by the service, but it sends nothing (R2), and it stays unconfirmed                  |
| Visitor addresses through `sb-forwarded-for` with the secret key  | visitor A is stopped at try 32, visitor B has a count of their own                            |

**Open until production exists:** the same trial on the hosted service, where forwarding and the robot check are switched on by hand. 018 repeats it. The Supabase command line cannot switch forwarding on locally, so locally only our own limits count per visitor.

## R2: We send every email; the service only makes the code

- **Decision**: `auth.admin.generateLink()` gives the eight-digit code and the link's hash without sending anything. Our server sends the email with Resend and react-email. Supabase gets no mail service.
- **Trial**: works for a new, a known and an unconfirmed address; 0 emails left the service; a link works once; a newer code ends the older one; five wrong tries do not end the code. For an account prepared with a stranger's password, the code signs in and the password no longer works.
- **Rationale**: one look, one log, one daily count (FR-025, FR-028), no second set of templates, and direct calls can send nothing. A reset for an unknown address is an error of the service, which we swallow.
- **Alternatives**: the service's own SMTP with HTML templates (two places for emails, no count); its send-email hook (an answer from our site for each email, and a hook secret).
- **Codes are never stored or logged.** An email with a code is sent at once and not repeated by the job runner; its log row says only kind, time and result. "Send again" is the retry.

## R3: An admin session counts only when our server has registered it

- **Decision**: table `admin_sessions`. After password and app code were checked **by our server**, it writes the session's id. `is_admin()` is true only when: the token is `aal2`; the person is in `admin_users`; the row exists, is at most 12 hours old, was used in the last 2 hours and belongs to a session that still exists in `auth.sessions`.
- **Rationale**: one rule closes four holes: app codes guessed by direct calls, apps added by direct calls, late sign-out (a token lives an hour), and the time limits, all in the database (FR-002, SC-002, SC-009).
- **Set-up**: `admin_apps` names the factors added through our page after the set-up code. The sign-in accepts only those.
- **Alternatives**: reading the method list (`amr`) of the token (cannot tell our page from a direct call); the service's hooks (Team plan).

## R4: One server module talks to the service

- **Decision**: `lib/auth/service.ts` is the only file with the secret key for sign-in. Every form is a Server Action or a plain form post; the browser never calls the service. Session cookies are written by `@supabase/ssr`, `HttpOnly`, `SameSite=Lax`, `Secure` in production. Data is read with the person's own token under RLS.
- `lib/supabase/client.ts` (browser client) is removed: nothing uses it, and `HttpOnly` cookies rule it out.
- A lint rule lets only the files named in constitution VII import the secret key client.

## R5: Who is asking

- **Decision**: `proxy.ts` renews the session, sets the no-store headers and guards `/customer` and `/admin`: signed out goes to `/login?next=…`; signed in without admin membership gets the "not found" page with status 404. Each page, action and route also calls `requireUser()` or `requireAdmin()` from `lib/auth/access.ts`, which use `getClaims()` and `my_access()`. RLS is the last guard.
- `next` is accepted only when it is a path of this site: parsed with the `URL` class against our own origin, no `//`, no backslash, no control characters, same origin afterwards.
- A test lists every `page.tsx`, `route.ts` and `"use server"` function and fails when one is neither on the public list nor calls a guard.

## R6: Limits, marks and the pause

- **Decision**: one database function, `sign_in_gate()`, decides in a transaction with an advisory lock per address, so 20 tries at once count as 20. It reads `sign_in_events`. A browser mark is a random value in a cookie for 400 days; the database keeps only its hash with the person.
- Addresses without an account are kept as a keyed hash. The key is `AUTH_HASH_KEY` in the environment.
- Visitor: the address that Vercel reports (`x-vercel-forwarded-for`, else `x-forwarded-for` only when `TRUST_PROXY_HEADER=1`, else the connection). IPv6 counts as its /64.

## R7: The same answer and the same time

- **Decision**: forms that send an email answer at once; the work runs in `after()`. Password answers wait until at least 600 ms have passed, whatever the result.
- The measured limit is SC-003, a test of 50 tries each.

## R8: Robots

- **Decision**: two Turnstile keys. One protects the service; no page shows its public half. The other stands on our forms, and only when a visitor looks suspicious: three failed tries or three email requests in an hour. Without scripts there is no widget; then half of the limits count.
- Without keys (development, tests) the widget is off and the stricter limits count. Cloudflare publishes test keys for both outcomes; the tests use them, with a stand-in for its answer.

## R9: Providers

- **Google, Microsoft**: server redirect with PKCE, back to `/auth/callback`. Microsoft needs `xms_edov`; without a confirmed address the account is removed again and the person is offered the email link.
- **Apple**: its script on the page, the token goes to our server, `signInWithIdToken`. Proven only with a membership; until then behind its switch, tested with a stand-in. If the real trial fails: the redirect way, as above, with a key and the warning of FR-012.
- A provider shows only when its switch is set: `AUTH_PROVIDERS=google,azure,apple`.
- **Tests**: Supabase lets the address of the Microsoft provider be changed, so a small stand-in server plays Microsoft. Google uses the same code and is tried by hand.

## R10: Jobs

- **Decision**: table `jobs` with a unique key, state, tries, next try, last error. `claim_jobs()` takes due rows with `SKIP LOCKED`. Pauses: 1, 5, 30 minutes, 2, 12 hours; then `failed`. The job's key goes to Resend as idempotency key, which covers 24 hours; the whole series ends within 15 hours.
- `POST /api/jobs/tick` runs what is due; header `Authorization: Bearer <JOBS_SECRET>`, compared in constant time. An email someone waits for is tried in the same request through `after()`.
- **Clock**: Supabase Cron calls the route every 5 minutes. It needs the production address, so 018 switches it on; locally `npm run jobs:tick`.

## R11: Emails

- **Decision**: `react-email` 6 (constitution) and the `resend` package already installed. `lib/email/send.ts` has two ways out: Resend, or the local mail catcher over its web address (`MAILPIT_URL`), which needs no package. Outside production, and without either, sending fails loudly.
- Daily allowance: a setting, 100 by default. Each attempt is counted in `email_log`. At 80 a job tells every admin; at 100 emails asked for by strangers stop, and the last 5 are kept for admins.

## R12: Testing

- pgTAP for tables, rules and functions; Vitest for the module, with the service mocked at its edge; Playwright for the flows.
- **The flows need the real service**, so they have a configuration of their own: `playwright.accounts.config.ts`, against the local stack and the mail catcher, one worker per project because limits are shared. The existing browser tests keep their stand-in.
- **CI**: one more part, `accounts`, in the `browsers` job, with `supabase start`. The gate job already waits for every part. The file needs the owner's unlock.
- App codes in tests are calculated (RFC 6238) with Node's crypto, no package.

## R13: What the audit log keeps

- **Decision**: a second trigger function, `audit_changes()`, writes only the names of changed columns. `customers` uses it. Set-up codes, browser marks, sessions and jobs are not audited.
