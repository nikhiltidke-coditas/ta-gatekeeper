#!/usr/bin/env bash
# End-to-end API flow through the Vite proxy (21 checks). Needs `npm run dev` running.
# Exits non-zero on the first failing step. See docs/testing/e2e-strategy.md.
set -euo pipefail

BASE="${BASE:-http://localhost:5173}/api"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PASS=0

ok()   { PASS=$((PASS + 1)); printf '  \033[32mPASS\033[0m %s\n' "$1"; }
fail() { printf '  \033[31mFAIL\033[0m %s\n       %s\n' "$1" "${2:-}"; exit 1; }
# json <expr> — evaluate a JS expression against stdin JSON bound to `d`
json() { node -e "let s='';process.stdin.on('data',c=>s+=c).on('end',()=>{const d=JSON.parse(s);console.log($1)})"; }
post() { curl -s "$BASE$1" -H "authorization: Bearer $2" -H 'content-type: application/json' -d "$3"; }
get()  { curl -s "$BASE$1" -H "authorization: Bearer $2"; }

curl -sf "$BASE/health" >/dev/null || fail "stack reachable at $BASE" "start it with: npm run dev"

echo "GateKeeper E2E → $BASE"

login() { post /auth/login "" "{\"email\":\"$1\",\"password\":\"password123\"}" | json 'd.token||""'; }
TA=$(login ta@corp.test); SEC=$(login security@corp.test)
[[ -n "$TA" && -n "$SEC" ]] && ok "login ta + security" || fail "login" "seed users missing? run: npm --prefix server run reset"

NOW=$(date -u +%Y-%m-%dT%H:%M:%S.000Z)
CID=$(post /candidates "$TA" "{\"name\":\"E2E Tester $RANDOM\",\"email\":\"e2e@x.com\",\"phone\":\"9999999999\",\"position\":\"QA Lead\",\"interviewer_name\":\"Anita Rao\",\"interviewer_email\":\"anita@corp.test\",\"scheduled_at\":\"$NOW\",\"duration_minutes\":45}" | json 'd.id||""')
[[ -n "$CID" ]] && ok "TA creates candidate (#$CID)" || fail "TA creates candidate"

IMPORT=$(post /candidates/import "$TA" '{"csv":"name,email,phone,position,interviewer_name,interviewer_email,scheduled_at,duration_minutes\nCsv One,c1@x.com,111,SDE,Ravi,r@corp.test,2026-12-08T12:00:00Z,60\nBad Row,,,,,,not-a-date,"}')
[[ $(echo "$IMPORT" | json 'd.created===1 && d.errors.length===1') == true ]] && ok "CSV import: 1 created, 1 line error" || fail "CSV import" "$IMPORT"

VALID=$(post /id/validate "$SEC" '{"idType":"aadhaar","idNumber":"2341 2341 2346"}')
[[ $(echo "$VALID" | json 'd.valid && d.masked==="XXXXXXXX2346"') == true ]] && ok "Aadhaar validation + masking" || fail "Aadhaar validation" "$VALID"
[[ $(post /id/validate "$SEC" '{"idType":"aadhaar","idNumber":"234123412345"}' | json 'd.valid') == false ]] && ok "bad Aadhaar checksum rejected" || fail "bad Aadhaar rejected"

PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
VISIT=$(post /visits/check-in "$SEC" "{\"candidateId\":$CID,\"photo\":\"$PNG\",\"idPhoto\":\"$PNG\",\"idType\":\"aadhaar\",\"idNumber\":\"234123412346\",\"durationMinutes\":45,\"nameMatchConfirmed\":true,\"consent\":true}")
VID=$(echo "$VISIT" | json 'd.id||""'); CODE=$(echo "$VISIT" | json 'd.badge_code||""')
[[ -n "$VID" && -n "$CODE" ]] && ok "check-in → visit #$VID badge $CODE" || fail "check-in" "$VISIT"
[[ $(echo "$VISIT" | json 'd.id_number_masked') == "XXXXXXXX2346" ]] && ok "only masked ID stored" || fail "masked ID" "$VISIT"

