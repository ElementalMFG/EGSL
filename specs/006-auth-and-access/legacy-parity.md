# Legacy comparison: sign-in, account and admin pages

Compared on 2027-01-01 (T045), at 390 and 1280 pixels wide. **Old:** the running copy of the old app and its code. **New:** the pictures taken while the pages were built, and the code of this branch.

**Limits**

- The old app ran without a database and nobody was signed in. Its `/customer` and `/admin` opened all the same, empty or with sample data. What needs a real account (the name in the header menu, filled lists) comes from its code and `docs/rebuild/legacy-review/customer-admin.md`.
- The old "Check Your Email" screen was seen with a made-up answer of its server. Its "Password Updated" screen, the message after registering and the "Security" tab were read in the code only.
- The new pages were not opened: their port was in use. Their motion is read from the code. The Google and Microsoft buttons were still being built and are on no picture.

"Same", "better" and "worse" are about the new page.

## To fix: worse than the old app, and part of 006

In the order a visitor notices them.

| #   | Where                                       | Old                                                                                                                                | New                                                                                                                                                                                                                     | What to do                                                                                                                                                                              |
| --- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Every sign-in page on a phone               | One "EG" tile, above the card                                                                                                      | Two, one below the other: in the header and above the card. It pushes the form down by about 100px. The spec (Clarifications) and `contracts/pages.md` say that the one above the card is hidden below 640px; it is not | Hide the tile below 640px in `components/shell/auth-frame.tsx`                                                                                                                          |
| 2   | `/reset-password`, after "Send Reset Link"  | The title changes to "Check Your Email", and a green notice with an envelope shows the address in bold                             | The title stays "Reset Password". The news stands in a grey paragraph of up to six lines, with the address in the same grey                                                                                             | Title "Check Your Email" for this step. Show the address in white, here and in the same sentence on `/signup` and `/login/code`. The sentence itself is fixed in the contract and stays |
| 3   | After a new password, and after registering | "Password Updated" with a green check mark; after registering, a message that the account was created                              | The person lands on the next page, and nothing there says that it worked. Only the emails say it                                                                                                                        | Say once on the page they land on that the password was changed, or that the account was created                                                                                        |
| 4   | `/reset-password` and the account page      | Small icons: envelope on "Send Reset Link", arrow on "Back to Login", lock on "Update Password" and on the title "Change Password" | No icon on any of them                                                                                                                                                                                                  | Put the same icons back, from the icon set that is in use                                                                                                                               |

## `/login`

| What                 | Old                                                                                        | New                                                                                         | Result          | What to do |
| -------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | --------------- | ---------- |
| Layout               | Small card inside a tall, empty black box inside a dark blue card; the page is 1048px high | One centred card, with the site's header and footer                                         | Better          | -          |
| "EG" tile            | One, plain green, with the name and an unconfirmed strapline                               | Gradient; the name is in the header on wide screens and in the footer; no strapline         | Worse on phones | Finding 1  |
| Colours              | Almost black; the title is white, the main button black on black                           | Haze of the site, title and main button in the green and cyan gradient, green edge          | Better          | -          |
| Letters, fields      | Text of 11px, fields 32px high                                                             | Text of 16px, fields 44px high and more                                                     | Better          | -          |
| Example in the field | "you@example.com" in grey                                                                  | None; the label says what belongs there, and the message for a wrong address has an example | Same            | -          |
| Links                | "Forgot password?" and "Sign up" are black on near-black, unreadable                       | Green and underlined                                                                        | Better          | -          |
| Motion               | No entry; the main button hardly changes on hover                                          | No entry; buttons grow and glow on hover, and turn a small wheel while they work            | Better          | -          |
| Focus                | Grey ring                                                                                  | Green ring                                                                                  | Better          | -          |
| Ways in              | Password only                                                                              | Password, code or link by email, Google and Microsoft                                       | Better          | -          |
| Steps                | Two fields, one press                                                                      | The same                                                                                    | Same            | -          |
| Afterwards           | Always `/customer`                                                                         | Back to the page the person came from                                                       | Better          | -          |
| Errors               | Raw text of the service in a box at the top                                                | Plain words beside the field; the password can be shown                                     | Better          | -          |
| Broken or mock       | A debug box covers the form on phones; email addresses go to the browser's log             | Neither                                                                                     | Better          | -          |

## `/signup`

| What          | Old                                                                             | New                                                                                                                 | Result                | What to do |
| ------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------- | ---------- |
| Look          | As `/login`                                                                     | As `/login`                                                                                                         | Better, tile as above | Finding 1  |
| Fields        | Seven on one screen: first and last name, email, company, phone, password twice | The email address first; then code, name, password once, phone and company (optional)                               | Better                | -          |
| Steps         | One screen, a wait of 2 seconds, then signing in with the same details again    | Two screens, and the person is signed in                                                                            | Better                | -          |
| Email address | Nothing in the form asks for proof of it                                        | The code proves it, and nothing is stored before                                                                    | Better                | -          |
| Password      | 8 characters; faults show only after sending                                    | 12 characters, with a meter and advice while typing                                                                 | Better                | -          |
| Second screen | No such screen                                                                  | Title and form are clear; the address to look for is grey in a long paragraph                                       | Worse                 | Finding 2  |
| Success       | A message that the account was created                                          | The next page, without a word                                                                                       | Worse                 | Finding 3  |
| Texts         | "Sign up to get started"; no word on privacy                                    | Says what an account is for and that booking works without one; names the privacy notice; news by email is a choice | Better                | -          |

