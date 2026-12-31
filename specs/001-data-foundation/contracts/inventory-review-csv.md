# Contract: inventory review file

Files: `data/inventory/review.csv` (written by `npm run inventory:review`) and `data/inventory/approved.csv` (the owner's corrected copy, read by `npm run inventory:seed`). UTF-8, comma-separated, RFC 4180 quoting, `\n` line endings, header row, rows sorted by `category` then `name`.

| Column       | Values                       | Notes                                                                                                                   |
| ------------ | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| import_key   | `^[a-z0-9]+(-[a-z0-9]+)*$`   | stable; derived from category + name; the owner may edit it before the first approval, never after                      |
| category     | category slug                | from the sheet heading, standalone or typed as the first line of an item cell (`truss` covers the bolt and pin rows)    |
| name         | text                         | as in the sheet, trimmed; the owner corrects spelling                                                                   |
| quantity     | integer ≥ 0 or empty         |                                                                                                                         |
| price_cents  | integer ≥ 0 or empty         | sheet price × 100                                                                                                       |
| price_period | `day` or empty               | `day` whenever there's a price (owner, 2026-12-24)                                                                      |
| tracking     | `serialized` or `pooled`     | default per research R6                                                                                                 |
| booking_mode | `self_serve` or `quote_only` | default per research R6                                                                                                 |
| needs_photo  | `true` or `false`            | `true` unless the owner supplies a photo                                                                                |
| flags        | `;`-separated codes          | `no-price`, `no-quantity`, `repair`, `package`, `split-mismatch`, `default:tracking`, `default:booking`, `misspelling?` |
| source_row   | integer                      | the sheet row, for traceability                                                                                         |

The seed rejects an approved file that has an unknown column, an invalid value, a duplicate `import_key`, a `split-mismatch` flag still present, a `repair` flag on a pooled item (pooled items have no units to mark), or more than 999 units of a serialized item.

Embedded headings: when the first line of an item cell is `Mics`, `Lighting`, `Video Wall`, `Dome`, `Hazers` or `Projection stages`, that line sets the category and is not an item; a leading `QTY` / `PRICE` line in the same row is dropped with it. Line counts are compared after this, so a heading never causes `split-mismatch`.

Flags: a non-numeric price is `repair` when it reads "repair", and the row also gets `no-price`; a row with a price and no quantity gets `package` and `no-quantity`; `misspelling?` marks names containing `extention`, `cuvable` or `Panisonic` (the name itself is left as written).

Seed output (`supabase/seed/20-inventory.sql`): one equipment upsert per row (rows flagged `package` are skipped and listed in a comment; kits are defined in 007). Each serialized row gets `quantity` units labelled `<IMPORT_KEY>-NN` (status `repair` when flagged `repair`). Prices are parsed from the decimal string straight to integer cents, never through floating point.
