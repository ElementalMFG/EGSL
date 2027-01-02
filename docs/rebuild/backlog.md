# Rebuild backlog: every requirement and feature, as Spec Kit features

This file is the scope of the rebuild (constitution principle IX), approved by the owner on 2026-12-31. The reasons
and the order come from `master-plan.md`; `operating-model.md` decides how simply each feature is built.

**The old app is the model** for pages, functions, flows, look and motion. Its code, invented facts and faults are not
carried over (`docs/decisions/0005-original-look-and-full-scope.md`). Read the old files, match what they do, improve
it, and rebuild the code.

How to read it:

- **Order:** up to launch, the build order in `core-flows.md` section 4 (the core flows first, owner, 2026-12-31).
  After launch, the stages E to H and inside a stage the order of its table. Numbers are names, not the order. Each row
  becomes one Spec Kit feature (`specs/NNN-name/`), created with `/speckit-specify` and its own number (`--number N`).
- **Deps:** a feature starts only when these are merged. All of them come earlier in the order.
- **R-ids:** requirements in `requirements-register.md`. Each has exactly one home feature, which makes it complete.
  **Also builds part of** names a requirement or an old feature that has its home elsewhere.
- **F-ids:** features of the old app in `legacy-app-inventory.md` (section 8).
- **Simplest complete version:** the ready-made part to use, and what we build ourselves. It limits the effort, never
  the function: every R-id of the feature still applies.
- **Legacy reference:** read-only paths under `/home/dylan/projects/EG Sound and Lighting/`. Each spec also reads the
  old criteria of its R-ids in `legacy-review/epics-stories-criteria.csv` and `legacy-review/scope-gaps-criteria.csv`.

**Built together, to save time:** one spec, one plan and one PR each for 006 with 033 (all sign-in), 008 with 009
(availability and prices), and 011 with 012 (basket to paid booking). The branch and folder use the first number. Every
R-id of both still applies.

Launch comes after stage D. Changing a feature's scope, or leaving something out, is an owner-visible PR.

## Stages

| Stage                   | What the owner gets                                                                                                                               | Features                                                   | R-ids |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ----- |
| A. Look                 | the original design as working parts; home page approved beside the old one                                                                       | 001, 002                                                   | 18    |
| B. Public site          | every public page, catalog, search, compare, wishlist, inquiries, accounts                                                                        | 003, 006, 033, 004, 005                                    | 83    |
| C. Renting              | stock, availability, prices, agreement, basket, payment, instant quote, quotes                                                                    | 007, 008, 009, 010, 011, 012, 013                          | 74    |
| D. Running the business | customer portal, messages, admin operations, website editing, search visibility, launch checks                                                    | 014, 015, 016, 056, 017, 018                               | 99    |
| **Launch**              |                                                                                                                                                   |                                                            |       |
| E. Team and service     | staff roles, self-service, upkeep, projects, installs and domes, reports, tiers and offers, calendar and SMS, blog and media, notification centre | 019, 020, 021, 022, 036, 023, 024, 025, 026, 041           | 128   |
| F. Growth               | sales, shipping, loyalty, business accounts, reviews, Google Workspace, purchasing, asset accounts, finance, 3D tools, field app, help            | 034, 035, 037, 038, 040, 039, 043, 042, 044, 052, 053, 054 | 76    |
| G. AI and marketing     | AI platform, sales help, content tools, operations help, social media, campaigns                                                                  | 027, 028, 029, 030, 031, 032                               | 50    |
| H. Later                | chat, market watch, generated media, predictions, experiments, recurring billing, international, partner interface                                | 045, 046, 047, 048, 049, 050, 051, 055                     | 49    |

## Carried over from finished features

What a finished feature deliberately left for a later one. Copy the item into that feature's spec, and
remove it here in the same PR.

From 001 (data foundation):

- **003, 007 (002 uses it first):** public pages read settings through `public_settings()`. A public fact it does not
  return is still open and shows as `TODO(owner)`.
- **016:** the settings screen sets value, status and `is_public` together, and checks the shape of each
  value: a placeholder nested in a list or object still counts as set. Until then, the owner gives a
  value to the agent, who saves it.
- **004:** decide what an inactive category hides. Today its active items stay public, and an active kit
  shows the id of a retired item. Give the storage buckets size and file-type limits.
- **005, 010:** uploads use generated file names. Private-file links refuse any character outside
  `A-Z a-z 0-9 . _ -` in a path segment.
- **007:** decide what loading the inventory file may do once admins can edit items. Today it overwrites
  their edits, retires items that are not in the file and does not bring retired units back.
- **008:** a retired item keeps units marked `available`, so check the item's status too. Add a
  two-session test for the lock between adding a unit and switching its item to pooled.
- **011:** checkout refuses an item with no price or a price of 0.
- **006, 010, 018:** the audit log keeps full copies of changed rows. Decide what to leave out before
  customer or ID data is stored.
- **018:** `launch_readiness()` gives an error to anyone but an admin with MFA. An error means not ready.
  Production deploys need the owner's approval, so a merge to `main` must not deploy by itself.

From 002 (design system and shell). The full rules are in `specs/002-design-system-and-shell/contracts/`.

- **003, 004, 005, 007, 011:** every new page adds its address to `e2e/support/pages.ts`, which the browser
  checks use. A new main section or sub-page also goes into `lib/navigation/site-nav.ts`, and the menu and the footer
  then show it. A tile or card becomes a link, and a button appears, only when its page exists.
- **Every later feature:** a changed look needs a new approved picture
  (`npm run test:e2e -- pictures --update-snapshots`). The pull request shows the old picture beside the new one.
- **003:** add what the home page still lacks: the remaining content and the brand logos, which turn and grow slightly
  on hover. The four number tiles show `TODO(owner)` until the owner supplies the numbers.
- **003:** once the service cards are links, their titles also turn purple on keyboard focus, as they do on hover.
- **018:** GitHub repeats a failed browser test once, so a jump that happens now and then passes as "flaky". Before the
  launch, read the reports of the speed test for it.
- **003:** make one shared part for a title with a breathing glow before inner pages use it, and give `SectionHeading`
  a size setting. A page where anything moves without end has exactly one `<PauseEffects />`.
- **003:** found in the old site and not built yet: the grey line under each section title and the closing call
  (`SectionHeading` has `description`), a lead line and trust points in `ContactBand`, and Privacy and Terms links in
  the footer's bottom line. The wording needs the owner's yes.
- **003, 004:** when a page itself calls `notFound()`, the "not found" page has no title, heading or header until its
  scripts run. Decide what a missing project or item shows.
- **003, 004:** badges, buttons, tabs and toggles keep their text on one line, so a long name can make a phone page too
  wide. Decide how they show long names.
- **004:** decide which category belongs to which equipment type (`lib/design/equipment-type.ts`). DJ and power
  equipment get the green style. Always show the name of the type, because types share colours.
- **004:** choose one set of icons for the equipment types: `app/(site)/page.tsx` and
  `components/blocks/equipment-type-badge.tsx` differ. Add the audio and lighting versions of the button
  (`design-guide.md`).
- **005:** add the inquiry form to `/contact`, and the address and opening hours once the owner supplies them.
- **005, 007:** `<AdminFrame nav>` stands once, in the layout of the admin area, and each page puts its content in
  `<AdminPage title actions?>`. The start page is the
  first entry of the menu, because a page that is in no section marks that entry.
- **007 and every later admin page:** a check in the admin layout alone protects nothing. Check who is calling in every
  page or where it reads its data, and in every action.
- **011:** without scripts the phone menu does not open, so the footer needs a plain link to the basket, as it has one
  to the account page. The contract says what moves into the phone menu when the header row is full.
- **011:** the basket is kept when a person signs in or sets a new password (R-345, R-350); 006 keeps only the page.

From 006 (sign-in and accounts, with 033). The reasons are in `specs/006-auth-and-access/research.md`.

- **033, later:** a list of a customer's devices with remote sign-out (R-121, R-347), a second factor for customers
  (R-131), and figures about password resets (R-352). Apple sign-in waits until after launch (see below).
- **010, 014:** do not receive mail through Resend: received emails use up the same 100 a day as sent ones.
- **015:** the screen of failed jobs uses `retry_job()`. Warn before repeating a job older than 24 hours, because Resend
  no longer recognises a second copy then. Emails with a code are not in the list: "Send again" is their retry.
- **016:** the settings of sign-in may only be made stricter on the screen, and the end dates of the provider keys belong
  there (`auth.provider_key_ends`), or nobody is warned.
- **Waiting for the owner, in the constitution:** principle VII does not name the two admin commands (`admin:grant`,
  `admin:reset`), which use the secret key on the owner's computer, and the line "Auth" still names Apple.
- **018:** does Resend free an idempotency key after a fault of its own (5xx)? If not, a repeat would send nothing.
- **Before Google or Microsoft is switched on (018):** a daily limit for the `welcome` email. One person with an own
  Microsoft organisation can create many accounts, and each sends one outside the limits of `email_gate()`.
