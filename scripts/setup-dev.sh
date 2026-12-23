#!/usr/bin/env bash
# Checks a workstation can develop this project. Installs nothing globally (docs/PLAN.md section 4.0).
# Exit 0: ready. Exit 1: something needs fixing; every problem is listed.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
fail=0
ok() { printf '  ok    %s\n' "$1"; }
bad() { printf '  FAIL  %s\n' "$1"; fail=1; }

echo "Checking development prerequisites for $ROOT"

node_version="$(node -p 'process.versions.node' 2>/dev/null || echo 0)"
if node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=13)?0:1)' 2>/dev/null; then
  ok "Node $node_version (>= 22.13)"
else
  bad "Node >= 22.13 required (found $node_version)"
fi

if command -v gitleaks >/dev/null 2>&1; then ok "gitleaks $(gitleaks version 2>/dev/null)"; else bad "gitleaks not on PATH (the commit hook needs it)"; fi
if command -v gh >/dev/null 2>&1; then ok "GitHub CLI present"; else bad "gh (GitHub CLI) not on PATH"; fi

if docker info >/dev/null 2>&1; then
  # The local Supabase stack needs containers that can start more than one process.
  if docker run --rm docker.io/library/alpine:3 sh -c 'sleep 1 & sleep 1 & wait' >/dev/null 2>&1; then
    ok "container engine reachable and can run multi-process containers"
  else
    bad "containers cannot fork (process limit). Local Supabase will fail; see docs/PLAN.md section 4.0"
  fi
else
  bad "no container engine reachable (needed for 'npx supabase start')"
fi

if [ -d "$ROOT/node_modules" ]; then ok "node_modules present"; else bad "run 'npm ci' first"; fi

if [ -f "$ROOT/.env.local" ]; then
  missing=$(grep -oE '^[A-Z0-9_]+=' "$ROOT/.env.example" | tr -d '=' | while read -r key; do
    grep -qE "^${key}=.+" "$ROOT/.env.local" || echo "$key"
  done)
  if [ -z "$missing" ]; then ok ".env.local has every key in .env.example"; else bad ".env.local is missing values for: $(echo $missing)"; fi
else
  bad ".env.local not found: copy .env.example and fill it in (start the local stack, then 'npx supabase status')"
fi

exit $fail
