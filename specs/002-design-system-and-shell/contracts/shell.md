# Contract: shell and building blocks

What later features may rely on. Changed on 2026-12-31 to the original look (decision 0005).

## Frames

| Piece         | Path                               | Contract                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Public frame  | `components/shell/site-frame.tsx`  | `<SiteFrame nav?>`: the haze (public, sign-in and error pages), skip link, header, `<main id="main" tabIndex={-1}>`, footer. Pages in `app/(site)/` get it from the layout. Pages render no `<main>` of their own and exactly one `<h1>`.                                                                                                                                                                                                                                                                                                                                            |
| Header places | `components/shell/site-header.tsx` | `accountSlot` (006: "Sign In", "Get Started") and `basketSlot` (011): optional; nothing is drawn when empty. The row is the "EG" tile with the business name, menu, phone number and the gradient contact button. One fold width, 1280 pixels, whether the places are filled or not. From there up the phone number is a compact call button (icon; the number in its name and shown on hover and focus) until the full number fits beside filled places; then it is written out. A missing number shows a compact `TODO(owner)`, never a link. Below 1280 the number stays as text. |
| Sign-in frame | `components/shell/auth-frame.tsx`  | `<AuthFrame title description>`: a centred card, used inside the public frame.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Admin frame   | `components/shell/admin-frame.tsx` | `<AdminFrame nav>` stands in the layout of the admin area, so the menu keeps its place and the focus between pages: plain black, no haze; one side menu, folded behind a button below 1024 px, and a link back to the site. Each page puts its contents in `<AdminPage title actions?>`. The first `nav` entry is the start page.                                                                                                                                                                                                                                                    |

**On paper** there is no header, no admin menu, and no open `Sheet` with its veil: only the contents and the footer (`e2e/print.spec.ts`).

**For 006 and 011, which fill the places:**

- What does not fit the row is drawn in the phone menu instead: the basket below 390 pixels, the account below 1024.
- A link in the phone menu closes it. A button does not: a drawer opened from there lies over the menu, which stays open behind it, and gives the focus back when it closes.
- A link inside a drawer opened from the header closes that drawer itself.
- Account buttons may wrap, so that the row holds at 1280 with wider text spacing.
- Without scripts the phone menu does not open. Give the footer a plain link to the basket and to the account page.

## Building blocks

- From shadcn, in `components/ui/`: accordion, alert, badge, button, card, checkbox, dialog, empty, field, input, label, navigation-menu, radio-group, select, separator, sheet, skeleton, table, tabs, textarea, toast, toggle-group, tooltip.
- Ours, in `components/blocks/`: `ContactBand`, `EgTile` (the large "EG" over a card that stands alone), `EquipmentTypeBadge`, `FilterPanel`, `ImageWithFallback`, `Logo` (tile and name), `Notice` (success, warning, error, info), `OwnerTodo`, `SectionBoundary`, `SectionHeading`, `StatTile`, `StepIndicator`, `ResponsiveTable`.
- Effects, in `components/effects/`:
  - `<SparkleScene />` fills its nearest positioned parent, behind the text, and keeps its dots off all words but those marked `data-copy` (the copies behind a title). It draws while `data-effects` is `playing`, and never loads its canvas under reduced motion.
  - `<PauseEffects />` is the pause button for the whole page, a part of its own. When its script is ready it sets `data-effects="playing"` on `<html>` and appears; pressing it removes and restores the attribute; leaving the page removes it. Nothing is drawn under reduced motion. Every page with endless movement has exactly one; 003 uses it for the breathing titles of inner pages.
  - `<Reveal as="ul">` lets its children rise in turn the first time they are seen (contracts/design-tokens.md). The server sends them visible; only a list still below the screen is hidden, by script.
- `StatTile` takes `accent`: `green` (default), `cyan`, `purple` or `orange`, for number, icon and edge. Inner pages use the four together; the home page only green.
- `SectionHeading` and `EquipmentTypeBadge` take the three gradients through `Tone` (`lib/design/tones.ts`).
- Buttons: `variant` is `default` (neon gradient, black text), `outline` (green outline that fills on hover), `ghost` (plain), `link` or `destructive`. Default height is 44 px below 768 px wide and 40 px above.
- `ContactBand` always links to `/contact`, and shows the phone number when there is one.
- `<SectionBoundary title fallback?>` goes in a `<section>`, below its heading: `title` says what is missing, `fallback` is the placeholder of a part that waits for data. The boundary brings the `<Suspense>` itself.
- `OwnerTodo` renders `TODO(owner): <what>` as plain text, never a link.

## Pages

| Address                            | Without the switch | Purpose                                                                                                   |
| ---------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------- |
| `/`, `/contact`                    | public             | the original home page with confirmed facts; contact details                                              |
| `/design`                          | not found          | the style guide: every colour, gradient, text style, motion preset and building block in every state      |
| `/design/sparkle`                  | not found          | the endless motion presets with the pause button: sparkle, breathing title, scroll cue                    |
| `/design/frame`                    | not found          | the public frame with the sample menu; `/design/frame/filled` also has sample account and basket contents |
| `/design/admin`, `/design/sign-in` | not found          | the other two frames                                                                                      |
| `/design/faults/section`           | not found          | one failing section                                                                                       |
| `/design/faults/page`              | not found          | a failing page inside the public frame                                                                    |
| `/design/faults/frame`             | not found          | a failing frame                                                                                           |

`ENABLE_REFERENCE_PAGE`: server only, optional, `1` or unset, read when the site is built. Production must leave it unset.

## Checks later features inherit

- A new page adds its address to `e2e/support/pages.ts`. Accessibility, layout widths, page titles, links and pictures are then checked for it.
- A changed look needs a new approved picture: `npm run test:e2e -- pictures --update-snapshots`, and the pull request shows old and new.
- A new section adds its entry to `siteNav`; the link check fails if the page is missing.
