# Problem Definition: Design system and site shell

- **Slug**: 002-design-system-and-shell
- **Created**: 2026-12-30
- **Inputs used**: intake.md, business-facts.md, requirements-register.md, legacy-app-inventory.md, the legacy UI/UX specification, navigation, footer and error components

## Problem Statement

Every page still to be built (public, customer and admin) needs the same look, navigation, contact path and error handling, and none exists. Without them each feature would invent its own, visitors could not find their way or reach the business, and accessibility faults would be repeated on every page.

## Affected Users & Stakeholders

- **Users**: event organisers and renters, often on a phone, who need to find a service and get in touch; people using a keyboard, screen reader or zoom; the owner and staff in the admin area, on a desktop or tablet.
- **Stakeholders**: the owner (brand and facts); every later feature's developer agent (builds pages from this).

## Goals

- The site looks like EG: dark, with the logo's blue.
- From any page, a visitor reaches every main section and the contact path in one step.
- Accessibility and responsive behaviour are built in and checked automatically, not added per page.
- A failure shows a helpful page with a way onward, never a blank screen or technical text.

## Non-Goals

- The content of public pages (003), catalog (004), the inquiry form (005), sign-in and access control (006), admin screens (007, 016).
- 3D or WebGL scenes, a shopping cart, a light theme, a language switch.
- New logo artwork.

## Success Metrics

- 0 automated WCAG 2.2 AA violations on every page (baseline: checked on the starter page only).
- 0 dead links in the header and footer (baseline: the legacy app has several).
- No sideways scrolling from 360 px up, and at 200% zoom.
- Layout shift under 0.1 and largest paint under 2.5 s on mobile (constitution budgets).

## Cost of Inaction

003, 004, 005 and 006 have nothing to build on, and the site cannot launch.

## Open Questions

- [NEEDS CLARIFICATION: O1, the public phone number] (shown as `TODO(owner)` until answered)
- [NEEDS CLARIFICATION: O3, a vector logo or a square mark] (the existing wordmark works meanwhile)
