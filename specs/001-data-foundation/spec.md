# Feature Specification: Data foundation

**Feature Branch**: `001-data-foundation`

**Created**: 2026-12-24

**Status**: Approved (owner, 2026-12-24)

**Input**: User description: "`001-data-foundation`: baseline schema, RLS + pgTAP, `is_admin()`, generated types, `lib/env.ts`, owner-facts config, inventory import from the xlsx via a review CSV; covers R-047 (schema), R-135, R-152, R-163, R-164, R-178, R-236, R-245, R-250; replaces F-05, F-06, F-96, F-102, F-104"
**Plan reference**: docs/PLAN.md sections 5.3 (domain rules), 5.5 (data import), 4.0 (workstation constraints)

**Legacy reference**: assessment `.specify/assessments/001-data-foundation/`; read-only legacy paths `docs/EG 2025 INVENTORY.xlsx`, `docs/OPTIMIZED-DATABASE-SCHEMA.md` (intent only; most of it is out of scope), `apps/web/supabase/seed.sql` (category taxonomy), `tools/image_ingestion/generate_inventory_sql.py` and `.archive/parse_inventory.py` (a wrong parse, kept as a list of pitfalls), `apps/web/public/images/equipment/` (file names hint which items have a photo; the retailer photos themselves are not reused)

## Owner Inputs Needed

- ~~O10~~ **Answered 2026-12-24:** prices may be committed to the public repository.
- ~~Price period~~ **Answered 2026-12-24:** sheet prices are per-day rental rates.
- TODO(owner): **O4**: corrections to the inventory review file (names, quantities, tracking type, self-bookable or quote-only, items in repair). Needed before real data is seeded, not to build this feature.
- TODO(owner): **O1 / O9**: business timezone, hours, admin email addresses and alert recipients. The owner chose to decide admins later: admin accounts come from a private, uncommitted setup setting, and these values hold a visible `TODO(owner)` until supplied. Launch stays blocked until then (R-250).

## Clarifications

### Session 2026-12-24

- Q: Can inventory prices be stored in the public repository? → A: Yes, prices can be public; the approved review file and price seed are committed like other data.
- Q: What period do the sheet's prices cover? → A: Per day (a one-day rental rate); weekend and weekly rules belong to 009.
- Q: Who are the admins and alert recipients? → A: Decide later; admin accounts are created from a private setup setting (never committed), and alert recipients stay `TODO(owner)`.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Data is protected by default (Priority: P1)

As the owner, I need every piece of stored data to be private unless a rule explicitly allows access, so customer details and business data can never leak through a forgotten setting.

**Why this priority**: Everything else is built on this. A leak is the worst outcome for a business that takes payments and personal details. The legacy app had tables with no access rules.

**Independent Test**: An automated test suite runs on a clean database. It checks that every table has access rules switched on, and it tries to read and write as an anonymous visitor, a signed-in customer and an admin.

**Acceptance Scenarios**:

1. **Given** a clean database, **When** the automated checks run, **Then** they fail if any table lacks access rules.
2. **Given** an anonymous visitor, **When** they read public catalog data (active categories and equipment), **Then** they see it, but they see no admin users, audit entries, private settings or private files.
3. **Given** a signed-in user who is not an admin, **When** they try to change equipment, settings or another user's data, **Then** the change is refused.
4. **Given** a signed-in admin, **When** they read or change inventory and settings, **Then** it succeeds and the change is recorded in the audit log.
5. **Given** a user whose email matches an admin's but whose account id doesn't, **When** they try an admin action, **Then** it is refused (admin status follows the account id, never the email).

---

### User Story 2 - Real inventory is imported through an owner review (Priority: P1)

As the owner, I want my real 2025 equipment list turned into clean catalog data, but only after I have checked and corrected it, so the site never shows wrong items, quantities or prices.

**Why this priority**: the catalog, availability and booking features all need real inventory. The spreadsheet is messy, and the legacy parse got it wrong.

**Independent Test**: Run the import on the 2025 spreadsheet and inspect the review file. Then seed a sample approved file and confirm the catalog data matches it exactly.

**Acceptance Scenarios**:

1. **Given** the 2025 spreadsheet, **When** the import runs, **Then** it accounts for all 100 text lines below the headings: one review row for each of the 94 items, with cells that list several items split into separate rows, and the 6 section headings typed inside item cells (Mics, Lighting, Video Wall, Dome, Hazers, Projection stages) used as categories.
2. **Given** a row the import can't resolve (no price, no quantity, a "repair" note, or a package with a price but no quantity), **When** the review file is written, **Then** that row is flagged with the reason, and nothing is guessed.
3. **Given** the review file, **When** the owner inspects it, **Then** each row shows: name, category, quantity, price, price period, tracking type (individually tracked or pooled), self-bookable or quote-only, needs-photo, and any flags.
4. **Given** an approved review file, **When** it is seeded, **Then** the catalog contains exactly its non-package rows (package rows are listed for the owner and seeded as kits in 007), and running the seed again changes nothing.
5. **Given** the same spreadsheet, **When** the import runs twice, **Then** both review files are identical.
6. **Given** restricted equipment (lasers, cryo/CO2, lifts, domes, stages, anything needing a crew), **When** the review file is written, **Then** it defaults to quote-only.

