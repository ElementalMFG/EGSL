# EG Sound & Lighting: legacy requirement inventory (for the Spec Kit / specs rebuild)

Extracted 2026-12-23 from the legacy BMAD docs in `/home/dylan/projects/EG Sound and Lighting/docs` (read-only). Checked against `/home/dylan/projects/eg-platform/docs/PLAN.md` §5.2 (v1 scope), §5.3 (domain rules), §5.4–5.6, §6, §10.

**Source codes**
BR = `Project Brief.md` · PRD = `Product Requirements Document (PRD).md` · PRDR = `prd/requirements.md` · SCN = `prd/user-scenarios.md` · REL = `prd/release-plan.md` + `prd/epic-list.md` · UX = `UI_UX Specification.md` · ARC = `Architecture.md` + `architecture/` · SUP = `suplimentry/general EG sound & lighting business info-params.md` (Q no.) · S x.y = `stories/x.y-*.md` (AC id) · P1–P9 = `stories/PHASE<n>*.md` · ADM = `ADMIN-STRUCTURE-FINAL.md` · AAU = `AUTONOMOUS-ADMIN-UNIFIED.md` · ABE = `AUTONOMOUS-BUSINESS-ENGINE-SPEC.md` · MKT = `MARKETING-AUTOMATION-SPEC.md` · RTE = `ROUTE-ARCHITECTURE-AUDIT.md` · AUTH = `AUTH-SYSTEM.md` · SCH = `OPTIMIZED-DATABASE-SCHEMA.md` · CIS = `COMPLETE-IMPLEMENTATION-STORIES.md` · OLD = `Docs-OLD/` (stories 1.2–1.5, prd shards) · CMD = project `CLAUDE.md`.

**Priority hints** (taken from the source): MVP = Brief/PRD MVP · P0/P1/P2 = PHASE-summary priority · Ph2/Ph3 = PRD release plan phase · Post = marked post-MVP · — = none given. Note that `prd/release-plan.md` labels *everything* MVP ("maximum business automation"), so I use the Brief/PRD top-level phasing where they disagree.

**PLAN v1?** Yes = in PLAN v1 scope / domain rules · Partial = PLAN covers the core but not everything in the row · Later = PLAN lists it as v2+ · Cut = PLAN cuts it outright · **No = PLAN does not mention it at all**.

**Hype flag** ⚑ = the source wording is BMAD/AI hype (unmeasurable or fantasy claims). The row keeps the underlying business need.

---

## 1. Requirement register

