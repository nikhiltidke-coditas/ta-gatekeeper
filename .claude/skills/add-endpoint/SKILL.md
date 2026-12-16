---
name: add-endpoint
description: Adds a new GateKeeper API endpoint end to end - SPEC.md contract row, Express router in server/src/routes with role guard and HttpError, serializer, audit/notify/SSE side effects, mounting in index.js, and happy + negative steps in scripts/e2e.sh. Use when asked to "add an endpoint", "add an API route", "expose X over the API", or a new /api/... path is needed.
---

# Add an API endpoint

Rules this skill follows (do not restate them, read them): `.claude/rules/architecture.md`,
`.claude/rules/coding-standards.md`, `.claude/rules/testing.md`, `server/CLAUDE.md`.
Template: [route-template.js](route-template.js).

## 1. Contract first
- Add a row to the **Endpoints** table in `docs/SPEC.md`: `| METHOD | /api/... | roles | body/query → response |`.
  Roles are the real `requireRole` list plus `admin` (admin always passes).
- New response fields go under **Object shapes**; new notification types go in the
  `notifications.type` comment under **Data model**.
- If the feature has a spec folder (`specs/<NNN-feature>/design.md`, see `specs/README.md` /
  `docs/SDD.md`), list the endpoint under `## 2. Contract changes` and its guards under `## 6. Security and privacy`.
- `docs/SPEC.md` is lead-owned: when working as `backend-developer`, propose the diff instead of editing.
- A schema change? Run the `db-migration` skill first.

## 2. Route (`server/src/routes/<resource>.js`)
- Extend the existing router for the resource (e.g. `routes/visits.js`); create a new file only
  for a new resource. Copy [route-template.js](route-template.js) for the shape.
- Auth: everything under `/api` already passes `requireAuth` (`server/src/index.js`). Add
  `requireRole('ta')` etc. on **every mutation** and on any read that is not "any" in SPEC.
- Validate input first and throw `new HttpError(400|403|404|409, msg)` (from `../services`).
  Use `toInt` from `../utils` for numbers; return 409 for an invalid status transition.
- SQL: `db.prepare('... ?').get/all/run(...)` only. Build dynamic WHERE clauses as arrays of
  `'col = ?'` plus a params array (see `GET /` in `routes/visits.js`). Never interpolate input.
- Multi-statement writes: `db.exec('BEGIN')` … `COMMIT`, `ROLLBACK` in catch (see `POST /check-in`).
- Order for mutations: validate → write → `audit(req.user.id, 'action_name', 'entity', id, details)`
  → `notify(type, message, { visitId, candidateId })` if user-facing → `emitVisit(id)` /
  `emitCandidate(id)` → respond with the serialized object.
- `details` in `audit()` holds masked values only (`id_number_masked`), never a full ID, photo or data URL.

## 3. Serializer (`server/src/serializers.js`)
- Return objects through `serializeVisit` / `serializeCandidate` / `serializeNotification`
  (or `getVisit(id)` / `getCandidate(id)`). A new resource gets a `serializeX(row)` that lists
  fields explicitly (no `...row`, so `password_hash`, `photo_file` etc. never leak) and is exported.
- Image/file bytes go through an authenticated route like `sendImage()` in `routes/visits.js`, never `express.static`.

## 4. Mount (`server/src/index.js`)
- New router: `app.use('/api/<resource>', require('./routes/<resource>'))` **below**
  `app.use('/api', requireAuth)` and **above** the `/api` 404 handler. Public routes are the
  exception and need an explicit reason in SPEC.
- Route order inside a router: literal paths (`/active`, `/badge/:code`) before `/:id`.

## 5. E2E (`scripts/e2e.sh`)
Add steps before the final summary line using the existing helpers `post`, `get`, `json`, `ok`, `fail`:
```bash
R=$(post "/visits/$VID/thing" "$TA" '{"x":1}')
[[ $(echo "$R" | json 'd.status') == active ]] && ok "thing works" || fail "thing" "$R"
[[ $(curl -s -o /dev/null -w '%{http_code}' "$BASE/visits/$VID/thing" -H "authorization: Bearer $SEC" \
   -H 'content-type: application/json' -d '{}') == 403 ]] && ok "role guard: thing (403)" || fail "thing role guard"
```
One happy path plus at least one negative (400 validation or 403 wrong role). Add the step to
`docs/testing/e2e-strategy.md`. The test file is owned by `test-engineer`; hand it over if you are another agent.

## Checklist
- [ ] SPEC row (+ `specs/<feature>/design.md` if present)
- [ ] `requireRole` on mutation, `HttpError` for every failure path, prepared statements only
- [ ] Response goes through a serializer; no full ID / file path / hash in output
- [ ] `audit()` → `notify()` (if user-facing) → `emitVisit`/`emitCandidate`
- [ ] Mounted under `requireAuth` in `server/src/index.js`
- [ ] e2e happy + negative step; `TASKS.md` updated
- [ ] Touches personal data? Run the `privacy-check` skill

## Verify
```bash
npm --prefix server run reset && npm run dev     # in background
curl -s localhost:5173/api/<path> -H "authorization: Bearer $TOKEN"   # happy, 400, 403, 404
bash scripts/e2e.sh                               # all checks PASS
grep -n "router\.\(post\|put\|patch\|delete\)" server/src/routes/<resource>.js | grep -v requireRole   # must be empty
```
