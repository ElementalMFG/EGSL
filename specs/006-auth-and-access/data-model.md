# Data model: Sign-in and accounts

All tables: RLS on, every right revoked first, `security definer` functions with an empty `search_path`. "Server" means the secret key only.

## Tables

### `customers`

| Field                      | Type                                | Rule                                                                                                                                                                                         |
| -------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                       | uuid, key                           | → `auth.users`, deleted with it                                                                                                                                                              |
| `email`                    | text, unique in lower case, or null | the confirmed address; follows `auth.users` by trigger. Null when there is no confirmed address any more or another account holds it: a row never keeps an address that is no longer its own |
| `name`, `phone`, `company` | text                                | 1 to 120, 5 to 40, 1 to 120 characters, or null                                                                                                                                              |
| `news_consent_at`          | timestamptz                         | null means no                                                                                                                                                                                |
| `password_set_at`          | timestamptz                         | null: has no password of their own (the service sets a random one); written by the trigger `password_is_told`                                                                                |
| `created_at`, `updated_at` | timestamptz                         |                                                                                                                                                                                              |

Made by a trigger when an address becomes confirmed, so never for an unconfirmed one. A fault in the trigger never stops signing in, confirming or a change of address: it leaves a warning with the person's id, and `repair_customers()` (server, part of the clean-up) mends missing or differing rows. Deleting a person, also softly, removes the row; only a failing audit entry may stop a deletion, because an unrecorded one is worse. The person reads their row and may update `name`, `phone`, `company`, `news_consent_at`; admins read all. Audited with `audit_changes()`.

### `sign_in_events`

| Field          | Type                | Rule                                                                                                                                     |
| -------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `at`     | bigint, timestamptz |                                                                                                                                          |
| `kind`         | text                | `password`, `code`, `link`, `google`, `apple`, `azure`, `app_code`, `setup_code`, `email_request`, `password_set`, `sign_out_everywhere` |
| `result`       | text                | `open` (counts as wrong until the result is known), `ok`, `wrong`, `paused`, `refused`                                                   |
| `user_id`      | uuid, null          | known person                                                                                                                             |
| `address_hash` | bytea               | keyed hash, always set when an address was typed                                                                                         |
| `ip`           | inet                | IPv6 as /64                                                                                                                              |
| `device`       | text, up to 120     | browser and system in words, not the raw text                                                                                            |
| `new_device`   | boolean             |                                                                                                                                          |
| `mark_hash`    | bytea, null         | the mark the browser showed; a marked browser has its own count                                                                          |
| `by_app_code`  | boolean             | whether that mark had been given by an app code, so that a new password does not take this away                                          |
| `email_kind`   | text, null          | for `email_request`: which email was asked for                                                                                           |

The person reads own rows with `ok`, `wrong` and `paused`; admins read all. Only functions write. Deleted after 90 days (setting).

### `browser_marks`

`mark_hash` bytea, `user_id` uuid (key together), `last_used_at`. Server only. Any sign-in marks the browser. `by_app_code` (boolean) says that an app code was given there: only such a mark counts for app codes and set-up codes, so a mailbox never leads past their limit, and a stranger cannot keep an admin from using their password on a new device. A new password and "sign out everywhere" remove all marks of the person. Deleted after 400 days without use, and all of a person's on "sign out everywhere".

### `admin_users` (exists) and its helpers

- `admin_users` gets `setup_done_at`, null by default: no value means no access, also for rows of 001 and rows added by hand. A `before delete` trigger keeps the last finished admin, because deleting the auth user would go past `revoke_admin()`.
- `admin_setup`: `user_id` key, `code_hash`, `expires_at` (one hour), `tries` (0 to 5), `accepted_at`, `accepted_session_id`. Server only.
- `admin_apps`: `factor_id` key, `user_id`, `name` (1 to 40), `added_at`. Admins read. Two rows finish the set-up. Audited.
- `admin_sessions`: `session_id` key, `user_id`, `factor_id`, `started_at` (never changed), `last_used_at`, `fresh_code_at` (null at sign-in). Server only.

### `jobs`

| Field                                                | Type                 | Rule                                                                                                                                                                            |
| ---------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                                                 | bigint, key          |                                                                                                                                                                                 |
| `kind`                                               | text                 | known kinds only, checked in the code                                                                                                                                           |
| `key`                                                | text, unique, no `@` | names the event, not the person: the same event never makes two jobs, also after it is done                                                                                     |
| `payload`                                            | jsonb                | ids; no code and no text typed by a stranger. One field, `address`, is allowed for an email to an address that is gone afterwards; it is cleared when the job is done or failed |
| `state`                                              | text                 | `waiting`, `running`, `done`, `failed`                                                                                                                                          |
| `tries`, `next_try_at`, `locked_until`, `last_error` |                      | error text without personal data                                                                                                                                                |
| `address_removed`                                    | boolean              | such a job cannot be tried again                                                                                                                                                |
| `created_at`, `done_at`                              | timestamptz          | `done` rows are deleted after 90 days                                                                                                                                           |

