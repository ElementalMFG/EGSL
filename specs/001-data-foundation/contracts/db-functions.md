# Contract: database functions

| Function                              | Who may call                     | Returns                                                                             | Errors                                                                                                                                          |
| ------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `public.is_admin()`                   | anyone (`anon`, `authenticated`) | boolean: true only if the JWT has `aal = aal2` and `auth.uid()` is in `admin_users` | none                                                                                                                                            |
| `public.grant_admin(user_email text)` | `service_role` only              | the user's id; idempotent                                                           | `no auth user with that email`; `more than one auth user with that email` (an SSO account can share one); `that email address is not confirmed` |
| `public.launch_readiness()`           | admins, signed in with MFA       | rows `(item, reason)`; no rows means ready                                          | `42501` for anyone else                                                                                                                         |

`launch_readiness()` reasons:

- `missing`: a required setting has no row. The function holds the list of required keys, equal to the seeded keys in data-model.md; pgTAP 020 fails when the two differ.
- `waiting for the owner`: a setting, required or not, has status `todo_owner`.
- `not approved`: item `inventory`, when no equipment is active.

No `grant_admin()` error contains the address.

pgTAP 001 holds the list of functions each API role may execute. A new function for an API role must be added there.

Policies everywhere use `(select public.is_admin())`, so the check runs once per statement.
