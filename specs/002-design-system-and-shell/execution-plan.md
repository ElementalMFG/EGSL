# Design system and site shell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** EG's own look defined once, one accessible frame on every page with contact always one step away, branded error pages, and an admin frame, all shown on a reference page and checked in three browser engines.

**Architecture:** Tailwind 4 tokens in `app/globals.css`; shadcn/ui (Base UI) in `components/ui`; our pieces in `components/blocks` and `components/shell`. Pages are Server Components; only menus, the boundary, the image stand-in and toasts are client code. Contact details come from `public_settings()` through a 5-minute cache.

**Tech Stack:** Next.js 16.5.3 (Cache Components on), React 19, Tailwind 4, shadcn 4.24.1 `base-nova`, Zod 4, Vitest 5, Playwright with axe. No new packages.

**Spec:** `specs/002-design-system-and-shell/spec.md` (with `plan.md`, `research.md`, `data-model.md`, `contracts/`, `legacy-parity.md`)

## Global Constraints

- "Every task goes red, then green, then refactor." "Tests must fail without the change they prove."
- "Never invent business facts: phone numbers, addresses, prices, policies, certifications, team members, testimonials, partner brands or client lists." "A missing fact renders as a visible `TODO(owner): …`". Sample content on reference pages is plainly labelled as a sample.
- "WCAG 2.2 AA, axe-clean." "Motion for animation, respecting `prefers-reduced-motion`": 002 uses CSS only (research R9); only `transform` and `opacity` move.
- Colours, fonts and utilities are those of contracts/design-tokens.md. No raw colour values outside `app/globals.css`.
- TypeScript strict, "no `any` and no `@ts-ignore`". No new npm dependencies.
- "LCP < 2.5 s, CLS < 0.1, INP < 200 ms on mobile".
- The secret key is never used here. No admin page becomes reachable.
- Read the matching guide in `node_modules/next/dist/docs/` before using a Next.js API, and `node_modules/@base-ui/react/docs/` before using a Base UI part.
- shadcn components are added with `npx shadcn add <name>`, not copied by hand.
- The legacy repository is read-only and shows intent only. Never open `.env*` or `.history/`; never copy its code or copy text.
- `.github/workflows/`, `.claude/settings.json` and `.claude/hooks/` are not edited.
- Commits: `git add` and `git commit` as separate commands, explicit pathspecs, no `cd <dir> &&` prefix, never push.

## Review Focus

- The owner saves the phone as a number, or with letters in it: it counts as missing and never becomes a broken call link (Task 4).
- The database is down while the site is built: the page corrects itself later instead of staying without a phone number (Tasks 4 and 5).
- The phone menu is open while the phone is turned or the window widened: the page must scroll again (Task 5).
- A menu link to the page the visitor is already on: the menu still closes (Task 5).
- Long words, 200% zoom or bigger text in the header row at 320 pixels: it wraps or shrinks, never overflows (Tasks 5 and 7).

---

### Task 1: Browser-test setup and the reference-page switch

**Covers:** T001, T002, T003
**Agent:** general-purpose

**Files:**

- Create: `e2e/support/settings-server.mjs`, `e2e/support/pages.ts`
- Modify: `playwright.config.ts`, `package.json`, `e2e/accessibility.spec.ts`, `lib/env/schema.ts`, `.env.example`, `specs/001-data-foundation/contracts/env.md`
- Test: `tests/env/env.test.ts`, `tests/e2e-support/settings-server.test.ts`

**Interfaces:**

- Produces: `PAGES: readonly { path: string; reference: boolean }[]` from `e2e/support/pages.ts`; the stand-in server on port 3199 with `POST /rest/v1/rpc/public_settings` (rows `{ key, value }`), `PUT /__test/settings` (body `{ key: value }`, `null` removes), `POST /__test/reset`; `serverEnv.ENABLE_REFERENCE_PAGE?: '1'`.

