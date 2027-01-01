# Contract: configuration

| Key                                                                          | Scope           | Required in 001                                  | Rule                                                                                |
| ---------------------------------------------------------------------------- | --------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------- |
| NEXT_PUBLIC_SUPABASE_URL                                                     | client + server | yes                                              | URL                                                                                 |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY                                         | client + server | yes                                              | non-empty; not a secret key (`sb_secret_`) or a legacy JWT with role `service_role` |
| SUPABASE_SECRET_KEY                                                          | server only     | yes                                              | non-empty                                                                           |
| NEXT_PUBLIC_SITE_URL                                                         | client + server | yes                                              | URL                                                                                 |
| NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET | per scope       | no (required from 011/012)                       | prefix `pk_test_`/`pk_live_`, `sk_test_`/`sk_live_`, `whsec_`                       |
| RESEND_API_KEY, EMAIL_FROM, OWNER_ALERT_EMAIL                                | server only     | first two when the site is `https` (006)         | `re_` prefix, email addresses                                                       |
| ENABLE_REFERENCE_PAGE                                                        | server only     | no (added by 002)                                | `1` or unset; read when the site is built                                           |
| AUTH_HASH_KEY, JOBS_SECRET                                                   | server only     | yes (added by 006)                               | at least 32 characters; on an `https` site not equal and no placeholder             |
| MAILPIT_URL                                                                  | server only     | no (added by 006)                                | URL; refused when the site is `https`                                               |
| AUTH_PROVIDERS                                                               | server only     | no (added by 006)                                | comma-separated list of `google`, `azure`, `apple`                                  |
| NEXT_PUBLIC_APPLE_CLIENT_ID                                                  | client + server | with `apple` (added by 006)                      | non-empty                                                                           |
| NEXT_PUBLIC_TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY                         | per scope       | no (added by 006)                                | both or none; no test keys on an `https` site                                       |
| TRUST_PROXY_HEADER                                                           | server only     | on an `https` site outside Vercel (added by 006) | `1` or unset; refused on Vercel (`VERCEL=1`, which Vercel sets itself)              |

- On failure, startup and build stop with `Invalid configuration: <KEY>: <issue>` for each bad key. Values are never printed.
- `lib/env/schema.ts` holds the Zod schemas and `parseEnv()`, and is safe in plain Node. `next.config.ts`, the scripts and the tests import it.
- `lib/env/server.ts` re-exports the parsed server env and imports `server-only`, so importing it from client code fails the build. `lib/env/client.ts` exposes only `NEXT_PUBLIC_*`.
- Vitest aliases `server-only` to an empty module.
- Every CI job that loads `next.config.ts` (checks, where `next typegen` loads it before the build does, and e2e) supplies non-secret placeholder values for the required keys.
