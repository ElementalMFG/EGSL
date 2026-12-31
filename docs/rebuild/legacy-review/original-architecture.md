# The old platform's intended design, matched to the new one

Written 2026-12-31. It covers how the old platform was meant to work: goals, parts, data and connections. Pages, features
and stories are in the other files of this folder and are not repeated.

**Sources.** The old brief, PRD, architecture, database, sign-in, marketing and automation documents, including the older
sets in `Docs-OLD` and `Docs-dep-old`, and the real code in `apps/web`. Files named `*-COMPLETE.md` were not used as proof
of anything. "Built" below means: read in the code or the migrations. No old database was available, so nothing was run.

**Verdicts.** _Better_: does more, or does it safely. _Equal_: same function. _Simpler_: less machinery, nothing lost.
_Weaker_: part of the intent is not covered. _Missing_: no home in the new design. Weaker and missing rows point to a gap
in section 4.

| Verdict   | Parts  |
| --------- | ------ |
| Better    | 60     |
| Equal     | 3      |
| Simpler   | 16     |
| Weaker    | 16     |
| Missing   | 4      |
| **Total** | **99** |

## 1. Intent

### Business goals and measures

| Goal in the old documents                                                  | Status                            | New home                                             |
| -------------------------------------------------------------------------- | --------------------------------- | ---------------------------------------------------- |
| Be listed again on partner sites, first of all VOID Acoustics, in 6 months | old documents only                | R-013, R-232, R-260; the request is the owner's task |
| At least 25% more qualified leads in the first year                        | old documents only                | R-219 records the starting figure; target: G-16      |
| Regular touring inquiries (one brief: 5 or more a quarter)                 | old documents only                | R-023; target: G-16                                  |
| Reach equipment buyers in the whole country                                | old documents only                | 034, 035, R-065                                      |
| Marketing, content and social media that run by themselves                 | replaced: a person approves       | 027, 029, 031, 032                                   |
| A simple tool with which staff run the business                            | **owner-confirmed** (2026-12-31)  | `operating-model.md`                                 |
| A base that can grow: portal, projects, sales, blog, full reservations     | **owner-confirmed** as full scope | stages A to H                                        |

Measures named: visits, conversion, cost per lead, search positions, referrals from partner sites, form completion, time
from lead to customer. All have a home (R-216, R-217, R-315, R-435, R-484, R-496).

Later documents add targets nobody confirmed: 95% automation, minutes of admin a day, hours saved, answers within
2 minutes, a fixed number of posts a week, satisfaction and usage scores, yearly growth. **They are wishes of the writer,
not goals of the business.** Do not put them into a spec.

### Customers and their situations

| Group                                                   | Situation in the old documents                              | New home                             |
| ------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------ |
| Event and venue clients (first)                         | find gear or a full service quickly, under time pressure    | 004, 011, 013, R-302                 |
| Equipment buyers in the whole country                   | look for an authorised dealer, want advice and a price      | R-013, 034, 013                      |
| Touring artists and managers                            | want one partner and one package for several dates          | R-023, 022                           |
| Festivals, corporate and trade shows, worship, weddings | compare past work, ask for an offer                         | 003, R-014, R-302                    |
| Eco and sustainable projects, dome buyers               | design, engineering, delivery and assembly                  | R-012, 036                           |
| Existing renters                                        | book again, change, extend, return, pay                     | 014, 020                             |
| Vendors, partners, subcontractors                       | partnership, documents, jobs                                | R-090, R-156, R-436 to R-438         |
| Buyers of the company or investors                      | a confidential inquiry straight to the owner                | R-065, R-073; confidentiality: G-12  |
| The operator                                            | morning overview, one item added quickly, weak page noticed | 016, 007, 029; morning summary: G-04 |

Other old scenarios are covered: a taken date offers other dates or a substitute (R-060, R-270), a wedding inquiry is
sorted and answered (028), a partner gets a folder and agreement (R-479, R-480), a quarterly review (R-434).
Festivals, corporate shows and eco projects as the "top three" clients are an inference of the old author.

### Services and products

| Offering                                                            | Status                                  | New home                |
| ------------------------------------------------------------------- | --------------------------------------- | ----------------------- |
| Event production and management, sound and lighting, stage design   | **confirmed** (live site)               | 003, 022                |
| Stage, dome and equipment rental                                    | **confirmed**                           | 004, 008, 011           |
| Dome purchase                                                       | **confirmed**, by inquiry               | R-012, 013, 036         |
| Art installations                                                   | **confirmed**                           | 003, 036                |
| Merchandise                                                         | **confirmed**; shop address missing     | R-020                   |
| Gear found through the company's network of suppliers               | **confirmed** (live site)               | no function: G-11       |
| Equipment sales online                                              | **confirmed** by the owner (2026-12-31) | 034                     |
| Three service levels, from technical support to custom environments | **not confirmed** (inference)           | R-011, owner names them |
| Touring packages                                                    | **not confirmed**, but a stated goal    | R-023                   |
| Maintenance contracts and other recurring plans                     | **not confirmed**                       | 050                     |

### Brand promises

Confirmed: name, tagline, mission, vision and value; care for the environment; community and access; travel to where
the work is.

**Claimed only by the old documents:** authorised dealer of VOID and Midas (only owning a Midas M32 is confirmed), engineer
stamps, a rigging safety factor, answers to priority customers within 2 hours, a main market in the western states, supplier lead
times, a 7-year record rule, margin targets, tier discounts, certifications, client names, figures and testimonials. The
old file marks most of these as "Inference". They stay hidden until the owner confirms them (R-261, constitution VIII).

## 2. Architecture catalogue

### Shape and technology

