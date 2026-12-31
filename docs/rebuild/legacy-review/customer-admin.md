# Blueprint: customer side, admin side and booking flows of the old app

Paths are relative to `/home/dylan/projects/EG Sound and Lighting/apps/web` unless they start with `docs/rebuild` (new project).
Shots: `../shots/` (given) and `tmp/n/*.png` (extra screens and tabs, taken at 1440). Equipment image sheets: `tmp/eq0.jpg`, `tmp/eq56.jpg`.

Labels: **WORKS** real code that fits the database; **MOCK** invented data or no effect; **BROKEN** real code that fails;
**HIDDEN** built but no page shows it. No old database was available, so "BROKEN" for data calls comes from reading code
against `supabase/migrations`. Items marked **[run]** were also seen in the running copy.

## 1. Read this first: six faults that explain most of the app

1. **Wrapped answers.** `lib/api/middleware.ts` `apiResponse()` returns `{success, data}`. Most screens read the top level
   (`data.orders`, `data.rentals`, `data.leads`...). So these stay empty or zero **even with a healthy database**:
   customer stats, orders, rentals, order tracker, rental detail, payment methods, availability calendar, basket check,
   sales pipeline, top customers, equipment status, active rentals, content library. Only `public/equipment-grid.tsx`
   reads `data.data`. The schedule has a second mismatch: the route sends `events`, the screen reads `schedule`.
2. **Missing tables.** No migration creates `rental_reservations`, `quotes`, `coupons`, `invoices`, `events`,
   `equipment_maintenance`, `inventory_adjustments`, `ai_operations`, `ai_approvals`, `approval_queue`, `audit_trail`,
   `notifications`, `order_tracking` or `equipment_returns`. The real tables are `rentals` and `rental_items`.
3. **Wrong columns.** Code uses `customers.user_id`, `full_name`, `name`, `company_name`, `status`; the table has `id` = login id,
   `first_name`, `last_name`, `company`, `account_status`. Equipment has `available_quantity` and `rental_price_daily`, not
   `quantity_available` and `daily_rate`.
4. **Buttons without a handler.** Many buttons only call `console.log`, `alert` or nothing.
5. **Fake data shown as real.** Orders and rentals fall back to 8 and 6 invented records when the list is empty **[run]**.
6. **Lost colours.** 584 class uses of `neon-cyan`; `tailwind.config.js` has no such colour and the served CSS has 0 matches **[run]**.
   Classes built at run time (`` `text-${color}` ``) are unreliable for the same reason. Several blue accents never showed.

There are 58 API route files and **no server actions**.

## 2. Look and motion to carry over

