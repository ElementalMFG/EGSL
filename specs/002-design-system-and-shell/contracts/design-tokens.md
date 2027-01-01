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
| `muted`, `secondary`, `accent`   | `#111827`            | inner tiles, quiet cards, hovered menu items        |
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

| Gradient, 135deg | From                    | To                      | Class               | Use                                                          |
| ---------------- | ----------------------- | ----------------------- | ------------------- | ------------------------------------------------------------ |
| neon             | `neon-green` `#00ff88`  | `neon-cyan` `#06b6d4`   | `gradient-neon`     | brand tile, titles, main button; staging, effects, DJ, power |
| audio            | `neon-purple` `#8b5cf6` | `neon-cyan` `#06b6d4`   | `gradient-audio`    | audio, video                                                 |
| lighting         | `neon-orange` `#ff8500` | `neon-yellow` `#ffff00` | `gradient-lighting` | lighting, rigging                                            |

## Rules proven by `tests/design/contrast.test.ts`

- **Text:** every text colour is at least 4.5:1 on `background`, `card`, `muted` and `glow`. Text colours are all
  tokens except the surfaces, `border`, `input`, `ring`, `primary`, `primary-foreground`, `neon-purple`,
  `neon-pink` and `neon-yellow`.
- **Controls:** `input`, `ring` and `neon-pink` are at least 3:1 on the same four.
- **Text on a gradient:** `primary-foreground` is at least 4.5:1 on both ends of all three (lowest: 4.96:1 on purple).
- **Gradient as text:** both ends are at least 3:1 on the four surfaces (lowest: purple on `glow`, 3.35:1). Allowed
  only on large text by the WCAG meaning: 24 pixels or more, or bold (700 or more) from 18.66 pixels.
- **Haze:** `glow` is at least as bright as the three glows added at full strength (calculated from the colours and
  10%). So the haze is painted once per page, and a tinted panel stands on `card`, not on the haze.
- **Second haze, home hero only,** as in the original: the hero carries `haze` once more. The three centres lie far apart,
  so the brightest real spot of both layers is about `#00301a`, not two times `glow`: `muted-foreground` keeps 5.8:1 and
  the purple end 3.4:1. `e2e/home.spec.ts` measures the brightest painted spot of the hero at 390 and 1440 pixels and
  requires 4.5:1 for `muted-foreground` and 3:1 for the gradient ends on it.
- **Glow behind gradient letters:** green light directly behind a letter leaves the cyan end at 3:1 only up to 39%
  strength on black and 24% on `glow`. Therefore:
  - with no gap, a glow behind gradient text has at most **20%** strength, all its shadows added together;
  - a stronger one needs a dark separation between glow and letters, the softest that meets the rule. First choice is
    `title-shade`: a soft shadow in `background` close to the letters, under them and over the green halo. The rule for
    it: up to 2 pixels outside a letter, at the halo's strongest, at most 20% green is left, so that the letter keeps 3:1.
    `e2e/home.spec.ts` measures this in the browser, because a blur cannot be calculated from the style sheet;
  - `title-gap`, an opaque `background` outline at least 2 pixels wide outside the letter, is only the fallback, because
    a hard outline can look drawn. With it the letters border on black: cyan 8.65:1, purple 4.96:1. If it is used, the
    unit test checks its colour, strength and width. Nothing animates either layer.

## Type

Everything is Inter: `font-sans` and `font-heading` are the same. The root size is never changed. No size grows past
2.5 times its smallest, so zoom still enlarges it.