| ID   | Part              | Intended                                                   | Really built                                                            | New answer                                                     | Verdict |
| ---- | ----------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------- | ------- |
| A-01 | Areas             | public, sign-in, customer, admin; own layout each          | four route groups; earlier address clashes were moved                   | architecture 1; 002, 006                                       | Equal   |
| A-02 | Admin structure   | two versions: 8 pages, then 5 areas                        | 5 areas, many screens with invented data                                | R-405 keeps the 5 areas; an area appears when it works         | Better  |
| A-03 | Application       | Next.js 14 or 15 in a monorepo, static pages plus services | Next.js 15 and React 18, one app                                        | one Next.js 16 application                                     | Simpler |
| A-04 | Browser state     | TanStack Query and Zustand                                 | query library in one hook; basket in browser storage                    | server pages, address state, basket in the database            | Simpler |
| A-05 | Design parts      | shadcn/ui, dark with neon accents                          | about 50 parts; one accent colour was never defined, so it did not show | 002, `design-guide.md`                                         | Better  |
| A-06 | 3D and motion     | Three.js scene, GSAP and Framer Motion, 60 frames a second | scene switched off; many effects                                        | R-251 to R-253, 052                                            | Better  |
| A-07 | API               | REST under `/api`, one answer format, typed client         | 58 routes; most screens read the answer format wrongly and stay empty   | server pages and actions; routes only for webhook and partners | Simpler |
| A-08 | Input checks      | Zod everywhere                                             | some routes; money routes only test for presence                        | Zod in every action                                            | Better  |
| A-09 | Live updates      | live stock, orders, alerts                                 | helper file; no table was ever published for live updates               | R-388, 041; availability is read fresh at each step            | Simpler |
| A-10 | Offline and phone | service worker, later a phone app                          | nothing                                                                 | R-467, R-468 (053)                                             | Better  |
| A-11 | Several locations | stock, address and delivery zone per place                 | text fields without use                                                 | R-149 has a state, not a place                                 | Weaker  |
| A-12 | Outside interface | GraphQL, SDK, keys per admin                               | key fields only                                                         | R-542 (055)                                                    | Simpler |

A-11: see G-13.

### Access and accounts

| ID   | Part                 | Intended                                          | Really built                                                                            | New answer                                           | Verdict |
| ---- | -------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------- | ------- |
| A-13 | Customer accounts    | email and password, Google and Apple, guests      | email and password; no Google or Apple                                                  | 006, 033, plus email link and Microsoft              | Better  |
| A-14 | Email check          | sometimes required, sometimes optional            | conflicting                                                                             | R-344                                                | Better  |
| A-15 | Admin sign-in        | separate login, second factor "later"             | the page guard matched admins by email, the database by another id: they could disagree | R-138, one `is_admin()` rule, second factor from 006 | Better  |
| A-16 | Admin way back       | backup codes stored with the admin                | fields only                                                                             | nothing for the only operator                        | Missing |
| A-17 | Customer 2nd factor  | code app or text                                  | a switch that stored "on" and checked nothing                                           | sign-in alerts and device list (R-347, R-348)        | Simpler |
| A-18 | Roles                | 4 to 6 roles, permission list, teams              | role order in code; two different definitions                                           | R-139, 019: owner, staff, viewer                     | Simpler |
| A-19 | Access rules in data | row rules on every table                          | 71 policies on 74 tables; `/api` skipped the page guard; some routes checked nobody     | constitution II and VII, tested with pgTAP           | Better  |
| A-20 | Sessions             | own session table with risk score                 | table without use                                                                       | R-346 to R-348 on Supabase sessions                  | Simpler |
| A-21 | Business accounts    | company, users, tax number, credit, terms         | customer fields only                                                                    | 038                                                  | Better  |
| A-22 | Privacy rights       | consent record, export, deletion, retention dates | deletion route writes to a table that does not exist                                    | R-129, R-365, R-368, R-238                           | Better  |
| A-23 | Audit                | who changed what, risk level, archive             | two names for the same log                                                              | one audit log (001), viewer in 019                   | Better  |

A-16: see G-05.

### Catalogue, stock and booking

| ID   | Part                 | Intended                                                  | Really built                                       | New answer                                                 | Verdict |
| ---- | -------------------- | --------------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------- | ------- |
| A-24 | Item record          | more than 100 fields for one item                         | table exists; code reads other column names        | 001 core, specifications in 004, compatibility in R-269    | Better  |
| A-25 | Setup time per item  | minutes, technician or training needed                    | two yes/no fields                                  | R-048 per category; R-269 lists setup needs as text        | Weaker  |
| A-26 | Units and pools      | quantities; serial numbers as an afterthought             | counters only                                      | units, pools and kits (001)                                | Better  |
| A-27 | Stock numbers        | five stored counters kept equal by a trigger              | a function nobody calls                            | movements and reservations (R-410)                         | Better  |
| A-28 | Availability         | daily table, or start and end table                       | three different calculations, one on invented data | 008, one database engine                                   | Better  |
| A-29 | Double booking       | "real-time check"                                         | check, then write: two people can pass at once     | database constraint and lock                               | Better  |
| A-30 | Hold                 | 5 minutes                                                 | in memory only, not connected                      | R-049, expiry in SQL                                       | Better  |
| A-31 | Rental steps         | requested to returned, late, extended                     | writes to a table that does not exist              | 011, 016, 020; state list incomplete, see F-03             | Better  |
| A-32 | Condition and damage | state out and in, photos, cost                            | form and fields                                    | R-287 to R-292                                             | Better  |
| A-33 | Delivery             | zones, windows, driver, proof                             | fields only                                        | R-052, R-281, R-297, R-300                                 | Better  |
| A-34 | Insurance proof      | per item: insurance required, certificate before handover | yes/no fields                                      | R-061: an optional upload in the approval queue            | Weaker  |
| A-35 | Maintenance          | plan by days, use or rentals; technician; parts           | screens and a missing table                        | R-165, R-415 to R-418                                      | Better  |
| A-36 | Asset value          | depreciation, warranty, cover, claims                     | not built                                          | 042                                                        | Better  |
| A-37 | Purchasing           | restock alert, supplier, order                            | low-stock list                                     | R-413, R-414                                               | Better  |
| A-38 | Gear from suppliers  | supplier network for items not owned                      | not built                                          | R-156 lists partners; nothing puts their gear on a booking | Missing |
| A-39 | Waitlist, wishlist   | alerts when free or cheaper                               | wishlist screen                                    | R-272, R-273                                               | Better  |
| A-40 | Bar code             | code, tag, label                                          | fields only                                        | R-148                                                      | Better  |

