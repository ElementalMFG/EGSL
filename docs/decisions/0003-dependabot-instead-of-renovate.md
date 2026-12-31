# 0003: Dependabot instead of Renovate

- **Status:** Accepted (owner asked for the safest fit, on free tiers only), 2026-12-24
- **Supersedes:** the Renovate lines in PLAN §4.6 and stack-research ("Deps: Renovate weekly")

## Context

We need weekly dependency update PRs for npm and GitHub Actions. They should be grouped and
limited in number, keep TypeScript below 6.1 (typescript-eslint support), and give some
protection against compromised releases. The repo is public, and everything must stay free.

## Options

| Option                         | Cost | Access it needs                                                                 | Fit                                                                                                            |
| ------------------------------ | ---- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Dependabot** (GitHub-native) | Free | none extra; part of GitHub                                                      | cooldown (minimum release age), groups, ignore ranges, PR limit, security updates; already supplies our alerts |
| Renovate, Mend-hosted app      | Free | a third-party app with write access to code, PRs and workflows on a public repo | most flexible (mise.toml, lockfile maintenance, dashboard), but adds a vendor that can push to the repo        |
| Renovate, self-hosted Action   | Free | a long-lived PAT with write and workflow scope, stored as a secret              | same features; we would own a powerful secret and the runner config                                            |

## Decision

Use **Dependabot** (`.github/dependabot.yml`), with Dependabot alerts and grouped security updates turned on.

- It needs no extra app or secret. That removes the largest supply-chain risk in the Renovate options.
- Cooldown holds a release back (14/7/3 days for major/minor/patch; 7 days for Actions), so a malicious or broken publish is usually caught first. Security updates skip the cooldown.
- Every update PR goes through the four required checks, and a human merges it. _(Changed 2026-12-30: the
  agent merges patch and minor updates under constitution XI; the owner hears about majors first.)_
- CI also runs `npm audit signatures`, which checks registry signatures and provenance on every install.

## Consequences

- `mise.toml` (Node major) isn't updated automatically. Move Node and `@types/node` majors together by hand when a new LTS ships (`@types/node` majors are ignored for this reason).
- There's no lockfile-maintenance PR. Transitive packages update when their parents do, and security updates cover vulnerable ones.
