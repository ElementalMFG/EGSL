# Tasks: Design system and site shell

**Input**: design documents in `specs/002-design-system-and-shell/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md, legacy-parity.md)

**Tests**: required (constitution III). Each implementation task follows a failing test that proves it.

**Format**: `- [ ] T### [P?] [US#?] Description with file path`

## Phase 1: Setup

- [x] T001 Set up the browser tests (research R10, R11) in `playwright.config.ts`, `e2e/support/settings-server.mjs`, `e2e/support/pages.ts` and `package.json`:
  - projects `desktop`, `mobile`, `firefox` and `safari`; Firefox and Safari run only `shell`, `keyboard` and `errors`; `settings-change` runs last, in Chromium only
  - the stand-in settings server starts with the public values of `supabase/seed/10-settings.sql`, no phone number, and has a way for a test to change a value
  - the site builds and starts against it with `ENABLE_REFERENCE_PAGE=1`, started without an `npx` wrapper so it stops at once
  - `e2e:install` installs Chromium, Firefox and WebKit; `e2e/support/pages.ts` lists the pages to check, starting with `/`
- [x] T002 [P] Write failing Vitest tests for `ENABLE_REFERENCE_PAGE` (`1` or unset, blank counts as unset, any other value is refused, never in the client schema) in `tests/env/env.test.ts`
- [x] T003 Add `ENABLE_REFERENCE_PAGE` to `lib/env/schema.ts`, `.env.example` and `specs/001-data-foundation/contracts/env.md`

## Phase 2: Foundational (blocks all stories)

- [x] T004 [P] Write a failing Vitest test in `tests/design/contrast.test.ts` that reads the values in `app/globals.css` and proves every token and rule of contracts/design-tokens.md, including gradient stops and the brightest glow (SC-008), and that no light theme is left _(Replaced 2026-12-31 by T039: new values and rules.)_
- [x] T005 [P] Write a failing Vitest test in `tests/design/colour-lint.test.ts` that runs the project's ESLint configuration on samples: hex, `rgb()`, `hsl()`, `oklch()`, palette classes and arbitrary colour classes are refused in `app/` and `components/`; token classes pass
- [x] T006 Define the tokens and utilities of contracts/design-tokens.md in `app/globals.css` (research R2, R9), including reduced motion and forced colours; load Orbitron and Inter and set the title template and dark `color-scheme` in `app/layout.tsx` (research R1) _(Replaced 2026-12-31 by T041: neon colours, Inter only.)_
- [x] T007 Add the colour rule to `eslint.config.mjs` (research R3)
- [x] T008 Add the shadcn components listed in contracts/shell.md to `components/ui/` with the shadcn CLI, then raise text and control sizes to FR-021, use the three button levels and the gradient main button, and remove any raw colour _(Stands; look and button levels replaced by T043.)_
- [x] T009 [P] Write failing Vitest tests in `tests/design/reference-page.test.ts`: with the switch unset every page under `app/design/` ends in `notFound()`, and all of them are marked `noindex`
- [x] T010 Implement the switch in `lib/design/reference-page.ts` and the reference layout in `app/design/layout.tsx` (research R8)

## Phase 3: User Story 1 - A visitor finds their way and can always get in touch (P1)

**Goal**: one header, menu and footer on every public page, with contact one step away.
**Independent test**: `/design/frame`, `/` and `/contact` pass the shell and link tests in all three engines.

