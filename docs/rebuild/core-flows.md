# Core flows: what must work perfectly first

**Owner direction, 2026-12-31:** put what the business cannot do without first, keep it simple, and make each flow
easy, accurate and reliable, with as few clicks as possible. Every spec that touches one of these flows uses this
file, and its browser tests count the steps.

A **step** is one press or one screen. Typing in a field is not counted.

## 1. The flows

### Book a rental: at most 6 steps from the catalog to payment

1. The visitor sets the dates once, at the top of the catalog. Every item then shows "3 free" or "not free, next
   free on ..." and the price for those dates. Without dates, the catalog still shows everything.
2. **Add** on the card. The basket count changes; the visitor stays where they are.
3. **Basket:** items, dates, total. Quantities change in place.
4. **Pickup or delivery, and contact details,** on one screen, filled in for known customers. An account is not
   needed.
5. **Accept the agreement and pay,** which opens Stripe's page. The equipment is held meanwhile. If the order needs
   approval, the button says **Send for approval**; the gear is held, and the payment link follows the yes.
6. **Pay.** The confirmation shows what, when, where and what happens next, and arrives by email.

From an item page it is one step more. Booking again takes three: Book again, check, pay. Asking for more time takes
three from the return reminder: open, new date, send.

What can go wrong, and what the visitor sees:

| Situation                                     | Answer                                                                                                                      |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| an item is taken while they shop              | says which one, offers the next free dates or a similar item, and keeps the rest                                            |
| the payment fails or the page is closed       | the basket stays; the gear is held for 35 minutes and the way back is one press; after that it is checked again             |
| a bank payment takes days                     | "awaiting payment"; the gear stays held until Stripe answers                                                                |
| money arrives after the hold ended            | confirmed if the gear is still free; else told at once, with other dates or a refund                                        |
| the item needs a crew or is restricted        | the button says **Get a quote** and carries the items and dates along                                                       |
| the order needs approval (above a set amount) | "We confirm your booking by ..." before they send it; no money is taken until the yes (owner's choice, `architecture.md` 4) |
| dates change in the basket                    | availability and price are worked out again at once                                                                         |

### Contact: 2 steps

**Contact** is on every page. One short form: name, email or phone, message. Nothing else is required. Phone and
email can be pressed directly. The screen shows a reference and when to expect a reply, also by email if one was given;
staff get an alert. Questions that branch belong to **Get a quote**.

### Get a quote: at most 4 steps

1. **Get a quote**, from any page, item or basket. Chosen items and dates are already filled in.
2. **The event:** type, date, number of guests, place. "Not sure yet" is always an answer.
3. **What is needed:** picture tiles (sound, lighting, stage, video, dome, crew) and a free text.
4. **Contact details and send.** Where the owner's package rules cover it, up to three packages with prices appear
   at once; otherwise, and always until 013 is built, a person replies.

Nothing typed is ever lost: a mistake is shown beside its field, and the form survives a reload. The customer
accepts a quote and pays its deposit from the email in three steps.

### Find equipment: 1 to 2 steps

Search with typing mistakes allowed, type tiles, a few plain filters. Results change at once, and the page address
can be shared. "Nothing found" offers a quote instead of a dead end.

### The operator's day, in admin

| Task                                     | Steps from Today                                                   |
| ---------------------------------------- | ------------------------------------------------------------------ |
| hand out a booking                       | 3: open, scan or tick the items, confirm                           |
| take it back                             | 3: scan any unit, tick, confirm; plus photos if something is wrong |
| answer an inquiry                        | 2: open, reply                                                     |
| turn an inquiry into a quote and send it | 4                                                                  |
| approve a booking                        | 1                                                                  |
| enter a booking taken by phone           | 4                                                                  |
| refund or charge a fee                   | 3, with the amount and reason                                      |
| add an item with a photo and a price     | 3                                                                  |

## 2. Rules for every flow

- One main button per screen, in the same place, saying exactly what happens next.
- Ask only for what is needed now. Never ask twice.
- Everything works by thumb on a phone, by keyboard and with a screen reader.
- Prices are complete before the payment page. No surprise fees.
- Going back never loses anything. A double press never books or charges twice.
- Errors say what happened and what to do, in plain words.
- No dead ends: every empty or failed screen offers the next best action.

## 3. What makes it dependable

- Availability and prices come from one place, so the card, basket, payment and admin always agree.
- The database itself refuses a double booking, whatever the screens do.
- Paid state is read from Stripe itself, by one function, however the news arrives.
- Tests run many people booking the last item at the same moment, and thousands of random date and price cases.
- Each flow runs in the browser tests on phone and desktop in three browsers, including lost connections, closed
  pages, failed, slow and late payments and double presses.
- Someone who has never seen the site should finish a booking without help. The owner tries each flow before it is
  called ready.

## 4. Build order to launch

This order replaces the order inside stages A to D. Stages E to H are unchanged.

| Order | Features      | Then it is possible to                          |
| ----- | ------------- | ----------------------------------------------- |
| 1     | 002           | see the original look, with the home page       |
| 2     | 006 with 033  | sign in, as operator and customer               |
| 3     | 004           | browse, search and filter the equipment         |
| 4     | 007           | manage the equipment without a developer        |
| 5     | 008 with 009  | **see free dates and exact prices**             |
| 6     | 005           | **contact the company and ask for a quote**     |
| 7     | 010           | accept the agreement; hold back restricted gear |
| 8     | 011 with 012  | **book and pay**                                |
| 9     | 013           | **send quotes, instant quotes, accept online**  |
| 10    | 015           | get confirmations and reminders by itself       |
| 11    | 016           | hand out, take back, change, refund             |
| 12    | 003           | see every service, project and policy page      |
| 13    | 014           | manage own bookings as a customer               |
| 14    | 056, 017, 018 | edit the website, be found, launch safely       |

003 needs only 002, so it is built beside the others whenever there is room.

**Inside each feature** the parts these flows need are built and tested first. Extras such as compare, wishlist, full-screen
project cards, similar projects and profile progress come after them. They stay in scope but never hold up a core
flow.
