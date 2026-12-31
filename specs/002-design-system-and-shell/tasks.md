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

- [x] T004 [P] Write a failing Vitest test in `tests/design/contrast.test.ts` that reads the values in `app/globals.css` and proves every token and rule of contracts/design-tokens.md, including gradient stops and the brightest glow (SC-008), and that no light theme is left
- [x] T005 [P] Write a failing Vitest test in `tests/design/colour-lint.test.ts` that runs the project's ESLint configuration on samples: hex, `rgb()`, `hsl()`, `oklch()`, palette classes and arbitrary colour classes are refused in `app/` and `components/`; token classes pass
- [x] T006 Define the tokens and utilities of contracts/design-tokens.md in `app/globals.css` (research R2, R9), including reduced motion and forced colours; load Orbitron and Inter and set the title template and dark `color-scheme` in `app/layout.tsx` (research R1)
- [x] T007 Add the colour rule to `eslint.config.mjs` (research R3)
- [x] T008 Add the shadcn components listed in contracts/shell.md to `components/ui/` with the shadcn CLI, then raise text and control sizes to FR-021, use the three button levels and the gradient main button, and remove any raw colour
- [x] T009 [P] Write failing Vitest tests in `tests/design/reference-page.test.ts`: with the switch unset every page under `app/design/` ends in `notFound()`, and all of them are marked `noindex`
- [x] T010 Implement the switch in `lib/design/reference-page.ts` and the reference layout in `app/design/layout.tsx` (research R8)

## Phase 3: User Story 1 - A visitor finds their way and can always get in touch (P1)

**Goal**: one header, menu and footer on every public page, with contact one step away.
**Independent test**: `/design/frame`, `/` and `/contact` pass the shell and link tests in all three engines.

- [x] T011 [P] [US1] Write failing Vitest tests in `tests/settings/public-settings.test.ts`: every rule and fallback of PublicSettings in data-model.md, malformed values (a number as a phone, a `javascript:` profile) count as missing, one retry, the 3-second limit, a failed read returns `{ ok: false }` and never throws, and the cache lifetime of research R6
- [x] T012 [P] [US1] Write failing Vitest tests in `tests/shell/site-nav.test.ts`: the current-entry rule, sub-entries have descriptions, the section's own page comes first, and every `siteNav` address has a page file under `app/(site)/`
- [x] T013 [P] [US1] Write failing Vitest tests in `tests/shell/contact-details.test.tsx`: the phone is a call link when set, plain `TODO(owner)` when missing, and absent when settings can't be read, while the contact button always shows; the same for the email; profiles show only when valid; the account and basket places draw nothing when empty and show what they are given (FR-020)
- [x] T014 [P] [US1] Write failing Playwright tests in `e2e/shell.spec.ts` for US1 scenarios 1 to 8 and the edge cases (menu open while the window widens, a phone on its side, no JavaScript), at 1440, 768, 390, 360 and 320 pixels wide; on `/design/frame` for the menus and on `/` and `/contact` for the real frame. Also: the home page shows the logo, tagline and contact button, and no starter page, icon, title or file is left (FR-017)
- [x] T015 [P] [US1] Write failing Playwright tests in `e2e/links.spec.ts`: every header and footer link on every listed page answers with a real page (SC-003)
- [x] T016 [US1] Implement `lib/settings/public-settings.ts` and `lib/settings/contact.ts` (data-model.md PublicSettings.name, PublicSettings.tagline, PublicSettings.phone, PublicSettings.email, PublicSettings.facebook, PublicSettings.instagram)
- [x] T017 [US1] Implement `siteNav`, `sampleNav` and the current-entry rule in `lib/navigation/site-nav.ts` (data-model.md NavEntry.label, NavEntry.href, NavEntry.description, NavEntry.children)
- [x] T018 [US1] Add the wordmark as `public/brand/eg-wordmark.png` and build the header in `components/shell/site-header.tsx`, `desktop-nav.tsx` and `mobile-nav.tsx`: sticky, clear at the top and solid after scrolling, one row on phones (FR-002), places for account and basket (FR-020), menus per research R5
- [x] T019 [US1] Build `components/shell/site-footer.tsx`, `components/blocks/owner-todo.tsx`, and `components/shell/site-frame.tsx` with the skip link and the `<noscript>` menu link
- [x] T020 [US1] Create `app/(site)/layout.tsx`, the simple branded home page `app/(site)/page.tsx`, `app/(site)/contact/page.tsx`, and the frame reference page `app/design/frame/page.tsx`; delete `app/page.tsx`, `app/favicon.ico` and the starter files in `public/`; add `app/icon.png` and `app/apple-icon.png` ("EG" in the brand typeface) (FR-004, FR-017)
- [x] T021 [US1] Write and pass `e2e/settings-change.spec.ts`: a phone number added to the settings appears as a call link without a new build (FR-005)

