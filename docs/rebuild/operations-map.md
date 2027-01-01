# Operations map: how the business runs on the platform

Written 2026-12-31. It follows the work, not the screens: who does what, in what order, what goes wrong, and which
feature handles it. Services come from the live site (`business-facts.md`). Company habits nobody has confirmed are
questions in section 6, not facts.

## 1. The people

| Person              | Wants                                                   | Mostly uses                          |
| ------------------- | ------------------------------------------------------- | ------------------------------------ |
| First-time visitor  | to know whether the company can help, and what it costs | home, services, quote, contact       |
| Renter              | the right gear, free on the date, booked quickly        | catalog, basket, email               |
| Event planner       | one answer for a whole event                            | quote, projects, portal              |
| Business or venue   | repeat orders, papers, invoices                         | portal, book again, invoices         |
| Dome or art client  | advice, design, a building project                      | structures page, quote, project page |
| Buyer of equipment  | condition, price, delivery                              | catalog, quote; cart from stage F    |
| Operator            | the whole business in one place, few interruptions      | Today, bookings, quotes, on a phone  |
| Warehouse and crew  | what to pack, where to be, what is missing              | pick lists, scan, job page           |
| Supplier or partner | clear requests for borrowed gear or help                | email                                |
| Accountant          | complete, exact figures                                 | exports, invoices, tax report        |

At first the operator may be several of these people at once, so no task may depend on a second person.

## 2. From first contact to repeat customer

| Step          | What happens                                              | Runs by itself                   | Feature            |
| ------------- | --------------------------------------------------------- | -------------------------------- | ------------------ |
| 1 Find        | search engine, social media, referral                     | page descriptions, site map      | 003, 017           |
| 2 Look        | gear with free dates and prices; projects; services       | availability, prices             | 003, 004, 008, 009 |
| 3 Ask or book | contact, quote or basket                                  | reference, alert, hold           | 005, 011           |
| 4 Agree       | agreement, approval where needed, deposit or full payment | confirmation with receipt        | 010, 012, 013      |
| 5 Prepare     | pick list, packing, spare parts, transport, crew          | reminders, shortage warning      | 015, 016           |
| 6 Hand out    | scan, check, photos, signature                            | status, thank-you and care notes | 016                |
| 7 Event       | help on the day, faults, changes                          | urgent alert to the operator     | 015, 020           |
| 8 Take back   | scan, check, clean, repair, missing parts                 | receipt, release of a card hold  | 016                |
| 9 Settle      | balance, fees, refund                                     | balance invoice, reminders       | 012                |
| 10 Return     | thanks, review request, book again                        | one friendly email               | 014, 015, 040      |

## 3. The five ways of doing business

| Way                               | Starts with            | Special points                                            | Features        |
| --------------------------------- | ---------------------- | --------------------------------------------------------- | --------------- |
| Rent equipment (dry hire)         | catalog                | books itself; orders above a set amount wait for approval | 004, 008 to 012 |
| Rent with crew or delivery        | catalog or quote       | transport, setup and strike times, crew, power on site    | 005, 013, 016   |
| Produce an event                  | quote                  | plan, crew, gear list, run sheet, staged payments         | 013, 022        |
| Domes, stages, art, installations | quote                  | site visit, design approval, permits, safety, warranty    | 013, 036        |
| Sell equipment                    | quote; cart in stage F | condition, ownership, delivery, returns                   | 013, 034, 035   |

All five use the same customers, calendar, stock, prices, payments and messages. That is what keeps it one simple
system: gear on an event job cannot be booked twice by a web customer.

## 4. The operator's rhythm

| When        | What                                                                                                |
| ----------- | --------------------------------------------------------------------------------------------------- |
| Morning     | one summary: out today, back today, late, unpaid, to approve, new inquiries, anything broken        |
| All day     | alerts only for what cannot wait; everything else waits on Today                                    |
| At handover | phone in one hand: open, scan, confirm; works with weak reception from stage F, on paper until then |
| Evening     | nothing to close or export; tomorrow's pick lists are ready                                         |
| Weekly      | unanswered quotes, repairs, gear that never goes out, next week's shortages                         |
| Monthly     | income, tax and deposit figures for the accountant, prices to review                                |
| Yearly      | stock count, insurance values, agreement and policy check                                           |

## 5. When things do not go to plan