DUP=$(post /visits/check-in "$SEC" "{\"candidateId\":$CID,\"photo\":\"$PNG\",\"idPhoto\":\"$PNG\",\"idType\":\"aadhaar\",\"idNumber\":\"234123412346\",\"nameMatchConfirmed\":true,\"consent\":true}")
[[ $(echo "$DUP" | json 'Boolean(d.error)') == true ]] && ok "double check-in refused" || fail "double check-in refused" "$DUP"

PHOTO=$(curl -s -o /dev/null -w '%{http_code} %{content_type}' "$BASE/visits/$VID/photo?token=$TA")
[[ "$PHOTO" == "200 image/"* ]] && ok "photo served with token ($PHOTO)" || fail "photo with token" "$PHOTO"
[[ $(curl -s -o /dev/null -w '%{http_code}' "$BASE/visits/$VID/photo") == 401 ]] && ok "photo blocked without token" || fail "photo blocked without token"

[[ -n $(get "/visits/badge/$CODE" "$SEC" | json 'd.candidate_name||""') ]] && ok "badge lookup by code" || fail "badge lookup"

EXT=$(post "/visits/$VID/extend" "$TA" '{"minutes":30,"reason":"extra round"}')
[[ $(echo "$EXT" | json 'd.extensions_count') == 1 ]] && ok "extend +30 min" || fail "extend" "$EXT"

# Move the visit into the past and wait for the 30s scheduler instead of sleeping for real durations.
(cd "$ROOT/server" && node --disable-warning=ExperimentalWarning -e "
  const { DatabaseSync } = require('node:sqlite')
  new DatabaseSync('data/gatekeeper.db').prepare('UPDATE visits SET expected_out_at = ? WHERE id = ?')
    .run(new Date(Date.now() - 60000).toISOString(), $VID)")
printf '  …    waiting for scheduler (≤35s)\n'
OVERDUE=false
for _ in $(seq 1 35); do
  OVERDUE=$(get /notifications "$TA" | json "d.some(n => n.type === 'overdue' && n.visit_id === $VID)")
  [[ "$OVERDUE" == true ]] && break
  sleep 1
done
[[ "$OVERDUE" == true ]] && ok "scheduler sends overdue alert" || fail "overdue alert within 35s"
[[ $(get /dashboard/stats "$TA" | json 'd.overdue_now >= 1') == true ]] && ok "dashboard counts overdue" || fail "dashboard overdue"

OUT=$(curl -s -X POST "$BASE/visits/$VID/check-out" -H "authorization: Bearer $SEC")
[[ $(echo "$OUT" | json 'd.status') == completed ]] && ok "check-out → completed" || fail "check-out" "$OUT"

TODAY=$(date +%Y-%m-%d)
curl -s "$BASE/reports/visits.csv?from=$TODAY&to=$TODAY&token=$TA" | grep -q "$CODE\|XXXXXXXX2346" && ok "visit in CSV report" || fail "CSV report"

[[ $(curl -s -o /dev/null -w '%{http_code}' "$BASE/candidates" -H "authorization: Bearer $SEC" -H 'content-type: application/json' -d '{}') == 403 ]] \
  && ok "role guard: security cannot create candidates (403)" || fail "role guard"

# --- Hardening (spec 002) ---
[[ $(curl -s "$BASE/health" | json 'typeof d.version === "string" && d.ok') == true ]] && ok "health reports version" || fail "health version"

HDRS=$(curl -sI "$BASE/health")
for h in "x-content-type-options: nosniff" "x-frame-options: DENY" "referrer-policy: no-referrer"; do
  grep -qi "^$h" <<<"$HDRS" || fail "security header: $h" "$HDRS"
done
ok "security headers present"

curl -sI "$BASE/visits/$VID/photo?token=$TA" | grep -qi '^cache-control: no-store' && ok "photos sent with no-store" || fail "photo no-store"

# A throwaway email so the limiter never blocks the seed accounts.
RL_EMAIL="ratelimit-$RANDOM@e2e.test"
for _ in $(seq 1 10); do post /auth/login "" "{\"email\":\"$RL_EMAIL\",\"password\":\"wrong\"}" >/dev/null; done
RL=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/auth/login" -H 'content-type: application/json' -d "{\"email\":\"$RL_EMAIL\",\"password\":\"wrong\"}")
[[ "$RL" == 429 ]] && ok "login rate limit (429 after 10 failures)" || fail "login rate limit" "got $RL"

printf '\n\033[32mAll %d checks passed.\033[0m\n' "$PASS"
