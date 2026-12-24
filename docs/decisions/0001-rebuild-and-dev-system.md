# 0001 Rebuild on a fresh repository with a Claude Code native dev system

Date: 2026-12-23 · Status: accepted; D3 (workflow) and the D5 scope wording are superseded by ADR 0002

## Context

The legacy app (`ElementalMFG/EG-DEV`) did not build (425 type errors, 255 of 372 tests failing), had
open admin routes, a booking flow writing to a table that did not exist, and secrets in its public
history. Its BMAD v4 process produced about 90 status documents claiming completion. An "Agentic SDLC
Factory" spec was reviewed and rejected: most of its gates print PASS without checking anything.
Full audit: `docs/PLAN.md` sections 0 and 2.

## Decisions

- **D1** New public repository, created by the owner as `ElementalMFG/EGSL` (local folder `eg-platform`); `EG-DEV` archived. Secret scanning, push protection and
  gitleaks guard the public repo; business data and owner PII stay out of git.
- **D2** Supabase runs locally during the build; a hosted production database is chosen at launch.
- **D3** Superpowers is the single workflow plugin. No BMAD, no Spec Kit.
- **D4** Vercel Pro hosts production from the first public deploy.
- **D5** v1: self-serve booking for dry-hire items; everything else via quotes that convert into
  reservations; no sales cart.

## Consequences

Gates are real checks enforced by hooks and required CI. Owner-supplied business facts (plan section 10)
gate the launch. Details and sources: `docs/PLAN.md` section 9.