A-25: see G-06. A-34: see G-08. A-38: see G-11.

### Prices, payment and sales

| ID   | Part                 | Intended                                              | Really built                                                        | New answer                                       | Verdict |
| ---- | -------------------- | ----------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------ | ------- |
| A-41 | Price rules          | day, week, month, volume, tier, season, contract      | three calculations with different tier names and results            | 009, 024, one function in whole cents            | Better  |
| A-42 | Tiers and loyalty    | 3 to 5 tiers, points, birthday gifts, referrals       | at least five conflicting tables; points functions without a caller | R-328 to R-341                                   | Better  |
| A-43 | Automatic prices     | ±10% to +20% by demand, by AI                         | a fixed seasonal surcharge that covered most of the year            | R-337: off, with owner limits, never by AI       | Better  |
| A-44 | Basket and checkout  | mixed basket, four steps                              | basket in the browser                                               | 011, R-317                                       | Better  |
| A-45 | Taking payment       | own card form (Payment Intents)                       | the browser sent the amount; a sign-in was not needed               | Stripe Checkout, priced on the server            | Better  |
| A-46 | Paid status          | webhook                                               | the webhook only wrote log lines; the order route itself set "paid" | constitution VI, 012                             | Better  |
| A-47 | Slow or late payment | bank transfer, retry, reminder                        | nothing                                                             | "awaiting payment" named once; no rule for holds | Weaker  |
| A-48 | Later charges        | saved card, late, damage                              | nothing                                                             | R-055, R-100; nothing when the card refuses      | Weaker  |
| A-49 | Refunds and disputes | refund, reason, evidence                              | helper function                                                     | R-098, R-099, R-426, R-427                       | Better  |
| A-50 | Tax and shipping     | own tables for rates, zones and prices                | tables without data, a fixed rate in code                           | Stripe Tax or one setting; R-325                 | Simpler |
| A-51 | Subscriptions        | own tables                                            | not built                                                           | 050 on Stripe                                    | Simpler |
| A-52 | Quotes               | builder, versions, PDF, signature, AI draft           | AI draft writes to a missing table                                  | 013, R-206                                       | Better  |
| A-53 | Leads                | form, score, stages, owner, source, lost reason       | the public contact page stores nothing                              | 005, 023, R-307 to R-312                         | Better  |
| A-54 | Inquiry types        | address, reply text, target time and meeting per type | table without use                                                   | R-065, R-068, R-073, R-393                       | Equal   |
| A-55 | Confidential inquiry | buyers of the company reach only the owner            | nothing                                                             | R-073 routes it; every later staff role can read | Weaker  |
| A-56 | Appointments         | calendar, Meet link, reminders, notes                 | not built                                                           | R-088, R-476, R-477, R-483                       | Better  |

A-47: see G-07. A-48: see G-09. A-55: see G-12.

### Messages, content and marketing

| ID   | Part                | Intended                                               | Really built                                                         | New answer                                     | Verdict |
| ---- | ------------------- | ------------------------------------------------------ | -------------------------------------------------------------------- | ---------------------------------------------- | ------- |
| A-57 | Email               | SendGrid, Supabase or Gmail, depending on the document | Resend or SendGrid switch                                            | Resend only                                    | Simpler |
| A-58 | Message queue       | table, priority, retry                                 | list in memory; the 5-minute timer reads the figures and never sends | outbox described in 015, without a requirement | Weaker  |
| A-59 | SMS                 | Twilio with consent and stop words                     | helper, never connected to a booking                                 | R-187, R-229                                   | Better  |
| A-60 | Preferences         | about 80 settings per customer                         | table and part of a screen                                           | R-382, R-383                                   | Simpler |
| A-61 | Templates           | versions, A/B, limits                                  | fixed in code                                                        | R-390, R-502                                   | Better  |
| A-62 | Support             | tickets, internal notes, first reply time              | invented screens                                                     | R-130, R-367, R-393                            | Better  |
| A-63 | Page content        | content hub with AI                                    | text in code, much of it invented                                    | 003, 056, R-261                                | Better  |
| A-64 | Blog and newsletter | weekly AI posts                                        | generator, no public blog page                                       | 026, 029                                       | Better  |
| A-65 | Media library       | sizes, tags, rights, versions, use                     | one storage bucket, for a time open for anyone to change             | R-177, 026, R-469 to R-475                     | Better  |
| A-66 | Same picture twice  | check sum per file                                     | field only                                                           | nothing                                        | Missing |
| A-67 | Projects and proof  | portfolio, testimonials with permission                | tables; invented content                                             | 003, R-202, R-261                              | Better  |
| A-68 | Social media        | sync, posting, replies, figures                        | a text generator without a caller                                    | 031, R-487                                     | Better  |
| A-69 | Social to lead      | direct messages become leads                           | nothing                                                              | R-493 answers them, but no lead is made        | Weaker  |
| A-70 | Campaigns, journeys | sequences, attribution, calendar                       | tables only                                                          | 032, R-315                                     | Better  |
| A-71 | Search visibility   | meta data, structured data, keywords, links            | structured data on one page; no sitemap                              | 017, 046                                       | Better  |
| A-72 | Site health check   | audits for broken links, titles, thin pages            | table only                                                           | R-500 improves one page; no site-wide check    | Missing |
| A-73 | AI search           | rankings in each AI service                            | columns only                                                         | R-197, R-497: honest, small question set       | Better  |
| A-74 | Competitors         | automatic profile with revenue and staff guesses       | table only                                                           | R-498: public facts with source                | Simpler |

