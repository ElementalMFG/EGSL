# EG Sound & Lighting — AI Development System & Rebuild Plan

_Revision 3 · 2026-12-24 · Status: D1, D2, D4 accepted; D3 and D5 superseded by ADR 0002; deps tool superseded by ADR 0003 (Dependabot). Owner inputs in §10: O3 (logo/photos) and O11 (social) answered by `docs/rebuild/business-facts.md`; O10 (prices in git) answered 2026-12-24: yes; the rest open and tracked in the backlog's Owner decisions table_

> **Revision 3 (2026-12-23, owner direction).** The rebuild covers **all** legacy functionality, uses the
> latest stack at every layer, and runs on **Spec Kit (what) + Superpowers (how)**. Where this document
> disagrees with the sources below, the sources win:
>
> - Principles, domain rules, stack constraints, workflow gates: `.specify/memory/constitution.md`
> - Scope and build order (replaces §5.2 and Phase 3 of §6): `docs/rebuild/backlog.md`, enforced by `npm run check:backlog`
> - Evidence: `docs/rebuild/requirements-register.md` (577 R-ids), `docs/rebuild/legacy-app-inventory.md` (104 F-ids), `docs/rebuild/stack-research.md`
> - Decision records: `docs/decisions/` (0002 workflow and coverage, 0003 Dependabot, 0004 design system, 0005 the original look and full scope)
> - Entry point for building: `/rebuild-next`
>   _Replaces: the BMAD v4 workflow and the "Agentic SDLC Factory" spec. Revision 1 (2026-11-07/09) was audited on 2026-12-23; §0 lists what changed._

This is the plan for two things that have to fit together:

1. The **development system**: how Claude Code builds this app with as much autonomy as possible, and stops loudly when something is wrong.
2. The **app it builds**: a full-coverage rebuild of the EG platform on the current stack (backlog in `docs/rebuild/backlog.md`).

---

## 0. Audit record (2026-12-23)

**How the audit was done**

- A full read of every requirements doc (Project Brief, PRD + `docs/prd/*`, UI/UX spec, architecture docs, stories, `docs/suplimentry/`, the marketing and autonomous-engine specs, the inventory sheet), compared requirement by requirement with this plan.
- Every external claim re-checked against official sources and `npm view` on 2026-12-23.
- The whole git history scanned with gitleaks.
- The plan checked against the workstation design (`~/System/ARCHITECTURE.md` §5, §7) and the machine's `/etc/claude-code/CLAUDE.md`.

**Security findings (repo is public, and the owner keeps it public)**

| Finding                                                                                                                                                                 | Severity                                     | Status                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Supabase **service-role key** for project `camfzsdrrslkvsgcmyxm` in plain text in `apps/web/scripts/fix-database.js`, `fix-database-direct.js` and `apply-migration.sh` | Critical: full DB read/write, bypasses RLS   | **Closed 2026-12-23.** Owner confirmed Supabase cloud is closed; the project is not in use                                                |
| Supabase **service-role key** for a second project `bpyxtdoxbkpiahpochjb` in 30 committed `.history/apps/web/.env_*.local` files (VS Code Local History)                | Critical if that project still exists        | **Closed 2026-12-23.** Owner confirmed Supabase cloud is closed                                                                           |
| Supabase **personal access token** (`sbp_…`) in `.mcp.json`, `.claude/.mcp.json` and 3 docs                                                                             | Critical: manages the whole Supabase account | Removed from HEAD by `b65d999`. **Closed 2026-12-23:** Supabase cloud closed, development is local only                                   |
| GitHub token in `github_pat_setup_instructions.md`                                                                                                                      | None                                         | It is a placeholder (`ghp_YOUR…`). The earlier report that it was real was **wrong**. Redacted in `08dffd3` anyway                        |
| Stripe keys in `apps/web/CHECKOUT-IMPLEMENTATION-PROGRESS.md`                                                                                                           | None                                         | Placeholders (11 and 22 characters)                                                                                                       |
| `supabase-demo` service-role JWT                                                                                                                                        | None                                         | The public local-dev default                                                                                                              |
| Root `.gitignore` is one line with literal `\n` text, so it ignores nothing                                                                                             | High                                         | Committed `node_modules/` (8,697 files) and `.history/` as a result. Not fixed in the legacy repo; the new repo starts with a correct one |
| Owner's personal Gmail in 23 places; inventory pricing and margin targets (`docs/suplimentry/`) are public                                                              | Owner's call                                 | Recorded here. The new repo keeps business data and owner contact details out of git (§5.6)                                               |
| Three unauthenticated admin routes using the service-role key                                                                                                           | Critical                                     | **Fixed** in `08dffd3` (local branch `phase-0-security`)                                                                                  |
| Public-writable equipment storage bucket                                                                                                                                | High                                         | Migration written in `08dffd3`; **not applied** (DB paused)                                                                               |

**What changed from revision 1**

- **D1** is rewritten for a public repo.
- **Workstation constraints** are added (§4.0). Several rev-1 setup steps would have been refused on this machine.
- **Next 16 specifics** (`proxy.ts`, Node runtime, async request APIs) and **pinned versions** (TypeScript must stay below 6.1).
- **Supabase**: `getClaims()` plus the hosted OAuth MCP (no personal access token to leak).
- **Hooks**: Stop-loop guard, absolute interpreter paths.
- **Subagent path limits** move to agent hooks; the `tools` field can't scope paths.
- **Sandbox**: stop calling it a security boundary.
- **Rental domain model** completed: units _and_ pooled quantities, turnaround buffers, holds, quote→booking, kits, repair status, the agreement, renter vetting, restricted gear.
- **v1 scope** gains the service pages, SEO migration, notifications, refunds/invoices, content management, brand assets, accessibility, analytics, admin MFA and guest checkout.
- **Factual fixes**:
  - There is no `.moat/` folder (it never existed).
  - The image tools live in `.archive/*.py` and `tools/image_ingestion/`.
  - The Stripe Elements code isn't ported (v1 uses hosted Checkout).
  - "Day rate" is an inference, not a fact from the sheet.
  - BMAD v7 is stable (v7.3.0), not alpha.
  - Versions refreshed.

