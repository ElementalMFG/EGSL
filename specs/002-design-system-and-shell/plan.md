# Implementation Plan: Design system and site shell

**Branch**: `002-design-system-and-shell` | **Date**: 2026-12-30, corrected 2026-12-31 (decision 0005) | **Spec**: [spec.md](./spec.md)

## Summary

Define EG's look once as Tailwind 4 tokens (black, the original neon colours and gradients, Inter), build the shared pieces on shadcn/ui, and give the site three frames: public, sign-in and admin. The home page is the original home page, with confirmed facts and one small sparkle canvas. Contact details come from 001's settings through a short-lived cache. Branded error pages cover a wrong address, a failed section, a failed page and a failed frame. A switched-off-by-default reference page shows everything, and the automated checks, picture comparison included, run on it in three browser engines (pictures in Chromium) ([research](./research.md)).

## Technical Context

**Language/Version**: TypeScript 6.0.3 (strict) on Node 26

**Primary Dependencies**: Next.js 16.5.3 (App Router, Cache Components), React 19, Tailwind 4, shadcn/ui on Base UI (`base-nova`), lucide, Zod 4, `@supabase/supabase-js`. No new packages.

**Storage**: none new; reads `public_settings()` from 001

**Testing**: Vitest 5 with Testing Library; Playwright with axe in Chromium, Firefox and WebKit

**Target Platform**: current Chrome, Edge, Firefox and Safari, from 320 px wide

**Project Type**: web application (single Next.js project)

**Performance Goals**: on a slowed phone profile, largest contentful paint under 2.5 s, layout shift under 0.1, response to a tap under 200 ms; movement at 60 frames a second (only `transform` and `opacity` move; colours may fade); the sparkle draws at most 30 pictures a second and causes no long tasks

**Constraints**: WCAG 2.2 AA; no invented facts; no colour outside the tokens; content readable without JavaScript; CI workflow files unchanged

**Scale/Scope**: 2 public pages, 9 reference pages, about 22 shadcn components, 12 blocks, 3 effects, 3 frames

## Constitution Check

_GATE: passed before Phase 0, and re-checked after Phase 1._

| Principle                   | How this plan complies                                                                                                                                                                                                     |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Gates are real checks    | Contrast, colour lint, links, widths, accessibility, speed, reduced motion and pictures are all tests that can fail in CI.                                                                                                 |
| II. Database first          | No schema change. Settings are read through 001's function; values are checked again on the way in.                                                                                                                        |
| III. Test first             | Each task pair starts with a failing test (tasks.md).                                                                                                                                                                      |
| IV, V, VI                   | Not touched.                                                                                                                                                                                                               |
| VII. Least privilege        | The settings client is anonymous and holds no cookies or secret key. No admin page becomes reachable; `/design` is off by default.                                                                                         |
| VIII. Owner facts only      | Name, tagline and profiles come from settings. The only copy in code is the confirmed name and tagline as a fallback. Missing facts show `TODO(owner)`. The original's claims are not carried over; a test looks for them. |
| IX. Full coverage, traced   | Every R-id and F-id of row 002 is in the checklist; legacy-parity.md is checked row by row (FR-022). The old app is the model for look and motion; no code is copied.                                                      |
| X. Current, native, minimal | No new packages; framework error conventions, `next/font`, CSS motion, a small WebGL2 canvas instead of three.js. Motion (the library) waits for a feature that needs it.                                                  |
| XI. Gated merge             | PR labelled `agent`; merged after the 4 checks and `reviewer` pass. No workflow, hook or settings change.                                                                                                                  |

No violations, so Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/002-design-system-and-shell/
├── spec.md, legacy-parity.md, checklists/requirements.md
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/ (design-tokens.md, shell.md)
├── tasks.md            # /speckit-tasks
└── execution-plan.md   # /speckit-sp-execute
```

### Source Code (repository root)

```text
app/
├── layout.tsx                 # html, fonts, title template
├── globals.css                # tokens and utilities
├── not-found.tsx, global-error.tsx, icon.png, apple-icon.png
├── (site)/layout.tsx, error.tsx, page.tsx, contact/page.tsx
└── design/                    # reference pages, off by default
components/
├── ui/                        # shadcn
├── blocks/                    # our shared pieces
├── effects/                   # sparkle-scene.tsx, sparkles.ts, pause-effects.tsx, reveal.tsx
└── shell/                     # site-frame, site-header, desktop-nav, mobile-nav, site-footer, auth-frame, admin-frame
lib/
├── content/home.ts            # home page facts and tiles
├── design/equipment-type.ts, reference-page.ts, tones.ts
├── navigation/site-nav.ts
├── settings/public-settings.ts, contact.ts
└── env/schema.ts              # + ENABLE_REFERENCE_PAGE
public/brand/eg-wordmark.png   # from docs/brand
e2e/
├── support/pages.ts, settings-server.mjs
└── accessibility, shell, responsive, keyboard, motion, errors, links, performance, settings-change, look, components, early-press, home, sparkle, pictures (.spec.ts)
tests/design/, tests/settings/, tests/shell/, tests/blocks/, tests/home/, tests/effects/, tests/repo/
.vscode/settings.json, extensions.json
```

**Structure Decision**: the existing single Next.js project. `ui/` holds registry components so they can be updated with the shadcn CLI; anything of our own lives in `blocks/` or `shell/`. The starter's `favicon.ico` and `public/*.svg` files are removed (FR-017).

## Risks

| Risk                                                         | Answer                                                                                                     |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| shadcn components use small text and 32 to 36 px controls    | Sizes are raised in the components as they are added; a test measures every control on `/design` (FR-021). |
| A page built while the database is down keeps a stale footer | The failure result expires like a success (R6), and the settings-change test proves refresh.               |
| Browser tests get slow with four projects                    | One build, tests in parallel, and Firefox and WebKit run the journeys only.                                |
| Pictures differ between the workstation and CI               | R14: a small allowed difference, proven to still catch a changed colour.                                   |
| Several builders work at once                                | Each has its own files (execution-plan.md); browser tests run one at a time, because they share two ports. |
| Google Fonts unreachable during a build                      | The build fails visibly; a rerun fixes it. Nothing is fetched from Google by visitors.                     |
