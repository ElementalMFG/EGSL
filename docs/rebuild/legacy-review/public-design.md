# Design blueprint: the old EG Sound & Lighting public site

Sources: the old code, the running copy (3999), and screenshots at 1440 and 390. "Measured" means read from the browser.
Paths are relative to `/home/dylan/projects/EG Sound and Lighting/apps/web` ("OLD") unless they start with `NEW/` = `/home/dylan/projects/eg-platform`.
Captures: `shots/` and `review/pd/` in this scratchpad. Copy quoted from the old site shows layout only; its facts are invented unless `NEW/docs/rebuild/business-facts.md` has them.

**Limits.** The copy has no database, so signed-in states and real catalog data were not seen live. The catalog was measured with sample replies. No accessibility scan was run; contrast ratios are calculated.

## 1. The idea in one paragraph

A black, club-like page. A very large, very heavy, centred title glows and slowly breathes, while small bright dots drift up around it. Purple, green and cyan haze sits behind everything. Colour comes in gradients, and each equipment type has its own. Sections are full-width, centred and separated by thin glowing lines. Cards are dark glass with a thin coloured edge that brightens, grows and glows when you point at it. Every page ends with one clear invitation.

The original written intent is in `/home/dylan/projects/EG Sound and Lighting/docs/UI_UX Specification.md`: "dark, premium theme with vibrant EDM-like accents and fluid animations", with an interactive 3D hero, parallax and 3D dome renders. Most of that was never built.

## 2. Foundations

### 2.1 Colour (`tailwind.config.js:26-98`, `app/globals.css:42`)

| Role                                  | Value                                  |
| ------------------------------------- | -------------------------------------- |
| Page / text                           | `#000000` / `#fafafa`                  |
| Card, pop-up panel                    | `#0a0a0a`                              |
| Muted fill, input and default borders | `#262626`                              |
| Muted text                            | `#a3a3a3`                              |
| Inner tiles, "regular" card borders   | gray-900 `#111827`, gray-800 `#1f2937` |
| Neon green (lead)                     | `#00ff88`                              |
| Neon "blue" (looks cyan)              | `#06b6d4`                              |
| Neon purple                           | `#8b5cf6`                              |
| Neon orange                           | `#ff8500`                              |
| Neon pink                             | `#ff0080`                              |
| Neon yellow                           | `#ffff00`                              |
| `primary`                             | `#000000` (a defect, see 7)            |
| `neon-cyan`                           | **never defined** (a defect, see 7)    |

Gradients, all 135deg:

| Name                | From, to             | Used for                                                     |
| ------------------- | -------------------- | ------------------------------------------------------------ |
| `gradient-neon`     | `#00ff88`, `#06b6d4` | brand tile, titles, main button, staging, effects, DJ, power |
| `gradient-audio`    | `#8b5cf6`, `#06b6d4` | audio, video, "Professional Services" heading                |
| `gradient-lighting` | `#ff8500`, `#ffff00` | lighting, rigging, "Live System Status" heading              |

`mesh-dark`, the haze: three radial gradients at 10% strength, each fading to nothing at 50%. Purple `rgba(139,92,246,.1)` at 20% 50%; green `rgba(0,255,136,.1)` at 80% 20%; cyan `rgba(6,182,212,.1)` at 40% 80%. It is painted once over the whole page height, and again on the home hero. That is why a long page shifts from green (top right) to purple (middle left) to blue (lower down).

Recipes used everywhere:

- Coloured edge: 2px at 20% (tiles), 30% (featured cards and panels), 50-60% on hover.
- Coloured fill: 5% (tiles), 10% (icon chips).
- Tinted panel: `bg-gradient-to-br from-X/10 to-transparent`, 2px X/30 edge.
- Section divider: 1px green at 20%.

### 2.2 Type

Inter only. `html { font-size: 80% }` (`globals.css:83`) makes 1rem 12.8px, so body text is 12.8/19.2px and tile labels about 11.2px. That is too small, but it is why the titles feel so huge.

