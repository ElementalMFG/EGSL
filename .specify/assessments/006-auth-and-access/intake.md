# Idea Intake: Sign-in and accounts

- **Slug**: 006-auth-and-access (built together with 033-customer-passwords-and-social-login)
- **Created**: 2027-01-01
- **Source**: repo path `docs/rebuild/backlog.md` rows 006 and 033; legacy references (read-only): `apps/web/middleware.ts`, `lib/auth/`, `app/(auth)/**`, `components/auth/**`, `app/api/auth/**`, `docs/AUTH-SYSTEM.md`, stories 1.4, 2.1, 2.2, 2.4
- **Type**: new-capability

## Idea (as captured)

> 006: customer sign-in by an email with a link and a six-digit code; admin password plus authenticator code on two devices, with a tested way back; separate public, customer and admin areas; sign-in limits, lock and new-device alert. 033: email and password, verification, reset and recovery; Google, Apple and Microsoft; one verified email, one account; session length, history, alerts, welcome; the email base and the jobs table.

## Restated

Customers sign in the way they like in one or two presses. The operator gets a safe door to the admin area and a way back when a phone is lost. Nobody is forced to have an account.

## Origin & Context

- **Raised by**: the approved backlog; the owner asked on 2026-12-31 for Google, Apple and Microsoft sign-in and for an app one person can run.
- **Trigger**: no page needs a sign-in yet, and every admin page waits for one.

## First-Glance Unknowns

- Who the second admin is; the admins' addresses; the sending domain.
- Whether Apple's own script works end to end without the six-month key.
