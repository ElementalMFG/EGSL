# Research: Design system and site shell

Sources: the installed Next.js guides (`node_modules/next/dist/docs`), the installed Base UI docs
(`node_modules/@base-ui/react/docs`), the shadcn registry (4.24.1), the legacy app, and trials on this machine.

## R1: Heading and body typefaces

- **Decision**: Orbitron (variable, 700 to 900, capitals for the largest headings) for headings; Inter for body text and for all numbers. Both through `next/font/google`, which downloads them at build time and serves them from the site.
- **Rationale**: eleven free typefaces were rendered beside the logo. Orbitron has the same wide, squared capitals and comes in several weights. Its zero has a slash, so prices and phone numbers use Inter. R-025 already names Inter for body text. Both use the Open Font License.
- **Alternatives considered**: Zen Dots (close, one weight only), Michroma and Bruno Ace (too thin), Oxanium, Chakra Petch, Saira and Tektur (narrower than the logo).

## R2: Colours

- **Decision**: the values in [contracts/design-tokens.md](./contracts/design-tokens.md), defined once in `app/globals.css`. One dark theme: the tokens sit on `:root`, with `color-scheme: dark`. The `dark` variant is redefined to always apply, so the `dark:` styles inside shadcn components take effect.
- **Rationale**: the logo's own blue is only 2:1 on black, so it fills shapes and glows, while a lighter blue of the same hue is used for text (8.7:1 on the page, 6.3:1 on the brightest glow). Every pairing was calculated.
- **Alternatives considered**: a `.dark` class on `<html>` (a second, unused light set would remain and could leak).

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

## R9: Motion

- **Decision**: CSS only: transitions, plus scroll-driven reveals (`animation-timeline: view()`) inside `@supports` and `@media (prefers-reduced-motion: no-preference)`. Only `transform` and `opacity` move; glows fade through the opacity of a pseudo-element. Browsers without scroll timelines show the content at once.
- **Rationale**: it needs no script and can't hide content if a script fails. The constitution names Motion as the animation library; nothing in 002 needs a library, so it is added by the first feature that does.

## R10: Testing in three browser engines

- **Decision**: Playwright projects: `desktop` (Chromium), `mobile` (Pixel 7), `firefox` and `safari` (WebKit, iPhone). Chromium runs everything; Firefox and WebKit run the journeys. `npm run e2e:install` installs all three; CI already calls that script, so no workflow file changes.
- **Verified**: all three engines start on the workstation. WebKit needed three system libraries, installed through `cc-root`.

## R11: Settings during the browser tests

- **Decision**: a small stand-in server, `e2e/support/settings-server.mjs`, answers `POST /rest/v1/rpc/public_settings`. Playwright starts it and points the site at it. It starts with 001's public seed values and no phone number. One last test adds a phone number and waits for it to appear.
- **Rationale**: the CI browser job has no database, and changing the workflow needs the owner. The real function is already covered by 001's pgTAP tests, and `quickstart.md` checks the site against the real local stack.

## R12: Speed

- **Decision**: a Playwright test in Chromium with a 4x slower processor and a slow-4G connection measures largest contentful paint, layout shift and the delay after opening the menu, against 2.5 s, 0.1 and 200 ms.
- **Rationale**: no new tool or service. 018 owns field monitoring and Lighthouse budgets.