---

### User Story 3 - Business facts and settings are data, never invented (Priority: P2)

As the owner, I want the business's facts (name, tagline, contact details, hours, timezone, alert recipients, social links) stored as settings I can change, with anything I haven't supplied clearly marked, so the site never shows made-up information.

**Why this priority**: the legacy app shipped invented phone numbers, addresses and awards. Public pages (003) and notifications (005, 015) read these settings.

**Independent Test**: Read the settings. Confirm the facts from the live site are present, unknown facts read as `TODO(owner)`, and the launch-readiness check reports every `TODO(owner)` still open.

**Acceptance Scenarios**:

1. **Given** a fresh database, **When** settings are seeded, **Then** the facts confirmed from the live site (name, tagline, mission, social links) are present, and phone, email, address, hours and timezone read as `TODO(owner)`.
2. **Given** any setting still marked `TODO(owner)`, **When** the launch-readiness check runs, **Then** it lists that setting and reports not ready.
3. **Given** an admin, **When** they change a setting, **Then** the change is stored and audited. A non-admin can't change settings.

---

### User Story 4 - Configuration fails fast and types match the database (Priority: P2)

As a developer agent building later features, I need configuration that refuses to start when required values are missing or malformed, and data types generated from the real schema, so mistakes surface immediately instead of in production.

**Why this priority**: it protects every later feature, but no visitor sees it directly.

**Independent Test**: Start the app with a required value missing and confirm it stops with a clear message. Change the schema without regenerating types and confirm the checks fail.

**Acceptance Scenarios**:

1. **Given** a required configuration value is missing or malformed, **When** the app starts or builds, **Then** it stops with a message naming the value. No secret values appear in the message.
2. **Given** server-only secrets, **When** browser code is built, **Then** those secrets can't be included in it.
3. **Given** a schema change, **When** the generated types are out of date, **Then** the automated checks fail.

---

### User Story 5 - Private files are only reachable through short-lived links (Priority: P3)

As the owner, I need private files (for example renter ID documents or insurance certificates later) to be reachable only through time-limited links issued to authorised users, while public catalog images stay public.

**Why this priority**: no feature uploads private files yet (005 and 010 will), but the storage rules belong to the foundation.

**Independent Test**: As an anonymous visitor, try to list or download from the private storage area and confirm it fails. As an admin, issue a time-limited link and confirm it works, then stops working after it expires.

**Acceptance Scenarios**:

1. **Given** the private file area, **When** an anonymous visitor or a non-owner tries to read it, **Then** access is refused.
2. **Given** an authorised user, **When** a time-limited link is issued, **Then** the file can be fetched until the link expires and not after.
3. **Given** the public image area, **When** anyone reads a catalog image, **Then** it loads. **When** a non-admin tries to upload or replace one, **Then** it is refused.

### Edge Cases

