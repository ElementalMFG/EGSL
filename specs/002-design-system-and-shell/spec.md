# Feature Specification: Design system and site shell

**Feature Branch**: `002-design-system-and-shell`

**Created**: 2026-12-30

**Status**: Approved (owner, 2026-12-30; corrected 2026-12-31 to the original look the owner approved that day, see Clarifications)

**Input**: User description: "`002-design-system-and-shell`: tokens (dark base, blue from the real logo `docs/brand/logo-legacy-site.png`, display face matched to the wordmark, body sans; see `business-facts.md`), header/nav/footer, CTA rails, motion with reduced-motion, error boundaries, a11y baseline; covers R-001, R-002, R-003, R-025, R-026, R-235, R-246, R-247; replaces F-02, F-60 (shell), F-97". On 2026-12-31 the owner replaced the blue and the typeface with the original look and R-005, R-251, R-252, R-256, R-544 and R-546 were added.

**Plan reference**: docs/decisions/0005-original-look-and-full-scope.md; docs/rebuild/design-guide.md (the look, in force); constitution budgets and principles VIII, IX and X

**Legacy reference**: assessment `.specify/assessments/002-design-system-and-shell/`; read-only legacy paths `docs/UI_UX Specification.md`, `apps/web/app/globals.css` and the navigation, footer, error and admin sidebar components (screen-by-screen comparison: [legacy-parity.md](legacy-parity.md); the old app is the model for look and motion; its code, invented facts and faults are not carried over). Measured values of the old site: `docs/rebuild/legacy-review/public-design.md`

## Owner Inputs Needed

None of these blocks building the feature.

- TODO(owner): **O1**: the public phone number and email address. Until supplied, the header, footer and contact page show a visible `TODO(owner)`.
- TODO(owner): **O3**: a vector or higher-resolution logo and a square mark, if they exist. Until then the header has the original "EG" tile with the name as text, the footer has the logo picture from the live site, and the browser-tab icon is the "EG" tile.
- TODO(owner): **O12**: true numbers for the four tiles in the home hero. Until supplied, each tile shows a visible `TODO(owner)`.

## Clarifications

### Session 2026-12-30

The owner approved this spec and its colours ("that all sound good") and asked for a full review before
planning. The review settled these points; none changes the approved scope.

- Q: How does the header fit a small phone? → A: One row: a short "EG" mark, the phone number as text, the contact button and the menu button. Below 360 pixels the number may become a call button that says what it does.
- Q: Which pages show the phone number? → A: Every public page, including "not found", failed pages and sign-in pages. The admin frame and the page shown when the whole site frame fails do not.
- Q: Which equipment types have an accent? → A: Every type in FR-019; any other type uses the neutral style. 004 decides which category belongs to which type.
- Q: How do drop-downs open? → A: On click, tap, Enter or Space, never on hover alone. The section's own page is the first entry inside.
- Q: What happens when one section of a page fails? → A: Only that section shows a short notice with "Try again"; the rest of the page keeps working.
- Q: How does the owner's phone number get onto the site before the settings screen (016) exists? → A: The owner gives it to the agent, who saves it as a public setting. In production the owner runs that step (018).

### Session 2026-12-31

The owner found the first screens "nothing like the original site", chose the old neon colours and approved the
original look as the model for the whole site (decision 0005). These points replace earlier text; everything
else stays approved as it was.

| Changed                   | Before                                   | Now                                                                                                     |
| ------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Colour (FR-007, 018, 019) | the logo's blue leads, green not used    | green and cyan lead; purple for audio, orange and yellow for lighting                                   |
| Type (FR-008)             | squared display typeface for headings    | Inter throughout, very heavy titles                                                                     |
| Motion (FR-011, 023, 024) | short reveals and responses only         | the original motion set and a sparkle on the home page, with a pause button; still under reduced motion |
| Home page (FR-017)        | logo, tagline and contact on a lit stage | the original home page; no stage, beams or reflection. 003 adds the remaining content                   |
| Drop-downs (FR-003)       | feature panel left out                   | each drop-down opens with the original's gradient panel                                                 |
| New (FR-023 to 027)       | not in this feature                      | sparkle, motion set, style guide, picture tests, editor settings                                        |