| Element               | Desktop                 | Phone  | Weight        |
| --------------------- | ----------------------- | ------ | ------------- |
| Home H1               | 102.4px, line-height 1  | 48px   | 900           |
| Inner H1              | 57.6px                  | 38.4px | 700           |
| Home H2               | 48px                    | 28.8px | 700           |
| Inner H2              | 28.8 to 38.4px          | 24px   | 700           |
| Lead text             | 16 to 19.2px, `#a3a3a3` | 16px   | 400-500       |
| Stat number           | 24px                    | 24px   | 700; home 900 |
| Menu, labels, buttons | 11.2px                  | same   | 500           |
| Hero buttons          | 14.4px                  | same   | 700           |

Ratio to keep: home title is **8 times** body text, inner title 4.5 times. With 16px body text on the new site, an 8:1 title would be 128px; about 96 to 112px keeps the feel.

### 2.3 Space, corners, depth

- Container centred, 16px side padding, maximum 1400px. Home sections 76.8px top and bottom; hero of inner pages 77px top and 38px bottom; inner sections about 38 to 51px.
- Corners: buttons 4.4px, cards 6.4px, home tiles 9.6px, badges fully round.
- Shadows: card `0 8px 32px rgba(0,0,0,.3)`, hover `0 12px 48px rgba(0,0,0,.4)`.
- Glow: configured as `0 0 20px` at 30%, but **rendered at full strength**, `0 0 20px rgb(0,255,136)` (measured), because `shadow-neon-green` is also a shadow colour. The strong halo is what people saw. `glow-intense`: `0 0 30px rgba(0,255,136,.6)`.

### 2.4 Base parts (`components/ui/`)

- **Button** (`button.tsx`): main = gradient-neon, black text, hover grows 5% with green glow; second = 2px green outline and green text, hover fills green with black text and the intense glow; third = plain text. Also `audio` and `lighting` gradient versions. 300ms on all.
- **Card** (`card.tsx`): `#0a0a0a`, 1px edge, 4px background blur, deeper shadow on hover.
- **Badge**: small bold pill. **Tabs**: compact grey strip, icon plus label, active tab black. **Accordion**: chevron turns 180 degrees, 200ms.
- **Dialog**: black veil at 80%, fade and zoom from 95%, 200ms. **Side sheet** (cart): from the right, 500ms in, 300ms out.

## 3. Motion

| What moves                                  | Trigger          | Detail                                                                                                                                                                                                        |
| ------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sparkles (home), `hero-block.tsx:89-112`    | always           | 50 round dots, 3.2px, `#00ff88`, random places. Each: y -20 to -100px, opacity 0-1-0, scale 0-1-0; 2 to 5s; start delay 0 to 2s; ease-out; endless                                                            |
| Title glow (all big titles)                 | always           | `drop-shadow` 10px at 30% to 20px at 70% green, 2s ease-in-out, back and forth                                                                                                                                |
| Pulse (hero badge, Get Started, "Featured") | always           | opacity 1 to .7 to 1, 2s, cubic-bezier(.4,0,.6,1)                                                                                                                                                             |
| Hero entrance                               | load             | block y 50 to 0 over 1s. Then badge springs from 0 (delay .2, stiffness 200); title y 30 to 0 (.4, .8s); subtitle fade (.6, .8s); pills (.8, .6s); buttons (1.0, .6s); stats (1.2, .8s); scroll cue (2.0, 1s) |
| Scroll cue                                  | always           | circle and chevron, y 0-10-0, 1.5s ease-in-out                                                                                                                                                                |
| Header                                      | load             | y -100 to 0, .5s                                                                                                                                                                                              |
| Header background                           | scroll past 10px | clear to black 80% + 12px blur + green line, 300ms                                                                                                                                                            |
| Logo tile                                   | hover            | scale 1.1, rotate 5 degrees, .2s                                                                                                                                                                              |
| Drop-down panel                             | hover or press   | zoom from 90%; contents slide sideways between menus                                                                                                                                                          |
| Home tiles and service cards                | hover            | scale 1.05, border 20% to 60%, full glow, label turns green or purple, 300ms                                                                                                                                  |
| Home stat number                            | hover            | scale 1.05, spring 300                                                                                                                                                                                        |
| Product card                                | hover            | scale 1.02, y -5, .2s; edge, title and glow take the type's colour; photo scale 1.05 over 700ms                                                                                                               |
| Card lists on inner pages                   | load             | y 20 to 0 and fade, each .1s after the last (.15s for case studies)                                                                                                                                           |
| Photos in cards                             | hover            | scale 1.05, 500ms (projects 300ms)                                                                                                                                                                            |
| Contact FAQ                                 | press            | height and fade, .3s                                                                                                                                                                                          |
| Every card and button                       | load             | small slide-up or scale-in, about .3s                                                                                                                                                                         |

