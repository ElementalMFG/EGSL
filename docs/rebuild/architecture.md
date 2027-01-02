# System design: how the whole platform fits together

**Approved with the master plan, 2026-12-31.** `operating-model.md` decides how simply each part is built. The constitution stays the highest rule. Each
feature's own plan gives the exact tables, screens and tests; this file fixes what they share.

## 1. One application, four areas

| Area     | Who             | Sign-in                                                        | Contents                                                                                                             |
| -------- | --------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Public   | everyone        | none                                                           | home, services, structures and domes, events, projects, brands, about, catalog, quote, contact, help, policies, blog |
| Booking  | everyone        | none; the address is checked for typing mistakes               | basket, dates, delivery, agreement, payment, confirmation                                                            |
| Customer | renters         | Google, Microsoft, password or email link (Apple after launch) | dashboard, rentals, quotes, invoices, saved items, addresses, preferences, support                                   |
| Admin    | owner and staff | password plus authenticator code                               | today, bookings, calendar, leads and quotes, equipment, projects, customers, marketing, reports, AI, settings        |

All four are one Next.js 16 application with one database, one set of design parts and one test suite. Pages are
built on the server and arrive complete; only interactive parts load scripts.

## 2. Layers

| Layer        | Job                                                                | Rule                                                   |
| ------------ | ------------------------------------------------------------------ | ------------------------------------------------------ |
| Pages        | read data on the server, show every state                          | no prices or permissions decided in the browser        |
| Actions      | accept every change: who is asking, is the input valid, then do it | Zod check and permission check in each one             |
| Domain logic | prices, statuses, fees, scores as plain tested functions           | `lib/domain/`, property tests                          |
| Database     | records, access rules, double-booking protection, stock            | Postgres 17, row-level security on every table         |
| Services     | Stripe, Resend, SMS, calendar, Meta, AI                            | one wrapper each, replaceable, with a test double      |
| Jobs         | reminders, messages, Stripe checks, syncs, retries                 | one `jobs` table, one 5-minute tick, safe to run twice |

## 3. Main records

| Group           | Records                                                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Exists (001)    | equipment, categories, single units, kits and their items, business settings, admins, audit log                                                                                |
| Exists (006)    | customers, code apps and sessions of admins, sign-in log, known browsers, jobs, email log                                                                                      |
| People          | addresses, organisations and their members, staff roles, preferences, consents                                                                                                 |
| Booking         | baskets, bookings, booking lines, **reservations** (holds and borrowed quantities included), unit assignments, closed days, deliveries, check-outs, returns, condition reports |
| Money           | price rules, received Stripe events, payments, refunds, invoices, card holds, fees, waivers, disputes, tax settings; later tiers, promotions, subscriptions                    |
| Sales           | leads, activities, tasks, quotes and versions, quote questions, agreements and acceptances                                                                                     |
| Equipment sales | sale items and stock, orders, shipments, return requests                                                                                                                       |
| Event jobs      | jobs, milestones, crew, budgets, change orders, permits, files                                                                                                                 |
| Upkeep          | stock movements, counts, suppliers, purchase orders, maintenance plans, work orders, parts, insurance, asset values                                                            |
| Content         | pages, case studies, testimonials, posts, media with rights, redirects; later campaigns, social posts, keywords                                                                |
| Contact         | inquiry types, messages with their send log, templates, notifications, support tickets, appointments, wishlist, waitlist, reviews, surveys                                     |
| Loyalty         | points ledger, rewards, referrals                                                                                                                                              |
| Running         | **jobs**, **approvals** (one list with a type), sign-in log; later rules, experiments, interface keys                                                                          |
| AI              | operations, suggestions, costs, evaluations, knowledge pieces                                                                                                                  |

Every table has an owner rule for access, times in UTC with the business time zone from settings, and money in
whole cents. Totals such as points and stock come from a ledger of movements. From 007 on, only the movement function
changes `pool_quantity`. The table of a later feature is made with that feature, not before.

## 4. The booking engine

One table, `reservations`, holds everything that takes equipment off the shelf: web bookings, accepted quotes,
manual bookings, holds, repairs and gear for event jobs.

**One method for every item** (measured in `architecture-review.md` section 2). _Needs the owner's approval of the
amendment of constitution IV; until then 008 is not specified._

1. A line is item, quantity, period and state. Availability comes from the database, with turnaround time added at one end.
2. A database trigger locks the items in a fixed order and refuses a booking or hold if the **highest simultaneous use**
   would exceed the stock. A single unit is an item with a small stock. All lines go in together or none, kits and
   accessories included.
3. The physical unit is chosen when gear is scanned out. An exclusion constraint on that assignment stops one unit from
   going out twice at once.
4. **Facts are always recorded.** A repair, loss or late return is never refused, even when the gear is booked again. It
   blocks new bookings and lists the later ones it endangers (R-568). Lowering stock by choice is refused while booked.
5. Gear that is out counts as taken until the expected return date, which staff can change.
6. Borrowed gear covers its own line and takes nothing from own stock (R-558).

**How long gear is held.** Time limits are read from the clock in SQL, so a late job never blocks gear.

| Situation                   | Held until                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------ |
| the customer is paying      | 35 minutes (setting); Stripe's page closes after 30, and cancelling closes the page first  |
| waiting for approval        | the operator answers or the lapse time passes (R-556)                                      |
| approved, waiting for money | the pay-by date; the link opens our booking page, which starts a new Stripe page each time |
| bank payment pending        | Stripe answers (R-553)                                                                     |
| held for a quote            | the date set by staff (R-575)                                                              |

Money that arrives after a hold ended: the gear is checked again. If it is gone, staff offer other dates or a refund.

