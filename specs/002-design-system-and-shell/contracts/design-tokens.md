# Contract: design tokens

Defined once in `app/globals.css`. Later features use the class names, never raw values (lint enforces it).

## Colours

| Token                            | Value                 | Use                                                  |
| -------------------------------- | --------------------- | ---------------------------------------------------- |
| `background`                     | `#05060a`             | page                                                 |
| `foreground`                     | `#f4f6fb`             | text                                                 |
| `card`, `popover`                | `#0d1222`             | cards, menus                                         |
| `muted`, `secondary`, `accent`   | `#151c33`             | raised and hovered surfaces                          |
| `muted-foreground`               | `#a9b3cc`             | secondary text                                       |
| `border`                         | `#26304f`             | decorative lines                                     |
| `input`                          | `#6b7bab`             | edges of form controls (3:1 or more)                 |
| `ring`                           | `#a9bbff`             | keyboard focus                                       |
| `brand-deep`                     | `#203898`             | the logo's blue: fills and glows, never text         |
| `primary` / `primary-foreground` | `#2f50d8` / `#ffffff` | main button                                          |
| `primary-from`, `primary-to`     | `#2443c0`, `#3a5cf0`  | main button gradient                                 |
| `brand`                          | `#8ea6ff`             | links, icons, blue text                              |
| `heading-from`, `heading-to`     | `#ffffff`, `#7f9aff`  | heading gradient                                     |
| `glow`                           | `#16235c`             | the brightest point of a section glow                |
| `type-audio`                     | `#b794ff`             | equipment types: small accents, always with the name |
| `type-lighting`                  | `#ff9a3d`             |                                                      |
| `type-staging`                   | `#5cc8ff`             |                                                      |
| `type-video`                     | `#ff85c8`             |                                                      |
| `type-effects`                   | `#3fd6c2`             |                                                      |
| `success`, `warning`             | `#4ade80`, `#facc15`  | status, always with an icon and words                |
| `destructive`, `info`            | `#ff8080`, `#7cc4ff`  | status, always with an icon and words                |

Rules proven by `tests/design/contrast.test.ts`: every text colour is at least 4.5:1 on `background`,
`card`, `muted` and `glow`; `input` and `ring` are at least 3:1 on the same four; `primary-foreground`
is at least 4.5:1 on `primary` and both gradient ends.

## Type, shape and motion

- **Fonts**: `font-heading` (Orbitron), `font-sans` (Inter). The main heading (`h1`) is in capitals. Prices, phone numbers, quantities and statistics always use `font-sans`; a number that is just part of a heading keeps the heading typeface.
- **Sizes**: body 1rem (16px); small 0.875rem; smallest 0.75rem (12px), for badges only. Headings scale with the screen through `clamp()`. The root size is never changed.
- **Corners**: `--radius` 0.625rem and its steps.
- **Motion**: `--duration-fast` 150ms, `--duration-base` 250ms, `--duration-reveal` 500ms; `--ease-out`.
- **Utilities**: `section-glow`, `heading-gradient`, `card-glow`, `reveal`. In forced-colours mode, gradients and glows fall back to system colours.