Measured on home: 53 endless animations (50 dots, 2 pulses, 1 glow). There was **no** scroll-triggered motion on live pages, and no reduced-motion handling on the framer-motion effects. Unused recipes for it exist in `lib/animation-presets.ts`.

### The switched-off 3D scene (`components/blocks/Hero3DScene.tsx`, `hero-block.tsx:118`)

Off because React Three Fiber 8 crashed under Next 15 (`THREE-JS-DISABLED-TEMP.md`). It would have sat behind the title at 30% opacity. Contents: camera at z 5, field of view 60; slow automatic turn (speed 1), no zoom; "city" environment light, ambient .5, one spotlight; and a floating cloud of **100 sparkles** (scale 10, size 2, speed .4) in the page's colour: green, or purple, orange and blue for the audio, lighting and stage versions. There were no models, stage or beams. **This is the "subtle sparkling three.js animation" to rebuild.**

## 4. Shell

### Header (`components/ui/eg-navigation.tsx`)

Fixed, 51px high. Left: 26px gradient tile "EG" in black, "EG Sound & Lighting" bold, "Professional A/V Solutions" small. Right: cart icon (opens drawer), Sign In (`/login`), gradient pulsing Get Started (`/signup`). Signed in: name menu with name, email, tier badge, Dashboard, Profile, Sign Out.

Centre menu, each item on its own black pill:

| Item                                | Panel                                                                                                                   |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Audio Equipment (purple "New" pill) | 500px, 2 columns. Tall purple-to-cyan panel with title and one sentence, then PA Systems, Microphones, Mixers, Speakers |
| Lighting Systems                    | Same with orange-to-yellow panel: LED Fixtures, Moving Heads, Control Systems, Special Effects                          |
| Stage & DJ                          | 400px, one column, no gradient panel: Staging, Rigging, Curtains & Drapes                                               |
| Services                            | `/equipment-services`                                                                                                   |
| Contact                             | `/contact`                                                                                                              |

Each entry has a title and a one-to-two-line description. All entries in a menu go to the same address (`/equipment?category=audio`, `lighting` or `stage`). The menu disappears below 768px with nothing in its place. At 820px the row runs to 862px, so "Get Started" is cut off. Events, structures, projects, brands, about and quote are in no menu.

An unused second header is in `components/shared/EGNavigation.tsx` (icons, search, wishlist).

### Footer (`components/ui/footer.tsx`)

Black, 1px gray line, 4 columns (2 on tablet, 1 on phone): brand and contact lines; Company (About, Services, Equipment, Contact); Support (FAQ, Rental Terms, Shipping, Returns); Follow Us (4 icons). Bottom row: copyright, Privacy Policy, Terms of Service. Links turn green on hover. Address, phone and email are invented.

## 5. Pages

### 5.1 Home `/` (`app/(public)/page.tsx`, `components/blocks/hero-block.tsx`)

Purpose: impress, then send people to equipment, sign-up or contact. Height 2743px desktop, 4127px phone.

1. **Hero**, one full screen, all centred, 25.6px between rows:
   - outlined green pill with a lightning icon, "Professional Grade Equipment";
   - title on two lines: "EG SOUND" green-to-cyan, "& LIGHTING" white, both with green glow;
   - one-line subtitle "Cutting-edge audio, lighting, and stage equipment";
   - four small outlined boxes: Professional Grade, 24/7 Support, Nationwide Delivery, Expert Installation;
   - three buttons: Get Started (`/signup`), Explore Equipment (`/equipment`), Watch Demo (does nothing). Signed in: Go to Dashboard, Browse Equipment;
   - four stat boxes, 2 then 4 columns, big green numbers;
   - scroll cue, which overlaps the stat boxes and is not a link.
