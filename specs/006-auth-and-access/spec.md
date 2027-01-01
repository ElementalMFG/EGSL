# Feature Specification: Sign-in and accounts

**Feature Branch**: `006-auth-and-access`

**Created**: 2027-01-01

**Status**: Draft

**Input**: User description: backlog rows `006-auth-and-access` and `033-customer-passwords-and-social-login`, built as one spec, plan and pull request. Covers R-117 to R-120, R-137, R-138, R-141, R-342 to R-346, R-348 to R-351, R-353 and R-552; builds part of R-116 and R-548. Replaces F-27 to F-30 and F-41, and part of F-31 and F-42.

**Plan reference**: `docs/rebuild/operating-model.md` section 3; `docs/rebuild/core-flows.md` section 4; constitution principles II, VII, VIII and X

**Legacy reference**: assessment `.specify/assessments/006-auth-and-access/`; read-only legacy paths `apps/web/middleware.ts`, `lib/auth/`, `app/(auth)/**`, `components/auth/**`, `app/api/auth/**`, `docs/AUTH-SYSTEM.md`, stories 1.4, 2.1, 2.2, 2.4

**Follows later, as the backlog allows**: R-121 and R-347 (list of devices), R-131 (second factor for customers) and R-352 (reset figures). They stay in the backlog row of 033.

## Owner Inputs Needed

**Decided with the approval of this spec** (each has a recommendation, which the text below follows):

1. **Rule change, constitution VII: the secret key in the sign-in code on our server.** Needed so that limits count per visitor; otherwise all customers share one limit. Also in the route that runs timed jobs. Never in the browser. Recommended: yes.
2. **Rule change, constitution VII: admins may use Google instead of a password,** always followed by the code from the authenticator app. Recommended: yes. Without it, admins use a password and the code.
3. **All links and codes in emails are valid for one hour,** not 24 (R-344, R-349). The sign-in service has one setting for all of them, and a six-digit code that is valid for a day is too easy to guess. Recommended: yes.
4. **Times:** admins sign in again after 12 hours, or after 2 hours without use; customers after 30 days without use; five wrong passwords pause the password for 15 minutes; sign-in history is kept for 90 days. All are settings.

**Needed before launch; none of them stops the build:**

- TODO(owner): a second trusted admin, and who keeps the login of the database service.
- TODO(owner): the admins' email addresses, given when production is set up. They never go into the repository.
- TODO(owner): a Google Cloud project and a Microsoft Entra registration in the business's name, and an Apple Developer membership ($99 a year). A way to sign in is not shown until its registration is there.
- TODO(owner): the sending domain and access to its DNS settings, a Resend account (free up to 100 emails a day) and a Cloudflare account (free) for the protection in FR-017.
- TODO(owner): how staff check who a person is before changing their email address. Proposed: call back the number on an earlier booking, never one given in the request.
- TODO(owner): the text of the privacy notice about accounts.

## Clarifications

### Session 2027-01-01

Settled from the documents and the old app; the owner sees them with the approval.

- Q: Does a customer need an account? → A: No. Browsing, asking and booking work without one.
- Q: Which addresses? → A: The old app's: `/login`, `/signup`, `/reset-password`, `/customer`, `/admin`.
- Q: What does a customer see at `/admin`? → A: "Page not found", so that the area is not confirmed. A person who is not signed in goes to the sign-in page (R-137 says "redirected").
- Q: Where does a person go after setting a new password? → A: They stay signed in and return to their place. R-350 asked for a return to the sign-in page; this saves a step. All other devices are signed out.
- Q: What if an unknown address asks for a sign-in link? → A: It makes an account. The name is asked later, never as a barrier.
- Q: Is a locked person shut out? → A: Only the password pauses. The email link and the providers stay open, so nobody can lock out somebody else.
- Q: What does "unusual pattern" in R-348 mean? → A: A new device, and a paused password. Nothing else raises an alert.
- Q: How are common passwords refused? → A: Against a list kept in the app. No other service is asked.
- Q: Support tickets in R-351? → A: They come after launch. Until then the page shows the contact details.
- Q: Which "EG" tile goes on phones, where two would show? → A: The one in the card, below 640 pixels.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - The operator opens the admin area safely (Priority: P1)

