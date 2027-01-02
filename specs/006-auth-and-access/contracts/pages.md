# Contract: pages and forms

Frames and parts come from 002. Forms are HTML forms with a Server Action (`useActionState`), so they work without scripts. Words below are the texts of the page.

| Address                       | Who               | Purpose                                                                                                           |
| ----------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------- |
| `/login`                      | public            | all ways in                                                                                                       |
| `/login/code`                 | public            | after an email was asked for: code, "Send again", "Use another address"                                           |
| `/signup`                     | public            | address and providers; then the same page with code, name, password, options                                      |
| `/reset-password`             | public            | address; then code; then the new password                                                                         |
| `/auth/confirm`               | public            | the link's page: one button; only the press (POST) uses the link up                                               |
| `/auth/callback`              | public route      | return from Google and Microsoft                                                                                  |
| `/auth/signed-out-everywhere` | public            | behind the link of an email: one press ends all sessions of that person, then "Set a new password" (research R14) |
| `/auth/account`               | public route      | for the header: who is signed in in this browser, and nothing about others                                        |
| `/auth/cookies`               | public route      | a stop after the first cookies: says on `/login` when the browser blocks them, otherwise leads on                 |
| `/login/admin`                | signed in, member | password if needed, set-up code, the two apps, or the app code: always the one next step                          |
| `/customer`                   | signed in         | account page                                                                                                      |
| `/admin`                      | admin             | start page                                                                                                        |
| `/admin/team`                 | admin             | admins, apps, pauses and new devices                                                                              |
| `/admin/customers`            | admin             | find by address; send reset; change address                                                                       |
| `/api/jobs/tick`              | secret            | R10                                                                                                               |

The parts of `/signup` and `/reset-password` are told apart by `step` in the address: none for the email address, `code` after the email, `new` for the new password, `known` for an account that was there already.

The buttons "Continue with Google" and "Continue with Microsoft" stand on `/login` and `/signup`, each only when `AUTH_PROVIDERS` names it. On `/login` they belong to the form of the password, so "Stay signed in" counts for them too. They lead to the provider, which leads back to `/auth/callback`. From there a person who is signed in goes on to the page they wanted. Everybody else comes to `/login?reason=`, with the same `next` and one of `cancelled`, `unconfirmed`, `start_again`, `paused`, `down`; the page shows the sentence for it, and nothing for any other word. No text of the provider goes into an address or onto a page.

## Rules for every form

- One `<h1>` by `<AuthFrame>`; the "EG" tile above the card is hidden below 640 pixels.
- Fields: `autocomplete` `email`, `current-password`, `new-password`, `one-time-code`, `name`, `tel`, `organization`. Codes: `inputmode="numeric"`, paste with spaces works, never `type="number"`.
- Errors beside the field with `aria-describedby`; focus goes to the first; typed text stays, except passwords and codes.
- Buttons show that they work and cannot be pressed twice.
- The address travels between the steps in a short-lived `HttpOnly` cookie, sealed with `AUTH_HASH_KEY`, never in the page address.
- What just happened (`link`, `registered` or `password`) travels for one minute in the cookie `eg-note`. It is the only cookie of signing in that scripts may read, because "Close" on the note must clear it. It holds nothing about the person, and every other value counts as none, so writing it can do no more than choose one of the fixed sentences.
- `next` travels as a hidden field and is checked again on the server.

## Fixed sentences

| Case                              | Text                                                                                                                                     |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| email asked for                   | "An email is on its way to {address}. It has a code and a link, valid for one hour. If no new email comes, use the newest one you have." |
| wrong password, unknown address   | "Email or password is not right."                                                                                                        |
| paused                            | "Too many tries. Wait 15 minutes, or sign in with an email."                                                                             |
| paused, this visitor              | "Too many tries from this connection. Sign in with an email, or try again in an hour."                                                   |
| paused, app code or set-up code   | "Too many tries. Wait 15 minutes, then try again."                                                                                       |
| set-up code ended by wrong tries  | "Too many wrong tries. This set-up code no longer works. Ask for a new one."                                                             |
| app code used already             | "This code was used already. Please wait for the next one."                                                                              |
| wrong or old code                 | "That code is not right or too old."                                                                                                     |
| old link                          | "This link no longer works."                                                                                                             |
| another link opened meanwhile     | "Another link was opened in this browser. Open the link from your email again."                                                          |
| email used up                     | "We cannot send email just now. Please use another way to sign in."                                                                      |
| address not confirmed             | "This account has no confirmed email address. Sign in with a link by email instead."                                                     |
| provider, cancelled               | "Signing in was cancelled."                                                                                                              |
| provider, too late or not begun   | "That took too long. Please try again."                                                                                                  |
| after registering, once           | "Your account was created." with "Signed in as {address}"                                                                                |
| after a new password, once        | "Your password was changed." with "Signed in as {address}"                                                                               |
| service down                      | "Signing in does not work just now. Please try again in a few minutes." with the contact details                                         |
| registered already                | "You already had an account, so you are signed in to it. A name and password typed while registering were not used."                     |
| somebody else signed in meanwhile | "Somebody else has signed in in this browser. Please ask for a new email."                                                               |
| cookies off                       | "Your browser blocks cookies, which signing in needs."                                                                                   |

## Header and footer

Signed out: "Sign In" and "Get Started" (to `/signup`). Signed in: a menu with "My account", "Admin" for admins, "Sign out". It stands in its own `<Suspense>`; its stand-in has the same width, so nothing jumps. The footer has a plain link "My account".

## Server module

```ts
// lib/auth/access.ts
requireUser(): Promise<{ id: string; email: string }>        // else redirect to /login
requireAdmin(): Promise<{ id: string; sessionId: string }>   // else redirect or notFound()
// lib/auth/service.ts: the only user of the secret key for sign-in
// lib/email/send.ts
sendEmail(kind, to, props, { key }): Promise<'sent' | 'failed'>
// lib/jobs/run.ts
runDueJobs(limit): Promise<{ done: number; failed: number; waiting: number }>
```