2. **Professional Equipment Catalog**, green heading. Six solid-gradient tiles in one row (3 on tablet, 1 on phone), emoji over a white label: Audio (purple), Lighting (orange), Staging (green), Video (purple), Effects (green), Rigging (orange). To `/equipment?category=...`.
3. **Professional Services**, purple heading. Three tall gray-900-to-black cards with purple edges, large emoji, title, text: Equipment Rentals, Custom Installations, Event Production. They go to `/services#...`, which is a 404.
4. **Live System Status**, orange heading, with a database debug box. Developer leftover.
5. **Ready to Get Started?** Create Account (gradient, pulsing), Get Quote (outline, `/contact`). Signed in: "Welcome Back!".

States: "Loading 3D Experience..." shows until scripts load, so there is no title without them. The hero also has unused audio, lighting and stage versions, a ready pattern for category pages.

### 5.2 Shared inner-page pattern

Used by services, events, structures, projects, brands, about and contact.

1. Centred gradient H1 with breathing glow; two-line grey lead.
2. Four stat tiles (2 on phone), **each in a different neon**: icon, number, label.
3. Glowing divider, then a tab strip with icons.
4. In each tab: gradient H2 and lead, a "featured" row of large tinted cards, then a "more" row of quieter cards.
5. One or two tinted panels: large centred icon, white heading, 3 columns with icon chips and ticked lists.
6. Closing panel: large white heading, solid neon button, outline button, thin line, three trust points.

**Every button on the six pages other than contact is dead: there are no links in their main content (checked). Their photos are all broken** (`/api/placeholder/...`).

| Page                  | Tabs and contents                                                                                                                                                                                                                                                                                                                              | Closing panel                                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `/equipment-services` | **Services**: 2 popular, then Installation, Technical and Consultation cards with "from" prices. **Turnkey Packages**: 3 popular (middle one green with "Best Value" ribbon), 3 more; price per day, struck-out price, "Save n%", included gear and services                                                                                   | Need a Custom Package? + trust row                                        |
| `/events`             | **Portfolio**: 3 photo cards with dark fade, type badge, play button, rating; 3 smaller. **Event Types**: 6 cards (weddings pink, corporate, concerts purple, galas green, ceremonies cyan, parties orange) with size, start price, inclusions, gear, Get Quote. **Capabilities**: 6 cards + stats. **Testimonials**: 3 large, 3 small + stats | Ready to Create Your Event?                                               |
| `/structures`         | **Stage Systems**: 3 with photo, price chip, 3 spec boxes; 3 more. **Truss & Rigging**: orange safety notice, 6 cards. **Custom Installations**: 4 cards, 4-step process                                                                                                                                                                       | Safety panel, then Plan Your Next Project                                 |
| `/projects`           | **Gallery**: search, type and size filters, count, empty state; 4 large orange cards, 2 small. **Case Studies**: photo beside Challenge, Solution, Results, quote. **Client Stories**: quote, metrics, before and after                                                                                                                        | Method panel (3 numbered steps), recognition pills, purple call to action |
| `/brands`             | **Partner Brands**: 6 premier cards with white logo plate, 3 authorised. **Equipment by Category**: 6 colour-coded groups                                                                                                                                                                                                                      | Call to action                                                            |
| `/about`              | **Our Story**: photo and text split, 6 milestones each in its own colour, What Sets Us Apart, certifications, community. **Our Team**: 2 leaders, 4 specialists, join us. **Values & Mission**: mission, vision, 6 values, 4-stage promise                                                                                                     | Why Clients Choose Us, testimonial, call to action                        |

Components: `components/public/*`. No domes or art-installation page exists, though the live site treats both as main lines.

### 5.3 Equipment catalog `/equipment` (`equipment/page.tsx`, `components/public/equipment-{filters,grid}.tsx`, `components/ui/product-card.tsx`)

Purpose: find gear and book it. Title and lead, no stat tiles. Below: 280px sticky filter card on the left, grid on the right (1, 2 or 3 columns, 25.6px gaps).