- Q: What about the original's claims (numbers, "24/7 support", "nationwide delivery")? → A: Their places stay; the claims do not. Confirmed facts fill them, or a visible `TODO(owner)` (constitution VIII).
- Q: What do tiles and buttons do whose page does not exist yet? → A: A tile without a page is shown but is not a link. A button without a page is not shown: "Sign In" and "Get Started" arrive with 006, the basket with 011.
- Q: Does the phone number stay in the header, although the original had none? → A: Yes (R-002, R-003).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - A visitor finds their way and can always get in touch (Priority: P1)

As someone planning an event, often on my phone, I want the same clear menu and a way to contact EG on every page, so I can find what I need and reach the business without hunting.

**Why this priority**: it is the frame of every public page, and contact is how the business gets work.

**Independent Test**: On a phone-sized and a desktop-sized screen, open every page and reach each menu destination and the contact page within the steps in SC-002, using touch, mouse and keyboard. The reference page shows the menu filled with sample sections, because most real pages arrive later.

**Acceptance Scenarios**:

1. **Given** any public page on a wide screen, **When** it loads, **Then** the header shows the "EG" tile and business name (linking home), the main sections, the phone number (written out, or as a call button that names it where space is short) and a contact button.
2. **Given** a visitor scrolls down, **When** they need the menu, **Then** the header is still on screen and does not cover the content they jump to.
3. **Given** a phone-sized screen, **When** the visitor opens the menu button, **Then** all sections appear, and the phone number and contact button are visible without opening the menu.
4. **Given** the open mobile menu, **When** the visitor uses a keyboard or screen reader, **Then** they stay inside the menu and the page behind does not scroll or respond. **When** the visitor chooses a link, presses Escape or uses the close button, **Then** it closes, and focus returns to the menu button unless they moved to another page.
5. **Given** the visitor is on a page in the menu, **When** they look at the menu, **Then** the current section is marked, both visually and for screen readers.
6. **Given** the phone number has been supplied, **When** a visitor taps it on a phone, **Then** the call starts. **Given** it has not, **Then** `TODO(owner)` is shown and is not a link.
7. **Given** any public page, **When** the visitor reaches the footer, **Then** they find the section links, contact details, the confirmed Facebook and Instagram profiles, and the business name.
8. **Given** a section with sub-pages, **When** the visitor clicks, taps or presses Enter on it, **Then** its drop-down opens with a gradient panel in the section's colours that leads to the section's own page, beside its entries with a short description of each; Escape or a click elsewhere closes it and focus returns to the section name.
9. **Given** a screen 1280 pixels wide with the basket, "Sign In" and "Get Started" in the header, **When** the page loads, **Then** every section, the call button and the contact button are whole and on one row. **When** the visitor points at the call button or moves the focus to it, **Then** the full number appears.

---

### User Story 2 - The site looks like EG (Priority: P1)

As the owner, I want every page in the look of our original site (neon on black, huge glowing titles, colour by equipment type), so visitors recognise the business and it looks professional.

**Why this priority**: later features build their pages from these pieces, and changing the look afterwards means redoing them.

**Independent Test**: Open the reference page, which shows every colour, text style and control in each state, and the home page, and compare them side by side with the original site. Automated checks measure the contrast of every pairing used and compare pictures of the pages with the approved ones.

**Acceptance Scenarios**:

1. **Given** any page, **When** it is displayed, **Then** it has a black background with a soft purple, green and cyan haze, light text, and neon green and cyan as the leading colours. The former blue, stage, beams and reflection appear nowhere.
2. **Given** headings and body text, **When** they are displayed, **Then** both use Inter, and titles are very heavy: the home title is in capitals on two lines, the first in the neon gradient and the second white, with a letter size of at least 96 pixels on a wide desktop screen and 44 on a phone, at the heaviest weight.
3. **Given** a bright gradient, **When** text stands on it, **Then** the text is black. **Given** a neon colour too dark for small text, such as the purple, **When** it is used for text, **Then** a lighter shade of it is used. Both meet the contrast rule.
4. **Given** a visitor whose device prefers a light theme, **When** they open the site, **Then** it is still EG's dark design, fully readable.
5. **Given** any main page section, **When** it is compared with the old app, **Then** it has the same depth: the haze behind it, a gradient heading that changes colour from section to section, dark glass cards with a thin coloured edge, and cards and main buttons that grow slightly and glow on hover and keyboard focus.
6. **Given** equipment of a type (audio, lighting, staging, video, effects), **When** its card or badge is shown, **Then** it carries that type's colour or gradient, and its name in words. Any other type uses the neutral style.
7. **Given** a later feature needs a colour, text size, spacing or control, **When** it is built, **Then** it uses the named set, and an automated check rejects colours typed in by hand.
8. **Given** the home page, **When** it is opened, **Then** it has the original's sections in the original's order: full-screen hero (badge, two-line title, tagline, four short facts, buttons, four number tiles, scroll cue), six equipment tiles, three service cards and a closing call. "Live System Status" is not there.
9. **Given** the home hero, **When** the text has appeared, **Then** sparkles drift slowly behind it, respond slightly to pointer and scroll, and a visible button pauses and resumes them and every other endless movement on the page.
10. **Given** a change that alters how a key page looks, **When** the automated checks run, **Then** they fail and show the difference, until the new picture is approved.

