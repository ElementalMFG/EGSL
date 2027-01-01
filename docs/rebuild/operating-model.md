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

| Need                                    | Stripe feature                                                                | What we build                                                       |
| --------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Pay for a rental, in full or a deposit  | Checkout, Stripe's own payment page                                           | a button that sends the priced basket                               |
| Cards, Apple Pay, Google Pay            | included in Checkout, switched on in Stripe                                   | nothing                                                             |
| Save a card for damage and late charges | Checkout, with the customer's consent; a card hold only where the rental fits | the consent text and a record of it                                 |
| Pay the rest, or a custom quote         | Stripe invoice, or a Checkout link                                            | a "send" button in admin                                            |
| Customer changes a card, sees invoices  | Stripe's customer portal                                                      | a link                                                              |
| Refund, late or damage charge           | refunds and saved-card charges                                                | a button with amount and reason; a payment link if the card refuses |
| Receipts                                | Stripe's receipt page                                                         | its link in our one confirmation email and in the portal            |
| Cash, cheque, transfer                  | an invoice marked "paid outside"                                              | a button with the amount                                            |
| Sales tax                               | none at launch: a fixed rate, checked by the accountant                       | a setting                                                           |
| Buying equipment (stage F)              | the same Checkout                                                             | another type of line in the basket                                  |
| Fraud checks                            | Radar, included                                                               | nothing                                                             |

**How one payment runs**

1. The server prices the basket, holds the gear and opens Checkout for exactly that amount.
2. The customer pays on Stripe's page. It closes before the hold ends (`architecture.md` section 4).
3. One function reads the payment from Stripe and makes the booking match. Stripe's message, the return page and an
   hourly check all use it, so a lost or double message does no harm.
4. A payment that takes days stays "awaiting payment" and keeps its gear until Stripe confirms or refuses it.

Stripe is the only payment service (owner, 2026-12-31). One Stripe account, one receiving address, one table of received messages. No own card form, no wallet, no
payment code in the browser.

## 3. Sign-in

- **Customers:** Google, Apple, Microsoft, email and password, or an email link. All through Supabase Auth. The
  same verified email always leads to the same account.
- **Guests** can browse, ask for a quote and book without an account. The booking joins the account that later signs in
  with the same verified email.
- **Admins:** password plus authenticator code, set up on two devices, with a tested way back.
- **Apple** uses its own sign-in script, which needs no six-month key. 033 proves this first; if it fails, the redirect way
  with the key and a warning 30 days ahead is used. Microsoft's secret also expires and gets the same warning. Each
  provider needs a one-time setup under the owner's account.

## 4. Email and calendar

The app fits the tools the operator already has open (owner, 2026-12-31). Each is connected once, with steps to follow.

| Need                     | How                                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Messages to customers    | sent from the company's own address through Resend, from a part of the domain that leaves the normal mailbox alone             |
| Replies                  | go to the operator's normal inbox, whichever provider it is                                                                    |
| Bookings in the calendar | pickups, returns, deliveries and maintenance are written to Google Calendar; any other calendar can use a private feed address |
| Something stops working  | it is tried again, shown red in admin and reported once by email                                                               |

Our database stays the truth: a change made in the calendar changes no booking, and a broken connection loses none. Drive
folders, Meet links and Gmail conversations inside the app come after launch (039).

## 5. What the operator does alone, in admin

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

## 6. What runs by itself

| Automatic                                                                                          | Person needed  |
| -------------------------------------------------------------------------------------------------- | -------------- |
| availability, holds, expiry, turnaround time                                                       | no             |
| confirmations, reminders, overdue notices, quote follow-ups                                        | no             |
| booking an ordinary item                                                                           | no             |
| low-stock and maintenance alerts                                                                   | to act on them |
| invoices, receipts, balance reminders                                                              | no             |
| daily summary for the operator                                                                     | no             |
| restricted gear, orders above the set amount (first-time renters only if the owner switches it on) | approve        |
| fees, refunds, damage                                                                              | approve        |
| AI drafts: replies, descriptions, posts, quotes, scores                                            | approve        |

## 7. Self-repair

- **One job runner:** one `jobs` table. Supabase Cron calls one protected route every 5 minutes, which does what is due.
  Each job is safe to run twice.
- **Failed messages and syncs** are saved and tried again with growing pauses. After the last try they appear in
  admin with a Retry button, and the operator gets one email.
- **Checks:** hourly, payments are read again from Stripe. Nightly, stock is compared with its movements and bookings with
  reservations. Those differences are shown in plain words, not repaired, because a silent repair hides the fault.
- **A health page** shows green or red for payments, email, sign-in, jobs, backups and storage. Because it cannot report
  its own failure, a free outside service watches the site and the tick and sends its own mail.
- **If an outside service is down,** the site keeps working: the booking is saved and the rest follows later.
- **Updates:** library updates arrive as tested proposals; after launch, one round a month and security fixes at once, by a
  named person or agent session. Backups run daily with a copy outside Supabase, and restoring is tested. Up to a day of
  records can be lost; payments are then read back from Stripe (R-557).
- **AI for upkeep** may explain an error and suggest a fix. It never changes code, prices, bookings or data by
  itself.

"Self-managing" has a limit: legal texts, prices, unusual refunds, safety decisions and larger software changes
need a person. The aim is that they are rare and prepared.

## 8. AI, kept useful and small

Start with jobs that save the operator time: drafting replies and quotes, writing equipment descriptions and
picture texts, sorting inquiries, the daily summary, and answering "what do I need for 200 people outdoors?" from
the real catalog. One gateway, one spending limit, one approval list, one off switch. Forecasts and
machine learning wait until there is real booking history to learn from.

## 9. How development stays fast

- Each spec first asks: which ready-made part does this, and what is the smallest complete version?
- Related small requirements are built together, in one screen, not as separate projects.
- Independent parts are built at the same time by several agents. Tests and one independent review stay for each.
- The owner sees real screens early and answers questions in one list per stage.
- Documents are short: only what the next person needs.
