# EG platform: stack research by layer (verified 2026-12-23)

Inputs: `/home/dylan/projects/eg-platform/docs/PLAN.md` (rev 2, §4–§5), `/home/dylan/projects/eg-platform/package.json`, `next.config.ts`, `components.json`, `eslint.config.mjs`, `renovate.json`.
Sources: `npm view <pkg> version time` (date = publish date of the `latest` version), `npm view … peerDependencies`, nodejs.org/dist/index.json, GitHub releases API, and the official docs/changelogs named in the rows. "npm" in the Source column means npm registry on 2026-12-23.

**Bottom line:** the PLAN stack is current and mostly correct. Framework, React, Tailwind, shadcn/Base UI, Supabase, Stripe, Resend, Zod, testing and CI are all on the latest release or one patch behind. What needs changing: the runtime (Node 22 → 26 LTS), TypeScript (5.9.3 → 6.0.3, the newest version typescript-eslint supports), a few missing v1 pieces (rate limiting/bot protection, error monitoring, URL state, date/time handling, a JSON-LD type package), the AI layer for v2 (drop Genkit), one deprecated package (React Email components) and the scheduling mechanism (Vercel Cron Jobs are now "legacy"). Also, TanStack Query and Zustand are probably not needed in v1.

---

## 1. Runtime and framework

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| Node.js | `>=22.13`, local 22.23.5 | **26.15.1 LTS "Lithium"** (2026-12-17); 24.24.0 LTS; 22.24.0 maintenance LTS (nodejs.org) | **Node 26 LTS** (mise `26`, `engines.node: "^24.11 \|\| ^26"`, CI on 26) | Vercel made Node 26 LTS GA and **the default for new projects** (vercel.com/changelog/node-js-26-lts-is-now-generally-available-on-vercel). Node 22 is in maintenance. Vitest 5 engines allow `>=26`. | now |
| Next.js | 16.5.x (16.5.3 installed) | **16.5.3** (2026-12-17); canary 16.6.0-canary.34 (npm) | Keep 16.5.x | Latest stable. `cacheComponents` + `partialPrefetching` are already on in `next.config.ts`. 16.5 adds faster Turbopack builds, `next build --analyze` and `next upgrade --ci` (nextjs.org/blog/next-16-5, 2026-12-02). No reason to look at alternatives (TanStack Start, React Router 7): Next is the Vercel-native, Claude-best-known option. | now |
| React | 19.3 (19.3.1) | **19.3.1** (2026-10-14) | Keep. Use **`<ViewTransition>`** (stable in 19.3, react.dev/blog/2026/09/09/react-19-3) for catalog→detail and page transitions; `<Activity>` (stable since 19.2) for admin tabs/drawers that keep state; `useActionState` / `useOptimistic` with Server Actions | All are stable. They remove the need for an animation library on page transitions. | v1 |
| Caching model | `revalidateTag(tag, profile)` note | Next 16 Cache Components | **`'use cache'` + `cacheTag`/`cacheLife`** for catalog/marketing data; `updateTag()` from admin Server Actions after edits; availability and price **never cached** | Matches `cacheComponents: true`. Availability must always be live (domain rule). | v1 |
| Mutations | implied | — | **Server Actions** for all first-party forms (inquiry, quote accept, admin CRUD); Route Handlers only for Stripe webhooks, the schedule/cron endpoint and any public API | Fewer endpoints. Progressive enhancement comes free. | v1 |
| Bundler | Turbopack default | Turbopack (Next 16.5) | Keep | — | now |

