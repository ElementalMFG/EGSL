# Master plan: the original EG app, rebuilt completely

**Approved by the owner, 2026-12-31**, with all recommendations, plus Microsoft sign-in and `operating-model.md`. The constitution stays the highest rule. After approval,
`backlog.md` and `requirements-register.md` take over the scope below, and this file keeps the reasons and order.

## 1. The aim, in the owner's direction

1. The old app is the model: its look, pages, parts, motion, features and flows are the baseline.
2. Everything the old project aimed for is in scope: pages, epics, stories, and ideas that were never finished.
3. It is rebuilt on current technology, works for real, and is better than the original.
4. The old neon colours lead. The home page has a subtle 3D sparkle, and no stage or light beams.

What is not carried over: the old code, invented facts and numbers, fake data shown as real, and raw card forms.

## 2. The document set

| Document                                      | Answers                                                                      |
| --------------------------------------------- | ---------------------------------------------------------------------------- |
| `master-plan.md`                              | what is built, in what order, what is still to decide                        |
| `design-guide.md`                             | how every screen looks, moves and behaves                                    |
| `architecture.md`                             | how the parts fit together, and on which technology                          |
| `operating-model.md`                          | how it stays simple, how payments work, and how one person runs it           |
| `core-flows.md`                               | the most important flows step by step, and the build order to launch         |
| `operations-map.md`                           | who uses the platform, the daily work, and what happens when things go wrong |
| `requirements-register.md`, `backlog.md`      | every requirement and the feature that delivers it                           |
| `legacy-review/public-design.md`              | the old public site, page by page                                            |
| `legacy-review/customer-admin.md`             | the old customer and admin sides, flows and faults                           |
| `legacy-review/epics-stories.md` (and `.csv`) | every old criterion and its verdict                                          |
| `legacy-review/scope-gaps.md` (and `.csv`)    | the 296 requirements that were missing, and where each one goes              |
| `legacy-review/technology.md`                 | technology compared, with sizes, licences and sources                        |
| `legacy-review/original-architecture.md`      | the old intended design matched to the new one; gaps and faults              |
| `market-review.md`, `architecture-review.md`  | other products; the design tested and measured, and where every finding went |
| `specs/NNN-name/`                             | per feature: spec, comparison with the old screens, plan, data, tasks, tests |

Feature specs are written one at a time, just before each feature is built, so that each uses what the previous
ones taught. Each spec reads its old criteria from the CSV files, not only from the register.

## 3. Scope in numbers

| Part                                                                     | Count   |
| ------------------------------------------------------------------------ | ------- |
| Requirements already in the register                                     | 250     |
| New requirements from the review                                         | 296     |
| From the operating model (R-547)                                         | 1       |
| From the design update (R-548 to R-577): 21 for launch, 9 for later      | 30      |
| **All requirements**                                                     | **577** |
| Features already planned (001 to 032)                                    | 32      |
| New features (033 to 056)                                                | 24      |
| Old criteria that were not fully covered, now each tied to a requirement | 1,205   |
| Unlisted functions found in the old code, now tied to a requirement      | 25      |

Of those 1,230 lines, 1,179 are planned, 46 are replaced by something better, and 5 are advised against (user-name
sign-in, security questions, steering AI training data, AI videos of customers, AI-written certification courses).
`scope-gaps.md` section 5 gives the reason for each; the owner decides.

The matching of old criteria to requirements is a careful reading, not a proof. The script proves only that no
line was dropped.

## 4. Build order

Each stage ends with something the owner can use and judge. A feature starts only when the ones it needs are merged.