- A spreadsheet cell lists several items, with quantities and prices on matching lines. The import splits them by line, and flags the row if the line counts don't match.
- Misspellings in item or category names (e.g. "distrobution") are corrected only through the owner's review file, never silently.
- The price period isn't stated in the sheet. The owner confirmed prices are per day, so the review file's period column is "per day" for every priced row.
- An item marked "repair" is imported with its units flagged as unavailable for review.
- A dome package has a price but no quantity: it is flagged `package`, defaults to quote-only, and isn't seeded until its components are defined as a kit in 007 (plan-time refinement, 2026-12-24).
- A truss heading spans two rows ("Truss (bolt)" and "(pin)"). Both become clean category or sub-type values in review.
- Re-seeding after the owner changes the approved file: rows are updated by a stable key; nothing is duplicated, and removed rows are retired, not deleted.
- Prices must never be stored as decimal fractions: all money is whole cents.
- No email address or other personal detail of the owner or staff is committed: admin accounts come from a private setup setting.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The system MUST keep a single, ordered migration history as the only source of the database structure. (R-236, constitution II)
- **FR-002**: Every table MUST have row-level access rules switched on, and an automated check MUST fail when any table lacks them. (R-236)
- **FR-003**: Admin status MUST be decided by the signed-in account's id, through one shared admin check, never by email. Initial admin accounts MUST be created from a private setup setting that is never committed. (R-236, F-104)
- **FR-004**: Anonymous visitors MUST be able to read active catalog categories and equipment, and nothing else. (R-236)
- **FR-005**: Changes to inventory, settings and admin membership MUST be recorded in an audit log: who, what, when, old and new values. Only admins can read it. (F-96)
- **FR-006**: The catalog model MUST support both individually tracked items (each unit with its own identity, for high-value gear such as consoles and domes) and pooled items (a quantity, for cables, mics and panels). Kits MUST be able to group components. (R-163)
- **FR-007**: The structure MUST let the availability engine (008) make double booking impossible. That means unit identities, pool quantities and the database capability for time-range exclusion; the booking rules themselves belong to 008. (R-047 schema part)
- **FR-008**: Equipment MUST carry a category, a tracking type, a self-bookable or quote-only flag, an active/retired state and a needs-photo marker. Categories MUST form one consistent taxonomy, starting from the sheet's categories after owner review. (F-05, R-164)
- **FR-009**: An import MUST turn the 2025 inventory spreadsheet into a review file with the columns in User Story 2. It MUST split multi-item cells, flag unresolvable rows with a reason, default restricted gear to quote-only, and produce identical output on identical input. (R-164, F-06, F-102)
- **FR-010**: Only an owner-approved review file MUST be seeded. Seeding MUST be idempotent (keyed on a stable item key), MUST retire rather than delete removed items. The approved file (with prices, per O10) is committed. (R-164)
- **FR-011**: All money MUST be stored as whole cents. No fractional or floating-point money. (constitution V)
- **FR-012**: Business facts and operational settings (name, tagline, mission, social links, phone, email, address, service area, hours, timezone, alert recipients, policy values) MUST be stored as data that admins can edit. (R-152)
- **FR-013**: Facts confirmed from the live site (`docs/rebuild/business-facts.md`) MUST be seeded. Every other fact MUST be seeded as `TODO(owner)`, and a launch-readiness check MUST list every remaining `TODO(owner)`. (R-250, constitution VIII)
- **FR-014**: The system MUST contain no mock or placeholder records presented as real data. Seed data is either approved real data or clearly marked `TODO(owner)`. (R-135)
- **FR-015**: Configuration MUST be validated at startup and build. Missing or malformed values stop the app with a message that names the value but never prints it. Server-only secrets MUST be impossible to include in browser code. (R-236)
- **FR-016**: Data types MUST be generated from the schema and committed, and the checks MUST fail when they are stale. Code MUST NOT use untyped escapes. (R-245)
- **FR-017**: There MUST be a private file area readable only through time-limited links issued to authorised users, and a public image area anyone can read but only admins can write. (R-178)
- **FR-018**: Database checks (access rules, admin check, seed idempotency, storage rules) MUST run automatically on a clean database in CI. They also run locally with `npm run test:db`. (constitution I)

### Key Entities _(include if feature involves data)_

- **Admin user**: an account granted admin rights. Linked to the account id, not the email.
- **Business setting**: a named fact or operational value, with its value, whether it is still `TODO(owner)`, and who changed it last.
- **Equipment category**: one taxonomy entry (e.g. Audio, Mixers, DJ Gear, Power distribution, Projectors, Truss, Lasers, Lifts, Cryo), with display order and active state.
- **Equipment item**: a catalog line: name, category, description, tracking type (individual or pooled), pool quantity (for pooled items), self-bookable or quote-only, active or retired, needs-photo, stable import key, and price in cents with its period (when approved).
- **Equipment unit**: one individually tracked physical unit of an item: identifier, status (available, in repair, retired) and notes.
- **Kit**: a named package (e.g. a dome package or a PA package) made of items and quantities.
- **Audit entry**: who did what to which record, when, with the old and new values.
- **Inventory review row** (a committed file, not a table): one proposed item from the spreadsheet with its flags, which the owner corrects and approves.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: 100% of tables have access rules; the automated check proves it on every change.
- **SC-002**: 0 successful unauthorised reads or writes in the role-based test suite (anonymous, customer, admin, email-spoof case).
- **SC-003**: The import accounts for all 100 item lines of the 2025 sheet: 94 items and 6 section headings typed inside item cells (count refined at execute time, 2026-12-30). Every item either becomes a clean review row or is flagged with a reason; none is silently dropped or invented.
- **SC-004**: Running the import twice on the same sheet gives byte-identical review files, and seeding the same approved file twice leaves the database unchanged.
- **SC-005**: Every business fact not confirmed by the owner or the live site shows as `TODO(owner)`, and the readiness check lists all of them.
- **SC-006**: A missing required configuration value stops the app within one start attempt, with a message naming the value.
- **SC-007**: The CI database job passes on a clean stack for every change to this feature.

## Assumptions

- The local database works on the workstation (fixed 2026-12-29); the CI database job remains the merge gate.
- Prices may be public (O10, answered 2026-12-24): the approved review file is committed.
- Prices are per-day rates (owner, 2026-12-24).
- Customers, orders, reservations, quotes and pricing rules are added by their own features (006, 008, 009, 011, 013); this feature doesn't create them.
- The legacy `OPTIMIZED-DATABASE-SCHEMA.md` (AI operations, BI views, partitioning) is out of scope (constitution X).
- Equipment photos come later from owned or licensed sources. This feature only records whether a photo is needed.