## `/reset-password`

| What          | Old                                                                             | New                                                                                              | Result                      | What to do |
| ------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------- | ---------- |
| Look          | Gradient title, green and blue haze, but squeezed into the same tall box        | Gradient title, haze over the whole page                                                         | Better, tile as above       | Finding 1  |
| Main button   | "Send Reset Link" and "Update Password" are black on black: the cyan is missing | Gradient, easy to see                                                                            | Better                      | -          |
| Icons         | Envelope, arrow, lock                                                           | None                                                                                             | Worse                       | Finding 4  |
| After sending | "Check Your Email", green notice, address in bold, "Try again"                  | Same title as before, grey paragraph; field for the code, "Send again" and "Use another address" | Worse to see, better to use | Finding 2  |
| New password  | Typed twice, with an eye for each; needs capital and small letters and a number | Typed once, with an eye; length counts, no kind of character is required                         | Better                      | -          |
| Success       | "Password Updated" with a check mark, then to the sign-in page                  | Signed in and back at their place, without a word                                                | Worse                       | Finding 3  |
| Steps         | Address, link, password twice, sign in again                                    | Address, code or link, password                                                                  | Better                      | -          |
| Other devices | Nothing is said                                                                 | The page says that they are signed out                                                           | Better                      | -          |

## `/customer`

The old page is a dashboard of bookings. In 006 only the account itself belongs here: name, password, ways to sign in, sign-ins and first steps.

| What              | Old                                                                                             | New                                                                | Result                                           | What to do |
| ----------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------ | ---------- |
| Title             | Gradient, 38px, but it lies under the header and cannot be read                                 | Gradient, 48px, below the header                                   | Better                                           | -          |
| Layout            | Two thirds and one third; cards touch the edge of the screen                                    | The same division, with margins                                    | Better                                           | -          |
| Name              | On `/customer/profile`, filled with "John Doe"; saving is mock                                  | On this page; it is saved and says so                              | Better                                           | -          |
| Change password   | In settings, two pages away; a lock icon and tips. Mock: it waits 2 seconds and reports success | On this page; it works, asks for the current one and says so       | Better, without the icon                         | Finding 4  |
| Last sign-ins     | Not there                                                                                       | The last 20, and "Sign out everywhere else"                        | Better                                           | -          |
| Sign out          | Only in the header                                                                              | On the page and in the header                                      | Better                                           | -          |
| First steps       | Eight coloured tiles; a chat and an invented phone number                                       | Two cards to pages that exist                                      | Better for now; 007, 009, 011 and 014 add theirs | -          |
| Header, signed in | Button with the first name; menu with name, email, level, Dashboard, Profile, Sign Out          | Button "Account"; menu with the email, My account, Admin, Sign out | Same; the spec and the contract ask for this     | -          |

Later features, not missing here: greeting, totals, active rentals, recent orders, profile with phone and company, addresses, cards, invoices (014); instant quote (013); switches for notices (020, 041); customer levels (024) and points (037).

## `/admin`

The old start page is the "AI Orchestrator". All its numbers ($47,250, 142 leads, 16 agents) are mock.

| What            | Old                                                                                                                       | New                                                                                  | Result                              | What to do |
| --------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------- | ---------- |
| Protection      | Password only                                                                                                             | Password and a code from an app; everybody else gets "not found" or the sign-in page | Better                              | -          |
| Menu            | Nine entries, no sign-out; on a phone it takes half the screen                                                            | What exists, "Back to website" and "Sign out"; folds away on a phone                 | Better                              | -          |
| Look            | Black ground, side menu with icons, cards                                                                                 | The same, with the current entry marked in green                                     | Same                                | -          |
| Start page      | Mock numbers                                                                                                              | Two cards: Team and Customers                                                        | Better for 006; 007 and 016 fill it | -          |
| Customers       | Two side menus and two titles; with a database the names stay blank and the search fails (legacy review); no help to give | Search by name or address; reset email and change of address work                    | Better                              | -          |
| Customers, list | Meant to show the newest 50 at once, with company, level, state and date                                                  | Nothing before a search                                                              | Belongs to 016                      | -          |
| Team            | No page; a mock list in the Control Center                                                                                | Add, remove, reset code apps, new devices and pauses                                 | Better                              | -          |

Later features: bookings, calendar, full customer list and records (016); inventory (007); revenue, marketing, AI and automation (after launch or parked).

## Different on purpose, decided before

- **"Sign In" on a phone** is one press further away, in the menu. The old header showed it directly but had no menu at all. 002 keeps the phone number and "Contact us" in the row instead.
- **"Get Started"** is outlined, where the old one was filled and pulsed. In 002 the filled button of the header is "Contact us", and the pulse became a glow on hover.
- **"Stay signed in"** is not ticked, so a session ends with the browser (FR-005).
- **No emoji, strapline, invented phone number, chat or customer level** is carried over (constitution VIII).
