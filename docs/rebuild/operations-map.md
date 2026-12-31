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
| 4 Agree       | agreement, approval where needed, deposit or full payment | confirmation, invoice            | 010, 012, 013      |
| 5 Prepare     | pick list, packing, spare parts, transport, crew          | reminders, shortage warning      | 015, 016           |
| 6 Hand out    | scan, check, photos, signature                            | status, thank-you and care notes | 016                |
| 7 Event       | help on the day, faults, changes                          | urgent alert to the operator     | 015, 020           |
| 8 Take back   | scan, check, clean, repair, missing parts                 | receipt, deposit release         | 016                |
| 9 Settle      | balance, fees, refund                                     | balance invoice, reminders       | 012                |
| 10 Return     | thanks, review request, book again                        | one friendly email               | 014, 015, 040      |

## 3. The five ways of doing business

| Way                               | Starts with            | Special points                                           | Features        |
| --------------------------------- | ---------------------- | -------------------------------------------------------- | --------------- |
| Rent equipment (dry hire)         | catalog                | books itself; first-time and large rentals need approval | 004, 008 to 012 |
| Rent with crew or delivery        | catalog or quote       | transport, setup and strike times, crew, power on site   | 005, 013, 016   |
| Produce an event                  | quote                  | plan, crew, gear list, run sheet, staged payments        | 013, 022        |
| Domes, stages, art, installations | quote                  | site visit, design approval, permits, safety, warranty   | 013, 036        |
| Sell equipment                    | quote; cart in stage F | condition, ownership, delivery, returns                  | 013, 034, 035   |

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

| Situation                                | What the platform does                                                    | Covered by                  |
| ---------------------------------------- | ------------------------------------------------------------------------- | --------------------------- |
| two people want the last item            | first valid hold wins; the other gets the next dates or a similar item    | 008, 011                    |
| paid, but Stripe's message is lost       | the hourly comparison finds and repairs it                                | 012                         |
| customer changes dates or items          | new check and price, difference paid or refunded                          | 016 (staff), 020 (customer) |
| customer cancels                         | the policy sets the refund, the gear is free again                        | 012                         |
| gear comes back late and is booked next  | early warning, list of affected bookings, substitutes                     | 016, **new C**              |
| gear breaks before or at handover        | swap for a free unit in one step; else similar item or refund             | **new C**                   |
| gear fails during the event              | "I need help now" reaches the operator; swap or credit                    | 020                         |
| something is missing, dirty, damaged     | proposed fee with photos, operator decides                                | 016                         |
| card declined for the balance or a fee   | payment link, reminders, note on the customer                             | 012, 015                    |
| card dispute                             | evidence from agreement, photos and messages is collected                 | 012, 044                    |
| **not collected**                        | reminder, call, then the owner's rule: keep, charge part, release         | **new A**                   |
| **never returned**                       | rising reminders, case file with agreement and photos, blocked customer   | **new E**                   |
| **company does not own enough**          | borrow from a partner, with cost, return date and margin                  | **new B**                   |
| **closed days, holiday, illness**        | no pickups offered, customers told, automatic reply                       | **new D**                   |
| **bad weather or event called off**      | one press moves or cancels the job by the owner's rule and tells everyone | **new F**                   |
| **customer pays in cash or by transfer** | recorded in Stripe as paid outside, so figures stay complete              | R-380, **needed at launch** |
| same customer twice                      | accounts joined, history kept                                             | **new G**                   |
| suspicious booking                       | Stripe's fraud check, approval for new and large rentals                  | 010, 012                    |
| internet or a service is down            | bookings are kept, messages go out later, health page says so             | 015, 018                    |
| operator leaves or loses the phone       | second admin, recovery codes, remote sign-out                             | 006, 019                    |

## 6. New requirements this map found

They get their R-ids together with the results of the reviews now running.

| Mark | Requirement                                                                                                                                                                                            | Feature | Owner's rule needed               |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | --------------------------------- |
| A    | **Not collected.** A booking not picked up is marked after a set time, the customer is contacted, and the operator releases the gear and charges or refunds by rule.                                   | 016     | how long to wait, what is charged |
| B    | **Borrowed gear.** The operator adds gear from a partner to a quote or booking with supplier, cost, dates and state (asked, confirmed, received, returned). The customer sees only the item and price. | 013     | which partners, usual margin      |
| C    | **Swap and knock-on warning.** A unit can be swapped for another free one at any time before return. A late, broken or missing unit shows every later booking it endangers.                            | 016     | —                                 |
| D    | **Closed days.** The operator sets holidays and absences once; pickup times, reply promises and reminders follow.                                                                                      | 008     | opening hours                     |
| E    | **Not returned.** A rental far past its end becomes a case with rising reminders, collected evidence and a blocked account.                                                                            | 016     | when it becomes a case            |
| F    | **Event moved or called off.** A whole booking or job is moved or cancelled in one action, with new availability, money by rule and messages to everyone involved.                                     | 016     | postponement and weather rule     |
| G    | **Join customers.** Two records of one person or company are joined, with history, and this can be undone for 30 days.                                                                                 | 016     | —                                 |
| H    | **Labels.** The platform prints QR labels for units, cases and cables, one by one or as a sheet.                                                                                                       | 007     | label size                        |
| I    | **Crew hours.** Crew enter hours and expenses per job on a phone; they appear in the job's cost and as an export for pay.                                                                              | 022     | pay rules                         |
| J    | **Safety inspection dates.** Gear that needs regular inspection has a due date and proof, and cannot be booked past it.                                                                                | 021     | which gear, how often             |

R-380 (cash, check and transfer) moves from stage F to 012, because it can happen on the first day.

**Questions for the owner:** Is gear borrowed from partners often? Are cash or transfers accepted? Are there company
vehicles and a delivery area? Who helps on event days? Is there one pickup place? Which days is it closed? These
are asked in one list before the booking features are specified.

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
