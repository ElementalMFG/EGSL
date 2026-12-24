# Problem Definition: Data foundation

- **Slug**: 001-data-foundation
- **Created**: 2026-12-24
- **Inputs used**: intake.md, legacy-app-inventory.md, requirements-register.md, PLAN §5.3/§5.5, the 2025 inventory sheet

## Problem Statement

Nothing in the rebuild can store, protect or show real business data yet. The legacy database cannot be trusted (missing tables, mismatched columns, a broken admin check, mock data), and the business's real equipment list exists only as a messy spreadsheet: 100 items in 10 categories, 25 rows holding several items in one cell, 6 rows without a price, misspellings, an unstated price period, one item in repair and a dome package with a price but no quantity.

## Affected Users & Stakeholders

- **Users**: the owner/admin (must maintain inventory and business settings and trust that customer data is protected); customers and visitors (later features show them catalog data and their own records only).
- **Stakeholders**: the owner (decides prices-in-git, corrects the inventory review, supplies facts); every later feature's developer agent (builds on this schema and its tests).

## Goals

- One schema whose access rules are on by default and proven by automated tests.
- An admin identity check that can't be fooled by email/id mismatches.
- Business facts and settings stored as data, with unknown values visibly marked rather than invented.
- A repeatable import that turns the spreadsheet into a review file the owner can correct, then seeds only approved data.
- Typed access to configuration so a missing setting fails fast.

## Non-Goals

- Booking/availability logic (008), pricing rules (009), catalog pages (004), admin screens (007), auth flows (006).
- Equipment photography (retailer photos in the legacy repo are not reused).
- Publishing prices in git before O10 is answered.

## Success Metrics

- Every table has row-level access rules; an automated test fails if any table lacks them (baseline: legacy has tables without policies).
- Anonymous and customer roles can't read or write admin-only data, proven by tests.
- The import reads all 100 item lines, splits multi-item cells, and flags every row it can't resolve (baseline: archived parse misfiled items).
- Re-running the import on the same input gives an identical review file.
- The CI database job passes on a clean stack.

## Cost of Inaction

Features 004–016 can't start; the legacy data problems would be repeated; the real inventory stays unusable.

## Open Questions

- [NEEDS CLARIFICATION: O10 — may prices live in the public repo?] (default: no; private seed file)
- O4 corrections arrive after the review CSV exists.