| Stage                   | What the owner gets                                                                                                                                                    | Features, in order                                          |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| A. Look                 | The original design as working parts; home page approved beside the old one                                                                                            | 002 (corrected)                                             |
| B. Public site          | Every public page, catalog, search, compare, wishlist, inquiries, accounts                                                                                             | 003, 006, 033, 004, 005                                     |
| C. Renting              | Stock, availability, prices, agreement, basket, payment, instant quote, quotes                                                                                         | 007, 008, 009, 010, 011, 012, 013                           |
| D. Running the business | Customer portal, messages, admin operations, website editing, search visibility, launch checks                                                                         | 014, 015, 016, 056 (owner-edited website content), 017, 018 |
| **Launch**              |                                                                                                                                                                        |                                                             |
| E. Team and service     | Staff roles, self-service, upkeep, event projects, installs and domes, reports, tiers and promotions, appointments and SMS, owner-edited content, notification centre  | 019, 020, 021, 022, 036, 023, 024, 025, 026, 041            |
| F. Growth               | Equipment sales, shipping, loyalty, business accounts, reviews, Google Workspace, purchasing, asset accounts, finance reports, 3D dome and 360° tools, field app, help | 034, 035, 037, 038, 040, 039, 043, 042, 044, 052, 053, 054  |
| G. AI and marketing     | AI platform, sales help, content tools, operations help, social media, campaigns                                                                                       | 027, 028, 029, 030, 031, 032                                |
| H. Later                | Chat, market watch, generated media, predictions, experiments, recurring billing, international, partner interface                                                     | 045 to 051, 055                                             |

**Up to launch, `core-flows.md` section 4 sets the order:** finding equipment, free dates, booking, contact and quotes
come first (owner, 2026-12-31). A feature may move to an earlier stage when the owner asks. Each move into A to D delays the launch.

### What must be right at launch

The owner, 2026-12-31: the fundamental and critical parts come first, complete and ready for real use; optional
parts, such as AI video, wait. So:

- **Launch is stages A to D and nothing else.** Every part of them is finished, or it is not launched.
- **Stages E to H stay on the list.** No spec, table, package or screen is made for them before launch. After it, each
  one must show that real use needs it.
- **A launch feature gets smaller only by removing options,** never by leaving out error handling, access rules, tests,
  phone use or accessibility.

| Critical part      | Launch needs all of this                                                                                                              | Features           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| Stock and dates    | no double booking, also when many people book at once; accessories come along; warnings for late or broken gear                       | 007, 008, 016      |
| Booking            | dates, basket, exact price, agreement, approval where needed; gear stays held while a customer is paying                              | 009, 010, 011      |
| Money              | card payment, deposit, balance, refund, slow, late and refused payments, cash and transfers recorded; compared with Stripe every hour | 012                |
| Contact and quotes | short contact form, full request, quote accepted online, new acceptance after a change                                                | 005, 013           |
| Accounts           | easy sign-in, booking without an account, protected admin with a tested way back                                                      | 006, 033, 014      |
| Running it alone   | Today, scan out and in, damage and missing items, borrowed gear, closed days, website editing, daily summary                          | 016, 056           |
| Messages           | every message stored, retried and visible when it fails; replies reach the operator's inbox; bookings in the operator's calendar      | 015                |
| Safety net         | access rules on every table, backup restored in a test, outside alarm, health page, error reports, data export                        | 015, 018           |
| Public site        | the original look, true facts only, fast on phones, accessible, found by search engines, old addresses redirected                     | 002, 003, 004, 017 |

**Launch is decided by proof, not opinion:**

1. Every launch requirement has a passing test, and the backlog check finds none without a feature.
2. A full test week is run on phones: inquiry, quote, booking, payment, hand-out, late return, damage, refund.
3. People who have never seen the site complete the main flows within the step limits of `core-flows.md`.
4. Failures are caused on purpose: Stripe message lost, email down, job tick stopped, two people after the last item,
   backup restored.
5. No `TODO(owner)` is left on a public page.
6. Outside checks are done: lawyer for the agreement and privacy text, accountant for tax, insurer for waiver and proof
   of insurance. Recommended: one independent security test and one session with a screen-reader user.
7. The owner says yes.

**Moved forward, because a critical part needs it.** Found by `operations-map.md`, `market-review.md` and
`legacy-review/original-architecture.md`.

