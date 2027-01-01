# 0005: The original app is the model: look, scope, sign-in and sales

- **Status:** Accepted by the owner, 2026-12-31
- **Supersedes:** 0004 for colour, typefaces and motion; decision D5 in `docs/PLAN.md` (no sales cart)

## Context

The first screens of feature 002 used a blue palette, a new heading typeface and a stage with light beams. The
owner found them "nothing like the original site". A full review then showed that the backlog had lost or parked
1,205 criteria of the old stories.

## Decision

| Subject  | Decision                                                                                                                         |
| -------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Model    | The old app is the model for pages, functions, flows, look and motion. Its code, invented facts and faults are not carried over. |
| Colour   | The old neon colours: green and cyan lead, purple for audio, orange and yellow for lighting.                                     |
| Type     | Inter throughout, with very heavy titles.                                                                                        |
| Motion   | The old motion, plus a subtle 3D sparkle on the home page. No stage or beams. Still under reduced motion, with a pause control.  |
| Scope    | Everything the old project aimed for, in the order of `docs/rebuild/master-plan.md`.                                             |
| Sign-in  | Customers: Google, Apple, Microsoft, email and password, or an email link. Admins: password and TOTP.                            |
| Sales    | Equipment can be bought online, with a cart, in stage F. Restricted gear stays quote-only.                                       |
| Approach | Full function in the simplest reliable way, run by one person: `docs/rebuild/operating-model.md`.                                |

Kept from 0004: dark only, shadcn/ui on Base UI, named colours enforced by lint, three browsers in the tests,
comparison with the running old app for every feature with screens.

## Consequences

- The 002 spec, tasks and tests are corrected before more of 002 is built.
- Apple sign-in needs a paid developer account ($99 a year) and a new key every six months.
- The scope is much larger. Launch waits only for stages A to D.
