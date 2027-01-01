# Technology for a top-tier look and feel

Checked 2026-12-31. Versions and dates come from the npm registry that day. Sizes marked "measured" are my own esbuild bundles: minified, gzip, React excluded, 1 kB = 1,000 bytes. "Unverified" is said where it applies.

## Short answer

1. **Sparkles:** write a small WebGL2 canvas ourselves (measured 1.6 kB). Do not bring back three.js for this effect. React Three Fiber 9 now works with this stack, but costs 257 kB for the same picture.
2. **Motion:** CSS first (including scroll-driven animations, now in all major engines), React `<ViewTransition>` between pages, Motion only where a gesture or layout animation needs it. No GSAP, no smooth-scroll library.
3. **Components:** shadcn/ui on Base UI stays the base. Take extra pieces from coss ui first, then Magic UI for a few effects, both MIT.
4. **Stack:** nothing needs replacing. Add a few libraries only in the feature that needs them.
5. **Where the premium feel comes from:** real event photos, one strong lighting idea, type, and instant pages. More effects will not make up for weak photos.

## 1. The sparkle scene

### What was tested

A scratch Next 16.5.3 app (React 19.3.1, Cache Components on, Turbopack production build) with a plain page, the small canvas, and React Three Fiber (R3F) with drei Sparkles. Both effects loaded with `lazy()` after `requestIdleCallback`. Chromium, phone viewport, 4x slower processor, slow-4G settings, two runs each.

| Page                    | JavaScript transferred | Long-task time over 50 ms | LCP            | Errors                                      |
| ----------------------- | ---------------------- | ------------------------- | -------------- | ------------------------------------------- |
| No effect               | 139.2 kB               | 54 and 132 ms             | 260 and 296 ms | none                                        |
| Small WebGL2 canvas     | 142.1 kB               | 68 and 136 ms             | 264 and 244 ms | none                                        |
| R3F 9.8.2 + drei 10.7.9 | 389.3 kB               | 504 and 400 ms            | 264 and 220 ms | none; one `THREE.Clock` deprecation warning |

Limits: local server, software graphics, almost empty page, two runs. LCP here shows only that late loading does not delay the text; it does not predict the real site. One reduced-motion run of the small canvas showed 386 ms and the other 22 ms, so single readings are noisy. Battery use was not measured, and no real phone was used.

### Options

| Option                | Version, date, licence                        | Size (measured) | React 19 / Next 16 Turbopack | Assessment                                                                                                |
| --------------------- | --------------------------------------------- | --------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Own WebGL2 canvas** | none                                          | **1.6 kB**      | Built and ran                | **Recommended.** All movement is in the shader; one draw call per frame. A single small component to own. |
| CSS only              | none                                          | 0               | No script                    | Good for 10 to 20 dots. More dots mean more elements and layers; no real depth.                           |
| OGL                   | 1.0.11, 2025-01-27, Unlicense                 | 13.6 kB         | Not run; plain JavaScript    | Fine library, but no release for almost two years and not needed for points.                              |
| three.js alone        | 0.188.0, 2026-12-21, MIT                      | 136.3 kB        | Not run; no React dependency | Only for real 3D models.                                                                                  |
| R3F + drei            | 9.8.2 (2026-10-14) + 10.7.9 (2026-09-25), MIT | 256.8 kB        | Built and ran                | Only for a real 3D feature, such as a dome or stage viewer.                                               |
| three.js WebGPU + TSL | in 0.188.0                                    | 231.2 kB        | Not run                      | No gain for about 70 points.                                                                              |

