# Design guide: the original look, built properly

**In force since 2026-12-31 (decision 0005).** The owner still judges the home page built from it, and may adjust it.

The old EG site is the model for every screen of the new one. The owner chose its neon colours (option A,
2026-12-31), asked for its interface to be copied as the baseline, and then improved and completed.
This guide replaces the blue-led colours, the Orbitron headings, the "CSS only, short reveals only" motion
rule, and the stage scene of feature 002.

Every measured value of the old site, page by page, is in `legacy-review/public-design.md`.

## 1. How a screen gets built

1. Open the old screen (running copy and screenshot) and list its sections, parts, states and motion.
2. Rebuild it with the shared parts below, in the same order and with the same character.
3. Improve it: real links, real data, all states, phone layout, accessibility, speed.
4. Compare old and new side by side at 1440, 768 and 390 pixels.
5. Show the owner the first screen of each area before building the rest of that area.

A design idea that is neither in the old app nor in an approved spec is a question for the owner first.

## 2. Colour

| Token       | Value     | Use                                         |
| ----------- | --------- | ------------------------------------------- |
| page        | `#000000` | page background                             |
| card        | `#0a0a0a` | cards, menus, dialogs                       |
| tile        | `#111827` | inner tiles, quiet cards                    |
| line        | `#262626` | decorative edges and dividers               |
| text        | `#fafafa` | text                                        |
| text, quiet | `#a3a3a3` | supporting text                             |
| neon green  | `#00ff88` | lead colour: actions, links, focus, glow    |
| neon cyan   | `#06b6d4` | second colour, end of the brand gradient    |
| neon purple | `#8b5cf6` | audio and video                             |
| neon orange | `#ff8500` | lighting and rigging; attention             |
| neon yellow | `#ffff00` | end of the lighting gradient only           |
| neon pink   | `#ff0080` | fifth accent: weddings, milestones, loyalty |

| Gradient (135deg) | From, to       | Use                                                          |
| ----------------- | -------------- | ------------------------------------------------------------ |
| neon              | green, cyan    | brand, page titles, main button, staging, effects, DJ, power |
| audio             | purple, cyan   | audio, video                                                 |
| lighting          | orange, yellow | lighting, rigging                                            |

- **Haze:** three wide radial glows at 10% strength: purple at 20% 50%, green at 80% 20%, cyan at 40% 80%.
  It covers the whole page, so the colour shifts as the visitor scrolls.
- **Coloured edge:** 2px at 20 to 30%, rising to 60% on hover. An input or button outline that must be seen
  needs 3:1 contrast, so controls use a stronger edge than cards.
- **Tinted panel:** a gradient from 10% of a colour to nothing, with an edge of the same colour.
- **Text on bright gradients is black.** White on the old green, yellow and orange fell between 1.07 and
  2.44 to 1. Black is 8.6 to 1 or better.
- Purple as small text needs a lighter shade. The contrast test decides, not the eye.
- Colour never carries meaning alone: a status also has a word or an icon.
- A build check rejects unknown colour names. In the old app, a colour that was never defined made
  buttons and tiles invisible in about 100 files.

## 3. Type

Inter throughout, as in the original. The logo picture stays the only place with its own lettering.

| Text                | Desktop      | Phone   | Weight  |
| ------------------- | ------------ | ------- | ------- |
| Home title          | 96 to 112px  | 48px    | 900     |
| Inner page title    | 58 to 72px   | 38px    | 700-800 |
| Home section title  | 48px         | 29px    | 700     |
| Inner section title | 32 to 38px   | 24px    | 700     |
| Lead                | 18 to 20px   | 16-18px | 400     |
| Body                | 16px         | 16px    | 400     |
| Labels, menu        | 14px or more | same    | 500     |

The old body text was 12.8px, which is too small to read comfortably. The titles keep their dominance.

## 4. Shape and depth

