# Legacy comparison: look, layout and shared behaviour

The old app was run from a scratch copy (no `.env` files, no database, login redirect switched off) on
2026-12-30. 26 addresses were captured at 1440 and 390 pixels wide, and 6 were checked with axe. Data
screens were seen empty or with the old app's mock data. "Beat" says how 002 does better.

**2026-12-31:** the old app is now the model for look and motion (decision 0005). The rows that had replaced its colours, type and motion are corrected. T036 fills the "Result" column: met or not met, and where it was seen. The measured values are in `docs/rebuild/legacy-review/public-design.md`.

## Keep, and do better

| Old app                                                                                                         | 002                                                                                                                                  | Result |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| Black base with soft coloured glows behind sections (`mesh-dark`)                                               | Keep: the haze over public, sign-in and error pages, same colours and places; the admin frame stays black (FR-007, FR-018)           |        |
| Large bold headings with a colour gradient and glow                                                             | Keep, in Inter, with the colour changing from section to section (FR-008, FR-018)                                                    |        |
| Filled gradient main button, outlined second button, quiet third                                                | Keep, in neon green and cyan (FR-009, FR-018)                                                                                        |        |
| A colour per equipment type: audio and video purple, lighting and rigging orange, staging and effects green     | Keep all; a label always says the same thing (FR-019)                                                                                |        |
| Glowing card borders, cards grow on hover                                                                       | Keep, for mouse and keyboard focus alike (FR-018, FR-024)                                                                            |        |
| Stat tiles, icon feature cards, tabs, chips, filter panel, step indicator, accordions                           | Keep as shared building blocks (FR-009)                                                                                              |        |
| Loading placeholders, pop-up notices, empty states, error panels                                                | Keep as shared building blocks (FR-009, FR-015)                                                                                      |        |
| Header clear at the top, dark blurred glass with a green line after scrolling; gradient "EG" tile with the name | Keep, without the unconfirmed strapline (FR-002)                                                                                     |        |
| Drop-down menu with short descriptions and a tall gradient panel                                                | Keep. The panel now opens the section's own page. Shown on the reference page; filled by 003 (Services) and 004 (equipment) (FR-003) |        |
| Header places for basket, sign-in and account                                                                   | Places reserved; 006 and 011 fill them (FR-020)                                                                                      |        |
| Four-column footer                                                                                              | Keep the layout, with real facts only (FR-006)                                                                                       |        |
| "Ready to start?" band at the end of pages                                                                      | Keep (FR-009)                                                                                                                        |        |
| Admin side menu with icons, tiles, tabs and tables                                                              | Keep (FR-016)                                                                                                                        |        |
| Hero parts arriving in turn, breathing title glow, list items rising in turn, hover and press responses         | Keep, softer, and still under reduced motion (FR-011, FR-012, FR-024)                                                                |        |
| Home page order: hero, six equipment tiles, three service cards, closing call                                   | Keep order, look and proportions (FR-017)                                                                                            |        |
| 50 rising dots, and the switched-off 3D cloud of 100 sparkles                                                   | One sparkle effect that joins both, with a pause button; still dots under reduced motion (FR-023)                                    |        |

## Faults found, not to be repeated

| Found in the old app                                                                                                 | Beat                                                    | Result |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------ |
| On a phone the menu has no section links at all: only logo, basket and sign-in                                       | Full mobile menu (FR-002)                               |        |
| No header or footer link to Events, Structures, Projects or Brands                                                   | Every built section is in the menu (FR-003)             |        |
| Menu entries such as Microphones, Mixers and Speakers all open the same page                                         | Each entry opens what it names (FR-003)                 |        |
| The three service cards on the home page lead to a missing page (404)                                                | Link check in the automated tests (FR-003)              |        |
| No phone number in the header; the footer's phone and address are invented                                           | Settings or a visible `TODO(owner)` (FR-005)            |        |
| All text shrunk to 80%, so body text is about 13 pixels or less                                                      | Body text at least 16 pixels (FR-021)                   |        |
| Black "Send Inquiry" and "Forgot password" text on black, unreadable                                                 | Contrast checked for every pairing (FR-013)             |        |
| axe failures on all 5 public pages checked (none on the 1 admin page); 36 unnamed buttons on the catalog             | 0 violations (SC-001)                                   |        |
| No skip link; the home page kept 53 endless animations running with reduced motion on                                | Skip link and no movement (FR-012, FR-013)              |        |
| Customer page titles sit underneath the fixed header                                                                 | Header never covers content (US1 scenario 2)            |        |
| Sign-in form squeezed into a tall empty box                                                                          | One simple centred frame for sign-in pages (FR-020)     |        |
| Admin list screens show two side menus; on a phone the menu takes half the screen and lists run to 700 to 800 pixels | One menu that folds away; tables that fit (FR-016)      |        |
| "Page not found" is the framework's plain black page                                                                 | Branded page with ways onward (FR-015)                  |        |
| A debug box covers content on every page, and the home page shows "Live System Status"                               | No debug or system information on any page (FR-015)     |        |
| Emoji used as icons, broken images                                                                                   | One icon set; an image stand-in when one fails (FR-009) |        |
| 53 endless animations on the home page and no way to stop them                                                       | One pause button (FR-011, FR-023)                       |        |
| White text on bright gradients, down to 1.07:1                                                                       | Black text on every bright gradient (FR-013)            |        |
| The scroll cue covers the number tiles and is not a link                                                             | A link below them (FR-017)                              |        |
| "Get Started" cut off at 820 pixels wide                                                                             | The row never overflows (FR-002)                        |        |

## Belongs to a later feature

| Old screen or flow                                                     | Feature      |
| ---------------------------------------------------------------------- | ------------ |
| Remaining home content, services, events, structures, projects, brands | 003          |
| Catalog filters, cards, search                                         | 004          |
| Contact form with inquiry types and budget                             | 005          |
| Sign-in, sign-up, password reset                                       | 006          |
| Admin inventory                                                        | 007          |
| Basket, booking and checkout                                           | 011          |
| Quote steps and customer quotes                                        | 013          |
| Customer dashboard, rentals and quick actions                          | 014          |
| Admin orders, rentals, customers and dashboard                         | 016          |
| AI and marketing panels                                                | v2 or parked |

## Not carried over

- "Watch Demo", which did nothing, and "Live System Status".
- The endless pulse on "Get Started"; it glows on hover instead.
- Invented claims: "10K+ events", "500+ clients", "24/7 support", ratings, certifications, dealer
  status, team members and case studies (constitution VIII).