- **Why the old scene crashed:** R3F must match React's major version: [v8 pairs with React 18, v9 with React 19](https://github.com/pmndrs/react-three-fiber/blob/master/docs/getting-started/installation.mdx). The old app paired v8 with React 19. That is the likely cause; I did not reproduce it.
- **Upkeep risk of R3F:** 9.8.2 accepts React `>=19 <19.4`, so it can hold back a React update. [v10 is only at beta 1](https://newreleases.io/project/npm/@react-three/fiber/release/10.0.0-beta.1) (npm: 2026-12-05) and moves to WebGPU by default.
- **WebGPU:** performance reports conflict ([ICS](https://ics.media/en/entry/250501/) saw WebGL sometimes faster). The three.js manual page would not load, so its official status is unverified.

### How to build it

- Keep the lit CSS stage as the base. It is complete without the canvas, so no fallback image is needed.
- Load the canvas after the page is idle. Do not load it at all when the visitor asks for reduced motion.
- About 70 points on desktop and 35 on phones, 30 frames a second, pixel ratio capped at 1.5, `powerPreference: 'low-power'`.
- Stop drawing when the canvas is off screen or the tab is hidden. If WebGL2 is missing, slow or lost, leave the CSS stage.
- `aria-hidden`, no pointer events, behind the text, home page only.
- **Add a visible pause control.** [WCAG 2.2.2 (Level A)](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html) asks for a way to pause movement that starts by itself, lasts over five seconds and sits beside other content. The page names no exemption for decoration. Whether the device setting alone is enough is not stated there, so a small "Pause effects" button is the safe reading. Stopping after five seconds also works.

Prototype: `../bench/e/sparkles-webgl.tsx`. It is a proof, not production code: its canvas still mounts under reduced motion, it has no pause button, and it does not restore a lost context.

## 2. Interface motion

| Job                                                        | Use                                                              | Cost                                  |
| ---------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------- |
| Hover, focus, menus, dialogs                               | CSS transitions; Base UI's own open and close states             | 0                                     |
| Section reveals, header shrink, progress                   | CSS `animation-timeline: view()` / `scroll()` inside `@supports` | 0                                     |
| Catalog card to detail page, skeleton to content, tab swap | React `<ViewTransition>`                                         | 0 extra packages                      |
| Basket fly-in, drag, reordering, layout animation          | Motion with `LazyMotion`                                         | 6.7 kB at first + up to 34.4 kB later |
| Pinned, scrubbed story sections                            | Avoid; GSAP only if ever approved                                | 45.6 kB with ScrollTrigger            |

**CSS scroll-driven animations.** Chrome and Edge 115, Safari 26, and [Firefox 159 on 2026-10-27](https://infoq.com/news/2026/12/firefox-159-scroll-animations), when MDN marked it Baseline newly available. A [second report](https://gihyo.jp/article/2026/10/css-scroll-driven-animations) agrees; I did not find Mozilla's own release note. Firefox needs a non-zero `animation-duration`, and `animation-timeline` must come after the `animation` shorthand.

**View transitions.** The [Next.js guide](https://nextjs.org/docs/app/guides/view-transitions), also in the installed 16.5.3 package, says they work with no configuration, using React 19.3's `<ViewTransition>`. Support for the base browser API: [Chrome 111, Safari 18, Firefox 144](https://caniuse.com/mdn-api_document_startviewtransition). Points to plan for:

- Browser Back and Forward do not animate. This is by design.
- A morph needs the destination prefetched or cached.
- Clicks are lost during a transition unless `::view-transition` gets `pointer-events: none`.
- Add the reduced-motion rule from the guide.
- The separate [config page](https://nextjs.org/docs/app/api-reference/config/next-config-js/viewTransition) still calls the old flag experimental, according to search results. The flag is not needed.

**Motion** 15.1.0 (published today; MIT). The full `motion` component measured 56.8 kB. `LazyMotion` starts at 6.7 kB, with `domAnimation` up to 34.4 kB measured alone; [Motion's docs](https://motion.dev/docs/react-reduce-bundle-size) say +24 kB, or +38 kB for `domMax`. Set `reducedMotion="user"`: the [default is "never"](https://motion.dev/docs/react-motion-config). [Motion+](https://motion.dev/plus) costs $399 once and is not needed.

**GSAP** 3.15.1 (2026-11-04). Free for commercial sites, including the former paid plugins, under [Webflow's own licence](https://gsap.com/community/standard-license/) (effective 2025-04-30). It is not open source: it bars competing no-code animation builders, and terms can change for later versions. Legal for this site, but it duplicates Motion and CSS.

**Lenis** 1.3.32, MIT, 7.0 kB. Skip it: it replaces native scrolling with script for little gain.

## 3. Component sources

| Source                                                                                                       | Fit                                     | Licence                                         | Use                                                                                                       |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| [shadcn/ui](https://ui.shadcn.com/docs/changelog)                                                            | Base UI is the default since July 2026  | MIT                                             | Base for everything                                                                                       |
| [coss ui](https://coss.com/ui/docs) (successor of Origin UI)                                                 | Built on Base UI                        | [MIT](https://github.com/cosscom/ui)            | First choice for extras                                                                                   |
| [ReUI](https://reui.io), [Dice UI](https://www.diceui.com), [Kibo UI](https://www.kibo-ui.com)               | shadcn style; check each item for Radix | MIT                                             | Single complex pieces                                                                                     |
| [Magic UI](https://magicui.design)                                                                           | Tailwind + Motion, mostly visual        | [MIT](https://github.com/magicuidesign/magicui) | One or two effects, rewritten in CSS where possible                                                       |
| [Motion Primitives](https://www.motion-primitives.com)                                                       | Motion                                  | MIT                                             | Rarely                                                                                                    |
| [React Bits](https://github.com/DavidHDev/react-bits), [Animate UI](https://github.com/imskyleen/animate-ui) | Mixed dependencies                      | MIT + Commons Clause                            | Allowed in a site, but the components may not be redistributed. This repository is public, so avoid them. |
| Aceternity UI                                                                                                | Tailwind + Motion                       | Unverified                                      | Skip                                                                                                      |
| basecn                                                                                                       | Base UI                                 | MIT; last push March 2026                       | Superseded by shadcn's own Base UI version                                                                |

Licences were read from each GitHub repository. Rules: read the source before adding it, replace hand-typed colours with tokens, refuse anything that pulls in Radix, and check keyboard use, reduced motion and size. The public directory lists 740 registries; most were not reviewed.

## 4. The rest of the stack

**Keep:** Next 16.5.3, React 19.3.1, Tailwind 4.3.5, shadcn/ui on Base UI 1.10.0, Supabase, Stripe, Resend, Zod, nuqs. Next, React, Tailwind and Base UI are at the latest release. TypeScript 7.1.2 exists, but the project's research shows typescript-eslint still stops below 6.1, so 6.0 remains right.

| Need                 | Recommendation                                                                                                   | Size / cost                                                                                                                                                                                                               |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Date range (011)     | shadcn Calendar with react-day-picker 10.0.3 (MIT)                                                               | 20.8 kB; load on booking screens                                                                                                                                                                                          |
| Admin calendar (016) | Own read-only grid by item and day                                                                               | Free. [FullCalendar Premium](https://fullcalendar.io/premium), needed for its resource timeline, starts at $480                                                                                                           |
| Tables (007, 016)    | Server-rendered shadcn Table, sorting and filters in the URL. TanStack Table 9.3.8 only for column or bulk tools | 0, or up to 37.2 kB (whole package)                                                                                                                                                                                       |
| Charts (023)         | shadcn Chart with Recharts; admin only, loaded late. The shadcn item pins 3.8.0; latest is 3.11.3 (measured)     | 125.7 kB                                                                                                                                                                                                                  |
| Gallery (003, 004)   | CSS scroll-snap + Base UI Dialog. If zoom is needed: yet-another-react-lightbox 3.33.3 (MIT)                     | 0, or 11.3 kB                                                                                                                                                                                                             |
| Search (004)         | Postgres full text + trigram, as decided                                                                         | Free                                                                                                                                                                                                                      |
| Map (003)            | Service-area text and a link to directions. If a live map is wanted: click to load                               | [Google Embed](https://developers.google.com/maps/documentation/embed/usage-and-billing) is free but needs a key. MapLibre 6.23.1 is 276 kB, with [OpenFreeMap](https://openfreemap.org) free tiles and no uptime promise |
| Uploads (005, 010)   | Supabase signed uploads, as decided. No Uppy                                                                     | Free                                                                                                                                                                                                                      |
| Quote PDF (013)      | `@react-pdf/renderer` 4.9.2 (MIT), on the server only                                                            | Free; a web page stays the main, accessible version                                                                                                                                                                       |
| AI (027+)            | AI SDK 7.1.23 (Apache-2.0) and shadcn's new AI Elements                                                          | Libraries free; model use is paid and not priced here                                                                                                                                                                     |

Embla 8.6.0 dates from April 2025, with version 9 still a release candidate. Another reason to use scroll-snap.

shadcn's [October 2026 entry](https://ui.shadcn.com/docs/changelog) says its AI Elements replace "AI SDK Elements", which is being deprecated. Its August "Questionnaire" component suits the inquiry form (005).

**One setting to test, not assume:** AVIF in `next/image`. The installed Next.js guide says it is about 20% smaller than WebP but 50% slower to encode, and still recommends WebP for most uses. Compare both on dark stage photos.

**Hosting cost (O13):** Vercel Hobby is only for ["personal or non-commercial use"](https://vercel.com/legal/terms), so a business site needs [Pro at $20 a month](https://vercel.com/docs/plans/pro-plan) with $20 of usage credit, or another host. [Image resizing](https://vercel.com/docs/image-optimization/limits-and-pricing) starts at $0.05 per 1,000. [BotID](https://vercel.com/docs/botid) Basic is free; Deep Analysis is $1 per 1,000 checks.

## 5. What makes these sites feel premium

Awwwards scores [design 40%, usability 30%, creativity 20%, content 10%](https://www.awwwards.com/about-evaluation/). A 2025 Site of the Year, [Lando Norris](https://www.awwwards.com/sites/lando-norris), is an interactive brand site. Prize sites are showcases; this one must also take bookings, so copy their craft and not their weight.

**Do** (my judgement unless linked)

- **One idea, done well:** light. Beams, haze and colour appear as if from real fixtures, strongest on the home page and quiet in the booking flow.
- **Real photos of real jobs**, large, with a consistent dark grade. In [Cornell research](https://news.cornell.edu/node/307066) on marketplaces, good own photos earned more trust than stock, and poor photos the least.
- **Continuity:** the catalog photo grows into the detail page.
- **Speed as polish:** prerendered pages, skeletons of the right size, instant filters.
- **Clear prices and stock.** [Baymard](https://baymard.com/blog/current-state-ecommerce-product-page-ux) links unclear prices to distrust. It also reports that 42% of users judge size from photos, so show gear in scale.
- **Thumbnails on phones**, not only dots; Baymard found 76% of mobile sites get this wrong.

**Avoid**

- **Scroll-jacking.** [NN/g testing](https://www.nngroup.com/articles/scrolljacking-101/) found it harms control, discovery and task success.
- **Slow or repeated fade-ins.** [NN/g](https://www.nngroup.com/articles/scroll-fading-101/) suggests 100 to 400 ms, once only, and avoiding them on mobile. Never fade the first screen's heading or image.
- **Autoplay video as the main image** on phones. [Its poster or first frame counts for LCP](https://web.dev/articles/lcp).
- **Glass everywhere.** Stacked blur costs drawing time and makes contrast unpredictable. Keep it to the header and one or two panels, on a nearly solid fill.
- **Glow on body text**, custom cursors, sound that starts by itself, loading screens.
- **Invented counters, logos or reviews.** They cost trust, and principle VIII forbids them.

## 6. Conflicts and decisions

| Item                | Conflict                                                                                 | Needed                                  |
| ------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------- |
| Sparkle canvas      | None with the constitution. ADR 0004 says "CSS only"; PLAN 5.6 defers a WebGL hero to v2 | Amend both; owner agrees                |
| Pause button        | None; required for the AA goal                                                           | Add to the spec                         |
| Motion              | None; already the named library                                                          | Add when first needed                   |
| GSAP                | Constitution names Motion                                                                | Not recommended; would need an ADR      |
| R3F or three.js     | Hard to justify under principle X for sparkles                                           | Only with a real 3D feature             |
| PDF, tables, charts | Not named in the constitution                                                            | State the reason in that feature's plan |
| Vercel Pro          | Constitution names it, but O13 is open                                                   | Owner decides before 018                |

## 7. Not verified

- Battery use, frame rate and heat on real phones; behaviour in Safari and Firefox (only Chromium ran).
- The cause of the old crash.
- three.js's official position on WebGPU readiness.
- Mozilla's own Firefox 159 release note.
- Aceternity's licence.
- Whether every item in the third-party registries avoids Radix.
- Current AI model prices, and hosts other than Vercel.
- The Awwwards developer jury's detailed rules.
- The Baymard, scroll-jacking and Cornell findings come from public summaries in search results; the full studies were not opened.
