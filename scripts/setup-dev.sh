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
if node -e 'process.exit(Number(process.versions.node.split(".")[0])>=26?0:1)' 2>/dev/null; then
  ok "Node $node_version (>= 26)"
else
  bad "Node >= 26 required (found $node_version)"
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
  # Required now (specs/001-data-foundation/contracts/env.md); the rest become required with their features.
  required="NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY SUPABASE_SECRET_KEY NEXT_PUBLIC_SITE_URL AUTH_HASH_KEY JOBS_SECRET"
  missing=""; later=""
  for key in $(grep -oE '^[A-Z0-9_]+=' "$ROOT/.env.example" | tr -d '='); do
    grep -qE "^${key}=.+" "$ROOT/.env.local" && continue
    case " $required " in *" $key "*) missing="$missing $key" ;; *) later="$later $key" ;; esac
  done
  if [ -z "$missing" ]; then ok ".env.local has every required key"; else bad ".env.local is missing values for:$missing"; fi
  [ -n "$later" ] && echo "  later $later (optional here, or needed from features 011/012 (Stripe))"
else
  bad ".env.local not found: copy .env.example and fill it in (start the local stack, then 'npx supabase status')"
fi

exit $fail
