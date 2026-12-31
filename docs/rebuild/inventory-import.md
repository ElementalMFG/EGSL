# Loading your inventory

This page is for the business owner. It explains how to check the item list taken from your 2025
inventory sheet, approve it, and load it. The last part explains how to make someone an admin,
and how to remove one.

**Nothing is loaded until you approve it.**

## The easy way: tell the agent what to change

Open `data/inventory/review.csv` and read it. Then tell the agent your corrections in plain words.
For example:

- "The price of the Midas DL32 is ... a day."
- "Fix the spelling of Panisonic."
- "Make the video wall quote only."

The agent makes the changes and writes `data/inventory/approved.csv`. It shows you what changed. The
list is loaded only after you say you approve it.

You can also edit the file yourself. The rest of this page explains how.

## The files

| File                             | What it is                                                                        |
| -------------------------------- | --------------------------------------------------------------------------------- |
| `data/inventory/review.csv`      | The list made from your sheet. Do not edit this one; the computer may rewrite it. |
| `data/inventory/approved.csv`    | Your corrected copy. Only this one is loaded.                                     |
| `supabase/seed/20-inventory.sql` | Made from your approved file by the computer. Do not edit it.                     |

## Open the file

The file is a CSV: a plain table that spreadsheet programs can open. It must be read as **UTF-8**, or
characters such as `°` turn into nonsense.

**Excel:**

1. Open an empty workbook. Do not double-click the CSV file.
2. Choose **Data**, then **From Text/CSV**, and pick `review.csv`.
3. Set **File origin** to `65001: Unicode (UTF-8)` and **Delimiter** to `Comma`. Then load it.

**LibreOffice Calc:**

1. Choose **File**, then **Open**, and pick `review.csv`.
2. Set **Character set** to `Unicode (UTF-8)`.
3. Under separators, tick only **Comma**. Set the text delimiter to `"`. Then press **OK**.

## Save your copy

Save it in the `data/inventory` folder with the name `approved.csv`.

- **Excel:** choose **Save As**, then the type **CSV UTF-8 (Comma delimited)**. Do not use the other
  CSV types.
- **LibreOffice:** choose **Save As**, type **Text CSV**, tick **Edit filter settings**, then choose
  `Unicode (UTF-8)`, field delimiter `,` and text delimiter `"`.

It is fine if the program writes `TRUE` and `FALSE` in capitals. Both Windows and Mac/Linux line
endings are fine, and so is the hidden UTF-8 marker that Excel adds.

If your computer saves CSV files with semicolons (`;`) between columns, the file will be refused. Ask
the agent to fix it.

## What each column means

Each row is one item. Keep the first row (the column names). Do not add, remove or rename columns.
The order of the columns and rows does not matter.

| Column         | What it means                                               | What you may type                                                                   |
| -------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `import_key`   | The item's permanent ID. See the warning below.             | Small letters, numbers and single hyphens, such as `audio-void-air8`. No two alike. |
| `category`     | The group the item belongs to.                              | One of the category names listed under this table.                                  |
| `name`         | The item's name. Correct the spelling here.                 | Any text on one line.                                                               |
| `quantity`     | How many you have.                                          | A whole number. Empty only on a `package` row.                                      |
| `price_cents`  | The price per day, **in cents**. `5000` means $50.00.       | Digits only: no `$`, no comma, no decimal point. Empty if there is no price.        |
| `price_period` | What the price covers.                                      | `day` when there is a price. Empty when there is none.                              |
| `tracking`     | Whether each physical unit is tracked, or only the total.   | `serialized` (each unit on its own) or `pooled` (total count only).                 |
| `booking_mode` | Whether a customer can book it directly or must ask for it. | `self_serve` (book directly) or `quote_only` (ask for a quote).                     |
| `needs_photo`  | Whether a photo is still missing.                           | `true` or `false`                                                                   |
| `flags`        | Notes from the computer about the row. See below.           | The codes below, separated by `;`                                                   |
| `source_row`   | The row in your sheet that the item came from.              | A whole number. Use `0` for an item you add yourself.                               |