As the person who runs the business, I sign in with what I already know and a code from my phone, and nobody else gets in.

**Why this priority**: every admin page waits for it, and it guards customers' data and money.

**Independent Test**: a granted test admin signs in and reaches `/admin`; a customer, a stranger and an admin without the code do not, on pages, in actions and in the database.

**Acceptance Scenarios**:

1. **Given** an admin with two authenticator apps, **When** they give their password and the code, **Then** they are on `/admin` or on the admin page they had asked for.
2. **Given** a new admin, **When** they sign in the first time, **Then** they see only the set-up of a first and a second authenticator app, each with a QR code and the key as text, and nothing else of the admin area until both are added.
3. **Given** an admin who signed in by email link, **When** they open `/admin`, **Then** they are asked for the password (or Google) and the code.
4. **Given** a signed-in customer, **When** they open any address under `/admin`, **Then** they get the "not found" page; a person not signed in gets the sign-in page and afterwards the page they wanted, if they are an admin.
5. **Given** an admin whose 12 hours, or 2 hours without use, are over, **When** they do anything, **Then** they sign in again and return to the same page, and no data was shown or changed.
6. **Given** a wrong or used code, **When** it is entered, **Then** a plain message stands beside the field and the field is ready again.

---

### User Story 2 - A customer signs in with an email (Priority: P1)

As a customer on my phone, I give my email address, type the code or press the link, and I am in, without a password.

**Why this priority**: the simplest way in, works for everybody, and is the way back when anything else fails.

**Independent Test**: with the local mail catcher, sign in with the code and with the link, for a known and a new address, also with scripts switched off.

**Acceptance Scenarios**:

1. **Given** the sign-in page, **When** a person gives an address, **Then** the next screen says an email is on its way if the address can sign in, shows the address, a field for the code, "Send again" after 60 seconds and "Use another address". It is the same for every address.
2. **Given** that email, **When** the person types the code, **Then** they are signed in and back where they were, or on `/customer`.
3. **Given** that email, **When** the person opens the link, also on another device, **Then** one press on "Sign in" signs them in there. Opening the link alone uses nothing up, so mail scanners do no harm.
4. **Given** a link that is old, used or damaged, **When** it is opened, **Then** the page says so and sends a new one with one press.
5. **Given** any page, **When** the person signs in from it, **Then** they return to it. An address of another website is never followed.
6. **Given** a signed-in person, **When** they press "Sign out", **Then** only this device is signed out.

---

### User Story 3 - A customer uses a password (Priority: P1)

As a customer who likes passwords, I make an account, confirm my address, and can reset or change my password by myself.

**Why this priority**: the owner asked for it, and the old app offered it.

**Independent Test**: register, confirm, sign in, forget, reset and change, each with the mail catcher, without any other way of signing in.

**Acceptance Scenarios**:

1. **Given** `/signup`, **When** a person gives name, email and a password of at least 12 characters, **Then** the next screen asks for the code from the email, and the right code signs them in. Phone, company and news by email are optional, and the news box is never ticked beforehand.
2. **Given** a password that is too short, common, or made from the person's own address, **When** it is sent, **Then** the reason stands beside the field. No kind of character is required. A meter gives advice only.
3. **Given** an address that already has an account, **When** somebody registers with it, **Then** the screen is the same as for a new one, and the owner of the address gets an email saying that they already have an account and how to sign in.
4. **Given** an address not confirmed yet, **When** the right password is given, **Then** the person is asked to confirm and can have the email sent again. No protected page opens before that.
5. **Given** "Forgot password?", **When** a person gives an address, **Then** the answer is the same for every address, and the email leads to one field for the new password.
6. **Given** a new password was set, **Then** the person stays signed in here, every other device is signed out, and an email tells them.
7. **Given** a signed-in customer, **When** they change their password on the account page, **Then** the current one is asked. Somebody without a password sets one after a code by email.
8. **Given** a wrong password or an unknown address, **Then** the message is the same: "Email or password is not right.", with the other ways beside it.