---

## 1. Design principles

1. **A gate either checks something or it doesn't exist.** No step may print PASS without running a check that could fail. The factory spec broke this everywhere (§2). The legacy repo shows the same failure: ~90 status docs, 34 of them named "COMPLETE", around a build that fails.
2. **Make defects impossible in the database first.**
   - Overlapping bookings: exclusion constraints and locked counts.
   - Paid state: written only by the Stripe webhook.
   - Access: RLS, tested with pgTAP.
   - Prices: computed on the server.
3. **Use Claude Code's native features first.** Hooks, subagents, skills, built-in worktrees, the GitHub Action and MCP. Third-party pieces need a reason to be there.
4. **One methodology per layer.** Spec Kit for specification, Superpowers for execution, joined by one small owned bridge (ADR 0002).
5. **Autonomy goes up, production stays human.** Agents plan, code, test, open PRs, fix CI and merge under constitution XI. The owner approves specs, prod deploys and migrations, live keys and DNS.
6. **The repo is the memory, and CI is the only status.** No status docs that claim completeness.
7. **Business facts come from the owner, never from the model.** No invented phone numbers, prices, policies or certifications. Anything not yet supplied renders as a visible `TODO(owner)` that fails the launch checklist.
8. **Respect the workstation's design.** The project's `.claude/` holds content rules only (§4.0).

---

## 2. The "Agentic SDLC Factory" spec: section-by-section ruling

All 18 sections were read. The goals are sound. The implementation mostly reports checks it never runs.

| Spec section / component                                       | What the spec's code actually does                                                                                             | Ruling              | Replacement in this plan                                                                                                                                |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §1 Layer 0 "executable corpus": 150-row ledger, 43 corrections | Generates 145 filler rows tagged `[PROVEN]`; the gate counts rows                                                              | **Drop**            | `specs/NNN/spec.md` acceptance criteria, each mapped to a real test                                                                                     |
| §1/§2 CliffCompaction proxy                                    | Real, but a v0.1.0 research prototype that proxies the model API                                                               | **Not now**         | Native compaction, a short CLAUDE.md, specs on disk                                                                                                     |
| §1 Letta / Zep memory                                          | Never installed by the script                                                                                                  | **Drop**            | Native auto-memory + `docs/decisions/` (ADRs)                                                                                                           |
| §1 Context7 MCP                                                | Real. The spec's `claude mcp add context7` has no URL                                                                          | **Keep**            | Project `.mcp.json` entry (§4.4)                                                                                                                        |
| §1/§2 tikalk spec-kit fork, Spillwave sdd-skill                | Real. More spec layers                                                                                                         | **Drop** (stacking) | Superpowers + plain spec files                                                                                                                          |
| §1/§2 obra/superpowers                                         | Real, maintained (v7.1.0, 2026-12-12)                                                                                          | **Keep, primary**   | §4.3                                                                                                                                                    |
| §1/§4/§6 Dafny + lemmafit "vericoding", CEGIS                  | `npx lemmafit verify` isn't a real command; errors are swallowed and PASS is printed; a hardcoded currency function is written | **Drop**            | DB constraints + fast-check property tests (§5.3)                                                                                                       |
| §1 Lean 4 / lean-lsp-mcp                                       | Theorem proving                                                                                                                | **Drop**            | Not relevant                                                                                                                                            |
| §7 egglog equality saturation                                  | The script is a `print()`; no egglog MCP exists                                                                                | **Drop**            | Lighthouse budgets                                                                                                                                      |
| §1/§14 E2B, eBPF record-replay, Docker sandbox                 | E2B MCP is archived; eBPF never configured                                                                                     | **Replace**         | The workstation's Claude Code sandbox (already on) + Playwright for deterministic E2E                                                                   |
| §1 Negative test inversion                                     | Prints PASS if a diff exists; never reverts or runs a test                                                                     | **Keep the idea**   | StrykerJS mutation testing on `lib/domain/**` (pilot first, §4.6)                                                                                       |
| §1 MAST semantic audit                                         | Greps for `parseFloat`, `@ts-ignore`                                                                                           | **Replace**         | ESLint rules + reviewer subagent + Claude GitHub Action                                                                                                 |
| §1 Proofpane + Ed25519 AIBOM                                   | Self-signs a hardcoded "MATHEMATICALLY_PROVEN" record with a key kept in the repo                                              | **Drop**            | Optional later: GitHub `actions/attest`                                                                                                                 |
| §1 Backpressure STOP_IF=3                                      | Counts `task/` branches                                                                                                        | **Keep the idea**   | SessionStart hook + level-3 runner check open `agent` PRs (§7)                                                                                          |
| §1 PreToolUse guard (`pre-tool.mjs`)                           | Wrong format; nothing calls it; tool names don't exist                                                                         | **Keep the idea**   | Real hooks (§4.2)                                                                                                                                       |
| §2 `setup-factory.sh`                                          | Seeds filler; `claude-code plugin install` isn't a real command; global installs                                               | **Replace**         | `scripts/setup-dev.sh`, project-local only (§6)                                                                                                         |
| §8 Migration verifier                                          | Reasonable regex checks                                                                                                        | **Keep, adapted**   | `scripts/check-migrations.mjs` + `supabase db lint` + pgTAP                                                                                             |
| §9 AST merge driver                                            | Joins two file versions with a string replace; corrupts code                                                                   | **Drop**            | Built-in worktrees, disjoint tasks, normal git, CI                                                                                                      |
| §10 Prompt-injection regex firewall                            | Six regexes                                                                                                                    | **Replace**         | Sandbox + permission denies + hooks. None of these is a complete boundary; required CI, the `reviewer` agent and owner-only production are the backstop |
| §11 Epistemic GC                                               | Deletes `.tmp` files                                                                                                           | **Replace**         | Rule: stale docs are archived in the PR that makes them stale                                                                                           |
| §12 Owner boundary                                             | Good idea                                                                                                                      | **Keep**            | §7                                                                                                                                                      |
| §15 CI                                                         | Runs the fake gates; the signature check misuses Node's crypto                                                                 | **Replace**         | §4.6                                                                                                                                                    |
| §16 Diagnostics                                                | About fake components                                                                                                          | **Replace**         | §7 operating loop                                                                                                                                       |

