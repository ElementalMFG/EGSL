# Research: Design system and site shell

Sources: the installed Next.js guides (`node_modules/next/dist/docs`), the installed Base UI docs
(`node_modules/@base-ui/react/docs`), the shadcn registry (4.24.1), the legacy app, and trials on this machine.

## R1: Typeface (changed 2026-12-31)

- **Decision**: Inter for everything, variable weight, through `next/font/google`, which downloads it at build time and serves it from the site.
- **Rationale**: the original used Inter only, and the owner chose the original look. Heavy weights (700 to 900) give the titles their force. It uses the Open Font License.
- **Replaced**: Orbitron for headings (2026-12-30), chosen for its likeness to the logo.

## R2: Colours (changed 2026-12-31)

- **Decision**: the values in [contracts/design-tokens.md](./contracts/design-tokens.md), defined once in `app/globals.css`. One dark theme: the tokens sit on `:root`, with `color-scheme: dark`. The `dark` variant is redefined to always apply, so the `dark:` styles inside shadcn components take effect.
- **Rationale**: the original palette. Calculated: neon green is 15.7:1 on black, cyan 8.7:1, orange 8.6:1. Purple is 4.96:1 on black but 3.35:1 on the brightest haze, so small text uses `#b39bff` (6.1:1 there). The three glows of the haze, all at full strength on one spot, give at most `#0f2f37`, on which quiet text is still 5.6:1. Painted twice, as in the prototype's hero, it would fall to 3.5:1 in that worst case, so the haze is painted once.
- **Replaced**: the blue palette taken from the logo (2026-12-30).

## R3: Rejecting hand-typed colours

- **Decision**: an ESLint `no-restricted-syntax` rule for `app/` and `components/` that rejects hex, `rgb()`, `hsl()` and `oklch()` values, Tailwind's own palette classes (`bg-zinc-50`, `text-white`), and arbitrary colour classes (`bg-[#123456]`).
- **Rationale**: no new dependency, and it runs in the required "checks" job.
- **Alternatives considered**: a Tailwind lint plugin (a new dependency for one rule).

## R4: Contrast on gradients and glows

- **Decision**: a Vitest test reads the token values from `app/globals.css` and calculates each allowed pairing against the page, card, raised and brightest-glow backgrounds, and each stop of a gradient used on text.
- **Rationale**: axe reports text on gradients as "incomplete", not as a violation.

## R5: Menus

- **Decision**: shadcn `navigation-menu` (Base UI) for the desktop menu, with hover-opening cancelled through `eventDetails.cancel()` when the reason is `trigger-hover`. shadcn `sheet` (a modal dialog) for the phone and admin menus.
- **Rationale**: Base UI handles Escape, outside clicks, arrow keys and focus return. A modal dialog traps focus and locks page scroll, as US1 scenario 4 requires.
- **Without JavaScript**: the footer holds every section link, including sub-entries, as plain links. A `<noscript>` "Menu" link replaces the menu button and jumps to them.
- **Alternatives considered**: Base UI Drawer (adds swipe handling that nothing asks for).

## R6: Reading the business settings

- **Decision**: `lib/settings/public-settings.ts` calls `public_settings()` with a cookie-free anonymous client inside a `'use cache'` function with `cacheLife({ stale: 30, revalidate: 60, expire: 300 })`. It allows 3 seconds and one retry, and returns `{ ok: true, settings }` or `{ ok: false }`. It never throws.
- **Rationale**: request cookies are not allowed in `'use cache'`, so `createServerSupabase()` can't be used. An `expire` of 300 seconds is the shortest that is still prerendered, and it caps the age of a value at FR-005's 5 minutes. A returned failure keeps the same lifetime, so a page built while the database is down corrects itself. A thrown and caught one would not be refreshed.
- **Validation**: each key has its own Zod schema; a value that fails counts as missing.

## R7: Error pages

- **Decision**: a root layout with only `<html>` and fonts; a `(site)` route group whose layout is the public frame; `app/(site)/error.tsx` for a failed page (the frame stays); `app/not-found.tsx` rendering the public frame itself; `app/global-error.tsx` for a failed frame; and a `SectionBoundary` made with `catchError` from `next/error` for one section. There is no root `app/error.tsx`, so a fault outside `(site)` reaches `global-error`.
- **Rationale**: these are the framework's own conventions. `error.tsx` does not wrap the layout beside it. In production the framework replaces server error messages with a `digest`, which is the reference code to show.

## R8: The reference page

- **Decision**: `app/design/**`, switched on by `ENABLE_REFERENCE_PAGE=1` when the site is built. Without it, every page there returns "not found". The pages are marked `noindex`. E2E builds with the switch on; a second test proves the default is off.
- **Rationale**: the checks need a production build, and FR-010 needs the page off by default.

## R9: Motion (changed 2026-12-31)