### Public site
| ID | Area | Requirement (testable) | Source | Pri | PLAN v1? |
|---|---|---|---|---|---|
| R-001 | public | Every page renders and works on current Chrome/Safari/Firefox/Edge, desktop and mobile (360 px+). | PRD FR1, PRDR | MVP | Yes |
| R-002 | public | A sticky horizontal nav with the EG logo links to Equipment/Rentals, Services (Events, Structures), Projects, Brands, About and Contact; a hamburger menu on mobile; the phone number stays visible. | PRD FR2, S9.1.3 | MVP | Yes |
| R-003 | public | Every page shows a phone number and a path to the inquiry form within one click. | PRD FR3, S9.1.5 | MVP | Yes |
| R-004 | public | The home hero has a headline, a sub-head (sales, rentals, production, installs) and CTAs "Browse equipment", "Get a quote" and "Contact". | S9.1.2 | MVP | Yes |
| R-005 | public | A full-screen 3D/WebGL hero that responds to the mouse and scroll at 60 fps, with a fallback. ⚑ (the need: a memorable premium first impression) | PRD FR4, UX 4.1, S9.1.1, OLD 1.2 | MVP (PRD) | Later (v1 uses a video/photo hero) |
| R-006 | public | Home sections: service overview (sales, rentals, event production, installations/domes), brands strip with dealer badges, featured projects, client types served (festivals, corporate/trade shows, venues, touring, eco projects). | S9.1.4, SUP 2.1 | MVP | Yes |
| R-007 | public | Trust block: certifications (PE stamps, rigging compliance), client logos/testimonials, years in business, project count, address. Only substantiated claims. | S9.1.8, S12.1.7/9, SUP 1.5 | — | Partial (MDX content; O12 substantiation) |
| R-008 | public | The home page shows a live social-media feed. | UX 4.1, SCN 1 | Ph2 | Later (social sync) |
| R-009 | public | Home equipment showcase: featured, new arrivals and popular rentals, linking to the catalog. | S9.1.9 | — | No |
| R-010 | public | Newsletter signup with double opt-in. | S9.1.5 | — | No |
| R-011 | public | Events & Production page: service categories (festival, corporate, touring, weddings), service tiers (Technical Support → Full Production Management → Custom Environmental Design), filterable past-event gallery, testimonials, inquiry CTA pre-set to "production". | UX 4.1, S12.1.1, P3.2, SUP 1.1/1.3 | P1 | Yes |
| R-012 | public | Structures & Installations page: geodesic domes (rental and purchase), stages, art installations, truss/rigging; design/engineering process; safety and compliance; case studies; inquiry CTA pre-set to "structure/dome". | UX 4.1, S12.1.2, P3.3, SUP 1.1 | P1 | Yes |
| R-013 | public | Brands & Partners page: authorized-dealer status (VOID Acoustics, Midas, others from the owner), a logo grid, and each brand linking to the catalog filtered by that brand. | PRD FR5, UX, S12.1.3, P3.4, SUP 3.3 | MVP | Yes |
| R-014 | public | Projects/portfolio: a grid filterable by type, industry and scale; a detail page with client (if allowed), scope, challenge, solution, outcome, photos/video and the gear used (linked to the catalog). | UX, S12.1.4, P3.5, S12.1.10 | P1 | Yes (MDX/JSON) |
| R-015 | public | Case studies in challenge → solution → results format, with an optional downloadable PDF. | S12.1.5 | — | Partial (no PDF) |
| R-016 | public | Portfolio taxonomy includes "environmental/sustainable", "dome/structural" and "art installation". | SUP 4.5 | — | No |
| R-017 | public | About page: story, mission/values (sustainability standards as the stated differentiator), team (optional), timeline, certifications/awards, service-area map. | P3.6, S12.1.7, SUP 1.4 | P2 | Yes |
| R-018 | public | Contact page: inquiry form, hours with timezone, address with map, response-time expectation, emergency/event-day contact, animated thank-you state. | UX 4.1, S9.2.2, P3.7, OLD 1.3 | P0 | Yes (map and emergency line are owner choices) |
| R-019 | public | Service area shown (regional plus traveling; US West inferred), with a note on travel/logistics costs for distant events. | S9.2.5, SUP 2.4 | — | Yes (O1) |
| R-020 | public | An external link to the third-party merch store. | PRD FR6 | MVP | Yes (O11) |
| R-021 | public | Site search finds equipment **and** service/portfolio pages. | PRD FR7 | MVP | Partial (catalog search only) |
| R-022 | public | Public blog: list, post pages, categories. | PRD data dict, AUTH (`/blog`), REL | Ph2 | Later |
| R-023 | public | Touring packages: content and an inquiry path aimed at touring artists/managers (a stated PRD goal: national touring market). | PRD Goals, UX 3 | — | No |
| R-024 | public | Legal pages: privacy, terms, rental agreement, cancellation policy (owner/lawyer text). | S2.1.7, OLD prd/474 | — | Yes (O7) |
| R-025 | public | Brand theme: black (#000) base, white text, neon accents (#00ff88, #8b5cf6, #06b6d4), subtle gradients, Inter body font plus a display font for headings. | PRD NFR, UX 6, S1.1.2 | MVP | Yes (tokens spec 000) |
| R-026 | public | Parallax/animated section reveals and mouse-reactive elements on service pages. ⚑ "gamified" | UX 4.1, S12.1.8 | — | No (optional polish) |
| R-027 | public | Social share buttons on portfolio items. | S12.1.10 | — | No |
| R-028 | public | Hover quick-view with a 360° render of equipment. | UX 4.1, S4.1.5, OLD 1.5 | — | No |
| R-029 | public | Service worker / offline caching. ⚑ (low value for this site) | S9.1.7 | — | No |
| R-030 | public | A public FAQ page (rentals, deposits, pickup, delivery, policies) with FAQPage markup. | P4.8, MKT (LLMO "FAQ optimization") | — | No |

### Catalog
| ID | Area | Requirement | Source | Pri | PLAN v1? |
|---|---|---|---|---|---|
| R-031 | catalog | The catalog is loaded from the DB: category navigation (Audio, Lighting, Video, Staging/Structures, Power/Cabling), a card grid showing image, name, brand/model and the starting rate. | S4.1.1–2, P3.1, OLD 1.5 | P0 | Yes |
| R-032 | catalog | Filters: category, brand, rent/sale, available-for-dates, price range; filter state is kept in the URL. Spec filters (power, weight, dimensions) are optional. | S4.1.3, OLD 1.5 | P0 | Yes (spec filters not stated) |
| R-033 | catalog | Search by name, brand, model and category, with typo tolerance and autocomplete. | S4.1.4 | P0 | Partial (search yes; autocomplete not stated) |
| R-034 | catalog | Detail page: gallery (zoom), full specs, downloadable spec sheet/manual, "often rented together"/related items. | S4.1.8, S6.3.2 | P0 | Partial (detail yes; docs and related not stated) |
| R-035 | catalog | Availability shown per item: badge (Available / Limited / Unavailable for dates / Quote-only), plus an availability check for chosen dates that respects maintenance blocks. | S4.1.2, S4.1.6, P5.4 | P0 | Yes |
| R-036 | catalog | "Request quote"/"Inquire" on any item opens the inquiry form pre-filled with the item and quantity. | OLD 1.5 AC10, S9.2.6 | MVP | Partial (prefill not stated) |
| R-037 | catalog | Kits/packages (e.g. dome package, PA packages) shown and bookable as one line. | S4.2.2, P3.1 (Packages tab) | P0 | Yes (kits) |
| R-038 | catalog | Waitlist / notify-me when an item is available for wanted dates. | S4.1.6, S4.2.4 | — | No |
| R-039 | catalog | Wishlist / save for later. | S4.1.9, S3.1.4, UX | — | No |
| R-040 | catalog | Side-by-side equipment comparison. | S4.1.8, S9.1.9 | — | No |
| R-041 | catalog | Customer reviews/ratings on items. | S4.1.5, S4.1.8 | — | No |
| R-042 | catalog | Rates shown per period (day/week/weekend/month per owner rules); tier price shown for logged-in tiered customers. | S4.1.2, S4.1.7 | — | Partial (period rules O5; tiers Later) |
| R-043 | catalog | Restricted gear (Class 4 lasers, CO2/cryo, lifts, domes, stages, crewed items) is quote-only and never self-bookable. | PLAN 5.3 (new) | — | Yes |
| R-044 | catalog | Product/Offer JSON-LD on detail pages; Service JSON-LD on service pages. | P3 SEO, S7.1.2 | — | No (PLAN names LocalBusiness only) |
| R-045 | catalog | Only owned/licensed photos; responsive sizes, WebP/AVIF, lazy loading. | S6.3.5, PLAN 5.4 | — | Yes (O3) |

### Rentals / booking
| ID | Area | Requirement | Source | Pri | PLAN v1? |
|---|---|---|---|---|---|
| R-046 | rentals | The customer picks pickup and return date-times on a calendar showing unavailable/maintenance periods; the end must be after the start. | S4.2.1, UX 4.1 | P0 | Yes |
| R-047 | rentals | No double booking is possible, including under concurrent requests (serialized units and pooled quantities). | CMD, S4.2.4, S4.3.5, P5.4, ABE | P0 | Yes (5.3 engine) |
| R-048 | rentals | A turnaround/prep buffer between rentals, per category. | S4.2.4, S4.3.5, ABE | — | Yes |
| R-049 | rentals | Inventory is held during checkout and released on timeout or abandonment (legacy: 5 min; PLAN: 15 min). | P5.4 | P0 | Yes |
| R-050 | rentals | Duration pricing (daily/weekly/monthly, multi-day/weekend rules), computed on the server. | S4.2.3, P5.3 | — | Yes |
| R-051 | rentals | Security deposit and an optional damage-waiver/protection line shown before payment. | S4.2.3, S4.2.7, UX | — | Yes |
| R-052 | rentals | Delivery, setup/teardown and pickup options with distance-based cost and time slots. | S4.2.3, S4.2.6, S2.6.7 | — | Partial (self-serve = pickup only; delivery/setup go through quotes) |
| R-053 | rentals | Rental terms shown; versioned agreement accepted by clickwrap (version, time, IP, UA stored); downloadable copy. | S4.2.5, PLAN 5.3 | — | Yes |
| R-054 | rentals | Pay in full or deposit % now, balance later. | S4.2.7 | — | Yes |
| R-055 | rentals | Damage/late charges against the deposit or saved card, with records. (The legacy "auth hold with auto-release" is replaced by a charge plus a refund.) | S4.2.7, ABE ops 5 | — | Yes (admin action, stored consent) |
| R-056 | rentals | Booking confirmation page and email with a reference number. | S4.2.8 | — | Yes |
| R-057 | rentals | Pickup and return reminders (3 days, 1 day, day-of); overdue notice when a return is missed. | S4.2.8, ABE ops 4 | — | Partial (reminders yes; overdue notice not stated) |
| R-058 | rentals | Customer can change dates/items before pickup, with an availability re-check and repricing. | S4.2.8, S3.4.3 | — | No |
| R-059 | rentals | Self-serve rental extension, priced, subject to availability. | S4.2.8, S2.3.4, P4.3, ABE | — | Later |
| R-060 | rentals | On conflict, suggest alternative dates or substitute items. | S4.2.4, S4.3.5, SCN 4A | — | No |
| R-061 | rentals | First-time renters, or bookings over a value threshold, go to an admin approval queue; optional ID/COI upload. | PLAN 5.3 (new) | — | Yes |
| R-062 | rentals | Late-return fees calculated per owner rules. | S1.3.3, UX 4.2, ABE | — | Yes (rule; charged by admin action) |
| R-063 | rentals | Add items to an existing booking. | P4.3 | — | No |
| R-064 | rentals | Cancellation per policy, with automatic refund calculation. | S3.4.3, PLAN | — | Yes (O6) |

### Quotes / leads
| ID | Area | Requirement | Source | Pri | PLAN v1? |
|---|---|---|---|---|---|
| R-065 | leads | One inquiry form with a type field: rental quote, sales, installation, event production, structure/dome, partnership, support, plus (legacy) business acquisition, vendor and general consultation. | S9.2.1, PRDR "Comm Hub", P3.7, OLD 1.3 | P0 | Partial (acquisition/vendor/general not in PLAN's list) |
| R-066 | leads | Fields change with type: event date, venue/location, equipment needs, budget range, company, attendance, duration, preferred contact method, urgency. | S9.2.3, S9.2.6, P3.7 | P0 | No (not stated) |
| R-067 | leads | Optional upload (venue layout/brief), ≤25 MB, private storage. | S9.2.3, SUP 4.4 | — | Yes |
| R-068 | leads | On submit: the lead is stored; the owner gets an alert email; the submitter gets an acknowledgment with a reference number and expected response time. | S9.2.4, S9.2.8, P3.7, OLD 1.3 | P0 | Partial (submitter acknowledgment not stated) |
| R-069 | leads | Spam/bot protection on public forms (rate limit plus Turnstile/honeypot). | S2.1.9, S2.4.6, P9.5 | — | No |
| R-070 | leads | Lead status workflow: New → Contacted → Qualified → Quoted → Won/Lost. | OLD 1.4 AC5, S8.1.2, P2.2.1 | MVP | Partial ("leads" admin list, no states named) |
| R-071 | leads | Admin lead list with search/filter/sort, detail view, notes and simple counts (total, by status, recent). | OLD 1.4, S1.6.4, BR MVP | MVP | Yes |
| R-072 | leads | Rule-based priority flag: budget ≥ $50k, event within 30 days, custom install, referral, repeat customer (weights in SUP 2.3). | SUP 2.2–2.3, S9.2.4 | — | No |
| R-073 | leads | Route the alert by inquiry type to the right person/inbox. | S9.2.4, S9.2.9, SCN 6A | — | No (O9 gives one recipient list) |
| R-074 | leads | AI lead scoring, qualification and client-needs summary. ⚑ ">95% automated" | PRD FR, S6.1.2, S10.2.1, P6.1 | Ph2 | Later |
| R-075 | leads | Automated nurture/follow-up email sequences by lead type. | PRD FR, S6.1.3, ABE | Ph2 | Later |
| R-076 | leads | Admin quote builder: catalog items, kits, custom lines (labor, crew, delivery, travel) → sent as an email link. | S8.1.5, S6.1.5, ABE, PLAN | P0 | Yes |
| R-077 | leads | Quote templates per service type. | S8.1.5, S6.1.5 | — | No |
| R-078 | leads | The customer accepts a quote, agrees to the agreement and pays the deposit; the items are reserved through the same availability engine. | PLAN, P4.4 | — | Yes |
| R-079 | leads | Quote has an expiry date (countdown), a decline action and a PDF download. | P4.4, ABE | P1 | Partial (expiry/PDF not stated) |
| R-080 | leads | Quote Q&A/negotiation thread between customer and admin. | P4.4 | P1 | No |
| R-081 | leads | A logged-in customer can request a quote from the portal. | P4.4 | P1 | Yes (same form) |
| R-082 | leads | Quote view tracking; reminder to admin or customer after 48 h without a response. | S6.1.5, ABE | — | Later |
| R-083 | leads | E-signature for contracts and proposals. | S6.1.5, S13.1.7, S4.2.5 | — | Partial (clickwrap only) |
| R-084 | leads | Visual drag-drop pipeline with deal values and forecasting. | S6.1.4, S8.1.2 | — | No |
| R-085 | leads | Website chat widget with AI first-line qualification. | S6.1.1, S9.2.2 | — | No |
| R-086 | leads | Phone-call tracking that creates leads. | S6.1.1 | — | No |
| R-087 | leads | Campaign landing-page builder. | S6.1.1 | — | No |
| R-088 | leads | Self-serve consultation booking (calendar link, Meet link). | S6.1.6, S13.1.5, S12.1.6, SCN 1/6 | — | Later (Google Calendar) |
| R-089 | leads | Converting a lead to a customer keeps the history, linking the lead, quotes and bookings. | S6.1.9 | — | Partial (implied) |
| R-090 | leads | Partnership/vendor inquiries tracked through agreement and renewal. | S6.1.8, S8.1.4 | — | No |
| R-091 | leads | Lead source attribution (UTM/referrer stored on the lead); cost-per-lead reporting. | S6.1.7, BR KPIs | — | Partial (GA conversion events only) |

### Checkout / payments
| ID | Area | Requirement | Source | Pri | PLAN v1? |
|---|---|---|---|---|---|
| R-092 | payments | Stripe-hosted payment (cards, Apple Pay/Google Pay, 3DS). The legacy Elements UI is dropped. | S3.2.4, S3.3.3, P7.1 | — | Yes |
| R-093 | payments | ACH/bank transfer for large amounts. | S3.2.4, S3.3.2 | — | No (could be enabled in Checkout) |
| R-094 | payments | Paid state is set only by a verified, idempotent Stripe webhook. | PLAN 5.3, S3.2.7, P9.5 | — | Yes |
| R-095 | payments | Payment failure: clear message, retry path, customer and admin notified. | S3.2.7, S3.4.7 | — | Yes |
| R-096 | payments | Invoice/receipt for each payment, emailed and visible in the portal. | S5.1.2, P4.2 | — | Yes |
| R-097 | payments | Balance invoice for the deposit remainder, with a due date. | S4.2.7 | — | Yes |
| R-098 | payments | Admin full/partial refunds and cancellations; the reservation is released. | UX 4.2, S3.4.3, S3.4.7 | — | Yes |
| R-099 | payments | Dispute/chargeback creates an admin alert and a record. | PRDR Stripe, UX 4.2 | — | Yes |
| R-100 | payments | Card saved with consent for off-session charges; the customer can view and replace saved methods. | S3.3, P4.6 | P1 | Partial (no management UI stated; Stripe portal is an option) |
| R-101 | payments | Sales tax if rentals are taxable; tax-exempt customers with a certificate. | S3.2.5 | — | Yes, conditional (O8) |
| R-102 | payments | Fraud screening (Radar rules). | S3.3.4, S3.2.10 | — | Yes |
| R-103 | payments | Shopping cart for equipment **purchase**: guest cart, merge on login, 30-day persistence, abandonment emails. | S3.1, P5.1, PRDR | Ph3 (PRD) / P0 (P5) | Cut (D5: sales are inquiry-only) |
| R-104 | payments | Shipping: address validation, carrier rates, labels, tracking (Shippo). | S3.2.2–3, S3.4.6, P7.5 | P1 | Cut |
| R-105 | payments | Sales order lifecycle: backorders, partial shipments, returns/RMA, exchanges. | S3.4 | — | Cut |
| R-106 | payments | Promo/coupon codes with limits and expiry. | S3.5.3, P5.3, S3.1.5 | P1 | No |
| R-107 | payments | Customer pricing tiers with discounts (names and percentages conflict across docs, see §5). | S3.5.1, SUP 2.5, P5.3, AUTH | — | Later (loyalty/tiers) |
| R-108 | payments | Volume/bulk discounts (e.g. ≥5 items 5% off). | S3.5.2, P5.3 | — | No |
| R-109 | payments | Customer-specific contract pricing with expiry. | S3.5.4 | — | No |
| R-110 | payments | Demand/surge pricing (up to +20%) and automatic "competitor-based" price changes. ⚑ | P5.3, ABE equip 4, S10.2.4 | — | No (treat as cut) |
| R-111 | payments | Loyalty points: earn, redeem, expiry. | S3.5.6, S2.3.9, S2.5.6 | — | Later |
| R-112 | payments | Multi-currency and international pricing/VAT. ⚑ (no evidence of need) | S3.3.9, S3.5.9, S3.2.5 | — | No |
| R-113 | payments | Purchase orders, net terms, business credit, approval chains. | S3.3.7, S2.5.8 | — | No |
| R-114 | payments | Subscription/recurring billing (maintenance contracts). | PRDR, S8.1.6, SCH | — | No |
| R-115 | payments | All prices computed on the server in integer cents from owner rules. | PLAN 5.3 (new) | — | Yes |

### Customer portal & auth
| ID | Area | Requirement | Source | Pri | PLAN v1? |
|---|---|---|---|---|---|
| R-116 | auth | Guest checkout; an email magic-link account is created and linked to the booking. | S1.4.2, S3.2.8, UX | — | Yes |
| R-117 | auth | Email+password registration with verification and password policy (8+ chars, mixed). | S2.1, S1.4.2 | — | No (magic link instead) |
| R-118 | auth | Google/Apple social login, linked to an existing email. | S2.1.6, S2.2.3, UX | — | No |
| R-119 | auth | Password reset flow. | S2.4 | — | No (n/a with magic link) |
| R-120 | auth | Login abuse protection: rate limits (5 per 15 min), lockout, new-device alert. | S2.2.4, S1.4.4 | — | Partial (Supabase defaults) |
| R-121 | auth | Customer can see active sessions and log out remotely. | S2.2.5, S2.2.8 | — | No |
| R-122 | portal | Dashboard: upcoming/active bookings with countdown, open quotes, recent activity, quick actions (browse, request quote, contact). | S2.3, P4.1 | P0 | Yes |
| R-123 | portal | Bookings tab (upcoming/active/past) with detail: items, pickup/return times and instructions, location, totals, status, emergency contact. | P4.3, S2.3.4 | P0 | Yes |
| R-124 | portal | Quotes list with accept action. | P4.4 | P1 | Yes |
| R-125 | portal | Invoices (Stripe-hosted links) and signed agreement copies. | P4.2, S6.3.4 | P0 | Yes |
| R-126 | portal | Edit profile: name, phone, company. | S2.5.2, P4.5 | P1 | Yes |
| R-127 | portal | Address book with types (venue, warehouse, billing), delivery instructions, venue specs (power, access). | S2.6, P4.5 | — | No |
| R-128 | portal | Notification preferences: transactional (security can't be disabled), marketing opt-in per channel. | S2.7, S5.1.4, P4.7 | P2 | No |
| R-129 | portal | Privacy rights: consent record at signup, data export (JSON/CSV), account deletion. | S2.1.7, S2.5.9, OLD prd/474 (GDPR, CCPA) | — | No |
| R-130 | portal | Support: searchable FAQ, ticket form (type, booking ref, attachments), ticket history with replies. | P4.8, S5.1.8, SCH | P2 | No |
| R-131 | portal | Customer 2FA. | S2.5.7, P4.7 | P2 | No |
| R-132 | portal | Business accounts: tax ID, company type, multiple authorized users. | S2.1.8, S2.5.8 | — | No |
| R-133 | portal | Referral program with codes. | S2.3.6, PRDR | — | No |
| R-134 | portal | Personalized equipment recommendations. | S2.3.7 | — | No |
| R-135 | portal | The portal shows only real data; no mock or placeholder data anywhere. | PLAN (new; the legacy portal used mocks) | — | Yes |
| R-136 | portal | Customer files (layouts, COI, ID) are attached to their inquiry or booking and visible to admin and that customer only. | S6.3.4, S6.3.7 | — | Partial |

### Admin operations
| ID | Area | Requirement | Source | Pri | PLAN v1? |
|---|---|---|---|---|---|
| R-137 | admin | Admin area under `/admin/*`; access is checked on the server for every route and action; non-admins are redirected. | OLD 1.4, AUTH, RTE, S1.4.1 | MVP | Yes |
| R-138 | admin | Admin MFA (TOTP). | S1.4.4 | — | Yes |
| R-139 | admin | Staff roles (owner/admin, manager/staff, viewer/editor) with per-feature permissions, plus a user-management UI. | S1.4.3, S1.5.3, ABE settings 5, AUTH | — | No (single `is_admin`) |
| R-140 | admin | Audit log of admin actions and security events. | S1.4.4, S1.5.3, SCH `audit_log` | — | Later |
| R-141 | admin | URL spaces `/admin/*`, `/account/*` or `/customer/*`, auth pages separate; no route-group URL collisions. | RTE | P0 | Yes (design note) |
| R-142 | admin | Admin home: today's/48 h pickups and returns, overdue items, new leads, pending approvals, quotes awaiting reply, revenue this month. | ADM 1, P2.2.4, S8.1.1 | — | Partial (lists exist; no dashboard spec) |
| R-143 | admin | Equipment and kits: create, edit, retire; photos; rates; quote-only flag. | UX 4.2, S1.6.5, PLAN | — | Yes |
| R-144 | admin | Units/pools with status (available, rented, repair/maintenance) that blocks availability. | S4.3.1, P5.4 | — | Yes |
| R-145 | admin | Manual bookings and holds (phone/walk-in) in the same availability table. | S3.4.4, ABE | — | Yes |
| R-146 | admin | Availability calendar of all bookings and maintenance; drag-drop rescheduling. | UX 4.2, P2.2.1 | — | Partial (read-only) |
| R-147 | admin | Check-out/check-in with condition notes and photos; damage report → charge. | S4.3.6, ABE ops 5 | — | Yes |
| R-148 | admin | Barcode/QR scanning for check-out/in. | S4.3.1 | — | No |
| R-149 | admin | Item location state (warehouse, out on rental, maintenance, in transit). | S4.3.1 | — | Partial |
| R-150 | admin | Admin lists: bookings/rentals, customers, leads, quotes, payments. | UX 4.2, P2.2 | — | Yes |
| R-151 | admin | Admin can edit a booking (dates/items) with an availability re-check, repricing and the payment difference. | S3.4.3, S4.2.8 | — | No |
| R-152 | admin | Settings stored as data: business info, hours, alert recipients, policies, pricing rules. | P2.5.5, ABE settings | — | Partial (env/config + pricing in DB) |
| R-153 | admin | Customer record: bookings, quotes, payments, communications, notes, vetting status, lifetime spend. | UX 4.2, S8.1.9 | — | Partial |
| R-154 | admin | CSV export of bookings, customers and leads; bulk status updates. | S3.4.4 | — | No |
| R-155 | admin | Integrations status panel (Stripe, email, social, Google). | P2.5.4, ADM 8 | — | No |
| R-156 | admin | Partner/vendor/subcontractor directory (festivals, venues, suppliers, transport/rigging dispatch). | S8.1.4, SUP 3.3–3.4 | — | No |
| R-157 | admin | Approval queue for AI-prepared items: batch approve, preview, 1-hour undo. | AAU, P2.1.2, MKT | — | Later |
| R-158 | admin | Per-operation autonomy levels (auto / notify / approve / human-led); high-value quotes always need approval. ⚑ "95% autonomous" | ABE (4 tiers), MKT, SUP 2.2 | — | Later |
| R-159 | admin | Automated-task monitor: prompt, steps, outcome and cost for each agent run. | UX 4.2, PRD | — | Later |
| R-160 | admin | Agentic "+ / Edit / Insights" badges with dual-input forms (fields plus "agent instructions"). | PRD FR, UX, S8.2 | Ph2 | Later |
| R-161 | admin | Visual drag-drop automation rule builder (50+ triggers / 100+ actions). ⚑ | ABE settings 1, MKT | — | No |
| R-162 | admin | Real-time in-app admin notifications (new lead, payment, dispute). | UX 7 (Realtime), S1.2.3 | — | No (email alerts only) |

### Inventory
| ID | Area | Requirement | Source | Pri | PLAN v1? |
|---|---|---|---|---|---|
| R-163 | inventory | Hybrid tracking: serialized units vs pooled quantities; kits reserve their components. | PLAN 5.3, P5.4 (quantity-based) | — | Yes |
| R-164 | inventory | Import the 2025 inventory sheet through an owner-reviewed CSV. | PLAN 5.5 | — | Yes |
| R-165 | inventory | Maintenance schedules (by usage/calendar), work orders, maintenance cost, checklists. | S4.3.2, UX 4.2, P6.11 | — | Later |
| R-166 | inventory | Purchase cost, depreciation, insurance coverage/claims, warranty status. | S4.3.7, S4.3.6 | — | Later |
| R-167 | inventory | Reorder alerts for consumables (safety stock 10, supplier lead time ~6 weeks). | S4.3.4, SUP 3.1–3.2, P5.4 | — | No |
| R-168 | inventory | Utilization and revenue per item; underperformer report. | S4.3.3, S4.2.9 | — | No |
| R-169 | inventory | Demand forecasting / predictive restock. ⚑ | S4.3.8, S10.2.4, P6.10 | Ph3 | No |
| R-170 | inventory | Condition rating and repair history per unit. | S4.3.6 | — | Partial (check-in notes) |

### Projects / production
| ID | Area | Requirement | Source | Pri | PLAN v1? |
|---|---|---|---|---|---|
| R-171 | projects | Production/installation project management: milestones, Gantt, crew, subcontractors, budget vs actual, change orders, milestone invoicing, permits. | S6.2, S8.1.3, S10.2.5 | — | Cut |
| R-172 | projects | Quotes can carry labor/crew/travel lines and phased deposits for production jobs. | S8.1.5, S6.2.7 | — | Partial (custom lines) |
| R-173 | projects | Contracts and venue layouts retained 7 years. | SUP 3.5 (inferred) | — | No |
| R-174 | projects | Structures content states the engineering/safety basis (PE stamps, rigging safety factor 7:1) only if confirmed. | SUP 1.5, 4.3 | — | No (O12) |

### Media
| ID | Area | Requirement | Source | Pri | PLAN v1? |
|---|---|---|---|---|---|
| R-175 | media | Admin uploads equipment photos to Storage. | S6.3.2, PLAN 5.6 | — | Yes |
| R-176 | media | Automatic image variants and modern formats (next/image). | S6.3.5, ARC 7 | — | Yes |
| R-177 | media | Media library: tags, collections, search, "where used". | S6.3.6, ADM content-hub, MKT | — | No (repo MDX until the v2 CMS) |
| R-178 | media | Private files served only by signed, time-limited URLs. | S6.3.7 | — | Partial (implied by Storage + RLS) |
| R-179 | media | Upload validation (type, size ≤25 MB); hero images 1920×1080. | SUP 4.4, P9.5 | — | Partial |
| R-180 | media | AI alt text, tags and metadata on upload. | S6.3.1 | — | Later |
| R-181 | media | Before/after comparison view for projects. | S6.3.3, S12.1.5 | — | No |
| R-182 | media | Equipment documents (manuals, spec sheets) attached to items. | S6.3.2, S4.1.8 | — | No |

### Communications
| ID | Area | Requirement | Source | Pri | PLAN v1? |
|---|---|---|---|---|---|
| R-183 | comms | Transactional email: booking confirmed, quote sent, payment received/failed, refund, admin alerts, reminders. | S5.1.2, P7.3 | — | Yes |
| R-184 | comms | Branded responsive templates that render in major clients. | S2.4.8, S5.1.6 | — | Yes (React Email) |
| R-185 | comms | Inquiry acknowledgment email. | S9.2.4 | — | Partial (see R-068) |
| R-186 | comms | Log of sent emails with delivery status; retry on failure. | S5.1.5, S2.7.9 | — | No |
| R-187 | comms | SMS reminders/alerts with TCPA consent. | S5.1, ABE, P7.4 | — | Later |
| R-188 | comms | Web push / in-app messages. | PRDR, S2.7.5 | — | No |
| R-189 | comms | Marketing email/newsletter with unsubscribe (CAN-SPAM) and segments. | S5.1.9, S2.7.3 | — | No |
| R-190 | comms | Gemini-generated voice messages, auto-translation and auto-images in emails. ⚑ | S5.1.1, S5.1.3, S10.4.8 | — | No |
| R-191 | comms | Admin communications dashboard and bulk sends. | S5.1.7 | — | No |

### SEO / AI search
| ID | Area | Requirement | Source | Pri | PLAN v1? |
|---|---|---|---|---|---|
| R-192 | seo | Unique title/description, canonical, OG/Twitter tags on every page. | P3 SEO, S9.1.6 | — | Yes |
| R-193 | seo | `sitemap.xml` and `robots.txt` generated. | MKT, P9.4 | — | Yes |
| R-194 | seo | JSON-LD: LocalBusiness/Organization, plus Product, Service, FAQPage, BreadcrumbList. | P3 SEO, S7.1.2, S9.1.6 | — | Partial (LocalBusiness only) |
| R-195 | seo | 301 map from old URLs; Search Console; Google Business Profile updated. | PLAN | — | Yes |
| R-196 | seo | Semantic headings, descriptive alt text, server-rendered content. | S9.1.6, ARC 7 | — | Yes |
| R-197 | seo | "LLMO" basics: entity-rich, factual, citable copy (who/where/what/brands); FAQ answers; consistent NAP. ⚑ "rank #1 in Perplexity/SearchGPT…" | PRDR, S7.1.7, MKT | — | No (automation is cut; the basic content practice isn't specced) |
| R-198 | seo | Location/service-area landing pages. | S7.1.6 | — | No |
| R-199 | seo | Keyword rank tracking, competitor analysis, automated backlink outreach. ⚑ | S7.1.3–5, P6.5–6.7, ABE | Ph1 (REL) | Cut |
| R-200 | seo | AI-search visibility/mention monitoring. ⚑ | S7.1.7, MKT, SCH | — | Cut |
| R-201 | seo | Ongoing local SEO: GBP posts, review requests and responses. | S7.1.6, PRDR | — | Partial (GBP set up once) |
| R-202 | seo | Testimonial/review collection after completed jobs, with admin approval before publishing. | PRDR "Customer Success", S1.3.8 | — | No |

### AI content / automation (v2 territory)
| ID | Area | Requirement | Source | Pri | PLAN v1? |
|---|---|---|---|---|---|
| R-203 | ai | Generate product descriptions, blog drafts and marketing copy from a prompt; human review before publishing. | PRD FR, UX, S10.4.1–2, P6.3 | Ph2 | Later |
| R-204 | ai | Sync Instagram/Facebook media into storage and portfolio (inbound). | PRD FR, ARC 6, ADM, MKT | Ph2/Post | Later |
| R-205 | ai | Create/schedule social posts; assisted replies to comments/DMs; sentiment. | PRD FR, MKT, P6.4 | Post | Later |
| R-206 | ai | AI quote assistant: extract needs from an inquiry → suggest items/kits → admin edits and sends. | ABE sales 4, P6.8, SCN 6 | — | Later |
| R-207 | ai | RAG over catalog, portfolio and policies (pgvector). | S10.1.2–3 | — | Later |
| R-208 | ai | AI platform: typed flows, tracing, cost tracking, eval tests, rate limits. | S10.1, S10.3 | — | Later (Genkit 1.45) |
| R-209 | ai | Customer-facing AI chat/support with escalation to a human. | S10.2.3, S6.1.1 | — | No |
| R-210 | ai | Multimodal generation: product photos, demo videos, voice-overs, multilingual variants. ⚑ | S8.2.1/4, S10.4.2–9 | — | No |
| R-211 | ai | "Autonomous business engine" / 16 agents / multi-agent orchestration. ⚑ | ABE, AAU, S10.2, P6 | — | Cut |
| R-212 | ai | Visual CMS for page content, equipment cards and blog. | PRD FR, UX 4.2 | Ph2 | Later |
| R-213 | ai | Blog authoring, scheduling, publishing. | REL, MKT, P2.3.2 | Ph2 | Later |
| R-214 | ai | Campaigns and content calendar (equipment launch, seasonal). | MKT, ABE, PRD epic 5 | — | Later |
| R-215 | ai | Content "Insights": SEO/readability analysis and suggestions per page. | PRD FR, UX 5, S8.2.3 | — | Later |

### Analytics / BI
| ID | Area | Requirement | Source | Pri | PLAN v1? |
|---|---|---|---|---|---|
| R-216 | analytics | Web analytics with conversion events: inquiry submitted, quote accepted, booking paid. | PRD NFR, S9.1.10 | — | Yes |
| R-217 | analytics | Admin reports: lead funnel by source/type, bookings and revenue by period/category, utilization, quote win rate. | UX 4.2, S8.1.1, P2.4, ABE | — | No |
| R-218 | analytics | Store catalog search terms (including zero-result queries). | S4.1.4, S4.1.10 | — | No |
| R-219 | analytics | A baseline to measure the Brief's "+25% qualified leads in year 1". | BR 5, PRD Goals | — | Yes |
| R-220 | analytics | Social/SEO/LLMO dashboards. ⚑ | UX 4.2, MKT, P2.4.3 | — | Later/Cut |
| R-221 | analytics | Predictive revenue/churn/LTV analytics. ⚑ | REL Ph3, S10.2.7, P6.15 | Ph3 | No |
| R-222 | analytics | Heatmaps and A/B tests on hero/CTAs. | S9.1.10, S9.2.10 | — | No |

### Integrations
| ID | Area | Requirement | Source | Pri | PLAN v1? |
|---|---|---|---|---|---|
| R-223 | integrations | Stripe (Checkout, webhooks, invoices, refunds, Radar, optional Tax). | PRDR, P7.1 | — | Yes |
| R-224 | integrations | Transactional email provider (legacy: Supabase Edge, SendGrid or Gmail; PLAN: Resend). | S5.1, P7.3, S13.1.3 | — | Yes |
| R-225 | integrations | Google Calendar events for pickups, returns, deliveries, maintenance and consultations. | S13.1.1, P7.6 | P2 | Later |
| R-226 | integrations | Google Drive document folders, Meet links, Gmail sending/tracking. | S13.1.2–4, PRDR | — | Later/No |
| R-227 | integrations | Staff sign-in with Google Workspace SSO. | S13.1.8 | — | No |
| R-228 | integrations | Shippo shipping. | P7.5 | P1 | Cut |
| R-229 | integrations | Twilio SMS. | P7.4 | — | Later |
| R-230 | integrations | Instagram/Facebook Graph APIs. | P7.2, MKT | — | Later |
| R-231 | integrations | Accounting export/integration (QuickBooks/Xero). | S4.3.9, S4.2.10 | — | No |
| R-232 | integrations | Partner relisting (Void Acoustics dealer locator): the site shows the dealer status the partner requires. | BR 5, PRD Goals | — | Partial (Brands page; relisting itself is an owner task) |

### Non-functional
| ID | Area | Requirement | Source | Pri | PLAN v1? |
|---|---|---|---|---|---|
| R-233 | nfr | Core Web Vitals at p75: LCP < 2.5 s, INP < 200 ms (legacy said FID < 100 ms), CLS < 0.1, TTFB < 600 ms; Lighthouse perf > 90. | PRD NFR, P8.5, P9.3 | — | Partial (CI checks LCP only) |
| R-234 | nfr | Page load < 2 s; API p95 < 500 ms; DB queries < 100 ms; AI responses < 3 s; error rate < 1%. | CMD, P8.5, P3.1 | — | No (no budgets besides LCP) |
| R-235 | nfr | WCAG AA across the public site **and** admin; zoom to 200%; keyboard and screen reader. | PRD NFR, UX 2, P8.7, OLD 1.3 | — | Yes (axe WCAG 2.2 AA, LH a11y ≥ 95) |
| R-236 | nfr | Security: RLS on every table, server-side authz, Zod validation, CSP/HSTS/security headers, rate limiting, webhook signature checks, upload validation, secrets only in env, dependency scanning. | PRD NFR, S1.5, P9.5 | — | Partial (RLS, webhooks, gitleaks, Renovate yes; headers/rate limiting not specced) |
| R-237 | nfr | PCI: card data never touches EG servers (SAQ-A via hosted Checkout). | PRDR, S3.2.7 | — | Yes |
| R-238 | nfr | Privacy compliance (GDPR/CCPA as applicable): privacy notice, consent, access/deletion requests, data minimization. | OLD prd/474, S2.1.7, S2.5.9 | — | Partial (privacy page only) |
| R-239 | nfr | Cookie consent if non-essential cookies are used. | PLAN | — | Yes |
| R-240 | nfr | Daily encrypted DB backups; restore tested. | P9.1, P9.5 | — | Partial (Supabase Pro 7-day backups decided at Phase 4; no restore test) |
| R-241 | nfr | Error tracking and alerting (error rate > 1%, DB CPU > 80%, storage > 90%). | P9.2 | — | Partial (Vercel/Supabase logs; Sentry optional) |
| R-242 | nfr | Uptime > 99.9%. ⚑ (an aspiration; hosting SLA dependent) | CMD | — | No |
| R-243 | nfr | Automated tests: >80% coverage on critical domain logic, E2E for critical flows, CI required for merge. | CMD, S1.8, P8 | — | Yes (exceeds: pgTAP, Stryker) |
| R-244 | nfr | Scales with traffic without degradation (static/ISR public pages). | PRD NFR | — | Partial (implicit) |
| R-245 | nfr | TypeScript strict, no `any`. | CMD, S1.7 | — | Yes |
| R-246 | nfr | Animations at 60 fps; `prefers-reduced-motion` honored. | PRD NFR, UX 7 | — | Partial |
| R-247 | nfr | Mobile-first responsive layouts, including admin on tablet. | UX 7, OLD 1.4 | — | Yes |
| R-248 | nfr | Email deliverability: SPF/DKIM/DMARC on the sending domain. | S2.4.8, PLAN 6 | — | Yes |
| R-249 | nfr | Production runbook and operator docs (daily, weekly, monthly checks; incident contacts). | P9.6 | — | No |
| R-250 | nfr | No invented business facts: unknown owner data renders `TODO(owner)` and blocks launch. (Most SUP answers are marked "Inference".) | PLAN 10, SUP | — | Yes |

**Counts:** 250 requirements. Yes 86 · Partial 39 · Later 32 · Cut 8 · No 83 · mixed (Later/Cut, Later/No) 2. 18 rows carry the hype flag ⚑. ("No" includes about 30 low-value or hype items that are deliberately parked; see §6.)

---

## 2. Story → requirement map (AC condensed)

| Story | R-ids | Acceptance criteria, condensed |
|---|---|---|
| 1.1 Project setup | R-025, R-243, R-245 | Next 15 + TS strict, Tailwind dark/neon theme, Inter, shadcn, Vitest/Playwright, Husky, Framer/Three/R3F, TanStack Query, Zustand, RHF+Zod. (Stack superseded by PLAN §5.1.) |
| 1.2 Supabase config | R-236, R-243 | Project, email auth, RLS on by default, extensions (uuid, pgcrypto, pg_trgm, unaccent), timezone, FTS, realtime, CORS/rate limits, local CLI, env per stage. |
| 1.3 DB schema | R-047, R-070, R-107, R-111, R-140, R-163, R-199 | 45+ tables: customers/addresses/sessions, cart/orders/order_items/payments, rentals/rental_items (conflict prevention, deposits, late fees), wishlists/notifications/customer_pricing/loyalty, leads/email_sequences/appointments/inquiry_types/google_integrations, equipment/services (FTS), blog/seo_keywords/backlinks, portfolio/testimonials, analytics_daily/competitor_analysis, admin_users/automated_tasks/notifications/audit. |
| 1.4 Auth | R-116–R-121, R-137–R-140 | Customer + admin auth, middleware, roles admin/editor/viewer, permission checks per component, admin user management, MFA for high privilege, brute-force limits, session timeout, password policy, audit of security events, guest checkout, Google/Apple. |
| 1.5 RLS | R-236, R-139 | RLS on all tables; anon reads published equipment/blog/services/portfolio and inserts leads; admin/editor/viewer policies; leads admin-only; drafts hidden; Google tokens and admin table super-admin only. |
| 1.6 API foundation | R-236, R-071, R-143, R-035 | Server/client Supabase clients, repository/service layer, REST routes with validation, lead/equipment/availability/content/analytics/admin/audit endpoints. |
| 1.7 Types | R-245 | Generated DB types, Insert/Update/Select types, JSONB/enums, API response/pagination types, Zod schemas for every entity/form. |
| 1.8 Testing | R-243, R-235 | Vitest + RTL, test DB + seed/factories + isolation, Playwright with POM and video on failure, role test users, API tests, a11y tests, GitHub Actions with coverage gate. |
| 2.1 Registration | R-117, R-118, R-128, R-129, R-132, R-069 | Form (name, email, password, phone, company), password strength, duplicate check, customer row (retail, pending_verification), 24 h verification email, Google/Apple, GDPR consent with timestamps, deletion option, business-domain detection/tax ID, IP rate limit + CAPTCHA, welcome sequence. |
| 2.2 Login | R-117, R-118, R-120, R-121, R-107 | Email/password + remember me, unverified redirect, Google/Apple preserving cart/destination, 5 attempts/15 min, lockout email, new-device alerts, session table, view/revoke sessions, tier info on login, analytics. |
| 2.3 Customer dashboard | R-122, R-123, R-059, R-111, R-133, R-134 | Welcome + tier badge + completion bar, lifetime orders/active rentals/points/credit, active rentals with countdown and extend/report/return actions, activity feed, shortcuts (browse, new booking, reorder, support, refer), recommendations, upcoming returns, loyalty. |
| 2.4 Password reset | R-119, R-120 | Request form (3/h/email), 24 h token, branded email, reset page with strength check, invalidate sessions, confirmation email, audit, CAPTCHA on risk. |
| 2.5 Profile | R-126, R-128, R-129, R-131, R-132 | View/edit name/phone/company, international phone, email change with dual verification, avatar upload/crop, preferences (marketing, notifications, language, timezone, currency), tier/points, sessions, 2FA, deletion, business fields (industry, PO, credit, authorized users), data export JSON/CSV. |
| 2.6 Addresses | R-127, R-052 | Address cards with types (home, business, warehouse, venue, billing), defaults, validation/autocomplete, no deletion if linked to an active rental, delivery instructions (dock, access codes, contact), venue specs (power, access, capacity), CSV import, Google Maps, encrypted, audited. |
| 2.7 Notification prefs | R-128, R-187, R-188, R-189 | Per-type (transactional, marketing, security, operational) × per-channel (email, SMS, push, in-app) toggles; security not disableable; digest/quiet hours/timezone; interest categories; history of sent messages; unsubscribe; GDPR consent. |
| 3.1 Cart | R-103, R-106, R-107, R-108, R-039 | Add to cart with stock check, guest + persistent cart, merge on login, tier/volume/promo pricing, tax estimate, save-for-later, abandonment emails, header count. |
| 3.2 Checkout | R-103, R-104, R-092, R-093, R-101, R-116, R-094, R-095 | Multi-step (shipping, payment, review), saved addresses, shipping rates, Stripe Elements cards/wallets/ACH/3DS, tax by address + exemptions + VAT, T&C checkbox, failure retry, guest checkout, order number, reserve inventory on payment. |
| 3.3 Payment methods | R-100, R-093, R-113, R-112 | List/add/remove/default cards and ACH (micro-deposits), wallets, expiry alerts, separate defaults for purchases vs rentals, business cards/PO, international cards. |
| 3.4 Orders | R-105, R-104, R-098, R-150, R-154 | Order numbers and status flow, customer history/tracking, modify/cancel with refund, admin order console with bulk actions and manual orders, backorders/partials/substitution, carrier labels, partial payments, returns/RMA. |
| 3.5 Pricing tiers | R-107–R-112 | Tiers Retail/Contractor/Dealer/VIP/Enterprise, automatic progression, volume breaks, promo campaigns/codes, contract pricing, tier-gated products, loyalty points, pricing admin with A/B and simulation, multi-currency. |
| 4.1 Catalog | R-031–R-045 | Card grid, name/brand/model/category, sale price + day/week/month rates, availability badge, tier price, filters (category, brand, availability, price, specs), autocomplete search, 360° quick view, gallery zoom, rental calendar, waitlist, detail with docs/reviews/related/compare, cart/wishlist, analytics. |
| 4.2 Rental booking | R-046–R-064 | Availability calendar, packages, duration pricing + tier/volume, deposit/damage protection, delivery/setup pricing by distance, buffer time, substitutes/waitlist, terms + digital signature + download, pickup slots, split payment, deposit hold/release/deductions, confirmation + reminders, modify/extend, analytics. |
| 4.3 Inventory mgmt | R-144, R-147–R-149, R-165–R-170, R-048 | Stock dashboard, location states, condition/inspection, barcode/QR, maintenance schedules/cost/checklists, utilization/ROI, reorder points/suppliers, conflict prevention + buffers, condition photos/damage/warranty, depreciation/insurance, forecasting, accounting integration, KPI reports. |
| 5.1 Communications | R-183–R-191, R-128, R-130 | Gemini-personalized/voice/translated emails ⚑, transactional set (order, shipping, rental, payment, auth), smart notifications, preferences/quiet hours, event triggers + retries, template versioning/A-B, admin comms dashboard/bulk/manual, support tickets/threading, newsletter, GDPR/opt-out/audit. |
| 6.1 Lead generation | R-065, R-074, R-075, R-076, R-077, R-082–R-091 | Per-type forms, AI chat, landing pages, social/phone capture, AI scoring/enrichment, nurture sequences (email/SMS/social), drag-drop pipeline, automated quotes/proposals + e-sign + view tracking, Google Calendar/Meet scheduling, attribution/CPL/ROI, partner leads, lead→customer, referrals. |
| 6.2 Project/production mgmt | R-171, R-172 | Project types (production, install, dome, hybrid), templates, Gantt/critical path, crew/subcontractor allocation, event pre-production/load-in/out, install design/procurement/commissioning, dome permits/engineering/logistics, cost tracking/milestone invoicing/change orders, QC docs, client portal, field mobile app. |
| 6.3 Media mgmt | R-175–R-182, R-136 | Gemini auto-analysis/alt text, equipment images/360°/manuals/videos, project galleries/before-after/docs, customer layout uploads and shared files, variants/WebP, folders/tags/bulk, RBAC + signed URLs + audit, auto-linking, usage analytics. |
| 7.1 SEO/LLMO automation | R-194, R-197–R-201, R-203, R-205, R-213 | Auto blog from trends, LLMO formatting, schema.org/JSON-LD, keyword discovery/rank tracking (incl. AI engines), competitor/backlink analysis, outreach automation, GBP posting/reviews, location pages, AI-search monitoring, content A/B, social automation, lead magnets. ⚑ throughout |
| 8.1 Admin business ops | R-142, R-070, R-074, R-076, R-153, R-156, R-165, R-171, R-217, R-221 | Widget dashboard (revenue, projects, conversion, utilization, cash flow), pipeline stages, AI scoring, nurture, project dashboard, partner/vendor DB, AI quotes with templates, revenue streams/forecast, SEO/LLMO automation, inventory ops, unified customer DB/tickets/loyalty, AI insights. |
| 8.2 Agentic UI | R-160, R-157, R-203, R-210, R-215 | + badge (multimodal create ⚑), Edit badge (AI suggestions, SEO score, pricing), Insights badge (performance, SEO/LLMO), progress indicators, approval workflow/version control/audit for AI content, tutorials. |
| 9.1 Homepage | R-002–R-007, R-009, R-010, R-029, R-192, R-194, R-216, R-222, R-233, R-235 | 3D hero, headline/CTAs, sticky nav with search/cart/account/phone, service sections, dealer badges, featured projects, lead forms/newsletter/social links, JSON-LD, CWV, progressive 3D, service worker, WCAG AA, trust block, equipment showcase, analytics/heatmaps/A-B. |
| 9.2 Contact/inquiry | R-018, R-019, R-036, R-065–R-068, R-072, R-073, R-085, R-088 | Multi-type inquiry with routing, phone/hours/timezone/address/map/department emails/emergency line, dynamic fields (date, venue, budget, company), file upload, scoring + priority + acknowledgment with ticket number, service-area/travel info, equipment prefill, portfolio references, response-time commitments, calendar/meeting integration, analytics. |
| 10.1 Genkit foundation | R-207, R-208 | Genkit + Gemini 2.5 Flash, pgvector retriever/RAG/hybrid search, tools (quote, lead score, DB, comms, inventory), Zod-typed flows with retries, Dotprompt library, AI API with auth/rate limit/streaming, tracing/cost tracking, evals. |
| 10.2 Autonomous ops | R-211, R-074, R-075, R-206, R-209, R-169, R-110 | Autonomous agents for leads, content/SEO, customer service (RAG, escalation), forecasting/maintenance/reordering/pricing, project automation, campaigns, revenue ops/churn, BI, multi-agent supervisor + HITL checkpoints, self-optimizing prompts. ⚑ |
| 10.3 Genkit API layer | R-208 | REST + GraphQL + WebSocket + SSE ⚑, JWT/RBAC/rate limits, React hooks/TanStack, DB triggers/Edge functions, retries/circuit breaker, caching, tracing/cost, versioning, streaming, webhooks/queues/scheduled jobs. |
| 10.4 Gemini content | R-210, R-203 | Blog with images/audio, product photos/videos/AR, video scripts, voice-overs, social campaigns, configurators, brochures/sales decks, manuals/training. ⚑ almost entirely |
| 12.1 Service pages/portfolio | R-011–R-015, R-017, R-027, R-088, R-174 | Events page (festival, corporate, touring; packages; team creds), Structures page (domes, stages, art; engineering; safety certs; case studies), Brands page (dealer badges, certifications), filterable portfolio with details, case studies + PDF, service-specific inquiry + uploads + scheduling, credentials/insurance, motion, trust, CRM/catalog links, sharing. |
| 13.1 Google Workspace | R-225–R-227, R-088, R-083 | Calendar sync and events (pickups, returns, maintenance, consultations), Meet links, Gmail sending/tracking, Drive folders for quotes/contracts, self-serve consultation booking, shared team calendars, Docs contract templates + e-sign, SSO, Google Forms feedback. |
| PHASE1.1–1.10 Route/layout rework | R-141, R-137, R-002 | Route groups for public/auth, real folders for `/admin` and `/customer`, separate public/admin/customer/auth layouts, middleware role redirects, homepage cleanup (no admin content), move admin/auth pages, validation. (Corrected by RTE.) |
| PHASE2 Admin console (5 pages) | R-142, R-157, R-159, R-215, R-153, R-146, R-155, R-152 | AI orchestrator (16 agent statuses, approval queue with undo, activity feed, recommendations), Business ops (pipeline, customers, equipment, rentals next 48 h, calendar), Marketing (content, social, SEO/LLMO, campaigns), Insights (revenue, marketing, ops, predictions), Control (automation levels, assets, integrations, settings, team). |
| PHASE3 Public pages | R-011–R-018, R-031–R-037, R-192, R-194 | Unified equipment-services page (tabs Equipment/Services/Packages, filters, availability, add to cart, book rental, quick view), Events, Structures, Brands, Projects (+ social feed), About, Contact (AI routing, admin + customer email); meta/OG/JSON-LD; <2 s. |
| PHASE4 Customer portal | R-122–R-131 | Dashboard, orders (invoice download, reorder), rentals (tabs, extend, calendar view), quotes (request, countdown, accept/decline, chat, PDF), profile + addresses + tier, payment methods (Elements), settings (prefs, password, 2FA, delete), support (FAQ, tickets). |
| PHASE5 E-commerce | R-103, R-106, R-107, R-110, R-049, R-047, R-167 | Cart (Zustand + DB), checkout, tiers Basic/Pro/Premium (0/5/10%), surge +20%, bulk 5%, coupons, 5-min checkout locks, inventory states, low-stock alerts, realtime availability, audit trail. |
| PHASE6 Genkit flows (16) | R-074, R-206, R-203, R-205, R-199, R-165, R-169, R-217, R-221 | Lead qualification, equipment recommendation, blog, social, SEO, backlinks, competitor, quote, follow-up, inventory optimization, maintenance, fulfillment, rental logistics, BI, customer intelligence, performance; confidence system; RAG. |
| PHASE7 Integrations | R-223, R-224, R-228–R-230, R-225 | Stripe, Instagram/Facebook, SendGrid/Resend, Twilio, Shippo, Google Calendar; integrations dashboard; env checklist. |
| PHASE8 Testing | R-243, R-233–R-236 | >80% coverage on domain logic, API/DB integration tests, E2E critical flows, k6 (p95 < 500 ms), Lighthouse > 90, OWASP ZAP, WCAG 2.1 AA, CI pipeline. |
| PHASE9 Deployment | R-240, R-241, R-236, R-194, R-249 | Prod env, daily backups, Sentry + alerts, performance targets, SEO (robots/sitemap/JSON-LD), security hardening (HSTS, headers, rate limits, Zod, webhook sigs, audits), runbook, launch checklist. |
| OLD 1.2–1.5 (original MVP) | R-005, R-018, R-068, R-070, R-071, R-137, R-031, R-032, R-036, R-028 | 3D hero; contact form (name, email, phone, message, service type) → leads + thank-you; admin login, lead list/detail/status/search/basic analytics; unified `/products` with sale/rent toggle, category filter, search, "Inquire" prefill. |

---

## 3. Pages and flows the docs intend

### 3.1 Public (legacy names → suggested v1 URL)
| Page | Content sections (from the docs) | Notes |
|---|---|---|
| `/` Home | Hero (3D in legacy; video/photo in v1) + 3 CTAs · services overview (sales, rentals, production, installs/domes) · brands/dealer strip · featured projects · client types · trust (certs, logos, testimonials, stats) · equipment showcase · social feed (v2) · newsletter (no) · contact strip with phone/hours | S9.1, UX 4.1, P3 |
| `/rentals` (+ `/rentals/[category]`, `/rentals/[slug]`) | Category nav · filters/search · cards (image, brand/model, rate, availability badge, Book / Request quote) · detail (gallery, specs, docs, kit contents, date picker, availability, price breakdown, book or quote) | Legacy names conflict: `/equipment-services` (P3.1/ABE), `/products` (OLD), `/equipment` (AUTH/RTE), `/sales` + `/rentals` (ARC) |
| `/sales` | Inquiry-only sales hub: brands carried, how purchasing works, "request a price" form | PLAN; legacy wanted a cart |
| `/events` (Events & Production) | Hero · categories (festival, corporate, touring, weddings) · service tiers · past-events gallery (filterable) · testimonials · production inquiry CTA | P3.2, S12.1.1 |
| `/structures` (Structures & Installations) | Hero (dome) · types (geodesic domes, stages, art installs, truss/rigging, lighting grids) · process (site survey → design/engineering → fabrication → install) · safety/compliance · case studies · inquiry CTA | P3.3, S12.1.2 |
| `/brands` | Dealer badges/logo grid · brand spotlights · "view gear" → filtered catalog · partner testimonials | P3.4, S12.1.3 |
| `/projects` + `/projects/[slug]` | Filter (type, industry, scale, tags) · cards · detail (scope, challenge, solution, outcome, media, gear used, testimonial) | P3.5, S12.1.4–5 |
| `/about` | Story · mission/sustainability values · team · timeline · certifications/awards · service-area map · CTA | P3.6 |
| `/contact` | Inquiry form (type-driven fields + upload) · phone/hours/timezone · address/map · response times · emergency line · thank-you state | P3.7, S9.2 |
| `/faq` | Rental/deposit/pickup/policy Q&A | P4.8 (implied; not in PLAN) |
| `/blog` (v2) | List + post | AUTH, REL |
| `/legal/privacy`, `/legal/terms`, `/legal/rental-agreement`, `/legal/cancellation` | Owner/lawyer text | PLAN |
| External | Merch store link | PRD FR6 |

### 3.2 Booking / checkout flows
- **Self-serve dry hire (v1):** item → dates/times → availability → server price (rate, deposit, waiver, tax) → 15-min hold → contact details/magic link → clickwrap agreement → Stripe Checkout (full or deposit, card saved with consent) → webhook confirms → confirmation page + email → vetting queue if first-time/over threshold → reminders 3 days/1 day/day-of → check-out → check-in (condition, photos) → damage/late charge if any → balance invoice.
- **Quote → booking (v1):** inquiry → lead → admin quote builder (catalog/kits/custom lines) → email link → customer views, accepts, agrees → deposit via Checkout → reservation through the same engine → balance invoice.
- **Legacy-only flows not in v1:** sales cart → multi-step checkout → shipping → returns (cut); consultation booking via Calendar/Meet (v2); extension request (v2); waitlist; substitutions.

### 3.3 Auth
Legacy: `/auth/login`, `/auth/signup`, `/auth/reset`, verification landing; email/password + Google/Apple; role redirect (admin → `/admin`, customer → `/customer`). v1: magic link for customers; email+password+TOTP (or magic link+TOTP) for admins; `proxy.ts` + `getClaims()`.

### 3.4 Customer portal (legacy `/customer/*`)
Dashboard · Rentals/Bookings (upcoming/active/past, detail) · Quotes (request, view, accept, decline, PDF, chat) · Orders (sales; cut) · Invoices/payments · Agreements · Profile (+ addresses) · Payment methods · Settings (notifications, password, 2FA, privacy, delete) · Support (FAQ, tickets). v1 keeps bookings, quotes, invoices, agreements, profile.

### 3.5 Admin: five conflicting legacy information architectures
1. OLD: `/admin/login`, `/admin/dashboard`, `/admin/leads`.
2. ARC: `/(admin)/dashboard`, `/(admin)/content` (CMS).
3. ADM (8): dashboard · marketing · content-hub · sales · equipment · operations · analytics · settings.
4. ABE (8): same as ADM but with `media` in place of content-hub. MKT adds `/admin/marketing/{social,campaigns,automation}`, `/admin/content`, `/admin/seo`, `/admin/media-library`.
5. AAU/P2 (5): `/admin` (AI orchestrator) · business · marketing · insights · control. What RTE actually built (9): `/admin`, business, control, customers, insights, inventory, marketing, orders, rentals.

**Suggested v1 admin IA** (fits PLAN scope): `/admin` (today: pickups/returns, overdue, approvals, new leads) · `/admin/bookings` (list, detail, manual booking/hold, refunds, check-out/in) · `/admin/calendar` · `/admin/quotes` · `/admin/leads` · `/admin/customers` · `/admin/inventory` (equipment, kits, units, maintenance status) · `/admin/approvals` (renter vetting) · `/admin/settings` (alert recipients, read-only business facts). v2 adds `/admin/content`, `/admin/marketing`, `/admin/ai` (task monitor, approval queue), `/admin/reports`.

### 3.6 Admin flows named in the docs
Add equipment (manual; the AI-assisted version is v2) · quote build/send · lead triage (status, notes) · approve renter · check-out/check-in with photos · refund/cancel · handle dispute · (v2) generate copy with approval, social sync review, publish blog, campaign launch, approval-queue batch approve with undo.

---

## 4. Non-functional targets

| Target | Value | Source | In PLAN? |
|---|---|---|---|
| Core Web Vitals | LCP < 2.5 s, FID < 100 ms (now INP < 200 ms), CLS < 0.1, TTFB < 600 ms | P8.5, P9.3, PRD NFR | LCP only (Lighthouse CI) |
| Lighthouse | perf > 90, a11y > 90 | P8.5/8.7, P9.3 | a11y ≥ 95; perf not gated |
| Page load | < 2 s | CMD, P3.1, P8 | No |
| API latency | p95 < 500 ms; failure < 1% | P8.5 (k6) | No |
| DB query | < 100 ms | P8.5 | No |
| AI response | < 3 s | CMD, P8 | v2 |
| Animation | 60 fps; battery-aware; hardware-accelerated | PRD NFR, UX 7 | Partial |
| Accessibility | WCAG AA (2.1 in P8; PLAN uses 2.2 AA) for site + admin; keyboard; screen reader; 200% zoom; contrast | PRD NFR, UX 2, P8.7, OLD 1.3 | Yes |
| Security | Encryption in transit and at rest; RBAC; RLS on all tables; HSTS + security headers; rate limiting; Zod on all inputs; upload validation; webhook signature verification; npm audit/Dependabot; 1 h access tokens / 7 d refresh; failed-login monitoring; security contact | PRD NFR, S1.5, P9.5 | Partial (headers, rate limiting, upload policy, security contact missing) |
| PCI DSS | Stripe handles cards | PRDR, S3.2.7, CMD | Yes (SAQ-A) |
| GDPR / CCPA | Consent records, export, deletion, retention policy, opt-outs | OLD prd/474, S2.1.7, S2.5.9, S5.1.10 | Privacy page only |
| Marketing law | Unsubscribe in marketing email (CAN-SPAM); TCPA consent for SMS | S2.7.9, PLAN | SMS consent noted (v2) |
| Retention | Contracts/layouts 7 years (inferred) | SUP 3.5 | No |
| Reliability | > 99.9% uptime; automatic error recovery | CMD | No |
| Backups | Daily, encrypted | P9.1/9.5 | Phase 4 decision (Supabase Pro 7-day) |
| Monitoring | Sentry; alerts: error > 1%, DB CPU > 80%, storage > 90% | P9.2 | Logs; Sentry optional |
| Testing | > 80% critical-path coverage (CMD also says > 95%, contradicting itself); E2E critical flows; CI gate | CMD, S1.8, P8 | Yes |
| SEO | Meta/OG, sitemap, robots, JSON-LD (LocalBusiness, Product, Service), alt text, server rendering | P3, P9.4 | Partial |
| Media | Hero 1920×1080; uploads ≤ 25 MB; WebP | SUP 4.4, ARC 7 | Partial |
| Support SLA | 2 h max response for high-priority after-hours tickets (inferred) | SUP 4.2 | No |

---

## 5. Gaps and contradictions

### 5.1 Contradictions between legacy docs
1. **Scope/phasing.** The Brief puts e-commerce, inventory DB and AI out of MVP scope. The PRD release plan puts e-commerce and the portal in Phase 3. `prd/release-plan.md` and `epic-list.md` put *all* AI automation in MVP ("maximum automation"). Stories 3.x and PHASE5 build a full sales cart. PLAN D5 follows the Brief/PRD reading.
2. **Admin IA:** five incompatible structures (§3.5); none is authoritative.
3. **Catalog URL:** `/equipment-services` (unified) vs `/products` vs `/equipment` vs separate `/sales` + `/rentals`.
4. **Customer tiers:** Retail/Contractor/Dealer/VIP/Enterprise (S3.5) vs retail/contractor/dealer/vip/platinum (AUTH) vs Basic/Pro/Premium by lifetime spend $0/$5k/$20k at 0/5/10% (P4.5, P5.3) vs VIP 15% / Contractor 8% (SUP 2.5, inferred).
5. **Human-approval threshold for quotes:** > $10k (ABE tier 3) vs ≥ $50k (SUP 2.2, "aligned with Genkit HITL"); AAU's examples queue $8.9k quotes.
6. **Checkout hold:** 5 min (P5.4) vs PLAN 15 min.
7. **Deposit model:** authorization hold with auto-release (S4.2.7) vs PLAN charge-then-refund (7-day authorization limit).
8. **Reminder cadence:** pickup 3d/1d/day-of and return 2d/1d/day-of (ABE) vs PLAN 3/1/day-of for both.
9. **Social sync interval:** every 30 min (ADM, ABE) vs every 6 h (MKT).
10. **Email channel:** Supabase Edge Functions (S5.1, PRDR) vs SendGrid (ABE) vs Gmail API (S13.1.3) vs SendGrid/Resend (P7.3). PLAN: Resend.
11. **Payment UI:** Stripe Elements + saved-card UI (S3.2/3.3/P4.6) vs PLAN hosted Checkout.
12. **Admin roles:** admin/editor/viewer (S1.4) vs super_admin/admin/manager (AUTH) vs Admin/Manager/Staff/Viewer (ABE) vs PLAN single `is_admin`.
13. **Customer auth:** password + social + reset (S2.x, UX) vs PLAN magic link.
14. **Inquiry types:** four different lists (S9.2.1; P3.7 Quote/Rental/Event/General; OLD sales/rentals/production; PLAN's seven).
15. **Lead stages:** New/Contacted/Qualified/Converted/Lost (OLD) vs inquiry/qualification/proposal/negotiation/closed (S8.1.2) vs hot/quoted/closing soon (P2.2.1).
16. **Social media timing:** PRD FR treats it as a core requirement; `prd/requirements.md` marks it POST-MVP and adds "[MVP] manual media management".
17. **Structures page content:** domes/art installations/stages (S12.1.2, SUP) vs stages/trusses/rigging/lighting grids (P3.3).
18. **Brands:** VOID/Midas (SUP, BR) vs JBL/Chauvet/Shure examples (P3.4, SCN). The owner list (O11) decides.
19. **Rate periods:** day/week/month rates (S4.1.2, P5.3) vs one "PRICE" column in the inventory sheet (PLAN 5.5).
20. **Framework versions:** Next 14 + Tailwind 3 (ARC, PRDR) vs Next 15 (CMD, stories). Both are superseded by PLAN (Next 16.5, Tailwind 4).
21. **Test coverage:** CMD says both ">80% for critical paths" and ">95% test coverage".
22. **SUP "facts" are mostly marked "Inference"** (margins, tier names, discounts, SLA, safety factor, retention, the subcontractor email `dispatch@external-logistics.com`, which is fake). None may be used as facts without owner confirmation (PLAN §10, R-250).
23. **Workflow:** the user now asks for GitHub Spec Kit specs, but PLAN D3 says "Superpowers only; no Spec Kit" (global `uv tool install` refused; a one-off `uvx` run would work). The feature list in §6 works either way: as Spec Kit `specs/NNN-name/spec.md` or as PLAN's `docs/specs/NNN-*.md`. The coordinator should settle this with the owner.

### 5.2 Requirements PLAN does not cover at all (worth deciding before specs are written)
- **Inquiry quality:** spam/bot protection (R-069), type-specific fields (R-066), submitter acknowledgment with reference (R-068/185), rule-based priority (≥$50k, ≤30 days) and per-type routing (R-072/073), lead status workflow (R-070), UTM capture on leads (R-091), inquiry prefill from equipment (R-036).
- **Quote details:** expiry, decline, PDF (R-079), templates (R-077), Q&A thread (R-080).
- **Booking edge cases:** overdue-return notice and handling (R-057), admin edit of a booking with repricing (R-151), customer change before pickup (R-058), add-on items (R-063), substitutions/alternative dates (R-060), waitlist (R-038).
- **Admin:** a "today" dashboard spec (R-142), basic reports: utilization, revenue, lead funnel (R-168/217), CSV export (R-154), staff roles beyond one admin flag (R-139), vendor/subcontractor directory (R-156), reorder alerts for consumables (R-167).
- **Customer:** notification/marketing preferences (R-128), privacy rights (export/delete) (R-129), support/FAQ (R-030/130), payment-method management (R-100, Stripe customer portal is cheap).
- **SEO beyond basics:** Product/Service/FAQ JSON-LD (R-044/194), entity-rich "LLMO-friendly" copy guidelines (R-197), service-area landing pages (R-198), testimonial collection (R-202), touring-package content (R-023), portfolio sustainability/dome/art taxonomy (R-016), equipment docs (R-182).
- **NFR:** security headers/CSP and API rate limiting (R-236), performance budgets other than LCP (R-234), backup restore test (R-240), uptime/alerting targets (R-241/242), runbook (R-249), document retention policy (R-173), email log/retry (R-186).

### 5.3 Legacy requirements PLAN deliberately drops (confirm with owner)
Sales cart, shipping and returns (R-103–105, R-228) · project/production management (R-171) · competitor, backlink and LLMO automation (R-199/200) · autonomous engine (R-211) · multimodal generation (R-210) · surge pricing (R-110) · multi-currency (R-112) · social login and passwords (R-117–119).

---

## 6. Proposed feature specs (NNN-name)

Order follows PLAN §6 Phase 3 where one exists. "Deps" lists spec numbers.

| # | Spec | R-ids | Deps | Phase |
|---|---|---|---|---|
| 000 | `000-design-tokens-and-shell`: theme tokens, header/nav/footer, phone/CTA rails, motion with reduced-motion, a11y baseline | R-001–003, R-025, R-026 (light), R-235, R-246, R-247 | — | v1 launch |
| 001 | `001-data-foundation`: baseline migration, RLS + pgTAP, `is_admin`, generated types, owner-facts config, inventory review-CSV import | R-047 (schema), R-135, R-163, R-164, R-236 (RLS), R-245, R-250 | — | v1 launch |
| 002 | `002-public-service-pages`: home, events, structures, brands, projects (+ detail, taxonomy), about, FAQ, legal, merch link; MDX content model | R-004, R-006, R-007, R-011–R-017, R-019, R-020, R-023, R-024, R-030, R-174 | 000 | v1 launch |
| 003 | `003-catalog`: categories, list, detail, filters, search (trigram), availability badge, kits display, quote-only flag, photo pipeline | R-021 (catalog), R-031–R-035, R-037, R-042, R-043, R-045, R-175, R-176, R-182 | 001, 000 | v1 launch |
| 004 | `004-inquiry-and-leads`: type-driven form, upload, Turnstile/rate limit, acknowledgment + owner alert, UTM capture, rule-based priority, item prefill, admin lead list/detail/status/notes | R-036, R-065–R-073, R-089, R-091, R-136, R-179, R-185 | 001, 003 | v1 launch |
| 005 | `005-auth-and-access`: `proxy.ts`/`getClaims`, customer magic link, admin login + TOTP, route spaces | R-116, R-120, R-137, R-138, R-141 | 001 | v1 launch |
| 006 | `006-admin-inventory`: equipment/kits CRUD + retire, units/pools, repair/maintenance status, location state, condition history | R-143, R-144, R-149, R-170 | 001, 005 | v1 launch |
| 007 | `007-availability-engine`: reservations table, gist exclusion + pooled locking, turnaround buffers, holds with expiry, manual bookings, maintenance blocks; concurrency property tests | R-035, R-047, R-048, R-049, R-145, R-163 | 001, 006 | v1 launch |
| 008 | `008-pricing-engine`: period rules, multi-day/weekend, deposit %, waiver %, late fees, tax hook; integer cents | R-050, R-051, R-062, R-101, R-115 | 001 | v1 launch |
| 009 | `009-agreements-and-renter-vetting`: versioned agreement clickwrap, approval queue, ID/COI upload, restricted-gear rule | R-043, R-053, R-061, R-083 (clickwrap) | 001, 005 | v1 launch |
| 010 | `010-self-serve-booking-checkout`: date/time picker → availability → price → hold → Checkout (full/deposit, saved card consent) → confirmation | R-046, R-052 (pickup), R-054, R-056, R-092, R-116 | 003, 007, 008, 009 | v1 launch |
| 011 | `011-payments-webhooks-refunds`: idempotent webhooks (completed, expired, failed, refunded, dispute), balance invoices, refunds/cancellations, off-session damage/late charges, Radar | R-055, R-064, R-094–R-099, R-102, R-223, R-237 | 010 | v1 launch |
| 012 | `012-quote-to-booking`: admin quote builder (catalog, kits, custom labor/crew/travel lines), expiry, email link, accept/decline, PDF, deposit, reservation via engine | R-076, R-078, R-079, R-081, R-172 | 004, 007, 008, 009, 011 | v1 launch |
| 013 | `013-customer-portal`: dashboard, bookings, quotes, invoices, agreements, profile, Stripe customer-portal link for cards | R-100, R-122–R-126, R-135 | 005, 010, 012 | v1 launch |
| 014 | `014-notifications-and-reminders`: Resend + React Email templates, booking/quote/payment/admin alerts, 3d/1d/day-of reminders, overdue notice, send log, SPF/DKIM/DMARC | R-057, R-183, R-184, R-186, R-224, R-248 | 010, 011, 012 | v1 launch |
| 015 | `015-admin-operations`: today dashboard, bookings list/detail, booking edit with repricing, calendar (read-only), check-out/in with photos, customer record, CSV export | R-142, R-146, R-147, R-150, R-151, R-153, R-154 | 006, 007, 011 | v1 launch |
| 016 | `016-seo-analytics-launch`: metadata/OG, sitemap/robots, JSON-LD (LocalBusiness, Product, Service, FAQ, Breadcrumb), entity-rich copy guide, 301 map, Search Console/GBP, GA4/Vercel events, cookie consent | R-044, R-192–R-197, R-216, R-219, R-232, R-239 | 002, 003, 004 | v1 launch |
| 017 | `017-launch-hardening`: security headers/CSP, API rate limits, upload policy, monitoring/alerts, backups + restore drill, perf budgets, runbook, privacy notice and request handling | R-233, R-234, R-236, R-238, R-240, R-241, R-244, R-249 | all v1 | v1 launch |
| 018 | `018-staff-roles-and-audit`: roles (owner/staff/viewer), permissions, staff management, audit log | R-139, R-140 | 005 | v1.1 |
| 019 | `019-customer-self-service-plus`: change before pickup, extension requests, add-ons, notification/marketing prefs, data export/delete, support tickets | R-058, R-059, R-063, R-128, R-129, R-130 | 013, 014 | v1.1 |
| 020 | `020-asset-lifecycle`: maintenance schedules/work orders, depreciation, insurance/warranty, consumable reorder alerts, vendor/subcontractor directory | R-156, R-165, R-166, R-167 | 006 | v1.1 |
| 021 | `021-reports`: lead funnel, revenue, utilization, quote win rate, search-term log | R-168, R-217, R-218 | 015, 016 | v1.1 |
| 022 | `022-pricing-tiers-and-promos`: customer tiers (owner-defined), coupons, volume discounts, contract pricing | R-106, R-107, R-108, R-109, R-111 | 008 | v1.1 |
| 023 | `023-scheduling-and-sms`: Google Calendar events and consultation booking, TCPA-consented SMS reminders | R-088, R-187, R-225, R-226 (Meet), R-229 | 014 | v1.1 |
| 024 | `024-cms-blog-media-library`: CMS for pages/projects/testimonials, blog, media library, testimonial collection, service-area landing pages, newsletter | R-010, R-022, R-177, R-181, R-189, R-198, R-202, R-212, R-213 | 002 | v1.1 / v2 |
| 025 | `025-ai-platform`: Genkit flows, RAG (pgvector), approval queue with undo, per-operation autonomy levels, task monitor, cost/eval tracking | R-157, R-158, R-159, R-207, R-208 | 018 | v2 AI |
| 026 | `026-ai-sales-assist`: lead scoring/summary, quote assistant, follow-up nudges, nurture sequences | R-074, R-075, R-082, R-206 | 025, 012 | v2 AI |
| 027 | `027-ai-content-and-agentic-ui`: +/Edit/Insights badges, copy generation with review, SEO insights, AI alt text | R-160, R-180, R-203, R-215 | 025, 024 | v2 AI |
| 028 | `028-social-sync-and-publishing`: Meta API inbound sync into portfolio/media, scheduled posting, assisted replies | R-008, R-204, R-205, R-230 | 025, 024 | v2 AI |
| 029 | `029-marketing-campaigns`: equipment-launch/seasonal campaigns, content calendar, local SEO/GBP posting/reviews | R-201, R-214 | 027, 028 | v2 AI |

**Parked (not specced unless the owner asks):** sales cart/shipping/returns (R-103–105, R-228); project/production management (R-171); 3D hero (R-005, v2 polish); 360° renders, compare, wishlist, waitlist, reviews (R-028, R-038–041); AI chat (R-209); competitor/backlink/AI-search monitoring (R-199, R-200, R-220); autonomous engine and multimodal generation (R-210, R-211); surge pricing, multi-currency, PO/net terms, subscriptions (R-110, R-112–114); social login/passwords/sessions/2FA for customers (R-117–119, R-121, R-131); business accounts, referrals, recommendations (R-132–134); predictive analytics, heatmaps/A-B (R-169, R-221, R-222); Workspace SSO, accounting (R-227, R-231); push/in-app (R-188, R-162); automation rule builder (R-161); barcode scanning (R-148).