---

### User Story 3 - Everyone can use the site (Priority: P1)

As a visitor who uses a keyboard, a screen reader, large text or reduced motion, I want every page to work for me.

**Why this priority**: accessibility faults in the shell would repeat on every page, and it is a legal and reputational risk.

**Independent Test**: Automated accessibility checks on every page at phone and desktop size, plus a scripted keyboard-only pass and a check at 200% zoom.

**Acceptance Scenarios**:

1. **Given** any page, **When** the automated accessibility checks run, **Then** they find no WCAG 2.2 AA violations.
2. **Given** a keyboard user, **When** they press Tab on a new page, **Then** the first stop is "Skip to main content", every control can be reached in a sensible order, and focus is always clearly visible and never hidden behind the header.
3. **Given** a screen reader user, **When** they open a page, **Then** its language, title, header, navigation, main content and footer are announced, with one main heading.
4. **Given** 200% zoom, or a screen 320 pixels wide (the same as 400% zoom on a desktop), **When** a page is used, **Then** nothing is cut off or overlaps, and there is no sideways scrolling.
5. **Given** a visitor who asked their device to reduce motion, **When** they use the site, **Then** content appears at once, with no sliding, growing, breathing, parallax or pointer effects, and still dots in place of the sparkle.

---

### User Story 4 - When something goes wrong, there is a way onward (Priority: P2)

As a visitor who meets a fault or a wrong address, I want a clear message and a next step, so I don't leave.

**Why this priority**: faults are rare, but a blank page loses the visitor and the job.

**Independent Test**: Open an address that does not exist, and trigger a test fault in one section and in a whole page.

**Acceptance Scenarios**:

1. **Given** an address that does not exist, **When** it is opened, **Then** a branded "page not found" appears in the normal frame, with links home and to contact, and search engines are told the page does not exist.
2. **Given** a page fails, **When** the visitor sees it, **Then** the header and footer still work, and the message offers "Try again" and a way to contact EG.
3. **Given** the whole site frame fails, **When** the visitor sees it, **Then** a simple branded page still appears, with a way to reload.
4. **Given** one section of a page fails, **When** the visitor sees it, **Then** only that section is replaced by a short notice with "Try again".
5. **Given** any error message, **When** it is shown, **Then** it has no technical details or private data, only a short reference code when one exists.

---

### User Story 5 - The admin area has its own frame (Priority: P3)

As an EG staff member, I want a clear admin layout on a desktop or tablet, so every admin screen works the same way.

**Why this priority**: admin screens arrive from 005 onward; the frame lets them share one layout.

**Independent Test**: Open the admin frame on the reference page at desktop and tablet size, with a mouse and with a keyboard.

**Acceptance Scenarios**:

1. **Given** a desktop screen, **When** the admin frame is shown, **Then** it has a side menu, a page title area and a link back to the public site, and the current section is marked.
2. **Given** a tablet or phone, **When** the admin frame is shown, **Then** the side menu folds away behind a button and the content uses the full width.
3. **Given** this feature alone, **When** the live site is used, **Then** no admin page can be reached; 006 adds sign-in before any admin page exists.

### Edge Cases

