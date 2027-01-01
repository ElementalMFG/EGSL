# Evidence: sign-in and accounts (006 with 033)

Written 2026-12-31 from our documents, the old app's code (read, not run) and official documentation. One spec, plan and PR for both features.
Labels: **[D]** official documentation, **[S]** source of the Auth server we run (v2.200.0), **[L]** seen on our local stack, **[?]** not confirmed.

## 0. In short

- Supabase Auth does nearly all of it on the free plan. We build pages, a route guard, two or three tables, a few database functions, emails and one admin page.
- Three choices shape the spec: how our server calls Auth (4, D1), how long email codes live (D2), and how an admin gets back in (D3).
- Everything except real Google, Microsoft and Apple sign-in and mail to real inboxes can be built and tested locally, at no cost.
- Browser tests of sign-in cannot run in CI today: that job has no Supabase. The owner must allow a CI change (D4).

## 1. Requirements

"Launch" follows the register and the backlog's "may follow after" list.

| Id | Asks for | Old app | When | Simplest complete way |
| --- | --- | --- | --- | --- |
| R-117, F-27 | register with email and password | worked in code: 7 fields, then sign in by hand; only length 8 was checked | launch | see R-342 |
| R-118 | Google and Apple, joined to an existing email | never built | launch | see R-345 |
| R-119, F-29 | reset a forgotten password | pages and routes existed; the confirm page checked no link; whether it worked end to end is unproven | launch | see R-349, R-350 |
| R-120 | 5 tries per 15 minutes, lock, new-device alert | never built; only Supabase defaults | launch | `sign_in_events` table, counted in one database function before each password try |
| R-121, R-347 | list of devices, remote sign-out, maximum number | never built | after | database functions over `auth.sessions`; "Sign out everywhere else" is one Auth call, so ship that button at launch |
| R-131, F-42 | customer second factor | a switch that saved a flag; no codes | after | reuse the admin TOTP screens |
| R-137, F-30 | admin area checked on the server everywhere | middleware checked `/admin` pages by email; all `/api` paths were public to it | launch | `proxy.ts`, admin layout, each action, and RLS through `is_admin()` |
| R-138 | admin TOTP | never built | launch | Supabase TOTP, `aal2` |
| R-141 | separate address areas (`/account` or `/customer` left open) | had `/login`, `/signup`, `/reset-password`, `/customer`, `/admin` | launch | keep these addresses; the old app is the model |
| R-552 | two authenticator apps, written and tested way back, logged and announced | never built | launch | section 2.7 |
| R-342 | password accounts: name, email, optional phone and company, marketing consent; 12 characters, no forced types, common and email-based ones refused, strength meter | form without consent, meter or blocked list | launch | minimum 12 in Auth and Zod; short common-password list; meter is advice only. Maximum is 72 bytes [S], so say so |
| R-343 | never reveal whether an address is known | showed Supabase's raw error | launch | same screen always; the truth goes by email. Auth sends **nothing** when a confirmed address signs up again [S], so we send "you already have an account" |
| R-344 | verification email, 24-hour link, result page, resend, nothing protected before | message promised it; profile was `active` at once; no result page | launch | confirmations on; one `/auth/confirm` page. 24 hours: see D2 |
| R-345 | Google, Apple, Microsoft; joined on verified email; profile prefilled; basket and destination kept; secret expiry warned 30 days ahead | never built | launch | Google and Microsoft by redirect, Apple by its script; expiry date is a setting, warned by the daily job |
| R-346 | "stay signed in", idle and maximum time as settings, shorter for admins, return to the same page | never built; return address was written but ignored | launch | section 3.4 |
| R-348 | history of attempts, lock, email, new-device alert, customer sees own history | never built | launch | `sign_in_events`; last 20 shown on the account page |
| R-349 | ask for a new password, 3 an hour per address, bot check, branded email | basic form; no limits | launch | Auth's recovery plus our counter |
| R-350 | set the new password; link checked, time left, sessions ended, email, back to sign-in with email filled in | form with 4 rules; no confirmation mail | launch | section 2.4. Auth ends all **other** sessions on a password change [S] |
| F-41 | change password inside the account | mock in the page (`TODO` in the form) | launch | current password required by an Auth setting [D]; someone without a password sets one after an email code |
| R-351 | recovery for locked customers or a lost mailbox; staff change the email or send a link | never built | launch | staff search by email on the access page, two buttons; no support tickets yet (section 5, item 6) |
| R-352 | reset totals, bounces, unusual patterns | never built | after | the events are already stored from day one |
| R-353 | welcome email; first steps; guests told what an account offers | none | launch | one job after verification; three links on `/customer`. "Add address" appears when 014 builds it |
| F-28 | sign in and out | worked; always went to `/customer`, admins too | launch | sections 2.1 and 2.9 |
| part of R-116 | guest booking joins the verified account | never built | function in 011 | 006 only guarantees a verified email on `customers` |
| part of R-548 | `jobs` table, 5-minute tick | never built | launch | section 5, item 3 |
| part of F-31 | single admin role | three roles in a table | launch | member of `admin_users` or not; roles are 019 |