- **Filters:** search; Available / Reserved switch (active = solid green); 8 category rows with checkbox, icon and examples; "Specific Types" that slides open for the chosen category; price slider 0 to 5000; 27 brands; "Clear All Filters (n)". On phone one button opens them.
- **Count:** outlined pill, "Showing **5** professional items".
- **Product card, the best component on the site:** the photo sits over a blurred, enlarged, over-saturated copy of itself (blur 24px, 40%) with the type's gradient on top. Then name and price per day, brand and uppercase type, 2-line text, Details (outline) and Book Now (type gradient). On hover the edge, name, price and glow turn the type's colour. Featured items have a green edge, glow and pulsing pill. Out of stock: dark veil and red pill.
- **Colour by type** (`product-card.tsx:38-45`): audio and video purple gradient; lighting and rigging orange; stage, DJ, power and effects green.
- **States:** spinner; "No Equipment Found" with reset; a failure looks the same as an empty result.
- **Trust row:** three claims (invented).
- **Flow:** Details opens the booking dialog. **Book Now only writes to the console.** There is no detail page.
- About 88 equipment photos in `public/images/equipment`; many have white backgrounds.

**Booking dialog** (`components/rental/rental-booking-modal.tsx`): dates (two-month range, live cost, weekly rate from 7 days), details (quantity, pickup or delivery, address, notes), confirm, success (reference, what happens next, View My Rentals). Measured defects: the second month and the buttons run off the right edge; arrows and today are dark blue on black.

### 5.4 Contact `/contact` (`components/public/contact-{form,info,faq}.tsx`)

Title "Let's Talk About Your Event", 4 stat tiles, then form (2/3) and details (1/3).

- **Form:** 5 selectable request tiles (Event Production, Permanent Installation, Equipment Rental, Free Consultation, Other); name*, email*, phone*, company; event type, date, venue, attendees (event only); budget; 9 service checkboxes; message*; marketing consent; Send. Submission is faked with a 1.5s wait, then "Thank You!". The Send button is black on black.
- **Side column:** phone, email, address cards; hours; quick actions; response promise; orange emergency panel; ratings. All invented.
- **Below:** FAQ with topic chips and 12 questions; "What Happens Next?" in 4 numbered steps.

### 5.5 Quote `/quote` (`components/customer/instant-quote-widget.tsx`)

Three step circles joined by arrows, a green tick when done. Each step has its own colour: 1 Event Details, 2 Requirements (purple; four selectable cards that tint when chosen), 3 Contact (orange). Then three packages (budget, recommended, premium) with cost lines. Buttons are white text on neon green (1.34:1). `/rentals/new` and `/rentals/instant-quote` lead here.

### 5.6 Cart and checkout (`components/cart/cart-drawer.tsx`, `components/checkout/*`)

Drawer: empty state; items grouped into sales and rentals; quantity; totals; checkout button. **Nothing on the site ever adds an item**, so both checkout pages send you home. `/checkout` has **three** steps (Contact, Delivery, Payment) beside a sticky summary; `/checkout/success` has a green tick, order number and next steps. Unused: price breakdown, coupon, payment form, order confirmation.

### 5.7 Help and legal

- `/faq`: 28.8px title, 12 questions, Contact Support and Call.
- `/help`: gradient title, large search, 6 colour-coded category cards, 5 articles, 3 videos, orange support panel. Nothing works.
- `/privacy`, `/terms`, `/rental-terms`, `/shipping`, `/returns`: plain white numbered text, narrow column, no haze. Copy invented.
- `/demo`: developer showcase with a second header. Do not carry over.

### 5.8 Sign-in pages (`app/(auth)/layout.tsx`, `components/auth/*`)

Centred green "EG" tile, name, tagline, card, Back to Home, with a faint 128px "EG" wholly hidden behind it (never visible; not carried over).

- `/login`: email, password, Forgot password?, Sign In (to `/customer`), Sign up. Both links are black on near-black.
- `/signup`: names, email, company, phone, password, confirm; success, then login after 2s.
- `/reset-password`: email, then "Check Your Email". `/reset-password/confirm`: new password twice, show/hide, success.
- Defect: page wrappers are nested, leaving a tall empty box about 900px high around a small card.

### 5.9 Built but never shown

- `components/blocks/`: animated showcase (sound-spectrum bars, mixer channels, turning light), audio mixer panel, lighting control panel, AV dashboard, equipment booking form. **The spectrum bars and mixer are on-theme ideas worth reusing.**
- `components/shared/`: animated button, product card with wishlist and rating, product table.
- Also: availability calendar, advanced search, shimmer placeholders, notification system, carousel, theme switcher.