- Business settings can't be read: the header and footer still appear, without the phone number, and the contact button still works.
- A saved setting is malformed (a phone that is not a phone number, a social link that is not a web address): it counts as missing and is never turned into a link.
- A menu section whose page hasn't been built yet is not shown, so there is never a dead link.
- JavaScript is off or slow: the content, and links to every section, are still there and usable. Nothing moves endlessly until the pause button works.
- The device cannot draw the sparkle: still dots take its place, and nothing else changes.
- The visitor scrolls past the hero, or switches to another tab: the sparkle stops drawing, and goes on when it is seen again unless it was paused.
- Long words, long headings or larger text settings: text wraps rather than overflowing.
- Typefaces fail to load or load late: a similar system typeface is used, and the page does not jump.
- A phone turned sideways: the header does not fill the short screen.
- The mobile menu is open while the window is widened: the page returns to the normal layout and can scroll.
- Windows high-contrast mode: controls, focus and the current section can still be told apart.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: Every page MUST display and work in the current versions of Chrome, Safari, Firefox and Edge, on desktop and on phones from 360 pixels wide, and MUST stay usable at 320. The main journeys MUST be tested automatically in all three browser engines (Chrome and Edge, Firefox, Safari). (R-001)
- **FR-002**: Every public page MUST have a header that stays on screen, with the "EG" tile and business name linking home, the main sections, the phone number and a contact button. On small screens the sections MUST move into a menu, and the phone number and contact button MUST stay visible. On phones the header MUST be one row: a short "EG" mark, the number as text, the contact button and the menu button; below 360 pixels the number may become a named call button. It MUST be clear over the top of a page and, once the visitor scrolls, dark blurred glass with a thin green line. From 1280 pixels up the wide menu MUST show whole, also with the basket, "Sign In" and "Get Started" in their places. Where the full number does not fit beside it, the phone number MUST become a compact call button with an icon that has the number in its name and shows it on hover and keyboard focus; on very wide screens the number is written out. Below 1280 pixels the menu button takes the menu's place and the number stays as text. The row MUST never be cut off. (R-002, F-02)
- **FR-003**: The menu MUST be able to hold the original's Audio Equipment, Lighting Systems and Stage & DJ, then Services (Events, Structures, Domes, Art installations, Production), About (Projects, Brands) and Contact. Sections with sub-pages MUST open a drop-down with a short description of each, and each entry MUST open what it names. Drop-downs MUST open by click, tap and keyboard, close with Escape, and begin with a large panel in the section's gradient that opens the section's own page; the phone menu MUST show the same gradient on the section's name. A section MUST appear only when its page exists, and an automated check MUST fail on any header or footer link that leads nowhere. (R-002)
- **FR-004**: Every public page, including sign-in, "not found" and failed pages, MUST show the phone number, and MUST offer a contact page one step away. The admin frame and the page shown when the whole site frame fails are exempt. This feature MUST provide a simple contact page with the contact details and social links; 005 adds the inquiry form to it. (R-003)
- **FR-005**: The business name, tagline, phone number, email address and social links MUST come from the business settings. A change MUST show on the site within 5 minutes, without a new release. A missing fact MUST show as `TODO(owner)`, never an invented value. A malformed value MUST count as missing. When settings cannot be read, the confirmed name and tagline still show, the phone number and email are left out, and the contact button still works. (R-003, constitution VIII)
- **FR-006**: The footer MUST show the business name, the logo picture, links to every section and sub-page in the menu, contact details and the confirmed social profiles only, in the original's column layout. (F-02)
- **FR-007**: The look MUST be defined once, as a named set of colours, gradients, text styles, spacing, corners and motion, with the values of `docs/rebuild/design-guide.md`: black base, light text, neon green and cyan leading, purple, orange, yellow and pink as further accents, and three gradients (neon, audio, lighting). Every public, sign-in and error page MUST have the haze: three wide glows in purple, green and cyan at a tenth of their strength. The admin frame is plain black. (R-025; changed 2026-12-31)
- **FR-008**: All text MUST use Inter, with very heavy titles in the sizes and weights of the design guide. It MUST be free to use commercially and be served from the site itself. The logo picture is the only place with other lettering. (R-025; changed 2026-12-31)
- **FR-009**: The site MUST offer shared building blocks for later features: buttons in three levels, links, form fields, cards, stat tiles, badges and chips, tabs, accordions, step indicator, filter panel, tables, dialogs, inline and pop-up notices, empty states, section headings, one icon set, an image stand-in, loading placeholders, and a "get in touch" band for the end of a page. Each MUST have its normal, hover, focus, disabled and error states where they apply. (R-025, R-003)
- **FR-010**: A reference page MUST show every building block and both frames, and the automated checks MUST run on it. It MUST include the menu filled with sample sections, so the drop-down, current section and mobile menu can be tested before the real pages exist. It MUST NOT be available on the live site unless switched on on purpose, and the switch MUST be off by default. (R-235)
- **FR-011**: Motion MUST follow the original, as set out in FR-023 and FR-024. Content MUST never depend on motion to be visible, and text MUST never wait for an effect. Movement MUST stay smooth, at 60 frames a second except for the sparkle (FR-023): only position, size and opacity move, a glow fades through opacity, and the colours of text, edges and fills may fade within 0.3 seconds on hover, focus and press. Anything that moves by itself for longer than five seconds MUST be stopped by a visible pause button on the same page. (R-026, R-246; changed 2026-12-31)
- **FR-012**: When a visitor's device asks for reduced motion, all movement MUST stop, including growing on hover and pressing, and content MUST appear at once. Colour and glow may still change. (R-246)
- **FR-013**: Public and admin pages MUST meet WCAG 2.2 AA, work with a keyboard and a screen reader, and stay usable at 200% zoom. An automated check MUST fail when any page breaks a rule it can detect, and when it cannot decide a contrast (text on a gradient or glow), the weakest point of that gradient or glow MUST be checked by calculation. (R-235)
- **FR-014**: Layouts MUST be designed for phones first and adapt to tablets and desktops, including the admin frame. (R-247)
- **FR-015**: A failed section MUST show a short notice with "Try again" while the rest of the page works. An unknown address, a failed page and a failed site frame MUST each show a branded page with a next step, and MUST NOT show technical details. No page may show debug or system-status information. (F-97)
- **FR-016**: The admin area MUST have its own frame with a side menu that folds away on small screens. It MUST show only one side menu, and tables MUST fit small screens. This feature MUST NOT make any admin page reachable. (F-60 shell, R-247)
- **FR-017**: The framework's starter page, icons and page titles MUST be gone. The home page MUST be the original home page with its sections in the original's order, look and proportions (US2 scenario 8), without a stage, beams or reflection. Its facts MUST be confirmed ones: the business name and tagline from the settings, services named in `business-facts.md`, and four number tiles that show `TODO(owner)` until the owner supplies them. A tile or card MUST be a link only when its page exists, and a button MUST be shown only when it leads somewhere. 003 adds the remaining content. Every page MUST have its own clear title. (R-001, constitution VIII; changed 2026-12-31)
- **FR-018**: The look MUST keep the original's depth: the haze behind the page (FR-007), gradient headings, a gradient main button and a neon-outlined second one, dark glass cards with a thin coloured edge, thin glowing lines between sections, and cards and buttons that grow by 2 to 5% (home cards 5%) and glow in their own colour on hover and keyboard focus. (R-025; changed 2026-12-31)
- **FR-019**: Each equipment type MUST have the original's colour: purple (audio gradient) for audio and video, orange (lighting gradient) for lighting and rigging, green (neon gradient) for staging and effects, and a neutral style for any other type. 004 gives DJ and power equipment the green style. Because types share colours, the type's name MUST always be shown, and colour MUST never be the only signal. Success, warning, error and information MUST have their own colours. (R-025, R-235; changed 2026-12-31)
- **FR-020**: The header MUST have places for sign-in, account and the rental basket, empty until 006 and 011 fill them. A simple centred frame for sign-in pages MUST be ready for 006. (F-02)
- **FR-021**: Body text MUST be at least 16 pixels and no text smaller than 12, and buttons and links MUST be easy to tap, at least 24 by 24 pixels and 44 high for main controls on phones. (R-235, R-247)
- **FR-022**: Every row in the "Keep" and "Faults" tables of legacy-parity.md MUST be met through the requirement it names. Before the feature is finished, the new screens MUST be compared side by side with the old ones, and the result of each row recorded in that file as met or not met, with where it was seen. (constitution IX)