| Text                      | Class                | Size                                                                                                                           | Line height | Weight |
| ------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------- | ------ |
| Home title                | `hero-title`         | `clamp(3rem, 1.25rem + 7.2vw, 7rem)`: 48px at 390, 112px from 1280; 6rem on a window wider than 1024 and lower than 816 pixels | 1           | 900    |
| Inner page title, `h1`    | `text-6xl`           | `clamp(2rem, 1.5rem + 3.6vw, 4.5rem)`: 38px at 390, 72px from 1333                                                             | 1.1         | 800    |
| Home section title        | `text-5xl`           | `clamp(1.75rem, 1.375rem + 1.9vw, 3rem)`: 29px at 390, 48px from 1368                                                          | 1.15        | 700    |
| Inner section title, `h2` | `text-4xl`           | `clamp(1.5rem, 1.15rem + 1.4vw, 2.375rem)`: 24px at 390, 38px from 1400                                                        | 1.2         | 700    |
| Admin page title, `h1`    | `text-4xl`           | as above; a work screen needs the room                                                                                         | 1.2         | 800    |
| Admin section title, `h2` | `text-2xl`           | 1.25rem or more                                                                                                                | 1.3         | 700    |
| Card title, `h3`          | `text-2xl`           | `clamp(1.25rem, 1.15rem + 0.5vw, 1.5rem)`                                                                                      | 1.3         | 700    |
| Lead                      | `text-lg md:text-xl` | 18px, 20px from 768                                                                                                            | 1.5         | 400    |
| Body                      | `text-base`          | 1rem                                                                                                                           | 1.5         | 400    |
| Labels, menu              | `text-sm` or larger  | 0.875rem or more                                                                                                               | 1.4         | 500    |
| Badges only               | `text-xs`            | 0.75rem                                                                                                                        | 1.3         | 600    |

A long word breaks rather than widen the page. The theme sets this on `body`; the header, tables and
the step indicator keep whole words (`e2e/responsive.spec.ts`).

The home title is in capitals on two lines, broken before "&": the first line is `gradient-neon` with `gradient-text`,
the second `foreground`. Other titles are not in capitals.

## Shape, depth and motion values

- **Corners:** `--radius-sm` 0.25rem for buttons and fields; `--radius-md` 0.375rem for cards, menus and dialogs; `--radius-lg` 0.625rem for large tiles. Badges are round.
- **Space:** container 1400px with 16px at the sides, 32px from 768; sections 77px above and below.
- **Shadows:** `--shadow-card` is `0 8px 32px rgb(0 0 0 / 0.3)`. The glow is `0 0 20px` in the full colour of `--edge`.
- **Times:** `--duration-fast` 150ms, `--duration-base` 300ms, `--duration-reveal` 500ms, `--duration-spring` 450ms, `--duration-breathe` 4000ms.
- **Curves:** `--ease-out` is `cubic-bezier(0.16, 1, 0.3, 1)`. `--ease-spring` is `linear(0, 0.183 8%, 0.505 16%, 0.778 24%, 0.947 32%, 1.025 40%, 1.046 50%, 1.032 60%, 1.014 70%, 1.003 80%, 1)`: a spring that passes its end by less than 5% and settles.

## Utilities