Category names: `audio`, `mixers`, `microphones`, `dj-gear`, `power-distribution`, `lighting`,
`video-wall`, `projectors`, `truss`, `domes`, `lasers`, `hazers`, `lifts`, `projection-stages`, `cryo`.

**Never change an `import_key` after you first approve the file.** The computer uses it to recognise
the item. A changed key retires the old item and creates a new one. Before the first approval you may
change keys.

## What each flag means

Only use these codes. You may delete a flag once you have dealt with it.

| Flag               | Meaning                                                                            | What to do                                                       |
| ------------------ | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `no-price`         | The sheet gave no price.                                                           | Add the price and `day`, or leave both empty.                    |
| `no-quantity`      | The sheet gave no quantity.                                                        | Fill in `quantity` (not needed on a `package` row).              |
| `repair`           | The sheet said the item is under repair.                                           | Keep the flag if it is still broken. Delete it if it works.      |
| `package`          | A price but no quantity: it looks like a bundle.                                   | See below.                                                       |
| `split-mismatch`   | One sheet cell held several items, and the numbers did not line up with the names. | Fill in the right quantity and price, then **delete this flag**. |
| `default:tracking` | The computer guessed `serialized` or `pooled`.                                     | Check the guess.                                                 |
| `default:booking`  | The computer guessed `self_serve` or `quote_only`.                                 | Check the guess.                                                 |
| `misspelling?`     | The name may be spelled wrong.                                                     | Correct `name` if needed.                                        |

**Package rows are not loaded for now.** Bundles come in a later feature. If the row is really a single
item, delete the `package` flag and add a quantity.

## Load your approved file

You (or the agent) run these commands in the project folder. They use the local database, which runs
on this computer.

```sh
npx supabase start
npm run inventory:seed
npx supabase db reset
```

1. `npx supabase start` starts the local database.
2. `npm run inventory:seed` checks `approved.csv` and writes `supabase/seed/20-inventory.sql`. It does
   not touch the database. If something is wrong it says so and writes nothing.
3. `npx supabase db reset` **erases the local database** and builds it again with your list. Accounts,
   admin rights and any changes made inside the local database are lost.

If there is no `approved.csv`, step 2 says so and writes a file that loads nothing.

After you approve the list, the agent saves `approved.csv` and `20-inventory.sql` in the project
together. The prices are then public, as you agreed.

These steps do not load the live website. Loading the live database is not set up yet.

## If the file is refused

The message starts with `inventory:seed failed`. It usually names the row (the row number in your
spreadsheet, where row 1 holds the column names), the item's key and the column. It reports one
problem at a time, so run the command again after each fix.

| The message says                                       | How to fix it                                                                |
| ------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `unknown column`, `missing column`, `repeated column`  | Use exactly the eleven columns above. Delete extra columns, even empty ones. |
| `unknown column` showing all the names joined by `;`   | The file was saved with semicolons. See the note under "Save your copy".     |
| `row N has X fields, not 11`                           | A row has too many or too few cells, or is blank. Delete blank lines.        |
| `invalid CSV: badly quoted field`                      | A quote mark is out of place. Save again from your spreadsheet program.      |
| `has the invalid value`                                | Type one of the values allowed for that column. Delete rows of empty cells.  |
| `name has the invalid value`                           | The name is empty, has a line break, or the file was not saved as UTF-8.     |
| `flags has the invalid value`                          | Use only the flag codes above, separated by `;` with no spaces.              |
| `still has split-mismatch`                             | Fix that row's numbers, then delete the flag.                                |
| `quantity is empty on a row that is not a package`     | Fill in `quantity`.                                                          |
| `quantity is over 999 on a serialized item`            | Change `tracking` to `pooled`, or lower the quantity.                        |
| `has repair on a pooled item`                          | See below.                                                                   |
| `price_period must be set exactly when price_cents is` | Fill in both, or empty both.                                                 |
| `duplicate import_key`                                 | Two rows have the same key. Give the new one a different key.                |
| `the file has no rows to seed`                         | The file has no item rows, or only packages.                                 |