---

## 3. System overview

```
 OWNER ── supplies business facts ── approves spec ── approves prod deploy
   │                                        ▲
   ▼                                        │
 backlog row → specs/NNN-name/             │ PR: CI green + reviewer report + Vercel preview
   ▼                                        │
 Claude Code (via the workstation launcher: open profile, auto mode, machine sandbox)
   │  Spec Kit: specify → clarify → plan → tasks → analyze; Superpowers: native worktree → TDD subagents → review → finish-branch
   │  Subagents: db-architect · stripe-payments · ui-builder · test-engineer · reviewer
   │  MCP: Supabase (local stack) · Context7 · Playwright · shadcn
   │  Hooks: guard paths/commands · format+lint on edit · typecheck+tests before Stop · context at start
   ▼
 Branch → PR (label: agent) → GitHub Actions (public repo: free minutes; fork PRs get no secrets)
   typecheck · eslint · vitest · pgTAP/RLS · migration check · build · Playwright E2E + axe · gitleaks
   · Stryker (domain, pilot) · Lighthouse  [planned; not yet CI jobs]
   ▼
 Agent merges under constitution XI → owner approves the Vercel prod deploy; migrations pushed by owner-run step
```

---

## 4. Development system: install, integrate, configure

### 4.0 Workstation constraints (from `~/System/ARCHITECTURE.md` §5/§7 and `/etc/claude-code/CLAUDE.md`)

This machine runs every session through a launcher, with managed settings, auto mode and the Claude Code sandbox. `claude --where` shows profile `open`, mode `auto`, tier `sandbox`. The project must fit that:

**Rules**

- **Don't** set `autoMemoryDirectory`.
- **Don't** fence machine paths (caches, `/tmp`, `~/.claude*`).
- **Don't** re-implement the launcher or broker.
- **Don't** put secrets in allow rules.
- **Don't** accrete one-off allow rules.
- **Hooks** block only on this project's own content.

**What that means in practice**

- **Sandbox:** already enforced by the machine. Rev 1's "enable `/sandbox` + allowlist" step is dropped. The project _may_ narrow its network list later. It doesn't need bubblewrap installs (no root from sessions).
- **Permissions:** only a few `deny` rules for project content (`.env*`). Hooks are the real guard; the docs call argument-pattern rules fragile. No broad `allow` lists; auto mode and the machine's classifier handle approvals.
- **Writing `.claude/settings.json`, `.claude/hooks/*` and `.mcp.json`:** the sandbox blocks this from Bash. Claude writes them with the file tools, and the classifier asks. So `setup-dev.sh` doesn't write them; they're committed files.
- **No global installs** (`npm i -g`, `uv tool install`, `pip --user`): everything is project-local (`devDependencies`, `npx`). gitleaks already exists at `~/.local/bin/gitleaks` (provided by fleet).
- **Worktrees:** `git worktree add` from Bash is blocked. Use Claude Code's built-in worktree support. Superpowers v7.1 already prefers the native tool ("Never fight the harness").
- **Hooks run outside the sandbox.** Keep them self-contained in `.claude/hooks/` and call `node` by absolute path. Hook scripts must not import repo code.
- **Commits** use explicit pathspecs (`git commit -- <paths>`).
- **Secret environment variables** aren't passed to sandboxed commands. The app reads `.env.local` itself; MCP auth uses OAuth (§4.4).
- **Docker is reachable from the sandbox** (Podman 4.9.3 behind the docker CLI), **fixed 2026-12-29** (System switched podman to `crun`; the cause was runc 1.5.3; `supabase start` brings up all services). Original finding: **`supabase start` failed** (checked 2026-12-23): containers created through the Docker API get `pids.max = 1`, so Postgres cannot fork ("can't fork: Resource temporarily unavailable"). The `podman` CLI gives 2048, and an explicit `--pids-limit` works. This is workstation container config, so it was handed to System; `scripts/setup-dev.sh` detects it. CI is unaffected (GitHub runners use real Docker).
- **Node** is 26 LTS via mise (`mise.toml`); CI uses Node 26.
- **Claude Code** is 2.1.357.

### 4.1 Claude Code core

- **CLAUDE.md**, about 80 lines, covering:
  - stack and commands;
  - folder map;
  - domain rules (§5.3);
  - the gates and the Stop hook;
  - "facts from owner only" (§1.7);
  - "never write status docs";
  - "commit with explicit pathspecs";
  - Next 16 notes (`proxy.ts`, async APIs, no `next lint`).
- **`.claude/settings.json`** (committed) holds:
  - `permissions.deny: ["Read(./.env*)", "Read(./**/.env*)"]` (a Read deny also blocks Edit/Write there);
  - hooks (§4.2);
  - `enabledPlugins` (Superpowers);
  - nothing else.
- **Auto-memory:** native, unchanged. Used for preferences only.

### 4.2 Hooks (JSON on stdin; exit 2 blocks, and stderr goes to Claude)

