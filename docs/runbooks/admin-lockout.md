# An admin cannot get in: the ways back

For an admin who lost one or both code apps (the apps on a phone or tablet that show a new six-digit code every
30 seconds).

| What happened                                             | Go to                                        |
| --------------------------------------------------------- | -------------------------------------------- |
| One app is lost, the other still works                    | [One app is left](#one-app-is-left)          |
| Both are lost, and another admin can still sign in        | [Way 1](#way-1-another-admin-helps)          |
| Both are lost, no other admin, and you have this computer | [Way 2](#way-2-the-command-on-this-computer) |
| Both are lost, no other admin, and no computer            | [Way 3](#way-3-the-website-of-the-database)  |
| The password is forgotten, but a code app works           | The page `/reset-password`, not this text    |

Ways 1 to 3 end with a **set-up code**: twelve letters and digits. It is shown once, works for one hour, and five
wrong tries end it. The website shows it in three groups of four; type it with or without the spaces. With it and
their password, the locked-out person sets up two apps again.

## First: is it really that person?

Whoever has the password and the set-up code becomes an admin. So before you reset anything:

1. Do not trust an email, a text message or a call that comes to you. Any of them can be faked.
2. Meet the person, or call them yourself, on a number you knew before today. Never use a number from the message.
3. Talk until you are sure of the voice. Ask something only the two of you know, not something from the website.
4. In doubt, stop. Waiting a day does less harm than letting a stranger in.
5. Tell them the code in person or in that same call. Never send it by email, text or chat.

Resetting your own account? Then nobody has to be checked, but still keep the code to yourself.

- The people who may ask for this, and their known numbers: TODO(owner): say where this list is kept. Do not write
  it here, because this file is public.

## One app is left

You need: your password and the device that still works.

1. Open `/admin/team` on the website and sign in with your password and the code from the device you still have.
2. Go down to "Your code apps", find the lost device and press **Remove** beside it. Do not use the **Remove** beside
   your own name in the table "Admins": that one ends your admin rights.
3. A field "App code" opens below the lost device. Each code works only once, so wait until your device shows a new
   one. Type it into that field and press **Remove**. The lost device leaves the list.
4. Wait for the next code again.
5. Under "Add a code app", type the new code into "App code" and a name into "Device name". Press **Show QR code**.
6. Scan the picture with the app on the new device. Within two minutes, type the code it shows into
   "Code from the new app" and press **Add app**.

You should see two devices in the list. Every admin gets an email about each change, a few minutes later.

## Way 1: another admin helps

You need: the other admin, with their password and one of their own code apps.

The other admin does this:

1. Check the person, as described [above](#first-is-it-really-that-person).
2. Open `/admin/team` and sign in.
3. In the table "Admins", find the person and press **Reset code apps**.
4. A question opens below the table. Type a code from your own app into its field "App code" and press **Reset**. If you
   just used that code to sign in, wait for the next one.
5. The page shows the set-up code. Read it out to the person now: it is not shown again. Then press
   **Done, hide the code**.

You should see 0 under "Code apps" for the person, and "Set-up not finished" beside their name. They are signed
out everywhere, and every admin gets an email. The person goes on with [Set up two apps again](#set-up-two-apps-again).

## Way 2: the command on this computer

You need: the computer with this project, already set up for the database of the website, and the email address of the
locked-out admin.

1. Check the person, as described [above](#first-is-it-really-that-person).
2. Open a terminal in the folder of this project.
3. Type this command, with the real address in place of `name@example.com`, and press Enter. Keep the word
   `--silent`: without it the full address is printed once more, next to the code.

   ```bash
   npm run --silent admin:reset -- name@example.com
   ```

   Before you hand out the code, compare the first line of the answer, "Database: ...", with the database of the live
   website: TODO(owner): write its name here once the website is live. If it says "this computer" or another name, the
   live website was not changed and the code does not work there: do not hand it out, and use way 3.

4. You should see this, with another code:

   ```text
   Database: <name of the live database>
   Reset the code apps of n***@example.com and signed them out everywhere
   Set-up code, valid for one hour and shown only now:
   ACDEFGHJKMNP
   ```

5. If the first line is right, give the person the code. Then close the terminal.

The person goes on with [Set up two apps again](#set-up-two-apps-again).

- The computer that is set up for the live website: TODO(owner): name it once the website is live. Until then the
  command reaches only the test database. Without such a computer, use way 3.

## Way 3: the website of the database

You need: the login of the database service (Supabase) and its own second factor. This works from any computer with a
browser.

- Who keeps this login: TODO(owner): name the keeper in the list mentioned above, not here.
- The keeper's second factor must not be only on the admin's phone. Otherwise one lost phone closes this way too.

1. Check the person, as described [above](#first-is-it-really-that-person).
2. Sign in at `https://supabase.com/dashboard` and open the project of the website.
3. Open **SQL Editor** in the menu on the left. If it does not show an empty query, press **+** to start one.
4. Paste this, with the real address in place of `name@example.com`. Keep the quotation marks.

   ```sql
   select public.reset_admin_apps(id) as setup_code_of_twelve_characters
   from public.customers
   where email = lower('name@example.com');
   ```

5. Press **Run** once. Each run makes a new code and ends the one before.
6. Under "Results" you should see one row with the set-up code. Count its characters: there must be twelve. If there
   are fewer, the column is too narrow and hides the end: drag its right edge to the right. Do not press **Run** again
   for this.
7. Give the person the code. The editor saves what you pasted, with the address, in the list on the left. Click it there
   with the right mouse button, choose **Delete query** and confirm. Then close the page.

The person goes on with [Set up two apps again](#set-up-two-apps-again).

## Set up two apps again

The locked-out person does this within one hour. You need: your password, the set-up code and two devices, for example
a phone and a tablet, each with an authenticator app.

1. Open `/admin` on the website. Type your email and password and press **Sign In**.
2. At "Enter your set-up code", type the code and press **Continue**.
3. At "Add your first code app", type a name for the device and press **Show QR code**. Scan the picture with the app on
   the first device.
4. Type the code the app shows into "Code from the new app" and press **Add app**.
5. At "Add your second code app", do the same with the second device. Tick **Both apps are on different devices** before
   you press **Add app**.

You should see the admin area. The Team page shows 2 under "Code apps" for you.

## Afterwards

- Every admin gets an email that says a new set-up was started. After ways 2 and 3 it says "Started by: the command on
  the server". If an admin gets this email and nobody asked for a reset, call the other admins at once.
- The database keeps a record of the reset by itself. You do not have to write anything down.

## If it goes wrong

| What you see                                                                 | What to do                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "That code is not right or too old."                                         | For an app code: wait for the next one, and check that the clock of the device is right. For a set-up code: count twelve characters and type it again with care. After one hour or five wrong tries, start the same way again for a new code. |
| "This code was used already."                                                | Wait for the next code in the app.                                                                                                                                                                                                            |
| "Too many wrong tries. This set-up code no longer works. Ask for a new one." | Waiting does not help. Start the same way again for a new code.                                                                                                                                                                               |
| "Too many tries. Wait 15 minutes"                                            | Wait 15 minutes, then try once, slowly. This can also come at a new set-up code, when the one before had five wrong tries a moment ago. The new code is still good after the wait.                                                            |
| There is no "Reset code apps" beside your name                               | Nobody can reset themselves. Ask another admin, or use way 2 or 3.                                                                                                                                                                            |
| Way 2: "There is no confirmed account for ..."                               | Check the spelling. If it is right, the first line of the answer shows which database was asked. If it is not the one of the live website, use way 3.                                                                                         |
| Way 3: no row                                                                | Check the spelling, and that you opened the right project.                                                                                                                                                                                    |
| "this person is no admin"                                                    | The account is not on the list of admins. If it should be, another admin adds it on the Team page with **Add admin**.                                                                                                                         |
| Way 2: "Usage: ..."                                                          | The address is missing or not complete, or there is a space in it.                                                                                                                                                                            |
| Way 2: "Invalid configuration: ..."                                          | The settings of this computer are not complete. Use way 3.                                                                                                                                                                                    |
| Way 2: many lines with "Unknown file extension"                              | The terminal uses a version of Node.js that is too old. Open a new terminal in the folder of this project, or use way 3.                                                                                                                      |
| Way 2: "fetch failed"                                                        | No connection to the database. Check the internet connection, then try again, or use way 3.                                                                                                                                                   |
| The password is forgotten as well                                            | Do way 1, 2 or 3 first. Then set a new password at `/reset-password`, and only then use the set-up code.                                                                                                                                      |
| Nothing here helps                                                           | TODO(owner): whom to call.                                                                                                                                                                                                                    |

## Tried

On 2027-01-01, with this text, on a test copy of the website and its database on one computer. A program pressed the
buttons in a real browser, so the times say only that nothing in the website holds you up. A person needs longer, and
no person has tried it with a clock yet. "Steps" are the numbered steps above, with "Set up two apps again" included.

| Way             | Worked | Time of the program | Steps | Waits for a new app code (up to 30 seconds each) |
| --------------- | ------ | ------------------- | ----- | ------------------------------------------------ |
| One app is left | yes    | 1 min 8 s           | 6     | 2                                                |
| Way 1           | yes    | 31 s                | 10    | 1                                                |
| Way 2           | yes    | 4 s                 | 10    | none                                             |
| Way 3           | yes    | 9 s                 | 12    | none                                             |

Not tried:

- The call to check the person. Add its time to ways 1 to 3.
- Scanning the picture with a camera: the key below the picture was used instead.
- Way 2 against the live database, and the sign-in at `supabase.com` in way 3. The SQL editor of the test database was
  used, and the live one can look a little different. Try both once before the website is live.
