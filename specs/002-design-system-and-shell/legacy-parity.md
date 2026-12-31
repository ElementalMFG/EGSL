# Legacy comparison: look, layout and shared behaviour

The old app was run from a scratch copy (no `.env` files, no database, login redirect switched off) on
2026-12-30. 26 addresses were captured at 1440 and 390 pixels wide, and 6 were checked with axe. Data
screens were seen empty or with the old app's mock data. "Beat" says how 002 does better.

## Keep, and do better

| Old app                                                                               | 002                                                                                                                                                             |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Black base with soft coloured glows behind sections (`mesh-dark`)                     | Keep the depth, in the brand blues (FR-018)                                                                                                                     |
| Large bold headings with a colour gradient and glow                                   | Keep, in brand blue and a display typeface; the old app used Inter for everything (FR-008, FR-018)                                                              |
| Filled gradient main button, outlined second button, quiet third                      | Keep the three levels (FR-009, FR-018)                                                                                                                          |
| A colour per equipment type: audio purple, lighting orange, staging blue              | Keep as small accents, staging in sky blue so it differs from the brand; a label always says the same thing (FR-019)                                            |
| Glowing card borders, lift on hover                                                   | Keep, for mouse and keyboard focus alike (FR-018)                                                                                                               |
| Stat tiles, icon feature cards, tabs, chips, filter panel, step indicator, accordions | Keep as shared building blocks (FR-009)                                                                                                                         |
| Loading placeholders, pop-up notices, empty states, error panels                      | Keep as shared building blocks (FR-009, FR-015)                                                                                                                 |
| Header clear at the top, solid with blur after scrolling                              | Keep (FR-002)                                                                                                                                                   |
| Drop-down menu with short descriptions and a feature panel                            | Built now and shown on the reference page; filled by 003 (Services) and 004 (Equipment) (FR-003). The feature panel is not carried over: it only repeated links |
| Header places for basket, sign-in and account                                         | Places reserved; 006 and 011 fill them (FR-020)                                                                                                                 |
| Four-column footer                                                                    | Keep the layout, with real facts only (FR-006)                                                                                                                  |
| "Ready to start?" band at the end of pages                                            | Keep (FR-009)                                                                                                                                                   |
| Admin side menu with icons, tiles, tabs and tables                                    | Keep (FR-016)                                                                                                                                                   |
| Section fade-ins, hover and press responses                                           | Keep, and respect reduced motion (FR-011, FR-012)                                                                                                               |

## Faults found, not to be repeated

| Found in the old app                                                                                                 | Beat                                                    |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| On a phone the menu has no section links at all: only logo, basket and sign-in                                       | Full mobile menu (FR-002)                               |
| No header or footer link to Events, Structures, Projects or Brands                                                   | Every built section is in the menu (FR-003)             |
| Menu entries such as Microphones, Mixers and Speakers all open the same page                                         | Each entry opens what it names (FR-003)                 |
| The three service cards on the home page lead to a missing page (404)                                                | Link check in the automated tests (FR-003)              |
| No phone number in the header; the footer's phone and address are invented                                           | Settings or a visible `TODO(owner)` (FR-005)            |
| All text shrunk to 80%, so body text is about 13 pixels or less                                                      | Body text at least 16 pixels (FR-021)                   |
| Black "Send Inquiry" and "Forgot password" text on black, unreadable                                                 | Contrast checked for every pairing (FR-013)             |
| axe failures on all 5 public pages checked (none on the 1 admin page); 36 unnamed buttons on the catalog             | 0 violations (SC-001)                                   |
| No skip link; the home page kept 53 endless animations running with reduced motion on                                | Skip link and no movement (FR-012, FR-013)              |
| Customer page titles sit underneath the fixed header                                                                 | Header never covers content (US1 scenario 2)            |
| Sign-in form squeezed into a tall empty box                                                                          | One simple centred frame for sign-in pages (FR-020)     |
| Admin list screens show two side menus; on a phone the menu takes half the screen and lists run to 700 to 800 pixels | One menu that folds away; tables that fit (FR-016)      |
| "Page not found" is the framework's plain black page                                                                 | Branded page with ways onward (FR-015)                  |
| A debug box covers content on every page, and the home page shows "Live System Status"                               | No debug or system information on any page (FR-015)     |
| Emoji used as icons, broken images                                                                                   | One icon set; an image stand-in when one fails (FR-009) |

## Belongs to a later feature

| Old screen or flow                                        | Feature      |
| --------------------------------------------------------- | ------------ |
| Home hero, services, events, structures, projects, brands | 003          |
| Catalog filters, cards, search                            | 004          |
| Contact form with inquiry types and budget                | 005          |
| Sign-in, sign-up, password reset                          | 006          |
| Admin inventory                                           | 007          |
| Basket, booking and checkout                              | 011          |
| Quote steps and customer quotes                           | 013          |
| Customer dashboard, rentals and quick actions             | 014          |
| Admin orders, rentals, customers and dashboard            | 016          |
| 3D hero, AI and marketing panels                          | v2 or parked |

## Not carried over

- Green as the main colour: the real brand is blue.
- Invented claims: "10K+ events", "500+ clients", "24/7 support", ratings, certifications, dealer
  status, team members and case studies (constitution VIII).