- Black page, soft coloured light in the corners, near-black cards (about #0a0a0a), 2 px half-transparent coloured border.
- Card recipe: icon in a tinted circle, big coloured number, small grey label, outline badge at top right.
- Colour carries meaning (type, status, urgency). Old set: green #00ff88, cyan-blue #06b6d4, purple #8b5cf6, orange #ff8500,
  pink #ff0080, yellow #ffff00 (`tailwind.config.js`). The owner chose these colours for the new
  app on 2026-12-31 (`../design-guide.md`).
- Motion: cards lift 5 px and scale 1.02 in 0.2 s; image zooms on hover; lists fade up in a stagger; bars grow to value;
  steps slide; tabs change colour per section. `lib/animation-presets.ts` holds page, card, button, stagger, modal, toast,
  scroll, audio-visualiser and light-effect presets; only `shared/AnimatedButton.tsx` uses them.
- Faults not to repeat: page title sits under the fixed header on every customer page and content touches the screen edge
  (`app/(customer)/layout.tsx`) **[run]**; no phone menu in the public header; admin sidebar takes half a phone screen; switches are
  black on black; quote button text is pale on green; AuthDebug box covers the corner.

## 3. Customer side

Shell: public header and footer. A purpose-built portal bar exists but is HIDDEN: `components/ui/customer-navigation.tsx`
(Dashboard, My Orders, My Rentals, Quotes, user menu, phone menu). Use it as the model.

| Screen                           | Purpose, layout and widgets                                                                                                                                                                                                                                                                                                                                                                       | State                                                                                                                                                                                    |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/customer`                      | Left two thirds: welcome card with tier badge, 6 stat cards (orders, active rentals, upcoming, spent, points, tier), tier benefits, active rentals, last 5 orders. Right third: quick actions (instant quote card, 8 link tiles, need-help card). Rental card: number, status, days left (green, yellow at 5, orange at 2, red overdue), items, delivery, total, deposit, View / Extend / Support | Stats stay 0 (fault 1). Rental, order, chat and call buttons dead                                                                                                                        |
| `/customer/orders`               | 4 stats; search; filter panel (type 5, status 8, payment 7, date range, sort 5) with count badge, removable chips, "N found"; cards with 3 badges, tracking, first 3 items "+N more", Details / Invoice / Track / Reorder; CSV export button                                                                                                                                                      | MOCK fallback **[run]**. Details always shows the same "John Doe" order. Other buttons log only                                                                                          |
| Order details dialog             | Badges, tracking timeline, items with rental dates, money summary, addresses, notes, invoice, reorder (`order-details-modal`, `order-tracker`)                                                                                                                                                                                                                                                    | MOCK                                                                                                                                                                                     |
| `/customer/rentals`              | Red overdue banner with number buttons; Total / Active / Overdue; filters (type 4, status 8, dates, sort 7, default "ending soonest"); cards with time bar, late fee, "Extended until", damage fee, deposit returned, Contract Pending; Details / Contract / Extend / Support; PDF export                                                                                                         | MOCK fallback. Deposit and contract hard-coded as done. The detail page cannot be reached from the list                                                                                  |
| `/customer/rentals/[id]`         | Booking number, status, **8-stage timeline** with times, "Current" badge and a hint per stage; equipment, period, delivery and price cards; return dialog (drop off or request pickup, notes, damage report); receipt; support; important notes                                                                                                                                                   | BROKEN (table, envelope). Best single design in the portal                                                                                                                               |
| `/customer/rentals/book-success` | Confirmation, what happens next, 3 tiles, countdown to details                                                                                                                                                                                                                                                                                                                                    | Never opened by the booking dialog. Drop the forced redirect                                                                                                                             |
| `/customer/quotes`               | 3 stats; tabs Active / Request / Past. Active card: type, **unread questions badge**, total and deposit, expiry bar ("Action required" at 3 days), dates, line items, Accept / Decline / Questions (n) / PDF. Request form: type, dates, needs, event details, budget band, contact, notes                                                                                                        | MOCK. Shows a stray "0"                                                                                                                                                                  |
| `/customer/invoices`             | Cards: number, status, date, amount, View, PDF                                                                                                                                                                                                                                                                                                                                                    | `/api/invoices` missing: always empty                                                                                                                                                    |
| `/customer/payment-methods`      | Card grid, default badge, set default, delete; history tab; help and security panels                                                                                                                                                                                                                                                                                                              | Stuck on "Loading..." **[run]**. History is HIDDEN in `payment-history.tsx` (4 stats, list, refunds). `payment-methods-list.tsx` has good "expired / expiring soon" badges               |
| `/customer/profile`              | 5 tabs: Info (with business type), Addresses (label, billing/shipping/both, default), Membership (progress to next tier, benefits, what unlocks next), Statistics, Settings (password, 2FA, 6 switches, digest, contact method, opt-ins, delete)                                                                                                                                                  | MOCK profile and addresses id. Statistics use `Math.random()`. 2FA only sets a flag. Password change compares `customers.password_hash`, which sign-up never fills, so it cannot succeed |
| `/customer/settings`             | Tabs: Notifications (email 5 + frequency, SMS 3, push 3, unsaved-changes bar), Security (strength meter), Privacy (4 switches, download data, correction), Danger Zone (3 ticks + email + phrase)                                                                                                                                                                                                 | MOCK, and duplicates Profile > Settings                                                                                                                                                  |
| `/customer/support`              | Urgent banner; tabs FAQ (search, 5 groups, 10 answers), Submit Ticket (7 types, 4 priorities, order/rental link, 5 files of 10 MB), My Tickets ("Waiting for You", unread); hours                                                                                                                                                                                                                 | MOCK, invented hotline and policy                                                                                                                                                        |

HIDDEN recommenders: `equipment-recommender.tsx` (free text + event facts -> package, reasons, match %, alternatives, delivery and
setup advice, Save for Later) and `equipment-recommendation-widget.tsx` (structured form, add-ons, "Add All to Cart").
`add-payment-method.tsx` and `checkout/payment-form.tsx` collect raw card numbers: never rebuild.

### Keep in spirit

Home with "what is happening now" first; days-left bar and overdue banner; the 8-stage timeline; quote card with expiry and questions;
filter chips; tier progress (if tiers stay); labelled addresses; return request by the customer; ticket linked to a booking;
unsaved-changes bar; print-ready receipt.

### Top-tier version

One bookings area (not orders and rentals apart); a portal bar and phone menu; honest empty states; every number from the database;
real PDF invoice, agreement and receipt; one settings page; quote questions as a real thread with email alerts;
"rent again" that rechecks dates and prices.

## 4. Admin side

Shell: `components/admin/admin-sidebar.tsx`, 9 links and "Back to Website"; no user name, no sign-out. The four list pages also wrap
`dashboard/dashboard-shell.tsx`, so they show **two sidebars**, with links to missing `/admin/dashboard`, `/admin/equipment`, `/admin/settings`.
`blocks/admin-sidebar.tsx` is an older copy, but it has the phone menu the live one lacks.

| Screen                                   | Widgets, tables, actions                                                                                                                                                                                     | State                                                                                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `/admin` AI Orchestrator                 | 4 KPIs with trends; 16 agents with last action; approval queue (bulk, priority, confidence); recommendations (impact, effort, value); live feed (30 s); next-48 h schedule                                   | KPIs, agents, recommendations MOCK. Queue and feed BROKEN. Approve changes the screen only                              |
| `/admin/business` Pipeline               | Count, total and **weighted value**, stage, probability, next action, last contact, email / call / Add Lead                                                                                                  | Empty; route asks for missing columns; buttons dead                                                                     |
| ... Customers, Equipment, Active Rentals | Top customers by tier; x of y available; 48 h pickups, deliveries, returns with place, phone, Send Reminder, Call, Calendar                                                                                  | Empty (faults 1 to 3). Two tabs only spin in the copy without a database                                                |
| `/admin/marketing`                       | 3 stats; Content list; Social (4 posts, reschedule); SEO and AI search; Performance                                                                                                                          | MOCK; Performance "coming soon"; the content dialog exists but Generate does not open it                                |
| `/admin/insights`                        | Written summary (wins, opportunities, predictions); 4 KPIs; Revenue (6 months, top items, source, tier); Marketing; Operations (use by category, rental length, maintenance, fulfilment times, satisfaction) | All hard-coded; Overview "coming soon"                                                                                  |
| `/admin/control`                         | Automation (8 rules, confidence level, hours saved); Assets (storage, sync); Integrations (8, health, API use, Sync Now); Settings (business facts, alerts, team, 4 roles)                                   | MOCK, nothing saved                                                                                                     |
| `/admin/customers`                       | Name, Email, Company, Tier, Status, Joined, View; search; 50 a page                                                                                                                                          | List loads, but **Name and Status are blank** and search errors (missing columns)                                       |
| `/admin/inventory`                       | 4 stats; SKU, Name, Category, Rate, a/total, Condition, Status, View; Add                                                                                                                                    | List WORKS. Add, View and paging links 404                                                                              |
| `/admin/orders`                          | 4 stats; Order, Customer, Type, Date, Total, Payment, Status, View                                                                                                                                           | BROKEN: the query asks for `customers.name`, which does not exist                                                       |
| `/admin/rentals`                         | 4 stats; Customer, Equipment (qty), Start, End, Duration, Total, Status, View                                                                                                                                | BROKEN (missing table)                                                                                                  |
| `/admin/ai-approvals` (no link)          | 4 stats; search and filters; tier, risk, value; detail with reasoning; approve or reject                                                                                                                     | BROKEN. Approving never carries out the work (`TODO` in the route). Label says reason optional; 10 letters are required |
| `/admin/ai-operations` (no link)         | 24 h / 7 d / 30 d; totals, success, speed, savings; tiers; top flows; search; CSV                                                                                                                            | BROKEN. "Savings" is a guess: 30 min and $50 per hour for each run                                                      |

**On all four list pages the search box and filters do nothing**: they are plain fields without a form or handler. They only work if the
address is edited by hand. Stats count only the current 50 rows.

HIDDEN admin parts (all in `components/admin`): `inventory-adjustment-dialog` (add/remove, 9 reasons, live new total);
`low-stock-alerts` (two severities, Restock); `maintenance-tracker` (upcoming, in progress, this month; 4 types, technician, cost);
`lead-qualification-dialog` (grade A to F, hot/warm/cold, chance, value, follow-up plan); `content-generation-dialog` (topic, audience,
SEO score, preview, publish); `ai-operations-dashboard`; `ai-performance-charts` (7 charts, 1/7/30/90 days, cost).

HIDDEN blocks (`components/blocks`):

- `equipment-booking-form`: event booking in 6 steps (Event, Client, Venue, Equipment, Services, Review). Only Event and Equipment have
  screens; four steps are blank; submit logs. Its fields are the best model for full event jobs: setup, event and strike dates and times,
  venue contact, power available, access notes, crew size, support hours, emergency contact, running total, save draft.
- `enhanced-data-table`: sort, category/status filters, choose columns, select rows, bulk edit, export, row menu. The right model for admin lists.
- `enhanced-dashboard`: shell with global search, alert bell, bookings table, quick actions, upcoming events.
- `enhanced-analytics`: KPI cards, revenue, use by category, recent activity, quick actions.
- `av-dashboard`, `audio-mixer-panel`, `lighting-control-panel`, `animated-showcase`: show pieces with random or fixed values.
- `neon-styling-guide`: colours, glows, gradients, text effects, usage rules. `hero-block`, `Hero3DScene`: hero; 3D switched off in code (`false &&`).
- Also unused: `agentic/agentic-badge` (+, Edit, Insights with fake results), `ai/AIDemo`, `shared/ProductTable` (sortable, stock badge),
  `ui/advanced-search` (chips, rating, sort), `ui/notification-system` (about 20 ready messages), `theme-customization.ts`.

### Keep in spirit

Five-area structure; the 48 h board with reminder and call; weighted pipeline; adjustment reasons with a live total; approval cards with
reason, risk and value; confidence levels per automation; use by category; plain-language summary; integration health.

### Top-tier version

Start on "Today" (out, back, late, to approve, unpaid), not on AI. One sidebar with user and sign-out, a phone menu, global search.
Tables with working URL filters, sort, saved views, bulk actions and totals over the whole result. Detail pages with a timeline.
Each number links to its rows. AI panels appear only when they run on real data.

## 5. Flows, step by step

| Flow             | Steps                                                                                                                                   | Where it stops                                                                                                                                                                                                                                                       |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Catalog          | `/equipment`: hero, left filters (search, availability, 8 categories, types, price slider 0 to 5000, 27 brands), cards                  | Filters work in the page but are not in the address. Stage items get the audio colour; many brands are not owned                                                                                                                                                     |
| Equipment detail | "Details" button                                                                                                                        | **No detail page.** It opens the booking dialog                                                                                                                                                                                                                      |
| Rent one item    | Dates (two months, 1 to 90 days) -> quantity, pickup or delivery, address, notes -> confirm -> done (`rental/rental-booking-modal.tsx`) | Sign-in is asked for only at the last step (401). Then wrong table and columns. If those were fixed, the dialog would still show an error **after** booking (envelope). Shown total ignores quantity; server total does not. No payment, deposit, tax or agreement   |
| Basket and buy   | "Book Now" -> drawer (Purchase and Rental groups, quantity, dates) -> 3 steps: Contact, Delivery, Payment -> success                    | Stops at step 1: `addItem` has no caller; "Book Now" logs to the console. An empty basket sends `/checkout` home                                                                                                                                                     |
| ... later steps  | Pickup place and 5 time slots, or delivery speed; Stripe card form; `/api/orders/create`                                                | Browser sets the amount. The order route trusts any payment id and marks the order **paid** without asking Stripe. A day after a page reload, dates come back as text and the date code breaks. Rental without dates costs $0                                        |
| Instant quote    | `/quote`: Event -> Requirements -> Contact -> 3 packages side by side, middle one recommended                                           | **If attendees or budget is left empty, or date or venue is empty, the last button does nothing and says nothing [run]**: 1 request with all fields, 0 without. "Select Package" only highlights; "Schedule Consultation" is dead. Prices come from an invented list |
| ... behind it    | Saves a lead and a quote                                                                                                                | Quote table missing. The guest lead is refused too: the route sends source `website_form`, the table allows only `website` and others; the error is ignored. **The enquiry is lost**                                                                                 |
| Customer quote   | Request -> staff answer -> accept                                                                                                       | MOCK at each step; no staff quote screen exists                                                                                                                                                                                                                      |
| Contact          | Form -> thank you                                                                                                                       | MOCK, nothing sent                                                                                                                                                                                                                                                   |
| Return           | Dialog -> status -> staff inspect                                                                                                       | BROKEN; it jumps straight to "returned" before anyone has seen the gear                                                                                                                                                                                              |
| Extension        | Extend button, `rental_extensions` table                                                                                                | Button dead                                                                                                                                                                                                                                                          |
| Stripe events    | 8 event types, signature check                                                                                                          | Only log lines                                                                                                                                                                                                                                                       |

Availability parts: `inventory/rental-calendar.tsx` shows units free per day in five heat colours; `rental/equipment-availability-calendar.tsx`
strikes out booked days and lists coming bookings. The first runs on two invented items, the second is not used. Both ideas are worth keeping.

### Prices: more than three schemes

- `stores/cart-store.ts`: retail, contractor 8, dealer 12, vip 15, platinum 20 %. `api/rentals/book`: 10, 20, 25, 30 %.
- `lib/pricing.ts`: Basic, Pro 5 % from $5,000, Premium 10 % from $25,000. The portal shows 10 and 20 %. `api/ai/quote`: pro 5, vip 10, enterprise 15 %.
- `lib/pricing.ts` also adds **+20 % in "busy" dates that cover May to October, mid-November to 5 January and Valentine's Day**, and 5 % off from 5 units.
- Tax 8.5 % in one place, 10 % in two routes, none in checkout. Weeks are rounded up, so 8 days cost two weeks. Day count differs by one between basket and dialog.
- Seed weekly price is exactly 3.5 x daily and sale price 20 x daily for all 98 items: made by formula, not owner prices.

## 6. API routes (58 files)

| Group     | Routes                                                                                                       | State                                                                                                                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth      | login, signup, signout, reset-password, update-password                                                      | WORKS. Sign-out answers JSON, so the admin form button shows raw text                                                                                                  |
| Equipment | list, create, one item (read, edit, retire)                                                                  | List WORKS; create and edit use missing columns                                                                                                                        |
| Customers | list, create, one, stats, addresses, payment methods, preferences; `me/*` password, 2FA, delete, preferences | Mostly BROKEN by columns. Delete has a good rule: blocked by open rentals or orders, 30-day grace, cancel; `metadata` column missing                                   |
| Orders    | list, create, one, `orders/create`                                                                           | List WORKS but is wrapped. Admins could mark an order delivered = paid                                                                                                 |
| Rentals   | list, book, check, customer, admin, one, return                                                              | BROKEN                                                                                                                                                                 |
| Money     | create-intent, coupons, Stripe webhook                                                                       | See section 5; `coupons` table missing                                                                                                                                 |
| Admin     | adjust, low-stock, maintenance x2, approvals x2, ai-operations x3                                            | BROKEN. Low stock asks for `minimum_stock_level`, not in the schema. Admin check uses `admin_users.id` = login id here but email elsewhere, so real admins may get 403 |
| AI        | quote, recommend x2, lead x2, content, approvals x2, approve, operations, history, initialize                | Need a Gemini key. Most log to missing tables. `initialize` is open to anyone                                                                                          |
| Other     | leads, blog, schedule, inventory/check, notifications/process-queue                                          | Leads, blog and schedule ask for missing columns or tables                                                                                                             |

Useful rule in inventory adjust: it refuses if the stock changed since the screen was opened (409).

## 7. AI features

13 flows in `lib/ai/flows`. Routes use four of them (quote, equipment recommendation, lead qualification, blog post).
Nine are never called: social posts, SEO, business summary, sales follow-up, customer insight, stock planning, maintenance, order fulfilment, rental logistics.
Worth keeping as specification: work order with tasks, parts and safety notes; packing list with accessories and checks; delivery, setup and
return checklists; follow-up triggers (quote sent, expiring, expired, no answer after 3 and 7 days); customer health; reasons for each suggestion.
Four trust tiers (`core/confidence-system.ts`): act alone, act and tell, ask first, staff only. Search over documents (`rag-system.ts`) is not wired in.
Random shelf and serial numbers are made up in the fulfilment flow. Nothing makes approved work happen.

## 8. Notifications

- 8 emails: order confirmed, quote, payment failed, reminder, rental confirmed, ready for pickup, return confirmed, welcome. About ten text messages, including delivery on the way and return today.
- Callers: only booking and return, and both fail earlier. There is no payment reminder schedule.
- Routes write to the `notification_queue` table; the timed job reads a different list in memory. Nothing links them.
- `vercel.json` runs the job every 5 minutes. Vercel cron sends GET, and GET here only returns counts; the work is in POST. So it would not process anything.
- `api/orders/[id]` and rentals insert columns (`title`, `message`, `data`) the table does not have.
- Live updates (`lib/supabase/realtime.ts`: stock, orders, rentals, leads, staff presence) are written and never used.

## 9. Inventory data and images

- `supabase/seed.sql`: **98 items**: audio 49, rigging 16, lighting 11, effects 9, video 5, staging 5, power 3. All have a price and a picture path; no file is missing.
- `public/images/equipment`: 102 files, 19 MB, 4 unused, 4 pairs identical. 14 are under 500 px.
- **All 98 have a picture, but none is shown to be EG's own photo, and by my own look about 28 show the wrong thing**, among them: `f10` a BMW,
  `f15` a fighter jet, `d6` and Global Truss 3.5 a Nikon camera, `f12` an IT advert, `d1` a video-size diagram, `m422` a boat radio, Sacred Plains stage a video game,
  Slick 4 W a game scene, 44' dome a printing table, Mics a text tile, truss segments company logos, truss ladders house ladders, horn extension a loudhailer,
  Behringer S32 a mixing desk, stages stock art. About 70 look right or close (makers' or shops' pictures; rights unknown).
- Missing pictures are replaced by an unrelated stock photo with "Preview Only".
- Text errors: "Panisonic", "extention". Audix D6/F10/F12/F15 etc. lack a maker, which caused the wrong search results. 56 of 98 items have no brand.
- Good parts to keep: whole product shown over its own blurred copy, category tint, hover zoom.

## 10. Code with no F-id or no row in the backlog

All 104 F-ids and 250 R-ids appear in `docs/rebuild/backlog.md`; the gaps are things the inventory never numbered, or numbered too broadly.

| Item                                                                                                                    | Evidence                                              | Proposed home                                                   |
| ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------- |
| 1. **Visitor instant quote** (F-24 became a staff-only builder)                                                         | `customer/instant-quote-widget.tsx`                   | 005 or 013, rule-based from real stock and prices, no AI needed |
| 2. Event booking form                                                                                                   | `blocks/equipment-booking-form.tsx`; no F-id          | 005 or 013                                                      |
| 3. Quote questions thread, unread badge                                                                                 | `customer/active-quotes.tsx`; only in a register note | 013, 014                                                        |
| 4. Ticket conversation, "waiting for you", attachments                                                                  | `customer/ticket-history.tsx`                         | 020                                                             |
| 5. Customer starts a return, asks for pickup, reports damage                                                            | F-21 went to staff check-in (016)                     | 014                                                             |
| 6. Rent again                                                                                                           | order and rental cards; note only                     | 014                                                             |
| 7. Customer export, printable receipt, agreement download                                                               | orders, rentals, detail page                          | 014                                                             |
| 8. Units-free heat calendar for customers                                                                               | F-19 is mapped only to "badge" and "engine"           | 004 with 008                                                    |
| 9. Pickup time slots and several pickup places                                                                          | `checkout/shipping-form.tsx`                          | 011                                                             |
| 10. Packages compared side by side; quote saved; consultation button                                                    | quote results                                         | 013, 025                                                        |
| 11. Rental types: long term, try before you buy                                                                         | rental filter and `rentals.rental_type`               | Owner decision; only subscriptions are parked                   |
| 12. Sale price beside rental price                                                                                      | `equipment.sale_price`, cart                          | 004 ("ask to buy")                                              |
| 13. Sort, choose columns, bulk edit, saved filters                                                                      | `blocks/enhanced-data-table.tsx`; no F-id             | 007, 016                                                        |
| 14. Global admin search, alert bell, quick actions                                                                      | `blocks/enhanced-dashboard.tsx`; no F-id              | 016                                                             |
| 15. 48 h board with send reminder and call                                                                              | `admin/active-rentals.tsx`                            | 016 (state it)                                                  |
| 16. Packing list, delivery and return checklists                                                                        | fulfilment and logistics flows; only 030 (AI)         | 016, 022, without AI                                            |
| 17. Work order: tasks, parts, technician, cost                                                                          | maintenance flow and tracker                          | 021 (state it)                                                  |
| 18. Portal navigation bar                                                                                               | `ui/customer-navigation.tsx`; no F-id                 | 014                                                             |
| 19. Digest frequency, contact method, admin alert settings                                                              | settings screens; register gives notes only           | 020, 016                                                        |
| 20. Account deletion rules: blocks, 30-day grace, cancel                                                                | `me/delete`                                           | 020 (state it)                                                  |
| 21. Tier progress and "what unlocks next"; account statistics                                                           | tier display, statistics                              | 014, 024                                                        |
| 22. Maintenance, fulfilment time and satisfaction figures                                                               | operations analytics                                  | 023                                                             |
| 23. Storage use, health and API use per integration                                                                     | control tabs                                          | 019                                                             |
| 24. Style guide page, motion presets, toast messages, `ProductTable`, advanced search, agentic badge, animated showcase | no F-id                                               | 002, 004, 029; showcase to Parked                               |
| 25. Follow-up triggers for quotes                                                                                       | sales follow-up flow; AI only (028)                   | 013 or 015, simple timed emails                                 |

Parked rows to put in front of the owner again, because the standing demand is "nothing left out": sales basket, 3D hero, wishlist and reviews,
loyalty points, live chat, push messages, busy-season pricing, mixer / lighting / AV panels, automation rules.

## 11. Corrections to `docs/rebuild/legacy-app-inventory.md`

| Notes say                                        | Found                                                                                                                       |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Checkout has 4 steps                             | 3: Contact, Delivery, Payment                                                                                               |
| Admin lists "work" (F-62, F-68)                  | Orders query fails; customer Name and Status blank; search and filters dead on all four                                     |
| `/api/orders` is admin-only, 403 for customers   | It returns the customer's own orders; the screen loses them (envelope)                                                      |
| Low-stock API is real                            | It asks for a missing column                                                                                                |
| `/quote` creates a lead for guests; F-73 partial | The database refuses the row; nothing is kept                                                                               |
| Quote is "partial, shown"                        | Only if the two optional numbers are filled                                                                                 |
| Three price schemes                              | At least five sets of percentages, plus seasonal +20 %                                                                      |
| 102 product images                               | 98 used, about 28 wrong subject                                                                                             |
| Success page is part of booking                  | The dialog goes to `/customer/rentals`                                                                                      |
| Cron configured                                  | It calls GET, which does no work                                                                                            |
| (absent)                                         | Wrapped answers; missing cyan; order marked paid without checking Stripe; double sidebar; title under header; no phone menu |

## 12. Limits of this review

- No database was used, so data faults are from code and migrations. AI, email, text and Stripe calls were not made.
- "Wrong picture" is my visual judgement of thumbnails; the owner should confirm item by item.
- The quote results screen was seen with test data put in place of the server's answer.
- Public marketing pages were not in this brief.