| What it does                                                                                                                                                                                                                                                                | Class                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Haze: `radial-gradient(circle at 20% 50%, purple 10%, transparent 50%)`, the same with green at 80% 20% and cyan at 40% 80%. On the public frame (public, sign-in and error pages) and the page for a failed frame; the admin frame is plain black                          | `haze`                                                 |
| The gradients as a fill                                                                                                                                                                                                                                                     | `gradient-neon`, `gradient-audio`, `gradient-lighting` |
| Shows the element's gradient through its letters                                                                                                                                                                                                                            | `gradient-text`                                        |
| Both together, in neon                                                                                                                                                                                                                                                      | `heading-gradient`                                     |
| Card: `card` colour, 2px edge in `--edge` (default green) at 30%, 60% on hover and focus, `--shadow-card`; grows by `--grow` (default 1.02; home cards 1.05) and glows                                                                                                      | `card-glow`                                            |
| Gradient tiles and buttons: grow to 1.05 and glow in `--edge`                                                                                                                                                                                                               | `tile-glow`                                            |
| Tinted panel: `card`, over it 10% of `--edge` to nothing at 135deg, 2px edge at 30%                                                                                                                                                                                         | `tint-panel`                                           |
| Beside `tint-panel`, for a tile that leads nowhere: its edge goes from 30% to 60% when pointed at, also under reduced motion; no growth and no glow. In the number tiles of the home page the number grows by 5% as well (not under reduced motion); its label stands still | `edge-light`                                           |
| Size, weight and capitals of the home title                                                                                                                                                                                                                                 | `hero-title`                                           |
| Box of the home hero's words: a minimum height just below its real one at each width, so centred words do not jump while the page arrives. When a whole line goes, lower the numbers                                                                                        | `hero-words`                                           |
| `<main>` of the public frame, only until the last line of the footer (`#footer-end`) has arrived: about the height it will end with, so a short page does not jump. `--footer-height` follows the number of menu sections; adapt it when the footer's own layout changes    | `footer-stays`                                         |
| Hindmost copy of a title: `drop-shadow(0 0 20px` green at 70%`)`, opacity 0.4 to 1 and back, `--duration-breathe` each way, ease-in-out; still at 0.7 when not playing                                                                                                      | `title-breath`                                         |
| Middle copy, first choice: soft shadow in `background` around the letters, still, full opacity; the builder sets blur and layers by the rule above                                                                                                                          | `title-shade`                                          |
| Middle copy, fallback only: `-webkit-text-stroke: max(0.07em, 4px)` in `background`, half of it outside the letter; still, full opacity                                                                                                                                     | `title-gap`                                            |
| Hero parts: from 1.25rem lower and see-through, 600ms, `--ease-out`, after `--delay` (at most 400ms). The title only moves; it is never see-through                                                                                                                         | `arrive`                                               |
| Children of a waiting list, see below                                                                                                                                                                                                                                       | `reveal`                                               |
| Still dots in `neon-green`, 3 pixels wide, at fixed places                                                                                                                                                                                                                  | `still-sparkles`                                       |
| Scroll cue: 10 pixels down and back in 1.5s                                                                                                                                                                                                                                 | `cue`                                                  |
| Line of 1 pixel, green at 20%                                                                                                                                                                                                                                               | `divider-glow`                                         |
| Header: clear at the top; after scrolling black at 80%, 12px blur, green line at 20%                                                                                                                                                                                        | `header-surface`                                       |

- **Titles with a halo** are three layers: `title-breath` at the back, `title-shade` (or `title-gap`), then the real text. The two copies are
  hidden from screen readers, cannot be selected and carry `data-copy`, by which the sparkle knows that they are no words to keep clear of. No filter stands on the real text.
- **Glows** are the shadow of a pseudo-element that fades by opacity, over `--duration-base`; no shadow or filter is ever animated.
- **Reveal, once:** `<Reveal>` (contracts/shell.md) marks a list below the screen as `data-reveal="waiting"`, and as
  `"shown"` when it is first seen; it never goes back. Only `waiting` children are see-through and 1.5rem lower; they
  arrive over `--duration-reveal`, each 80ms after the one before by `--i`, at most 400ms. Without scripts, in print
  and under reduced motion nothing is ever marked or hidden. No scroll timeline.
- **Service cards** on the home page: the title turns `neon-purple-text` when the card is pointed at, also under reduced motion.
- **Growing and pressing** happen only under `prefers-reduced-motion: no-preference`; glow and colours stay.
- **Dots and sparkle points stay off the words.** One dot behind the title drops its contrast to 1.29:1.
- **Endless movement** (`title-breath`, `cue`, the sparkle) runs only while `<html data-effects="playing">` is set, which
  only a ready pause button does.
- **Forced colours:** gradients, haze, glows, `title-breath`, `title-shade` and `title-gap` disappear; text and edges take system colours.
- **Removed:** `section-glow`, `footer-light`, `title-glow` and every `stage-*` utility.
