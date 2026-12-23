# Legacy app functional inventory: EG Sound & Lighting (`apps/web`)

This inventory was made by reading the code. Status docs were not trusted. Paths are relative to `/home/dylan/projects/EG Sound and Lighting/apps/web` unless they start with `/` or `repo:`. Here `repo:` means the repo root.

**Legend:** REAL = reads or writes the DB or an external API, and the target exists. BROKEN-REAL = real code that targets a table, column or RPC that does not exist. MOCK = hard-coded arrays or simulated `setTimeout`. STATIC = hand-written copy. REDIRECT = the page only redirects.

**Counts:**
- 49 `page.tsx` (23 public, 4 auth, 12 customer, 10 admin) and 5 layouts.
- 58 `route.ts`.
- About 190 components, 13 Genkit flows, 8 Genkit tools.
- 74 tables in active migrations. 29 table names are referenced in code; 13 of them are never created by an active migration.

---

## 0. Cross-cutting facts (read these first)

- **Stack in use:** Next 15 (App Router, `--turbo`), React 18.3, TypeScript, Tailwind 3.4 with shadcn/Radix, Supabase (`@supabase/ssr` 0.4), Zustand 4 (cart only), Genkit 1.20 with `@genkit-ai/google-genai` (model `gemini-2.0-flash-exp`; the docs say "2.5 Flash"), Stripe 19, Resend or SendGrid, Twilio, framer-motion 11, three / R3F / drei. GSAP is installed but **unused**. TanStack Query is installed but **there is no QueryClientProvider**: `hooks/use-optimized-admin-queries.ts` is dead code. Recharts is used in admin charts. Tests use vitest and playwright (`tests/e2e/checkout.spec.ts`, `rental-booking.spec.ts`).
- **Auth gating:** done by `middleware.ts` only. `/admin/*` needs a logged-in user whose email is in `admin_users` with `is_active`. `/customer/*` needs any logged-in user. Everything else is public. The layouts do no gating.
- **Login always redirects to `/customer`.** It ignores `returnUrl` and the admin role (`components/auth/login-form.tsx:47`).
- **13 tables are used but never defined** in active migrations: `rental_reservations`, `quotes`, `coupons`, `ai_operations`*, `approval_queue`*, `ai_approvals`, `audit_trail`, `equipment_maintenance`, `equipment_returns`, `events`, `inventory_adjustments`, `notifications`, `order_tracking`. (*These two are defined only in the disabled migration `supabase/migrations/20250119_ai_operations_tables.sql.disabled`.) As a result the **whole rental booking/return path, quotes, coupons, maintenance, approvals, AI ops logging, admin schedule and admin rentals list are broken against the real schema.**
- **Column mismatches:** routes read `equipment.daily_rate / weekly_rate / quantity_available / status` (book, check-availability, inventory/check). The schema has `rental_price_daily / rental_price_weekly / available_quantity / availability_status`. Routes also read `customers.user_id / stripe_customer_id / default_payment_method_id / metadata`, none of which exist (payment-methods, 2fa, delete, prefs).
- **RPC `deduct_inventory`** (`app/api/orders/create/route.ts:136`) exists only in the disabled `20251014000000_inventory_functions.sql.disabled`. All business SQL functions are disabled (`20251002000000_business_functions.sql.disabled`).
- **The cart cannot be filled from the UI.** No component calls `useCartStore().addItem`. "Add to cart" in the catalog is `console.log` (`components/public/equipment-grid.tsx:176`). So checkout can only be reached with an empty cart.
- **Customer pages fall back to mock data:** `/api/orders` GET is `requireAdmin`, so customer Orders and Recent Orders always get a 403 and render the fallback mock. Profile uses a hard-coded `mockCustomerId='customer-1'`.
- **Image placeholders:** 82 references to `/api/placeholder/WxH`, a route that **does not exist**, so the portfolio, gallery and team images are broken.
- **Missing API endpoints the UI calls:** `/api/invoices`, `/api/ai/health`, `/api/ai/search`, `/api/ai` (in `hooks/useAI.ts`).
- **Missing pages that are linked:**
  - `/services#rentals|installations|production` (home page)
  - `/admin/equipment`, `/admin/equipment/new`, `/admin/equipment/[id]` (inventory page and pagination)
  - `/admin/customers/new`, `/admin/customers/[id]`
  - `/admin/orders/[id]`, `/admin/rentals/[id]`
  - `/dashboard/settings`, `/dashboard/support`
  - `/blog` (whitelisted in middleware, no page)
  - There is **no equipment detail page** (`/equipment/[slug]`).
- **Orphan pages** (no nav or footer link): `/structures`, `/brands`, `/events`, `/projects` (linked only from a component), `/help`, `/quote` (only redirects or quick actions point to it), `/demo`, `/admin/ai-approvals`, `/admin/ai-operations` (not in the admin sidebar).
- **No** `not-found`, `error`, `loading`, `sitemap`, `robots` or OG image files. There is a single root `metadata`. The home page embeds JSON-LD.
- **Duplicated subsystems:**
  - Auth helpers ×3: `lib/auth/auth-helpers.ts`, `lib/auth/helpers.ts`, `lib/api/middleware.ts`, plus `hooks/useSupabase.ts:useAuth` and `lib/auth/auth-provider.tsx:useAuth`.
  - Navigation ×2: `components/ui/eg-navigation.tsx` (used), `components/shared/EGNavigation.tsx` (unused).
  - Error boundary ×2.
  - Lead-qualify routes ×2.
  - Approvals routes ×2 (`approval_queue` and `ai_approvals`).
  - Pricing tiers ×3 (see §4).
- **Debug output in production UI:** `<AuthDebug/>` sits in the root layout. `<SupabaseTest/>` sits on the home page ("Live System Status") and on `/demo`.

---

## 1. Route map (pages)

Audience: P = public, C = customer (login), A = admin, Au = auth.

