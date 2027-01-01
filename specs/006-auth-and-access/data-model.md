# Data model: Sign-in and accounts

All tables: RLS on, every right revoked first, `security definer` functions with an empty `search_path`. "Server" means the secret key only.

## Tables

### `customers`

| Field                      | Type                                 | Rule                                                   |
| -------------------------- | ------------------------------------ | ------------------------------------------------------ |
| `id`                       | uuid, key                            | → `auth.users`, deleted with it                        |
| `email`                    | text, not null, unique in lower case | the confirmed address; follows `auth.users` by trigger |
| `name`, `phone`, `company` | text                                 | 1 to 120, 5 to 40, 1 to 120 characters, or null        |
| `news_consent_at`          | timestamptz                          | null means no                                          |
| `created_at`, `updated_at` | timestamptz                          |                                                        |

Made by a trigger when an address becomes confirmed, so never for an unconfirmed one. The person reads their row and may update `name`, `phone`, `company`, `news_consent_at`; admins read all. Audited with `audit_changes()`.

### `sign_in_events`

| Field          | Type                | Rule                                                                                                                                     |
| -------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `at`     | bigint, timestamptz |                                                                                                                                          |
| `kind`         | text                | `password`, `code`, `link`, `google`, `apple`, `azure`, `app_code`, `setup_code`, `email_request`, `password_set`, `sign_out_everywhere` |
| `result`       | text                | `ok`, `wrong`, `paused`, `refused`                                                                                                       |
| `user_id`      | uuid, null          | known person                                                                                                                             |
| `address_hash` | bytea               | keyed hash, always set when an address was typed                                                                                         |
| `ip`           | inet                | IPv6 as /64                                                                                                                              |
| `device`       | text, up to 120     | browser and system in words, not the raw text                                                                                            |
| `new_device`   | boolean             |                                                                                                                                          |

The person reads own rows with `ok`, `wrong` and `paused`; admins read all. Only functions write. Deleted after 90 days (setting).

### `browser_marks`

`mark_hash` bytea, `user_id` uuid (key together), `last_used_at`. Server only. Deleted after 400 days without use, and all of a person's on "sign out everywhere".

### `admin_users` (exists) and its helpers

- `admin_setup`: `user_id` key, `code_hash`, `expires_at` (one hour), `tries` (0 to 5), `accepted_at`. Server only. No row means the set-up is done.
- `admin_apps`: `factor_id` key, `user_id`, `name` (1 to 40), `added_at`. Admins read. Two rows are needed to finish the set-up.
- `admin_sessions`: `session_id` key, `user_id`, `verified_at`, `last_used_at`. Server only.

### `jobs`

| Field                                                | Type         | Rule                                                    |
| ---------------------------------------------------- | ------------ | ------------------------------------------------------- |
| `id`                                                 | bigint, key  |                                                         |
| `kind`                                               | text         | known kinds only, checked in the code                   |
| `key`                                                | text, unique | the same event never makes two jobs                     |
| `payload`                                            | jsonb        | ids, never an address, code or text typed by a stranger |
| `state`                                              | text         | `waiting`, `running`, `done`, `failed`                  |
| `tries`, `next_try_at`, `locked_until`, `last_error` |              | error text without personal data                        |
| `created_at`, `done_at`                              | timestamptz  | `done` rows are deleted after 90 days                   |

Admins read; only functions write.

### `email_log`

`id`, `at`, `kind`, `user_id` (null), `result` (`sent`, `failed`), `provider_id`. Admins read. No address, no content. The day's count comes from here. Deleted after 90 days.

## Functions

| Function                                                                | For               | Does                                                                                                   |
| ----------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------ |
| `is_admin()` (changed)                                                  | all               | R3: `aal2`, member, set-up done, registered session, 12 hours, 2 hours, session still exists           |
| `my_access()`                                                           | signed in         | `customer`, `admin_password`, `admin_setup_code`, `admin_apps`, `admin_code` or `admin`: the next step |
| `sign_in_gate(...)`, `sign_in_result(...)`                              | server            | limits, pause, event, alerts as jobs                                                                   |
| `email_gate(...)`                                                       | server            | three an hour per kind and address, 20 an hour per visitor, daily allowance                            |
| `register_admin_session(...)`, `touch_admin_session()`                  | server; signed in | the second refuses an old session and writes at most once a minute                                     |
| `grant_admin(email)` (changed)                                          | server, admins    | also returns a set-up code; only its hash stays                                                        |
| `revoke_admin(user)`, `reset_admin_apps(user)`                          | admins, server    | locks the table first, so the last admin stays; ends sessions; writes the jobs for the emails          |
| `accept_setup_code(...)`, `add_admin_app(...)`, `remove_admin_app(...)` | server            |                                                                                                        |
| `claim_jobs(n)`, `finish_job(...)`, `enqueue_job(...)`                  | server            | R10                                                                                                    |
| `clean_up_sign_in()`                                                    | server            | the time limits above, and unconfirmed accounts after 7 days                                           |
| `launch_readiness()` (changed)                                          | admins            | also: fewer than one admin, an admin with fewer than two apps                                          |

Admin functions that change admins take a **fresh code**: the server verifies it and passes the session; the function checks that `verified_at` is less than two minutes old.

## Settings (stored in `business_settings`, not public)

`auth.admin_max_hours` 12, `auth.admin_idle_minutes` 120, `auth.customer_idle_days` 30, `auth.password_tries` 5, `auth.password_tries_per_address` 50, `auth.pause_minutes` 15, `auth.history_days` 90, `email.daily_allowance` 100, `auth.provider_key_ends` (date per provider, may be missing).

## States of an admin

```text
granted → set-up code accepted → first app → second app → can sign in
   ↑______________ reset by another admin, or by the written procedure ____|
```