## Phase 4: User Story 2 - The site looks like EG (P1)

**Goal**: every shared piece in EG's look, on one reference page.
**Independent test**: `/design` shows each block in each state; contrast, lint and look tests pass.

- [x] T022 [P] [US2] Write failing Vitest tests in `tests/blocks/blocks.test.tsx` for the blocks in contracts/shell.md: heading levels, names and states announced; the type badge always says the type in words and falls back to neutral; the image stand-in appears when an image fails; the step indicator marks the current step; the table names its cells on small screens; the contact band always links to `/contact`
- [x] T023 [P] [US2] Write failing Playwright tests in `e2e/look.spec.ts`: near-black page and light text with a light-theme device; Orbitron headings and Inter body; glow, gradient heading, and cards and main buttons that light up on hover and on keyboard focus (FR-018); no green as a brand colour; text at least 12 px and body 16 px; controls at least 24 px and main controls 44 px on phones (FR-021); every building block of FR-009 present on `/design`
- [x] T024 [US2] Implement `lib/design/equipment-type.ts` (data-model.md EquipmentType) and the blocks of contracts/shell.md in `components/blocks/`, except `OwnerTodo` and `SectionBoundary`
- [x] T025 [US2] Build `app/design/page.tsx` with every colour, text style, `components/ui` and `components/blocks` piece in its normal, hover, focus, disabled and error states, and the sign-in frame in `components/shell/auth-frame.tsx` with `app/design/sign-in/page.tsx` (FR-010, FR-020)

## Phase 5: User Story 3 - Everyone can use the site (P1)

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

- [ ] T031 [P] [US4] Write failing Playwright tests in `e2e/errors.spec.ts` for US4 scenarios 1 to 5: status 404 inside the frame with links home and to contact; a failed section leaves the rest working; "Try again" works; a failed page keeps the header and footer; a failed frame shows a branded page that reloads; no technical details, only a reference code; no debug or status information on any page
- [ ] T032 [US4] Implement `components/blocks/section-boundary.tsx`, `app/(site)/error.tsx`, `app/not-found.tsx` and `app/global-error.tsx` (research R7), and the fault pages `app/design/faults/{section,page,frame}/page.tsx`

## Phase 7: User Story 5 - The admin area has its own frame (P3)

**Goal**: one admin layout for later features, reachable only on the reference page.
**Independent test**: `/design/admin` passes at 1440, 768 and 390 pixels wide.

- [ ] T033 [P] [US5] Write failing Playwright tests in `e2e/admin-frame.spec.ts` for US5 scenarios 1 to 3: exactly one side menu, the current section marked, folding below 1024 pixels with focus handled, tables that fit a 390-pixel screen, and `/admin` answering 404
- [ ] T034 [US5] Build `components/shell/admin-frame.tsx` and `app/design/admin/page.tsx` with sample tiles, tabs and a table (FR-016)

## Phase 8: Polish and cross-cutting

- [ ] T035 [P] Write `e2e/performance.spec.ts` (research R12) and meet its limits on `/`, `/contact` and `/design/frame` (SC-005), also when the typefaces are slow or fail to load
- [ ] T036 Compare the new screens with the old ones at 1440 and 390 pixels wide, and record a result and place for every row in the "Keep" and "Faults" tables of `specs/002-design-system-and-shell/legacy-parity.md`; fix every row not met (FR-022, SC-009)
- [ ] T037 [P] Update `docs/rebuild/backlog.md` (what 002 leaves for 003 to 007, 011, 017 and 018), `.claude/agents/ui-builder.md` (the token and shell contracts, and `e2e/support/pages.ts` instead of `PUBLIC_PAGES`), and `README.md` (the reference page)
- [ ] T038 Run quickstart.md from start to finish, including the real-settings check against the local stack and `/design` being off without the switch

## Dependencies

- Phase 1, then Phase 2, then the stories. US1 comes first: every other story uses its frame.
- US2 needs T018 to T020. US3 needs US1 and US2. US4 and US5 need US1; US5 also uses US2's table and tiles.
- Phase 8 comes last.

## Parallel work

- Tests marked [P] in one phase touch different files and can be written together: T004, T005 and T009; T011 to T015; T022 and T023; T026 to T029.
- Implementation runs one task at a time, because the pieces share `app/globals.css` and `components/`.

## Strategy

- **MVP**: Phases 1 to 3 give a branded site with a working frame, home page and contact page.
- Each later phase adds one story and leaves every earlier test passing.