---

### User Story 4 - A customer signs in with Google, Apple or Microsoft (Priority: P2)

As a customer, I press one button and use the account I already have.

**Why this priority**: the fastest way in, asked for by the owner; it depends on registrations only the owner can make.

**Independent Test**: against a stand-in provider in the automated tests; once by hand with each real provider before launch.

**Acceptance Scenarios**:

1. **Given** a provider that is set up, **When** the person presses its button and agrees there, **Then** they are signed in and back where they were, with their name filled in.
2. **Given** an account with the same confirmed address, **When** the person uses a provider, **Then** it is the same account, and an email tells them that a way to sign in was added.
3. **Given** a provider that gives no address, or a Microsoft address that is not confirmed, **When** the person comes back, **Then** they are not signed in and are offered the email link.
4. **Given** the person cancels, or the window is blocked, **Then** they are back on the sign-in page with a plain sentence.
5. **Given** a provider that is not set up, **Then** its button is not there.

---

### User Story 5 - A way back for a locked-out admin (Priority: P1)

As the only operator, I can lose a phone without losing my business's system.

**Why this priority**: one person runs everything; a lost phone must not stop the business.

**Independent Test**: run each way back on a test stack, from the written procedure only.

**Acceptance Scenarios**:

1. **Given** one lost device, **When** the admin signs in with the other, **Then** they can remove the lost one and add a new one on the Team page.
2. **Given** both devices lost and a second admin, **When** that admin presses "Reset code apps" and confirms, **Then** the person is signed out everywhere, sets up two apps again after their password, and every admin gets an email.
3. **Given** both lost and no second admin, **When** the keeper of the database service follows the written procedure, **Then** the admin can set up again, and the use is recorded and sent to every admin.
4. **Given** the Team page, **When** an admin adds a person who has a confirmed account, or removes one, **Then** it works at once and is recorded. The last admin cannot be removed, and a removed admin is signed out everywhere.

---

### User Story 6 - Attempts to break in are slowed and seen (Priority: P2)

As a customer or admin, I am protected from guessing, and I hear about sign-ins I did not make.

**Why this priority**: needed before launch, but useful only once people sign in.

**Independent Test**: repeat wrong passwords, sign in from a second browser, and read the history and the emails.

**Acceptance Scenarios**:

1. **Given** five wrong passwords within 15 minutes, **When** a sixth is tried, **Then** the password is paused for 15 minutes with the same text for known and unknown addresses, the other ways stay open, and the owner of a known address gets one email.
2. **Given** a sign-in from a device not seen before, **Then** the person gets an email with the time, the kind of device and a link to sign out everywhere. The first sign-in of a new account sends none.
3. **Given** the account page, **Then** the person sees their last 20 sign-ins with time, way, device and result, and can press "Sign out everywhere else".
4. **Given** more than three requests for a new password for one address in an hour, **Then** no further email goes out, and the screen stays the same.

---

### User Story 7 - Account page and first steps (Priority: P2)

As a new customer, I know what my account is for, and nobody forced me to have one.

**Independent Test**: sign in as a new customer and look at the header, `/customer` and the welcome email.

**Why this priority**: it completes the way in; 014 adds bookings and the profile.

**Acceptance Scenarios**:

1. **Given** a visitor, **Then** the header has "Sign In" and "Get Started", as in the old app; signed in, it has the account menu with the account page and "Sign out", and for an admin also the admin area.
2. **Given** a newly confirmed account, **Then** one welcome email goes out, and `/customer` suggests first steps that lead to pages that exist.
3. **Given** an account without a name, **Then** the account page asks for it, and nothing is blocked.

### Edge Cases