- [x] T011 [P] [US1] Write failing Vitest tests in `tests/settings/public-settings.test.ts`: every rule and fallback of PublicSettings in data-model.md, malformed values (a number as a phone, a `javascript:` profile) count as missing, one retry, the 3-second limit, a failed read returns `{ ok: false }` and never throws, and the cache lifetime of research R6
- [x] T012 [P] [US1] Write failing Vitest tests in `tests/shell/site-nav.test.ts`: the current-entry rule, sub-entries have descriptions, the section's own page comes first, and every `siteNav` address has a page file under `app/(site)/`
- [x] T013 [P] [US1] Write failing Vitest tests in `tests/shell/contact-details.test.tsx`: the phone is a call link when set, plain `TODO(owner)` when missing, and absent when settings can't be read, while the contact button always shows; the same for the email; profiles show only when valid; the account and basket places draw nothing when empty and show what they are given (FR-020) _(Stands; the home part is replaced by T040 and T048.)_
- [x] T014 [P] [US1] Write failing Playwright tests in `e2e/shell.spec.ts` for US1 scenarios 1 to 8 and the edge cases (menu open while the window widens, a phone on its side, no JavaScript), at 1440, 768, 390, 360 and 320 pixels wide; on `/design/frame` for the menus and on `/` and `/contact` for the real frame. Also: the home page shows the logo, tagline and contact button, and no starter page, icon, title or file is left (FR-017) _(Stands; the menu parts are changed by T045, the home part is replaced by T040 and T048.)_
- [x] T015 [P] [US1] Write failing Playwright tests in `e2e/links.spec.ts`: every header and footer link on every listed page answers with a real page (SC-003)
- [x] T016 [US1] Implement `lib/settings/public-settings.ts` and `lib/settings/contact.ts` (data-model.md PublicSettings.name, PublicSettings.tagline, PublicSettings.phone, PublicSettings.email, PublicSettings.facebook, PublicSettings.instagram)
- [x] T017 [US1] Implement `siteNav`, `sampleNav` and the current-entry rule in `lib/navigation/site-nav.ts` (data-model.md NavEntry.label, NavEntry.href, NavEntry.description, NavEntry.children) _(Stands; `sampleNav` replaced by T046.)_
- [x] T018 [US1] Add the wordmark as `public/brand/eg-wordmark.png` and build the header in `components/shell/site-header.tsx`, `desktop-nav.tsx` and `mobile-nav.tsx`: sticky, clear at the top and solid after scrolling, one row on phones (FR-002), places for account and basket (FR-020), menus per research R5 _(Behaviour stands; the look is replaced by T047.)_
- [x] T019 [US1] Build `components/shell/site-footer.tsx`, `components/blocks/owner-todo.tsx`, and `components/shell/site-frame.tsx` with the skip link and the `<noscript>` menu link _(Behaviour stands; the look of the footer is replaced by T047.)_
- [x] T020 [US1] Create `app/(site)/layout.tsx`, the simple branded home page `app/(site)/page.tsx`, `app/(site)/contact/page.tsx`, and the frame reference page `app/design/frame/page.tsx`; delete `app/page.tsx`, `app/favicon.ico` and the starter files in `public/`; add `app/icon.png` and `app/apple-icon.png` ("EG" in the brand typeface) (FR-004, FR-017) _(Stands, except the home page, replaced by T042 and T049, and the icons, replaced by T047.)_
- [x] T021 [US1] Write and pass `e2e/settings-change.spec.ts`: a phone number added to the settings appears as a call link without a new build (FR-005)

## Phase 4: User Story 2 - The site looks like EG (P1)

**Goal**: every shared piece in EG's look, on one reference page.
**Independent test**: `/design` shows each block in each state; contrast, lint and look tests pass.

- [x] T022 [P] [US2] Write failing Vitest tests in `tests/blocks/blocks.test.tsx` for the blocks in contracts/shell.md: heading levels, names and states announced; the type badge always says the type in words and falls back to neutral; the image stand-in appears when an image fails; the step indicator marks the current step; the table names its cells on small screens; the contact band always links to `/contact`
- [x] T023 [P] [US2] Write failing Playwright tests in `e2e/look.spec.ts`: near-black page and light text with a light-theme device; Orbitron headings and Inter body; glow, gradient heading, and cards and main buttons that light up on hover and on keyboard focus (FR-018); no green as a brand colour; text at least 12 px and body 16 px; controls at least 24 px and main controls 44 px on phones (FR-021); every building block of FR-009 present on `/design` _(Replaced 2026-12-31 by T040, except the size rules, which stand.)_
- [x] T024 [US2] Implement `lib/design/equipment-type.ts` (data-model.md EquipmentType) and the blocks of contracts/shell.md in `components/blocks/`, except `OwnerTodo` and `SectionBoundary` _(Stands; equipment colours and the look of the blocks replaced by T044 and T053.)_
- [x] T025 [US2] Build `app/design/page.tsx` with every colour, text style, `components/ui` and `components/blocks` piece in its normal, hover, focus, disabled and error states, and the sign-in frame in `components/shell/auth-frame.tsx` with `app/design/sign-in/page.tsx` (FR-010, FR-020) _(Stands; the page is extended by T053.)_