| # | URL | Group | Aud | Purpose | Data | Key components |
|---|---|---|---|---|---|---|
| 1 | `/` | (public) | P | Home: 3D hero, category tiles (6), service cards (3, links to missing `/services#…`), "Live System Status" debug, CTA | STATIC + debug | `blocks/hero-block` → `blocks/Hero3DScene` (R3F Sparkles), `debug/SupabaseTest`, JSON-LD |
| 2 | `/about` | (public) | P | Company story timeline (2009 to 2024), team (6), values, stats, CTA | MOCK/invented | `public/company-story`, `public/team-members`, `public/values-mission` |
| 3 | `/brands` | (public) | P | Brand partners and equipment by brand category | MOCK/invented (L-Acoustics, Robe and others are not in the real inventory) | `public/brand-partners`, `public/equipment-by-category` |
| 4 | `/equipment` | (public) | P | Equipment catalog with filters (category/brand/price/availability); "view details" opens the rental booking modal | REAL read (`/api/equipment?limit=200`, client-side filtering); add-to-cart = console.log; booking = BROKEN | `public/equipment-filters`, `public/equipment-grid`, `ui/product-card`, `rental/rental-booking-modal` |
| 5 | `/equipment-services` | (public) | P | Services (6, with price strings) and Packages (6) tabs | STATIC/invented prices | `public/services-tab`, `public/packages-tab` |
| 6 | `/events` | (public) | P | Event types (6, with "from $" prices), production capabilities, gallery, testimonials | MOCK (Austin venues, testimonials) | `public/event-types`, `public/production-capabilities`, `public/event-gallery`, `public/event-testimonials` |
| 7 | `/projects` | (public) | P | Portfolio gallery, case studies (4), client stories | MOCK/invented | `public/project-gallery`, `public/case-studies`, `public/client-success-stories` |
| 8 | `/structures` | (public) | P | Stage structures (6), truss systems (6), custom installations (4) | STATIC/invented | `public/stage-structures`, `public/truss-systems`, `public/custom-installations` |
| 9 | `/contact` | (public) | P | Contact form, contact info and hours, contact FAQ | Form = MOCK (`setTimeout`, no submit) | `public/contact-form`, `public/contact-info`, `public/contact-faq` |
| 10 | `/quote` | (public) | P | AI instant quote wizard (event type, venue, A/V/L/staging needs, budget) | REAL-ish → `/api/ai/quote` (Gemini flow with hard-coded fallback catalog; `quotes` insert BROKEN) | `customer/instant-quote-widget` |
| 11 | `/rentals/new` | (public) | P | → `/quote` | REDIRECT | |
| 12 | `/rentals/instant-quote` | (public) | P | → `/quote` | REDIRECT | |
| 13 | `/checkout` | (public) | P | 4-step checkout (info → delivery → payment → review), Stripe Elements, shipping costs | REAL code (create-intent + orders/create) but cart is never filled | `checkout/checkout-stepper`, `checkout/customer-info-form`, `checkout/shipping-form`, `checkout/stripe-checkout-form` |
| 14 | `/checkout/success` | (public) | P | Order confirmation screen | STATIC | |
| 15 | `/faq` | (public) | P | FAQ (~15 Q&A) | STATIC | inline |
| 16 | `/help` | (public) | P | Help center: search box and topic cards | STATIC/MOCK search | inline |
| 17 | `/rental-terms` | (public) | P | Rental T&Cs (24h periods, deposit, 10% damage waiver, cancellation 7d/48h) | STATIC (placeholder address/phone) | inline |
| 18 | `/shipping` | (public) | P | Delivery, freight, will-call, event delivery fees | STATIC | inline |
| 19 | `/returns` | (public) | P | Sales returns and rental return policy | STATIC | inline |
| 20 | `/privacy` | (public) | P | Privacy policy | STATIC | inline |
| 21 | `/terms` | (public) | P | Terms of service | STATIC | inline |
| 22 | `/demo` | (public) | P | Component showcase ("MCP-Enhanced Components") with sample products | MOCK/dev-only | `ui/product-card`, `debug/SupabaseTest` |
| 23 | (public layout) | (public) | P | Nav and footer shell | | `ui/eg-navigation` (mega-menu, cart badge, user menu), `ui/footer` |
| 24 | `/login` | (auth) | Au | Email/password login (client Supabase) → `/customer` | REAL | `auth/login-form` |
| 25 | `/signup` | (auth) | Au | Signup → `/api/auth/signup` (auth user + `customers` row) → `/login` | REAL | `auth/signup-form` |
| 26 | `/reset-password` | (auth) | Au | Request reset email | REAL (`/api/auth/reset-password`) | |
| 27 | `/reset-password/confirm` | (auth) | Au | Set new password | REAL (`/api/auth/update-password`) | |
| 28 | `/customer` | (customer) | C | Dashboard: stats, active rentals, recent orders, quick actions | stats REAL (`/api/customers/stats`); rentals BROKEN-REAL; orders 403 → mock | `customer/dashboard-overview`, `customer/active-rentals`, `customer/recent-orders`, `customer/quick-actions` |
| 29 | `/customer/dashboard` | (customer) | C | → `/customer` | REDIRECT | |
| 30 | `/customer/orders` | (customer) | C | Order list, filters, details modal | `/api/orders` (admin-only → 403) → MOCK fallback | `customer/orders-list`, `customer/order-filters`, `customer/order-details-modal` |
| 31 | `/customer/rentals` | (customer) | C | Rental list and filters | `/api/rentals/customer` (rental_reservations: BROKEN) → MOCK fallback | `customer/rentals-list`, `customer/rental-filters` |
| 32 | `/customer/rentals/[id]` | (customer) | C | Rental detail, status timeline, return dialog | BROKEN-REAL (`/api/rentals/[id]`, `/return`) | `rental/rental-status-timeline`, `rental/return-equipment-dialog` |
| 33 | `/customer/rentals/book-success` | (customer) | C | Booking confirmation | STATIC | |
| 34 | `/customer/quotes` | (customer) | C | Active quotes, request a quote, past quotes | MOCK (counts and lists); request form = `setTimeout` | `customer/active-quotes`, `customer/quote-request-form`, `customer/past-quotes` |
| 35 | `/customer/invoices` | (customer) | C | Invoice list | BROKEN (`/api/invoices` missing) | |
| 36 | `/customer/payment-methods` | (customer) | C | Manage saved cards (Stripe) | BROKEN-REAL (customers lacks `stripe_customer_id`) | `customer/payment-methods-manager` |
| 37 | `/customer/profile` | (customer) | C | Profile form, addresses CRUD, tier display, stats, account settings | addresses use mock id `customer-1` → fail; profile/tier/stats MOCK; account-settings calls the real `/api/customers/me/*` | `customer/profile-form`, `customer/address-management`, `customer/customer-tier-display`, `customer/account-statistics`, `customer/account-settings` |
| 38 | `/customer/settings` | (customer) | C | Notifications, security (password), privacy, danger zone (delete) | MOCK (these components do not call the APIs) | `customer/notification-preferences`, `customer/password-change-form`, `customer/privacy-settings`, `customer/account-deletion` |
| 39 | `/customer/support` | (customer) | C | FAQ, submit ticket, ticket history | MOCK (`setTimeout`; no tickets table) | `customer/faq-section`, `customer/support-ticket-form`, `customer/ticket-history` |
| 40 | `/admin` | (admin) | A | "AI Orchestrator": agent status, KPIs, approval queue, AI activity feed, AI recs, upcoming schedule | mostly MOCK; feed/queue/schedule hit BROKEN-REAL APIs | `admin/ai-agent-status`, `admin/performance-summary`, `admin/approval-queue`, `admin/ai-activity-feed`, `admin/ai-recommendations`, `admin/upcoming-schedule` |
| 41 | `/admin/business` | (admin) | A | Tabs: sales pipeline, customers, equipment status, active rentals | pipeline `/api/leads` REAL (falls back to mock); customers and equipment REAL; rentals BROKEN-REAL with mock fallback | `admin/sales-pipeline`, `admin/customer-overview`, `admin/equipment-status`, `admin/active-rentals` |
| 42 | `/admin/marketing` | (admin) | A | Tabs: content management (blog), social publishing, SEO/LLMO, performance | content `/api/blog` REAL (generated_content); others MOCK | `admin/content-management`, `admin/social-publishing`, `admin/seo-llmo-tab` |
| 43 | `/admin/insights` | (admin) | A | Tabs: overview, revenue, marketing, operations analytics | MOCK (hard-coded $ and %) | `admin/revenue-intelligence`, `admin/marketing-intelligence`, `admin/operations-analytics` |
| 44 | `/admin/control` | (admin) | A | Tabs: automation rules (8 agents with confidence thresholds), asset library, integrations (8), settings/team | MOCK | `admin/automation-rules`, `admin/asset-library`, `admin/integrations-tab`, `admin/settings-tab` |
| 45 | `/admin/customers` | (admin) | A | Paginated customer table and search (server component) | REAL (`customers`); row and new links 404 | `dashboard/dashboard-shell`, `ui/table` |
| 46 | `/admin/inventory` | (admin) | A | Equipment table: search, status and category filters, pagination | REAL (`equipment`, `equipment_categories`); edit/new/pagination links point to missing `/admin/equipment*` | `dashboard/dashboard-shell` |
| 47 | `/admin/orders` | (admin) | A | Order table: status and type filters | REAL (`orders` with customer join); detail link 404 | `dashboard/dashboard-shell` |
| 48 | `/admin/rentals` | (admin) | A | Rental table | BROKEN-REAL (`rental_reservations`) | `dashboard/dashboard-shell` |
| 49 | `/admin/ai-approvals` | (admin) | A | HITL approval queue: filter by status/type, approve/reject with notes | BROKEN-REAL (`approval_queue`) | dialog/tabs |
| 50 | `/admin/ai-operations` | (admin) | A | AI ops metrics, recent operations list, CSV export | BROKEN-REAL (`ai_operations`) | |

Layouts: root (`app/layout.tsx`: Inter, dark, CartDrawer, AuthProvider, AuthDebug), public, customer (both use nav and footer), admin (`admin/admin-sidebar`, 9 links), auth (centred card, "EG" green logo tile).

**Orphaned components** with built logic that no page renders:
- `admin/content-generation-dialog`, `admin/lead-qualification-dialog`, `admin/maintenance-tracker`, `admin/low-stock-alerts`, `admin/inventory-adjustment-dialog`, `admin/ai-operations-dashboard`
- `customer/equipment-recommender`, `customer/equipment-recommendation-widget`, `customer/add-payment-method`, `customer/payment-methods-list`, `customer/payment-history`
- `checkout/coupon-input`, `checkout/pricing-breakdown`, `checkout/payment-form`, `checkout/order-confirmation`
- `inventory/rental-calendar`, `inventory/availability-badge`, `rental/equipment-availability-calendar`
- `forms/ContactForm`, `ai/AIDemo`, `agentic/agentic-badge`
- All of `blocks/*` except hero: `audio-mixer-panel`, `lighting-control-panel`, `av-dashboard`, `enhanced-dashboard`, `enhanced-analytics`, `enhanced-data-table`, `equipment-booking-form`, `animated-showcase`, `neon-styling-guide`
- `shared/*`

---

## 2. API map (`app/api/**/route.ts`)

Auth key: Admin = `requireAdmin` or an `admin_users` lookup. Sess = `getSession`/`getUser` (customer). None = public. "BROKEN" means a table or column is missing.