- **Scripts are off:** email link, code, password, and every provider that works by going to its page still work. The footer has a plain link to the account page.
- **Cookies are off:** the sign-in page says that sign-in needs them.
- **The email does not come:** after 60 seconds the page offers to send it again, to change the address, another way in, and the contact details.
- **The daily number of emails is used up:** the page says that email cannot be sent just now and keeps the other ways.
- **The sign-in service is down:** public pages work as before; the sign-in page says so and shows the contact details.
- **Already signed in and on `/login`:** the person goes straight on.
- **The session ends while a form is open:** after signing in the person is back on the same page.
- **Apple's hidden address:** it is an account of its own. 011 lets such a customer add an earlier booking.
- **Somebody registers with another person's address first:** the real owner, coming by email link or provider, gets the account, and the stranger's password no longer works.
- **Two admins remove each other at the same moment:** one of them stays.
- **Somebody writes a link or a claim into their name:** no email shows text typed by a stranger.
- **The time of a code or link is over while the page is open:** the message says so, and the address stays filled in.

## Requirements _(mandatory)_

### Functional Requirements

**Access**

- **FR-001**: Public, customer and admin pages MUST have separate addresses. Every customer and admin page, every action and every piece of data MUST check on the server who is asking, and the database MUST refuse on its own when a page forgets. (R-137, R-141, F-30)
- **FR-002**: The admin area MUST open only for a person on the list of admins who signed in with a password (or Google, if the owner agrees) **and** an authenticator code, within the admin time limit. An email link plus a code is not enough. Removal from the list and signing out MUST take effect at once. (R-138, F-31, constitution VII)
- **FR-003**: Customers who are signed in MUST get the "not found" page for every admin address; people who are not signed in MUST get the sign-in page. (R-137)
- **FR-004**: After signing in, a person MUST return to the page they came from. Only addresses of this site count. (R-346)
- **FR-005**: Session times MUST be settings with the defaults of owner input 4. "Stay signed in" MUST be a choice for customers; without it the session ends with the browser. (R-346)

**Customers**

- **FR-006**: The sign-in page MUST offer, on one screen: the providers that are set up, email and password, an email link, "Forgot password?" and "Create an account". (F-28)
- **FR-007**: The sign-in email MUST hold a six-digit code and a link. The link MUST work on another device, and only a press on our page uses it up. (R-344)
- **FR-008**: Registration MUST work as in US3. Consent to news by email MUST be kept with its time, and the page MUST name the privacy notice. (R-117, R-342, F-27)
- **FR-009**: Passwords MUST have at least 12 characters and at most what the sign-in service can hold (72 bytes), with a message for both. Only the sign-in service stores them. (R-342)
- **FR-010**: No protected page MUST open before the email address is confirmed. All links and codes MUST work once and for one hour, and the email MUST say so. (R-344, R-349)
- **FR-011**: Reset and change of a password MUST work as in US3. At most three reset emails an hour go to one address. (R-119, R-349, R-350, F-29, F-41)
- **FR-012**: Google, Apple and Microsoft MUST work as in US4. The same confirmed address MUST always lead to the same account. 30 days before a provider's key ends, every admin MUST get an email. (R-118, R-345)
- **FR-013**: No page, message, email to a stranger or clear difference in time MUST tell whether an address has an account. (R-343)
- **FR-014**: Every customer MUST have one customer record, made the same way for every way of signing in, with a confirmed email address on which 011 can join guest bookings. (R-116 part, R-345)
- **FR-015**: The account page MUST show the name, the ways to sign in, the password form, the last 20 sign-ins, "Sign out everywhere else" and first steps. A welcome email MUST go out once. (R-348, R-353)

**Protection**

- **FR-016**: Attempts to sign in and register MUST be recorded with time, way, result, network address and device, and deleted after 90 days. An address without an account MUST NOT be stored readably. Customers see only their own. (R-348)
- **FR-017**: Limits, pause and alerts MUST work as in US6 and count per visitor and per address, never for all visitors together. They MUST also hold against somebody who calls the sign-in service directly, without our page. The plan proves this with a trial; if the service does not allow it, the owner is told what remains open. (R-120, R-348)
- **FR-018**: Changes to admins, their code apps and a customer's email address MUST be recorded with who did it. The record MUST NOT keep copies of customers' personal data. (R-552)

