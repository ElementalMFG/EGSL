# System design: how the whole platform fits together

**Approved with the master plan, 2026-12-31.** `operating-model.md` decides how simply each part is built. The constitution stays the highest rule. Each
feature's own plan gives the exact tables, screens and tests; this file fixes what they share.

## 1. One application, four areas

| Area     | Who             | Sign-in                                          | Contents                                                                                                             |
| -------- | --------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Public   | everyone        | none                                             | home, services, structures and domes, events, projects, brands, about, catalog, quote, contact, help, policies, blog |
| Booking  | everyone        | email check before paying                        | basket, dates, delivery, agreement, payment, confirmation                                                            |
| Customer | renters         | Google, Apple, Microsoft, password or email link | dashboard, rentals, quotes, invoices, saved items, addresses, preferences, support                                   |
| Admin    | owner and staff | password plus authenticator code                 | today, bookings, calendar, leads and quotes, equipment, projects, customers, marketing, reports, AI, settings        |

All four are one Next.js 16 application with one database, one set of design parts and one test suite. Pages are
built on the server and arrive complete; only interactive parts load scripts.

## 2. Layers

| Layer        | Job                                                                | Rule                                              |
| ------------ | ------------------------------------------------------------------ | ------------------------------------------------- |
| Pages        | read data on the server, show every state                          | no prices or permissions decided in the browser   |
| Actions      | accept every change: who is asking, is the input valid, then do it | Zod check and permission check in each one        |
| Domain logic | prices, statuses, fees, scores as plain tested functions           | `lib/domain/`, property tests                     |
| Database     | records, access rules, double-booking protection, stock            | Postgres 17, row-level security on every table    |
| Services     | Stripe, Resend, SMS, calendar, Meta, AI                            | one wrapper each, replaceable, with a test double |
| Jobs         | reminders, hold expiry, syncs, retries                             | safe to run twice, each run is logged             |

## 3. Main records

| Group           | Records                                                                                                                 |
| --------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Exists (001)    | equipment, categories, single units, kits and their items, business settings, admins, audit log                         |
| People          | customers, addresses, organisations and their members, staff roles, preferences, consents                               |
| Booking         | baskets, bookings, booking lines, **reservations**, holds, pick-ups, deliveries, check-outs, returns, condition reports |
| Money           | price rules, tiers, promotions, payments, refunds, invoices, deposits, fees, waivers, disputes, tax settings            |
| Sales           | leads, activities, tasks, quotes and versions, quote questions, agreements and acceptances                              |
| Equipment sales | sale items and stock, orders, shipments, return requests                                                                |
| Projects        | projects, milestones, crew, budgets, change orders, permits, files                                                      |
| Upkeep          | stock movements, counts, maintenance plans, work orders, parts, insurance, asset values                                 |
| Content         | pages, projects, testimonials, posts, media with rights, redirects                                                      |
| Contact         | messages, templates, send log, notifications, support tickets, appointments                                             |
| Loyalty         | points ledger, rewards, referrals                                                                                       |
| AI              | operations, suggestions, approvals, costs, evaluations, knowledge pieces                                                |

Every table has an owner rule for access, times in UTC with the business time zone from settings, and money in
whole cents. Totals such as points and stock come from a ledger of movements, never from a number someone edits.

## 4. The booking engine

One table, `reservations`, holds everything that takes equipment off the shelf: web bookings, accepted quotes,
manual bookings, holds, repairs and project gear.

1. The visitor picks gear and dates. Availability comes from the database, with turnaround time included.
2. Starting checkout creates a hold that expires by itself.
3. Single units are protected by a database constraint and pooled items by a locked count, so two people cannot
   book the same item at the same moment.
4. A kit reserves all of its parts or none.
5. Stripe reports the payment. Only that message marks a booking paid.
6. Check-out and return are done by scanning, with photos; damage or lateness goes to an admin for a decision.

**Booking states:** draft, held, awaiting approval, confirmed, checked out, returned, closed; plus expired,
cancelled and disputed. Allowed changes are listed in one place and tested.

Restricted gear (class 4 lasers, CO2 and cryo, lifts, domes, stages, anything needing crew) always goes through
a quote.

## 5. Money

- One pricing function in `lib/domain/pricing.ts` serves the catalog, basket, quotes and admin screens.
- Payment is on Stripe's own page, so card numbers never reach this system.
- A sales order and a rental are separate records that may share one payment. This allows selling equipment
  online without weakening the rental engine.
- Refunds, late fees, cleaning, missing items and damage need a reason, an accepted agreement and an admin action.

## 6. Search, content and media

- Catalog search uses Postgres full-text and similar-word search; filters live in the page address.
- Page content is in the database from 003 on, and the operator edits it in admin from 056 (before launch).
- Photos keep source, rights and description. Large uploads go straight to storage through signed links.
- Private files (IDs, insurance, contracts) open only through short-lived links.

## 7. AI

- One gateway with a log of every request, its cost and its result.
- AI may draft, sort, score and suggest. A person approves anything that is published, sent, priced or booked.
- Answers about equipment and policies come from the platform's own records, and say so when there is none.
- Each kind of task has its own level of freedom, a spending limit and an off switch.
- The old "16 agents" become named jobs, shown in the admin area with their real activity.

## 8. Technology

Checked on 2026-12-31; reasons, sizes and sources are in `legacy-review/technology.md`.

| Need                     | Choice                                                                                   | When        |
| ------------------------ | ---------------------------------------------------------------------------------------- | ----------- |
| Application              | Next.js 16.5, React 19, TypeScript 6.0, Node 26                                          | in use      |
| Styling and parts        | Tailwind 4, shadcn/ui on Base UI, own neon theme                                         | in use      |
| 3D sparkle               | own small WebGL effect; three.js if the owner prefers it                                 | 002         |
| Larger 3D (dome)         | three.js with React Three Fiber 9                                                        | dome viewer |
| Motion                   | CSS and scroll animations, React view transitions; Motion 15 for drag and basket effects | from 002    |
| Database, files, sign-in | Supabase with Postgres 17                                                                | in use      |
| Payments                 | Stripe Checkout, invoices, customer portal                                               | 011, 012    |
| Email                    | Resend with react-email 6                                                                | 005         |
| Dates                    | shadcn Calendar with react-day-picker 10                                                 | 008, 011    |
| Charts                   | Recharts, admin area only                                                                | 023         |
| Quote PDFs               | `@react-pdf/renderer` 4.9, on the server                                                 | 013         |
| AI                       | Vercel AI SDK 7                                                                          | 027         |
| Tests                    | Vitest 5, Playwright with axe, fast-check, pgTAP                                         | in use      |

A library is added only by the feature that needs it, after its current version and documents are checked again.

## 9. Security, reliability and quality

- Access is checked in the page guard, in each action and again in the database.
- Admins need a second factor. Every admin change is written to the audit log.
- Forms and sign-in have bot protection and rate limits.
- A failing outside service never loses a booking: the change is saved first and the message is retried.
- Launch needs backups with a tested restore, error alerts, a runbook and speed budgets (018).
- Every requirement has a test that fails without it. Screens are checked in three browsers, at phone, tablet
  and desktop sizes, with keyboard, screen-reader rules and reduced motion.

## 10. Costs that need the owner's yes

Development stays free. Before launch: hosting and database (O13, before 018). Later and optional: SMS,
shipping labels, call tracking, AI use, accounting link, 3D models. Each is priced when its feature is specified.