**Approval is a setting, and the choice is the owner's.** Recommended: only restricted gear (always through a quote) and
orders above a set amount wait; approve first, then send the payment link. The two settings are "first-time renters also
wait" (off) and "approve before or after payment" (before). Off needs an amendment of constitution VII, which today sends
every first-time renter to approval.

**Three separate facts, never mixed:**

- **Booking:** draft, held, awaiting approval, awaiting payment, confirmed, out, returned, closed; or expired, cancelled.
- **Payment:** unpaid, pending, part paid, paid, refunded, disputed.
- **Hand-out, per line:** how many are out, back or missing.

"Overdue", "partly returned" and "not collected" are calculated, not stored. Allowed changes are listed in one place and
tested.

Restricted gear (class 4 lasers, CO2 and cryo, lifts, domes, stages, anything needing crew) always goes through
a quote.

## 5. Money

- One pricing function in `lib/domain/pricing.ts` serves the catalog, basket, quotes and admin screens.
- Payment is on Stripe's own page, so card numbers never reach this system.
- **One function reads the true state from Stripe** and makes our record match. The verified webhook, the return page and
  the hourly check all call it, so a double, late, reordered or lost message does no harm. The browser is never believed.
  _Needs the owner's approval of the amendment of constitution VI._
- **"Deposit" means a part payment of the price.** Damage is covered by the saved card and the signed agreement. A card
  hold is used only where the rental fits the date Stripe gives for that card (R-285). The policy is the owner's.
- Tax is a fixed rate from settings, so the price is complete before the payment page.
- Money from outside Stripe is recorded there as a paid invoice (R-577).
- A sales order and a rental are separate records that may share one payment. This allows selling equipment
  online without weakening the rental engine. Each refund names its lines, and a deposit never pays for a sale line.
- Refunds, late fees, cleaning, missing items and damage need a reason, an accepted agreement and an admin action.

## 6. Search, content and media

- Catalog search uses Postgres full-text and similar-word search; filters live in the page address.
- Page content is in the database from 003 on, and the operator edits it in admin from 056 (before launch).
- Photos keep source, rights and description. Large uploads go straight to storage through signed links.
- Private files (IDs, insurance, contracts) open only through short-lived links.

## 7. AI

- One gateway with a log of every request, its cost and its result.
- AI may draft, sort, score and suggest. A person approves any AI result that is published, sent, priced or booked.
  Fixed message templates go out by themselves.
- Answers about equipment and policies come from the platform's own records, and say so when there is none.
- Each kind of task has its own level of freedom, a spending limit and an off switch.
- The old "16 agents" become named jobs, shown in the admin area with their real activity.

## 8. Technology

Checked on 2026-12-31; reasons, sizes and sources are in `legacy-review/technology.md`.

| Need                     | Choice                                                                                   | When                          |
| ------------------------ | ---------------------------------------------------------------------------------------- | ----------------------------- |
| Application              | Next.js 16.5, React 19, TypeScript 6.0, Node 26                                          | in use                        |
| Styling and parts        | Tailwind 4, shadcn/ui on Base UI, own neon theme                                         | in use                        |
| 3D sparkle               | own small WebGL effect; three.js if the owner prefers it                                 | 002                           |
| Larger 3D (dome)         | three.js with React Three Fiber 9                                                        | dome viewer                   |
| Motion                   | CSS and scroll animations, React view transitions; Motion 15 for drag and basket effects | from 002                      |
| Database, files, sign-in | Supabase with Postgres 17                                                                | in use                        |
| Payments                 | Stripe Checkout, invoices, customer portal                                               | 011, 012                      |
| Jobs                     | one `jobs` table, Supabase Cron, one protected route                                     | in use; clock 018, screen 015 |
| Watching                 | Sentry: errors, one job monitor, one uptime monitor                                      | 018                           |
| Email                    | Resend with react-email 6                                                                | in use                        |
| Dates                    | shadcn Calendar with react-day-picker 10                                                 | 008, 011                      |
| Charts                   | Recharts, admin area only                                                                | 023                           |
| Papers and quotes        | print pages that save as PDF; a PDF library only if a file must be attached              | 013, 016                      |
| AI                       | Vercel AI SDK 7                                                                          | 027                           |
| Tests                    | Vitest 5, Playwright with axe, fast-check, pgTAP                                         | in use                        |

A library is added only by the feature that needs it, after its current version and documents are checked again.

## 9. Security, reliability and quality

- Access is checked in the page guard, in each action and again in the database.
- Admins need a second factor, on two devices (R-552). Every admin change is written to the audit log, without private
  columns such as access codes.
- Forms and sign-in have bot protection and rate limits.
- **Sign-in:** no page calls the sign-in service itself; our server does, for every visitor, and sends the emails
  itself. An admin session counts only once our server has registered it (006, `specs/006-auth-and-access/research.md`).
- **Jobs:** the job row is written in the same database step as the booking. Supabase Cron calls one protected route every
  5 minutes; it takes what is due and retries with growing pauses. Urgent mail is also tried at once. A service outside
  the platform raises the alarm when the tick stops (R-548, R-550). The secret key is also used by the
  job route and the payment return page, on the server only (constitution VII, approved 2027-01-01).
- Launch needs backups with a tested restore and a stated limit of loss (R-557), error alerts, a runbook and speed
  budgets (018).
- Every requirement has a test that fails without it. Screens are checked in three browsers, at phone, tablet
  and desktop sizes, with keyboard, screen-reader rules and reduced motion.

## 10. Costs that need the owner's yes

Development stays free. Before launch: hosting and database (O13, before 018). Later and optional: SMS,
shipping labels, call tracking, AI use, accounting link, 3D models. Each is priced when its feature is specified.