| Path | Methods | Does | Auth | Real? | Tables |
|---|---|---|---|---|---|
| `/api/equipment` | GET, POST | list (search, category, status, pagination, join to categories) / create | GET none, POST Admin | REAL | equipment, equipment_categories |
| `/api/equipment/[id]` | GET, PATCH, DELETE | get / update / soft-retire (`status='retired'`) | GET none, others Admin | REAL | equipment |
| `/api/inventory/check` | POST | check purchase/rental availability for cart items | none | BROKEN (wrong columns, rental_reservations) | equipment, rental_reservations |
| `/api/rentals/check-availability` | GET | availability for an equipment id and date range | none | BROKEN | equipment, rental_reservations |
| `/api/rentals/book` | POST | create reservation, conflict check, queue email+SMS | Sess | BROKEN | customers, equipment, rental_reservations, notification_queue |
| `/api/rentals/customer` | GET | my reservations | Sess | BROKEN | customers, rental_reservations |
| `/api/rentals/[id]` | GET, PATCH | rental detail / update (cancel etc.) | Sess (owner or admin) | BROKEN | rental_reservations, customers, notification_queue |
| `/api/rentals/[id]/return` | POST | start return: condition report, damage, email/SMS | Sess | BROKEN | rental_reservations, equipment_returns, customers, notification_queue |
| `/api/rentals/admin` | GET | all reservations | Admin | BROKEN | rental_reservations |
| `/api/rentals` | GET, POST | admin list/create on legacy `rentals` | Admin | REAL | rentals, equipment |
| `/api/orders` | GET, POST | list orders (admin-only even though customer pages use it) / create | Admin | REAL | orders, order_items |
| `/api/orders/create` | POST | checkout order: guest or customer upsert, order, items, rental reservations, `rpc deduct_inventory`; email is a TODO | Sess optional | PARTIAL/BROKEN (rpc and rental_reservations) | customers, orders, order_items, rental_reservations |
| `/api/orders/[id]` | GET, PATCH | order detail and tracking / status update and notify | Sess or Admin | PARTIAL (order_tracking missing) | orders, order_tracking, customers, notification_queue |
| `/api/payments/create-intent` | POST | Stripe PaymentIntent from a **client-supplied amount** | **none** | REAL (insecure) | none |
| `/api/webhooks/stripe` | POST | verifies signature; handles 8 event types | Stripe signature | STUB (console.log and TODOs; no DB writes) | none |
| `/api/coupons/validate` | POST | validate code against subtotal | none | BROKEN (coupons) | coupons |
| `/api/customers` | GET, POST | admin list / create | Admin | REAL | customers |
| `/api/customers/[id]` | GET, PATCH, DELETE | admin CRUD | Admin | REAL | customers |
| `/api/customers/stats` | GET | my order/rental counts, spend, tier, points | Sess | REAL | customers, orders, rentals |
| `/api/customers/[id]/addresses` | GET, POST | addresses | Sess (owner) | REAL | customer_addresses, customers |
| `/api/customers/[id]/addresses/[addressId]` | PATCH, DELETE | addresses | Sess | REAL | customer_addresses |
| `/api/customers/[id]/preferences` | GET, PUT | preferences | Sess | REAL | customer_preferences |
| `/api/customers/[id]/payment-methods` | GET, POST, DELETE, PATCH | Stripe list/attach/detach/set default | Sess | BROKEN (missing columns) | customers |
| `/api/customers/me/2fa` | GET, POST | toggles a flag in `customers.metadata` (no TOTP) | Sess | BROKEN/fake | customers, audit_trail, notification_queue |
| `/api/customers/me/change-password` | POST | Supabase password update and audit | Sess | PARTIAL (audit_trail missing) | customers, audit_trail, notification_queue |
| `/api/customers/me/delete` | POST, DELETE | soft-delete with a 30-day grace period, blocks if active rentals or orders exist | Sess | PARTIAL | customers, orders, rentals, automated_tasks, audit_trail, notification_queue |
| `/api/customers/me/preferences/communication` | GET, PUT | email/SMS/marketing preferences | Sess | PARTIAL | customers, audit_trail |
| `/api/customers/me/preferences/notifications` | GET, PUT | notification preferences | Sess | PARTIAL | customers, audit_trail |
| `/api/leads` | GET | list leads | Admin | REAL | leads |
| `/api/schedule` | GET | upcoming events | Admin | BROKEN (events) | events |
| `/api/blog` | GET | list blog posts (admin only; **no public blog**) | Admin | REAL | generated_content |
| `/api/notifications/process-queue` | GET, POST | Vercel cron every 5 min; processes an **in-memory** queue (`lib/integrations/notification-queue.ts`), not the DB table | `CRON_SECRET` (default `'development-secret'`) | STUB-ish | none |
| `/api/auth/login` | POST | password login, returns isAdmin/role/customer | none | REAL (unused by the UI) | admin_users, customers |
| `/api/auth/signup` | POST | Supabase signUp and insert into customers | none | REAL | customers |
| `/api/auth/signout` | POST | sign out | none | REAL | none |
| `/api/auth/reset-password` | POST | `resetPasswordForEmail` → `/reset-password/confirm` | none | REAL | none |
| `/api/auth/update-password` | POST | update password | Sess | REAL | none |
| `/api/ai/quote` | POST | instant quote: Genkit `generate-quote` flow, else a hard-coded fallback catalog (**invented gear**: QSC K12.2, JBL VTX…); creates a lead for guests; inserts the quote | none/Sess | PARTIAL (quotes missing) | customers, leads, quotes |
| `/api/ai/recommend-equipment` | POST | Gemini recommendations, then enriches with DB equipment | **none** | REAL (Gemini) | equipment, rentals, ai_operations |
| `/api/ai/equipment-recommendation` | GET, POST | HITL recommendation flow, approval record | Admin | BROKEN (ai_approvals, ai_operations) | admin_users, ai_approvals, ai_operations, admin_audit_log |
| `/api/ai/approve-recommendation` | POST | approve a recommendation (flow) | Admin | PARTIAL | none |
| `/api/ai/content-generation` | GET, POST | blog-post flow; auto-publish into generated_content | Admin | PARTIAL (ai_operations missing) | ai_operations, generated_content, admin_users, admin_audit_log |
| `/api/ai/lead-qualification` | GET, POST | lead-qualification flow; updates lead score | Admin | PARTIAL | leads, ai_operations, admin_users, admin_audit_log |
| `/api/ai/lead-qualify` | POST | duplicate of the above; also email_sequences and notifications | **none** | PARTIAL | leads, ai_operations, email_sequences, notifications, admin_users |
| `/api/ai/operations` | GET | recent AI operations | Admin | BROKEN | ai_operations |
| `/api/ai/metrics/history` | GET | AI metrics time series | Admin | BROKEN | ai_operations |
| `/api/ai/approvals` | GET | list ai_approvals | Admin | BROKEN | ai_approvals |
| `/api/ai/approvals/[id]` | POST | approve/reject | Admin | BROKEN | ai_approvals, admin_audit_log |
| `/api/ai/initialize` | GET, POST | boots the RAG system, Supabase tools and MCP integration; health | **none** | PARTIAL | none |
| `/api/admin/approvals` | GET | approval_queue list | Admin (getUser) | BROKEN | approval_queue |
| `/api/admin/approvals/[id]` | GET, POST | approve/reject, update ai_operations, notify | Admin | BROKEN | approval_queue, ai_operations, notification_queue |
| `/api/admin/ai-operations/metrics` | GET | KPIs by time range | Admin | BROKEN | ai_operations |
| `/api/admin/ai-operations/recent` | GET | recent operations, filtered by type | Admin | BROKEN | ai_operations |
| `/api/admin/ai-operations/export` | POST | CSV export | Admin | BROKEN | ai_operations |
| `/api/admin/inventory/adjust` | POST | stock adjustment with reason and audit | Admin | PARTIAL (inventory_adjustments missing) | equipment, inventory_adjustments, admin_users, admin_audit_log |
| `/api/admin/inventory/low-stock` | GET | equipment below reorder point | Admin | REAL | equipment, admin_users |
| `/api/admin/maintenance/schedule` | GET, POST | list/create maintenance | Admin | BROKEN (equipment_maintenance; the schema has `rental_maintenance_schedules`) | equipment_maintenance, equipment, admin_audit_log |
| `/api/admin/maintenance/[id]` | GET, PATCH, DELETE | maintenance record CRUD | Admin | BROKEN | equipment_maintenance, admin_audit_log |

Shared API utilities live in `lib/api/middleware.ts`: ApiError, apiResponse, validateRequest (zod), requireUser/Admin/AdminRole/Customer, withErrorHandling, an in-memory rateLimit. Test helpers are in `lib/api/test-helpers.ts`. Route tests sit in `app/api/**/__tests__`.