| Event        | Matcher       | Script            | Effect                                                                                                                                                                                                                                                                          |
| ------------ | ------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PreToolUse   | `Write\|Edit` | `guard-paths.mjs` | Blocks: `.env*`; already-applied migrations (edits mean a new migration); `.github/workflows/*` and `.claude/**` unless the active spec allows it                                                                                                                               |
| PreToolUse   | `Bash`        | `guard-bash.mjs`  | Blocks:<br>• any `git push` whose arguments contain `--force`, `-f` or `+refspec`<br>• pushes to `main`<br>• `supabase db push`/`reset` with `--linked` or a prod ref<br>• literal secret-shaped strings<br>• `git commit` and `git push` run `gitleaks protect --staged` first |
| PostToolUse  | `Write\|Edit` | `format.mjs`      | prettier + `eslint --fix` on the file; remaining lint errors go to stderr, exit 2 (shown to Claude)                                                                                                                                                                             |
| Stop         | —             | `verify.mjs`      | **If `stop_hook_active` is true, exit 0** (loop guard). Otherwise run `tsc --noEmit` + `vitest related` on changed files. On failure, exit 2 so Claude keeps working.                                                                                                           |
| SessionStart | —             | `context.mjs`     | Prints the branch, the active spec, and open `agent` PRs (backpressure warning at ≥3)                                                                                                                                                                                           |

**Rules for all hooks**