**Admins**

- **FR-019**: The Team page MUST list admins with their last sign-in and number of code apps, and MUST add, remove and reset as in US5. Each of these asks for confirmation. (R-552)
- **FR-020**: Every admin MUST have two code apps on two devices. The launch check MUST report any admin with fewer. The written way back MUST have been carried out on a test stack before this feature is finished. (R-552)
- **FR-021**: Staff MUST be able to find a customer by email address and, after checking who the person is, send a reset email or change the address. The new address must be confirmed, and the old one is told. Staff never see or set a password. (R-351)
- **FR-022**: The admin area MUST have a start page in the admin frame that leads to what exists: Team and the customer search. 007 and 016 add to it.

**Emails and timed jobs**

- **FR-023**: Every email MUST have the look of the site, a text version, the business's details from the settings (constitution VIII) and no news or advertising. They are: sign-in, confirm, reset, you already have an account, password changed, way to sign in added, email address changed, code app added or removed, password paused, new device, welcome, code apps reset, provider key ends soon.
- **FR-024**: Every email we send ourselves and every timed task MUST be a row in one list of jobs, with state, tries, next try and last error. It MUST be able to run twice without a second email, and be tried again with growing pauses. What is due runs every five minutes. 015 adds the screen for failed jobs. (R-548 part)
- **FR-025**: The business MUST be able to see in the sending service's log whether a sign-in email arrived. Codes, links and passwords MUST never appear in our own logs.

**All pages**

- **FR-026**: Every page MUST use the frames, parts and motion of 002, meet WCAG 2.2 AA at all widths of 002, work with password managers and with pasting a code, and be in the automatic accessibility and picture checks.
- **FR-027**: Every error in a form MUST stand beside its field in plain words; typed text stays, except passwords. No page shows a raw error of the service.

### Key Entities

- **Customer**: one per account: name, phone, company, confirmed email address, consent to news and its time.
- **Admin**: a person on the list of admins; who added them and when.
- **Sign-in event**: time, way, result, network address, device; the person, or an unreadable mark for an unknown address.
- **Job**: an email or timed task: kind, state, tries, next try, last error.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Signing in takes a customer at most one press on our pages with a provider or a password, and at most two steps with an email. Registering takes two steps.
- **SC-002**: 0 admin pages, actions or tables answer a stranger, a customer, an admin without the code, an admin past the time limit or a removed admin. An automatic check covers every address and every table, and fails when a new one is not covered.
- **SC-003**: 0 differences in text and address between a known and an unknown email address on every form, and no difference in time that a test of 50 tries each can tell.
- **SC-004**: After five wrong passwords the sixth is refused, also when 20 are sent at the same moment, and another visitor is not affected.
- **SC-005**: Each of the three ways back in US5 was carried out on a test stack in under 15 minutes, following the written text only.
- **SC-006**: Of 100 jobs, of which every third fails at first, all are done in the end and 0 emails go out twice.
- **SC-007**: 0 accessibility violations on every new page, and every flow except Apple's works with scripts off.
- **SC-008**: 0 forwardings to another website from any sign-in address, over a list of known tricks.

## Assumptions

- The sign-in service is the one that comes with the chosen database. It keeps passwords, sessions, providers and code apps; we build the pages and rules. No paid service is needed for this feature except Apple's membership.
- Everything is built and tested on this computer, with a mail catcher and a stand-in for the providers. Real providers and real inboxes are tried before launch, in 018 at the latest.
- The browser checks on GitHub need the sign-in service and the mail catcher in their job. The owner unlocks that file once, before the first such check is merged.
- Apple's own script is tried first, because it needs no key that ends every six months. If the trial fails, the way with a key is used, and FR-012 warns in time.
- Replies to our emails go to the operator's normal inbox, once its address is known.
- Not in this feature: staff roles (019), company accounts (038), deleting an account (020), bookings and profile (014), joining guest bookings (011), support tickets, and the later items at the top.
