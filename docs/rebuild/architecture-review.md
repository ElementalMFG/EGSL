# Architecture review: the simplest system that is fully reliable

Checked 2026-12-31 against current official documents, two open-source rental systems and a throwaway Postgres 17.12 prototype. This is advice; nothing in it is approved. Interface technology is settled in `legacy-review/technology.md` and is not repeated.

## 1. Short answer

The base is right: one Next.js application, one Supabase database, hosted Stripe Checkout, own admin screens. Five things should change before 008, 012, 015 and 033 are specified.

| #   | Change                                                                                                   | Why                                                                                             | Rule in the way            |
| --- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------- |
| 1   | Book **quantities** for every item; choose the physical unit at hand-out                                 | the plan can show "free" and then refuse, deadlocks under load, and expired holds still block   | Constitution IV            |
| 2   | One function that reads the truth from Stripe, used by the webhook, the return page and the hourly check | duplicates, wrong order and lost messages all become harmless                                   | Constitution VI            |
| 3   | One job table and one 5-minute tick, watched **from outside**                                            | a stopped scheduler cannot report itself                                                        | Constitution VII (wording) |
| 4   | Apple sign-in through Apple's own script instead of the redirect flow                                    | the six-month key, its warning and the twice-yearly risk disappear                              | none                       |
| 5   | Damage cover by saved card; a card hold only for short rentals                                           | normal holds last about 5 to 7 days, and long holds need special pricing and exclude some cards | none                       |

| Area             | Verdict                               |
| ---------------- | ------------------------------------- |
| 1 Booking engine | **Change** the method, keep the table |
| 2 Payments       | **Simplify**                          |
| 3 Sign-in        | **Simplify** (Apple), otherwise keep  |
| 4 Jobs           | **Simplify**, add outside watching    |
| 5 Content        | **Keep**, one generated form          |
| 6 Admin          | **Keep** own screens                  |
| 7 Hosting        | **Keep** Vercel Pro and Supabase Pro  |
| 8 Expertise      | **Add** four short outside checks     |

## 2. Booking engine: change

**Planned.** Single units: each booking takes a named unit, protected by an exclusion constraint. Pooled items: a locked row and "a summed quantity check". Two methods in one table.

**Better.** One method for both. A reservation line is item, quantity, period and state. A database trigger locks the item rows in a fixed order and refuses the change if the **highest simultaneous use** would exceed the stock. A single unit is simply an item with stock 1, 2 or 3. The serial number is chosen when the gear is scanned out, and there the exclusion constraint stays, on the unit assignment.

### Measurements

Container without network, 64 simultaneous connections, 20 items in heavy demand, 3 items per booking, 8 seconds each. The machine was shared, so compare the rows with each other and not with production.

| Method                                                  | Bookings tried per second | Deadlocks | Overbooked moments |
| ------------------------------------------------------- | ------------------------- | --------- | ------------------ |
| **One method, `FOR NO KEY UPDATE` lock**                | 508                       | **0**     | **0**              |
| Same, with the plan's `FOR UPDATE` lock after the write | 0.2                       | 83        | 0                  |
| Same, without a lock (control: the test must fail)      | 1,754                     | 0         | **96**             |
| Named units with exclusion constraint                   | 50                        | 105       | impossible         |
| Same, items in sorted order                             | 65                        | 143       | impossible         |
| Same, item rows locked first                            | 753                       | 0         | impossible         |

- **Last item:** 64 people at once, 100 rounds. Exactly one winner in all 100.
- **Named units refuse free gear.** Simulated 90-day seasons, 2,000 per case, rentals of 1 to 5 days. With 2 to 4 units, 0.6 to 0.7% of requests shown as free had no single unit free for the whole period at low demand, 1.9 to 3.3% at medium, 3.5 to 7.3% at high. Counting quantities never refused, and choosing units later in order of start **always worked** (0 failures).
- **Expired holds:** an exclusion constraint cannot look at the clock. An expired hold still blocked the unit until its row was removed. The counted method ignored it at once, and refused to revive it after someone else had booked.
- **"Summed" is wrong; use the peak.** Stock 10, 6 out on day 1 and 6 on day 3: four more for days 1 to 3 is possible (peak 10), but the sum says 16 and refuses.
- **Speed:** free counts for 100 items with 50,000 reservations took 9 ms for 3 days and 85 ms for 90 days.
- **Limits:** synthetic data, no Supabase API layer, no browser. Feature 008 must repeat these tests on its real functions, including the control without a lock.