| Needed for launch                                             | R-ids                      | Feature            |
| ------------------------------------------------------------- | -------------------------- | ------------------ |
| cash, cheque and transfer recorded                            | R-577                      | 012                |
| borrowed gear on a quote or booking, simplest form            | R-558                      | 008, 013, 016      |
| accessories that are added and reserved with an item          | R-269                      | 004, 007, 008, 011 |
| hold gear for a quote; warning when two quotes want the same  | R-575                      | 013                |
| a changed quote needs a new acceptance                        | R-576                      | 013                |
| swap a unit; later bookings that a late or broken unit harms  | R-568                      | 016                |
| not collected, never returned, event moved or called off      | R-566, R-567, R-570        | 016                |
| closed days                                                   | R-569                      | 008                |
| bookings in the operator's own calendar, one direction        | R-225                      | 015                |
| printed QR labels, and return by scanning alone               | R-572, R-148               | 007, 016           |
| slow, late and refused payments                               | R-553, R-554               | 012                |
| approvals that remind and lapse; proof of insurance           | R-556, R-555               | 010, 016           |
| way back for a locked-out admin                               | R-552                      | 006                |
| timed jobs, checks, health page, outside alarm, daily summary | R-548, R-549, R-550, R-551 | 012, 015, 016, 018 |
| limit of loss; site check for broken links and missing titles | R-557, R-561               | 018, 017           |

Nothing set aside is deleted. Until stage F, equipment is sold and events are planned through quotes.

## 5. What happens to the work already done

| Work                                                                                         | Result                        |
| -------------------------------------------------------------------------------------------- | ----------------------------- |
| 001 database, access rules, settings, inventory import                                       | stays                         |
| 002 menus, phone menu, forms, tables, dialogs, error handling, settings, accessibility tests | stays; gets the original look |
| 002 blue colours, Orbitron, stage, beams, short-motion rule                                  | removed                       |
| 002 tests tied to the blue and the stage                                                     | rewritten for the neon theme  |
| 002 spec, tasks, ADR 0004                                                                    | corrected and approved again  |

## 6. How each feature is built

1. Compare: open the old screens and code, list everything, write `legacy-parity.md`.
2. Specify, clarify, independent review of the spec, then owner approval.
3. Plan and tasks, checked against the constitution.
4. Tests first, then build, then an independent review of each task.
5. Side-by-side pictures, old and new, at three sizes. The owner sees the first screen of each area early.
6. All checks, final review, pull request, merge.

## 7. Rule changes (approved, 2026-12-31)

| Rule                                   | Today                                          | Proposed                                                                                                                              |
| -------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Constitution IX, last point            | old code and documents are never a template    | "The legacy app is the model for pages, functions, flows, look and motion. Its code, invented facts and faults are not carried over." |
| Constitution, sign-in                  | customers use an email link or code only       | also email and password, Google and Apple (if question 2 is yes)                                                                      |
| Constitution V                         | cents                                          | unchanged; "smallest unit of the currency" is added only when 051 starts                                                              |
| ADR 0004 (design)                      | blue, Orbitron, CSS motion only                | replaced by `design-guide.md`                                                                                                         |
| Decision D5 (sales)                    | no sales cart                                  | equipment sales with a cart in 034 (if question 1 is yes)                                                                             |
| 002 spec: FR-007, 008, 011, 017 to 019 | blue, small accents, short motion, simple home | the original look, motion and home page                                                                                               |

`CLAUDE.md`, the backlog introduction and `docs/PLAN.md` change to match in the same pull request.

**Approved on 2027-01-01** with the spec of 006: the secret key may also be used, on the server, in the sign-in module, the job route and the
payment return page (constitution VII, version 4.0.0).

**Waiting for the owner's yes** (found by the design update; the constitution is unchanged until then)

| Rule             | Today                                                 | Proposed                                                                                          |
| ---------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Constitution IV  | units by exclusion, pooled items by a summed quantity | every item by locked peak quantity in a database trigger; exclusion only on assigned units        |
| Constitution VI  | paid state only from the webhook                      | paid state only from Stripe: a verified message, or our server reading it; never from the browser |
| Constitution VII | first-time renters always go to approval              | the owner's setting decides; restricted gear and orders above the set amount always wait          |
| Platform         | one sweep route                                       | one job table with one 5-minute tick, watched from outside                                        |

## 8. Questions for the owner