- **017:** a privacy notice about accounts, linked on `/signup`. Its text is `TODO(owner)`.
- **018:** everything in "Before launch" of `specs/006-auth-and-access/quickstart.md`, and also: the limits of the hosted
  sign-in service for guessed codes; the free Cloudflare keys for our addresses only (without them the stricter limits
  count); a strict content policy must allow `challenges.cloudflare.com`; the emails in real Gmail, Outlook and Apple
  Mail, with tracking off at Resend; way 2 and way 3 of `docs/runbooks/admin-lockout.md` once on the live database, with
  a person and a clock; and changing the encryption key only with the password notice switched off for that moment.
- **015:** the operator gets one email after the last failed try of a job, with the list of failed jobs (R-548).
- **014:** the old home page greets a signed-in customer ("Welcome Back!", "Go to Dashboard"). Decide what ours shows.
- **007:** on phones `ResponsiveTable` may read the name of a column twice to a screen reader. Check this with a real
  screen reader before the shared admin table builds on it.
- **011:** fill the header's `basketSlot`. `StepIndicator` holds up to eight steps on the narrowest phones (320 pixels).
- **011, 018:** when the database is slow, a press on a link to `/contact` can show no change for up to 6 seconds.
  Decide on a waiting sign (`useLinkStatus` of Next.js).
- **017:** structured data, sharing previews, page descriptions, the sitemap and the rules for search engines. 002 gives
  each page only its own title.
- **017:** the business name in tab titles comes from `CONFIRMED_NAME`, not from the settings.
- **018:** leave `ENABLE_REFERENCE_PAGE` unset in production, so that `/design` is "not found". Security headers are
  still to be set.
- **018:** send faults to the error-monitoring service; 002 only shows the visitor a reference code. When a whole page
  fails, a visitor without scripts sees an empty page; this was accepted as rare.
- **018:** measure the speed for real visitors. `e2e/performance.spec.ts` measures a pretended phone only, and
  does not time a press while the page still starts.
- **018:** measure what the sparkle really costs, on a computer with a graphics chip and on a real phone: long pauses,
  pictures a second, battery, and the start of its drawing context. The speed test judges its script with painting
  switched off.
- **018:** the sparkle looks at all text of the page for each picture (`components/effects/sparkles.ts`). Measure it again
  when the home page has grown. Check whether `tw-animate-css` is still used.
- **018:** the owner saves the phone number and email address as public settings in production. Until then the site
  shows `TODO(owner)`.

## Stage A: Look

| #   | Feature                       | Deps |
| --- | ----------------------------- | ---- |
| 001 | `001-data-foundation`         | —    |
| 002 | `002-design-system-and-shell` | 001  |

### `001-data-foundation`

Baseline schema, RLS and pgTAP, `is_admin()`, generated types, `lib/env.ts`, owner-facts config, inventory import from the xlsx through a review CSV. **Merged.**

- **Simplest complete version:** built: Supabase Postgres, RLS and Storage; our own import script.
- **R-ids:** R-164, R-178, R-245, R-250
- **F-ids:** F-06, F-102
- **Also builds part of:** R-047 (schema), R-135 (no mock data), R-152 (settings as data), R-163 (tables for units, pools and kits), R-236 (RLS), F-05 (table), F-96 (table)
- **Legacy reference:** `docs/EG 2025 INVENTORY.xlsx`, `docs/OPTIMIZED-DATABASE-SCHEMA.md`, `apps/web/supabase/seed.sql`, `tools/image_ingestion/`, `.archive/*.py` (wrong parse; re-parse the xlsx), `apps/web/public/images/equipment/` (filename hints for a `needs-photo` column only; retailer photos are not reused)

### `002-design-system-and-shell`

The original look as working parts: tokens on black with the old neon colours (green, cyan, purple, orange), Inter with very heavy titles; header, menus and footer, CTA rails; home sparkle scene behind the hero text with a pause button and a still version; light parallax, pointer response and the motion set, all still under reduced motion; error boundaries, accessibility baseline, style guide page, picture tests, shared editor settings.

- **Simplest complete version:** shadcn/ui on Base UI with our neon tokens, CSS for motion, Playwright screenshots for the picture tests; we build only the header, the footer and one small sparkle canvas.
- **R-ids:** R-001–R-003, R-005, R-025, R-026, R-235, R-246, R-247, R-251, R-252, R-256, R-544, R-546
- **F-ids:** F-02, F-60, F-97
- **Legacy reference:** `docs/UI_UX Specification.md`, `apps/web/app/globals.css`, `apps/web/tailwind.config.js`, `components/ui/eg-navigation.tsx`, `components/ui/footer.tsx`, `components/blocks/Hero3DScene.tsx`, `components/blocks/neon-styling-guide.tsx`, `lib/animation-presets.ts`; `design-guide.md`, `legacy-review/public-design.md`

## Stage B: Public site

| #   | Feature                                   | Deps               |
| --- | ----------------------------------------- | ------------------ |
| 003 | `003-public-service-pages`                | 002                |
| 006 | `006-auth-and-access`                     | 001                |
| 033 | `033-customer-passwords-and-social-login` | 006                |
| 004 | `004-catalog`                             | 001, 002, 006      |
| 005 | `005-inquiry-and-leads`                   | 001, 004, 006, 033 |

### `003-public-service-pages`

