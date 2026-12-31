# Contract: design tokens

Changed on 2026-12-31 to the original look (decision 0005). The values come from
`docs/rebuild/design-guide.md`. Defined once in `app/globals.css`. Later features use the class names, never
raw values (lint enforces it).

## Colours

| Token                            | Value                | Use                                                 |
| -------------------------------- | -------------------- | --------------------------------------------------- |
| `background`                     | `#000000`            | page                                                |
| `foreground`                     | `#fafafa`            | text                                                |
| `card`, `popover`                | `#0a0a0a`            | cards, menus, dialogs                               |
| `muted`, `secondary`, `accent`   | `#111827`            | inner tiles, quiet cards, hovered rows              |
| `muted-foreground`               | `#a3a3a3`            | quiet text                                          |
| `border`                         | `#262626`            | decorative edges and dividers                       |
| `input`                          | `#7a7a7a`            | edges of form controls (3:1 or more)                |
| `ring`                           | `#00ff88`            | keyboard focus                                      |
| `primary` / `primary-foreground` | `#00ff88` `#000000`  | main button, and all text on bright gradients       |
| `brand`                          | `#00ff88`            | links, icons, the current menu entry                |
| `glow`                           | `#0f2f37`            | never painted: the brightest the haze can be        |
| `neon-green`                     | `#00ff88`            | lead colour                                         |
| `neon-cyan`                      | `#06b6d4`            | second colour                                       |
| `neon-purple`                    | `#8b5cf6`            | fills, edges and glows; never small text            |
| `neon-purple-text`               | `#b39bff`            | purple as text                                      |
| `neon-orange`                    | `#ff8500`            | lighting, attention                                 |
| `neon-yellow`                    | `#ffff00`            | end of the lighting gradient only                   |
| `neon-pink`                      | `#ff0080`            | fifth accent: fills, edges, icons; never small text |
| `type-audio`, `type-video`       | `#b39bff`            | equipment types: always with the name               |
| `type-lighting`, `type-rigging`  | `#ff8500`            |                                                     |
| `type-staging`, `type-effects`   | `#00ff88`            |                                                     |
| `success`, `warning`             | `#4ade80`, `#facc15` | status, always with an icon and words               |
| `destructive`, `info`            | `#ff8080`, `#7cc4ff` | status, always with an icon and words               |

Removed: `brand-deep`, `primary-from`, `primary-to`, `heading-from`, `heading-to`.

| Gradient, 135deg | From, to | What it does | Class |
| --- | --- |
| Haze on the public frame only: purple at 20% 50%, green at 80% 20%, cyan at 40% 80%, each 10%, fading out at 50% | `haze` |
| The three gradients as a fill | `gradient-neon`, `gradient-audio`, `gradient-lighting` |
| Shows the element's gradient through its letters | `gradient-text` |
| The neon gradient as text | `heading-gradient` |
| Dark glass with a 2px edge at 30%, 60% on hover; grows 2% and glows in `--edge` (green when not set) | `card-glow` |
| Gradient tiles and buttons: grow 5%, glow `0 0 20px` in `--edge` | `tile-glow` |
| The home title, its still glow, and the copy behind it whose opacity breathes, 4 seconds each way | `hero-title`, `title-glow`, `title-breath` |
| Hero parts arriving one after the other, by `--delay` | `arrive` |
| Rises into place on scroll, once; items in a list follow each other by `--i` | `reveal` |
| Still dots, until the canvas draws and in its place where it cannot | `still-sparkles` |
| The scroll cue | `cue` |
| The thin green line between sections; the header's glass after scrolling | `divider-glow`, `header-surface` |

- Glows are the shadow of a pseudo-element that fades by opacity; no shadow or filter is ever animated.
- Growing and pressing happen only under `prefers-reduced-motion: no-preference`; the glow and colours stay.
- Endless movement (`title-breath`, `cue`, the sparkle) runs only while `<html data-effects="playing">` is set. The
  pause button's component sets it, so nothing moves endlessly without a working button.
- In forced-colours mode, gradients, haze and glows fall back to system colours or disappear.
- Removed: `section-glow`, `footer-light` and every `stage-*` utility.