A-58: see G-01. A-66: see G-15. A-69: see G-17. A-72: see G-14.

### AI

| ID   | Part              | Intended                                                | Really built                                                | New answer                                           | Verdict |
| ---- | ----------------- | ------------------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------- | ------- |
| A-75 | Agents            | 16 flows; the list differs between documents            | 13 flow files; 4 reachable from a route                     | named jobs in 027 to 032 and 048                     | Better  |
| A-76 | Levels of freedom | 4 levels by value; undo for 1 hour; 24 hours to approve | value table in code; two approval tables, neither created   | R-157, R-158: a person approves what goes out        | Better  |
| A-77 | Approvals         | reminder, lapse, approve from the morning mail          | list screen                                                 | R-061, R-157, without reminder or lapse              | Weaker  |
| A-78 | Knowledge search  | catalogue, projects, policies as vectors                | table; **random numbers were used when the service failed** | R-207; says so when it does not know                 | Better  |
| A-79 | Company voice     | tone, words, facts the AI must follow                   | text inside prompts                                         | R-503 stores prompts; no place for the owner's voice | Weaker  |
| A-80 | Cost and quality  | cost per call, daily limits, quality                    | table without writer                                        | R-208, R-507, limits in architecture 7               | Better  |
| A-81 | Tools             | MCP as the backbone                                     | wrapper                                                     | direct functions; MCP only where useful (R-505)      | Simpler |
| A-82 | Predictions       | demand, prices, churn, customer value                   | formulas without data                                       | 048, after real history                              | Better  |
| A-83 | Generated media   | product photos, voice, video                            | not built                                                   | 047: marked, never shown as real gear                | Better  |
| A-84 | One-prompt item   | a sentence creates price, text, stock, cover and post   | not built                                                   | 007 form, drafts from 029 and R-521                  | Equal   |

A-77: see G-10. A-79: see G-18.

### Figures, running and quality

| ID   | Part              | Intended                                                | Really built                                                                    | New answer                                                        | Verdict |
| ---- | ----------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------- |
| A-85 | Reports           | one daily table with about 90 figures                   | dashboards, partly invented                                                     | 023, 044, calculated from records                                 | Better  |
| A-86 | Goals             | targets beside figures                                  | invented targets                                                                | R-219 records a start, no targets                                 | Weaker  |
| A-87 | Web analytics     | GA4 and Search Console                                  | not built                                                                       | R-216, Vercel Analytics without cookies                           | Simpler |
| A-88 | Jobs              | task table with timing, retries, result, savings        | one timer                                                                       | Supabase Cron in `operating-model.md`, without a requirement      | Weaker  |
| A-89 | Morning briefing  | mail at 8:00 with what matters and buttons to approve   | nothing                                                                         | promised in `operating-model.md` 5; register only has later parts | Weaker  |
| A-90 | Health            | table with response times, load and alerts              | table only                                                                      | health page named in 018, no requirement, no outside alarm        | Weaker  |
| A-91 | Difference checks | "automatic error recovery"                              | nothing                                                                         | `operating-model.md` 6, without a requirement                     | Weaker  |
| A-92 | Google Workspace  | Calendar, Drive, Gmail, Meet, Tasks                     | a table that would hold access keys as plain text                               | 025, 039                                                          | Better  |
| A-93 | Accounting        | export, link                                            | not built                                                                       | R-231, R-425                                                      | Better  |
| A-94 | Hosting           | Vercel and Supabase                                     | settings file; a default password in code for the timer                         | same choice, cost open (O13)                                      | Better  |
| A-95 | Backup            | daily, 30-minute recovery in one document               | nothing                                                                         | R-240, R-473; no stated loss limit                                | Weaker  |
| A-96 | Security          | headers, limits, card rules, encryption                 | four headers; limits in memory; fields for a bank routing number and 2FA secret | R-236, 018; no card or bank data stored                           | Better  |
| A-97 | Tests             | over 80%, unit to browser                               | some unit files, with stand-ins for the AI, and 2 browser files                 | constitution III, R-243, R-544                                    | Better  |
| A-98 | Release           | tested, approved, can go back                           | no pipeline                                                                     | CI with four checks, owner approves production                    | Better  |
| A-99 | Way of building   | story agents, later a "zero-defect factory" with proofs | status files that claimed completion                                            | Spec Kit and Superpowers, CI is the only status                   | Simpler |

A-86: see G-16. A-88: see G-01. A-89: see G-04. A-90: see G-03. A-91: see G-02. A-95: see G-19.

## 3. Data

The real migration creates **74 tables**. The code uses **15** of them and asks for **13 others that were never created**
(quotes, rental reservations, coupons, approvals, maintenance, returns, events, notifications and more). So booking,
quoting and approving could not have worked, whatever the screens showed.

"Group" is the record group in `architecture.md` section 3. "Not listed" means a feature covers it but section 3 does not
name it (see F-08).

