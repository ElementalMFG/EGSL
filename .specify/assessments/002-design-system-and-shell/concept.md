# Concept: Design system and site shell

- **Slug**: 002-design-system-and-shell
- **Created**: 2026-12-30
- **Recommended option**: B, brand tokens and one shell with restrained motion

## Options

### Option A — Smallest thing that works
- **Sketch**: recolour the starter components blue on black and add a plain header and footer.
- **Appetite**: small
- **Trade-offs**: quick; but type, spacing, motion, error pages and the admin frame would be decided again and again by later features.
- **Rabbit holes**: few now, many later.

### Option B — Brand tokens and one shell, restrained motion (recommended)
- **Sketch**: a named set of colours, type and motion taken from the logo; a public frame (header, mobile menu, footer, contact call to action), an admin frame, error and not-found pages, and one reference page that shows every piece and is checked automatically. Motion is light: sections fade in and controls respond, and all of it stops for people who ask for reduced motion.
- **Appetite**: medium
- **Trade-offs**: later features get a stable base; the "wow" effects of the legacy vision wait.
- **Rabbit holes**: matching a display typeface to the wordmark; the logo's blue is too dark for text on black, so it needs a lighter companion.

### Option C — The full legacy vision
- **Sketch**: 3D hero, mouse-reactive scenes, parallax throughout, gamified admin.
- **Appetite**: large
- **Trade-offs**: striking; but it works against the speed budgets, accessibility and constitution X, and PLAN section 5.6 already defers 3D to v2.
- **Rabbit holes**: performance on phones, reduced-motion equivalents, upkeep.

## Recommendation

Option B. It meets every goal, keeps R-026 as light optional polish, as the register marks it, and lets 003 to 006 start.

## Out of Scope (for the recommended option)

- Everything under Non-Goals in problem.md.
- Links to pages that do not exist yet: each feature adds its own when it ships.

## Assumptions to Validate

- One dark theme is enough; there is no light mode.
- The existing wordmark image is good enough until better artwork arrives.
- A free, openly licensed typeface close to the wordmark is acceptable.