- [ ] **Step 1: Failing tests.** Env: `'1'` is accepted, `''` is unset, `'true'` is refused with the fixed message style of the file, and the key is not in `parseClientEnv`'s result. Server: the default rows equal the public `set` rows of `supabase/seed/10-settings.sql` (read the file in the test) and hold no phone; a `PUT` adds one; reset removes it.
- [ ] **Step 2:** implement both; tests pass.
- [ ] **Step 3:** Playwright: `webServer` is a list: the settings server, then the site (`npm run build`, then `node_modules/.bin/next start -p 3100`) with `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3199`, placeholder keys and `ENABLE_REFERENCE_PAGE=1`. Projects as in tasks.md T001; `settings-change` depends on the other projects. `e2e:install` installs `chromium firefox webkit`.
- [ ] **Step 4:** `npm run test:e2e` passes and exits promptly (it once took 2.4 minutes for two 1-second tests while the database tests ran beside it: find out whether shutdown was the cause, and report). `npm run check` passes. Commit.

### Task 2: Tokens, typefaces and the colour rule

**Covers:** T004, T005, T006, T007
**Agent:** test-engineer (step 1), then general-purpose

**Files:**

- Modify: `app/globals.css`, `app/layout.tsx`, `eslint.config.mjs`
- Test: `tests/design/contrast.test.ts`, `tests/design/colour-lint.test.ts`

**Interfaces:**

- Produces: every token class of contracts/design-tokens.md; utilities `section-glow`, `heading-gradient`, `card-glow`, `reveal`; `font-heading`, `font-sans`; the title template `%s | E.G. Sound & Lighting`.

- [ ] **Step 1: Failing tests**, committed on their own. Contrast: parse the custom properties of `app/globals.css`, compare every value with the table in contracts/design-tokens.md, and calculate every rule listed under it. Lint: use the `ESLint` class with the project configuration and `lintText` on virtual files `app/x.tsx` and `components/x.tsx`; refuse `#fff`, `rgb(0 0 0)`, `hsl(…)`, `oklch(…)`, `bg-zinc-50`, `hover:text-white`, `bg-[#123456]`, inside template strings too; accept `bg-card text-brand` and the words "black" and "white" in normal text.
- [ ] **Step 2:** implement research R1, R2, R3 and R9. `@custom-variant dark` always applies. Reduced motion switches off every animation, transition and smooth scroll. `scroll-padding-top` keeps jump targets clear of the header.
- [ ] **Step 3:** the starter `app/page.tsx` breaks the new rule: reduce it to a heading with the business name; Task 5 replaces it. `npm run check` passes. Commit.

### Task 3: shadcn components and the reference layout

**Covers:** T008, T009, T010
**Agent:** ui-builder

**Files:**

- Create: the `components/ui/` files listed in contracts/shell.md, `app/design/layout.tsx`, `app/design/page.tsx` (first version: the raw components)
- Create (by a general-purpose agent if the scope hook refuses `lib/`): `lib/design/reference-page.ts`
- Modify: `components/ui/button.tsx`, `e2e/support/pages.ts`
- Test: `tests/design/reference-page.test.ts`

**Interfaces:**

- Produces: `assertReferencePage(): void`, which calls `notFound()` unless `ENABLE_REFERENCE_PAGE` is `1`; button variants and sizes as in contracts/shell.md.

- [ ] **Step 1: Failing test:** with the switch unset, `assertReferencePage()` ends in `notFound()`; with `1` it returns. Every `page.tsx` under `app/design/` calls it (checked over the files found, so later pages are covered), and the layout's metadata has `robots: { index: false, follow: false }`.
- [ ] **Step 2:** add the components. Raise body-size text to `text-base` where people read it, nothing below `text-xs`, and control heights to contracts/shell.md. Overlays and focus rings use tokens. `npm run lint` finds no raw colour.
- [ ] **Step 3:** check `/design` in the browser at 1440 and 390 pixels wide. `npm run check` passes and the accessibility test passes with `/design` listed. Commit.

### Task 4: Settings and navigation data

**Covers:** T011, T012, T016, T017
**Agent:** test-engineer (step 1), then general-purpose

**Files:**

- Create: `lib/settings/public-settings.ts`, `lib/settings/contact.ts`, `lib/navigation/site-nav.ts`
- Test: `tests/settings/public-settings.test.ts`, `tests/shell/site-nav.test.ts`

**Interfaces:**

- Produces: `readPublicSettings(): Promise<PublicSettingsResult>`; `type PublicSettingsResult = { ok: true; settings: PublicSettings } | { ok: false }`; `parsePublicSettings(rows: unknown): PublicSettings`; `CONFIRMED_NAME`, `CONFIRMED_TAGLINE`; `phoneHref(phone: string): string`; `type NavEntry`; `siteNav`, `sampleNav: readonly NavEntry[]`; `isCurrent(entry: NavEntry, pathname: string): boolean`.