| Old tables, planned or built                                                                                                           | Important fields                                            | New group and home                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `customers`, `customer_addresses`, `customer_preferences`                                                                              | contact, company, tier, consent, access notes               | People: 006, 014, 020                                                        |
| `customer_sessions`, `customer_auth_attempts`                                                                                          | device, place, failure                                      | Supabase Auth; sign-in log for R-348 not listed                              |
| `customer_activity_log`, `customer_behavior_analytics`, `customer_journey_analytics`                                                   | page views, steps                                           | R-435 as totals; no profile of single people without consent                 |
| `customer_tier_history`, `customer_pricing`                                                                                            | changes, agreed prices, valid dates                         | Money: 024                                                                   |
| `customer_wishlists`, `customer_reviews`                                                                                               | lists, alerts, moderation                                   | R-273, R-274; not listed                                                     |
| `loyalty_rewards`, `loyalty_transactions`                                                                                              | points, expiry, reversal                                    | Loyalty: 037                                                                 |
| `shopping_cart`                                                                                                                        | lines, dates, hold time                                     | Booking: 011; the hold is in `reservations`                                  |
| `rentals`, `rental_items`, `rental_extensions`, `rental_late_returns`                                                                  | number, dates, state, fees, waiver, condition               | Booking and Money: 011, 016, 020                                             |
| `rental_availability`, `equipment_availability`                                                                                        | free and reserved counts                                    | not stored: calculated by 008                                                |
| `orders`, `order_items`                                                                                                                | lines, delivery, tracking                                   | Equipment sales: 034, 035                                                    |
| `payments`, `payment_attempts`, `payment_methods`, `refunds`                                                                           | Stripe ids, state, reason, card end digits                  | Money: 012; cards stay at Stripe                                             |
| `stripe_webhooks`                                                                                                                      | event id, state                                             | 012 (`stripe_event_id`); not listed                                          |
| `subscriptions`, `subscription_items`                                                                                                  | plan, interval                                              | 050; not listed                                                              |
| `tax_rates`, `shipping_zones`, `shipping_rates`                                                                                        | rate per place                                              | settings, Stripe Tax, 035                                                    |
| `equipment`, `equipment_categories`, `product_attributes`, `equipment_attribute_values`                                                | rates, specifications, search text                          | Exists (001) and 004                                                         |
| `equipment_bundles`, `equipment_bundle_items`                                                                                          | parts, price                                                | Exists (001): kits                                                           |
| `equipment_manuals`, `equipment_warranties`, `equipment_insurance`, `equipment_depreciation`                                           | file, end date, cover, value                                | R-182; Upkeep: 021, 042                                                      |
| `equipment_maintenance`, `rental_maintenance_schedules`                                                                                | interval, due date, cost                                    | Upkeep: 021                                                                  |
| `inventory_transactions`, `restock_alerts`                                                                                             | reason, threshold                                           | Upkeep: 007, 043                                                             |
| `equipment_analytics`, `equipment_utilization_analytics`                                                                               | use, revenue                                                | calculated in 023                                                            |
| `services`                                                                                                                             | what is included, needs, area                               | Content: 003, 056                                                            |
| `leads`, `crm_notes`, `inquiry_types`                                                                                                  | source, budget, event, stage, lost reason                   | Sales: 005, 023; inquiry types not listed                                    |
| `appointments`                                                                                                                         | time, place, notes, result                                  | Contact: 025, 039                                                            |
| `quotes`                                                                                                                               | lines, version, expiry                                      | Sales: 013                                                                   |
| `email_templates`, `notification_queue`, `communication_logs`, `sms_logs`, `customer_notifications`, `notifications`                   | text, state, retry                                          | Contact: 015, 041                                                            |
| `email_sequences`, `lead_email_sequences`, `email_campaigns`, `campaigns`, `marketing_campaigns`, `content_calendar`                   | steps, audience, results                                    | 028, 032; not listed                                                         |
| `support_tickets`, `ticket_messages`                                                                                                   | type, internal note, first reply                            | Contact: 014, 020                                                            |
| `blog_posts`, `generated_content`                                                                                                      | text, state, prompt                                         | Content and AI: 026, 029                                                     |
| `media_files`, `media_thumbnails`, `media_collections`, `media_collection_items`, `image_variants`, `file_uploads`                     | rights, alt text, folder                                    | Content: 056, 026; sizes come from the image service; **check sum: no home** |
| `media_usage_analytics`                                                                                                                | views                                                       | R-474                                                                        |
| `shared_files`                                                                                                                         | link, end date, number of openings                          | short-lived links, R-438, R-479                                              |
| `portfolio_projects`, `project_media`, `project_timeline`, `testimonials`                                                              | client, venue, gear used, permission                        | Content: 003, 056; Projects: 022                                             |
| `social_media_assets`, `social_posts`, `social_engagement`, `social_sync_logs`                                                         | network id, state, figures                                  | 031; not listed                                                              |
| `seo_keywords`, `keyword_rankings`, `seo_audits`, `seo_performance_daily`, `backlink_opportunities`, `competitor_analysis`             | term, position, finding                                     | 046; not listed; **audit findings: no home**                                 |
| `ai_search_performance`, `ai_search_mentions`, `llmo_tracking`                                                                         | invented scores                                             | dropped on purpose; R-497                                                    |
| `embeddings`, `ai_prompt_templates`, `ai_operation_costs`, `ai_model_performance`, `ai_processing_queue`, `ai_operations`, `approvals` | prompt, cost, state                                         | AI: 027                                                                      |
| `analytics_daily`, `business_metrics_realtime`, `content_analytics`                                                                    | daily totals                                                | calculated; add stored totals only when a report is slow                     |
| `admin_users`                                                                                                                          | role, second factor, salary, emergency contact, performance | Exists (001), 019; staff salary and rating do not belong here                |
| `admin_teams`, `admin_team_members`                                                                                                    | teams                                                       | dropped: one operator; roles in 019                                          |
| `admin_notifications`                                                                                                                  | alert, state                                                | Contact: 041                                                                 |
| `admin_audit_log`, `audit_log`, `audit_trail`                                                                                          | before, after, reason                                       | Exists (001)                                                                 |
| `automated_tasks`, `automated_task_executions`, `job_queue`                                                                            | timing, runs, errors                                        | **no group and no requirement**: G-01                                        |
| `system_health_checks`, `system_health_metrics`, `system_logs`                                                                         | state, response time                                        | logs in R-545; **state: G-03**                                               |
| `automation_rules`, `workflow_states`                                                                                                  | rule, run                                                   | R-512; not listed                                                            |
| `google_integrations`, `integrations`                                                                                                  | access keys                                                 | R-155, R-409; keys belong in the secret store, not in a normal table         |
| `system_settings`                                                                                                                      | key, value                                                  | Exists (001): business settings                                              |
| `purchase_orders`, `fulfillment_tasks`                                                                                                 | supplier, step                                              | 043, R-326; not listed                                                       |