---

## 3. Flows

| Flow | Path through the system | State |
|---|---|---|
| Browse catalog | nav mega-menu or home tiles → `/equipment?category=` → `/api/equipment` → grid and filters | **Working** (read). Category slugs in nav (`audio`, `lighting`, `stage`) and home (`audio-systems`…) do not match each other; seed categories are `audio`/`lighting`/… on `equipment.category`. There is no detail page. |
| Buy (sale) | product → add to cart → CartDrawer → `/checkout` 4 steps → create-intent → Stripe Elements → `/api/orders/create` → `/checkout/success` | **Broken at step 1** (add-to-cart is a no-op). The downstream code exists. Webhook does not mark the order paid. No confirmation email. |
| Rent | catalog → "view details" → RentalBookingModal (dates, qty, price) → `/api/rentals/book` → `/customer/rentals/book-success` | **Broken** (rental_reservations and equipment columns are missing). No deposit or contract or e-sign; there are `rentals.contract_*` and `liability_waiver_signed` columns but no UI. |
| Rental lifecycle | `/customer/rentals` → `[id]` timeline (confirmed → prepared → picked_up → active → returned/overdue) → return dialog (condition, damage) | **Broken** (same table). The UI exists. |
| Instant quote | `/quote` wizard → `/api/ai/quote` → packages (essential/recommended/premium) shown → lead created for guests | **Partial**: the quote is shown (AI or fallback), but the `quotes` insert fails and there is no accept-quote → order path. Fallback prices are invented. |
| Customer quotes | `/customer/quotes` | **Mock**. |
| Contact / enquiry | `/contact` form | **Mock** (no API, no lead created). There is no working general enquiry path except `/quote`. |
| Signup | `/signup` → `/api/auth/signup` → `/login` | **Working** (email confirmation depends on the Supabase settings). |
| Login / logout | `/login` → `/customer`; logout via AuthProvider → `/` | **Working**. No admin redirect, no `returnUrl`. |
| Password reset | `/reset-password` → email → `/reset-password/confirm` → update-password | **Working** (needs `NEXT_PUBLIC_SITE_URL`). |
| Customer dashboard | `/customer` | **Partial** (stats real, the rest broken or mock). |
| Profile / addresses | `/customer/profile` | **Broken** (mock customer id). The API is real. |
| Account settings | profile → account-settings (2FA, password, comms/notification prefs, delete) | **Partial**. `/customer/settings` is a separate, fully mock set. |
| Payment methods | `/customer/payment-methods` | **Broken** (schema). |
| Invoices | `/customer/invoices` | **Broken** (no API, no table). |
| Support tickets | `/customer/support` | **Mock** (no tickets table). |
| Admin equipment CRUD | `/admin/inventory` list → edit/new | **List works.** Create/edit pages are missing; the API (POST/PATCH/DELETE) exists. There is no image upload UI, though the `equipment` storage bucket exists. |
| Admin stock adjust / low stock / maintenance | dialog components | **Orphaned UI**, partial or broken APIs. |
| Admin customers | list/search | **Working read**; detail and new pages are missing. |
| Admin orders | list/filter | **Working read**; no detail page, no status workflow UI (the API PATCH exists). |
| Admin rentals | list | **Broken**. No dispatch, prep or check-in UI. |
| Leads / CRM | `/admin/business` pipeline (`/api/leads`) and lead-qualification dialog (orphaned) | **Partial** (read only; no lead create or edit; AI scoring route exists). |
| Projects / portfolio | `/projects`, `/events` | **Mock** (`portfolio_projects`, `testimonials` and `project_media` tables exist but are unused). |
| Media / assets | `/admin/control` asset library | **Mock** (media_* tables and the equipment bucket are unused by the UI). |
| AI content (blog) | content-generation dialog (orphaned) → `/api/ai/content-generation` → generated_content; `/admin/marketing` list | **Partial**. There is no public blog page. |
| AI social / SEO | admin tabs | **Mock** (the flows exist but are never called). |
| AI approvals (HITL) | `/admin/ai-approvals`, `/admin` queue | **Broken** (tables). |
| Notifications | routes insert notification_queue; the cron processes an in-memory queue | **Not delivered** (no DB consumer). |
| Scheduling / calendar | `/admin` upcoming-schedule → `/api/schedule` | **Broken**. The `appointments` table and Google sync are unused. |

---

## 4. Data model

**Active migrations:** `supabase/migrations/20250929000000_extensions.sql` (vector, pg_trgm etc.), `20250930000000_initial_schema.sql` (323 KB, 74 tables, RLS, triggers), `20251001000000_pgvector_functions.sql`, the `20251020*` RLS and customer-helper fixes, `20251021000000_setup_equipment_storage.sql`, and `20261222000000_restrict_equipment_storage_writes.sql`.

The pgvector functions are `match_embeddings`, `insert_embedding`, `delete_embeddings_by_collection`, `delete_embeddings_by_external_id`, `get_collection_stats` and `hybrid_search`.

**Disabled migrations:**
- `20250119_ai_operations_tables` (ai_operations, approval_queue, email_sequence_enrollments…)
- `20251002000000_business_functions`: calculate_rental_cost, check_rental_availability, get_customer_price, search_equipment, calculate_customer_ltv, queue_customer_notification…
- `20251014000000_inventory_functions`: deduct/restore_inventory, get_low_stock_items

An alternative, earlier schema set lives in `lib/supabase/01-…18-*.sql` (same domain, 18 files, including RLS, functions, triggers and tests). Generated types are in `types/database.ts` (duplicate `database.types.ts`); they cover 135 entries including graphql.

**Tables by domain** (all in the active initial schema):
- **Customers/auth:** customers, customer_addresses, customer_preferences, customer_sessions, customer_auth_attempts, customer_activity_log, customer_notifications, customer_wishlists, customer_reviews, customer_pricing, loyalty_rewards, loyalty_transactions.
- **Catalog:** equipment, equipment_categories, product_attributes, equipment_attribute_values, equipment_bundles, equipment_bundle_items, services.
- **Commerce:** shopping_cart, orders, order_items, payments, payment_methods, payment_attempts.
- **Rental:** rentals, rental_items, rental_availability, rental_extensions, rental_late_returns, rental_maintenance_schedules.
- **CRM/leads:** leads, inquiry_types, lead_email_sequences, appointments.
- **Communication:** email_templates, email_sequences, email_campaigns, communication_logs, sms_logs, notification_queue.
- **Content/SEO:** blog_posts, generated_content, seo_keywords, seo_audits, seo_performance_daily, backlink_opportunities, content_analytics, competitor_analysis.
- **Portfolio/media:** portfolio_projects, project_media, project_timeline, testimonials, media_files, media_thumbnails, media_collections, media_collection_items, media_usage_analytics.
- **AI:** embeddings, ai_processing_queue, ai_operation_costs, ai_model_performance.
- **Analytics:** analytics_daily, business_metrics_realtime, customer_journey_analytics.
- **Admin:** admin_users, admin_teams, admin_team_members, admin_notifications, admin_audit_log, automated_tasks, automated_task_executions, system_health_checks, google_integrations.

**Notable columns and enums:**
- **equipment, pricing:** sale_price, msrp, cost_price, rental_price_daily/weekly/monthly, contractor_price, dealer_price, vip_price, bulk_discount_threshold/percentage, rental_deposit, replacement_cost, minimum/maximum_rental_period.
- **equipment, stock:** total/available/reserved/maintenance/damaged_quantity, reorder_point/quantity.
- **equipment, flags:** is_for_sale, is_for_rent, requires_technician/training.
- **equipment, specs and media:** dimensions, weight_kg, power_requirements, technical_specs (JSONB), image_urls[], primary_image_url, manual/spec_sheet urls.
- **equipment, AI/SEO:** ai_generated_*, seo_keywords, meta_*, structured_data_markup, conversational_description, llmo_score.
- **equipment, status:** `availability_status` ∈ available|rented|maintenance|sold|discontinued|out_of_stock.
- **customers:** customer_tier ∈ retail|contractor|dealer|vip|platinum; customer_type ∈ retail|contractor|dealer|vip|enterprise; account_status; loyalty_points, credit_limit, payment_terms, referral_code, two_factor_enabled. **No** user_id, stripe_customer_id or metadata.
- **orders:** order_type ∈ sale|rental|mixed|quote|service; status ∈ pending…refunded; payment_status ∈ pending|authorized|paid|failed|refunded|partial|disputed; fulfillment_status (including pickup_ready).
- **rentals:**
  - Type: rental_type ∈ standard|long_term|try_before_buy|subscription.
  - Status: status ∈ confirmed|prepared|picked_up|active|returned|overdue|cancelled|completed.
  - Fees and deposit: late/damage/cleaning/extension fees, deposit_* fields.
  - Logistics: delivery_method/fee, delivery and pickup windows, assigned_tech_id, delivery_driver_id.
  - Paperwork and inspections: contract_signed/url, liability_waiver_signed, pre/post_rental_inspection, extension_count.