- **FR-023** (new 2026-12-31): The home hero MUST show a slow field of drifting sparkles behind live text, with a slight response in depth to pointer and scroll. It MUST load after the text, stop drawing when off screen, paused or in a hidden tab, and have a visible pause button. Under reduced motion still dots MUST take its place, and the moving picture MUST NOT be loaded at all. It MUST draw at most 30 pictures a second, which is enough for slow dots and saves battery, and MUST NOT slow the page: no long pauses caused by it, and the limits of SC-005 hold while it runs. (R-251, R-005)
- **FR-024** (new 2026-12-31): The site MUST offer one motion set: cards and buttons that grow and glow on hover and focus, a home title whose glow breathes slowly, a hero whose parts arrive one after the other within a second with the title visible at once, lists whose items rise in a short stagger the first time they are seen and then stay, dialogs and drawers that open with a spring, and a logo that turns and grows slightly on hover, also for the brand logos 003 adds. (R-252, R-026)
- **FR-025** (new 2026-12-31): The reference page MUST serve as the style guide: every colour, gradient, text style, button, card, table, motion preset and toast message, each in its states. The picture tests MUST use it. Endless presets (sparkle, breathing title, scroll cue) are shown on a reference page of their own with the pause button. It stays off the live site (FR-010). (R-256)
- **FR-026** (new 2026-12-31): The automated checks MUST compare pictures of the home page, contact page, reference pages, open menus and error pages, at phone and desktop size, with approved ones. A difference MUST fail the check until the new picture is approved. The owner approves the first set in a side-by-side comparison with the old app: the home page, the header with an open drop-down panel, and the phone menu. (R-544)
- **FR-027** (new 2026-12-31): The repository MUST contain shared editor settings and recommended extensions that match its lint and format setup. (R-546)