## Phase 5: User Story 3 - Everyone can use the site (P1)

> 2026-12-31: the four suites are written (98359a5) and their faults fixed (d306ff2), but the review found two
> weak checks, so T026 to T030 stay open. T054 repairs the suites for the original look; they are ticked when all
> pages pass them after T058.

**Goal**: WCAG 2.2 AA by keyboard, screen reader, zoom and reduced motion.
**Independent test**: the four suites below pass on every listed page.

- [ ] T026 [P] [US3] Extend `e2e/accessibility.spec.ts` to every page in `e2e/support/pages.ts`, with menus and dialogs open as well as closed; check language, a unique title, landmarks and one main heading (US3 scenarios 1 and 3)
- [ ] T027 [P] [US3] Write Playwright tests in `e2e/keyboard.spec.ts`: "Skip to main content" is the first stop and works, the order is sensible, focus is always visible and never under the header, and the header, menus and footer work with a keyboard alone (SC-006)
- [ ] T028 [P] [US3] Write Playwright tests in `e2e/responsive.spec.ts`: no sideways scrolling or cut-off text at 320, 360, 768, 1024 and 1440 pixels, at 200% zoom, with text spacing increased, with long words, and in forced colours (SC-004)
- [ ] T029 [P] [US3] Write Playwright tests in `e2e/motion.spec.ts`: with reduced motion nothing animates after loading, scrolling, hovering and opening a menu, and all content is visible (SC-007); without it, only `transform` and `opacity` are animated (FR-011)
- [ ] T030 [US3] Fix whatever T026 to T029 find in `app/`, `components/` and `app/globals.css`

## Phase 6: User Story 4 - When something goes wrong, there is a way onward (P2)

**Goal**: branded pages for each kind of fault.
**Independent test**: a wrong address and the three pages under `/design/faults/` behave as US4 describes, in all three engines.

- [x] T031 [P] [US4] Write failing Playwright tests in `e2e/errors.spec.ts` for US4 scenarios 1 to 5: status 404 inside the frame with links home and to contact; a failed section leaves the rest working; "Try again" works; a failed page keeps the header and footer; a failed frame shows a branded page that reloads; no technical details, only a reference code; the haze on every error page, and their pictures (FR-007, FR-026); no debug or status information on any page
- [x] T032 [US4] Implement `components/blocks/section-boundary.tsx`, `app/(site)/error.tsx`, `app/not-found.tsx` and `app/global-error.tsx` (research R7), and the fault pages `app/design/faults/{section,page,frame}/page.tsx`

## Phase 7: User Story 5 - The admin area has its own frame (P3)

**Goal**: one admin layout for later features, reachable only on the reference page.
**Independent test**: `/design/admin` passes at 1440, 768 and 390 pixels wide.

- [ ] T033 [P] [US5] Write failing Playwright tests in `e2e/admin-frame.spec.ts` for US5 scenarios 1 to 3: exactly one side menu, the current section marked, folding below 1024 pixels with focus handled, tables that fit a 390-pixel screen, `/admin` answering 404, and a plain black page without the haze, with its picture (FR-007, FR-026)
- [ ] T034 [US5] Build `components/shell/admin-frame.tsx` and `app/design/admin/page.tsx` with sample tiles, tabs and a table (FR-016)

## Phase 8: Polish and cross-cutting