Corners: 4px buttons, 6px cards, 10px large tiles, round badges. Container: 1400px. Sections: 77px above and
below. Card shadow `0 8px 32px rgb(0 0 0 / .3)`. The glow is the strong one people saw, `0 0 20px` in the full
colour, on hover, on focus and on featured cards.

## 5. Shared parts

| Part            | Original idea to keep                                                          | Improvement                                               |
| --------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Header          | clear, then blurred glass on scroll; bright gradient button                    | phone menu, no overflow at tablet width                   |
| Drop-downs      | large gradient panel beside described links                                    | each link opens its own filtered list                     |
| Page opening    | huge gradient title with breathing glow, lead, four stat tiles in four colours | true facts only                                           |
| Section heading | gradient that changes colour from section to section                           | one heading order for screen readers                      |
| Buttons         | gradient, neon outline, plain; audio and lighting versions                     | 44px targets, visible focus, busy state                   |
| Cards           | dark glass, coloured edge, grows and glows on hover                            | same effect on keyboard focus                             |
| Product card    | photo lit by a blurred copy of itself, colour by equipment type                | real availability, quick view, compare, save              |
| Tabs            | compact strip with icons                                                       | keyboard use, tab kept in the address                     |
| Steps           | numbered circles that tick off, one colour per step                            | fits a phone, announces progress                          |
| Tinted panels   | big icon, three columns, ticked lists                                          | shorter on phones                                         |
| Closing call    | large heading, two buttons, three trust points                                 | every button leads somewhere real                         |
| Dashboard tiles | coloured icon, big number, small badge                                         | live data, honest empty state                             |
| States          | (mostly missing in the original)                                               | loading, empty, error and success for every list and form |

The old unused ideas with a fit to the brand (sound-spectrum bars, mixer channels) may return as small
details, for example in loading states.

## 6. Customer and admin areas

The old screens set the layout and the feel; `legacy-review/customer-admin.md` describes each one.

- **Customer:** portal bar of its own; "what is happening now" first; days-left bar that turns from green to
  yellow, orange and red; overdue banner; the eight-stage rental timeline; quote cards with an expiry bar and
  questions; filter chips with counts; labelled addresses; unsaved-changes bar.
- **Admin:** starts on Today (out, back, late, to approve, unpaid); one sidebar with a phone menu; global
  search; the 48-hour board with reminder and call; weighted pipeline; tables with sorting, chosen columns,
  saved filters and bulk actions; stock changes with a reason and a live total; approval cards that show
  reason, risk and value.
- One bookings area for the customer, not orders and rentals apart. Every number links to the rows behind it.
- AI panels appear only when they run on real data. Example data is never shown as if it were real.

## 7. Motion

| Motion            | Original                                                                   | Now                                          |
| ----------------- | -------------------------------------------------------------------------- | -------------------------------------------- |
| Sparkles, home    | 50 rising dots, plus a turning cloud of 100 sparkles that was switched off | one 3D sparkle effect, loaded after the text |
| Title glow        | 10 to 20px, 2 seconds, back and forth                                      | kept, slower and softer                      |
| Hero entrance     | badge, title, text, buttons, tiles in sequence                             | kept, first text visible at once             |
| Hover             | grows 2 to 5%, glows in its own colour, 300ms                              | kept, also on focus                          |
| Lists             | cards rise in one after another                                            | on scroll, once                              |
| Card to detail    | none                                                                       | the photo grows into the detail page         |
| Get Started pulse | endless blinking                                                           | a glow on hover instead                      |

Rules: everything stands still under reduced motion; anything that moves longer than five seconds has a pause
control (WCAG 2.2.2); effects stop when off screen; text never waits for an effect.

## 8. Standards every screen meets

WCAG 2.2 AA and axe-clean; usable by keyboard and at 200% text size; largest content visible within 2.5
seconds, layout shift under 0.1 and response under 200 ms on a phone; no invented fact: an unknown one shows
as `TODO(owner)`.
