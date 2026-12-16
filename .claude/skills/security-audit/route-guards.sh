#!/usr/bin/env bash
# Lists GateKeeper routes that have no requireRole guard, plus anything mounted before requireAuth.
# Usage: bash .claude/skills/security-audit/route-guards.sh   (run from anywhere)
# Every line printed must match a "public" or "any" role in docs/SPEC.md → Endpoints.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$ROOT" || exit 1

echo "== Mounted BEFORE app.use('/api', requireAuth) (public) =="
awk '/app\.use\(.\/api., requireAuth\)/{exit} /app\.(use|get|post|put|patch|delete)\(.\/api/{print FILENAME":"FNR": "$0}' server/src/index.js

echo
echo "== Route handlers without requireRole (auth-only) =="
for f in server/src/routes/*.js; do
  g=$(grep -o "router\.use(requireRole([^)]*))" "$f")
  if [ -n "$g" ]; then
    echo "$f: whole router guarded by $g"
  else
    grep -nHE "router\.(get|post|put|patch|delete|all)\(" "$f" | grep -v requireRole
  fi
done

echo
echo "== Mutations without requireRole (review each against SPEC) =="
for f in server/src/routes/*.js; do
  grep -q "router\.use(requireRole" "$f" && continue
  grep -nHE "router\.(post|put|patch|delete)\(" "$f" | grep -v requireRole
done

echo
echo "== Static file serving / sendFile (photos must never be static) =="
grep -rnE "express\.static|sendFile|res\.download" server/src || echo "(none)"