| Situation                               | What the platform does                                                    | Covered by                  |
| --------------------------------------- | ------------------------------------------------------------------------- | --------------------------- |
| two people want the last item           | first valid hold wins; the other gets the next dates or a similar item    | 008, 011                    |
| paid, but Stripe's message is lost      | the return page or the hourly check reads the payment from Stripe         | 012 (R-094, R-549)          |
| paid after the hold ended               | confirmed if still free; else other dates or a refund                     | 012 (R-553)                 |
| customer changes dates or items         | new check and price, difference paid or refunded                          | 016 (staff), 020 (customer) |
| customer cancels                        | the policy sets the refund, the gear is free again                        | 012                         |
| gear comes back late and is booked next | early warning, list of affected bookings, substitutes                     | 016 (R-568)                 |
| gear breaks before or at handover       | swap for a free unit in one step; else similar item or refund             | 016 (R-568)                 |
| gear fails during the event             | "I need help now" reaches the operator; swap or credit                    | 020                         |
| something is missing, dirty, damaged    | proposed fee with photos, operator decides                                | 016                         |
| card declined for the balance or a fee  | payment link, reminders, note on the customer                             | 012 (R-554), 015            |
| card dispute                            | evidence from agreement, photos and messages is collected                 | 012, 044                    |
| not collected                           | reminder, call, then the owner's rule: keep, charge part, release         | 016 (R-566)                 |
| never returned                          | rising reminders, case file with agreement and photos, blocked customer   | 016 (R-567)                 |
| company does not own enough             | borrow from a partner, with cost, return date and margin                  | 008, 013, 016 (R-558)       |
| closed days, holiday, illness           | no pickups offered, customers told, automatic reply                       | 008 (R-569)                 |
| bad weather or event called off         | one press moves or cancels the job by the owner's rule and tells everyone | 016 (R-570)                 |
| customer pays in cash or by transfer    | recorded in Stripe as paid outside, so figures stay complete              | 012 (R-577)                 |
| same customer twice                     | same verified email joins by itself; other records by hand after launch   | 011, 019 (R-571)            |
| suspicious booking                      | Stripe's fraud check, approval above a set amount                         | 010, 012                    |
| internet or a service is down           | bookings are kept, messages go out later, health page says so             | 015, 018                    |
| operator leaves or loses the phone      | second authenticator app, tested way back, second admin                   | 006 (R-552)                 |

## 6. New requirements this map found

The wording is in `requirements-register.md`; the feature is in `backlog.md`.

| Mark | Requirement                                  | R-id  | Feature       | Launch | Owner's rule needed               |
| ---- | -------------------------------------------- | ----- | ------------- | ------ | --------------------------------- |
| A    | Not collected                                | R-566 | 016           | yes    | how long to wait, what is charged |
| B    | Borrowed gear, simplest form                 | R-558 | 008, 013, 016 | yes    | how often, from whom              |
| C    | Swap a unit; later bookings that are at risk | R-568 | 016           | yes    | —                                 |
| D    | Closed days                                  | R-569 | 008           | yes    | opening hours, closed days        |
| E    | Not returned                                 | R-567 | 016           | yes    | when it becomes a case            |
| F    | Event moved or called off                    | R-570 | 016           | yes    | postponement and weather rule     |
| G    | Join customers                               | R-571 | 019           | no     | —                                 |
| H    | Labels                                       | R-572 | 007           | yes    | label size                        |
| I    | Crew hours                                   | R-573 | 022           | no     | pay rules                         |
| J    | Safety inspection dates                      | R-574 | 021           | no     | which gear, how often             |

Recording cash, cheques and transfers is R-577 in 012, because it can happen on the first day. Terms and purchase orders
stay in R-380 (stage F).

The questions for the owner are in `master-plan.md` section 8, in one list.

## 7. What each person should feel

| Person   | Test before launch                                                                            |
| -------- | --------------------------------------------------------------------------------------------- |
| Visitor  | understands within ten seconds what the company offers and what to press                      |
| Renter   | books on a phone in one go, without help, and never wonders what happens next                 |
| Planner  | sends a full request in minutes, and nothing has to be asked twice                            |
| Operator | runs a full test week, from inquiry to returned gear, without a developer or a second program |
| Crew     | packs and hands out a job from a phone they have never used for this before                   |

These are tried with real people on real phones, not only by automatic tests. What they stumble over is fixed before
launch.