- [ ] **Step 1: Failing tests**, committed on their own, for every rule of data-model.md PublicSettings and NavEntry and of research R6. Include a phone given as the number `5551234567`, one with letters, 6 and 16 digits, `javascript:` and look-alike profile hosts (`facebook.com.example.net`), a repeated key, rows that are not a list, a first failure followed by a success, two failures, and a read that hangs past 3 seconds (fake timers). A fast-check property: `parsePublicSettings` never throws, and `phoneHref` returns only `tel:`, an optional `+`, and digits.
- [ ] **Step 2:** implement. `site-nav.test.ts` checks that each `siteNav` address has a page under `app/(site)/`; `siteNav` is empty until Task 5 adds Contact with its page.
- [ ] **Step 3:** `npm run check` passes. Commit.

### Task 5: The public frame, home and contact pages

**Covers:** T013, T014, T015, T018, T019, T020, T021
**Agent:** test-engineer (step 1), then ui-builder

**Files:**

- Create: `components/shell/{site-header,desktop-nav,mobile-nav,site-footer,site-frame}.tsx`, `components/blocks/owner-todo.tsx`, `app/(site)/{layout,page}.tsx`, `app/(site)/contact/page.tsx`, `app/design/frame/page.tsx`, `app/icon.png`, `app/apple-icon.png`, `public/brand/eg-wordmark.png`
- Modify: `lib/navigation/site-nav.ts` (Contact), `e2e/support/pages.ts`, `app/design/layout.tsx`
- Delete: `app/page.tsx`, `app/favicon.ico`, `public/{file,globe,next,vercel,window}.svg`
- Test: `tests/shell/contact-details.test.tsx`, `e2e/shell.spec.ts`, `e2e/links.spec.ts`, `e2e/settings-change.spec.ts`

**Interfaces:**

- Consumes: Task 4's functions, Task 2's utilities, `NavigationMenu` and `Sheet` from Task 3.
- Produces: `<SiteFrame nav={siteNav} settings={result}>`, `<SiteHeader accountSlot basketSlot>`, `<OwnerTodo what="phone number" />`, per contracts/shell.md.

- [ ] **Step 1: Failing tests**, committed on their own: US1 scenarios 1 to 8, the FR-002 phone row at 390, 360 and 320 pixels, and the cases in tasks.md T013 to T015 and T021. The menu cases also cover: opening does not happen on hover; the menu closes when the current page's own link is chosen; the page scrolls again after the window widens with the menu open; no JavaScript (`javaScriptEnabled: false`) still reaches every section.
- [ ] **Step 2:** build the header (research R5). Components that read the path sit inside `<Suspense>` with the unmarked menu as the fallback, so later dynamic pages still build.
- [ ] **Step 3:** build the footer, frame, pages and icons. The home page has the wordmark, the tagline as its text, the contact button and nothing invented. The `EG` icons are rendered once from Orbitron and committed as images.
- [ ] **Step 4:** all of this task's tests pass in every project they run in. `settings-change` waits for the real refresh (up to 100 seconds), then resets the server.
- [ ] **Step 5:** screenshots at 1440 and 390 pixels. `npm run check` passes. Commit.

### Task 6: Building blocks and the full reference page

**Covers:** T022, T023, T024, T025
**Agent:** test-engineer (step 1), then ui-builder

**Files:**

- Create: `components/blocks/{contact-band,equipment-type-badge,filter-panel,image-with-fallback,notice,section-heading,stat-tile,step-indicator,responsive-table}.tsx`, `components/shell/auth-frame.tsx`, `app/design/sign-in/page.tsx`, `lib/design/equipment-type.ts`
- Modify: `app/design/page.tsx`, `e2e/support/pages.ts`
- Test: `tests/blocks/blocks.test.tsx`, `e2e/look.spec.ts`

**Interfaces:**

- Produces: `type EquipmentType = 'audio' | 'lighting' | 'staging' | 'video' | 'effects' | 'other'`, `EQUIPMENT_TYPES: Record<EquipmentType, { label: string; accent: string }>`, and the blocks of contracts/shell.md.

