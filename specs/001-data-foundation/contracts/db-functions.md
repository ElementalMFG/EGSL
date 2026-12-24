# Contract: database functions

| Function                              | Who may call                     | Returns                                                                             | Errors                         |
| ------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------ |
| `public.is_admin()`                   | anyone (`anon`, `authenticated`) | boolean: true only if the JWT has `aal = aal2` and `auth.uid()` is in `admin_users` | none                           |
| `public.grant_admin(user_email text)` | `service_role` only              | the user's id; idempotent                                                           | `no auth user with that email` |
| `public.launch_readiness()`           | admins (others get zero rows)    | rows `(item, reason)`                                                               | none                           |

Policies everywhere use `(select public.is_admin())`, so the check runs once per statement.
