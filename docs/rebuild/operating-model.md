# Operating model: full function, simple build, run by one person

**Owner direction, 2026-12-31.** Everything in the plan is still built. This file decides how: the simplest reliable
way, with ready-made services where they are good, so that the business operator can run the whole platform
alone, without a developer. It guides every feature spec.

## 1. Rules of simplicity

1. Use what Stripe, Supabase, Next.js and shadcn/ui already do before writing our own.
2. One application, one database, one admin area. No extra servers, queues products or micro-services.
3. One way to do each thing: one booking engine, one pricing function, one message sender, one job runner.
4. Settings, not code: anything the operator may want to change is a field in admin with a safe default.
5. First the version that works from start to finish, then the refinements. No half-built screens.
6. A new library or service needs a clear gain. If a few lines do the job, write the few lines.
7. Simple never means unsafe: access rules, double-booking protection, payment checks and tests stay.

## 2. Payments with Stripe

Stripe does the hard parts. We build one page redirect, one message receiver and a few buttons.

| Need                                   | Stripe feature                                                                               | What we build                         |
| -------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------- |
| Pay for a rental, in full or a deposit | Checkout, Stripe's own payment page                                                          | a button that sends the priced basket |
| Cards, Apple Pay, Google Pay           | included in Checkout, switched on in Stripe                                                  | nothing                               |
| Save a card for later charges          | Checkout, with the customer's consent                                                        | the consent text and a record of it   |
| Pay the rest, or a custom quote        | Stripe invoice, or a Checkout link                                                           | a "send" button in admin              |
| Customer changes a card, sees invoices | Stripe's customer portal                                                                     | a link                                |
| Refund, late or damage charge          | refunds and saved-card charges                                                               | a button with amount and reason       |
| Receipts                               | Stripe's receipt emails                                                                      | nothing                               |
| Sales tax                              | Stripe Tax, if the owner's accountant wants it (it has a fee), else a fixed rate in settings | a setting                             |
| Buying equipment (stage F)             | the same Checkout                                                                            | another type of line in the basket    |
| Fraud checks                           | Radar, included                                                                              | nothing                               |

**How one payment runs**

1. The server prices the basket, creates the hold and opens Checkout for exactly that amount.
2. The customer pays on Stripe's page.
3. Stripe tells our server. The message is checked, stored once and marks the booking paid. A payment that
   takes days to clear stays "awaiting payment" until Stripe confirms it.
4. If a message is lost, an hourly comparison with Stripe finds the difference and repairs it.

One Stripe account, one receiving address, one table of received messages. No own card form, no wallet, no
payment code in the browser.

## 3. Sign-in

- **Customers:** Google, Apple, Microsoft, email and password, or an email link. All through Supabase Auth. The
  same verified email always leads to the same account.
- **Guests** can browse, ask for a quote and fill a basket without an account.
- **Admins:** password plus authenticator code.
- Apple's web sign-in key must be renewed every six months, or Apple sign-in stops. The system warns 30 days
  ahead and shows the steps. Google, Microsoft and Apple each need a one-time setup under the owner's account.

## 4. What the operator does alone, in admin

| Area             | Without a developer                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------- |
| Today            | see what goes out, comes back, is late, unpaid or waiting for approval, and act on it       |
| Equipment        | add, edit, photograph, price, retire; stock, units, kits; repair; import and export a sheet |
| Bookings         | create, change, move, cancel, check out and in by phone camera, charge, refund              |
| Quotes and leads | answer, build a quote, send it, turn it into a booking                                      |
| Customers        | see everything about a customer, message, approve, suspend                                  |
| Website          | edit page texts, photos, projects, services, questions, testimonials and policies           |
| Prices           | rates, weekly rule, deposits, fees, delivery, promotions                                    |
| Settings         | contact details, hours, alerts, message texts, team, connections                            |

**Change to the plan:** editing website content moves from stage E (026) to before launch, because without it
the operator would need a developer for every text. The blog, newsletter and campaign pages stay in 026.

Every screen has a plain explanation, safe defaults, an undo or a confirmation for anything serious, and works
on a phone.

## 5. What runs by itself

| Automatic                                                   | Person needed  |
| ----------------------------------------------------------- | -------------- |
| availability, holds, expiry, turnaround time                | no             |
| confirmations, reminders, overdue notices, quote follow-ups | no             |
| booking an ordinary item for a known customer               | no             |
| low-stock and maintenance alerts                            | to act on them |
| invoices, receipts, balance reminders                       | no             |
| daily summary for the operator                              | no             |
| first-time renters, restricted gear, large bookings         | approve        |
| fees, refunds, damage                                       | approve        |
| AI drafts: replies, descriptions, posts, quotes, scores     | approve        |

## 6. Self-repair

- **One job runner** in the database (Supabase Cron) starts every timed job. Each job is safe to run twice.
- **Failed messages and syncs** are saved and tried again with growing pauses. After the last try they appear in
  admin with a Retry button.
- **Nightly checks** compare payments with Stripe, stock with its movements, and bookings with reservations. Safe
  differences are repaired and logged. Others are shown to the operator in plain words.
- **A health page** shows green or red for payments, email, sign-in, jobs, backups and storage.
- **If an outside service is down,** the site keeps working: the booking is saved and the rest follows later.
- **Updates:** weekly library updates arrive as tested proposals. Backups run daily, and restoring is tested.
- **AI for upkeep** may explain an error and suggest a fix. It never changes code, prices, bookings or data by
  itself.

"Self-managing" has a limit: legal texts, prices, unusual refunds, safety decisions and larger software changes
need a person. The aim is that they are rare and prepared.

## 7. AI, kept useful and small

Start with jobs that save the operator time: drafting replies and quotes, writing equipment descriptions and
picture texts, sorting inquiries, the daily summary, and answering "what do I need for 200 people outdoors?" from
the real catalog. One gateway, one spending limit, one approval list, one off switch. Forecasts and
machine learning wait until there is real booking history to learn from.

## 8. How development stays fast

- Each spec first asks: which ready-made part does this, and what is the smallest complete version?
- Related small requirements are built together, in one screen, not as separate projects.
- Independent parts are built at the same time by several agents. Tests and one independent review stay for each.
- The owner sees real screens early and answers questions in one list per stage.
- Documents are short: only what the next person needs.