- **rental_items:** item_status ∈ ready|out|returned|damaged|cleaning|maintenance|retired.
- **leads:** status ∈ new…won|lost|nurturing|unqualified; lead_type; qualification_status; lead_score, estimated_value.
- **services:** pricing_model ∈ fixed|hourly|daily|project|quote|tiered; service_area, travel_charge_rate, max_travel_distance_km.
- **portfolio_projects:** project_type ∈ corporate_event|wedding|concert|theater|conference|trade_show|festival|private_party|installation|rental; also venue, crew, budget, media and testimonial fields.
- **appointments:** type ∈ consultation|site_visit|demo|quote|follow_up|support|delivery|pickup; calendar_sync_status.
- **google_integrations:** integration_type ∈ calendar|gmail|drive|analytics|ads.

**Three pricing-tier systems that conflict:**
1. DB and `stores/cart-store.ts`: retail 0%, contractor 8%, dealer 12%, vip 15%, platinum 20% ("per business specs"; `BUSINESS-SPECS-VALIDATION.md` confirms contractor 8% and VIP 15%).
2. `lib/pricing.ts`: basic/pro/premium at $0/$5k/$25k lifetime spend with 0/5/10% off. It adds a high-demand season (May–Oct, Nov 15–Jan 5, holidays), a 5% bulk discount, weekly rate for 7+ days and 8.5% tax. It is used only by orphaned components.
3. Seed: weekly = 3.5× daily, sale = 20× daily (derived, not real).

**Used but undefined:** see §0 (13 tables). The 2 storage-only functions are `is_active_admin_email()` (from the 2026-12 migration).

**Seed:** `supabase/seed.sql` contains:
- 3 admin users: admin@, manager@, sales@egsoundlighting.com.
- 8 categories: Audio Systems, Lighting, Video Equipment, Staging, Effects, Power, Rigging, DJ Equipment.
- **About 100 real inventory items** with SKUs `EG-AUD-0001…` and image paths in `/images/equipment/*`.
- 7 fake customers (example.com, 555 numbers), 3 fake leads, 3 stub blog posts, 2 orders, 2 rentals, notifications.

`scripts/seed-equipment.ts` contains **invented** items (QSC K12.2 etc.). Do not reuse it.

---

## 5. Integrations

| Integration | Where | State |
|---|---|---|
| Supabase Auth | `lib/supabase/{client,server}.ts`, `middleware.ts`, `lib/auth/*` | Working (email/password). No OAuth or magic link. Admin = row in `admin_users` (roles super_admin, manager, sales). |
| Supabase Storage | bucket `equipment` (public read; writes restricted to active admins by the 2026-12 migration) | Bucket exists; **no app code uses `storage.from`**. Images are served from `/public/images/equipment`. |
| Supabase Realtime | `lib/supabase/realtime.ts` (inventory, orders, rentals, notifications, cart, payments, leads, presence, broadcast) | **Unused.** |
| pgvector / RAG | `lib/ai/core/rag-system.ts` (text-embedding-004), `embeddings` table, SQL functions | Code exists; invoked only via `/api/ai/initialize`. |
| Stripe | `lib/integrations/stripe-client.ts` (PaymentIntent, Checkout Session, customer, refund, payment methods, invoice, webhook verify, application fee); `checkout/stripe-checkout-form` (Elements); `/api/payments/create-intent`, `/api/webhooks/stripe`, payment-methods route | Intent creation is real; the webhook is a stub; payment methods are broken. |
| Email | `lib/integrations/email-service.ts`: Resend (default) or SendGrid. Templates: order confirmation, quote, payment failed, rental reminder, rental confirmation, rental ready, return confirmation, welcome; batch | Real senders. Callers are mostly TODOs or go through the queue. |
| SMS | `lib/integrations/sms-service.ts`: Twilio. Order confirmation, delivery, pickup/return reminders, rental confirmation/ready/return, quote ready, payment reminder, event-day reminder, maintenance alert, Lookup validation | Real code; called from rentals/book and return (broken routes). |
| Notification queue | `lib/integrations/notification-queue.ts` (**in-memory**, priority critical/high/normal/low, retry) plus the DB `notification_queue` table (routes insert; nothing consumes) | Two disconnected systems. |
| Cron | `vercel.json`: `/api/notifications/process-queue` every 5 min; region iad1; security headers | Configured. |
| Genkit / Gemini | `lib/ai/genkit.config.ts` (googleAI plugin, `gemini-2.0-flash-exp`), `lib/ai/index.ts`, `core/genkit-mcp-integration.ts`, `core/confidence-system.ts` | See the flows below. |
| Google Workspace | `google_integrations` and `appointments.calendar_sync_status` in the schema; integrations tab card | **Absent** (no googleapis code). |
| Analytics / maps / social | none (footer social URLs: instagram/facebook/linkedin/youtube `egsoundlighting`, unverified) | Absent. |
| MCP (dev-time) | `repo:.mcp.json` (Supabase read-only `camfzsdrrslkvsgcmyxm`, shadcn, genkit) | Dev tooling only. |

**Genkit flows** (`lib/ai/flows/*`). "Called by" is the route that invokes the flow; "none" means the flow is never called.

| Flow (name) | Purpose | Called by |
|---|---|---|
| `lead-qualification` | score and qualify leads, next action | `/api/ai/lead-qualify`, `/api/ai/lead-qualification` |
| `generate-quote` | event requirements → tiered equipment packages with pricing and discounts (uses `utils/equipment-fetcher.ts` for DB prices and `lib/pricing`) | `/api/ai/quote` |
| `equipment-recommendation` | recommendations with HITL above value thresholds | `/api/ai/equipment-recommendation`, `/api/ai/approve-recommendation` |
| `blog-post-generation` | SEO blog posts with confidence tier and approval | `/api/ai/content-generation` |
| `social-media-generation` | multi-platform social posts | none |
| `seo-optimization` | SEO and LLMO (AI-search) optimisation | none |
| `sales-followup` | follow-ups for quotes and leads | none |
| `inventory-optimization` | purchase/stock recommendations | none |
| `maintenance-scheduling` | predictive maintenance | none |
| `order-fulfillment` | order processing optimisation | none |
| `rental-logistics` | pickup/delivery scheduling | none |
| `business-intelligence` | analytics insights | none |
| `customer-intelligence` | behaviour analysis and personalisation | none |

- **Tools** (`lib/ai/tools/*`): `search_equipment`, `check_equipment_availability`, `create_rental`, `lookup_customer`, `get_business_analytics` (supabase-tools); `score-lead`, `recommend-products` (business-tools).
- **Confidence system** (`lib/ai/core/confidence-system.ts`): 4 tiers. Tier 1 is autonomous, Tier 2 executes and notifies, Tier 3 needs review, Tier 4 is human-led. Per-operation value thresholds. Tests are in `lib/ai/core/__tests__/`.
- **Admin "agents" shown in the UI** (mock, `admin/ai-agent-status`, `admin/automation-rules`): Lead Qualifier, Quote Generator, Blog Writer, Social Publisher, Email Responder, SEO Optimizer, Inventory Optimizer, Pricing Adjuster.
- **Client hook** `hooks/useAI.ts`: lead qualification, content generation, customer support, metrics, batch, AI search, cost monitoring, status. It calls the missing `/api/ai`, `/api/ai/search` and `/api/ai/health`.

---

## 6. Content and assets

**Real business data (reuse this):**
- `repo:docs/EG 2025 INVENTORY.xlsx` and `repo:docs/Copy of EG 2025 INVENTORY.pdf`: **the source of truth for inventory** (item, qty, daily price).
- `repo:.archive/inventory.json`: a 100-row parse of that file. **The parse is flawed:**
  - The "Lighting" header was swallowed into "Power distrobution", so Sharpy, NWTIIC, Volux, Chauvet, Elation and GrandMA are mis-categorised.
  - "(pin)" became a category.
  - Some rows are sub-items: "f10/d6/f12" mics at $0, "Lighting|QTY|PRICE", "W/ 360° projections", "(bolt)".
  - Midas DL32 has price = "repair".
  - Re-parse from the xlsx.