Home, events, **domes (rental and purchase)**, **art installations**, structures and installs, production services, brands (from real inventory), projects with detail pages, about, FAQ and help, legal pages (the privacy notice starts from the live site's) and rental terms. Trust block from confirmed facts; home showcase of featured, new and popular equipment; case studies with a downloadable PDF; project types include sustainable, dome and art installation; full-screen project cards, similar projects and compare; brand partner details; service area with a note on travel cost; link to the merchandise store; touring packages with their own inquiry path; contact routes; one hub for equipment, services and packages. Real copy from `business-facts.md`, owner-fact placeholders for the rest.

- **Simplest complete version:** page content lives in one database content table from the start (filled by a script), so 056 only adds editing screens; one page template per kind of page, with content of a fixed, checked shape; shadcn/ui cards, tabs, carousel and dialog; the case-study PDF is the browser's print view of the page.
- **R-ids:** R-004, R-006, R-007, R-009, R-011–R-017, R-019, R-020, R-023, R-024, R-030, R-174, R-258–R-262, R-271
- **F-ids:** F-01, F-50, F-51, F-52, F-53, F-54, F-55, F-56, F-57
- **Legacy reference:** `apps/web/app/(public)/**`, `components/public/**`, `docs/stories/9.1-homepage-hero.md`, `12.1-service-pages-portfolio.md`

### `006-auth-and-access`

`proxy.ts` and `getClaims()`; customer sign-in by an email with a link and an eight-digit code; admin password plus TOTP (aal2) on two devices, with a tested way back; separate public, customer and admin areas; return addresses after sign-in; sign-in limits, lock and new-device alert (the alert email goes out with 033).

- **Simplest complete version:** Supabase Auth for email links, codes, TOTP and rate limits; we build the sign-in pages, the route guard and the screen that adds or removes an admin.
- **R-ids:** R-120, R-137, R-138, R-141, R-552
- **F-ids:** F-28, F-30
- **Also builds part of:** R-116 (account by email link), F-31 (single admin role), F-42 (admin second factor)
- **Legacy reference:** `apps/web/middleware.ts`, `lib/auth/`, `docs/AUTH-SYSTEM.md`, stories 1.4, 2.1, 2.2, 2.4

### `033-customer-passwords-and-social-login`

Email and password, email verification, reset and recovery; Google and Microsoft sign-in (Apple after launch, see "Left out or replaced"); the same verified email always leads to the same account; no disclosure of existing accounts; session length, sign-in history and alerts, welcome and first steps; device list with remote sign-out, customer second factor and reset figures. Warns 30 days before a provider secret expires. Introduces the email base that 005 and 015 use: Resend client, base react-email layout, send log, and the `jobs` table with its 5-minute tick.

- **Simplest complete version:** Supabase Auth does passwords, verification, reset, the two providers, account linking, sessions and TOTP, and sends through Resend; we build the forms, the branded emails, the history list and the alerts.
- **R-ids:** R-117–R-119, R-121, R-131, R-342–R-353
- **F-ids:** F-27, F-29, F-41, F-42
- **Also builds part of:** R-120 (new-device email), F-28 (more ways to sign in), R-548 (job table and tick)
- **May follow after the rest of this feature:** R-121, R-131, R-347, R-352
- **Legacy reference:** `apps/web/app/(auth)/**`, `components/auth/**`, `app/api/auth/**`, stories 2.1, 2.2, 2.4

### `004-catalog`

Categories, list, **public detail page**, filters in the address (nuqs) with specification filters and a rent/sale switch, typo-tolerant search with suggestions, ranking and highlights that also finds service and project pages, search from home; quick view with photos, compare, recently viewed, wishlist; kits, quote-only flag, availability badge; manuals, spec sheets, related items, compatibility and setup needs on the item page; image pipeline and admin uploads.

- **Simplest complete version:** Postgres full-text and trigram search in one database function, Supabase Storage with next/image, shadcn/ui dialog, table and command parts; compare and recently viewed live in the address and the browser, with no extra tables.
- **R-ids:** R-021, R-028, R-031–R-034, R-037, R-040, R-042, R-045, R-175, R-176, R-182, R-263–R-268
- **F-ids:** F-03, F-04, F-05, F-64
- **Also builds part of:** R-035 (badge; dates work once 008 exists), R-039 (save and share a list), R-043 (quote-only flag), R-273 (guest and signed-in list, merged at sign-in), F-19 (badge), F-48 (save an item), R-269 (shown on the item page)
- **Legacy reference:** `apps/web/app/(public)/equipment/**`, `components/public/equipment-*`, `docs/stories/4.1-equipment-catalog.md`

### `005-inquiry-and-leads`

A short contact form (three fields) and one inquiry form under Get a quote with questions that fit the type and earlier answers (including the live form's "best time" and "best way to contact"), projects as references and proof beside the form, uploads, international phone format; bot and rate protection; acknowledgement with reference and owner alert; source (UTM) capture, rule-based priority and routing, prefill from equipment; admin lead list, detail, status and notes; lead history kept when the lead becomes a customer.

- **Simplest complete version:** one form component driven by a list of questions, saved by one Server Action; Vercel BotID, Supabase Storage for files, the email base from 033; the admin side is one list and one detail page.
- **R-ids:** R-018, R-036, R-065–R-073, R-089, R-091, R-136, R-179, R-185, R-305, R-306, R-363
- **F-ids:** F-26, F-71, F-73
- **Also builds part of:** R-090 (inquiry type)
- **Legacy reference:** `components/public/contact-form.tsx`, `app/api/leads/`, `docs/stories/6.1-lead-generation-system.md`, `9.2-contact-inquiry-system.md`

## Stage C: Renting

| #   | Feature                           | Deps                    |
| --- | --------------------------------- | ----------------------- |
| 007 | `007-admin-inventory`             | 001, 006                |
| 008 | `008-availability-engine`         | 001, 007                |
| 009 | `009-pricing-engine`              | 001                     |
| 010 | `010-agreements-and-vetting`      | 001, 006                |
| 011 | `011-booking-basket-and-checkout` | 004, 008, 009, 010      |
| 012 | `012-payments-webhooks-refunds`   | 011, 033                |
| 013 | `013-quote-to-booking`            | 005, 008, 009, 010, 012 |

### `007-admin-inventory`

Equipment and kits: create, edit, retire; single units and pools, repair and maintenance status, location, condition history; stock adjustment with audit, stock movement log, low-stock alerts; stock CSV out and in with a preview; printed QR labels; accessories linked to an item; the shared admin table (sort, filter, choose columns, saved filters, bulk edit, totals) that every later admin list uses.

- **Simplest complete version:** one table component (shadcn/ui table with TanStack Table) and one form pattern, reused by all admin screens; stock is the sum of its movements, kept by one database function, which alone changes `pool_quantity`; labels are a print page.
- **R-ids:** R-143, R-144, R-149, R-170, R-401, R-410, R-411, R-572
- **F-ids:** F-63, F-65, F-66
- **Also builds part of:** F-67 (status only), R-269 (accessory links), R-549 (movements to compare with)
- **Legacy reference:** `app/(admin)/admin/inventory/`, `components/admin/inventory-*`, `low-stock-alerts.tsx`, `components/blocks/enhanced-data-table.tsx`, story 4.3

### `008-availability-engine`

`reservations` with one method for every item: quantity, period, peak check in a trigger; turnaround buffers, holds with SQL expiry, manual bookings, repairs, borrowed quantities, closed days; booking windows, weather and season limits, next free date, units-free calendar; concurrency and property tests, with a control without the lock. **Waits for the owner's amendment of constitution IV.**

- **Simplest complete version:** one trigger and a few database functions do everything, by the rules of `architecture.md` section 4; an expired hold stops counting by itself; an exclusion constraint guards only the unit chosen at hand-out; the calendar is the shadcn/ui one.
- **R-ids:** R-035, R-047–R-049, R-145, R-163, R-270, R-275, R-283, R-284, R-569
- **F-ids:** F-17, F-19
- **Also builds part of:** R-269 (accessories reserved), R-558 (borrowed quantity)
- **Legacy reference:** `app/api/rentals/check-availability/`, `lib/inventory*`, `components/rental/equipment-availability-calendar.tsx`, story 4.2

### `009-pricing-engine`

Day, weekend and week rules, multi-day, deposit %, damage-waiver % with its terms, late fees with a grace period, fixed tax rate, one owner-defined tier scheme; integer cents.

- **Simplest complete version:** one plain function in `lib/domain/pricing.ts` that reads its rules from settings; tax is a fixed rate in settings.
- **R-ids:** R-050, R-051, R-062, R-101, R-115, R-286
- **F-ids:** F-15
- **Also builds part of:** F-16 (base price)
- **Legacy reference:** `apps/web/lib/pricing.ts`, `stores/cart-store.ts` (several conflicting schemes; owner picks one), story 3.5

### `010-agreements-and-vetting`

Versioned rental agreement accepted by clickwrap, care instructions, approval by the owner's settings (who waits, before or after payment), ID and insurance upload, restricted-gear rule. Must add the real end-to-end test that a private-file link stops working after it expires (001 US5 scenario 2; the 001 unit test mocks storage).

- **Simplest complete version:** the agreement is a versioned text record, acceptance is one row, files go to private Supabase Storage; admin gets one approval list with a type, used by every later feature that needs a yes.
- **R-ids:** R-043, R-053, R-061, R-083, R-282
- **F-ids:** F-22
- **Also builds part of:** R-555 (upload and check), R-556 (the list), R-051 (waiver choice in the agreement)
- **Legacy reference:** `docs/suplimentry/`, `rentals.*` columns in the legacy migrations

### `011-booking-basket-and-checkout`

Rental basket for several items with drawer, quantities, undo and re-checks, kept for 30 days and merged at sign-in; calendar for dates and times, pickup places and time slots; delivery, setup, teardown and pickup priced by distance from owner rules, with time slots, while jobs that need crew go to a quote; other dates or substitute items when there is a conflict; address check; accessories that come along; checkout steps, then hold or approval, Stripe Checkout (full or deposit, card saved with consent) and confirmation. Guests can book.

- **Simplest complete version:** one page redirect to Stripe Checkout with the priced basket; one basket table for guests and customers; distance from postal codes until the owner wants an address service. The page closes after 30 minutes, the hold ends after 35 (`architecture.md` section 4).
- **R-ids:** R-046, R-052, R-054, R-056, R-060, R-092, R-116, R-276–R-278, R-281, R-370, R-269
- **F-ids:** F-07, F-08, F-09, F-10, F-13, F-18
- **Also builds part of:** F-23 (delivery choice and slots), R-569 (closed days in the time slots)
- **Legacy reference:** `components/cart/`, `components/checkout/`, `components/rental/rental-booking-modal.tsx`, stories 3.1, 3.2, 4.2

### `012-payments-webhooks-refunds`

One function that reads the true state from Stripe, called by the webhook, the return page and the hourly check (events in `architecture-review.md` section 3); balance invoices; Stripe's receipt link in our confirmation and in the portal; slow, late and refused payments; cash, cheques and transfers recorded; cancellations and refunds with a reason, damage and late charges on the saved card, a card hold only where the rental fits, ACH in Checkout when pickup is far enough away, extra check for high-value payments, Radar. **Waits for the owner's amendment of constitution VI.**

- **Simplest complete version:** Stripe does cards, bank payments, invoices, receipts, 3-D Secure, refunds and fraud checks; we build that one function, one webhook route, one table of received events, one hourly job, and admin buttons with amount and reason.
- **R-ids:** R-055, R-064, R-093–R-099, R-102, R-223, R-237, R-280, R-285, R-426, R-553, R-554, R-577
- **F-ids:** F-11
- **Also builds part of:** F-12 (payment record), F-22 (deposits and fees), R-549 (hourly check)
- **Legacy reference:** `app/api/webhooks/stripe/route.ts` (stub: 16 TODOs), story 3.3

### `013-quote-to-booking`

Visitor instant quote with up to three packages, and an event job request in steps; admin quote builder (catalog items, kits, labor, crew, travel and sale lines, internal cost and margin), templates, expiry, emailed link, kept versions with new acceptance after a change, optional lines, a warning when quotes want the same gear and a button to hold it, borrowed gear, questions thread on each quote, quote request from the portal, accept or decline, PDF, phased deposits, conversion into reservations.

- **Simplest complete version:** both visitor forms and the staff builder write the same draft quote; packages are owner-edited rules, no AI; payment is a Checkout link or a Stripe invoice; the PDF is the print view of the quote page.
- **R-ids:** R-076–R-081, R-172, R-301–R-303, R-314, R-575, R-576
- **F-ids:** F-24, F-25
- **Also builds part of:** R-558 (borrowed line on a quote), R-300 (total weight, power and volume)
- **Legacy reference:** `app/(public)/quote/`, `components/customer/*quote*`, `components/blocks/equipment-booking-form.tsx`, `app/api/ai/quote/route.ts`

## Stage D: Running the business

| #   | Feature                           | Deps                                                                                |
| --- | --------------------------------- | ----------------------------------------------------------------------------------- |
| 014 | `014-customer-portal`             | 006, 011, 013                                                                       |
| 015 | `015-notifications-and-reminders` | 011, 012, 013, 033                                                                  |
| 016 | `016-admin-operations`            | 007, 008, 012, 015                                                                  |
| 056 | `056-website-content-editing`     | 003, 004, 016                                                                       |
| 017 | `017-seo-and-analytics`           | 003, 004, 005, 056                                                                  |
| 018 | `018-launch-hardening`            | 003, 004, 005, 006, 007, 008, 009, 010, 011, 012, 013, 014, 015, 016, 017, 033, 056 |

### `014-customer-portal`

Own portal menu that works on phones; dashboard with greeting, alerts, totals and profile completion; one list of bookings and quotes (purchases join in 034), rental progress timeline, rental calendar, book again, start a return, rental certificate; invoices, payment history, agreements, exports; wishlist; profile, change of email; addresses with types, defaults, delivery instructions, venue power and access, and private gate codes; card management.

- **Simplest complete version:** Stripe's customer portal for cards and invoices; the rest is read-only lists over the booking records plus three small forms (profile, address, return).
- **R-ids:** R-039, R-100, R-122–R-127, R-135, R-273, R-295, R-296, R-298, R-299, R-354–R-361, R-371, R-372, R-374–R-376
- **F-ids:** F-20, F-32–F-39, F-46
- **Also builds part of:** F-21 (customer starts a return), F-48 (wishlist)
- **Legacy reference:** `app/(customer)/customer/**`, `components/customer/**`, `components/ui/customer-navigation.tsx`, stories 2.3, 2.5, 2.6, 3.4

### `015-notifications-and-reminders`

Templates on the 033 email base for bookings, quotes, payments and admin alerts, with a calendar picture in confirmations; reminders 3 days, 1 day and on the day; overdue notices; timed quote follow-up; message by hand from a record; send log with retry; "Need more time?" in the return reminder; SPF, DKIM and DMARC. **Fits the tools the operator already uses** (owner, 2026-12-31): customers' replies arrive in the operator's normal inbox, with any email provider, and pickups, returns, deliveries and maintenance appear in the operator's calendar.

- **Simplest complete version:** Resend with react-email; every message is a job in the one `jobs` table of 033, with growing pauses between tries; this feature adds the list of failures with a Retry button. Calendar: one direction only, each change is a job in the same table, and our database stays the truth. Google Calendar through its API, into a calendar the operator shares with the app; for any other calendar a private feed address, which some calendars refresh only once or twice a day. The spec proves the Google way with a short trial first.
- **R-ids:** R-057, R-183, R-184, R-186, R-191, R-224, R-225, R-248, R-304, R-391, R-528, R-548
- **F-ids:** F-87, F-89
- **Also builds part of:** R-082 (quote reminder without AI), R-569 (reply promises and reminders on closed days), F-86 (calendar link, without appointments), R-550 (state of the email and calendar connections)
- **Legacy reference:** `lib/integrations/email-service.ts`, `notification-queue.ts`, story 5.1

### `016-admin-operations`

Today page with the next 48 hours; admin menu, search, alert bell and quick actions; bookings list and detail, edit with repricing; calendar with drag-and-drop and keyboard rescheduling, re-checked by the availability engine; **QR check-out and check-in** with photos and condition, a Scan button that finds the booking, unit swap, shortages of the next 14 days, not collected, not returned, event moved or called off, borrowed gear, proof of insurance at hand-out, approvals that remind and lapse, daily summary; packing and delivery checklists, partial returns, missing items, return receipt, cleaning fee and fee waiver, damage; customer list and record, account status, bulk status updates, CSV export; **settings screen** (contact details, hours, policies, alert recipients; owner decision 2026-12-30, so it exists before launch) and each admin's own alerts; short visual feedback.

- **Simplest complete version:** lists use the 007 table, scanning uses the phone camera in the browser, charges use the 012 buttons, settings are one form per group; we build the today page, the calendar (first a grid by item and day with a date form, dragging after it) and the check-in screen.
- **R-ids:** R-142, R-146–R-148, R-150–R-154, R-254, R-287–R-291, R-300, R-400, R-402, R-403, R-405–R-407, R-551, R-555, R-556, R-558, R-566–R-568, R-570
- **F-ids:** F-21, F-61, F-62, F-68–F-70, F-85
- **Also builds part of:** F-60 (full admin menu)
- **May follow after the rest of this feature:** R-254
- **Legacy reference:** `app/(admin)/admin/{orders,rentals,customers,business}/`, `components/rental/return-equipment-dialog.tsx`, `components/blocks/enhanced-dashboard.tsx`, story 8.1

### `056-website-content-editing`

The operator edits the website without a developer: texts of every public page, projects and case studies, services, questions and answers, testimonials, brand details, trust facts with their evidence and confirmation, policies, and photos (upload, order, alt text, source and rights, where used). Draft, preview, publish, and restore of an earlier version. Unconfirmed facts stay hidden. Moved here from 026 by the owner, 2026-12-31 (`operating-model.md` section 5).

- **Simplest complete version:** 003 already stores page content in one content table; this feature adds versions and the editing screens: one form component that draws itself from the Zod schema of each kind of content, with a plain rich-text field, not a page builder; photos use the 004 upload; publishing refreshes the page at once.
- **R-ids:** R-212, R-547
- **F-ids:** —
- **Also builds part of:** R-014 (edit projects), R-015 (edit case studies), R-024 (edit policy texts), R-030 (edit questions), R-177 (photo list with rights and "where used"), R-202 (enter and approve testimonials), R-261 (confirm trust facts), F-52 (editing)
- **Legacy reference:** `app/(admin)/admin/marketing/`, `components/admin/{content-management,asset-library}.tsx`

### `017-seo-and-analytics`

Metadata and OG, sitemap and robots, typed JSON-LD (LocalBusiness, Product, Service, FAQ, Breadcrumb), `llms.txt`, entity-rich copy guide, 301 map from the live Joomla site's URLs (`/events.html`, `/domes.html`, `/equipment.html`, `/art-installations.html`, `/about.html`, `/about-us.html`, `/contact.html`, `/contact-us.html`, `/our-policies.html`, plus any indexed `index.php?…` paths from Search Console), Search Console and Google Business Profile, weekly site check for broken links and missing titles, analytics events, starting figure for qualified leads, cookie consent when needed.

- **Simplest complete version:** the Next.js metadata, sitemap and redirect features and Vercel Analytics, which needs no cookies; we build one JSON-LD helper and the redirect list.
- **R-ids:** R-044, R-192–R-197, R-216, R-219, R-232, R-239, R-561
- **F-ids:** F-59
- **Also builds part of:** F-77 (part without AI)
- **Legacy reference:** story 7.1, `docs/MARKETING-AUTOMATION-SPEC.md`

### `018-launch-hardening`

Nonce CSP and security headers, BotID and firewall rules, upload policy, Sentry alerts, logs in one place, database and file backups with a copy outside Supabase, a stated limit of loss and a restore drill, load and memory tests, performance budgets, nightly comparison of stock and bookings, health page, outside alarm, runbook, privacy notice, retention and data-request handling, removal of all `TODO(owner)`. Cutover, run by the owner: production database and hosting per the O13 decision, Vercel project and env, Stripe live keys, Resend domain verification, DNS cutover preserving MX, Search Console and GBP update, archive the old site's media to owner storage first.

- **Simplest complete version:** hosting and Supabase provide TLS, logs and daily backups, Sentry the alerts, the job monitor and the uptime monitor, k6 the load test; we build the headers, the health page, the copy job (not scheduled in the public repository), the nightly checks and the runbook.
- **R-ids:** R-173, R-233, R-234, R-236, R-238, R-240–R-244, R-249, R-473, R-543, R-545, R-549, R-550, R-557
- **F-ids:** F-98, F-99
- **Legacy reference:** `apps/web/vercel.json`, `apps/web/next.config.js`

**Launch.**

## Stage E: Team and service

| #   | Feature                              | Deps                    |
| --- | ------------------------------------ | ----------------------- |
| 019 | `019-staff-roles-and-audit`          | 006, 016                |
| 020 | `020-customer-self-service`          | 014, 015, 016           |
| 021 | `021-asset-lifecycle`                | 007, 015, 019           |
| 022 | `022-production-projects`            | 013, 014, 016, 019, 021 |
| 036 | `036-installation-and-dome-projects` | 021, 022                |
| 023 | `023-reports`                        | 016, 017, 019           |
| 024 | `024-pricing-tiers-and-promos`       | 009, 011, 013, 014, 016 |
| 025 | `025-scheduling-and-sms`             | 014, 015                |
| 026 | `026-cms-blog-media`                 | 003, 015, 056           |
| 041 | `041-notification-centre`            | 015, 020                |

### `019-staff-roles-and-audit`

Roles (owner, staff, viewer), permissions, staff management, lead ownership, audit log viewer, confidential inquiries, joining two customer records, integration status panel with usage, errors and cost.

- **Simplest complete version:** one role column and one permission list checked by RLS and in each action; Supabase Auth invites; the audit log of 001 shown in the 007 table.
- **R-ids:** R-139, R-140, R-155, R-307, R-409, R-559, R-571
- **F-ids:** F-31, F-81, F-82, F-96
- **Legacy reference:** `components/admin/{settings-tab,integrations-tab}.tsx`, story 1.5

### `020-customer-self-service`

Change before pickup, extension, early return, add-ons, report a problem, dispute a fee; preference centre, interests, message history, basket reminders; privacy controls, data export, account deletion rules; saved payment method options; support tickets with conversation and email replies, searchable FAQ; profile picture, time zone, address import.

- **Simplest complete version:** every booking change reuses the availability, pricing and payment functions; Stripe's customer portal for cards; Resend inbound email for replies; one ticket table with messages; one preferences page.
- **R-ids:** R-058, R-059, R-063, R-128–R-130, R-279, R-292–R-294, R-362, R-364–R-369, R-373, R-382, R-384–R-386, R-393
- **F-ids:** F-40, F-43, F-44, F-45
- **Also builds part of:** F-22 (extensions)
- **Legacy reference:** `components/customer/{account-settings,privacy-settings,account-deletion,support-ticket-form,ticket-history}.tsx`, stories 2.5, 2.7

### `021-asset-lifecycle`

Safety inspection dates that block booking, maintenance schedules and work orders with checklists, parts, technician, proof and warranty; purchase cost and lifetime cost, reliability and replacement reports; consumable reorder alerts; vendor and subcontractor directory with onboarding, agreements and renewals, performance and contact plan.

- **Simplest complete version:** one work-order table that blocks the unit through `reservations`; due dates checked by the daily job; vendors are one list with files and expiry dates.
- **R-ids:** R-090, R-156, R-165–R-167, R-415–R-418, R-436–R-438, R-574
- **F-ids:** F-67
- **Legacy reference:** `components/admin/maintenance-tracker.tsx`, `app/api/admin/maintenance/**`, story 4.3

### `022-production-projects`

Project core and event production jobs, from a won quote or by hand: templates, board, timeline, crew and gear plan, gear pull list, venue and site notes, run sheet, budget against actual, change orders, milestone invoices, risks, quality checks, event-day log, files with versions, team space, client page, review; crew and subcontractor assignment, crew hours and expenses, delivery and load-in with status and proof.

- **Simplest complete version:** one project with tasks, dates and files; the timeline is a simple bar view of the tasks; gear goes through `reservations`, invoices through Stripe, client approval through the 010 acceptance record, live updates through Supabase Realtime.
- **R-ids:** R-171, R-297, R-439–R-456, R-573
- **F-ids:** F-23
- **Also builds part of:** R-172 (production jobs), R-173 (contract and venue-layout files kept 7 years, pending owner confirmation), F-86 (site visits)
- **May follow after the rest of this feature:** R-456
- **Legacy reference:** stories 6.2, 8.1

### `036-installation-and-dome-projects`

Dome and installation projects with permits: design approval, procurement, site survey, engineering and permits, fabrication, transport and routes, safe assembly, testing and handover, warranty and service.

- **Simplest complete version:** the 022 project with an extra template, checklists and blocking steps; no new project system, only the permit, survey and warranty records are new.
- **R-ids:** R-457–R-466
- **F-ids:** —
- **Also builds part of:** R-171 (installation and dome parts)
- **Legacy reference:** stories 6.2, 12.1

### `023-reports`

Lead funnel, sales dashboard, revenue, utilization, items that earn too little, quote win rate, order and delivery figures, search terms, site and portal use; drag-and-drop pipeline board with values and forecast, own stages, sales tasks; movable dashboard, customer groups, goals beside figures.

- **Simplest complete version:** database views shown with shadcn/ui charts (Recharts) and a CSV button; the pipeline board is the lead list in columns.
- **R-ids:** R-084, R-168, R-217, R-218, R-308–R-310, R-404, R-408, R-432, R-435, R-563
- **F-ids:** F-78
- **Legacy reference:** `components/admin/{revenue-intelligence,marketing-intelligence,operations-analytics,sales-pipeline}.tsx`, story 8.1

### `024-pricing-tiers-and-promos`

Customer tiers (owner-defined) with progress and tier panel, tier-only products, coupons, automatic and seasonal offers, volume discounts, contract pricing with follow-up, price desk with preview and approval.

- **Simplest complete version:** more rules for the one pricing function of 009, kept as data; the price reaches Stripe already discounted, so no second discount system; one admin screen.
- **R-ids:** R-106–R-109, R-328–R-334
- **F-ids:** F-14, F-16
- **Also builds part of:** R-042 (tier price), R-314 (tier price in quotes)
- **Legacy reference:** `apps/web/lib/pricing.ts`, `app/api/coupons/validate/route.ts`, story 3.5

### `025-scheduling-and-sms`

Appointment booking with move and cancel in the portal, consultations in the operator's calendar, SMS reminders with consent.

- **Simplest complete version:** the calendar link of 015, which here also reads busy times, the 011 time slots for appointments, one SMS service behind the 015 message sender.
- **R-ids:** R-088, R-187, R-229, R-483
- **F-ids:** F-86, F-88
- **Also builds part of:** R-225 (consultations)
- **Legacy reference:** `lib/integrations/sms-service.ts`, stories 6.1, 13.1

### `026-cms-blog-media`

Blog with scheduling, newsletter with double opt-in, campaign landing page builder, service-area pages, share buttons, before/after view, testimonial collection after a job; full media library: folders, tags, bulk actions, crop and focus point, batch links, readable addresses, captions and transcripts, results and storage use, no second copy of the same file. Editing of pages, projects, testimonials, policies and photos is in 056.

- **Simplest complete version:** new kinds of content on the 056 content table and editor; landing pages are chosen from ready-made blocks; Resend sends the newsletter; files stay in Supabase Storage.
- **R-ids:** R-010, R-022, R-027, R-087, R-177, R-181, R-189, R-198, R-202, R-213, R-469–R-472, R-474, R-475, R-525, R-562
- **F-ids:** F-58, F-74, F-80
- **Also builds part of:** R-212 (blog)
- **Legacy reference:** `app/(admin)/admin/marketing/`, `components/admin/{content-management,asset-library}.tsx`, stories 6.3, 7.1

### `041-notification-centre`

In-app list with unread count, live updates, browser push, digests, quiet hours and limits, template manager with versions and preview, message results, preference suggestions.

- **Simplest complete version:** the 015 message sender gets two more channels: a list read through Supabase Realtime, and standard web push; templates move from code into a table with a preview.
- **R-ids:** R-162, R-188, R-383, R-387–R-390, R-392
- **F-ids:** F-91
- **May follow after the rest of this feature:** R-387
- **Legacy reference:** `lib/supabase/realtime.ts`, `components/ui/notification-system.tsx`, stories 2.7, 5.1

## Stage F: Growth

| #   | Feature                             | Deps                    |
| --- | ----------------------------------- | ----------------------- |
| 034 | `034-equipment-sales-and-orders`    | 011, 012, 014, 016      |
| 035 | `035-shipping-and-returns`          | 034                     |
| 037 | `037-loyalty-credit-and-referrals`  | 012, 014, 024           |
| 038 | `038-business-accounts-and-terms`   | 014, 019, 024           |
| 040 | `040-waitlist-reviews-and-surveys`  | 014, 015, 016           |
| 039 | `039-google-workspace`              | 019, 022, 025           |
| 043 | `043-purchasing-and-stock-count`    | 007, 016, 021           |
| 042 | `042-asset-accounts-and-claims`     | 016, 021                |
| 044 | `044-finance-and-scheduled-reports` | 012, 023, 024, 042, 043 |
| 052 | `052-3d-and-interactive-tools`      | 004, 009, 013           |
| 053 | `053-offline-and-field-app`         | 016, 022                |
| 054 | `054-help-and-knowledge`            | 019, 022, 056           |

### `034-equipment-sales-and-orders`

One cart for sale and rental, sale prices, orders, order desk, changes and part-cancellation, backorders and substitutes, owned equipment, long-term and try-before-you-buy rentals. Restricted gear stays quote-only.

- **Simplest complete version:** another type of line in the 011 basket, paid in the same Stripe Checkout; sold rental gear is blocked until it leaves, then a stock movement ends the block; one orders table and the 007 table for the order desk.
- **R-ids:** R-103, R-105, R-317–R-324
- **F-ids:** F-12
- **Also builds part of:** F-07 (sale lines), F-09 (sale path)
- **Legacy reference:** `stores/cart-store.ts`, `components/checkout/**`, `app/api/orders/**`, stories 3.1 to 3.4

### `035-shipping-and-returns`

Carrier rates, labels, tracking, split shipments, fulfilment queue, returns and exchanges.

- **Simplest complete version:** one shipping service (for example Shippo) for rates, labels, tracking and address checks; the queue is the order list filtered by state; refunds use the 012 button.
- **R-ids:** R-104, R-228, R-325–R-327
- **F-ids:** —
- **Also builds part of:** R-105 (returns), F-09 (shipping choice)
- **Legacy reference:** `components/checkout/shipping-form.tsx`, `docs/stories/PHASE7*`, story 3.4

### `037-loyalty-credit-and-referrals`

Loyalty points: earn, redeem, expire; loyalty page, rewards, account credit, referral codes.

- **Simplest complete version:** one ledger table for points and credit that is only added to; redeeming is a discount line in the pricing function; a referral is a promo code of 024.
- **R-ids:** R-111, R-133, R-338–R-341
- **F-ids:** F-47
- **Legacy reference:** stories 2.3, 3.5

### `038-business-accounts-and-terms`

Company accounts, users and approvals, several sites, purchase orders, payment terms, payment plans.

- **Simplest complete version:** a company groups normal customer accounts; terms, purchase order numbers and payment plans are Stripe invoices with due dates; approval by an admin, no paid verification service.
- **R-ids:** R-113, R-132, R-377–R-381
- **F-ids:** —
- **Legacy reference:** stories 2.1, 2.5, 2.6, 3.3

### `040-waitlist-reviews-and-surveys`

Waitlist with a timed hold, item reviews after a real rental, satisfaction surveys, page feedback.

- **Simplest complete version:** one waitlist table served by the job runner and the normal hold; one feedback table for reviews, surveys and page ratings, with one moderation list.
- **R-ids:** R-038, R-041, R-272, R-274, R-394, R-395
- **F-ids:** F-48
- **Legacy reference:** stories 4.1, 4.2, 6.2

### `039-google-workspace`

Meet links, meeting notes, Gmail conversations, Drive folders, contract templates with signature, tasks, staff sign-in with Google.

- **Simplest complete version:** the official Google interfaces with one business account; staff sign-in is the Supabase Auth Google provider limited to invited accounts; signature reuses the 010 acceptance record unless the owner wants an outside service.
- **R-ids:** R-226, R-227, R-476–R-482, R-484
- **F-ids:** —
- **Also builds part of:** R-083 (signed contracts)
- **Legacy reference:** story 13.1

### `043-purchasing-and-stock-count`

Purchase orders, suppliers and partners for borrowed gear, spare parts, stock counts by scan; stock by place, only if there is more than one.

- **Simplest complete version:** suppliers are the 021 vendors; receiving and counting write normal stock movements; the count uses the 016 scanner.
- **R-ids:** R-412–R-414, R-560
- **F-ids:** —
- **Also builds part of:** R-167 (ordering), R-270 (restock date from a purchase order), R-558 (partner management)
- **Legacy reference:** stories 4.3, 3.5

### `042-asset-accounts-and-claims`

Depreciation, disposal, insurance claims and premiums, deductible, risk notes on bookings.

- **Simplest complete version:** one calculation function with the accountant's rates, run monthly by the job runner; a claim is a record with files and a status; risk is a short list of rules with reasons.
- **R-ids:** R-419–R-424
- **F-ids:** —
- **Also builds part of:** R-166 (claims and depreciation)
- **Legacy reference:** story 4.3

### `044-finance-and-scheduled-reports`

Accounting link, reconciliation and Stripe fees, dispute evidence, payment method results, business health figures, customer value, sales by area, offer results, cost per lead and attribution, scheduled reports.

- **Simplest complete version:** Stripe's own reports and dispute evidence tools first; a CSV journal, then one accounting tool; more views in 023, sent by the job runner.
- **R-ids:** R-231, R-315, R-335, R-425, R-427–R-431, R-433, R-434
- **F-ids:** —
- **Also builds part of:** R-091 (cost per lead), R-217 (finance figures)
- **May follow after the rest of this feature:** R-315
- **Legacy reference:** stories 3.3, 4.3, 8.1

### `052-3d-and-interactive-tools`

Dome in 3D, 360° viewer, configurator and price calculator, venue planner, audio and light show pieces as decoration.

- **Simplest complete version:** three.js with React Three Fiber, loaded only on these pages; one viewer for all models; the configurator is the 013 instant quote with a different start; the planner is a flat plan first.
- **R-ids:** R-253, R-255, R-257, R-529, R-530
- **F-ids:** F-101
- **Also builds part of:** R-028 (360° view)
- **May follow after the rest of this feature:** R-257, R-530
- **Legacy reference:** `components/blocks/{Hero3DScene,audio-mixer-panel,lighting-control-panel,av-dashboard}.tsx`, story 10.4

### `053-offline-and-field-app`

Installable crew app with jobs, tasks, run sheet and photos; check-in, check-out and job screens that work offline and sync later; offline public pages.

- **Simplest complete version:** the same website with a web app manifest and a service worker; no app store; waiting changes are kept on the phone and sent through the normal actions.
- **R-ids:** R-029, R-467, R-468
- **F-ids:** —
- **Legacy reference:** stories 6.2, 9.1

### `054-help-and-knowledge`

Guided tour, screen help, knowledge base with templates, equipment and safety guides approved by a qualified person.

- **Simplest complete version:** articles are one more kind of content in the 056 editor; screen help is a link and a tooltip; guides link to the manufacturer's manual.
- **R-ids:** R-539–R-541
- **F-ids:** —
- **May follow after the rest of this feature:** R-541
- **Legacy reference:** stories 6.2, 8.2, 10.4

## Stage G: AI and marketing

| #   | Feature                          | Deps                    |
| --- | -------------------------------- | ----------------------- |
| 027 | `027-ai-platform`                | 019                     |
| 028 | `028-ai-sales-assist`            | 013, 015, 024, 027      |
| 029 | `029-ai-content-and-agentic-ui`  | 026, 027, 056           |
| 030 | `030-ai-operations-assist`       | 021, 022, 027           |
| 031 | `031-social-sync-and-publishing` | 026, 027                |
| 032 | `032-marketing-campaigns`        | 023, 024, 026, 029, 031 |

### `027-ai-platform`

One AI gateway with knowledge search over the catalog and policies, approval queue with undo, autonomy level per operation, AI Orchestrator page, prompt library, company voice with forbidden claims, batch and streaming, tool connections, cost and quality tracking, developer guide.

- **Simplest complete version:** Vercel AI SDK and pgvector; one table each for runs and prompts, approvals in the one list of 010; one spending limit and one off switch.
- **R-ids:** R-157–R-159, R-207, R-208, R-503–R-508, R-565
- **F-ids:** F-79, F-83, F-84, F-92, F-93
- **Also builds part of:** F-61 (AI panels)
- **Legacy reference:** `lib/ai/**`, `app/(admin)/admin/{ai-approvals,ai-operations}/`, stories 10.1, 10.3

### `028-ai-sales-assist`

Lead scoring, value and summaries, company details, quote assistant, follow-up nudges and nurture sequences, limited incentives, upsell, equipment suggestions from history, consultation scripts.

- **Simplest complete version:** one AI call per job that writes a draft into the lead or quote screen; suggestions start from a plain "often rented together" query; sending goes through the approval list and the 015 message sender.
- **R-ids:** R-074, R-075, R-082, R-134, R-206, R-311–R-313, R-316, R-399, R-513
- **F-ids:** F-49, F-72, F-90, F-94
- **Legacy reference:** `components/customer/equipment-recommender.tsx`, `lib/ai/flows/*`, stories 6.1, 10.2

### `029-ai-content-and-agentic-ui`

Inline +, Edit and Insights buttons in admin, copy, blog and email drafts with review, content approval and versions, SEO insights and page improvement loop, AI alt text, voice input.

- **Simplest complete version:** one "draft with AI" button on the 056 editor; versions and approval already exist there; voice uses the browser or phone keyboard's dictation where it works.
- **R-ids:** R-160, R-180, R-203, R-215, R-500, R-509, R-510, R-527
- **F-ids:** F-75, F-77
- **Legacy reference:** `components/admin/{content-generation-dialog,seo-llmo-tab}.tsx`, stories 7.1, 8.2

### `030-ai-operations-assist`

Inventory optimisation, maintenance prediction, logistics and load planning, project planning suggestions (all advisory, behind approval).

- **Simplest complete version:** plain statistics from booking and repair history first; AI only explains them and drafts the plan in the normal screens.
- **R-ids:** R-169, R-514
- **F-ids:** —
- **Also builds part of:** F-94 (inventory, maintenance, fulfilment, logistics)
- **Legacy reference:** `lib/ai/flows/*`, stories 4.3, 10.2

### `031-social-sync-and-publishing`

Social feed on home and projects, inbound sync into portfolio and media, scheduled posting to several networks, mentions and assisted replies, messages turned into leads.

- **Simplest complete version:** the official Meta interface first, one adapter per further network; posts use the 026 schedule and the approval list; replies are sent by a person.
- **R-ids:** R-008, R-204, R-205, R-230, R-492, R-493, R-564
- **F-ids:** F-76
- **Also builds part of:** F-81 (social connections)
- **Legacy reference:** `components/admin/social-publishing.tsx`, story 7.1, `docs/MARKETING-AUTOMATION-SPEC.md`

### `032-marketing-campaigns`

Equipment-launch and seasonal campaigns, content calendar, customer journeys, campaign and content results, downloads for contacts, event promotion, local SEO and GBP posts with review requests, directories, local event content, partners and creators.

- **Simplest complete version:** a campaign is a label that joins posts, emails, landing pages and offers; journeys are timed messages of the job runner; Resend sends in bulk; results come from the 023 reports.
- **R-ids:** R-201, R-214, R-485–R-491, R-494
- **F-ids:** —
- **Also builds part of:** R-191 (bulk sends), F-90 (campaigns)
- **Legacy reference:** stories 5.1, 7.1, `docs/MARKETING-AUTOMATION-SPEC.md`

## Stage H: Later

Proposal: 048 and 049 start only when there is about a year of real bookings to learn from.

| #   | Feature                             | Deps                    |
| --- | ----------------------------------- | ----------------------- |
| 045 | `045-chat-and-call-tracking`        | 020, 025, 027, 041      |
| 046 | `046-search-and-market-watch`       | 017, 027                |
| 047 | `047-generated-media`               | 013, 022, 026, 027, 029 |
| 048 | `048-predictions-agents-and-rules`  | 027, 030, 044           |
| 049 | `049-experiments-and-demand-prices` | 017, 024, 026           |
| 050 | `050-recurring-billing`             | 012, 014                |
| 051 | `051-international`                 | 034, 035, 056           |
| 055 | `055-partner-interface`             | 005, 008, 019           |

### `045-chat-and-call-tracking`

Website chat with AI first line and hand-over to a person, tone in support, call tracking.

- **Simplest complete version:** the 027 gateway with catalog and policy search, on the ticket conversation of 020; calls through one paid number service, only if the owner wants it.
- **R-ids:** R-085, R-086, R-209, R-396–R-398
- **F-ids:** —
- **Legacy reference:** stories 6.1, 10.2

### `046-search-and-market-watch`

Keywords, positions, AI search visibility, competitors, links from other sites.

- **Simplest complete version:** Google Search Console as the free source, a fixed question list for AI search, competitors entered by hand; a paid source only by the owner's choice.
- **R-ids:** R-199, R-200, R-220, R-495–R-499
- **F-ids:** —
- **Legacy reference:** stories 7.1, 8.1, `docs/MARKETING-AUTOMATION-SPEC.md`

### `047-generated-media`

Picture improvement and marked graphics, video, audio, full content sets, case study drafts, sales papers, all within the fact rules.

- **Simplest complete version:** one job type per medium on the 027 gateway, stored in the 026 media library with an "AI-made" mark; sales papers reuse the print page of quotes.
- **R-ids:** R-190, R-210, R-520–R-524, R-526
- **F-ids:** —
- **Legacy reference:** stories 5.1, 8.2, 10.4

### `048-predictions-agents-and-rules`

Revenue forecast, investment planning, trend alerts and summary, customers at risk, performance assistant, coordinated AI steps, rule builder.

- **Simplest complete version:** simple forecasts over the 044 figures with a shown error range; rules are a form of when, if, then over a fixed list of events and actions; the job runner carries them out.
- **R-ids:** R-161, R-211, R-221, R-511, R-512, R-515–R-519
- **F-ids:** —
- **Also builds part of:** F-79 (rule builder)
- **Legacy reference:** `components/admin/automation-rules.tsx`, stories 8.1, 10.2

### `049-experiments-and-demand-prices`

A/B tests, heatmaps, price simulation, demand prices.

- **Simplest complete version:** one variant table with a fixed choice per visitor; one heatmap service with consent; simulation and demand prices are options of the 009 pricing function, off by default.
- **R-ids:** R-110, R-222, R-336, R-337, R-501, R-502
- **F-ids:** —
- **Legacy reference:** stories 3.5, 9.1

### `050-recurring-billing`

Subscriptions, self-service, failed renewals and their figures.

- **Simplest complete version:** Stripe Billing with Checkout and the customer portal does plans, changes, retries and reminders; the function of 012 reads the state.
- **R-ids:** R-114, R-531–R-533
- **F-ids:** —
- **Legacy reference:** story D3.7 (`Docs-dep-old/`), story 8.1

### `051-international`

Currencies, foreign tax, regional prices, shipping abroad, languages.

- **Simplest complete version:** Stripe for foreign currencies and Stripe Tax for tax, the 035 shipping service for customs papers, Next.js language routes with approved translations. Needs the constitution V wording for other currencies.
- **R-ids:** R-112, R-534–R-538
- **F-ids:** —
- **Also builds part of:** R-190 (translation)
- **Legacy reference:** story 3.5, `docs/stories/PHASE7*`

### `055-partner-interface`

Versioned interface for partner tools with keys, limits, log, documentation, examples and a test page.

- **Simplest complete version:** a few Next.js route handlers over the same database functions; the documentation page is generated from the Zod schemas.
- **R-ids:** R-542
- **F-ids:** —
- **Legacy reference:** stories 10.1, 10.3

A requirement that "may follow" is built with its feature unless the approved spec says otherwise. If it waits, it is
added to "Carried over from finished features", so that it is not lost.

## Left out or replaced

Nothing is parked any more. These are the only things not built as the old project wrote them, agreed with the master
plan on 2026-12-31.

**Postponed by the owner**

- **Sign in with Apple** (part of R-118 and R-345), on 2027-01-01, until after launch: it needs Apple's membership ($99 a year), is the most
  complicated of the three and cannot be proven without it. Google, Microsoft, a password and an email link stay. What
  was built and what it must fulfil: `specs/006-auth-and-access/research.md` R9.

**Old features that are not functions for users**

| F-id                     | Reason                                                                          |
| ------------------------ | ------------------------------------------------------------------------------- |
| F-95 (AI hooks and demo) | Demo code with missing endpoints. The real AI functions are in 027 to 032.      |
| F-100 (debug widgets)    | Debug output on public pages, a fault. 018 adds a health page for the operator. |
| F-103 (old test suites)  | Replaced by the new tests and CI.                                               |
| F-104 (old scripts)      | Replaced by the import, admin and check scripts of 001.                         |

**Old criteria left out**

| Old criteria | R-id that takes its place | Reason                                                                                                                          |
| ------------ | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 2.2.2.5      | R-117                     | Sign-in by email only. A user name adds one more thing to forget and to protect and no benefit.                                 |
| 7.1.7.2      | R-497                     | Nobody can steer the training data of AI services, and trying would be manipulation. Clear factual pages (R-197) serve the aim. |
| 10.4.6.3     | R-523                     | A made-up video of a customer is a fake testimonial. Real customers may be filmed with consent.                                 |
| 10.4.9.5     | R-541                     | EG would certify people on AI-written tests: a safety and liability risk. Link to recognised courses instead.                   |
| D2.9.7       | R-351                     | Security questions are easy to guess or look up and weaken an account. Staff-verified recovery replaces them.                   |

**Old criteria replaced by something better**

| Old criteria                         | R-id that takes its place  | Reason                                                                                                                                                   |
| ------------------------------------ | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.1.4.2–3                            | R-251                      | The effect is kept. The technology review advises a small own canvas for sparkles; three.js serves the dome viewer. The owner may still choose three.js. |
| 1.3.1.3, 2.2.5.1                     | R-347                      | Supabase Auth already keeps sessions; a second table could disagree with it. The function stays.                                                         |
| 1.3.7.2, 7.1.3.2                     | R-495, R-496               | AI services publish no rankings. Search positions come from Search Console or a licensed service, AI mentions from a fixed question set.                 |
| 1.8.7.4                              | R-544                      | Screenshot comparison and behaviour tests catch more than stored markup.                                                                                 |
| 2.1.3.2–4, 2.4.1.3, 2.5.3.4, D2.6.3  | R-343                      | Saying that an address is known reveals who is a customer. A neutral answer plus an email gives the owner of the address the same help.                  |
| 2.1.10.2, 2.4.2.4                    | R-349, R-353               | Resend sends the mail, not Supabase Edge Functions. The function stays.                                                                                  |
| 3.2.4.1                              | R-092                      | Constitution: hosted Stripe Checkout, so card data never touches the site.                                                                               |
| 3.5.8.3                              | R-502                      | Offers can be tested. Two customers are not charged different prices for the same booking.                                                               |
| 7.1.5.1                              | R-499                      | Automatic mass outreach is spam; each message is approved by a person.                                                                                   |
| 7.1.5.5, 7.1.9.3                     | R-493                      | Automatic likes, follows and comments break the networks' rules. Drafted replies sent by a person replace them.                                          |
| 8.2.1.3, 8.2.4.1, 10.4.2.1, 10.4.2.5 | R-520                      | A generated picture shown as real gear is an invented fact (constitution VIII). Real photos are improved instead.                                        |
| 9.1.1.1, 9.1.1.3, O1.2.1             | R-005                      | On 2026-12-31 the owner chose a subtle sparkle animation on the normal home page instead of a full 3D scene.                                             |
| 10.2.2.4, 10.2.10.4, P6.5.3, P6.16.4 | R-500, R-503, R-509, R-519 | Works after a person approves it (constitution: no AI output published without review).                                                                  |
| 10.2.4.3, D4.5.5                     | R-413, R-414               | The system prepares the order; a person approves spending money.                                                                                         |
| 10.3.1.2                             | R-542                      | Server Actions and a small versioned interface do the job; GraphQL would be a second one to secure.                                                      |
| 10.3.1.3                             | R-504                      | Streaming over normal web requests does the same without a permanent connection.                                                                         |
| 10.4.4.3, 10.4.8.2                   | R-524                      | Audio is attached or linked. Automatic voice calls with an AI voice need prior consent under US law and are not planned.                                 |
| 10.4.9.1–2                           | R-541                      | Safety and operating instructions come from the manufacturer's manual and are approved by a qualified person; not written freely by AI.                  |
| 13.1.3.1                             | R-478                      | Automatic mail goes through Resend on the business domain (constitution); Gmail is used for staff conversations.                                         |
| P2.1.1.2                             | R-508                      | The page lists the AI jobs that really exist, not a fixed count of 16 agents.                                                                            |
| P6.3.2                               | R-500                      | The score is a guide for the writer, not a gate; no search engine publishes such a score.                                                                |
| P6.6.4                               | R-499                      | A success rate cannot be promised by software; it is measured and shown.                                                                                 |
| P6.14.4, P6.15.2                     | R-515, R-518               | An accuracy cannot be promised before data exists; the real accuracy is measured and shown.                                                              |
| D3.8.6                               | R-427                      | The evidence is collected automatically; an admin checks and submits it.                                                                                 |

## Owner decisions needed before the specs that depend on them

| Decision                                                                                                                                                                                                                                                                                                                                        | PLAN § 10 | Blocks                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ---------------------------------------------- |
| Customer tiers: the old code has at least five conflicting sets of percentages. Pick one scheme, or none at launch.                                                                                                                                                                                                                             | O5        | 009, 024                                       |
| Rental pricing rules: multi-day/weekly/weekend, deposit %, damage-waiver %, late fee and grace period, cleaning fee, turnaround buffer per category.                                                                                                                                                                                            | O5        | 008, 009, 016                                  |
| Rental policies: cancellation/refund, pickup/return places and times, delivery rules and prices, booking windows, season limits, approval amount, ID/insurance.                                                                                                                                                                                 | O6        | 008, 010, 011, 012                             |
| Business facts: **partly answered** by the live site (`business-facts.md`: name, tagline, services, domes, mission, social, privacy notice). Still needed: phone, email, address/service area, hours, years in business, team, certifications, testimonials.                                                                                    | O1        | 003, 017, 018                                  |
| Timezone and business hours (booking windows, reminders, "today").                                                                                                                                                                                                                                                                              | O1        | 008, 015, 016                                  |
| Logo and photography: **found** on the live site (`docs/brand/logo-legacy-site.png`, 194 photos in `live-site-media.txt`). Colours: **answered 2026-12-31: the old neon colours**, not the logo's blue. Still needed: confirm rights to the partner-looking dome photos and project photos; any higher-resolution originals or a vector logo.   | O3        | 003, 004                                       |
| Inventory corrections: the archived parse misfiled items. 001 produced a review CSV; still needed: the corrected list and own equipment photos, because about 28 of the 98 old pictures look wrong.                                                                                                                                             | O4        | 004 (launch content)                           |
| Prices in git: **answered 2026-12-24: yes, prices may be public.** Sheet prices are per-day rates.                                                                                                                                                                                                                                              | O10       | —                                              |
| Admin accounts (emails) and who receives lead/booking alerts. Can be env-driven until answered.                                                                                                                                                                                                                                                 | O9        | 005, 006, 016                                  |
| Sales tax on rentals in the business's state; tax-exempt customers.                                                                                                                                                                                                                                                                             | O8        | 009, 012                                       |
| Rental agreement, terms and privacy text (lawyer review recommended).                                                                                                                                                                                                                                                                           | O7        | 010, 018                                       |
| Domain(s), DNS host, email provider, Google Business Profile and Search Console access.                                                                                                                                                                                                                                                         | O2        | 015 (SPF/DKIM), 017, 018, 033 (sign-in emails) |
| Merch store URL; partner wording allowed (e.g. Void).                                                                                                                                                                                                                                                                                           | O11       | 003                                            |
| Claims that can be substantiated (e.g. "TÜV certified"), true facts for the number tiles and the trust block, dealer status.                                                                                                                                                                                                                    | O12       | 003, 056                                       |
| Production hosting and cost. Owner prefers free tiers, but Vercel Hobby forbids commercial use and Supabase Free pauses and has no backups (PLAN §9: about $45/mo at launch). Options: pay for Vercel Pro + Supabase Pro; or free-tier alternatives evaluated in 018. Development stays free (local Supabase, GitHub Actions on a public repo). | O13 (new) | 018                                            |
| What each instant-quote package contains, by event type and size; labor rates and minimum margin (kept in the database, never in git).                                                                                                                                                                                                          | new       | 013                                            |
| Email and calendar: which service the operator uses (Google Workspace, Gmail or another), and who can change the domain's settings.                                                                                                                                                                                                             |
| Admin sign-in with Google plus the authenticator code (R-227, R-482, now in 039) at launch: needs an amendment of constitution VII, which asks for a password. The spec of 006 advises against it at launch, because the Google account would become a key to the whole business; it stays in 039.                                              |
| Sign-in accounts under the owner's name: Google Cloud, Microsoft Entra. Whether passwords need character types or only length.                                                                                                                                                                                                                  | new       | 033                                            |
| Promotions, volume steps, loyalty rewards, credit for businesses.                                                                                                                                                                                                                                                                               | new       | 024, 037, 038                                  |
| Paid services, each optional: SMS, shipping rates, address check, call tracking, AI use.                                                                                                                                                                                                                                                        | new       | 025, 035, 011, 045, 027                        |
| What is for sale and at what price, and the return policy.                                                                                                                                                                                                                                                                                      | new       | 034, 035                                       |
| A 3D dome model and 360° photo sets, if they exist.                                                                                                                                                                                                                                                                                             | new       | 052                                            |
| Rule changes, approval, damage cover, borrowed gear, places, no-shows, loss limit and the other open questions of the design update, each with a recommendation: `master-plan.md` section 8.                                                                                                                                                    | new       | 007, 008, 010, 012, 013, 016, 018              |

**Answered on 2026-12-31**

| Decision                       | Answer                                                                                                                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Model, colours and motion      | The old app, its neon colours and motion, a subtle 3D sparkle on the home page, no stage or beams (002).                                                               |
| Scope and order                | Everything the old project aimed for, in stages A to H.                                                                                                                |
| Sell equipment online (was D5) | Yes, with cart and shipping, in stage F (034, 035). Restricted gear stays quote-only.                                                                                  |
| Customer sign-in               | Google, Microsoft, email and password, or an email link (006, 033); Apple after launch.                                                                                |
| Editing website content        | Before launch, in stage D (056).                                                                                                                                       |
| How it is built                | Full function in the simplest reliable way, run by one person (`operating-model.md`).                                                                                  |
| Payments                       | Stripe is the only payment service. Money received outside it is recorded as a Stripe invoice marked "paid outside" (012).                                             |
| Email and calendar             | They must fit the operator's own email and Google Workspace, or whatever is used: the essential part before launch, in 015. Drive, Meet and Gmail history stay in 039. |

See `docs/PLAN.md` section 10 for the full owner-input list, and the last column of R-251 to R-577 in the register for the inputs of each requirement.