- [ ] T035 [P] Write `e2e/performance.spec.ts` (research R12) and meet its limits on `/`, `/contact` and `/design/frame` (SC-005), also when the typeface is slow or fails to load, and on `/` while the sparkle runs; with it running, `/` has no more long tasks in 3 seconds than with it paused, its start-up included (SC-010)
- [ ] T036 Compare the new screens with the old ones at 1440, 768 and 390 pixels wide, and record a result and place for every row in the "Keep" and "Faults" tables of `specs/002-design-system-and-shell/legacy-parity.md`; fix every row not met (FR-022, SC-009)
- [ ] T037 [P] Update `docs/rebuild/backlog.md` (what 002 leaves for 003 to 007, 011, 017 and 018), `.claude/agents/ui-builder.md` (the token and shell contracts, and `e2e/support/pages.ts` instead of `PUBLIC_PAGES`), and `README.md` (the reference page)
- [ ] T038 Run quickstart.md from start to finish, including the real-settings check against the local stack and `/design` being off without the switch

## Phase 9: The original look (added 2026-12-31, decision 0005)

**Goal**: the shell and the home page in the look of the original site (US2 scenarios 1 to 10).
**Independent test**: `/` stands beside the old home page at 1440, 768 and 390 pixels, and every suite passes.
**Order**: this phase comes before the open tasks of Phases 5 to 8. The prototype is a model to read, not to merge:
execution-plan.md says for each file what is taken over.

### Theme (first; everything else builds on it)

- [x] T039 [US2] Rewrite the failing Vitest tests in `tests/design/contrast.test.ts`, `tests/design/layout.test.ts` and `tests/design/colour-lint.test.ts` for contracts/design-tokens.md: values, contrast rules, `glow` as the calculated peak of the haze, black on both ends of every gradient, 3:1 for gradient headings, the glow behind gradient letters (at most 20%, or a dark separation; an outline, if used, is opaque), Inter alone, sizes, corners, times and curves, forced colours, `reveal` hiding only `data-reveal="waiting"` children on screen and without reduced motion, endless movement only under `data-effects="playing"`, no animated shadow or filter; and no `stage-`, `section-glow`, `footer-light`, `title-glow`, `brand-deep` or Orbitron left in `app/` and `components/`
- [x] T040 [P] [US2] Rewrite the failing Playwright tests in `e2e/look.spec.ts` (FR-007, FR-008, FR-018): black page with the haze painted once on public and sign-in pages, Inter everywhere, neon links, main button and focus ring, no blue brand accent outside the logo picture, cards and buttons that grow and glow on hover and on keyboard focus, no growing under reduced motion, and the spring on dialog, sheet and drop-down (FR-024). Write failing tests for `Reveal` in `tests/effects/reveal.test.tsx`: visible in the server's HTML; hidden only when below the screen; shown in turn when first seen and never hidden again; nothing marked under reduced motion. Move the home tests out of `e2e/shell.spec.ts` and `tests/shell/contact-details.test.tsx` into `e2e/home.spec.ts` and `tests/home/home-page.test.tsx`, and run `home` in all three engines (`playwright.config.ts`)
- [x] T041 [US2] Define the tokens, gradients and utilities of contracts/design-tokens.md in `app/globals.css`, and load Inter alone in `app/layout.tsx` (research R1, R2, R9)
- [x] T042 [US2] Remove the stage, beams, reflection and section glow: `app/(site)/stage.tsx`, every `stage-*` utility, `section-glow`, `footer-light` and `e2e/stage-contrast.spec.ts`; the home page keeps name, tagline and contact button until T049
- [x] T043 [US2] Move every user of the old tokens in `components/` and `app/` to the new ones: the three button levels, card, badge, select, dialog, sheet, drop-down and toast with the spring, `SectionHeading` with a `tone`, the haze in `components/shell/site-frame.tsx`, `components/effects/reveal.tsx`; and keep the finished fix in `components/ui/label.tsx` (a label takes no `id` of its own)
- [x] T044 [US2] Add `lib/design/tones.ts`, add `rigging` and the tones to `lib/design/equipment-type.ts` with failing tests first in `tests/design/tones.test.ts` and `tests/blocks/blocks.test.tsx` (the six types and the neutral one, each with its name, accent and tone), and add an empty `app/design/sparkle/page.tsx` to `e2e/support/pages.ts` (data-model.md EquipmentType.type, EquipmentType.label, EquipmentType.accent, EquipmentType.tone)