**Answered on 2026-12-31**

1. Equipment sales online, with cart and shipping: yes, in stage F.
2. Customer sign-in: password, Google, Apple and Microsoft, as well as an email link.
3. Build order: approved. Editing website content moves into stage D (see `operating-model.md` section 5).

**Open now, most important first**

| #   | Question                                                                                          | Recommendation                                                                     | Before        |
| --- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------- |
| 1   | Approve the rule changes of section 7 (constitution IV, VI, VII)?                                 | yes, all; the first was measured, the others remove failures                       | 008           |
| 2   | Which orders wait for approval, above which amount, and is money taken before or after the yes?   | restricted gear and large orders only; approve first, then the payment link        | 008, 010      |
| 3   | Keep building, or use Booqable for bookings? This is the last cheap moment (`market-review.md` 7) | keep building: one stock for rentals, events and domes                             | 008           |
| 4   | Accept R-548 to R-577, with 21 for launch and 9 later?                                            | yes                                                                                | 008           |
| 5   | Damage: is the saved card with a signed agreement enough, or also a card hold?                    | saved card for all; no hold at first; the lawyer checks the text                   | 010, 012      |
| 6   | Are cash, cheques, transfers and slow bank payments accepted?                                     | record the first three; bank payment only if pickup is at least 7 days away        | 012           |
| 7   | Is there one place for storage and pickup? Which hours and closed days?                           | plan for one place; several would move R-560 to 008                                | 008           |
| 8   | Is gear borrowed from partners often, and may it be offered online?                               | staff add it by hand; not offered online at launch                                 | 008, 013      |
| 9   | Rules for not collected, not returned, cancelled, moved and bad weather?                          | one short policy, written with the lawyer                                          | 010, 016      |
| 10  | Which items need proof of insurance, and how much cover?                                          | restricted and high-value gear; ask the insurer                                    | 010           |
| 11  | When does an unanswered approval lapse?                                                           | remind the same day, lapse after 24 hours                                          | 010, 016      |
| 12  | Is losing up to one day of records after a disaster acceptable?                                   | yes; Stripe and sent emails fill the gap; restore to the minute costs $100 a month | 018           |
| 13  | Is there a second trusted admin? Who gets the outside alarm, and when does the summary come?      | one second admin, besides two code apps; alarm to both                             | 006, 016, 018 |
| 14  | Who does the monthly updates after launch?                                                        | a planned agent session each month, with a named person who starts it              | 018           |
| 15  | Vehicles and delivery area, helpers on event days, label size, goals that still count?            | answer when the feature is specified                                               | 007, 011, 023 |

**Needed later, asked when the feature comes up**

| Before        | What                                                                                                     |
| ------------- | -------------------------------------------------------------------------------------------------------- |
| 003           | true facts for the number tiles and trust claims, photo rights, brand and dealer status, phone and email |
| 004           | corrected inventory list and own equipment photos (about 28 of the 98 old pictures look wrong)           |
| 008-009       | weekly price rule, part payment, late and cleaning fees, delivery prices, pickup times, turnaround       |
| 010           | rental agreement text, checked by a lawyer                                                               |
| 013           | what each instant-quote package contains, by event type and size                                         |
| 018           | hosting and its monthly cost                                                                             |
| 024, 037, 038 | customer tiers, promotions, loyalty rewards, credit for businesses                                       |
| 025, 035, 045 | paid services: SMS, shipping rates, call tracking                                                        |
| 052           | a 3D dome model and 360° photo sets, if they exist                                                       |

## 9. Main risks

| Risk                                             | Answer                                                                            |
| ------------------------------------------------ | --------------------------------------------------------------------------------- |
| The scope is very large                          | stages that each deliver something usable; launch does not wait for stages E to H |
| Look drifts from the original again              | side-by-side pictures, picture tests, owner sees screens early                    |
| Effects slow down phones                         | effects load after the text; speed budgets fail the build                         |
| Missing business rules stop a feature            | asked one stage ahead; unknown facts stay visible as `TODO(owner)`                |
| A summary loses detail, as the first backlog did | each feature reads its original criteria from the CSV files                       |