### 5.10 Flows as built

| Flow                              | Result                                                   |
| --------------------------------- | -------------------------------------------------------- |
| Home, tile, catalog               | Works, but "staging" and some other tiles filter wrongly |
| Catalog, Details, dates, confirm  | Only complete booking path; needs a database and sign-in |
| Catalog, Book Now, cart, checkout | Broken at the first step                                 |
| Home, service card                | 404                                                      |
| Any service page, Get Quote       | Dead                                                     |
| Contact form                      | Fake                                                     |
| Quote, packages                   | Needs an AI service                                      |

## 6. The traits the new site must keep

1. **Black page with coloured haze** down its whole length, not one flat colour.
2. **The enormous, heavy, centred title** on two lines: first gradient, second white, with breathing glow.
3. **Drifting sparkles** behind the hero.
4. **A gradient for each equipment type**, used large (tiles, menu panels, buttons), not only as small tags.
5. **Gradient section headings that change colour** from section to section.
6. **Thin coloured glass edges** on cards that brighten on hover.
7. **Lively hover:** cards grow slightly and glow in their own colour.
8. **Four stat or fact tiles, each a different colour**, under every page title.
9. **Three button levels:** gradient with dark text, neon outline, plain.
10. **Steady centred rhythm:** full-width sections, glowing dividers, tinted panels, a closing invitation on every page.
11. **Header that starts clear and turns to blurred glass**, with rich drop-downs led by a gradient panel.
12. **Product cards lit by their own photo.**

## 7. What is broken, invented or weak, and the top-tier version

| Old problem                                                                                                                         | Top-tier version                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `neon-cyan` is used 193 times in 100 public files but never defined, so those tiles are colourless and those buttons black on black | One checked token list; a build check for unknown colour names                                                                            |
| `primary` is black: invisible links and buttons on sign-in                                                                          | Solved in the new tokens                                                                                                                  |
| White on orange 2.44:1, on yellow 1.07:1, on green 1.34:1                                                                           | Dark text on bright gradients (black is 8.6 to 19.6:1), or deeper gradients with white                                                    |
| Body text 12.8px                                                                                                                    | 16px, with titles scaled up to keep the contrast in size                                                                                  |
| 50 separate dot animations, no reduced motion                                                                                       | One canvas or three.js scene: depth, soft response to pointer, paused off-screen, a still image for reduced motion, loaded after the text |
| Title waits for scripts                                                                                                             | Title in the page itself; scene added behind it                                                                                           |
| Everything animates on load, nothing on scroll                                                                                      | Hero sequence once, under about 1s; short staggered reveals on scroll                                                                     |
| Emoji icons                                                                                                                         | One icon set, or cut-out photos of real gear                                                                                              |
| No photos on service pages                                                                                                          | The owner's real event and dome photos, once rights are confirmed                                                                         |
| Dead buttons, 404s, no phone menu                                                                                                   | Every call to action goes to a real page or a prefilled inquiry; full phone menu                                                          |
| Drop-down entries share one address                                                                                                 | Each opens its own filtered list; a photo or count in the gradient panel                                                                  |
| Filters lost on reload, failure shown as empty                                                                                      | Filters in the address; separate error, empty and loading states                                                                          |
| Pages up to 9734px on phone                                                                                                         | Shorter tabs, two-column tiles, less repetition                                                                                           |
| Invented stats, prices, reviews, team, dealer status                                                                                | Keep the tile layout; use true, checkable facts (equipment types, items in the catalog)                                                   |
| Debug boxes, "Live System Status", `/demo`                                                                                          | Remove                                                                                                                                    |

## 8. How the new site departs today

Compared with `NEW/app/(site)`, `NEW/app/globals.css`, `NEW/components` and port 3210.