**Repair on a pooled item:** pooled items have no individual units, so none can be marked as broken.
Either change `tracking` to `serialized` (this marks **all** units of the item as under repair), or
lower `quantity` by the number that are broken and delete the flag.

## Changing things later

Edit `approved.csv` (or ask the agent), then load it again. Loading the same file twice is safe: it
creates no duplicates.

`npx supabase db reset` starts from an empty database, so it only shows what the file says now. The
rules below apply when a new list is loaded into a database that **keeps** its records, as the live one
will.

- **The file wins.** Name, category, price, tracking, booking mode, `needs_photo` and the quantity of a
  pooled item are set back to what the file says, even if an admin changed them. Every listed item is
  made active again.
- **Any item that is not in the file is retired**, including one an admin added directly. To keep such
  an item, add it to the file too, with the same `import_key`.
- **Lowering a quantity** of a serialized item retires the highest-numbered units.
- **Raising it again does not bring retired units back.** An admin must do that.
- **Removing a row** retires the item. It is never deleted. Adding the `package` flag to a loaded item
  retires it too.
- **Units that already exist are not restored.** A unit an admin retired or marked for repair stays
  that way. Adding or deleting the `repair` flag later changes only units created after that. An admin
  must change the existing ones.
- The admin screens do not exist yet. Until they do, ask the agent to make these admin changes.
- **Changing an item from serialized to pooled** after it has units stops the load with the error
  `equipment with units cannot be pooled`. Keep it `serialized`, or ask the agent.

## Making someone an admin

An admin can change inventory and settings. Admin actions also need a second sign-in step (MFA). That
arrives in a later feature (006), so a new admin cannot use these rights in the app yet.

TODO(owner): which people should be admins.

**Never write an email address into any file in the project.**

1. The person needs an account first. There is no sign-up screen yet. On the local database you can
   add one at `http://127.0.0.1:54323`, under **Authentication**.
2. Only give rights to a **verified** account: one where you know the email address really belongs to
   that person. The command refuses an account whose email is not confirmed, but a confirmed email is
   not proof on its own: the local database can mark an email as confirmed without sending a message.
   So check with the person first.
3. Run this in the project folder, with the person's address in place of `<email>`:

   ```sh
   npm run --silent admin:grant -- <email>
   ```

   Keep `--silent`. Without it, the full address is printed on the screen.

4. It answers `Granted admin rights to`, followed by the address partly hidden. Running it again does
   no harm. If it refuses, nothing has changed, and the message says why:

   | The message says                          | What it means                                                                                 |
   | ----------------------------------------- | --------------------------------------------------------------------------------------------- |
   | `no auth user with that email`            | There is no account yet, or the address is mistyped.                                          |
   | `that email address is not confirmed`     | The account exists, but its email was never confirmed. The person must confirm it first.      |
   | `more than one auth user with that email` | Two accounts share the address, so the command cannot tell which one you mean. Ask the agent. |

The command uses the database named in your private `.env.local` file. That file must have all four
required values filled in: the three Supabase values and the site address. See "Getting started" in
`README.md`. The file holds secret keys. Never share it or save it into the project history.

### Removing an admin

There is no screen or command for this yet. The operator removes the person's row from the
`admin_users` table in the **local** database.

1. Open the database in a terminal. Do not use the SQL Editor at `http://127.0.0.1:54323`: it can save
   what you type, with the address, as a file in the project.

   ```sh
   docker exec -it supabase_db_eg-platform psql -U postgres
   ```

2. Run this with the person's address in place of `<email>`:

   ```sql
   delete from public.admin_users
   where user_id in (select id from auth.users where lower(email) = lower('<email>'))
   returning user_id;
   ```

3. `DELETE 1` means the person is no longer an admin. `DELETE 0` means they were not an admin, or the
   address is mistyped. Their account stays; only the admin rights go. Type `\q` to leave.