**Without a home:** job runs and failed messages, health state, audit findings of the site, file check sums, several
stock places, gear hired from others, a company-voice setting, target figures, a confidential mark on an inquiry, an
"insurance required" mark and setup minutes on an item. Each has a gap below.

**Left out on purpose:** scores nobody can measure (AI rankings, authority, emotion, authenticity), guesses about
competitors' revenue, staff salary and ratings, birthdays, card and bank details, own session tables, stored counters.

## 4. Gaps

Order: what can hurt the launch comes first.

| Gap  | What is weaker or missing                                          | Smallest fix                                                                                | Requirement | Home     |
| ---- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ----------- | -------- |
| G-01 | Timed jobs and message outbox have no requirement, so no test      | one jobs table, one outbox, one admin list with Retry                                       | R-548       | 015      |
| G-02 | Checks against Stripe and stock have no requirement                | one hourly and one nightly job that report                                                  | R-549       | 012, 018 |
| G-03 | The health page lives in the system it watches                     | a free outside monitor calls one address that fails when jobs are late                      | R-550       | 018      |
| G-04 | Morning summary promised, not required before launch               | one email from the Today figures, without AI                                                | R-551       | 016      |
| G-05 | One lost phone locks the only operator out                         | two code apps per admin and a tested way back                                               | R-552       | 006      |
| G-06 | Setup time is per category and text only                           | add "setup and strike minutes" to R-269; the delivery slot in 011 uses it                   | edit R-269  | 004, 011 |
| G-07 | No rule for a payment that is slow or arrives after the hold ended | state "awaiting payment", keep the hold while it runs, and recheck stock when money arrives | R-553       | 012      |
| G-08 | Insurance proof is optional and not tied to an item                | one mark per item or category and one check at hand-out                                     | R-555       | 010      |
| G-09 | A refused late or damage charge leads nowhere                      | send a payment link for the same amount                                                     | R-554       | 012      |
| G-10 | Approvals can wait for ever                                        | reminder and lapse time in settings                                                         | R-556       | 016      |
| G-11 | Gear from the supplier network, a confirmed offer, has no function | borrowed units with start, end, cost and owner, counted by the same engine                  | R-558       | 043      |
| G-12 | Confidential inquiries are readable by later staff                 | one mark on the inquiry type and one access rule                                            | R-559       | 019      |
| G-13 | R-281 lets people choose a pickup place, but stock has no place    | if there is only one place: say so and stop. Else a place per unit and pool                 | R-560       | 008      |
| G-14 | No site-wide check for broken links and missing titles             | a check in CI and a weekly run, results on the health page                                  | R-561       | 017      |
| G-15 | The same photo can be stored many times                            | compare the check sum at upload                                                             | R-562       | 026      |
| G-16 | Goals are not shown beside figures                                 | one optional target per figure in settings                                                  | R-563       | 023      |
| G-17 | Social messages do not become leads                                | a "Make lead" button on the message                                                         | R-564       | 031      |
| G-18 | No place for the owner's voice and forbidden claims                | one settings form that every AI job reads                                                   | R-565       | 027      |
| G-19 | Daily backup means up to a day of bookings can be lost             | state the limit; after a restore, rebuild paid bookings from Stripe                         | R-557       | 018      |

### Proposed requirements

In the register's format. None is approved yet; they need the owner's yes and a home in the backlog.