- [ ] **Step 1: Failing tests**, committed on their own, as in tasks.md T022 and T023. Size and font checks measure computed values of every visible control and text node on `/design`.
- [ ] **Step 2:** implement the blocks. Status notices and type badges always have words; decorative icons are hidden from screen readers. `ResponsiveTable` turns rows into labelled lists below 640 pixels without breaking table semantics on wide screens.
- [ ] **Step 3:** finish `/design` with every state and labelled sample data, and the sign-in frame. Screenshots at 1440 and 390 pixels, compared with `legacy-parity.md`. `npm run check` passes. Commit.

### Task 7: Accessibility, keyboard, zoom and motion

**Covers:** T026, T027, T028, T029, T030
**Agent:** test-engineer (step 1), then ui-builder

**Files:**

- Create: `e2e/keyboard.spec.ts`, `e2e/responsive.spec.ts`, `e2e/motion.spec.ts`
- Modify: `e2e/accessibility.spec.ts`; whatever the tests find in `app/` and `components/`

- [ ] **Step 1:** write the four suites as in tasks.md T026 to T029, over `PAGES`. axe runs with `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa`; "incomplete" contrast results are allowed only on elements using the gradient or glow utilities, which `contrast.test.ts` proves. Zoom at 200% is tested as half the viewport. For each suite, show that it can fail by breaking one thing, then undo that.
- [ ] **Step 2:** fix every failure in the product, not in the test. All projects pass. Commit.

### Task 8: Error pages

**Covers:** T031, T032
**Agent:** test-engineer (step 1), then ui-builder

**Files:**

- Create: `components/blocks/section-boundary.tsx`, `app/(site)/error.tsx`, `app/not-found.tsx`, `app/global-error.tsx`, `app/design/faults/{section,page,frame}/page.tsx`
- Modify: `e2e/support/pages.ts`
- Test: `e2e/errors.spec.ts`

**Interfaces:**

- Produces: `<SectionBoundary title="…">`, per research R7.

- [ ] **Step 1: Failing tests**, committed on their own, for US4 scenarios 1 to 5. The thrown test errors hold the text `secret-detail-42`, which must never reach the page.
- [ ] **Step 2:** implement. `global-error` imports its own styles and fonts, sets its own title, and does not depend on settings. The failing page keeps the real public frame: move the frame of `/design/faults/page` into a layout with an `error.tsx` beside the page.
- [ ] **Step 3:** all pass in every project. `npm run check` passes. Commit.

### Task 9: The admin frame

**Covers:** T033, T034
**Agent:** test-engineer (step 1), then ui-builder

**Files:**

- Create: `components/shell/admin-frame.tsx`, `app/design/admin/page.tsx`
- Modify: `e2e/support/pages.ts`
- Test: `e2e/admin-frame.spec.ts`

**Interfaces:**

- Produces: `<AdminFrame title nav actions?>`; `nav` is `readonly { label: string; href: string; icon: LucideIcon }[]`.

- [ ] **Step 1: Failing tests**, committed on their own, as in tasks.md T033.
- [ ] **Step 2:** implement with `Sheet` for the folded menu and `ResponsiveTable`, `StatTile` and `Tabs` for the samples. Screenshots at 1440, 768 and 390 pixels. `npm run check` passes. Commit.

### Task 10: Speed and documents

**Covers:** T035, T037
**Agent:** general-purpose

**Files:**

- Create: `e2e/performance.spec.ts`
- Modify: `docs/rebuild/backlog.md`, `.claude/agents/ui-builder.md` (text below the header only), `README.md`

- [ ] **Step 1:** write the speed test (research R12): `PerformanceObserver` for `largest-contentful-paint` and `layout-shift`, event timing for opening the phone menu, median of 3 runs. A second case blocks the typeface files: the page stays readable and its layout shift stays under 0.1.
- [ ] **Step 2:** meet the limits by changing the product, never the limits.
- [ ] **Step 3:** documents as in tasks.md T037. `npm run check` passes. Commit.

### Task 11: Side-by-side comparison and quickstart

**Covers:** T036, T038
**Agent:** general-purpose (run by the controller, who holds the old app's screenshots)

**Files:**

- Modify: `specs/002-design-system-and-shell/legacy-parity.md`; whatever is not met

- [ ] **Step 1:** capture the new screens at 1440 and 390 pixels and set them beside the old ones (old screenshots are never committed).
- [ ] **Step 2:** record a result and place for every "Keep" and "Faults" row; fix every row not met.
- [ ] **Step 3:** run quickstart.md from start to finish. Commit.
