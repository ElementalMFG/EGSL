# 0004: Design system: brand, typefaces, motion and browsers

- **Status:** Accepted (the owner approved the 002 spec and its colours), 2026-12-30; colour, typefaces and motion superseded by 0005
- **Supersedes:** the neon green, purple and cyan accents of R-025, and the brand line in PLAN §5.6

## Context

The old app invented a neon green brand. The owner's real logo is blue. The owner also asked that the new
site match or beat the old one in every regard, so what worked in the old look has to survive.

## Decision

| Subject    | Decision                                                                                                                                             |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Colour     | Near-black base. The logo's blue leads, in a lighter shade for text. Green is not a brand colour.                                                    |
| Equipment  | Small accents: audio purple, lighting orange, staging and structures sky blue, video pink, effects teal. The type's name is always shown too.        |
| Kept       | Soft section glows, gradient headings and main button, cards that light up on hover and keyboard focus.                                              |
| Theme      | Dark only.                                                                                                                                           |
| Typefaces  | Orbitron for headings (the closest free match to the logo), Inter for body text and numbers. Both are served from our own site.                      |
| Motion     | CSS only, moving only position and opacity, and none when the visitor asks for reduced motion. The Motion library waits for a feature that needs it. |
| Components | shadcn/ui on Base UI. Colours come from the named set; lint refuses any other.                                                                       |
| Browsers   | Chromium, Firefox and WebKit (Safari's engine) in the automatic tests.                                                                               |
| Old app    | Every feature with screens is compared with the running old app before its spec, and side by side before its PR (`/rebuild-next` section 3a).        |

Values and usage: `specs/002-design-system-and-shell/contracts/`. Evidence: `research.md` and
`legacy-parity.md` in the same feature.

## Consequences

- Changing a colour means changing it in one file. The contrast test then says whether it is still readable.
- A sharper or vector logo (O3) can replace the current image without changing the design.
- WebKit on Linux needs three system libraries (listed in the 002 quickstart). CI installs its own.