## 2. Language and tooling

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| TypeScript | **5.9.3 pinned**, "<6.1" | `latest` = **7.1.2** (Go-native, 2026-12-17); 6.0.3 (2026-04-16); 7.0.2 (2026-07-08) (npm) | **6.0.3, pinned** (renovate already allows `<6.1.0`) | `typescript-eslint` 8.77.0 (2026-12-21) and `eslint-config-next` 16.5.3 both peer `typescript >=4.8.4 <6.1.0`. 6.0 is the bridge release that applies TS 7's deprecations, so it makes the later move to 7 easy. **Correct the PLAN note:** TS 7 installs fine as a native binary. It's held back because typescript-eslint support is incomplete: `@typescript-eslint/typescript-estree` has an **optional, experimental native backend** (`@typescript/native` = `typescript@>=7.1`), and bugs are still open (#13407, #13375). | now |
| TS 7 / tsgo | "never latest" | 7.1.2 (stable) | **Later:** move to TS 7 when typescript-eslint marks its native backend stable (track #13407/#13375), or when eslint-config-next widens its peer range | Gives 5–10x faster `tsc`. Not worth a split toolchain while v1 is small. | later |
| Linter | ESLint 10 + eslint-config-next 16.5 | eslint **10.17.0** (2026-12-11); typescript-eslint 8.77.0; Biome 2.6.12; oxlint 1.99.0 (npm) | **Keep ESLint 10 flat config**. Add **type-aware** rules: `typescript-eslint` `strictTypeChecked` subset with `no-floating-promises` and `no-misused-promises` (Server Actions), `switch-exhaustiveness-check` (booking status machines) | `eslint-config-next` carries the Next, React Hooks 7 (React Compiler rules) and jsx-a11y rules; Biome and Oxlint don't replicate them fully. The custom money rules already rely on ESLint. Oxlint as a pre-pass only if lint time gets painful. | now |
| Formatter | Prettier 3.10 + tailwind plugin | prettier **3.10.3** (2026-12-14); prettier-plugin-tailwindcss 0.8.1 (2026-07-15) | Keep | Boring. The plugin sorts classes. | now |
| Env validation | none | `@t3-oss/env-nextjs` 0.13.11 (2026-03-22) | **Add a Zod 4 schema in `lib/env.ts`** (no extra dependency), imported by `next.config.ts` so the build fails on a missing var | Catches missing Stripe/Supabase/Resend keys at build time, not in production. | now |
| Package manager | npm | — | Keep npm (lockfile exists; sandboxed workstation) | pnpm brings no v1 benefit. | — |

## 3. Styling and UI

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| Tailwind CSS | 4.3 (4.3.3 pinned exact) | **4.3.5** (2026-11-06) (npm) | **Bump `tailwindcss` + `@tailwindcss/turbopack` to 4.3.5** (keep them in lockstep) | Patch releases. No reason to stay on 4.3.3. | now |
| Component system | shadcn CLI 4.x, `style: base-nova` | shadcn **4.24.1** (2026-12-04); `@base-ui/react` **1.10.0** (2026-12-18); `radix-ui` 1.9.1 (npm) | **Keep shadcn `base-nova` on Base UI** | Already installed. Base UI is the actively developed headless layer (MUI team) and shadcn's newer default. Don't mix in Radix. | now |
| Class merge | `cn` 0.5.2 | `cn` 0.5.2 (2026-11-02, by shadcn, replaces clsx + tailwind-merge) | Keep | Verified as shadcn's own package (repo shadcn-ui/cn), not a typosquat. | — |
| Icons | lucide-react 1.96 | **1.96.0** (2026-12-23) | Keep | shadcn default. | — |
| Animation | (legacy: Framer Motion, GSAP) | `motion` **15.0.3** (2026-12-15) | **CSS + `tw-animate-css` + React `<ViewTransition>` first; add `motion` 15 only for the hero/scroll effects** (import `motion/react`, use `LazyMotion`) | Keeps client JS small for the LCP < 2.5 s budget. GSAP is not needed. | v1 (only if needed) |
| 3D | deferred (three/R3F removed) | three 0.188.0 (2026-12-21); @react-three/fiber 9.8.2; drei 10.7.9 | **Keep deferred.** When it comes back: R3F 9 + drei 10, dynamically imported, poster-image fallback | — | later |
| Fonts | Inter | `next/font` | `next/font/google` Inter (variable), self-hosted by Next | No layout shift, no third-party request. | v1 |
| Date picker / calendar | none named | `react-day-picker` **10.0.3** (2026-12-13) (what the shadcn Calendar uses); `@fullcalendar/react` 7.2.0; `@schedule-x/react` 4.1.0 | **shadcn Calendar (react-day-picker 10)** for booking date ranges. **Admin availability calendar:** build a custom resource-by-day grid with Tailwind (read-only in v1) | FullCalendar's resource timeline is a paid premium plugin. A read-only grid over the `reservations` table is simple. | v1 |

## 4. Forms and validation

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| Schema | Zod 4.6 | **4.6.7** (2026-10-12) | Keep. **One schema per form, shared by client and Server Action** | — | — |
| Form library | RHF 7.94 + @hookform/resolvers 7.x | react-hook-form **7.94.0** (2026-12-18); @hookform/resolvers **7.0.26** (2026-12-22); @tanstack/react-form 1.33.6; @conform-to/react 1.21.5 | **Keep RHF + resolvers** for complex client forms (admin quote builder, booking wizard). **Simple public forms (inquiry, contact):** plain `<form action={serverAction}>` + `useActionState` + Zod, no library | The shadcn `Field`/`Form` components target RHF. Claude knows it best. Server-action-only forms need no library. TanStack Form/Conform add nothing for this scope. | v1 |
| Action wrapper | none | `next-safe-action` 8.7.4 | **Don't add.** Write a ~30-line `lib/actions/safe-action.ts` helper (auth check via `getClaims()`, Zod parse, typed result) | One small helper the owner controls, not a dependency. | v1 |

## 5. Data fetching and client state

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| Server data | TanStack Query 5.108 ("provider actually set up") | **5.108.9** (2026-12-18); **there is no v6** (dist-tags only go to v5) (npm) | **Default: Server Components + `'use cache'` + Server Actions. Remove TanStack Query from v1 dependencies**; add it back only if a screen needs client polling/infinite scroll (admin check-in list, live availability) | With Cache Components and Server Actions, most reads are RSC. An unused provider is dead weight. Supabase Realtime can push admin updates if needed. | now (remove) |
| Client state | Zustand 5.1 (cart/booking draft) | **5.1.1** (2026-12-22) | **Replace with nuqs for the booking draft** (dates, item, qty in the URL); drop Zustand unless a real cross-tree client store appears | A booking draft in the URL is shareable, survives refresh, works with RSC and is SEO-safe. No cart in v1 (D5). | now |
| URL state | none | `nuqs` **2.10.3** (2026-11-10) | **Add nuqs** for catalog filters/search/sort and booking dates | Supports the Next App Router officially. Typed parsers read the same params on the server. | v1 |
| Dates/time | not named | `date-fns` 4.4.0 + `@date-fns/tz` 1.5.0; `temporal-polyfill` 1.0.9 | **date-fns 4 + @date-fns/tz** for business-timezone pickup/return display. Postgres `tstzrange` stays the source of truth | Small, tree-shakable, and handles time zones. Temporal isn't needed yet. | v1 |

## 6. Database and data access

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| Postgres | Supabase PG 17 (`config.jsonc` `major_version: 17`) | Supabase changelog lists 15/17. **No PG 18 GA on Supabase found** (supabase.com/changelog, 2026-12-23) | Keep **PG 17** | It's what Supabase supports. | — |
| Client | supabase-js 2.121 / @supabase/ssr 0.12.7 | supabase-js **2.121.0** (2026-12-21); @supabase/ssr **0.12.7** (2026-09-08); supabase-js `next` tag = 3.0.0-next.29 (prerelease) (npm) | Keep v2. Watch supabase-js 3 GA | Latest stable. | — |
| Query layer | supabase-js only | drizzle-orm 0.45.4; kysely 0.29.10 | **No ORM.** Use supabase-js + generated types for CRUD, and **Postgres functions (RPC)** for the availability/booking engine (`book_items()`, `place_hold()`, `confirm_reservation()`), tested with pgTAP | The concurrency guarantees (EXCLUDE constraint, `FOR UPDATE`) belong in SQL. RLS only applies through PostgREST/RPC. A second data path (Drizzle over a direct connection) would bypass RLS and split the migrations. | v1 |
| Types | `supabase gen types` committed | Supabase CLI **3.8.0** (2026-12-22) | Keep; CI fails if regenerated types differ | — | now |
| Migrations / tests | one history, pgTAP, `db lint` | — | Keep. Add **`supabase db advisors`/lint at level warning** (already in `test:db`) | — | now |
| pgvector | v2 | — | Enable only with the AI features (v2). Use `halfvec` + HNSW | Not needed for v1. | later |
| Search | not named | — | **Postgres FTS**: `tsvector` generated column + GIN index + `pg_trgm` for typos, behind an RPC | About 100 catalog lines. Typesense/Meilisearch would be a service with no payoff. | v1 |
| Realtime | — | — | Optional: Supabase Realtime on `reservations` for the admin calendar | — | later |

## 7. Auth

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| Provider | Supabase Auth; `getClaims()`; magic link; admin TOTP MFA | Supabase Auth; passkeys **beta/experimental** since 2026-05-28 (supabase.com/changelog/46458) | **Keep Supabase Auth.** Turn on **asymmetric JWT signing keys** (so `getClaims()` verifies locally via JWKS, no Auth round-trip). Magic link/OTP for customers; **admins: MFA required (TOTP), checked via `aal2` claim in `proxy.ts` and in RLS (`auth.jwt()->>'aal'`)** | RLS is keyed to `auth.uid()`. Better Auth would mean rebuilding that. | v1 |
| Passkeys | none | Beta (Supabase) | **Later:** offer passkeys for admins once Supabase marks them GA | API may still change. | later |
| Bot/abuse | none | see §15 | BotID on sign-in/magic-link forms | — | v1 |

## 8. Payments

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| SDK / API version | stripe 23.4 | stripe **23.4.0** (2026-12-17), pinned API **`2026-12-16.endive`** (from `node_modules/stripe/cjs/apiVersion.js`) | Keep. **Pin `apiVersion: '2026-12-16.endive'`** explicitly in `lib/payments/stripe.ts` and on the webhook endpoint | Webhook payload shape stays stable when the SDK updates. | v1 |
| Checkout surface | Hosted Checkout, `invoice_creation` | — | Keep **hosted Checkout** (`mode: payment`, `payment_intent_data.setup_future_usage: 'off_session'` with consent text, `invoice_creation`) | Least PCI scope. Apple/Google Pay and Link come free. `@stripe/stripe-js` isn't needed for a redirect. | v1 |
| Deposits / balance | balance invoices | — | Deposit through Checkout; **balance through a Stripe Invoice** (hosted invoice page, auto-email), created by an admin action or the scheduled job | — | v1 |
| Quotes | admin builds quote in app | Stripe Quotes API exists | **Keep quotes in our DB** (they must go through the availability engine); payment through Checkout | Stripe Quotes knows nothing about availability. | v1 |
| Tax | "only if taxable" | Stripe Tax | Keep conditional on the owner input (§10) | — | v1 (conditional) |
| Webhooks | 5 events, idempotent on event id | — | Keep. Verify the signature with the raw body in a Route Handler (`runtime = 'nodejs'`). Store `stripe_event_id` unique | — | v1 |
| Stripe MCP | optional, test key | — | Keep optional | — | now |

## 9. Email and SMS

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| Sending | Resend 6.51 | resend **6.51.2** (2026-12-23) | Keep | — | — |
| Templates | "React Email templates" | **`react-email` 6.11.23** (2026-12-23) now ships the components; **`@react-email/components` is marked "no longer supported" on npm** (last 1.0.12, 2026-04-09) | **Use `react-email` 6** (components + `email dev` preview). Do **not** install `@react-email/components` | Avoids a deprecated package. | v1 |
| SMS | v2 (TCPA) | — | Keep deferred. If added: Twilio Messaging (A2P 10DLC registration takes weeks, so start it early) | — | later |

## 10. Files, media and images

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| Storage | Supabase Storage | — | Keep **Supabase Storage**: public bucket for catalog images (admin-only writes via RLS), **private** buckets for venue uploads / COI / check-in photos (signed URLs). Uploads ≤25 MB go **direct from the browser via signed upload URLs** (`createSignedUploadUrl`) to get around the Vercel 4.5 MB body limit | The data, RLS and auth all live in one place. | v1 |
| Image delivery | next/image | sharp 0.35.6 | **`next/image`** with a `remotePatterns` entry for the Supabase storage host; AVIF/WebP via Vercel Image Optimization | Cloudinary/Vercel Blob not needed. | v1 |
| Hero video | photo/video hero | — | Self-hosted MP4/WebM + poster in `public/` or Storage | — | v1 |

## 11. Content (owner-editable pages)

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| Marketing copy, portfolio, brands, testimonials | MDX/JSON in repo, edited by PR; CMS deferred | `@next/mdx` 16.5.3; Keystatic 0.6.10; Payload 3.97.0; content-collections 0.2.x; velite 0.4.0 | **Keep MDX in repo via `@next/mdx` + Zod-validated frontmatter/JSON loaded by a typed `lib/content.ts`**. Re-evaluate in v2: **Keystatic** (git-based, edits the same files, no DB) if the owner wants to edit without Claude | Payload adds a second admin and DB tables. Sanity adds a paid SaaS. For a solo owner with Claude as editor, PRs are enough. | v1 / later |

## 12. AI layer (v2)

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| SDK | `genkit` 1.45 + `@genkit-ai/google-genai` | genkit 1.45.0 (2026-12-08); **Vercel AI SDK `ai` 7.1.19** (2026-12-23); `@ai-sdk/anthropic` 4.0.128; `@ai-sdk/google` 4.0.149; `@anthropic-ai/sdk` 1.25.0 (2026-12-22); `@google/genai` 3.12.0 (npm) | **Drop Genkit.** Use the **Vercel AI SDK 7** (`generateText`/`generateObject` with Zod schemas, `useChat` for a quote assistant). Choose a provider in v2; it can be swapped behind the SDK. For Claude: `claude-opus-5-6` is the current default model, with `claude-sonnet-5-6` ($2/$10 per MTok) or `claude-haiku-5-5` ($0.10/$0.50) as cheaper options for bulk lead scoring/content, **an owner decision on cost**. Gemini Flash remains an option via `@ai-sdk/google` | Next-native: streaming RSC/Route Handlers, Zod 4 structured output. Durable agents through `@ai-sdk/workflow` on Vercel Workflows. Genkit is Firebase-centric and less known by Claude. | later (v2) |
| Embeddings | pgvector | — | pgvector `halfvec` in Supabase (no separate vector DB) | — | later |
| MCP (in app) | — | `@modelcontextprotocol/sdk` 1.32.3 | Not needed in v1/v2 | — | — |

## 13. Background jobs, scheduling, workflows

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| Reminders (3d/1d/day-of), hold expiry sweep, balance invoices | "Vercel cron" | **Vercel Cron Jobs are now labeled "legacy"**; **Vercel Schedules** (Beta, all plans; IANA timezones, path/function/queue targets, preview envs) (vercel.com/docs/schedules, updated 2026-12-11); `@vercel/schedules` 0.1.0 | **One idempotent sweep route handler** (`/api/jobs/sweep`, secret-authenticated) run **every 15 min**, scheduled with a **static Vercel Schedule (path target)** in the business timezone. Use a `notifications_sent(booking_id, kind)` unique key for exactly-once sends. **Hold expiry is also enforced in SQL** (`expires_at > now()` in the availability query), so the sweep only cleans up | The route code is identical under Cron Jobs if Schedules (beta) misbehaves. DB-driven sweeps are easy to test and replay. | v1 |
| Durable workflows | none | `workflow` **5.13.2** (2026-12-21) (Vercel Workflows: JS SDK no longer labeled beta in the docs; Python is beta) | **Later.** Use Vercel Workflows (`'use workflow'`) for multi-step AI/lead nurturing in v2. Not Inngest/Trigger.dev (an extra vendor) | v1 jobs are simple sweeps. | later |
| Supabase Queues / pg_cron | — | — | Not needed (Vercel side is enough) | One scheduler only. | — |

## 14. Observability and analytics

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| Error monitoring | **none** | `@sentry/nextjs` **11.29.0** (2026-12-21), peers `next ^16` | **Add Sentry** (free Developer tier): `instrumentation.ts` + `instrumentation-client.ts`, `onRequestError`, source maps uploaded in the Vercel build, PII scrubbing on | Payments and bookings need alerting on server errors. Vercel logs alone don't alert. | v1 |
| Tracing | none | `@vercel/otel` 2.3.0 | Not needed separately (Sentry 11 is built on OTel) | — | — |
| Web analytics | "Vercel Analytics or GA4" | `@vercel/analytics` 2.0.1; `@vercel/speed-insights` 2.1.1 | **Vercel Web Analytics + Speed Insights** with **custom events** (`inquiry_submitted`, `quote_accepted`, `booking_paid`, the last two fired server-side from the webhook) | Cookieless, so **no consent banner**. Included with Pro (custom events on Pro). | v1 |
| Product analytics | — | posthog-js 1.467.9 | **Later**, only if funnels/session replay are needed (PostHog Cloud free tier) | Avoids a cookie banner in v1. | later |
| Feature flags | none | `flags` **4.7.0** (Vercel; `@vercel/flags` is deprecated → `flags`) | **Not in v1.** If needed: `flags` SDK with Edge Config | — | later |

## 15. Security

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| Bot protection | none | `botid` **1.5.17** (2026-12-21). BotID Basic is free on all plans (vercel.com/docs/botid) | **Add Vercel BotID (Basic)** on inquiry, magic-link, hold/booking-start and quote-accept actions | Invisible, no CAPTCHA UX, Vercel-native. Turnstile only if leaving Vercel. | v1 |
| Rate limiting | none | Vercel WAF rate-limit rules (Pro; fixed window); `@vercel/firewall` **2.0.2** (2026-12-16) `checkRateLimit`; Upstash ratelimit 2.2.4 | **Vercel WAF rate-limit rules** on `/api/*` and form POSTs + `checkRateLimit` in sensitive Server Actions (holds: per IP/email). **No Upstash** | Holds can be abused to block inventory. Vercel-native, no new service. Also cap active holds per email in SQL. | v1 |
| CSP / headers | none named | Next 16 | **Nonce-based CSP set in `proxy.ts`** (`script-src 'nonce-…' 'strict-dynamic'`, allow `js.stripe.com`/`checkout.stripe.com`, Supabase, Vercel insights), plus HSTS, `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy` (camera allowed on self for the scanner) | A public app that takes payments. | v1 |
| Secrets / supply chain | gitleaks, push protection, Renovate | — | Keep. Add `npm audit signatures` in CI and enable **GitHub CodeQL** (free on public repos) | — | now |
| Server-only boundary | — | `server-only` | Import `server-only` in every module that touches the Supabase secret key or Stripe secret | Prevents a secret from ending up in a client bundle. | now |

## 16. SEO and AI search

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| Metadata | Next metadata, sitemap, robots | Next 16.5 | Keep: `generateMetadata`, `app/sitemap.ts` (including catalog items), `app/robots.ts`, `opengraph-image.tsx` per item | — | v1 |
| Structured data | LocalBusiness JSON-LD | `schema-dts` **2.1.0** (2026-10-02) | Add **`schema-dts`** for typed JSON-LD: `LocalBusiness`, `Product` + `Offer` (rental items), `Service`, `BreadcrumbList`, `FAQPage` | Typed. Rich results. | v1 |
| AI search | LLMO automation cut | — | **Static `app/llms.txt/route.ts`** generated from the catalog + service pages; good semantic HTML; skip the automation | Cheap. Helps AI crawlers. | v1 |
| Redirects | 301 map | — | `redirects()` in `next.config.ts` from the old-site URL map | — | v1 |

## 17. Testing

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| Unit | Vitest 5.1 | vitest **5.1.2** (2026-11-25); `@vitest/coverage-v8` 5.1.2 | Keep. **Add `@vitest/coverage-v8`** (PLAN's CI uses `--coverage`, but the package isn't in `package.json`) | — | now |
| Component | Testing Library + jsdom 31 | @testing-library/react 16.3.3; jest-dom 8.0.0; jsdom 31.3.0 | Keep. Test async RSC through Playwright, not unit tests | — | — |
| E2E + a11y | Playwright 1.66 + axe | @playwright/test **1.66.1** (2026-12-17); @axe-core/playwright **4.14.1** | Keep | — | — |
| Property | fast-check 5 | **5.0.1** (2026-12-17) | Keep (pricing, overlap logic) | — | — |
| Mutation | Stryker 10.2 (pilot) | **10.2.0** (2026-12-18); vitest-runner peers `vitest >=2` | Keep as a pilot | — | — |
| Network mocking | none | `msw` **3.0.13** (2026-12-21) | **Add MSW 3** for Stripe/Resend calls in integration tests; use the Stripe CLI `stripe trigger` in E2E for webhooks | Deterministic tests of external calls. | v1 |
| DB | pgTAP via `supabase test db` | — | Keep, plus concurrency tests (parallel `book_items()` calls) | — | v1 |

## 18. CI/CD and hosting

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| Hosting | Vercel Pro | — | Keep. Set **Function region next to the Supabase region** (e.g. `iad1` with `us-east-1`); Fluid compute (default) | Latency between the functions and the database. | v1 |
| Preview deploys | yes | — | Keep. Previews use a **separate Stripe test account/keys and a separate Supabase project or branch** | — | v1 |
| DB branching | local-only during build (D2) | Supabase Branching (paid, per-branch compute) | **Not during the build.** At Phase 4: one prod project + one staging project (cheaper and simpler than branching for a solo owner) | — | later |
| CI | GitHub Actions per §4.6 | — | Keep; Node 26 in CI; cache `.next/cache` | — | now |
| Deps | Renovate weekly | — | Keep; add `tailwindcss` + `@tailwindcss/*` to one group; keep TS `<6.1.0` | — | now |

## 19. i18n, PWA and warehouse scanning

| Item | PLAN | Latest (verified) | Recommend | Why | Phase |
|---|---|---|---|---|---|
| i18n | none | next-intl 4.17.5 | **Not needed** (single region, English). Keep strings in components; locale-aware money/date via `Intl` | YAGNI. | — |
| PWA | none | `@serwist/next` 9.6.0 (2026-11-25) | **v1: installable manifest only** (`app/manifest.ts`) for the admin check-in screen. **Later:** Serwist offline queue for check-in/out at venues with bad signal | Offline sync of reservations is complex; check-in is a warehouse task (Wi-Fi). | v1 (manifest) / later |
| Barcode/QR scan | none | Native `BarcodeDetector` (Chromium/Android; not Safari desktop); `barcode-detector` **3.2.6** polyfill (ZXing-wasm, 2026-12-11); `@zxing/browser` 0.2.1 | **`barcode-detector` polyfill** (uses native where available) + `getUserMedia` in a client component; **QR labels encode `equipment_units.id`** (print from admin) | Works on iOS Safari as well. One small dependency. | v1 (check-in/out) |
| Maps / delivery distance | none | — | **v1: service-area text + ZIP list**, delivery as a quote line. Later: Google Maps Distance/Routes API for automatic delivery fees | Delivery is quote-only in v1. | later |

---

## Changes to PLAN

1. **§4.0 / §4.6 / engines:** move the runtime to **Node 26 LTS** (mise, CI, `engines.node: "^24.11 || ^26"`). Vercel already defaults new projects to 26.
2. **§5.1 TypeScript:** change "5.9.3 pinned" to **"6.0.3 pinned (<6.1.0)"**. Replace "TypeScript 7 fails to install" with: "TS 7.1 is stable but typescript-eslint's native backend is experimental (#13407/#13375); move when it's stable." Renovate needs no change.
3. **§5.1 State:** **remove `@tanstack/react-query` and `zustand` from v1**; **add `nuqs`** (filters + booking draft in the URL). Reads use RSC + `'use cache'`, writes use Server Actions. Re-add Query only for a proven client-polling screen.
4. **§5.1 Email:** replace "React Email templates" with **`react-email` 6** (the `@react-email/components` package is unsupported).
5. **§5.1 AI (v2):** replace Genkit + `@genkit-ai/google-genai` with **Vercel AI SDK 7** (`ai` + `@ai-sdk/anthropic` or `@ai-sdk/google`; the owner picks the model/cost tier in v2). Durable flows go on Vercel Workflows.
6. **§5.2 Notifications:** replace "Vercel cron" with **one idempotent sweep route on a static Vercel Schedule (path target, business timezone, every 15 min)**. Cron Jobs are legacy; the same route works on either. Hold expiry is also enforced in SQL.
7. **§5.2 Analytics:** decide **Vercel Web Analytics + Speed Insights with custom events** (no GA4, so no cookie banner).
8. **Add to §5.1 (v1):** `@sentry/nextjs` (error alerts), `botid` + Vercel WAF rate-limit rules + `@vercel/firewall` `checkRateLimit` (form/hold abuse), nonce CSP in `proxy.ts`, `schema-dts`, `app/llms.txt`, `date-fns` + `@date-fns/tz`, `barcode-detector` (check-in/out QR), `app/manifest.ts`, `server-only`, a Zod `lib/env.ts`.
9. **Add to §5.3 Domain rules:** the booking engine is **Postgres RPC functions** called via supabase-js (no ORM, no direct DB connection from the app); catalog search uses **Postgres FTS + pg_trgm**; uploads ≥4.5 MB go through **signed upload URLs**; admin routes require **`aal2`** (MFA) in both `proxy.ts` and RLS; enable **asymmetric JWT signing keys** so `getClaims()` verifies locally.
10. **§5.1 Stripe:** pin `apiVersion: '2026-12-16.endive'` in code and on the webhook endpoint; balance payments through Stripe Invoices; `@stripe/stripe-js` not needed (hosted redirect).
11. **§5.1 UI notes:** animations use CSS/`tw-animate-css` + React 19.3 `<ViewTransition>` first, `motion` 15 only if the hero needs it. Booking dates use the shadcn Calendar (react-day-picker 10); the admin availability calendar is a custom read-only grid (no FullCalendar premium license).
12. **§5.6 Content:** keep MDX via `@next/mdx` + Zod-validated content loader; name **Keystatic** as the v2 CMS candidate (not Payload/Sanity).
13. **§4.6 CI:** add `@vitest/coverage-v8` (needed for `--coverage`), CodeQL, `npm audit signatures`; Node 26.
14. **D4 hosting note:** pin the Vercel function region to the future Supabase region; staging = a second Supabase project (not paid branching) at Phase 4.

## Installed versions that are behind latest (package.json vs npm, 2026-12-23)

| Package | Installed | Latest | Action |
|---|---|---|---|
| `tailwindcss` | 4.3.3 (exact) | 4.3.5 (2026-11-06) | Bump to 4.3.5 |
| `@tailwindcss/turbopack` | 4.3.3 (exact) | 4.3.5 (2026-11-06) | Bump with tailwindcss |
| `typescript` | 5.9.3 | 7.1.2 latest; **6.0.3 = newest allowed by typescript-eslint/eslint-config-next** | Bump to **6.0.3** (not 7) |
| `@types/node` | ^22.20.8 | 26.6.12 (2026-12-10) | Bump to `^26` together with the Node 26 move (match the runtime major) |
| `@types/react` | ^19 (resolves 19.3.x) | 19.3.4 | Fine (range covers it) |
| everything else | — | — | **Up to date**: next 16.5.3, react/react-dom 19.3.1, eslint-config-next 16.5.3, eslint 10.x (latest 10.17.0, within `^10`), @base-ui/react 1.10.0, shadcn 4.24.1, lucide-react 1.96.0, zod 4.6.7, react-hook-form 7.94.0, @hookform/resolvers 7.0.26, @tanstack/react-query 5.108.9, zustand 5.1.1, @supabase/supabase-js 2.121.0, @supabase/ssr 0.12.7, supabase CLI 3.8.0, stripe 23.4.0, resend 6.51.2, vitest 5.1.2, @playwright/test 1.66.1, @playwright/mcp 0.0.88, @axe-core/playwright 4.14.1, fast-check 5.0.1, Stryker 10.2.0, jsdom 31.3.0, @vitejs/plugin-react 6.4.0, prettier 3.10.3, prettier-plugin-tailwindcss 0.8.1, tw-animate-css 1.5.0, cn 0.5.2, CVA 0.7.1 (`npm outdated` lists only the four rows above) |

Packages to **remove** if the PLAN changes are accepted: `@tanstack/react-query`, `zustand`.
Packages to **add** (v1): `nuqs`, `react-email`, `@sentry/nextjs`, `botid`, `@vercel/firewall`, `@vercel/analytics`, `@vercel/speed-insights`, `schema-dts`, `date-fns`, `@date-fns/tz`, `barcode-detector`, `server-only`; dev: `@vitest/coverage-v8`, `msw`.