- **Inventory highlights:**
  - Void Acoustics PA (subs, tops, Bias amps), QSC monitors.
  - Mixers: Midas M32/C32/DL16/DL32, Behringer X32/S32. Mics: Shure, Audix.
  - DJ: Pioneer CDJ-2000NXS2/3000, DJM-900NXS2/A9.
  - Lighting: Sharpy 7R ×28, NWTIIC, Volux, Chauvet FX-B, Elation Dart 360, grandMA2 light.
  - Video: DVS Vizra 3 LED wall ×150 panels, Novastar VX1000/VX600, Panasonic DW10000U projectors ×5.
  - Rigging and power: Tomcat, Applied and Global truss; Motion Labs and other power distro; lifts (T-180, ProX).
  - Lasers: Slick Lasers 4–30 W. Hazers. Cryo: Club Cannon.
  - Signature structures: 44' Domeguys dome ($7,000), dome with 360° projection ($15,000), Projection / Cosmic Butterfly / GeoCrystal / Sacred Plains stages ($2,500 each).
- `supabase/seed.sql`: the inventory turned into `equipment` rows (SKU, slug, category, brand, daily price from the sheet; weekly and sale prices derived).
- `public/images/equipment/*`: **102 product images** (jpg/png, snake_case names matching the seed `primary_image_url`). Sourced by `repo:.archive/*downloader*.py`, `fetch_images.py`, `upload_images.py`, and `repo:tools/image_ingestion/generate_inventory_sql.py`, which holds a `REAL_IMAGES` map of manufacturer image URLs. These are **manufacturer images: check the licence.**
- `repo:.archive/temp_images/` (17), `image_mapping.json`, `foolproof_image_mapping.json`, `local_image_mapping.json`, `update_brands.sql`, `patch_*.py`: the image and brand patching pipeline.

**Brand identity:**
- Name: "EG Sound and Lighting", tagline "Premium Audio/Visual Solutions".
- Domain egsoundlighting.com (emails info@, support@, rentals@, returns@, logistics@, legal@, privacy@, noreply@). `support@egsound.com` also appears, which is inconsistent.
- **No logo file, no favicon, no photography** in the repo. The only "logo" is a text "EG" tile on neon green (auth layout).
- Possible people: "Eric Garcia, Founder & CEO" (`components/public/team-members.tsx`). "EG" may mean Eric Garcia, but this is **unverified**. `dylan@`, `eric@`, `sarah@`, `mike@`, `emma@` appear; `admin/settings-tab` lists "Dylan (You)".

**Page copy worth keeping as drafts** (rewrite the facts):
- Services: `components/public/services-tab.tsx` (Custom AV Installation, Event Production, Technical Staffing $75–150/hr, Delivery & Setup from $150, System Design Consultation $200/session, Training $500/day).
- Packages: `packages-tab.tsx` (Wedding Essentials, Corporate Event Pro, DJ Performance, Festival Sound, Small Venue Starter, Live Stream Production).
- Event types: `event-types.tsx` (Weddings from $850, Corporate, Concerts/Festivals, Galas, Graduations, Private parties from $400).
- Capabilities: `production-capabilities.tsx`. Structures: `stage-structures.tsx`, `truss-systems.tsx`, `custom-installations.tsx` (house of worship, corporate AV, school auditorium, home theater).
- Policies: `app/(public)/rental-terms` (24h periods, deposit, 10% damage waiver, cancellation 7d full / 48h–7d 50% / <48h none), `shipping` (local delivery $50–150, event delivery $200–400, white-glove $500, will-call Mon–Fri 8–6), `returns`, `privacy`, `terms`, `faq` (~15 Q&A), `components/public/contact-faq.tsx`, `components/customer/faq-section.tsx`.
- Contact hours: Mon–Fri 9–6, Sunday by appointment (`components/public/contact-info.tsx`).
- Nav taxonomy (`components/ui/eg-navigation.tsx`): Audio (PA Systems, Microphones, Mixers, Speakers), Lighting (LED Fixtures, Moving Heads, Control Systems, Special Effects), Stage (Staging, Rigging, Curtains & Drapes).

**Flagged as invented or placeholder (do not carry over as fact):**
- Phone `(555) 123-4567` / `123-4999` in about 25 files.
- Address "123 Professional Drive, Audio City, AC 12345" (terms, returns, rental-terms).
- "Since 2009 / 15+ years / 400+ clients / 200+ years combined / <4h response / avg rating, satisfaction %" (`contact`, `about`, `events`, `projects`, `contact-info`).
- Timeline 2009–2024 (`company-story`).
- Team of 6 (only Eric is possibly real).
- Certifications: ETCP "Certified Riggers", "Certified technicians", "Fully insured", "Award" badges (`projects`, `events`, `equipment-services`, `about`).
- **Testimonials and case studies** (`event-testimonials`, `client-success-stories`, `case-studies`, `project-gallery`, `event-gallery` with Austin venues: Driskill, Moody Theater, "Austin Music Festival 2024"). Location is **unknown**; the brief says only "regional".
- Brand partners (L-Acoustics, Yamaha, Robe, ETC, Barco, ROE…), which **contradict the real inventory**.
- Admin KPIs ($68,450, $47,250…) and fake revenue items (`revenue-intelligence` lists Yamaha QL5, JBL VTX).
- `/api/ai/quote` fallback catalog.
- Seed customers, leads and blog posts.

---

## 7. UI and design system

- **Theme:** dark only (`<html class="dark">`, `bg-black text-white`). shadcn CSS variables in `app/globals.css` (neutral greyscale; dark background 0 0% 0%). `components.json` is the shadcn config.
- **Brand tokens** (`tailwind.config.js`): neon-green `#00ff88` (primary accent), neon-blue `#06b6d4`, neon-purple `#8b5cf6`, neon-orange `#ff8500`, neon-pink `#ff0080`, neon-yellow `#ffff00`.
  - Glows: `shadow-neon-*`.
  - Gradients: `gradient-neon` (green→cyan), `gradient-audio` (purple→cyan), `gradient-lighting` (orange→yellow), `mesh-dark`.
  - Keyframes: pulse-neon, slide-up, scale-in, accordion.
  - Category colour convention: audio = purple, lighting = orange, stage = blue, default = green.
- **Font:** Inter only (next/font).
- **Other theme modules:** `lib/theme-customization.ts` (egTheme, variants, typography, spacing) and `lib/animation-presets.ts` (framer-motion variants: page, card, product card, button, nav, stagger, skeleton, modal, toast, text, audio visualiser, lighting effect, scroll, orchestrated). `components/blocks/neon-styling-guide.tsx` is an orphan style guide.
- **3D:** `components/blocks/Hero3DScene.tsx`. R3F Canvas with drei Sparkles, Float, OrbitControls (autoRotate) and Environment "city"; variants default/audio/lighting/stage. Double lazy-loaded, ssr:false (see `THREE-JS-FIX.md`). It is the only Three.js use.
- **Motion:** framer-motion in about 44 files. GSAP is unused.
- **Shells:**
  - Public and customer: top mega-menu nav (`ui/eg-navigation`, with cart badge and user dropdown) and a 4-column footer.
  - Admin: fixed left sidebar (`admin/admin-sidebar`, 9 items with lucide icons) and a scrolling content area. `dashboard/dashboard-shell` serves the CRUD list pages.
  - Auth: centred card.
  - `ui/customer-navigation.tsx` exists (it links `/customer/quotes`) but is unused.
- **UI kit** (`components/ui/*`): full shadcn set plus custom pieces: `advanced-search`, `loading-states`, `notification-system`, `error-display`, `accessibility-helpers`, `product-card` (category-coloured neon card), `sidebar`, `chart` (Recharts).
- **Mock control-surface widgets** (orphaned; could inspire the "agentic" admin): `blocks/audio-mixer-panel`, `blocks/lighting-control-panel`, `blocks/av-dashboard`.

---

## 8. Feature catalogue

Status key: W = working, P = partial, B = broken (code exists, schema or wiring missing), M = mock or static UI, S = stub, A = absent but implied.

