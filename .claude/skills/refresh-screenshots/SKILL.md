---
name: refresh-screenshots
description: Regenerates the README screenshots in docs/screenshots (02-security-arrivals … 12-mobile-dark-onsite) by seeding a realistic day on a fresh DB and driving headless Chrome with capture.js over the DevTools port, then reviewing every image. Use when asked to "refresh/update/retake the screenshots", after a visible UI change to a screen shown in README.md, or when a screenshot looks stale or broken.
---

# Refresh README screenshots

Script: [capture.js](capture.js) (seeds 3 visits - comfortable, ending soon, overdue - and a denied
candidate, waits for the scheduler, walks the check-in wizard with a stubbed camera, and saves PNGs to
`docs/screenshots/`). Placeholders only: faces are coloured initials avatars and the ID card is a
canvas "IDENTITY CARD · SAMPLE" with the test Aadhaar `2341 2341 2346`. **Never** use real faces, real
IDs or real names; the README states no real personal data is shown.

## Files (names are stable - README.md links them; don't rename or renumber)
`02-security-arrivals` · `03-checkin-id-validation` · `04-checkin-review` · `05-visitor-badge` ·
`06-security-onsite` · `07-ta-live-board` · `08-notifications` · `09-ta-candidates` · `10-ta-reports` ·
`11-admin-audit` · `12-mobile-dark-onsite` (390px, dark, 2x). A new screen → new next number, add it to
capture.js and the README Screenshots table.

## Steps
1. **puppeteer-core outside the project** (never add it to `server/` or `client/` package.json):
   ```bash
   SHOTS="${TMPDIR:-/tmp}/gk-shots"; npm i --prefix "$SHOTS" --no-save --no-audit --no-fund puppeteer-core
   ```
2. **Fresh DB + app**: stop `npm run dev`, then `npm --prefix server run reset`, then start `npm run dev`
   in the background and wait for `curl -sf localhost:5173/api/health`. The script needs the 6 seeded
   demo candidates in `scheduled` state, so it refuses a used DB.
3. **Chrome headless with a debug port** (`puppeteer.launch` fails in sandboxed environments;
   connecting to a running Chrome works):
   ```bash
   CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"   # Linux: google-chrome or chromium
   "$CHROME" --headless=new --remote-debugging-port=9333 --user-data-dir="$SHOTS/profile" \
     --no-first-run --no-default-browser-check --hide-scrollbars about:blank > "$SHOTS/chrome.log" 2>&1 &
   curl -s localhost:9333/json/version     # must return JSON before continuing
   ```
4. **Run** (takes ~1 min; it waits 32 s for the scheduler's warning/overdue alerts):
   ```bash
   NODE_PATH="$SHOTS/node_modules" node .claude/skills/refresh-screenshots/capture.js
   ```
   Env: `APP` (default `http://localhost:5173`), `CHROME_URL` (default `http://localhost:9333`),
   `DATA_DIR` if the server uses a non-default data dir, `ONLY=07,10` to save only some shots.
5. **Review every image** with the Read tool, one by one. Reject and retake if you see:
   "Loading…", `…` placeholders or empty tables; a sticky header repeated mid-page; a toast or modal
   covering content (except `08`, which is the open bell); wrong role or light/dark mode; a real-looking
   face/ID; horizontal scrollbars; ending-soon/overdue states missing on `06`/`07`.
6. **Retake**: fix the cause in capture.js (longer `wait`, a selector wait), then reset the DB and
   rerun with `ONLY=<numbers>` - the seed flow always runs because later shots depend on it.
7. **Clean up**: kill the Chrome you started (`pkill -f "remote-debugging-port=9333"`), stop the dev
   server if you started it, `rm -rf "$SHOTS"`. `git status docs/screenshots` should show only modified PNGs.

## Lessons baked into capture.js
- `window.scrollTo(0, 0)` before every `fullPage` shot, else the sticky top bar is painted mid-image.
- Wait until data has loaded (no "Loading…", no `.ta-dim`) before capturing; the script warns if it times out.
- `getUserMedia` is stubbed in-page with canvas streams (face for `user`, ID card for `environment`), so no camera or real photo is needed.
- Seed state through the API (check-in, deny) and move times with a direct `UPDATE visits` on the DB, never by sleeping for real durations.

## Checklist
- [ ] puppeteer-core only in the temp dir; no `package.json` changes
- [ ] Fresh DB; Chrome on :9333 with a temp `--user-data-dir`
- [ ] All 11 files regenerated, names unchanged
- [ ] Every image reviewed; bad ones retaken
- [ ] Placeholders only; README Screenshots table still matches

## Verify
```bash
node --check .claude/skills/refresh-screenshots/capture.js
ls -la docs/screenshots/                       # 02…12 with fresh timestamps, no 0-byte files
grep -o 'docs/screenshots/[^)" ]*\.png' README.md | sort -u | while read f; do [ -f "$f" ] || echo "missing $f"; done
```
