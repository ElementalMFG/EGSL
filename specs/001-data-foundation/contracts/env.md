# Contract: configuration

| Key                                                                          | Scope           | Required in 001            | Rule                                                                                |
| ---------------------------------------------------------------------------- | --------------- | -------------------------- | ----------------------------------------------------------------------------------- |
| NEXT_PUBLIC_SUPABASE_URL                                                     | client + server | yes                        | URL                                                                                 |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY                                         | client + server | yes                        | non-empty; not a secret key (`sb_secret_`) or a legacy JWT with role `service_role` |
| SUPABASE_SECRET_KEY                                                          | server only     | yes                        | non-empty                                                                           |
| NEXT_PUBLIC_SITE_URL                                                         | client + server | yes                        | URL                                                                                 |
| NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET | per scope       | no (required from 011/012) | prefix `pk_test_`/`pk_live_`, `sk_test_`/`sk_live_`, `whsec_`                       |
| RESEND_API_KEY, EMAIL_FROM, OWNER_ALERT_EMAIL                                | server only     | no (required from 005)     | `re_` prefix, email addresses                                                       |
| ENABLE_REFERENCE_PAGE                                                        | server only     | no (added by 002)          | `1` or unset; read when the site is built                                           |

- On failure, startup and build stop with `Invalid configuration: <KEY>: <issue>` for each bad key. Values are never printed.
- `lib/env/schema.ts` holds the Zod schemas and `parseEnv()`, and is safe in plain Node. `next.config.ts`, the scripts and the tests import it.
- `lib/env/server.ts` re-exports the parsed server env and imports `server-only`, so importing it from client code fails the build. `lib/env/client.ts` exposes only `NEXT_PUBLIC_*`.
- Vitest aliases `server-only` to an empty module.
- Every CI job that loads `next.config.ts` (checks, where `next typegen` loads it before the build does, and e2e) supplies non-secret placeholder values for the required keys.