### Header, menus and footer

- [x] T045 [US1] Write failing tests in `tests/shell/site-nav.test.ts`, `tests/shell/contact-details.test.tsx`, `e2e/shell.spec.ts`, `e2e/keyboard.spec.ts`, `e2e/links.spec.ts`, `e2e/settings-change.spec.ts`, `e2e/responsive.spec.ts` and `e2e/early-press.spec.ts` (the last three drive the menus or test at the fold width): the new `sampleNav` and `tone`; the gradient panel is the first entry and opens the section's own page; on `/design/frame/filled`, with sample basket, "Sign In" and "Get Started", the wide menu shows whole on one row from 1280 pixels up, with a phone number and with its `TODO(owner)`, and the row is never cut off from 320 to 1920; the call button names the number and shows it on hover and focus where it is compact, and the number is written out at 1920; below 1280 the menu folds and the number stays as text (US1 scenario 9); the "EG" tile, which turns and grows slightly on hover but not under reduced motion (FR-024), and the name; the footer has the logo picture and every section and sub-page; every existing case still holds
- [x] T046 [US1] Implement `tone` and the new `sampleNav` in `lib/navigation/site-nav.ts` (data-model.md NavEntry.tone); the fold width 1280 stays the one constant
- [x] T047 [US1] Build `components/blocks/logo.tsx`, restyle `components/shell/site-header.tsx`, `desktop-nav.tsx`, `mobile-nav.tsx` and `site-footer.tsx` with the gradient panels, tighter spacing and the compact call button, add `app/design/frame/filled/page.tsx`, and render `app/icon.png` and `app/apple-icon.png` from the tile (FR-002, FR-003, FR-006)

### Home page

- [x] T048 [P] [US2] Write failing tests in `e2e/home.spec.ts`, `tests/home/home-page.test.tsx` and `tests/home/home-content.test.ts` (FR-017, US2 scenario 8, SC-012): sections in order; the title in capitals on two lines, the first in the neon gradient and the second white, at least 96 pixels at 1440 and 44 at 390, with its halo, where every pixel up to 2 pixels outside the first line's letters leaves the nearest letter colour at 3:1 or more at the halo's strongest; the brightest pixel behind the badge, tagline and facts, at the halo's strongest, no brighter than `glow`; home cards that grow 5%; one main heading, name and tagline from the settings, `TODO(owner)` in each number tile without a value, no link for a tile without a page, no button that leads nowhere, the first screen readable at 1366 by 768, and none of the old claims in the page (a list in the test); the hero's second haze and its brightest spot measured as contracts/design-tokens.md says
- [x] T049 [US2] Implement `lib/content/home.ts` and `components/blocks/truss-icon.tsx`, and build `app/(site)/page.tsx` after the prototype (data-model.md HomeContent.facts, HomeContent.stats, HomeContent.tiles, HomeContent.services); the hero carries the `haze` a second time (contracts/design-tokens.md), and `title-shade` lies under the first title line only

### Sparkle

- [x] T050 [P] [US2] Write failing Playwright tests in `e2e/sparkle.spec.ts` on `/design/sparkle` (FR-023, SC-010): it loads after the `load` event; while it runs it draws at least once and at most 31 times in each second, on any machine; a picture costs under 12.5 milliseconds of the processor (long tasks are counted by T035), and a press is answered within 200 milliseconds; stops when paused, off screen and in a hidden tab, and goes on afterwards; the button is named, 44 pixels and works by keyboard; pointer and scroll shift it, not while paused; under reduced motion the still dots, no button, and the canvas script is never requested; still dots without WebGL2; no endless movement and no dead button without scripts; the button also stops and resumes the breathing title and the cue, and works on a page without the sparkle; a lost drawing context comes back; no console errors
- [x] T051 [US2] Implement `components/effects/pause-effects.tsx`, `components/effects/sparkle-scene.tsx` and `components/effects/sparkles.ts`, shown with the other endless presets on `app/design/sparkle/page.tsx` (research R13)

