# Contract: shell and building blocks

What later features may rely on. Changed on 2026-12-31 to the original look (decision 0005).

## Frames

| Piece         | Path                               | Contract                                                                                                                                                                                                                                                                                                   |
| ------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public frame  | `components/shell/site-frame.tsx`  | `<SiteFrame nav?>`: the haze, skip link, header, `<main id="main" tabIndex={-1}>`, footer. Pages in `app/(site)/` get it from the layout. Pages render no `<main>` of their own and exactly one `<h1>`.                                                                                                    |
| Header places | `components/shell/site-header.tsx` | `accountSlot` (006: "Sign In", "Get Started") and `basketSlot` (011): optional; nothing is drawn when empty. The row is the "EG" tile with the business name, menu, phone number and the gradient contact button. The wide menu shows at 1440 pixels; below the width where the row fits, the menu button. |
| Sign-in frame | `components/shell/auth-frame.tsx`  | `<AuthFrame title description>`: a centred card, used inside the public frame.                                                                                                                                                                                                                             |
| Admin frame   | `components/shell/admin-frame.tsx` | `<AdminFrame title nav actions?>`: one side menu, folded behind a button below 1024 px, and a link back to the site.                                                                                                                                                                                       |

## Building blocks

- From shadcn, in `components/ui/`: accordion, alert, badge, button, card, checkbox, dialog, empty, field, input, label, navigation-menu, radio-group, select, separator, sheet, skeleton, table, tabs, textarea, toast, toggle-group.
- Ours, in `components/blocks/`: `ContactBand`, `EquipmentTypeBadge`, `FilterPanel`, `ImageWithFallback`, `Logo` (tile and name), `Notice` (success, warning, error, info), `OwnerTodo`, `SectionBoundary`, `SectionHeading`, `StatTile`, `StepIndicator`, `ResponsiveTable`.
- `components/effects/sparkle-scene.tsx`: `<SparkleScene />` fills its nearest positioned parent, behind the text, and draws the pause button for the whole page. At most one per page.
- `SectionHeading` and `EquipmentTypeBadge` take the three gradients through `Tone` (`lib/design/tones.ts`).
- Buttons: `variant` is `default` (neon gradient, black text), `outline` (green outline that fills on hover), `ghost` (plain), `link` or `destructive`. Default height is 44 px below 768 px wide and 40 px above.
- `ContactBand` always links to `/contact`, and shows the phone number when there is one.
- `OwnerTodo` renders `TODO(owner): <what>` as plain text, never a link.

## Pages

| Address                            | Without the switch | Purpose                                                                                              |
| ---------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------- |
| `/`, `/contact`                    | public             | the original home page with confirmed facts; contact details                                         |
| `/design`                          | not found          | the style guide: every colour, gradient, text style, motion preset and building block in every state |
| `/design/sparkle`                  | not found          | the sparkle and its pause button on their own                                                        |
| `/design/frame`                    | not found          | the public frame with the sample menu                                                                |
| `/design/admin`, `/design/sign-in` | not found          | the other two frames                                                                                 |
| `/design/faults/section`           | not found          | one failing section                                                                                  |
| `/design/faults/page`              | not found          | a failing page inside the public frame                                                               |
| `/design/faults/frame`             | not found          | a failing frame                                                                                      |

`ENABLE_REFERENCE_PAGE`: server only, optional, `1` or unset, read when the site is built. Production must leave it unset.

## Checks later features inherit

- A new page adds its address to `e2e/support/pages.ts`. Accessibility, layout widths, page titles, links and pictures are then checked for it.
- A changed look needs a new approved picture: `npm run test:e2e -- pictures --update-snapshots`, and the pull request shows old and new.
- A new section adds its entry to `siteNav`; the link check fails if the page is missing.