| Area           | Old                                                                                   | New                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Home idea      | Type, sparkles and haze                                                               | A stage with truss, lamps and blue beams (`NEW/app/(site)/stage.tsx`), in neither the old site nor the old specification |
| Home length    | 5 sections, 2743px                                                                    | One screen and a footer, 1164px                                                                                          |
| Home content   | Pill, title, subtitle, 4 boxes, 3 buttons, 4 stats, 6 tiles, 3 services, closing call | Logo picture with reflection, tagline, one button                                                                        |
| Title size     | 102.4px; inner 57.6px                                                                 | Logo about 90px high on a wide screen; inner 52px at most. On phone about 26px against 48 and 38                         |
| Lettering      | Inter, weight 900                                                                     | Orbitron, wide and technical                                                                                             |
| Colour         | Six neons, three gradients                                                            | One blue; other colours only in small badges                                                                             |
| Haze           | Purple, green, cyan over the page                                                     | One blue glow                                                                                                            |
| Endless motion | Sparkles, glow, pulse                                                                 | None                                                                                                                     |
| Hover          | Grows, full halo, colour change                                                       | Blue edge light, no growth                                                                                               |
| Main button    | Bright gradient, dark text                                                            | Blue vertical gradient, white text                                                                                       |
| Drop-downs     | Gradient feature panels, open on hover                                                | Text columns, open on press; live menu shows only Contact                                                                |
| Stat tiles     | Four colours                                                                          | One style                                                                                                                |
| Header right   | Cart, Sign In, bright Get Started                                                     | Phone TODO, outline Contact us                                                                                           |
| Contact        | Full page with form and FAQ                                                           | Two cards and social links                                                                                               |

Some gaps are only sequence: catalog, forms, sign-in and checkout belong to later backlog features (003 to 006, 011). The visual differences are not. They come from feature 002, and these written rules would block a faithful version until changed:

- `NEW/specs/002-design-system-and-shell/spec.md` FR-011 allows only short reveals and hover responses, so no sparkles, breathing glow or pulse.
- FR-007 and FR-019 limit other colours to small accents.
- FR-008 requires a display typeface like the logo.

**Better in the new site and worth keeping:** readable sizes, visible focus, phone menu, reduced motion, honest `TODO(owner)` markers, working links, contrast-checked tokens.

## 9. The existing notes, checked

`NEW/specs/002-design-system-and-shell/legacy-parity.md`

- Correct: 53 endless animations, 404 service cards, missing phone menu, black buttons, shared drop-down addresses.
- Dismisses the gradient menu panels as repeated links. They are a signature colour moment.
- Leaves the 3D hero for later. It was only a sparkle cloud, and is small to rebuild.
- Does not give the cause of the invisible buttons and colourless tiles (`neon-cyan` undefined, `primary` black).
- Misses: full-strength glow, blurred photo backdrop, tinted panels, headings that change colour, multi-colour stat tiles, title-to-body ratio, tablet header overflow.

`NEW/docs/rebuild/legacy-app-inventory.md`

- Says checkout has 4 steps; the code has 3.
- Says FAQ has about 15 questions; it has 12.
- Says home has a 3D hero; the scene is switched off.

## 10. Suggested home page, same idea at a higher standard

1. Hero: haze and three.js sparkles; live-text title at about 104px on desktop and 48px on phone, line one gradient, line two white; the owner's tagline; gradient button and outline button. A slow glow, once the motion rule allows it.
2. Fact tiles in four colours, with true facts only.
3. Six gradient equipment tiles with real gear cut-outs, linked to the filtered catalog.
4. Services from the live site's own list, including domes and art installations.
5. Real event photos.
6. Closing invitation.

Build it beside a screenshot of the old page and show the owner both before going further.

## 11. Decisions only the owner can make

1. **Palette.** On 2026-12-30 the owner approved blue as lead and dropped green as a brand colour. On 2026-12-31 they asked for the old colours as the model. Options: (a) the original neon as it was; (b) blue-to-cyan in place of green, with the full purple and orange gradients used large; (c) today's blue. Recommendation: (b), because it matches the logo and keeps the old energy.
2. **Hero title:** large live text as before, or the logo picture. Recommendation: text, with the logo in the header.
3. **Heading typeface:** heavy Inter as before, or Orbitron. Recommendation: Inter Black.
4. **Continuous motion:** sparkles are asked for. Also the breathing glow and pulsing button? Recommendation: sparkles and glow, no pulse. WCAG 2.2 requires a way to pause motion that lasts more than 5 seconds.
5. **Main call to action:** "Get Started" (account) as before, or a quote or contact request until accounts exist.
6. **Real content:** true numbers for the tiles, usable photos and their rights, testimonials, brand wording, and whether a demo video exists.