1. **F-01 Marketing home** with 3D hero, category tiles, service cards, CTA. *M/W.* `app/(public)/page.tsx`, `components/blocks/hero-block.tsx`, `Hero3DScene.tsx`
2. **F-02 Global nav** (mega-menu, cart badge, user menu) and footer. *W* (some links dead). `components/ui/eg-navigation.tsx`, `components/ui/footer.tsx`
3. **F-03 Equipment catalog** list with search and filters (category/brand/price/availability). *W.* `app/(public)/equipment/page.tsx`, `components/public/equipment-{grid,filters}.tsx`, `app/api/equipment/route.ts`
4. **F-04 Equipment detail page.** *A* (linked as /admin/equipment/[id] only; no public detail).
5. **F-05 Equipment categories taxonomy.** *P* (DB seeded; nav/home slugs inconsistent). `supabase/seed.sql`, `eg-navigation.tsx`
6. **F-06 Real inventory dataset** (about 100 items, qty, daily price) and 102 product images. *W* (data). `repo:docs/EG 2025 INVENTORY.xlsx`, `supabase/seed.sql`, `public/images/equipment/`
7. **F-07 Shopping cart** (Zustand, persisted, tier discounts, rental/sale lines, drawer). *P* (cannot add items). `stores/cart-store.ts`, `components/cart/cart-drawer.tsx`
8. **F-08 Add to cart** from catalog. *S* (console.log). `components/public/equipment-grid.tsx:176`
9. **F-09 Multi-step checkout** (customer info, delivery/pickup, shipping tiers $0/29.99/59.99, review). *P.* `app/(public)/checkout/page.tsx`, `components/checkout/*`
10. **F-10 Stripe payment** (PaymentIntent and Elements). *P* (unauthenticated, client-set amount). `app/api/payments/create-intent/route.ts`, `lib/integrations/stripe-client.ts`, `components/checkout/stripe-checkout-form.tsx`
11. **F-11 Stripe webhook** (payment succeeded/failed, refund, invoice, checkout session). *S.* `app/api/webhooks/stripe/route.ts`
12. **F-12 Order creation** (guest or customer, items, inventory deduction). *B* (rpc and table missing). `app/api/orders/create/route.ts`
13. **F-13 Order confirmation page.** *M.* `app/(public)/checkout/success/page.tsx`
14. **F-14 Coupons and promo codes.** *B.* `app/api/coupons/validate/route.ts`, `components/checkout/coupon-input.tsx` (orphan), `lib/pricing.ts:validateCoupon`
15. **F-15 Pricing engine** (tier discounts, seasonal demand, bulk, weekly rates, tax 8.5%). *P* (3 conflicting definitions; mostly unused). `lib/pricing.ts`, `stores/cart-store.ts`, `components/checkout/pricing-breakdown.tsx`
16. **F-16 Customer tiers** (retail/contractor/dealer/vip/platinum) and per-item tier prices. *P* (schema plus cart only). `customers.customer_tier`, `equipment.{contractor,dealer,vip}_price`
17. **F-17 Rental availability check** (date range, quantity, conflicts). *B.* `app/api/rentals/check-availability/route.ts`, `app/api/inventory/check/route.ts`, `lib/inventory.ts` (in-memory locks)
18. **F-18 Rental booking modal** (date picker, qty, cost, submit). *B.* `components/rental/rental-booking-modal.tsx`, `rental-date-picker.tsx`, `app/api/rentals/book/route.ts`
19. **F-19 Availability calendars.** *M/orphan.* `components/rental/equipment-availability-calendar.tsx`, `components/inventory/rental-calendar.tsx`, `availability-badge.tsx`
20. **F-20 Rental lifecycle and status timeline** (confirmed→prepared→picked_up→active→returned/overdue). *B.* `app/(customer)/customer/rentals/[id]/page.tsx`, `components/rental/rental-status-timeline.tsx`, `app/api/rentals/[id]/route.ts`
21. **F-21 Rental return** with condition and damage report. *B.* `components/rental/return-equipment-dialog.tsx`, `app/api/rentals/[id]/return/route.ts`
22. **F-22 Rental contracts, waivers, deposits, late/damage fees, extensions.** *A* (schema columns only). `rentals.*`, `rental_extensions`, `rental_late_returns`
23. **F-23 Delivery, pickup and logistics scheduling** (windows, driver, tech). *A* (schema plus the unused rental-logistics flow).
24. **F-24 AI instant quote wizard** (event, venue, needs, budget → tiered packages). *P.* `app/(public)/quote/page.tsx`, `components/customer/instant-quote-widget.tsx`, `app/api/ai/quote/route.ts`, `lib/ai/flows/quote-generation-flow.ts`
25. **F-25 Customer quote management** (active, request, past; accept → order). *M.* `app/(customer)/customer/quotes/page.tsx`, `components/customer/{active-quotes,past-quotes,quote-request-form}.tsx`
26. **F-26 Contact form** and enquiry → lead. *M.* `components/public/contact-form.tsx`, `components/forms/ContactForm.tsx` (orphan)
27. **F-27 Signup** (auth plus customers row). *W.* `components/auth/signup-form.tsx`, `app/api/auth/signup/route.ts`
28. **F-28 Login and logout.** *W* (no role redirect or returnUrl). `components/auth/login-form.tsx`, `lib/auth/auth-provider.tsx`, `app/api/auth/{login,signout}`
29. **F-29 Password reset** (request and confirm). *W.* `app/(auth)/reset-password/**`, `app/api/auth/{reset-password,update-password}`
30. **F-30 Route protection** (admin and customer). *W.* `middleware.ts`
31. **F-31 Admin roles** (super_admin/manager/sales) and role checks. *P.* `admin_users`, `lib/api/middleware.ts:requireAdminRole`
32. **F-32 Customer dashboard overview** (stats, tier, points). *P.* `app/(customer)/customer/page.tsx`, `components/customer/dashboard-overview.tsx`, `app/api/customers/stats/route.ts`
33. **F-33 Customer order history, filters, detail and tracking.** *M* (403 → mock). `app/(customer)/customer/orders/page.tsx`, `components/customer/{orders-list,order-filters,order-details-modal,order-tracker}.tsx`, `app/api/orders/[id]/route.ts`
34. **F-34 Customer rentals list.** *B→M.* `app/(customer)/customer/rentals/page.tsx`, `app/api/rentals/customer/route.ts`
35. **F-35 Customer profile edit.** *M.* `components/customer/profile-form.tsx`
36. **F-36 Address book CRUD.** *B* (UI uses a mock id; API real). `components/customer/address-management.tsx`, `app/api/customers/[id]/addresses/**`
37. **F-37 Saved payment methods** (Stripe). *B.* `app/(customer)/customer/payment-methods/page.tsx`, `components/customer/payment-methods-manager.tsx`, `app/api/customers/[id]/payment-methods/route.ts`
38. **F-38 Invoices list.** *B* (no API or table). `app/(customer)/customer/invoices/page.tsx`
39. **F-39 Payment history.** *M/orphan.* `components/customer/payment-history.tsx`
40. **F-40 Notification and communication preferences.** *P* (APIs real-ish; settings page mock). `components/customer/{notification-preferences,account-settings}.tsx`, `app/api/customers/me/preferences/**`, `app/api/customers/[id]/preferences/route.ts`
41. **F-41 Change password** (in-account). *P.* `components/customer/password-change-form.tsx` (mock), `app/api/customers/me/change-password/route.ts`
42. **F-42 Two-factor auth.** *S* (flag only, no TOTP). `app/api/customers/me/2fa/route.ts`
43. **F-43 Account deletion** (30-day soft delete, GDPR). *P.* `components/customer/account-deletion.tsx`, `app/api/customers/me/delete/route.ts`
44. **F-44 Privacy settings** (data export, consent). *M.* `components/customer/privacy-settings.tsx`
45. **F-45 Support center** (FAQ, ticket submit, ticket history). *M.* `app/(customer)/customer/support/page.tsx`, `components/customer/{faq-section,support-ticket-form,ticket-history}.tsx`
46. **F-46 Customer quick actions.** *M.* `components/customer/quick-actions.tsx`
47. **F-47 Loyalty points and rewards.** *A* (schema `loyalty_*`; stats show points).
48. **F-48 Wishlist and reviews.** *A* (schema only).
49. **F-49 AI equipment recommender** (customer-facing). *P/orphan.* `components/customer/equipment-recommender.tsx`, `equipment-recommendation-widget.tsx`, `app/api/ai/recommend-equipment/route.ts`, `app/api/ai/equipment-recommendation/route.ts`
50. **F-50 Services and packages pages.** *M.* `app/(public)/equipment-services/page.tsx`, `components/public/{services-tab,packages-tab}.tsx`
51. **F-51 Events page** (types, capabilities, gallery, testimonials). *M.* `app/(public)/events/page.tsx`, `components/public/event-*.tsx`, `production-capabilities.tsx`
52. **F-52 Projects and portfolio** (gallery, case studies, success stories). *M* (schema `portfolio_projects` unused). `app/(public)/projects/page.tsx`, `components/public/{project-gallery,case-studies,client-success-stories}.tsx`
53. **F-53 Structures and installations** (stages, truss, custom installs). *M.* `app/(public)/structures/page.tsx`, `components/public/{stage-structures,truss-systems,custom-installations}.tsx`
54. **F-54 About page** (story, team, values). *M.* `app/(public)/about/page.tsx`, `components/public/{company-story,team-members,values-mission}.tsx`
55. **F-55 Brands page.** *M* (contradicts the inventory). `app/(public)/brands/page.tsx`, `components/public/{brand-partners,equipment-by-category}.tsx`
56. **F-56 Legal and policy pages** (privacy, terms, rental terms, shipping, returns). *M* (placeholder contact details). `app/(public)/{privacy,terms,rental-terms,shipping,returns}/page.tsx`
57. **F-57 FAQ and help center.** *M.* `app/(public)/{faq,help}/page.tsx`, `components/public/contact-faq.tsx`
58. **F-58 Public blog.** *A* (middleware whitelists /blog; content stored in generated_content and blog_posts).
59. **F-59 SEO:** metadata, JSON-LD, sitemap, robots. *P* (root metadata and home JSON-LD only).
60. **F-60 Admin shell and sidebar.** *W.* `app/(admin)/layout.tsx`, `components/admin/admin-sidebar.tsx`
61. **F-61 Admin AI orchestrator dashboard** (agent status, KPIs, queue, feed, recs, schedule). *M/B.* `app/(admin)/admin/page.tsx`, `components/admin/{ai-agent-status,performance-summary,approval-queue,ai-activity-feed,ai-recommendations,upcoming-schedule}.tsx`
62. **F-62 Admin customers list and search.** *W*; detail and create *A*. `app/(admin)/admin/customers/page.tsx`, `app/api/customers/**`
63. **F-63 Admin inventory list and filters.** *W*; create/edit UI *A* (API W). `app/(admin)/admin/inventory/page.tsx`, `app/api/equipment/**`
64. **F-64 Equipment image upload** (storage bucket `equipment`). *A* (bucket and policies only). `supabase/migrations/20251021000000_setup_equipment_storage.sql`, `20261222000000_restrict_equipment_storage_writes.sql`
65. **F-65 Stock adjustment** with audit. *P/orphan.* `components/admin/inventory-adjustment-dialog.tsx`, `app/api/admin/inventory/adjust/route.ts`
66. **F-66 Low-stock alerts.** *W API / orphan UI.* `components/admin/low-stock-alerts.tsx`, `app/api/admin/inventory/low-stock/route.ts`
67. **F-67 Maintenance scheduling and tracking.** *B/orphan.* `components/admin/maintenance-tracker.tsx`, `app/api/admin/maintenance/**`
68. **F-68 Admin orders list and filters.** *W*; detail and status workflow *A* (API PATCH exists). `app/(admin)/admin/orders/page.tsx`, `app/api/orders/**`
69. **F-69 Admin rentals list.** *B.* `app/(admin)/admin/rentals/page.tsx`, `app/api/rentals/{admin,route}.ts`
70. **F-70 Business ops tabs** (pipeline, customers, equipment status, active rentals). *P.* `app/(admin)/admin/business/page.tsx`, `components/admin/{sales-pipeline,customer-overview,equipment-status,active-rentals}.tsx`
71. **F-71 Leads list and pipeline.** *P* (read only). `app/api/leads/route.ts`, `components/admin/sales-pipeline.tsx`
72. **F-72 AI lead qualification and scoring.** *P/orphan UI.* `components/admin/lead-qualification-dialog.tsx`, `app/api/ai/lead-qualif{y,ication}/route.ts`, `lib/ai/flows/lead-qualification-flow.ts`
73. **F-73 Lead capture** (create lead from web). *P* (only via the /quote guest path). `app/api/ai/quote/route.ts`
74. **F-74 Marketing: blog content management** (list). *P.* `app/(admin)/admin/marketing/page.tsx`, `components/admin/content-management.tsx`, `app/api/blog/route.ts`
75. **F-75 AI blog generation** with approval and auto-publish. *P/orphan UI.* `components/admin/content-generation-dialog.tsx`, `app/api/ai/content-generation/route.ts`, `lib/ai/flows/blog-post-generation-flow.ts`
76. **F-76 Social publishing.** *M* (flow unused). `components/admin/social-publishing.tsx`, `lib/ai/flows/social-media-generation-flow.ts`
77. **F-77 SEO / LLMO optimisation.** *M* (flow unused). `components/admin/seo-llmo-tab.tsx`, `lib/ai/flows/seo-optimization-flow.ts`
78. **F-78 Business insights** (revenue, marketing, operations analytics). *M.* `app/(admin)/admin/insights/page.tsx`, `components/admin/{revenue-intelligence,marketing-intelligence,operations-analytics}.tsx`, `lib/ai/flows/business-intelligence-flow.ts`
79. **F-79 Automation rules** (per-agent confidence thresholds, on/off). *M.* `components/admin/automation-rules.tsx`, `lib/ai/core/confidence-system.ts`
80. **F-80 Asset and media library.** *M* (media_* schema unused). `components/admin/asset-library.tsx`
81. **F-81 Integrations panel** (Instagram, Facebook, Stripe, Google Workspace, GA, Twilio, Drive, Mailchimp). *M.* `components/admin/integrations-tab.tsx`
82. **F-82 Admin settings and team management.** *M.* `components/admin/settings-tab.tsx`
83. **F-83 AI approvals (HITL) queue.** *B.* `app/(admin)/admin/ai-approvals/page.tsx`, `app/api/admin/approvals/**`, `app/api/ai/approvals/**`
84. **F-84 AI operations monitoring, metrics and CSV export.** *B.* `app/(admin)/admin/ai-operations/page.tsx`, `app/api/admin/ai-operations/**`, `app/api/ai/{operations,metrics/history}`, `components/admin/{ai-operations-dashboard,ai-performance-charts}.tsx`
85. **F-85 Upcoming schedule and calendar.** *B.* `components/admin/upcoming-schedule.tsx`, `app/api/schedule/route.ts`
86. **F-86 Appointments** (consultation, site visit) and Google Calendar sync. *A* (schema only).
87. **F-87 Email sending** (Resend/SendGrid) with 8 templates. *P* (few callers). `lib/integrations/email-service.ts`
88. **F-88 SMS sending** (Twilio) with 11 templates. *P.* `lib/integrations/sms-service.ts`
89. **F-89 Notification queue and cron processor.** *P/S* (in-memory vs DB). `lib/integrations/notification-queue.ts`, `app/api/notifications/process-queue/route.ts`, `vercel.json`
90. **F-90 Email sequences and campaigns** (nurture, abandoned cart). *A* (schema only).
91. **F-91 Realtime subscriptions** (inventory, orders, presence). *A in UI* (lib exists). `lib/supabase/realtime.ts`
92. **F-92 RAG / semantic search** (pgvector, embeddings). *P* (only via /api/ai/initialize). `lib/ai/core/rag-system.ts`, `supabase/migrations/20251001000000_pgvector_functions.sql`
93. **F-93 Genkit tool layer** (search equipment, availability, create rental, lookup customer, analytics, score lead, recommend). *P.* `lib/ai/tools/*`
94. **F-94 Unused AI flows:** sales follow-up, inventory optimisation, maintenance scheduling, order fulfilment, rental logistics, customer intelligence. *S.* `lib/ai/flows/*`
95. **F-95 AI client hooks and demo.** *B* (missing endpoints). `hooks/useAI.ts`, `components/ai/AIDemo.tsx`
96. **F-96 Audit logging** (admin_audit_log, audit_trail). *P.* Used by admin and me/* routes.
97. **F-97 Error boundaries and error handling hooks.** *W.* `components/error-boundary.tsx`, `components/shared/error-boundary.tsx`, `hooks/use-error-handler.ts`, `components/providers/error-provider.tsx`
98. **F-98 API rate limiting** (in-memory). *P.* `lib/api/middleware.ts`
99. **F-99 Security headers and deploy config** (Vercel iad1). *W.* `vercel.json`, `next.config.js` (images allow any host)
100. **F-100 Debug widgets in production UI** (AuthDebug, SupabaseTest, /demo). *W (remove).* `components/debug/*`, `app/(public)/demo/page.tsx`
101. **F-101 Mock A/V control surfaces** (mixer, lighting console, AV dashboard). *M/orphan.* `components/blocks/{audio-mixer-panel,lighting-control-panel,av-dashboard}.tsx`
102. **F-102 Inventory image ingestion pipeline.** *W (offline scripts).* `repo:tools/image_ingestion/generate_inventory_sql.py`, `repo:.archive/*.py`
103. **F-103 Test suites:** vitest (cart, pricing, inventory, confidence, stripe, notification queue, API routes, components) and playwright e2e (checkout, rental booking). *P.* `**/__tests__`, `tests/e2e/*`
104. **F-104 Admin and DB scripts** (seed admin, apply schema, validate env/AI, pgvector test, quick deploy). *P.* `scripts/*`
