# Contract: new settings of the environment

Added to `lib/env/schema.ts` and `.env.example` (rules: `specs/001-data-foundation/contracts/env.md`).

| Name                                                     | Needed                            | Rule                                                                                    |
| -------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------- |
| `AUTH_HASH_KEY`                                          | always                            | at least 32 characters; on an `https` site no placeholder and not equal to the other    |
| `JOBS_SECRET`                                            | always                            | the same                                                                                |
| `MAILPIT_URL`                                            | development and tests             | refused when `NEXT_PUBLIC_SITE_URL` is `https`                                          |
| `RESEND_API_KEY`, `EMAIL_FROM`                           | on the live site                  | exist already; needed when the site is `https`                                          |
| `AUTH_PROVIDERS`                                         | no                                | list of `google`, `azure`, `apple`                                                      |
| `NEXT_PUBLIC_APPLE_CLIENT_ID`                            | with `apple`                      |                                                                                         |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | no                                | both or none; no test keys on an `https` site                                           |
| `TRUST_PROXY_HEADER`                                     | on an `https` site outside Vercel | `1`; refused on Vercel (`VERCEL=1`). Without either, all visitors would share one count |

Provider keys and the service's own Turnstile secret live in the service's settings, not in the app.