| ID    | Area      | Requirement                                                                                                                                                                                                                                                                                        | Old source or reason                              | When   | Related             | Owner input                             |
| ----- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ------ | ------------------- | --------------------------------------- |
| R-548 | nfr       | **Timed jobs and failed messages.** Every timed job and outgoing message is stored with its state, tries and last error, and can run twice without a second effect. After the last try it appears in admin with a Retry button and an alert.                                                       | `job_queue`, `automated_tasks`; operating-model 6 | Launch | R-186               | —                                       |
| R-549 | payments  | **Comparison checks.** An hourly job finds Stripe payments that were not recorded, fetches the event and sends it through the same checked handler. A nightly job compares stock with movements and bookings with reservations. It reports differences in plain words and never changes them.      | "automatic error recovery"; operating-model 2, 6  | Launch | R-094, R-428        | —                                       |
| R-550 | nfr       | **Health page and outside alarm.** Admin shows the state of payments, email, sign-in, jobs, backups and storage. A monitor outside the platform warns the operator when the site, the database or the job runner stops.                                                                            | `system_health_metrics`; operating-model 6        | Launch | R-241, R-242        | Who is warned, and how.                 |
| R-551 | admin     | **Daily summary.** Each morning the operator gets an email, without AI, with what goes out and comes back, what is late, unpaid, waiting for approval or failed, with links to each. It can be switched off.                                                                                       | 8:00 briefing; operating-model 5                  | Launch | R-142, R-434, R-517 | Time of day.                            |
| R-552 | auth      | **Way back for a locked-out admin.** An admin registers two authenticator apps before going live. A written, tested procedure restores access when both are lost, and its use is logged and announced to every admin.                                                                              | admin `backup_codes`                              | Launch | R-138               | A second trusted admin?                 |
| R-553 | payments  | **Slow and late payments.** A bank payment keeps the equipment while Stripe reports it as pending, up to an owner-set time. If money arrives after the hold has ended, the booking is confirmed only if the equipment is still free; otherwise staff are alerted to offer other dates or a refund. | S3.4.7; R-093 has no such rule                    | Launch | R-049, R-093, R-094 | Is bank payment offered close to a job? |
| R-554 | payments  | **Refused later charge.** If a late, damage or balance charge on a saved card is refused or needs the customer's confirmation, the customer gets a payment link for the same amount and reason, and staff see it as unpaid.                                                                        | saved card and retry rules                        | Launch | R-055, R-097, R-100 | —                                       |
| R-555 | rentals   | **Proof of insurance.** An item, category or value can require proof of insurance. The customer is told before paying and can upload it, staff check its dates, and hand-out is refused until it is accepted or an admin gives a reason.                                                           | `insurance_required`                              | Launch | R-061, R-148        | Which items, and the cover needed.      |
| R-556 | admin     | **Approvals that do not wait for ever.** Each waiting approval shows its age, reminds the operator and lapses safely at an owner-set time: gear is freed, money is released or returned, and the customer is told. Links in messages open the item after sign-in; a link alone never approves.     | 24-hour approval limit, mail buttons              | Launch | R-061, R-157, R-280 | Reminder and lapse times.               |
| R-557 | nfr       | **Limit of loss.** The runbook states how much data a restore may lose and how long it may take, and both are proven in the restore test. After a restore, payments since the backup are read from Stripe and listed for action.                                                                   | 30-minute recovery claim                          | Launch | R-240, R-473        | Accepted loss, and its cost (O13).      |
| R-558 | inventory | **Gear hired from others.** Staff can add units from a supplier to a quote or booking for set dates, with cost and return date. The availability engine counts them only for those dates, the quote shows the margin to staff, and the return to the supplier is reminded.                         | live site: supplier network; R-156                | 1.1    | R-156, R-314, R-413 | Do you hire gear from others?           |
| R-559 | leads     | **Confidential inquiries.** An inquiry type can be marked confidential. Only the owner role sees it, and alerts to others do not mention it.                                                                                                                                                       | confidential acquisition scenario                 | 1.1    | R-065, R-073, R-139 | —                                       |
| R-560 | rentals   | **Stock by place.** If the business keeps equipment in more than one place, each unit and pool has a place, availability is counted for the chosen pickup place, and moving gear takes a set time. With one place this stays hidden.                                                               | equipment `location`; needed by R-281             | Launch | R-149, R-281        | One place or several?                   |
| R-561 | seo       | **Site check.** Broken links, missing titles, descriptions and picture texts, and pages closed to search engines are found before release and once a week, and listed for the operator with a link to fix each.                                                                                    | `seo_audits`                                      | Launch | R-192, R-193, R-500 | —                                       |
| R-562 | media     | **Same file twice.** An upload that is identical to a stored file offers the stored one instead.                                                                                                                                                                                                   | `media_files` check sum                           | 1.1    | R-177               | —                                       |
| R-563 | analytics | **Goals.** The owner can set a target and period for a figure, such as qualified leads or touring inquiries. Reports show start, target and progress.                                                                                                                                              | brief, section 5                                  | 1.1    | R-219, R-217, R-023 | Which goals still count.                |
| R-564 | leads     | **Social messages become leads.** Staff turn a message or comment into a lead with one press, with its source, text and link.                                                                                                                                                                      | marketing spec, social engagement                 | Later  | R-091, R-493        | —                                       |
| R-565 | ai        | **Company voice.** One settings form holds tone, preferred words, words to avoid and claims that may not be made. Every AI job uses it, and a draft that breaks a forbidden claim is marked.                                                                                                       | brand voice rules in the content spec             | Later  | R-203, R-261, R-503 | Tone, and forbidden claims.             |

**Paid advertising** appears in the old tables only as "money spent". R-315 already accepts such figures. Nothing should
be built unless the owner advertises.

### Old ideas that are worse and should not return

- **"95% autonomous".** Quotes, refunds, posts and replies sent without a person, by a value limit up to thousands of
  dollars. One mistake costs more than the minutes saved.
- **Prices changed by AI, late fees charged by a trigger,** and a season surcharge for most of the year.
- **"Paid" set by the shop's own page**, and an amount sent by the browser. The old code did both.
- **Stored counters** for free, reserved and rented stock, a daily availability table, and daily totals with 90 columns.
- **An own card form** and own tables for cards, sessions, tax and shipping prices.
- **Access keys and second-factor secrets in normal tables.**
- **Random vectors when the AI service fails.** A wrong answer that looks right is worse than none.
- **Scores nobody can measure:** AI rankings, authority, authenticity, "LLMO" points.
- **Automatic outreach, likes and comments,** and guesses about competitors and customers.
- **Tables made ready for everything:** 100 fields per item, 80 preference settings, data split by month, 329 indexes for
  a small stock list. Add a field when a feature uses it.
- **GraphQL, MCP as the core, a second state library, memory queues on a serverless host.** The memory queue lost every
  message at the next start.
- **Teams, salaries and performance scores** in the admin table.
- **Status documents** that say "complete", and the "zero-defect factory" with formal proofs.

## 5. Faults in the new documents

Ranked by damage if built as written.

### Must be settled before 010, 011 and 012

- **F-01. At launch nobody is a "known customer".** `operating-model.md` 5 says ordinary bookings need no person, but every
  first-time renter needs approval (R-061). On the first day that is everyone, so each booking waits for the operator.
  _Fix:_ the owner decides what makes a customer known. Smallest: approval only above a value or for marked items, and a
  "known" mark set by hand for existing customers.
- **F-02. Approve first or pay first is not decided.** `core-flows.md` tells the visitor before paying, but no document says
  whether money is taken while the booking waits. A card hold lasts only days, and a refused booking after payment means a
  refund. _Fix:_ keep the gear, approve, then send the payment link. No refund and no expiring hold.