The first run of the prototype reported false overbooking, because my peak function counted equal start times twice. The final check therefore uses a separate, plain calculation. 008 should do the same: never let the function test itself.

### Rules for the specification of 008

| Topic                | Rule                                                                                                                                                                                                                                   |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enforcement          | the check sits in a trigger on `reservations`, so every path passes it, also admin and repairs. Lowering stock below booked quantities is refused, with the affected bookings listed                                                   |
| Kits                 | expanded into items when booked; equal items are added together; all lines in one statement, so all or none                                                                                                                            |
| Holds                | the hold must outlive the payment page. Stripe's shortest page life is [30 minutes](https://docs.stripe.com/payments/checkout/abandoned-carts), so the hold lasts longer than that, and cancelling a hold closes the page first        |
| Slow bank payments   | up to [4 business days](https://docs.stripe.com/payments/ach-direct-debit). The hold becomes "awaiting payment" without expiry until Stripe answers. Offer it only when the rental starts late enough                                  |
| Payment after expiry | check again. If the gear is gone, refund and tell both sides                                                                                                                                                                           |
| Editing a booking    | change the same rows in one statement; the check looks at the final state. Tested: a move overlapping itself passed, a clash was refused and the old dates stayed. Price difference becomes a new payment or refund                    |
| Turnaround time      | widen **one** end only. Widening both doubles the gap between two rentals. Store the value used on the row                                                                                                                             |
| Repairs              | a reservation of quantity 1 with an open end                                                                                                                                                                                           |
| Days and clocks      | store instants, but build them from local date and time in the business zone, and count rental days from local dates. Tested: over the March change, "2 days" is 47 hours, and adding days to the instant moved a 9:00 return to 10:00 |

**Evidence from others.** [Louez](https://github.com/Synapsr/Louez/blob/main/docs/adr/0006-canonical-availability-semantics.md), an open-source rental system, had four copies of its availability rule that disagreed, sold bookings "that no unit could ever be assigned to", and now uses one rule, checked inside the write under row locks. [Shelf](https://github.com/Shelf-nu/shelf.nu) also lets people reserve a number of a model.

**Saves:** one of two booking methods, the retry logic for units, and the job that must delete expired holds in time. **Costs:** an amendment of principle IV and a unit choice at scan-out, which 016 plans anyway. 77 of the 94 inventory rows are already pooled.

**If the owner prefers the current rule:** keep named units, but lock the item rows first, delete expired holds inside the booking function, and calculate "free" per unit.

## 3. Payments: simplify

**Planned.** Checkout, invoices, customer portal, saved cards, webhook, hourly comparison. All correct and current. The pinned version `2026-12-16.endive` is the [latest stable one](https://docs.stripe.com/changelog).

**The simplest complete set**

1. **Customer pays now:** Checkout, for full payments, deposits and accepted quotes.
2. **Customer pays later:** a Stripe invoice for the balance. It brings a page, reminders and a PDF, for [0.4% per paid invoice](https://stripe.com/invoicing/pricing). Do not create invoices for payments already made in Checkout; the receipt is enough, and such invoices are [priced separately](https://docs.stripe.com/receipts).
3. **We charge later:** saved card with recorded consent, amount, reason and an admin press.
4. **Portal:** a link, for cards and invoices only.

**One function, `syncFromStripe(object)`.** It reads the object from Stripe and makes our record match, safely repeatable. Three callers: the webhook, the return page and the hourly check. [Stripe recommends](https://docs.stripe.com/checkout/fulfillment) the return page as well as the webhook, so a customer sees "confirmed" even when the message is late. Stripe does [not guarantee order](https://docs.stripe.com/webhooks) and may send twice; reading the current state makes both irrelevant.

| Purpose              | Events to receive                                                                                                                             |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout             | `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired` |
| Balance              | `invoice.paid`, `invoice.payment_failed`, `invoice.voided`                                                                                    |
| Later charges, holds | `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.amount_capturable_updated`, `payment_intent.canceled`            |
| Refunds, disputes    | `refund.created`, `refund.updated`, `refund.failed`, `charge.dispute.created`, `charge.dispute.closed`                                        |

`completed` does not mean paid: check `payment_status`. The short list in 012 does not name delayed payments that succeed later, or failed refunds.

**Lost messages.** Stripe retries for 3 days. The hourly check asks for [undelivered events](https://docs.stripe.com/events/manage-webhook-endpoints#process-undelivered-events) (kept 30 days) and for the state of every booking still waiting. Put the booking number in Stripe's metadata, so payments can be matched even after a database restore.

**Deposits: hold or charge?**

| Way                                 | Works for                                                                                                                                                     | Weakness                                                                                                                           |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Saved card and signed agreement** | every rental; **recommended default**                                                                                                                         | a later charge can be declined or disputed                                                                                         |
| Hold placed just before hand-out    | rentals back within about 4 days ([Visa: 4 days 18 hours](https://docs.stripe.com/payments/place-a-hold-on-a-payment-method) when we start it, others 7 days) | does not cover longer rentals                                                                                                      |
| Extended hold, up to 30 days        | [Visa and Mastercard](https://docs.stripe.com/payments/extended-authorization)                                                                                | needs special pricing or Stripe's agreement; Discover excludes equipment rental, American Express allows only lodging and vehicles |
| Charge and refund                   | high-value or first-time rentals                                                                                                                              | [Stripe keeps its fee](https://docs.stripe.com/refunds) on a refund                                                                |

**Two traps.** Checkout [no longer accepts](https://docs.stripe.com/changelog/endive/2026-09-30/remove-payment-method-types-checkout-sessions) `payment_method_types`; choose methods in the Stripe dashboard. Every request that creates money movement needs an idempotency key made from our own record.

**Rental features.** I found no Stripe availability or booking product. The new "car rental" fields are extra card data, not a calendar.

**Tax.** Stripe Tax costs [0.5% per transaction](https://stripe.com/tax/pricing) where registered, or from $90 a month with filing. With one state, a fixed rate in settings is enough if the accountant agrees.

**Saves:** separate handlers per event and most repair code. **Costs:** nothing but the rule change in VI.

## 4. Sign-in: simplify Apple, keep the rest

- **Joining accounts:** Supabase [links by equal email](https://supabase.com/docs/guides/auth/identities) and removes unconfirmed identities, which stops someone preparing an account under another person's address. Keep email confirmation on.
- **Microsoft:** switch on the [`xms_edov` claim](https://supabase.com/docs/guides/auth/social-login/auth-azure), so unverified company addresses cannot take over an account. Its secret also **expires** on a date chosen at setup; the plan warns only for Apple. Use the same reminder.
- **Apple:** the six-month key belongs to the redirect flow only. With [Sign in with Apple JS](https://supabase.com/docs/guides/auth/social-login/auth-apple) no such key is configured, and the customer's name arrives on the first sign-in. Not tried here; 033 should prove it first. The account still costs $99 a year.
- **Apple's hidden address** never equals the address of an earlier booking. Offer "add an earlier booking" with its number and a code sent to the booking's email.
- **Guests:** store the email on the booking. When someone signs in with the same **verified** email, one database function attaches the bookings. Never attach on an unverified one.
- **Email link:** send a six-digit code as well. Mail scanners [open links and use them up](https://supabase.com/docs/guides/auth/auth-email-templates).
- **Admin second factor:** I found no recovery codes for users of our own application. Register two authenticator apps on two devices, and write the reset steps in the runbook. Losing the only phone would lock out the only operator.
- **Pro plan needed** for [session time limits](https://supabase.com/docs/guides/auth/sessions). The built-in mail sends 2 messages an hour to team members only, so Resend must be connected before anyone else tests.

**Saves:** a job, a warning screen and a twice-yearly task. **Costs:** one extra script on the sign-in page, allowed in the security header.

## 5. Jobs, retries, self-repair: simplify

| Option                                                                                             | Good                                                                 | Missing                                                                                              |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| **[Supabase Cron](https://supabase.com/docs/guides/cron) and one job table**                       | nothing new to buy; the job is saved in the same step as the booking | calls to our server need `pg_net`, which keeps answers for 6 hours, so results must be written by us |
| [Supabase Queues](https://supabase.com/docs/guides/queues)                                         | durable                                                              | attempts, pauses, errors and a Retry button would still need our own table                           |
| [Vercel Schedules](https://vercel.com/docs/schedules) and [Queues](https://vercel.com/docs/queues) | history and time zones; every 15 minutes on the free plan            | both are beta; not in the same step as the booking                                                   |
| Vercel Workflows, Inngest                                                                          | long multi-step work                                                 | a second place to look; not needed before the AI stage                                               |

**Recommendation.** One table `jobs` (kind, unique key, payload, next try, attempts, last error, state), written in the same database step as the booking. Supabase Cron calls one protected route every 5 minutes. The route takes due jobs with `SKIP LOCKED`, does the work, and retries with growing pauses. Email uses the job key as Resend's [idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys), which is remembered for 24 hours. Urgent mail is also tried immediately. This joins the constitution's "one sweep route" with the operating model's "one job runner".

**How a failure reaches the operator**

1. A job fails for the last time: red on Today, with a Retry button, and one email.
2. The scheduler or site stops: an **outside** service notices the missing signal. Sentry's free plan includes [one scheduled-job monitor and one uptime monitor](https://sentry.io/pricing/), which is exactly enough.
3. Email itself fails: the outside service sends its own mail, not through Resend.
4. The daily summary arrives at a fixed time. No summary means: open the health page.

**Saves:** a queue product. **Costs:** nothing monthly.

## 6. Content editing: keep, but generate the form

| Option                                                      | Finding                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Own forms on one content table**                          | fits sign-in, access rules, audit and undo already planned                                                                                                                                                                                                                                            |
| [Payload 3.97](https://github.com/payloadcms/payload) (MIT) | the best ready-made editor and compatible with Next.js 16. But it has its own users, its own migrations through an ORM and a direct database connection; its option for a separate schema is [marked experimental](https://github.com/payloadcms/payload/blob/main/packages/db-postgres/src/types.ts) |
| [Keystatic](https://keystatic.com) (MIT)                    | saves to git, so each text change is a commit and a deployment, which only the owner may approve                                                                                                                                                                                                      |

Payload conflicts with principle II (one migration history, access rules on every table, no ORM). Here the rule is right: a second admin, login and history would cost more upkeep than about eight simple forms.

**Simplify:** describe each kind of content once as a Zod schema and let one form component draw itself from it. Versions are earlier rows; Undo copies one back. Publishing refreshes the page without a deployment.

## 7. Admin area: keep own screens

- [react-admin](https://github.com/marmelab/react-admin) (MIT, current) and Refine (last core release April 2026) speed up plain lists. They load data in the browser and bring their own data cache, against the server-first rule, and the valuable screens (Today, scan-out, calendar) would still be ours.
- **Louez** is the closest complete base: rentals, units, online shop, Next.js 16. But it uses MySQL and its own data layer, is AGPL-3.0 (a changed version offered online must publish its source), and is young (101 stars). Use it as a reference for cases and wording. Do not copy code.
- **Renting software:** Booqable starts at [$29 to $35 a month plus $19 to $24 for a website](https://booqable.com/pricing/). It is the cheapest way to be booking soon, but does not cover the approved scope, look or later stages. It is a fair emergency plan if time runs out.
- **Calendar:** first a read-only grid by item and day, with a date form for moving. Drag-and-drop comes after; it needs a keyboard version anyway.
- **Documents:** invoices and receipts from Stripe. Quote, packing list and certificate as print pages. Add the PDF library only if a quote must be attached to an email.

## 8. Hosting, backups, watching, updates

| Option                            | Per month | What it lacks                                                                                                                                                                          |
| --------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vercel Pro and Supabase Pro**   | **$45**   | restore to the minute; copies of files                                                                                                                                                 |
| Netlify Personal and Supabase Pro | $34       | Vercel's bot check and firewall; `proxy.ts` support not confirmed on the page I read; credits are limited                                                                              |
| Free Netlify and free Supabase    | $0        | Supabase [pauses after a quiet week](https://supabase.com/pricing), has no backups and 1 GB for files; Netlify stops at 300 credits, 15 per release. Fine for a demo, not for bookings |
| Own server                        | varies    | someone must patch and repair it. Not for one non-technical person                                                                                                                     |
| Vercel's free plan                | $0        | [not allowed](https://vercel.com/legal/terms) for a business                                                                                                                           |

Added at launch: Resend $0 (3,000 a month, **100 a day**, sign-in mail included), then $20. Sentry $0. Apple about $8. Stripe's fees come off each payment: 2.9% and $0.30 per domestic card. **Total: about $45 to $53 a month, $73 when email grows.**

- **Backups:** Supabase Pro keeps 7 daily copies, so up to a day can be lost, and [files are not included](https://supabase.com/docs/guides/platform/backups). Add one nightly encrypted copy of database and files to storage outside Supabase (Cloudflare R2: 10 GB free). Do not schedule it in the public repository: GitHub [switches such schedules off](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) after 60 quiet days. Restore to the minute costs $100 a month; with Stripe and the sent emails as a second record, start without it.
- **Releases:** switch off automatic production releases from `main` before the project is connected, as the constitution requires.
- **Updates:** after launch, one planned round a month and security fixes at once, each with tests and a rollback. The operator cannot judge a library update, so **a named person or an agent session must own this**. It is the largest gap in "run by one person".

## 9. Expertise before launch

| Area             | Outside check                                                                                              | What tests prove                                                                                               |
| ---------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Rental agreement | **Lawyer, required:** liability, damage charges on a saved card, cancellation, privacy, signature by click | version, time and address are recorded; no charge without acceptance                                           |
| Tax              | **Accountant, required:** rental, delivery, labor, waiver, deposits, exempt customers                      | the chosen rule is calculated to the cent                                                                      |
| Insurance        | **Insurer, required:** damage waiver wording, proof of insurance, domes and crew                           | restricted gear cannot be booked directly                                                                      |
| Security         | **One independent test, recommended:** access rules, admin, file links, sign-in joining                    | every table denies strangers; every action checks who asks                                                     |
| Payments         | short self-check with Stripe's go-live list; no specialist, because card data stays with Stripe            | double, late, lost and reordered messages; refunds; disputes                                                   |
| Accessibility    | **One session with a screen-reader user, recommended:** book, quote, sign in                               | axe, keyboard, contrast; tools [cannot find everything](https://www.w3.org/WAI/test-evaluate/tools/selecting/) |

## 10. Rules to amend (owner approves)

| Principle      | Today                                            | Proposed                                                                                                                        |
| -------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| IV             | units by exclusion, pools by "summed quantity"   | every item by locked **peak** quantity in a database trigger; exclusion constraint on assigned units; expired holds never count |
| VI             | paid state comes only from the webhook           | paid state comes only from Stripe itself: a verified message, or our server reading the object. Never from the browser          |
| VII            | secret key only in the webhook and admin actions | also in the job route                                                                                                           |
| Platform, jobs | "one sweep route"                                | one job table and one route, started by Supabase Cron and watched from outside                                                  |

## 11. The recommended system

One Next.js application on Vercel. One Supabase project for data, files, sign-in and the clock. One `reservations` table with one rule. One pricing function. One Stripe sync function. One `jobs` table with one tick. One generated content form. Stripe, Resend and Sentry are the only other services at launch.

**Not verified:** Apple's script flow in practice; `proxy.ts` on Netlify; Stripe's current card-security questionnaire for hosted Checkout; the prototype on Supabase's hosted hardware; Booqable and Louez beyond their own pages.

## 12. Where every finding went

Added on 2026-12-31, when the four reviews were merged into the plan. Sections 1 to 11 stay as written; where they
differ from the plan documents, the plan documents count.

**Conflicts between the reviews, and the choice made**

| Subject                       | The reviews said                                                                                        | Chosen                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Broken, lost or late gear     | the trigger refuses every overbooking, repairs too (section 2); mark C needs the fact recorded          | facts are always recorded and list the bookings they harm; only bookings, holds and lowering stock by choice are refused |
| Hold and payment page         | hold outlives the page (section 2); close the page when the hold ends (F-04, backlog)                   | both: page 30 minutes, hold 35, cancelling closes the page first                                                         |
| Lost payment message          | replay the event through the same handler (R-549, F-05); one function that reads the object (section 3) | the function; undelivered events only tell it what to read                                                               |
| Money after the hold          | refund (section 2); alert staff (R-553)                                                                 | confirm if still free, else staff offer dates or a refund, because an unusual refund needs a person                      |
| Slow bank payment             | hold up to a set time (R-553); hold until Stripe answers (section 2)                                    | until Stripe answers; the limit is on when it is offered                                                                 |
| Repairing differences         | safe ones are repaired (operating model); report only (F-12)                                            | only Stripe state is read again; stock and bookings are shown                                                            |
| Damage cover for long rentals | refundable charge (R-285, market 6); saved card (section 3)                                             | saved card and agreement; no refundable charge unless the owner asks                                                     |
| Apple sign-in                 | later or never (complexity list); at launch without the key (section 4)                                 | at launch, as the owner asked; the way with a key is the fallback                                                        |
| Quote PDF                     | PDF library (architecture); print page (section 7)                                                      | print page                                                                                                               |
| Cash and transfers            | move R-380 to 012 (map, market); it also holds credit terms                                             | recording is R-577 at launch; terms stay in R-380                                                                        |
| Borrowed gear                 | temporary stock (market); same engine, after launch (R-558)                                             | at launch: a borrowed quantity on one line, not counted against own stock                                                |
| Comfort functions             | launch does not wait for them (complexity list); all of A to D is finished (`master-plan.md` 4)         | the master plan counts; they come last inside a feature, and only an approved spec may let one follow                    |

**Marks A to J of `operations-map.md`**

| Mark | Went to     | Mark | Went to                                               |
| ---- | ----------- | ---- | ----------------------------------------------------- |
| A    | R-566 (016) | F    | R-570 (016)                                           |
| B    | R-558 (016) | G    | R-571 (019), after launch: not in a critical part     |
| C    | R-568 (016) | H    | R-572 (007)                                           |
| D    | R-569 (008) | I    | R-573 (022), after launch: comes with event jobs      |
| E    | R-567 (016) | J    | R-574 (021), after launch: blocked by hand until then |

**The 12 gaps of `market-review.md` section 4**

| Gap                       | Went to                      | Gap                         | Went to                     |
| ------------------------- | ---------------------------- | --------------------------- | --------------------------- |
| 1 Borrowed gear           | R-558                        | 7 Damage waiver terms       | R-051 extended; proof R-555 |
| 2 Accessories             | R-269 extended, home now 011 | 8 Return without a job      | R-148 extended              |
| 3 Quotes wanting the same | R-575                        | 9 QR labels                 | R-572                       |
| 4 Harm to next booking    | R-568                        | 10 Extending before launch  | R-057 extended              |
| 5 Changed quote           | R-576                        | 11 Power, weight and volume | R-300 extended              |
| 6 Deposit limits          | R-055 and R-285 rewritten    | 12 Cash, check and transfer | R-577                       |

Its checkpoint "buy or build before 008" is question 3 in `master-plan.md` section 8.

**The 18 proposals of `legacy-review/original-architecture.md`** keep their numbers.

| Launch                                                                                                                                                                    | Later                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| R-548 (015), R-549 (018), R-550 (018), R-551 (016), R-552 (006), R-553 (012), R-554 (012), R-555 (016), R-556 (016), R-557 (018), R-558 (016, moved forward), R-561 (017) | R-559 (019), R-560 (043; to 008 if there are several places), R-562 (026), R-563 (023), R-564 (031), R-565 (027) |

Its gap G-06 (setup minutes) is in R-269. Paid advertising: nothing is built, R-315 accepts the figures.

**The 20 faults**

| Fault | Result                                                                                                                            |
| ----- | --------------------------------------------------------------------------------------------------------------------------------- |
| F-01  | R-061: a setting, recommended off for first-time renters; owner question 2 and an amendment of VII                                |
| F-02  | R-061, `architecture.md` 4: approve first, then the payment link; owner question 2                                                |
| F-03  | `architecture.md` 4: three separate facts; "overdue" is calculated                                                                |
| F-04  | R-049, `architecture.md` 4: the page closes before the hold ends                                                                  |
| F-05  | R-094, R-549: one function; amendment of VI                                                                                       |
| F-06  | `architecture.md` 5, 009: fixed tax rate, no Stripe Tax at launch                                                                 |
| F-07  | R-322, R-410, `architecture.md` 3. The same fault was in R-410 for rentals: "out" and "in" no longer change stock                 |
| F-08  | `architecture.md` 3: records added; case studies and event jobs separated                                                         |
| F-09  | `architecture.md` 1: no email check before paying                                                                                 |
| F-10  | `architecture.md` 9, `operating-model.md` 6: one table, one tick, one route                                                       |
| F-11  | R-550                                                                                                                             |
| F-12  | R-549, `operating-model.md` 6                                                                                                     |
| F-13  | `architecture.md` 7: fixed templates go out, AI text waits                                                                        |
| F-14  | R-096, `operating-model.md` 2: one confirmation with Stripe's receipt link                                                        |
| F-15  | `architecture.md` 8: 033                                                                                                          |
| F-16  | R-098, `architecture.md` 5: each refund names its lines                                                                           |
| F-17  | R-376, `architecture.md` 9: codes deleted after the job, never in the audit log. Where the key is kept is decided in the 014 plan |
| F-18  | R-306, `core-flows.md` 1                                                                                                          |
| F-19  | `core-flows.md` 1: until 013 a person replies                                                                                     |
| F-20  | R-557; owner question 12                                                                                                          |

"Needless complexity" there: Apple and comfort, see the conflicts above; team tools stay in their features, and an admin
area appears only when it works (R-405); 048 and 049 got a starting condition in `backlog.md`; one approval list is R-556.

**The verdicts of this review**

| Verdict             | Went to                                                                                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Booking engine    | R-163, R-049, `architecture.md` 4, 008; amendment of IV waits for the owner                                                                                     |
| 2 Payments          | R-094, R-096, R-055, R-285, R-553, R-554, 012; amendment of VI waits                                                                                            |
| 3 Sign-in           | R-345 (Apple, Microsoft), R-116 (earlier bookings), R-552, 006 (link and code)                                                                                  |
| 4 Jobs              | R-548, R-550, 033 and 015; amendment of VII waits. It must also name the payment return page, which section 10 forgot                                           |
| 5 Content           | 056: one form drawn from a schema                                                                                                                               |
| 6 Admin             | 016: grid with date form first; print pages (`architecture.md` 8). No bought admin tool                                                                         |
| 7 Hosting           | stays question O13 before 018; copy outside Supabase R-240, R-473; monthly updates question 14                                                                  |
| 8 Expertise         | `master-plan.md` 4, proof 6: lawyer, accountant and insurer required; security test and screen-reader session recommended. Payments self-check: in the 018 spec |
| Limits of the tests | 008 repeats them on its real functions, with the control without a lock                                                                                         |