### Blocks, motion set and style guide

- [x] T052 [P] [US2] Write failing tests in `tests/blocks/blocks.test.tsx` and `e2e/components.spec.ts` (FR-019, FR-024, FR-025): `StatTile` in four accent colours, each readable; and on `/design` every colour, gradient, text style, button, card, table and toast, each motion preset that ends by itself, a list that rises in turn and stays, and four stat tiles in four colours
- [x] T053 [US2] Restyle the blocks in `components/blocks/` (contact band, equipment badge, filter panel, notice, stat tile with its `accent`, step indicator, table) and `components/shell/auth-frame.tsx`, and complete the style guide in `app/design/page.tsx` and its sample files

### Checks

- [x] T054 [P] [US3] Repair the suites of Phase 5: in `e2e/accessibility.spec.ts` the exceptions for gradient text also check full opacity and an allowed gradient, know the new utilities and no longer the stage; in `e2e/support/overlays.ts` a toast cannot close by itself while it is checked; in `e2e/motion.spec.ts` the new rule (position, size and opacity; colours of text, edges and fills up to 0.3 seconds; endless movement only with a pause button) nothing growing under reduced motion, and the cases for scroll-linked reveals replaced by `Reveal`. Show for each change that it can fail
- [x] T055 [P] Write a failing Vitest test in `tests/repo/editor-settings.test.ts` (FR-027): `.vscode/settings.json` and `.vscode/extensions.json` parse, git ignores neither, and both name the Prettier formatter
- [x] T056 Add `.vscode/settings.json` and `.vscode/extensions.json`, and allow the first in `.gitignore`

### Joining

- [x] T057 [US2] Write failing tests: in `e2e/home.spec.ts` the hero has the sparkle and one pause button, which stops every endless movement on the page; in `e2e/pictures.spec.ts` (FR-026, research R14) pictures of every page in `e2e/support/pages.ts`, the open drop-down and the open phone menu; without scripts `/contact` shows the phone, email and profiles, also when the settings cannot be read (FR-004, FR-011)
- [ ] T058 [US2] Put `<SparkleScene />` and `<PauseEffects />` into the hero in `app/(site)/page.tsx`, run every suite in every project, and fix what they find in `app/` and `components/`; remove the placeholder in front of the details in `app/(site)/contact/page.tsx`, which are already read with the frame; let `components/ui/skeleton.tsx` pulse at most three times, under 5 seconds, and then stand still
- [ ] T059 [US2] Show the owner, beside the old app at 1440, 768 and 390 pixels: the home page, `/design/frame` with an open gradient panel, and the open phone menu; after the owner's yes, commit the approved pictures in `e2e/pictures.spec.ts-snapshots/` and prove that a changed colour token fails the test (FR-026, SC-011)

## Dependencies

- Phase 1, then Phase 2, then the stories. US1 comes first: every other story uses its frame.
- US2 needs T018 to T020. US3 needs US1 and US2. US4 and US5 need US1; US5 also uses US2's table and tiles.
- Phase 9 comes before the open tasks of Phases 5 to 7. Inside it: T039 to T044 first; then the header, home, sparkle, blocks and checks groups in any order; then T057 to T059.
- After Phase 9: T026 to T030 are closed, then Phases 6 and 7. Their pages join the picture tests.
- Phase 8 comes last.

## Parallel work

- Tests marked [P] in one phase touch different files and can be written together: T004, T005 and T009; T011 to T015; T022 and T023; T026 to T029.
- Until 2026-12-31 implementation ran one task at a time, because the pieces share `app/globals.css` and `components/`.
- In Phase 9 only the theme group writes `app/globals.css`. After it, five groups share no file and can be built at the same time: T045 to T047, T048 and T049, T050 and T051, T052 and T053, and T054 to T056. Browser tests run one at a time.

## Strategy

- **MVP**: Phases 1 to 3 give a branded site with a working frame, home page and contact page.
- Phase 9 gives the owner the first screen to judge; nothing after it starts before that.
- Each later phase adds one story and leaves every earlier test passing.