- **Decision**: CSS for everything but the sparkle (R13). Lists rise once: a small client part, `Reveal`, watches with `IntersectionObserver`, hides only lists still below the screen and shows each one for good. Only transform and opacity move; a glow is the shadow of a pseudo-element that fades by opacity. Colours of text, edges and fills may fade for up to 0.3 seconds. A `linear()` curve gives the spring of dialogs and drawers.
- **Endless movement** runs only while `<html data-effects="playing">` is set by the pause button's component. So without scripts nothing moves for ever, and one attribute stops it all (WCAG 2.2.2).
- **Rationale**: scroll-linked CSS (`animation-timeline: view()`) plays backwards when the visitor scrolls up, so it cannot rise once. The server sends every list visible, so without scripts nothing is hidden. Animating a shadow or filter repaints in every frame. No library is needed: Motion waits for a gesture or layout animation.
- **Replaced**: the rule that allowed short reveals only (2026-12-30).

## R10: Testing in three browser engines

- **Decision**: Playwright projects: `desktop` (Chromium), `mobile` (Pixel 7), `firefox` and `safari` (WebKit, iPhone). Chromium runs everything; Firefox and WebKit run the journeys. `npm run e2e:install` installs all three; CI already calls that script, so no workflow file changes.
- **Verified**: all three engines start on the workstation. WebKit needed three system libraries, installed through `cc-root`.

## R11: Settings during the browser tests

- **Decision**: a small stand-in server, `e2e/support/settings-server.mjs`, answers `POST /rest/v1/rpc/public_settings`. Playwright starts it and points the site at it. It starts with 001's public seed values and no phone number. One last test adds a phone number and waits for it to appear.
- **Rationale**: the CI browser job has no database, and changing the workflow needs the owner. The real function is already covered by 001's pgTAP tests, and `quickstart.md` checks the site against the real local stack.

## R12: Speed

- **Decision**: a Playwright test in Chromium on a pretended phone measures largest contentful paint, layout shift and the delay after opening the menu, against 2.5 s, 0.1 and 200 ms. The first and the last are medians of several loads; the layout shift must hold in every load.
- **The pretended phone**: slow 4G, and a processor 4 times slower than a quick computer. A fixed piece of work is timed once per run, and its best time decides how much the computer is slowed down: 4 times at most, less when the computer is slower itself. A load waits while the computer is much slower than in its best moment, for a minute in all at most. Below 2 times the test fails, because it would measure the computer. This makes different computers more alike, but not equal: each report names the slowdown.
- **Not measured**: a press while the page still starts, painting with the pixels of a real phone, and what it costs to paint the sparkle (018): the tests of the press and of the long tasks switch its painting off, because without a graphics chip the browser copies each picture through the slowed-down page.
- **Rationale**: no new tool or service. 018 owns field monitoring and Lighthouse budgets.

## R13: The sparkle (2026-12-31)

- **Decision**: one small WebGL2 canvas of our own, loaded with `import()` after the page's `load` event. It joins the original's rising dots and its turning cloud of sparkles, and draws at most 30 pictures a second. Under reduced motion it is never loaded; the still CSS dots stay. Pointer and scroll shift the cloud slightly by depth.
- **Rationale**: `docs/rebuild/legacy-review/technology.md` measured 1.6 kB for a small canvas against 257 kB more for React Three Fiber, for the same picture. The prototype proves the shader.
- **Without WebGL2** still dots in CSS stay in place.
- **Alternatives considered**: three.js or React Three Fiber (kept for the 3D tools of 052); a 2D canvas (more work for the processor per dot).

## R14: Picture tests (2026-12-31)

- **Decision**: Playwright's own `toHaveScreenshot`, in the `desktop` and `mobile` projects (Chromium), under reduced motion, where the sparkle is still dots at fixed places, and with the pictures kept in git beside the test.
- **Rationale**: no new tool or service, and the required E2E job already runs it and keeps the pictures of a failure. No workflow change.
- **Measured on the first CI run**: the approved pictures come from CI's report. The workstation draws up to 77 pixels of a page one step of 255 differently, so 150 pixels may differ by a step or two, and none by more. A change of `--neon-green` by one step alters at least 1819 pixels, and all 27 pictures then fail.

## R16: Halo behind gradient letters (2026-12-31)

- **Decision**: three layers: glowing copy, a dark separation, then the text. A soft dark shadow (`title-shade`) comes first; an opaque outline (`title-gap`) is the fallback, because a hard edge can make the title look drawn. The rule is in contracts/design-tokens.md; the controller judges a picture beside the original.
- **Rationale**: calculated with the WCAG formula, mixing `#00ff88` over the background. The cyan end `#06b6d4` keeps 3:1 up to 39.3% green on black and 24.8% on `#0f2f37`. The prototype adds 75% and 45%, together up to 86%, where cyan has only 1.33:1. With an opaque outline the letter borders on black: 8.65:1. A soft shadow is measured in the browser. The halo keeps the original's strength, 70%.
- **Alternatives considered**: a glow of at most 20% (too weak for the original look, but the limit where there is no outline).

## R15: The prototype (2026-12-31)

A scratch copy of the project showed the approved direction. Its look, order and shader are the model; its files
are not merged as a whole. Measured on it: no axe violations and no sideways scrolling on `/` and `/contact`; 22 of
34 links on `/` lead nowhere (`#`); cards and buttons still grow under reduced motion; the sparkle
loads its canvas under reduced motion too; it does not respond to pointer or scroll; without scripts the pause button is there but
dead while CSS effects run on. `execution-plan.md` says for each file what is taken over.