### Key Entities

- **Menu entry**: a section's name, its address, its place in the menu and, for a section with sub-pages, its gradient and its sub-entries.
- **Contact details**: phone number, email address and social profiles. Read from the business settings of 001, not stored again.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: 0 automated WCAG 2.2 AA violations on every page, at phone and desktop size.
- **SC-002**: From any page, a visitor reaches every listed section and the contact page in one step on a desktop, or two when it sits in a drop-down, and in at most two taps on a phone, or three when it sits in a drop-down. The contact page is always one step.
- **SC-003**: 0 header or footer links lead to a missing page.
- **SC-004**: No sideways scrolling and no cut-off content at 320, 360, 768, 1024 and 1440 pixels wide, and at 200% zoom.
- **SC-005**: On a mid-range phone, the main content appears in under 2.5 seconds and the page does not visibly jump (layout shift under 0.1). The page responds to a tap in under 0.2 seconds.
- **SC-006**: The whole header, mobile menu and footer can be used with only a keyboard, with focus always visible.
- **SC-007**: With reduced motion on, 0 elements move, also on hover and press.
- **SC-008**: Every text and control colour pairing in the named set meets the AA contrast ratio (4.5:1 for text, 3:1 for large text and controls), including every step of a gradient used on or behind text and the lightest part of the haze behind text.
- **SC-009**: Every row of the "Keep" and "Faults" tables in legacy-parity.md is met, checked side by side against the old screens.
- **SC-010**: After the pause button is pressed, 0 elements of the page move by themselves and 0 new sparkle pictures are drawn; the same holds for the sparkle when it is off screen. While it runs, it draws at most 30 pictures a second and adds 0 pauses of the page longer than 0.05 seconds.
- **SC-011**: Every listed page has an approved picture at phone and desktop size, and the checks find 0 differences.
- **SC-012**: The site contains 0 unconfirmed claims of the old app.

## Assumptions

- One dark theme only; there is no light theme or switch.
- The store cart is replaced by the rental basket (011), and the account menu arrives with sign-in (006). The wishlist stays parked in the backlog.
- The logo picture keeps its own blue; its white glow keeps it readable on black. The rest of the site has no blue brand accent.
- The legacy footer's LinkedIn and YouTube links are left out, because neither the owner nor the live site confirms those profiles.
- The sparkle is the only 3D effect here. The pointer and scroll response of R-026 is built for the home hero, and 003 may use it on service pages. Interactive 3D tools belong to 052.
- The address and opening hours stay out of the frame until the owner supplies them; 005 owns them on the contact page (R-018).
- 014 uses the public frame for customer pages.
- Structured data, sharing previews, the sitemap and search-engine rules belong to 017; security headers belong to 018.
- English only.
- Sending faults to an error-monitoring service belongs to 018; this feature only shows the visitor a reference code.
- 002 builds the home page's sections with confirmed facts; the remaining content belongs to 003, and links to legal, FAQ and help pages appear when 003 adds those pages.
- Depends on 001 for the public business settings.
