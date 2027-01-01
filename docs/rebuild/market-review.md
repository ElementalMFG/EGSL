# Market review: rental and event software, and what we learn from it

Researched 2026-12-31. It compares the plan with products on sale today. Proposals here are not requirements until
the owner agrees and they get an R-id.

**How far to trust it.** Vendor pages describe what vendors claim; no product was tried and no account was made.
Claims marked **†** were read only as search extracts, because the page refused direct reading (Rentman's help
centre, Capterra, Software Advice, GetApp, G2, Home Depot). Review extracts often lack a date. Step counts are ours,
taken from written instructions. "Not found" means not found here, not "does not exist".

## 1. The products

| Product                    | Made for                    | Public price (read 2026-12-31)                                                                                                                       | Main point for us                                             |
| -------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Rentman                    | AV and event production     | [€39 a month plus €14 to €24 per product and planner; quoting €9, scanning €9; warehouse and crew users free](https://rentman.io/pricing)            | closest to our production, crew and warehouse side            |
| Current RMS                | AV and event rental         | [$84.50 first user, $52.50 each further user, a month](https://www.current-rms.com/pricing)                                                          | best documented stock, accessory and return rules             |
| Flex                       | larger AV companies         | [none published](https://www.flexrentalsolutions.com/pricing)                                                                                        | deep, but reviewed as slow and hard to learn†                 |
| Goodshuffle Pro            | party and event rental      | [Lite $39; Standard $99 a month, paid yearly; website link $79 more](https://pro.goodshuffle.com/pricing/)                                           | best quote, sign and pay in one place                         |
| Booqable                   | small rental shops, web     | [$29, $69 or $149 a month (the lower prices shown, probably paid yearly); website $19, scanning $9, delivery $9 more](https://booqable.com/pricing/) | closest to our self-service booking                           |
| EZRentOut                  | equipment and tools         | [$399 or $499 a month, paid yearly](https://ezo.io/ezrentout/pricing/)                                                                               | web shop and deposits, too costly here                        |
| HireHop                    | AV and event hire           | [free for one user, limited; $64 first user, $32 each further](https://www.hirehop.com/pricing)                                                      | cheapest full back office                                     |
| Point of Rental, Texada    | construction, large rental  | no usable price found                                                                                                                                | not a match in size                                           |
| Newer: TapGoods, Rentopian | party and event rental, web | TapGoods from $19†; not confirmed                                                                                                                    | same direction as Booqable; no clear new leader for AV found  |
| Consumer sites (section 2) | the public                  | —                                                                                                                                                    | Lensrentals, Turo, Home Depot, Sunbelt: extension, protection |

## 2. The flows that matter

### 2.1 Steps compared with `core-flows.md`

| Task                   | Ours     | Best found                                                                                                                                                                                                                                 | Verdict                                                    |
| ---------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Book and pay           | 6        | Booqable, about 6 before payment: [dates, product, add, cart, details, complete](https://help.booqable.com/en/articles/8420153-how-to-place-a-test-booking-on-your-rental-website); an account can be required                             | level; ours adds from the card and shows free counts there |
| Accept a quote and pay | 3        | Booqable: [one order page lists "sign", "pay" and "authorize" as tasks](https://help.booqable.com/en/articles/18972517-how-your-customers-view-sign-and-pay-on-the-order-page)                                                             | level; copy the task list                                  |
| Hand out               | 3        | Booqable, 3: [open, choose or scan, confirm](https://help.booqable.com/en/articles/3845244-the-booqable-order-workflow)                                                                                                                    | level                                                      |
| Take back              | 3        | Booqable, 3, with the deposit decision in the same screen; Rentman and Current RMS can [take back from several jobs at once](https://help.current-rms.com/en/articles/1129840-check-in-assets-across-opportunities-using-global-check-in)† | theirs is better when gear comes back mixed                |
| Extend a rental        | none set | Turo, at least 4: [Trips, Manage, Change, Dates](https://help.turo.com/en_us/how-to-extend-a-trip-guests-BypBE4eVc.md)                                                                                                                     | we should set a count: 3                                   |
| Inquiry to sent quote  | 4        | Goodshuffle: [a web wishlist arrives as a quote, with conflict alerts](https://pro.goodshuffle.com/features/website-integration/)                                                                                                          | same idea; our form should also arrive as a draft quote    |

Our step targets are good, but mostly equal to the best, not better. The gain must come from clearer information, one
connected system and gear rules that fit this company.

### 2.2 How they work

| Flow                         | What the good ones do                                                                                                                                                                                                                                                                                                                                                                       | Our plan                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Catalog with dates           | Booqable shows live stock for the dates. Goodshuffle's page promises [alerts to staff, not free dates to visitors](https://pro.goodshuffle.com/features/website-integration/)                                                                                                                                                                                                               | stronger: R-032, R-270, R-275                                     |
| Shortages                    | Current RMS shows them on the dashboard, in a daily email and in red, and [sub-renting is the main cure](https://help.current-rms.com/en/articles/660532-view-and-deal-with-shortages) (Sep 2026). Booqable uses [temporary stock with an end date](https://help.booqable.com/en/articles/3684264-how-to-set-up-product-shortages) (Aug 2026)                                               | **no borrowed gear in the register**                              |
| Turnaround                   | per product or category; Rentman [separates the time gear is blocked from the time that is charged](https://support.rentman.io/hc/en-us/articles/360017700339-What-are-planning-and-usage-periods)†                                                                                                                                                                                         | R-048, and `blocked_period` in the constitution do the same       |
| Kits and accessories         | Kits everywhere. Current RMS has [default, mandatory and optional accessories](https://help.current-rms.com/en/articles/1518555-what-s-the-difference-between-default-mandatory-and-optional-accessories) (Sep 2026) that join the job automatically                                                                                                                                        | kits R-163; accessories only "ask or warn" (R-269): **too thin**  |
| Quotes competing for gear    | Current RMS: an open quote [marks stock as "quoted for"; a reserved quote takes it](https://help.current-rms.com/en/articles/722470-how-do-the-stages-of-an-opportunity-impact-product-availability) (Aug 2026). Goodshuffle: [hollow sign for possible, filled for real conflicts](https://help.goodshuffle.com/en/articles/8395709-how-can-i-read-item-conflicts-on-a-project) (Jun 2026) | R-078 takes gear only at acceptance: **no warning before**        |
| Deposits                     | Booqable warns that a card hold [lasts 5 days on Visa and 7 on the others](https://help.booqable.com/en/articles/1539073-how-to-authorize-and-capture-credit-card-holds) (Jan 2026), and advises acting within 3 to 4                                                                                                                                                                       | R-285 is right in principle, needs exact limits (section 4)       |
| Damage waiver                | Home Depot and Sunbelt charge 15% of the rental†. Lensrentals [caps the renter's cost at 10% of replacement; theft needs the higher plan](https://www.lensrentals.com/lenscap)                                                                                                                                                                                                              | one optional line (R-051): **terms too thin**                     |
| Quote accepted online        | Rentman confirms the project and [reserves the gear on signature](https://support.rentman.io/hc/en-us/articles/360013587379-Project-Status)†. Current RMS shows when a quote was viewed and [lets links expire](https://www.current-rms.com/latest-features/online-quote-approval)†                                                                                                         | R-078 to R-080, R-303, R-304                                      |
| Scan out and back            | Current RMS records [OK, damaged and lost counts; what is not scanned stays out](https://help.current-rms.com/en/articles/385106-check-in-return-products) (Aug 2026)                                                                                                                                                                                                                       | R-147, R-148, R-287, R-288                                        |
| Late gear                    | Rentman: marking gear delayed [shows the later jobs it harms](https://support.rentman.io/hc/en-us/articles/17035832287506-Resolving-New-Equipment-Shortages-After-Project-Shifts)†. Turo states [its late charges in plain steps](https://help.turo.com/en_us/additional-usage-policy-or-guests-BkyC4Vx49.md) (Dec 2026)                                                                    | fees R-286; knock-on warning is mark C in `operations-map.md`     |
| Crew and transport           | Rentman: freelancers [accept jobs in a free app; clashes are shown](https://rentman.io/products/crew-scheduling-software)†; totals for [weight, volume and power](https://support.rentman.io/hc/en-us/articles/24621478894354-Can-I-view-the-total-equipment-weight-and-volume-for-an-equipment-group-or-a-sub-project)†                                                                    | R-442, R-465 after launch; **no power or weight total per quote** |
| Customers and repeat booking | customer record and copied orders are normal                                                                                                                                                                                                                                                                                                                                                | as good or better: R-153, R-296                                   |
| Mobile                       | an app or phone page for scanning; full planning stays on the desktop                                                                                                                                                                                                                                                                                                                       | better if we keep the promise that everything works on a phone    |

## 3. What users praise and complain about

All from review extracts†, mostly from pages that may favour happy customers. They show patterns, not proof.

| Product     | Praised                         | Complained about                                                                                                                                            | What it means for us                                         |
| ----------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Rentman     | planning and gear in one place  | ["fairly steep learning curve for admin users"](https://www.g2.com/products/rentman); phone app limited for office work                                     | first use without training is a test, not a wish             |
| Current RMS | complete, 4.5 of 5              | [basic reports, weak crew planning, poor phone app, paying a seat for each crew member](https://www.softwareadvice.com/retail/current-rms-profile/reviews/) | crew see their job by link, never by a paid seat             |
| Flex        | quote and pull sheet output     | [lag and slow loading, "Dated and over complicated"](https://capterra.com/p/135722/Flex/) (the quote is from 2020); ease of use 3.6 of 5                    | speed limits for admin screens too, not only public pages    |
| Booqable    | support and ease, 4.8 of 5      | [paid add-ons and features held back for higher plans](https://capterra.com/p/138689/Booqable/reviews/); limited contracts                                  | a real advantage of owning the software                      |
| Goodshuffle | quotes and pull sheets, support | [no real phone app, QuickBooks tax glitches, strict postal code check on cards](https://www.softwareadvice.com/retail/goodshuffle-profile/reviews/)         | hand accounting a clean export first; build a live link late |
| EZRentOut   | features                        | [weak invoice layout and Xero link, price of the full package](https://www.softwareadvice.com/retail/ezrentout-profile/reviews/)                            | invoices come from Stripe; do not design our own             |
| HireHop     | easy, 4.9 of 5                  | [shop module and some invoice and payment steps](https://www.softwareadvice.com/retail/hirehop-profile/reviews/)                                            | few features done well beat many                             |

Three patterns repeat: **too much on the screen, weak phones, and slow or awkward money screens.** Support is the most
praised thing, and a custom platform has none. Plain help text, an undo and the health page must replace it.

For shoppers, [17% left a purchase because checkout was too long or complex, and 68% hesitate to give a phone
number](https://baymard.com/blog/current-state-of-checkout-ux) (Baymard, updated Nov 2026). So say why a phone number is
needed, and mark both required and optional fields.

## 4. Table stakes we lack or treat too thinly

The register was searched for each. Marks A to J are from `operations-map.md` section 6, found separately the same
day; this review confirms B, C and H from the market.

| #   | Gap                                                                                                                                             | Register today                            | Proposed change                                                                                                                                                            | Feature       |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| 1   | **Borrowed gear.** The most important gap. The live site says the company gets gear from its network                                            | nothing; mark B                           | supplier, cost, dates and state on a quote or booking line; counts as temporary stock for that booking and those dates only                                                | 008, 013      |
| 2   | **Accessories that come along.** A speaker without its cable is a failed rental                                                                 | R-269 asks or warns; R-163 kits only      | extend R-269: each link is "always", "usually" or "offer"; the first two are added, reserved and printed on the packing list                                               | 007, 008, 011 |
| 3   | **Gear wanted by several open quotes**                                                                                                          | R-078, R-145; nothing warns               | the quote builder shows "also in 2 open quotes"; one button holds gear for a quote until a set date, through `reservations`                                                | 013           |
| 4   | **Late, broken or missing gear harms the next booking**                                                                                         | R-060 at booking only; mark C             | build mark C; add a "next 14 days: shortages" list to Today (R-142, R-400)                                                                                                 | 016           |
| 5   | **Changed quote after sending or signing**                                                                                                      | R-053, R-079; versions only in the design | each sent quote is a kept version; a change after acceptance needs a new acceptance; optional lines the customer can tick                                                  | 013           |
| 6   | **Deposit limits.** Cards hold for about 5 to 7 days. The 30-day hold needs a special price plan, and for Discover it excludes equipment rental | R-285; R-055 still says "no hold"         | hold only when pickup to checked return fits the date Stripe gives; place it shortly before pickup; else a refundable charge or none; settle R-055 against R-285           | 012           |
| 7   | **Damage waiver terms**                                                                                                                         | R-051 names one line                      | plain list of what is and is not covered, the renter's maximum cost, "I have my own insurance" with proof (R-061), never preselected; the choice is fixed in the agreement | 009, 010      |
| 8   | **Return without choosing a job**                                                                                                               | R-147, R-148 start from a booking         | a **Scan** button on Today: scanning any unit opens its booking, also for mixed returns                                                                                    | 016           |
| 9   | **Printed QR labels**                                                                                                                           | R-148 needs them, nothing makes them      | mark H                                                                                                                                                                     | 007           |
| 10  | **Extending a rental before launch**                                                                                                            | R-059 comes in stage E; R-151 for staff   | the return reminder (R-057) gets a "Need more time?" link that sends a request; staff confirm in one press                                                                 | 015, 016      |
| 11  | **Power, weight and volume of a whole quote**                                                                                                   | R-267 filters; R-465 for large projects   | show totals on quotes, bookings and packing lists; say "3 items unknown" instead of guessing                                                                               | 013, 016      |
| 12  | **Cash, check and transfer**                                                                                                                    | R-380 is in stage F                       | agree with `operations-map.md`: move the recording part to 012                                                                                                             | 012           |

Sources for row 6: [Stripe, extended holds](https://docs.stripe.com/payments/extended-authorization), read 2026-12-31. The
30-day hold is offered on "IC+" pricing, others must ask; Stripe tells sellers to rely on the `capture_before` date of
each payment. American Express limits it to lodging and vehicle rental.

**Present and good enough:** double-booking protection (R-047), partial returns (R-288), missing items (R-287), proof
of delivery (R-297), quote expiry (R-079), follow-ups (R-304), tax exemption (R-101), stock count (R-412), item
earnings (R-168), late grace period (R-286).

## 5. What they have that we should not build

| Not to build                                         | Why                                                                             |
| ---------------------------------------------------- | ------------------------------------------------------------------------------- |
| Overbooking allowed by default, as in Current RMS    | breaks constitution IV; borrowed gear solves the same need openly               |
| RFID, special scanners, parallel scanning teams      | one person with a phone camera is enough                                        |
| Freelancer marketplace, travel and catering planning | made for large touring companies; a job link by email or SMS does it            |
| Several warehouses and stock transfers               | one place assumed; R-149 already records where an item is. Check with the owner |
| Automatic vehicle routing and dispatch               | a map link with ordered stops (R-465) covers a few deliveries a day             |
| Free-form document designers                         | one good quote, agreement and packing list; settings change the words           |
| Own accounting, own shop till, own signature service | Stripe, the accountant's program and recorded acceptance are enough             |
| A role and permission matrix before there is staff   | R-ids of 019 stay small: owner, staff, crew                                     |
| Live links to many tools                             | one CSV export first; one accounting link later (R-231)                         |

The review also questions parts of our **own** plan. Depreciation and insurance accounts (R-419 to R-424), purchase
orders (R-413), predictions (048) and demand prices (049) were not praised or missed in any
review extract read here. They stay in the owner's scope, but nothing should be specified until
real use asks for it.

## 6. Where a custom platform can be clearly better

1. **Free counts and full prices on every card** for the chosen dates, before signing in. Goodshuffle's page describes
   approval first; Booqable shows availability on the product.
2. **One stock for web renters, quotes, event jobs and domes.** For AV products the web shop is an add-on:
   [Rentman uses a WooCommerce link](https://rentman.io/integrations/woocommerce).
3. **Gear rules that fit.** Lasers, cryo, lifts and domes turn into a quote and keep the dates and items (R-043).
4. **Instant packages for people who do not know gear** (R-301). Nothing equal was found in the products read.
5. **A person's day, not a database.** Today shows what to do; no training, no seat price, no feature held back.
6. **Fair and plain money rules:** all costs before payment, late steps written like Turo's, automatic deposit release.
7. **The look, projects and dome pages** on the same site, not in a separate shop.

## 7. Buy instead of build

Yearly software cost for one planner, from the public prices in section 1, before tax and card fees:

| Option                                          | Sum                           | A year                                  |
| ----------------------------------------------- | ----------------------------- | --------------------------------------- |
| **Booqable** Grow, website, scanning, delivery  | $69 + 19 + 9 + 9 a month      | **about $1,270** (about $1,580 monthly) |
| **Rentman** gear, crew, quotes, scanning        | €39 + 19 + 19 + 9 + 9 a month | **about €1,140**, plus a website link   |
| Goodshuffle Standard, website, advanced stock   | $99 + 79 + 7 a month          | about $2,220                            |
| Current RMS, one user                           | $84.50 a month                | about $1,010, plus a website link       |
| HireHop Professional, one user                  | $64 a month                   | about $770, plus a website link         |
| Rentman crew planning alone                     | €39 + 14 to 24 a month        | about €640 to €760                      |
| **Our platform**, running cost (`PLAN.md` § D4) | about $45 a month             | about $540, plus all building and care  |

**What the closest one covers.** Booqable covers, in our judgement, most of stage C and the daily part of 016: catalog,
dates, stock, buffers, kits, deposits, payment, quotes with signature, handout and return. It does not cover the
original look, service, project and dome pages, instant packages, restricted-gear rules as we need them, crew and
event projects, or stages E to H. Automatic late fees appear only [as a request on its
roadmap](https://roadmap.booqable.com/)†. Rentman covers stage C behind the counter and much of 022, but not the public side.

**The honest answer.** If the only aim were to take rental bookings soon and cheaply, **buying would be wiser.** For
about $1,300 a year Booqable does the ordinary rental flow today, tested by many companies. Building saves perhaps $700 a
year in fees, so it cannot pay for itself that way. A custom platform also has no support desk and depends on
someone able to maintain it. The reasons to build are different: the company's own look, one stock across rentals,
events and domes, rules for restricted gear, no limits set by a vendor, and the owner's clear wish for it.

**Buying one part**

| Part                                            | Wise?              | Reason                                                                                                                                 |
| ----------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Bookings and stock in Booqable, our site around | only as a fallback | two systems hold gear; restricted gear and event jobs would need copying. It would replace 008 to 013, so decide before 008, not after |
| Both a bought stock system and our own          | no                 | two sources of availability cause the double bookings we want to prevent (constitution IV)                                             |
| Crew planning in Rentman, without its gear part | maybe              | crew is separate from gear; compare its price with building the crew part of 022 when there is a real team                             |
| Accounting                                      | yes                | the accountant's program with our export; do not build more than 044 needs                                                             |
| Payments, email, sign-in, tax                   | yes                | already the plan                                                                                                                       |

**Recommendation.** Keep building, on three conditions:

1. **Launch is the product.** Stages A to D with the gaps of section 4 come first. Stages E to H are a list of ideas
   until launch, and each feature there must again beat "buy it or do without".
2. **One checkpoint before 008.** That is the last cheap moment to choose Booqable for bookings. The owner decides,
   knowing the price above. After 008 the answer is settled.
3. **An exit always exists.** Items, customers and bookings can be exported as plain tables (R-154, R-411), so the
   company can move to a bought product if the platform is no longer cared for.

## 8. Not verified

- Independent reviews could not be opened at the source; no forum discussion by small AV companies was found.
- Prices of Flex, Point of Rental and Texada; card fees inside each product; prices of website links for Rentman,
  Current RMS and HireHop.
- Whether Booqable's interface allows a fully own checkout, which matters if condition 2 is used.
- Pickup places, partner lending, staff numbers and booking volume of the company: they change several verdicts above.