- Each hook command is `node "$CLAUDE_PROJECT_DIR/.claude/hooks/<x>.mjs"` (`node` from PATH via mise, so a Node upgrade doesn't break hooks). `tests/hooks/hooks.test.ts` feeds each hook sample JSON, so a guard that passes everything fails CI.
- No imports from repo code.
- Every script is tested in CI by feeding sample JSON. A missing script is non-blocking in Claude Code, so CI also checks that each file exists.

### 4.3 Workflow: **Spec Kit v1.5.1 + Superpowers v7.1.0** (ADR 0002; the text below is the original Superpowers-only design, kept for history; the step table in the constitution is current)

- Enable it at project scope (`enabledPlugins` in `.claude/settings.json`; marketplace `claude-plugins-official`).
- It provides:
  - brainstorm → written plan in 2–5 minute tasks;
  - native worktree;
  - a fresh subagent per task with red/green TDD;
  - blocking code review;
  - verification before completion;
  - finish-branch, plus systematic debugging.
- Specs live in `specs/NNN-<name>/` (Spec Kit). Superpowers brainstorming is switched off.
- **Off for this project:** compound-engineering (overlapping workflows, Rails agents) and all BMAD v4 commands.
- **Kept:** pr-review-toolkit (reviewer). ralph-loop is available only for level-3 runs (§7).

### 4.4 MCP servers (project `.mcp.json`, written with the file tools, no literal secrets)

| Server            | Config                                                                                                                             | Purpose / limits                                                                                                                 |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Supabase (local)  | `http://localhost:54321/mcp`, served by `supabase start`                                                                           | Schema, SQL, advisors and type generation against the local stack. No account token (D2). Never pointed at a production database |
| Context7          | Remote MCP `https://mcp.context7.com/mcp` with an API-key header from an env var, or `npx ctx7 setup --claude -p` run by the owner | Current docs for Next 16, React 19, Tailwind 4, Supabase, Stripe, Zod 4                                                          |
| Playwright        | `npx @playwright/mcp@latest`                                                                                                       | The agent drives the real app to check UI and flows                                                                              |
| shadcn            | `npx shadcn@latest mcp`                                                                                                            | Component registry                                                                                                               |
| Stripe (optional) | Official Stripe MCP, **test-mode restricted key**                                                                                  | Debugging test payments and webhooks                                                                                             |

Also add the Supabase agent skills, installed into the project: `npx skills add supabase/agent-skills`, or the Supabase plugin from claude-plugins-official.

### 4.5 Project subagents (`.claude/agents/*.md`)

Path limits are enforced by a `hooks: PreToolUse` block inside each agent file. The `tools` field only names tools.

| Agent             | Tools / path hook                                  | Job                                                                              |
| ----------------- | -------------------------------------------------- | -------------------------------------------------------------------------------- |
| `db-architect`    | Edit allowed only under `supabase/`, `types/`      | Migrations, RLS, pgTAP, generated types                                          |
| `stripe-payments` | Edit only `lib/payments/**`, `app/api/webhooks/**` | Checkout sessions, webhook idempotency, refunds, disputes, invoices              |
| `ui-builder`      | shadcn + Playwright MCP; no `supabase/` edits      | Pages and components to the design tokens (§5.6); screenshots attached to the PR |
| `test-engineer`   | Edit only test files                               | Writes failing tests from acceptance criteria                                    |
| `reviewer`        | Read-only (`permissionMode: plan`)                 | Checks the diff against the spec, domain rules (§5.3) and the security checklist |

### 4.6 CI: `.github/workflows/ci.yml` (required for merge via branch protection)

1. `npm ci` (Node 26) → `tsc --noEmit` → `eslint .` (no `next lint` in Next 16; ESLint 9 or 10 flat config with rules banning `parseFloat` on money, `@ts-ignore` and `as any`).
2. `vitest run --coverage`, with a threshold on `lib/domain/**`.
3. `supabase start` → migrations on a clean DB → `supabase test db` (pgTAP: RLS on every table, no overlapping bookings, pool counts never negative) → `supabase db lint` → `check-migrations.mjs`.
4. `next build` (Turbopack is the default).
5. Playwright E2E against the build:
   - browse → quote request;
   - book (self-bookable) → Stripe test Checkout → webhook → portal shows the rental;
   - admin creates a hold, and the same dates become unavailable.
   - **axe-core** accessibility checks on every visited page (WCAG 2.2 AA).
6. **StrykerJS** on `lib/domain/**` (_planned, not yet a CI job_). It starts as a **pilot** (non-blocking) because of open Vitest-5 runner issues. It becomes required after one clean month.
7. **gitleaks** (binary v8.30+ or `gitleaks-action` v3; no license needed for a personal account). Also turn on GitHub **secret scanning and repo-level push protection** in Settings → Advanced Security. They're free for public repos, but repo push protection is off by default.
8. _Planned, not yet a CI job:_ Lighthouse CI (`treosh/lighthouse-ci-action`) on public pages: LCP < 2.5 s, accessibility ≥ 95.
9. Hook self-tests (§4.2) run inside the unit-test job (`tests/hooks/`).

**Also**

- `anthropics/claude-code-action@v1` via `/install-github-app`. **Choose the code-review workflow during setup** (it isn't automatic).
- Public repo implications:
  - Fork PRs get no secrets.
  - Actions minutes on standard runners are free.
  - Never echo env values in logs.
- Dependabot (built into GitHub) opens grouped weekly PRs after a release cooldown. **TypeScript is pinned** (§5.1). Superseded Renovate; see ADR 0003.
- Branch protection on `main`: PR required, the four CI checks required (strict), applies to admins, linear history, no force-push or deletion. No approval count, because GitHub doesn't let owners approve their own PRs; merges follow constitution XI.

---

## 5. The app

### 5.1 Stack (verified 2026-12-23; **superseded by the constitution's Technology section and `docs/rebuild/stack-research.md`**: Node 26, TypeScript 6.0, nuqs instead of TanStack Query/Zustand, react-email 6, Vercel AI SDK for AI)

| Package                                                     | Version                 | Note                                                                                                                                                                                      |
| ----------------------------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| next                                                        | 16.5.x                  | `proxy.ts` replaces `middleware.ts` (export `proxy`, **Node runtime only**). Async `params`/`cookies()`/`headers()`. `revalidateTag(tag, profile)`. Turbopack is the default. Node ≥20.9. |
| react / react-dom                                           | 19.3                    |                                                                                                                                                                                           |
| typescript                                                  | **5.9.3, pinned**       | typescript-eslint (via eslint-config-next 16.5) supports `<6.1.0`. TypeScript 7 fails to install. Never `typescript@latest`.                                                              |
| tailwindcss + shadcn                                        | 4.3 / shadcn CLI 4.x    | `npx shadcn@latest init`                                                                                                                                                                  |
| @supabase/ssr / supabase-js                                 | 0.12.7 / 2.121          | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, secret key server-only                                                                                                                            |
| zod / react-hook-form / @hookform/resolvers                 | 4.6 / 7.94 / **7.x**    |                                                                                                                                                                                           |
| @tanstack/react-query / zustand                             | 5.108 / 5.1             | Query provider actually set up; Zustand for cart/booking draft only                                                                                                                       |
| stripe                                                      | 23.4                    | Hosted Checkout + webhooks                                                                                                                                                                |
| resend                                                      | 6.51                    | Plus React Email templates                                                                                                                                                                |
| vitest / @playwright/test / fast-check / @stryker-mutator/* | 5.1 / 1.66 / 5.0 / 10.2 |                                                                                                                                                                                           |
| eslint / eslint-config-next                                 | 9 or 10 / 16.5          |                                                                                                                                                                                           |
| Supabase CLI (`supabase` devDependency)                     | 3.8+                    | Project-local, not global                                                                                                                                                                 |

**Removed:** SendGrid, `@genkit-ai/flow`, `@genkit-ai/googleai`, three/@react-three/gsap (the 3D hero is deferred, see §5.6), husky, and the Stripe Elements components.

**AI (v2):** `genkit` 1.45 + `@genkit-ai/google-genai`.

### 5.2 v1 scope (**superseded by `docs/rebuild/backlog.md`**, which covers every legacy requirement; kept for the reasoning)

**Public site**

- Home.
- Rentals catalog: categories, list, detail, search/filter.
- Sales page (inquiry only).
- Events/Production.
- Structures & Installations (domes).
- Projects/Portfolio.
- Brands & Partners (including Void dealer status).
- About and Contact.
- Visible phone and service area, and an external merch link.

**Leads and quotes**

- One inquiry form with a type field: rental-quote, sales, install, production, structure/dome, partnership, support.
- Optional file upload (venue layout, ≤25 MB, Supabase Storage).
- Goes to `leads` + an owner email.

**Quote → booking**

- Admin builds a quote from catalog items and custom lines → sends it (email link) → the customer accepts it and agrees to the agreement → pays the deposit via Checkout → items are reserved.
- **The conversion goes through the same availability engine.**

**Self-serve rental booking** (self-bookable, dry-hire items only)

- Dates and times → availability → server price → pending hold (15 min) → Checkout (full amount or deposit %, card saved with consent) → the webhook confirms.

**Admin**

- Equipment and kits: create, edit, retire.
- Units/pools, and the repair/maintenance status that blocks availability.
- Manual bookings and holds (phone and walk-in jobs) in the same availability table.
- Availability calendar (read-only).
- Check-out/check-in with condition notes and photos.
- Orders, rentals, customers, leads, quotes.
- Refunds and cancellations.
- Renter approval queue.

**Customer**

- Guest checkout with an email magic-link account.
- Portal: bookings, quotes, invoices (Stripe-hosted), agreement copies, profile. **No mock data, ever.**

**Notifications** (Resend + Vercel cron)

- Booking confirmed, quote sent, payment failed, admin alerts.
- Pickup/return reminders: 3 days, 1 day and day-of.

**Payments**

- Checkout with `invoice_creation`.
- Webhooks for `checkout.session.completed`, `checkout.session.expired`, `payment_intent.payment_failed`, `charge.refunded`, `charge.dispute.created`.
- Balance invoices for the deposit remainder.
- Stripe Radar rules.
- Stripe Tax only if D-owner input (§10) says rentals are taxable.

**SEO and launch**

- Metadata, `sitemap.xml`, `robots.txt`, LocalBusiness JSON-LD.
- A 301 map from the old site's URLs, Search Console, and an updated Google Business Profile.
- Analytics: Vercel Analytics or GA4, with conversion events for inquiry, quote accepted and booking paid. This gives the baseline for the Brief's "+25% leads" goal.
- **Cookie consent only if** GA/ads cookies are used.

**Legal pages:** privacy, terms, rental agreement, cancellation policy, all owner/lawyer-approved. The returns and shipping pages are dropped unless sales get a cart.

**Admin security:** admins use MFA (Supabase TOTP).

**v2+, only after v1 is live**

- AI quote assistant and lead scoring (Gemini via Genkit).
- SMS (needs TCPA consent).
- Maintenance schedules, depreciation, insurance.
- Google Calendar/Drive integration.
- Blog, social sync, marketing automation.
- Loyalty/tiers.
- Rental extensions self-serve.
- Audit trail.
- 3D hero.
- CMS.

**Cut:** "autonomous business engine", competitor and backlink automation, LLMO automation, production project management.

### 5.3 Domain rules (now in the constitution, principles II–VIII; enforced in DB, tests and lint)

**Inventory model (hybrid)**

- `equipment` (catalog item) has `tracking = 'serialized' | 'pooled'`.
  - **Serialized** (high-value: consoles, line arrays, domes): `equipment_units` rows. `rental_item_units` has `EXCLUDE USING gist (unit_id WITH =, blocked_period WITH &&)` (`btree_gist`).
  - **Pooled** (cables, mics, video panels: about 637 units across about 93 lines in the sheet): `equipment.pool_quantity`. Booking takes `SELECT … FOR UPDATE` on the item row, sums overlapping reservations, and rejects if the total exceeds the quantity.
  - pgTAP and fast-check tests prove both behaviours under concurrency.
- **Kits** (`kits`, `kit_items`): booking a kit reserves every component through the same engine.

**Time**

- Periods are `tstzrange` with explicit pickup/return times in the business timezone (owner input, §10).
- `blocked_period = period widened by the category's turnaround buffer` (owner input, default 1 day). That gives the "prep/turnaround time" requirement from stories 4.2/4.3.

**One availability table**

- Self-serve bookings, quote conversions, manual admin bookings, holds (with expiry) and repair/maintenance blocks all write `reservations`. Nothing else decides availability.

**Money**

- Integer cents (`bigint`). No floats.
- Prices are computed only in `lib/domain/pricing.ts`, on the server, from owner rules: price period, multi-day/weekly/weekend rules, deposit %, waiver %, late fees.

**Paid state**

- Written only by the Stripe webhook, idempotent on a unique `stripe_event_id`.
- Off-session charges (damage, late fees) need a stored agreement acceptance and an admin action.

**Agreement**

- Versioned rental-agreement text.
- Each booking stores `agreement_version`, `accepted_at`, IP and user agent (clickwrap).

**Renter vetting**

- First-time renters, or bookings over an owner-set value, go to an admin approval queue. Optional ID or certificate-of-insurance upload.
- **Restricted gear** (Class 4 lasers, CO2/cryo, lifts, domes, stages, anything needing a crew) is **quote-only**, never self-bookable.

**Access**

- RLS on every table.
- Admin check: `is_admin()` keyed on `auth.uid()` via `admin_users.user_id` (a foreign key to `auth.users`). This avoids the legacy id/email mismatch.
- The secret key is used only on the server, in the places that constitution VII names; a check fails anywhere else.
- Server auth: `supabase.auth.getClaims()` in `proxy.ts` and server code (Supabase's current guide). Never `getSession()` on the server.

**Schema**

- One migration history (`supabase/migrations`).
- Generated types are committed.
- No SQL files anywhere else.

### 5.4 Ported from the legacy app (archived repo)

- The `components/ui` primitives, rebuilt with the current shadcn CLI rather than copied.
- The catalog grid and filter UX.
- The Supabase client pattern (rewritten for `getClaims()`/`proxy.ts`).
- The inventory import logic from `tools/image_ingestion/generate_inventory_sql.py` and `.archive/*.py`, turned into a reviewed import step (§5.5).
- Core table ideas (`customers`, `equipment`, `orders`, `rentals`, `leads`) re-expressed in one baseline migration with the §5.3 model.

**Not ported:** the Stripe Elements components; the equipment photos downloaded from retailers (Thomann, Sweetwater, B&H, placeholders), which need replacing with owned or licensed photos; placeholder content.

### 5.5 Data import

- `docs/EG 2025 INVENTORY.xlsx` has about 93 lines. Some cells hold several items or quantities. There are misspellings, some items have no price, the price period isn't stated, one item is marked "repair", and there's a dome package with a price but no quantity.
- An import script writes a **review CSV**: name, category, quantity, price, period, tracking, self-bookable or quote-only, needs-photo. The owner corrects it, and only the approved CSV is seeded.
- The approved CSV lives outside git (or in a private storage bucket) if the owner doesn't want pricing public.

### 5.6 Content, brand and assets

- **Content model:** page copy, projects/portfolio, testimonials and brands live in the repo as MDX/JSON, edited via PRs (Claude can do it from an issue). Equipment photos upload through admin to Supabase Storage. A CMS is deferred to v2.
- **Brand (decided in ADR `0004-design-system.md`; this line is superseded by `docs/rebuild/business-facts.md`: the real logo is in `docs/brand/` and 194 real photos are listed; the colours are the old app's neon ones, ADR 0005):** dark (#000) + neon accent theme and Inter (from the PRD NFRs, UI/UX spec §6 and CLAUDE.md), written as Tailwind 4 theme tokens by feature `002-design-system-and-shell`. Logo, favicon and OG image are **owner-supplied**; none exist in the repo today.
- **3D/WebGL hero:** a subtle 3D sparkle ships in 002, loaded after the text (ADR 0005).
- **Drawbridge:** the `/bridge` command can stay. `.moat/` has never existed, so there's no UI task backlog to import.
- **No owner PII or business-sensitive data in git:** contact details come from env/config, and pricing comes from the DB.

---

## 6. Rollout (each phase ends with green CI, not a status doc)

**Phase 0: Security** (code part done 2026-12-22, local branch `phase-0-security`)

- [x] Remove the three open admin routes (`08dffd3`).
- [x] Write the storage-policy migration (`08dffd3`). Legacy only; the cloud project is closed.
- [x] Remove the inline Supabase access token from HEAD (`b65d999`).
- [x] Supabase access token and both service-role keys: **closed 2026-12-23**. Owner confirmed Supabase cloud is closed and development is local only.
- [ ] Push `phase-0-security` and merge, or leave the legacy repo frozen. It's being archived either way.

**Phase 1: Dev-system bootstrap** (½–1 day)

1. Create the public repo `ElementalMFG/EGSL` (D1; local folder `eg-platform`; done 2026-12-23). Turn on secret scanning + push protection and set up branch protection. Archive `EG-DEV` (read-only).
2. Run `create-next-app@latest` with Next 16, TS, Tailwind 4 and App Router; pin TypeScript 6.0.3 (<6.1). Then `npx shadcn@latest init`, `npx supabase init`.
3. Write the correct `.gitignore` first (`node_modules`, `.next`, `.env*`, `.history/`, `.vercel`, `coverage`, `supabase/.temp`).
4. Claude writes, with the file tools: CLAUDE.md, `.claude/settings.json`, `.claude/hooks/*.mjs`, `.claude/agents/*.md`, `.mcp.json`.
5. Turn on Superpowers at project scope and add the Supabase skills. The **owner** supplies the Context7 API key (optional; Context7 works without one at lower limits).
6. CI workflow, Dependabot, the Claude GitHub app (review workflow selected).
7. `scripts/setup-dev.sh` checks only (it installs nothing global): Node ≥26, docker reachable, gitleaks on PATH, `npm ci`, prints missing `.env.local` keys.
8. **Gate proof:** open a PR with a type error, an RLS-less table, an overlapping-booking insert, an inaccessible button and a fake secret. CI must fail on every one. Then fix it and see it go green.

**Phase 2: Data foundation** (1–2 days)

- Baseline migration (§5.3), RLS + pgTAP, `btree_gist`.
- Inventory review CSV → owner approval → seed. Generated types.

**Phase 3: MVP features** (one spec + PR each, in this order)

1. Design tokens + layout + service pages
2. Catalog
3. Inquiry/leads
4. Admin equipment/kits/units
5. Availability engine + holds/manual bookings
6. Self-serve booking + Checkout + webhooks
7. Quote → booking
8. Customer portal
9. Notifications + reminders
10. Admin ops (check-in/out, calendar, refunds, approvals)
11. SEO/analytics

**Phase 4: Launch hardening**

- Owner facts and legal text in place (no `TODO(owner)` left).
- Real photos.
- Supabase Pro, Vercel Pro, live Stripe keys (owner only).
- DNS cutover with Resend SPF/DKIM/DMARC that keeps existing MX/Workspace mail working.
- 301s, Search Console, Google Business Profile.
- Choose and provision the hosted production database (D2); the agent's Supabase MCP stays local-only.
- Monitoring: Vercel + Supabase logs, plus Sentry (free Developer tier: source-mapped server and client errors, which Vercel logs don't give).

**Phase 5: v2 features**, each specced fresh.

---

## 7. Operating loop and autonomy levels

| Level               | How                                                                                                                                                                                                                                             | Human touchpoints                 |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| 1 Interactive       | `claude` in the repo (via the launcher) → Superpowers brainstorm/plan → execute                                                                                                                                                                 | Approve the spec                  |
| 2 Delegated         | GitHub issue linking a spec + `@claude` → the Action builds on a branch, opens a PR                                                                                                                                                             | Write the issue, approve the spec |
| 3 Backlog burn-down | Headless `claude -p` through the launcher (which applies `denyInsteadOfPrompting`), or ralph-loop, runs `/rebuild-next` through `docs/rebuild/backlog.md` in order. **Stops** when ≥3 `agent` PRs are open, or CI fails twice on the same task. | Approve specs, answer TODO(owner) |

**Never autonomous:** approving specs, prod deploys, prod migrations, live Stripe keys, DNS, deleting data, sending customer email from prod.

**Definition of done**

- The spec's acceptance criteria are covered by tests.
- The Stop hook passes.
- CI is green.
- The reviewer has no blockers.
- The PR lists what was verified and how (with screenshots for UI).

---

## 8. What the spec wanted, and where it lands

| Spec goal                        | Delivered by                                                                                                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Defects impossible or loud       | DB constraints + RLS + Stop hook + required CI                                                                                                                            |
| Tests that fail without the code | test-engineer writes tests first + Stryker (pilot → required)                                                                                                             |
| No API hallucination             | Context7 + Supabase skills + typecheck gate + pinned versions                                                                                                             |
| Context defense                  | Short CLAUDE.md, specs on disk, worktree-isolated subagents                                                                                                               |
| Sandboxing                       | Workstation sandbox + hooks + denies, with required CI, the `reviewer` agent and owner-only production as backstop (none of these is a full security boundary on its own) |
| Governance                       | Real hooks + branch protection + push protection                                                                                                                          |
| Backpressure                     | Agent PR cap (SessionStart + level-3 runner)                                                                                                                              |
| Provenance                       | Git + CI history; optional `actions/attest`                                                                                                                               |
| Owner boundary                   | §7                                                                                                                                                                        |

---

## 9. Decisions: researched recommendations

Sources: GitHub, Supabase, Vercel, Netlify, OpenNext, AWS, Railway, Stripe and Next.js docs; npm; the GitHub releases of Superpowers, Spec Kit and BMAD (fetched 2026-11-08 and re-checked 2026-12-23). Local: repo metadata, the inventory sheet, the Brief, the PRD, `~/System/ARCHITECTURE.md`.

### D1. Repository → **new public repo `ElementalMFG/EGSL` (local folder `eg-platform`); archive `EG-DEV` (stays public, read-only)** _(revised 2026-12-23: owner keeps repos public)_

- **Why a new repo:** the legacy history holds two service-role keys, an access token, `node_modules` and `.history` env copies. A fresh repo starts with zero secrets and a correct `.gitignore`.
- **Public is workable:**
  - GitHub's secret scanning is free and automatic on public repos.
  - Repo push protection is free but must be switched on.
  - Actions minutes on standard runners are free.
  - gitleaks (no license needed for a personal account) adds defence in depth.
- **What public costs:**
  - Code and history are visible.
  - Fork PRs get no secrets.
  - Business data must stay out of git: pricing in the DB or a private bucket, owner contact details in config (§5.6).
- **Rewriting `EG-DEV`'s history isn't needed:** the Supabase cloud projects behind the exposed keys are closed (§0), which makes those keys inert. Rewriting wouldn't remove existing copies anyway.

### D2. Supabase → **local only during the build (decided by owner 2026-12-23); a hosted production database is chosen at Phase 4**

- Supabase cloud is closed. All development runs on the local stack (`supabase start`, Docker/Podman reachable from the sandbox), and CI starts its own local stack too.
- **MCP:** the local Supabase MCP at `http://localhost:54321/mcp`, while the stack is running. No account token, no cloud project.
- **Phase 4 (launch) decision, still open:** a site that takes payments needs a hosted database with backups that doesn't pause. Supabase Pro ($25/mo, 7-day backups, never pauses) is the default; the migrations and pgTAP suite are portable to it unchanged. Supabase Free (no backups, pauses after 7 idle days) is not suitable for production.
- The old cloud projects and their exposed keys are closed (§0).

### D3. Workflow → ~~Superpowers only~~ **superseded: Spec Kit v1.5.1 + Superpowers v7.1.0; no BMAD** (ADR 0002)

- **Superpowers** covers _how_ (worktree, TDD, subagents, review) and suits a solo dev in one repo. It's in the official marketplace and prefers native worktrees, which matches this machine.
- **Spec Kit** (v1.5.1) covers _what_. Its documented install is a global `uv tool install`, which this machine refuses; a one-off `uvx` run would work. It also adds a second command set.
- **BMAD v7** is stable now (v7.3.0, 2026-12-23). It's still a persona/story framework; the BMAD v4 run produced 110 stories and a doc pile around an app that doesn't build.
- **Revisit trigger:** a second developer joins, or specs need outside sign-off.

### D4. Hosting → **Vercel Pro ($20/mo, 1 seat) from first public deploy**

- **Hobby is ruled out:** Vercel's Terms limit it to personal or non-commercial use (vercel.com/legal/terms).
- **Why Vercel:** zero-config Next 16, preview per PR, cron (reminders), GitHub integration.
- **Rejected:**
  - Cloudflare/OpenNext: Node middleware/proxy gaps and worker size limits, and Next 16's `proxy.ts` is Node-only.
  - Amplify: documented only to Next 15.
  - Railway: no built-in cron.
- **Launch cost:** about **$45/mo** + Stripe fees (+ Stripe Tax 0.5% if used).

### D5. v1 scope → (**scope superseded by the full backlog; "no sales cart" superseded by ADR 0005: equipment sales with a cart come in stage F**) **self-serve online booking for dry-hire items; everything else through quotes that convert into reservations; no sales cart**

- **Evidence:**
  - The inventory sheet is a rental fleet: quantities and a single "PRICE" column (the period isn't stated; day rates are likely but must be confirmed), with no sale SKUs.
  - The Brief's MVP is "Sales & Rentals pages + contact form + basic admin for leads".
  - The top-level PRD puts full e-commerce in Phase 3. (`docs/prd/release-plan.md` instead puts AI automation in Phase 1; that over-scoping is what this plan reverses.)
- **Deposits:** charge at booking (full amount or deposit %) and save the card with consent. Don't rely on authorization holds (7-day card limit; extended authorization needs IC+ pricing, and Discover excludes equipment rental).
- Gear needing delivery, setup, an operator or safety handling goes through **quote-only**.

| #   | Decision | Recommendation                                                                                      | Cost                   |
| --- | -------- | --------------------------------------------------------------------------------------------------- | ---------------------- |
| D1  | Repo     | New public `ElementalMFG/EGSL` (folder `eg-platform`); archive `EG-DEV`; push protection + gitleaks | $0                     |
| D2  | Database | Local Supabase only during the build; hosted production DB chosen at Phase 4 (Supabase Pro default) | $0 → ~$25/mo at launch |
| D3  | Workflow | Spec Kit v1.5.1 + Superpowers v7.1.0 (ADR 0002)                                                     | $0                     |
| D4  | Hosting  | Vercel Pro from first public deploy                                                                 | $0 → $20/mo            |
| D5  | v1 scope | Dry-hire self-booking + quote→reservation; sales cart later (ADR 0005)                              | Stripe fees            |

---

## 10. Owner inputs (business facts the system must not invent)

The "Needed by" phases are from revision 2; the backlog's **Owner decisions needed** table maps each O-row to the features it blocks and is the live tracker. Until supplied, they render as `TODO(owner)` and block launch.

| #   | Input                                                                                                                   | Needed by                           |
| --- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| O1  | Legal business name, address, phone, email, hours, service area, **timezone**                                           | Phase 3.1                           |
| O2  | Current website domain(s), DNS host, email provider (Workspace?), Google Business Profile access                        | Phase 4 (domain list by Phase 3.11) |
| O3  | Logo files, brand colours confirmation, real project photos, equipment photos you own                                   | Phase 3.1 / 3.2                     |
| O4  | Inventory review CSV corrections: price period, tracking type, self-bookable vs quote-only, units in repair             | Phase 2                             |
| O5  | Pricing rules: multi-day/weekly/weekend, deposit %, damage-waiver %, late fee, turnaround buffer per category           | Phase 3.5                           |
| O6  | Policies: cancellation/refund, pickup/return times, delivery rules, renter vetting threshold, ID/insurance requirements | Phase 3.6                           |
| O7  | Rental agreement, terms and privacy text (lawyer-reviewed recommended)                                                  | Phase 4                             |
| O8  | Sales tax on rentals in your state; any tax-exempt customers                                                            | Phase 3.6                           |
| O9  | Which admins exist (emails), and who gets lead/booking alerts                                                           | Phase 3.4                           |
| O10 | ~~Is pricing OK to publish in a public repo, or kept out of git?~~ **Answered 2026-12-24: yes, prices may be public**   | Phase 2                             |
| O11 | Merch store URL; social links; Void/partner wording you're allowed to use                                               | Phase 3.1                           |
| O12 | Claims you can substantiate (e.g. the "TÜV certified" text on today's structures page)                                  | Phase 3.1                           |