- **F-03. The booking states are not complete.** `architecture.md` 4 has no "awaiting payment", though
  `operating-model.md` 2 needs it; nothing for overdue, partly returned or return requested; and "disputed" belongs to the
  payment, not to the booking. _Fix:_ three separate facts: booking state, payment state (unpaid, pending, part paid, paid,
  refunded, disputed), and hand-out per line. "Overdue" is calculated, not stored.
- **F-04. A short hold and Stripe's page do not match.** A Checkout page stays open for at least 30 minutes unless closed
  early. With a shorter hold a customer can pay for gear that is already free again. The backlog closes the page when the
  hold ends, but the two can still cross. _Fix:_ close the page first, free the gear only after Stripe confirms, or use a
  hold longer than the page. R-553 covers the rest.
- **F-05. The hourly repair breaks a constitution rule.** Paid status may come only from the webhook (VI), but
  `operating-model.md` 2 lets a comparison job repair it. _Fix:_ the job fetches the Stripe event and hands it to the same
  handler (R-549). Say so in both documents.
- **F-06. "Prices are complete before the payment page" fails with Stripe Tax** if tax is worked out only on Stripe's page.
  _Fix:_ a fixed rate from settings at launch, or ask Stripe for the tax before the page opens.
- **F-07. Stock could be reduced twice.** R-322 blocks a sold unit for ever in `reservations`, and R-410 also books the sale
  as a movement. Also, 001 stores a typed `pool_quantity`, while `architecture.md` 3 says stock is never a typed number.
  _Fix:_ the block lasts only until the item leaves; then the movement counts and the block ends. From 007 on, only the
  movement function may change `pool_quantity`.

### Contradictions and omissions

- **F-08. Section 3 of `architecture.md` leaves out records that features need:** received Stripe events, outbox and job
  runs, waitlist, wishlist, reviews, surveys, inquiry types, suppliers and purchase orders, subscriptions, campaigns, social
  posts, keywords, rules, experiments, interface keys, sign-in log. "Projects" stands in two groups: call them case studies
  and jobs.
- **F-09. "Email check before paying"** (`architecture.md` 1) is not a step in `core-flows.md`. _Fix:_ drop it for guests.
  The confirmation email and the private booking link do the job, and a typing check on the address helps.
- **F-10. Two job runners.** The constitution asks for one sweep route, the other documents for Supabase Cron. A database
  timer cannot send email by itself. _Fix:_ one sentence: Supabase Cron calls one protected route, and hold expiry is also
  enforced in SQL.
- **F-11. The health page depends on what it watches.** If the database or timer stops, nothing warns. See R-550.
- **F-12. "Safe differences are repaired"** for stock and bookings hides the fault that caused them. _Fix:_ only missing
  Stripe events are replayed. All other differences are shown.
- **F-13. Rules for AI and for messages are mixed.** "A person approves anything sent" (`architecture.md` 7) stands against
  automatic reminders and follow-ups. _Fix:_ fixed templates go out by themselves; free AI text always waits.
- **F-14. Receipts: "nothing to build"** (`operating-model.md` 2), but R-096 wants them in the portal too. Stripe's receipt
  and our confirmation could also arrive as two similar mails. _Fix:_ one confirmation from us with Stripe's receipt link.
- **F-15. Email base:** `architecture.md` 8 says 005, the backlog says 033.
- **F-16. A shared payment for a sale and a rental** has no refund rule. _Fix:_ each refund names its lines, and a deposit
  is never used for a sale line.
- **F-17. Encrypted access codes (R-376)** have no plan for the key, and the audit log keeps full copies of rows, also after
  a customer is deleted. _Fix:_ delete codes after the job, and keep private columns out of the audit log.
- **F-18. The contact form is promised with three fields,** while R-065, R-066 and R-306 add types and branching questions.
  If only a phone number is given, no acknowledgement can be mailed. _Fix:_ keep the short form on Contact, the branching
  one under Get a quote, and show the reference on screen.
- **F-19. Quote step 4 shows package prices,** but 005 comes before 013, which builds packages. _Fix:_ say that until 013 a
  person replies.
- **F-20. No loss limit for backups.** "Backups run daily" can mean a lost day of bookings. See R-557.

### Needless complexity for one operator

- **Apple sign-in at launch.** A key to renew every six months, a yearly fee, and a sign-in that can stop. Google,
  Microsoft, password and email link already cover everyone. Suggest: later, or never. The owner chose it, so the owner
  decides.
- **Tools for teams before there is a team:** movable dashboard, team space, workload and training needs, own alerts per
  admin. They are in scope and cost little to postpone. Start them when a second person works in admin.
- **Stages G and H have no starting condition.** Forecasts, experiments and customers at risk need data. Suggest a number
  for each in the backlog, for example a year of bookings.
- **Some "Launch" requirements are comfort,** such as compare, full-screen cards and profile completion.
  `core-flows.md` 4 already puts them last inside a feature. Say also that launch does not wait for them.
- **Several approval lists.** Renters, high payments, fees, AI drafts and content each name their own queue. Build one
  list with one table and a type.

### What is right and should stay

One reservations table, one price function, Stripe's own page, facts with proof, server pages without a client store,
settings instead of code, and tests that try to book the last item at the same moment. These answer the worst faults
of the old platform directly.

## 6. Decisions only the owner can make

1. What makes a renter "known", and above which amount a booking waits (F-01).
2. Approve first, then pay: yes or no (F-02).
3. One storage place or several (R-560).
4. Is gear hired from other companies, and may it be offered online (R-558)?
5. Which items need proof of insurance, and how much cover (R-555).
6. How much data loss is acceptable, which sets the backup cost (R-557, O13).
7. A second trusted admin, or only two code apps (R-552).
8. Which claims are true: dealer status, certifications, reply time, service area, service level names, record rule.
9. Which goals still count: 25% more qualified leads, touring inquiries, listing on partner sites (R-563).
10. Apple sign-in at launch, later or never.
11. Which of R-548 to R-565 to accept.
