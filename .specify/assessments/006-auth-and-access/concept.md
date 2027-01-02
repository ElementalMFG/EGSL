# Concept: Sign-in and accounts

- **Slug**: 006-auth-and-access
- **Created**: 2027-01-01
- **Recommended option**: B, the sign-in service we already have does the work, we build the pages and the rules

## Options

### Option A — Email link only
- **Sketch**: one field and a button for customers; password and code for admins.
- **Appetite**: small
- **Trade-offs**: simplest, but the owner asked for Google, Apple, Microsoft and passwords.

### Option B — All ways in, on the existing service (recommended)
- **Sketch**: one sign-in page with every way on it; registration, reset and account pages; admin second factor on two devices; a team page; limits, history and alerts in our database; emails as jobs.
- **Appetite**: medium
- **Trade-offs**: several small pages and three provider registrations; no new paid service except Apple's membership.
- **Rabbit holes**: Apple's script; limits that hold when somebody calls the service directly. Both get a short trial first.

### Option C — A separate identity product
- **Sketch**: a hosted sign-in service besides the database.
- **Appetite**: medium
- **Trade-offs**: a second bill and a second place for customer data, against constitution X.

## Recommendation

Option B, built in this order: access rules, admin, email link, passwords, protection, providers.

## Assumptions to Validate

- Apple's script works without the six-month key (trial; else the redirect way with a key and a reminder).
- The visitor's address can be passed on, so limits count per visitor (trial).
