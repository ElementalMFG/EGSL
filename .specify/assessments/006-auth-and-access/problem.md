# Problem Definition: Sign-in and accounts

- **Slug**: 006-auth-and-access
- **Created**: 2027-01-01
- **Inputs used**: intake.md, research.md (documents, the old app's code, official documentation)

## Problem Statement

The admin area cannot be opened to anyone until it has a safe sign-in, and customers have no way to come back to their bookings. The old app had forms for it, but showed raw errors, matched admins by email address, never built social sign-in, limits or a second factor, and its reset flow was never proven.

## Affected Users & Stakeholders

- **Users**: customers, often on a phone; the operator, who runs everything alone; a second trusted admin.
- **Stakeholders**: every later feature with an admin page, a booking or an email.

## Goals

- A customer signs in in at most two steps, without having to remember a password.
- Only a known admin with a second factor reaches admin pages and data.
- A lost phone or password never locks the operator out for good.
- Nobody can find out whether a person has an account.
- Emails go out reliably, and a failed one is not lost.

## Non-Goals

- Staff roles (019), company accounts (038), loyalty tiers (024), deleting an account (020), the profile and booking pages (014).
- Attaching earlier guest bookings (011) and support tickets (after launch).

## Success Metrics

- Two steps at most for every way a customer signs in (old app: seven fields, then a second sign-in by hand).
- 0 admin pages or actions that answer without the second factor.
- 0 differences in what a stranger sees for a known and an unknown address.

## Cost of Inaction

007, 005, 010 to 016 cannot start.

## Open Questions

- The items under "Owner Inputs Needed" in the spec. None stops the build.