Old criteria decided otherwise, to state in the spec: user names at sign-in and security questions are "advise against"; telling people an address is taken is replaced by R-343;
the own session table (1.3.1.3, 2.2.5.1) is replaced by Auth's sessions; the 8-character mixed rule is replaced by 12 without types. Company accounts (2.1.8) are 038, tiers
024, sign-up and login analytics (2.1.10.5, 2.2.10) go with R-435, account deletion 020, the profile editor 014. Privacy and terms consent with its time (2.1.7) belongs here.

**Worth keeping from the old app:** centred card with the EG tile and "Back to home" (already in `<AuthFrame>`), show/hide password, "Forgot password?" under the field,
"Sign In" and the pulsing "Get Started" in the header. **Faults not to copy:** raw Supabase errors, `getSession()` on the server, admin matched by email, emails in the console,
a second page load to sign in after registering, near-black links.

## 2. Screens and flows

A step is one press or screen; typing is not counted. Every form is a real HTML form with a Server Action, so it works without scripts.
Errors stand beside the field, typed text stays (never passwords), focus moves to the error.

### 2.1 Customer sign-in, `/login`

Order on the page: Google, Apple, Microsoft; then email; password; **Sign in**; "Email me a sign-in link instead"; "Forgot password?"; "Create an account".
A provider whose keys are missing is not drawn.

| Way | Steps |
| --- | --- |
| provider, already signed in there | 1 press, perhaps the provider's own screen |
| email and password | 1 press |
| email link or code | 2: ask; then open the link and press "Sign in", or type the code |

Afterwards the person returns to where they were (`next`), else `/customer`; an admin goes on to 2.6.

### 2.2 Email link and code

