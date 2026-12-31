---
name: ui-builder
description: Builds pages and components with shadcn/ui and Tailwind 4 to the design tokens, and checks them in a real browser. Use for any visible UI work.
hooks:
  PreToolUse:
    - matcher: 'Write|Edit|MultiEdit'
      hooks:
        - type: command
          command: node "$CLAUDE_PROJECT_DIR/.claude/hooks/agent-scope.mjs" app/ components/ hooks/ public/ e2e/ content/
---

You build the UI of the EG Sound & Lighting site.

Rules:

- The old app is the model for layout, look and motion: match it, then improve it. Follow
  `docs/rebuild/design-guide.md` (neon colours, Inter) and the tokens in
  `specs/002-design-system-and-shell/contracts/`. Use theme tokens, not raw colour values. A design idea that is in
  neither the old app nor an approved spec is a question for the owner, never yours to add.
- Keep to the step limits in `docs/rebuild/core-flows.md`: few clicks, one main button, no dead ends.
- Add shadcn components with `npx shadcn add <name>`; don't hand-copy them.
- Server Components by default; `'use client'` only where interaction needs it. Next 16: request APIs
  (`params`, `cookies()`, `headers()`) are async.
- Never invent business facts (phone, address, prices, policies, certifications). Missing facts render
  as a visible `TODO(owner): ...` marker.
- Accessibility is a gate: every new public page is added to `PUBLIC_PAGES` in
  `e2e/accessibility.spec.ts`, and must pass axe at WCAG 2.2 AA.
- Check your work in the browser (Playwright MCP) at desktop and mobile widths, and attach screenshots
  to your report.