Admins read; only functions write.

### `email_log`

`id`, `at`, `kind`, `user_id` (null), `result` (`sent`, `failed`), `provider_id`. Admins read. No address, no content. The day's count comes from here. Deleted after 90 days.

## Functions

| Function                                                                                            | For                 | Does                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `is_admin()` (changed)                                                                              | all                 | R3: `aal2`, member, `setup_done_at`, registered session, 12 hours since `started_at`, 2 hours since `last_used_at`, session still in `auth.sessions`                                                                                                                                                                                                               |
| `my_access()`                                                                                       | signed in           | `none`, `customer`, `admin_password`, `admin_setup_code`, `admin_apps`, `admin_code` or `admin`: the next step. `none` when the session is gone from `auth.sessions` or a customer's was not renewed for 30 days                                                                                                                                                   |
| `session_is_live()`                                                                                 | RLS                 | the token's session still exists; part of the policies of `customers` and `sign_in_events`                                                                                                                                                                                                                                                                         |
| `sign_in_gate(...)`                                                                                 | server              | returns decision and event id; writes the event as `open` in the same transaction                                                                                                                                                                                                                                                                                  |
| `sign_in_result(event, ...)`                                                                        | server              | closes exactly that event; alerts as jobs                                                                                                                                                                                                                                                                                                                          |
| `email_gate(...)`                                                                                   | server              | three an hour per kind and address; per visitor 20 an hour and 30 a day; the daily allowance (by the UTC day, `email_day()`)                                                                                                                                                                                                                                       |
| `register_admin_session(...)`                                                                       | server              | checks for itself: `auth.sessions` has this user, `aal2` and this factor; the factor is in `admin_apps`; set-up finished; `auth.mfa_amr_claims` has `password` less than 15 minutes old; the session was never registered before                                                                                                                                   |
| `touch_admin_session()`                                                                             | signed in           | refuses an old session; writes at most once a minute                                                                                                                                                                                                                                                                                                               |
| `use_app_code(factor, code_hash)`                                                                   | server              | false when this code was used with this app in the last two minutes (`admin_used_codes`: app, keyed hash of the code, time); the app is free again for its next code at once                                                                                                                                                                                       |
| `record_fresh_code(session, factor)`                                                                | server              | sets `fresh_code_at`; the factor must belong to the same admin                                                                                                                                                                                                                                                                                                     |
| `grant_admin(email, actor)` (changed), `revoke_admin(user, actor)`, `reset_admin_apps(user, actor)` | admins, server      | called by an admin with their own token, they need `fresh_code_at` less than two minutes old and clear it in the same transaction: one code, one change. The server calls them without one and names the actor. Nobody resets themself. Lock the table first; only admins with `setup_done_at` count for "the last one stays". End sessions; one job per recipient |
| `accept_setup_code(user, session, code)`                                                            | server              | binds the set-up to this session; deletes the person's other sessions and all factors                                                                                                                                                                                                                                                                              |
| `add_admin_app(...)`, `remove_admin_app(...)`                                                       | server              | adding during set-up only from `accepted_session_id`, within an hour of the code; removing deletes the sessions opened with that app                                                                                                                                                                                                                               |
| `change_customer_email(user, old_address, actor)`                                                   | server              | after the new address is confirmed: removes linked identities, ends all sessions, job for the old address                                                                                                                                                                                                                                                          |
| `claim_jobs(n)`, `finish_job(...)`, `enqueue_job(...)`                                              | server              | R10                                                                                                                                                                                                                                                                                                                                                                |
| `clean_up_sign_in()`                                                                                | server              | the time limits above, unconfirmed accounts after 7 days, customer sessions not renewed for 30 days                                                                                                                                                                                                                                                                |
| `auth_sends_nothing(event jsonb)`                                                                   | the sign-in service | the send-email hook: does nothing, so the service can never send an email itself (R2)                                                                                                                                                                                                                                                                              |
| `launch_readiness()` (changed)                                                                      | admins              | also: fewer than one finished admin, an admin with fewer than two apps                                                                                                                                                                                                                                                                                             |

Functions called with the secret key take `p_actor`, because `auth.uid()` is empty there; the audit log keeps it.

## Settings (stored in `business_settings`, not public)

`auth.admin_max_hours` 12, `auth.admin_idle_minutes` 120, `auth.customer_idle_days` 30, `auth.password_tries` 5, `auth.password_tries_per_address` 50, `auth.pause_minutes` 15, `auth.history_days` 90, `email.daily_allowance` 100, `auth.provider_key_ends` (date per provider, may be missing).

A setting can only make a rule stricter than these values, never looser: otherwise an open admin browser could switch off its own limits without the phone. Two values also have an end on the strict side, so that a typing mistake cannot lock everybody out: a pause lasts at most 1440 minutes, and the time without use is at least 5 minutes. `auth.history_days` and `email.daily_allowance` are free.

## States of an admin

```text
granted → set-up code accepted → first app → second app → can sign in
   ↑______________ reset by another admin, or by the written procedure ____|
```