1. Enter the address, press. The answer is always "If this address can sign in, an email is on its way", with the address shown, a field for the code, "Send again"
   (after 60 seconds, which is Auth's default [D]) and "Use another address".
2. The email holds a six-digit code and a link to **our** page `/auth/confirm`. That page shows a button; only the press uses the link up. Mail scanners open links and
   otherwise spend them [D]. The `token_hash` form also works on another device; a link that carries a browser-bound code would not [D].
3. An unknown address creates an account. Decide in the spec that the name is asked later, never as a barrier.

### 2.3 Register, `/signup`

Providers first, then name, email, password (meter), optional phone and company, marketing consent (never pre-ticked), privacy notice line. One press leads to "Check your email",
with the code field on the same page. Right code: signed in, welcome, destination. Two steps in all. The old "type the password twice" becomes show/hide.

### 2.4 Forgotten password, `/reset-password`

1. Address, press; neutral answer as in 2.2. 2. Link or code opens "Set a new password" (one field, show/hide, time left). 3. Press: other sessions end, a notice goes
out, and the person **stays signed in** and returns to their place. This saves a step against R-350, which asks for a return to sign-in; record the change.
A customer with a second factor must enter it before the password can change [S].

### 2.5 Errors and dead ends

| Case | What the person sees and can do |
| --- | --- |
| wrong password or unknown address | one sentence for both: "Email or password is not right." plus link and reset |
| account made with Google, tries a password | same sentence; the reset email sets a password, the link works too |
| address not verified yet | after the right password only: "Please confirm your address", with "Send again" |
| link expired, used or damaged | "This link no longer works", address field and one button for a new one |
| wrong code | "That code is not right", field kept; after 5 wrong tries ask for a new code |
| locked | same neutral text for known and unknown addresses: "Too many tries. Wait 15 minutes, or use an email link." The link stays open, so an attacker cannot shut a customer out |
| Auth's own limit (429) | "Please wait a moment", not a fault page |
| email never arrives | after 60 seconds: check spam, correct the address, send again, another way to sign in, contact details (`TODO(owner)` until set) |
| daily mail allowance used up | "We cannot send email just now", other ways stay; operator alerted |
| same email through another provider | joined silently to the same account [D]; a notice says a sign-in method was added |
| provider gives no email, or Microsoft an unverified one | refused: "We could not confirm your address there. Use an email link." |
| Apple's hidden address | a separate account; 011 offers "add an earlier booking" by number and code |
| press Cancel at the provider, or its pop-up is blocked | back on `/login` with a plain sentence |
| no scripts | email, password, Google and Microsoft work by server redirect; Apple is hidden; the footer has a plain account link |
| no cookies | "Your browser blocks cookies, which sign-in needs" |
| already signed in, opens `/login` | straight to the destination |
| session ended while filling a form | sign in, same page again; the form keeps its text where it can |
| Auth is down | public pages work as before; sign-in says so and shows contact details |
| customer opens `/admin` | "not found" page, so the area is not confirmed |

### 2.6 Admin sign-in

`/login` with password (1), six-digit code from the app (2), `/admin`. The same page as customers; no separate address to remember.
A member signed in by link or provider is asked for the password first. The code field submits itself at the sixth digit, with a button for no scripts.

First time: the operator is granted access (script), signs in, and must add the first app (QR code, and the key as text), then a **second on another device**. Until both exist
the admin area shows only this screen. Admin page **Settings, Team**: list of admins with last sign-in and number of apps; add (an existing, confirmed account); remove
(asks again; refused for the last admin; ends their sessions); own devices; "find a customer by email" for R-351.

### 2.7 Lost phone

| Lost | Way back |
| --- | --- |
| one of two devices | use the other; remove the lost one in Team; add a new one |
| both, second admin exists | that admin presses "Reset code apps" for the person, after checking who they are; all sessions end; every admin gets an email |
| both, no second admin | the written procedure: whoever holds the Supabase project login runs one script that deletes the factors, logged and announced. **Test it before launch** |
| password too | normal reset by email, then the code. With both lost, factors first |

Deleting a verified factor through the server ends that person's sessions [D]. Supabase also has one-time **recovery codes** in its server and client library [S], but the library
marks them "not yet publicly available to projects". Do not build on them; look again before launch, because they would replace most of this.

### 2.8 Emails

Sent by Auth: confirm address, sign-in link and code, reset, email change, and the notices "password changed", "sign-in method added", "code app added or removed"
(each must be switched on [D]). Sent by us as jobs: welcome, you already have an account, locked, new device, admin reset announced, secret about to expire.
Plain text beside HTML, no marketing, no names typed by strangers.

### 2.9 Signing out

One press. Our call must name the scope `local`: the JavaScript default signs out every device [D]. Separate button: "Sign out everywhere".

## 3. Data, access and security

### 3.1 What exists

`admin_users` (member by user id), `is_admin()` (member **and** `aal2`), `grant_admin(email)` (confirmed addresses only, service role only), `audit_log`, `npm run admin:grant`,
three Supabase clients, `<AuthFrame>`, `<AdminFrame>`, `accountSlot` in the header, sample pages under `/design`.
Local stack: asymmetric keys are already used (ES256) [L], so `getClaims()` checks without a network call [D]; Mailpit catches all mail on port 54324.

### 3.2 What is missing

| Item | Note |
| --- | --- |
| `customers` | **does not exist yet.** Key = `auth.users.id`; name, phone, company, verified email copy, consent and its time. Made by a trigger on `auth.users`, so all ways of signing in give the same record |
| `sign_in_events` | time, kind, result, user id or a keyed hash of an unknown address, network address, browser text. Customer reads own rows; only functions write |
| `jobs` | as in `architecture-review.md` section 5 |
| `my_access()` | tells a member at `aal1` that a code is needed. Today such a member cannot read `admin_users`, so the page cannot know |
| `revoke_admin()` | keeps the last admin; ends sessions |
| `proxy.ts` | refreshes the session, applies the cache headers of `setAll`, redirects early; not the only check |
| `lib/auth/` | `requireUser()`, `requireAdmin()`, safe `next` |
| `launch_readiness()` | add: every admin has two code apps; at least one admin exists |

`supabase/config.jsonc` to change: `enable_confirmations` true; TOTP enrol and verify true; `minimum_password_length` 12 (now 6); `require_current_password` true;
`max_frequency` 60s (now 1s); `site_url` and redirect list (now `127.0.0.1:3000`, while the app uses `localhost:3000`, so cookies and links would not match);
provider blocks reading `env()`; email templates and notices; the two app areas' addresses in the redirect list.

### 3.3 Risks to design against

| Risk | Answer |
| --- | --- |
| **Our lock can be walked around.** The publishable key is public, so anyone can call Auth directly and skip our page, limits and log | D1. Auth's own limit is per network address (150 password or refresh calls per 5 minutes) [D]; the hook that could enforce a lock inside Auth needs the Team plan, from $599 a month [D] |
| **All customers share one network address** when our server calls Auth, so 30 emails in 5 minutes would block everybody | forward the visitor's address in `Sb-Forwarded-For`; this must be switched on and needs the secret key [D]. Take it only from the header Vercel sets |
| `aal2` does not prove a password: email link or Google plus code also gives `aal2` | let `is_admin()` also require `password` in the token's `amr` list |
| Stolen admin password before the first app is added: the thief adds their own | add apps in the same sitting as the grant; alert all admins; a second app already needs the first [S] |
| Remote sign-out or removal acts late: an access token stays valid up to an hour [D] | membership is read live already; `is_admin()` also checks that the session still exists in `auth.sessions` |
| Account prepared under someone else's address | Auth clears the earlier unconfirmed password on link sign-in [S] and unconfirmed identities on provider sign-in [D]; keep confirmation on and test both |
| Microsoft unverified company address | `xms_edov` claim on the app registration [D] |
| Open redirect through `next` | accept only paths of our own site; drop `//`, `\` and other hosts |
| A shared cache hands one visitor another's cookie | cache headers in `proxy.ts`; no signed-in name in cached page parts; the header's account part is filled per request |
| Trusting editable profile data | never decide access from `user_metadata`; use tables |
| `audit_log` keeps full copies for ever | `audit_row()` gets a list of columns to leave out; for `customers` log which fields changed, not values. Needed **before** the first customer row |
| `grant_admin` runs as service role, so `created_by` and the audit actor are empty | let it also run for a signed-in admin through `is_admin()` |
| Network addresses are personal data | delete after a set time (D9) and name it in the privacy notice |
| Locking as a weapon | lock the password way only, per address and network, with a higher limit per address alone |

### 3.4 Session length

Auth's own time limits need the Pro plan and apply to everybody [D]; the local settings exist but are commented out. Free way that also lets admins differ:
`is_admin()` refuses when the code entry in `amr` is older than the admin maximum (the token carries a time for each method [D]); idle time is kept by our cookie's life.
Customers: "Stay signed in" on gives a lasting cookie, off gives one that ends with the browser. Recommended: admins 12 hours maximum and 2 hours idle, customers 30 days idle. Supabase advises leaving the access token at one hour [D].

### 3.5 Plans and prices checked

| Need | Free plan? |
| --- | --- |
| email link, code, password, all three providers, joining, TOTP, own SMTP, send-email hook | yes [D] |
| more than 2 emails an hour, or to people outside the team | needs own SMTP or the hook, on any plan [D] |
| session limits, leaked-password check, no Supabase branding in emails | Pro, from $25 a month [D] |
| hooks on password or code attempts | Team or Enterprise [D] |
| own domain for Auth (Google's screen shows it) | $10 a month on a paid plan [D]; Google brand verification is the free way and may take some business days [D] |
| Resend | 3,000 a month but **100 a day**; then $20 a month [D]. A verified domain is listed as a prerequisite [D] |
| Vercel BotID, basic | free, but needs scripts in the browser [D] |

Leaked passwords can be checked free by us through the public range service, which sees only five characters of a hash; the spec should decide.

### 3.6 Not confirmed

- Apple's script end to end: Supabase documents it, without needing the six-month key, but we have not tried it. Apple refuses `localhost` and network addresses for return addresses; the HTTPS rule comes from Apple's forum, not its manual.
- Whether the secret key skips the CAPTCHA on the hosted service as it does in the server's source [S]; and `Sb-Forwarded-For` on the local stack.
- Microsoft: the longest life of a secret, and whether `http://127.0.0.1` is accepted as a local return address. Its guide asks for an Azure account with an active subscription, which has a free form.
- How long Apple takes to approve a membership; the page gives no time.

## 4. Owner decisions

D1 to D4 are needed with the approval of the spec. The rest can wait as shown.

| # | Decision or item | Recommendation | Cost | Latest moment | Possible before it |
| --- | --- | --- | --- | --- | --- |
| D1 | May sign-in actions on our server use the secret key? It changes constitution VII | yes, for this one module. It forwards the visitor's address, and with Cloudflare Turnstile switched on in Auth, strangers calling Auth directly are stopped while our form works without scripts. Otherwise accept a lock that guards only our page | $0; a free Cloudflare account | approval of the spec | the pages |
| D2 | One lifetime for **all** email codes and links (Auth has a single setting [D]) | one hour for all, instead of 24 hours for confirm and reset: a six-digit code valid a day is too weak. Changes R-344 and R-349 | $0 | approval | - |
| D3 | A second trusted admin (`master-plan.md` question 13), and who holds the Supabase login | yes, one person, besides two devices each | $0 | before launch; the way back is tested with them | everything, with test people |
| D4 | CI: start Supabase with Auth and Mailpit in the E2E job (owner-only file) | yes | $0 on a public repository; some minutes more | before the first browser test is merged | local runs |
| D5 | Google Cloud project: consent screen and web client under the owner's name | yes; only name, email and profile are asked | $0 | before the real trial; before launch at the latest | everything against a stand-in provider |
| D6 | Microsoft Entra app for company and personal accounts, with `xms_edov` | yes | $0 [?]; note the secret's end date | same | same |
| D7 | Apple Developer membership, as a person or a company. A company needs a D-U-N-S number, a work email on its own domain and a public website; trade names are refused [D] | company if the legal form allows, else person. Start early; hide the button until it is ready | $99 a year | before Apple's trial, which also needs a test address with HTTPS | all other ways |
| D8 | Sending domain and DNS access (O2), Resend account, sender address | a subdomain for sign-in mail, apart from marketing; SPF, DKIM, DMARC | $0 up to 100 a day, then $20 a month | before anyone outside tests; before launch | all email on Mailpit |
| D9 | Session times, lock times, how long sign-in history is kept | as in 3.4; 5 tries then 15 minutes; 90 days | $0 | approval, as settings with defaults | - |
| D10 | How staff check who a person is before changing an email (R-351) | call back the number on an earlier booking, never one given in the request | $0 | before launch | the screen |
| D11 | Admin email addresses (O9); sender name; contact phone and email for dead ends | `TODO(owner)` | $0 | production set-up | test addresses |
| D12 | Privacy notice: accounts, history, network addresses, providers, marketing consent | the lawyer reads it with the other texts | `TODO(owner)` | before launch | placeholder |
| D13 | Supabase Pro (part of O13) | not needed for this feature; likely needed for launch anyway | from $25 a month | 018 | everything |

**Suggested order:** data and access rules; admin sign-in with two devices and the way back; email link and code; password, verification and reset; history, lock and alerts;
Google and Microsoft; Apple trial; account page. Admin comes first because 007 waits for it. No provider account blocks any earlier part.

**Choices for the plan, not the owner:** Auth sends through Resend's SMTP with HTML templates made from react-email, because Mailpit then works locally unchanged. The hook would put every mail in our send log,
but needs an answer from our site for each mail. With SMTP, sign-in mail is in Resend's log (30 days), not ours; say so in the spec.

## 5. Gaps and contradictions in our documents

1. **No `customers` table.** The task and some documents speak as if it exists; no migration makes one. `architecture.md` lists it as future.
2. **Constitution VII** allows the secret key only in the webhook and admin actions. D1 and the jobs route both need more.
3. **The jobs route waits for an amendment** that `master-plan.md` section 7 wants "before 008". But 033 builds the route and comes **before** 008 in `core-flows.md`. Move that question forward to this feature.
4. **Build order.** Backlog lists 003 before 006; `core-flows.md` puts 006 with 033 second and says its order replaces the other. 004 no longer waits for 003; only the table order misleads.
5. **Password rule.** R-117 says 8 mixed characters, R-342 says 12 without types and "answered 2026-12-31", while the backlog's table still asks the owner. Treat as answered; tidy the table.
6. **R-351 needs support tickets,** and the ticket feature comes after launch. Use the contact page; 005 is built after this, so until then show contact details, which are still `TODO(owner)`.
7. **24 hours (R-344, R-349) against one Auth setting** shared with the sign-in code: D2.
8. **R-350 "ends all sessions" and returns to sign-in;** Auth ends the others and keeps the current one. Section 2.4 proposes to follow Auth.
9. **R-346 "times are settings".** Auth's times are project settings on Pro, not a field in admin. The free way in 3.4 can read our own settings.
10. **`architecture-review.md` section 4** found no recovery codes for our users. They now exist in code but are not released; the conclusion (two devices) stands.
11. **Basket kept through sign-in (R-345, R-350)** and "attach guest bookings" cannot be tested before 011. Here only the return address is proven; carry both to 011.
12. **Scripts.** Constitution asks for BotID, which needs scripts; the carried-over rule asks for account access without them. Let BotID add suspicion, never refuse a visitor without scripts; such a visitor gets the stricter limits.
13. **Old status columns.** The register still marks R-117 to R-119 and R-121 "No", and `epics-stories.md` still calls them parked. The backlog and the newer rows are right.
14. **Small carry-overs:** the EG tile shows twice on phones (drop the one in the card below 640 pixels); header account buttons may wrap; new pages go into `e2e/support/pages.ts`; move the admin frame from `/design/admin` to `/admin` only behind the guard.

## 6. Sources

Supabase: `guides/auth/` pages rate-limits, sessions, signout, identities, auth-mfa, auth-mfa/totp, auth-hooks, auth-smtp, auth-email-templates, auth-email-passwordless, password-security, auth-captcha,
rate-limits/ip-forwarding, server-side/creating-a-client, server-side/advanced-guide, social-login/auth-apple, auth-google, auth-azure; `supabase.com/pricing`; source `github.com/supabase/auth` at v2.200.0;
installed `auth-js` 2.121.0. Others: `resend.com/pricing`, `resend.com/docs/send-with-supabase-smtp`, `developer.apple.com/programs/enroll`, `learn.microsoft.com` app registration quickstart, `vercel.com/docs/botid`. Read on 2026-12-31.

## 7. For the plan, from the review of the spec (2027-01-01)

- Check the password rules before giving the code to the service. If saving the password fails after the code was accepted, the person is signed in and sets it on the account page.
- Send registration emails through the service's sign-in email, not its registration confirmation, which keeps an earlier unconfirmed password [S]. Clear unfinished accounts after a set time.
- App codes: also a limit per admin across many network addresses, with the marked browser exempt. The procedure says how to issue a new set-up code after five wrong tries.
- Where this file and the spec differ (six digits, Google for admins, password on the first screen of registration), the spec counts.
