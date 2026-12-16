---
name: add-page
description: Adds a new GateKeeper screen to the right client module - page file in client/src/pages/{security,ta,admin}, route and Guard in App.jsx, nav entry in components/Layout.jsx, module CSS block, api()/tokenUrl()/useEvents wiring, loading/error/empty states and a 375px check. Use when asked to "add a page", "add a screen", "new view/tab for TA/security/admin", or a SPEC change needs a new UI route.
---

# Add a client page

Rules (read, don't duplicate): `client/CLAUDE.md`, `.claude/rules/coding-standards.md` (Client),
`.claude/rules/architecture.md` (module ownership). Template: [page-template.jsx](page-template.jsx).

## 0. Pick the module
| Who uses it | Folder | Owner | CSS block in `client/src/styles.css` | Guide |
|---|---|---|---|---|
| Security desk | `client/src/pages/security/` | `frontend-developer` (security) | `/* === security === */`, `sec-` classes | `pages/security/CLAUDE.md` |
| TA | `client/src/pages/ta/` | `frontend-developer` (ta-admin) | `/* === ta/admin === */`, `ta-` classes | `pages/ta/CLAUDE.md` |
| Admin | `client/src/pages/admin/` | `frontend-developer` (ta-admin) | `/* === ta/admin === */`, `ta-` classes | `pages/ta/CLAUDE.md` |

The data must already exist in `docs/SPEC.md`. If not, run `add-endpoint` (or `/plan`) first.

## 1. Shared shell - lead / main session only, BEFORE module agents start
`client/src/App.jsx` and `client/src/components/Layout.jsx` are lead-owned shared files. The lead
makes these edits (with a stub page so the build passes), then launches the module agent.
- **Route** in `App.jsx`, inside the `<Route element={<Guard><Layout /></Guard>}>` block:
  ```jsx
  import Visitors from './pages/ta/Visitors.jsx'
  <Route path="/ta/visitors" element={<Guard roles={['ta']}><Visitors /></Guard>} />
  ```
  `roles={[]}` = admin only (`hasRole` lets admin through everywhere). Pages rendered without the
  top bar (like `/badge/:visitId`) go outside the Layout block.
- **Nav** in `Layout.jsx`: add `{ to: '/ta/visitors', label: 'Visitors', roles: ['ta'] }` to `NAV`, grouped with its module.
- Guard roles must match the SPEC roles of the endpoints the page calls; the server is the real check.
- Update the route table in the module `CLAUDE.md` (`pages/security/CLAUDE.md` or `pages/ta/CLAUDE.md`).

## 2. Page file (module agent)
Copy [page-template.jsx](page-template.jsx) to `client/src/pages/<module>/<Name>.jsx`. One page per file.
- Data: `api(path, { method, body })` from `../../api.js`. TA/admin pages reuse `useFetch(url)` →
  `{ data, error, loading, reload }` and `Loading` / `Empty` / `Modal` from `./ui.jsx`
  (admin: `../ta/ui.jsx`). Security pages keep local `useState` + `useEffect` (see `Arrivals.jsx`).
- Live data: `useEvents((type, data) => …)` from `../../useEvents.js`; react to `visit`,
  `candidate`, `notification` by calling `reload()` or patching state. No polling.
- Images, downloads, CSV links: `tokenUrl('/api/...')`. Never a bare `/api/...` in `src`/`href`.
- Times: `fmtTime` / `fmtDateTime` / `todayStr` from `api.js`. Status: `components/StatusPill.jsx`.
- Every fetch has loading, error (`<div className="error">`) and empty states. Disable buttons
  while busy (`disabled={busy}`) and show the server's `err.message`.
- Show masked IDs only (`id_number_masked`); never render or keep a full ID number in state after submit.

## 3. CSS
Append to the module block only, before its `/* === end … === */` marker. Use `var(--…)` tokens
from `:root` (they cover light and dark); no hex colours. Tables go in `.table-wrap`.

## Checklist
- [ ] Module chosen; file in that module's folder only
- [ ] Lead added route + `Guard roles` in `App.jsx` and `NAV` entry in `Layout.jsx`
- [ ] `api()` / `tokenUrl()` / `useEvents` used; no polling, no raw image URLs
- [ ] Loading, error, empty states; buttons disabled while busy
- [ ] CSS only in the module block, prefixed, tokens only
- [ ] Module `CLAUDE.md` route table and `TASKS.md` updated

## Verify
```bash
npx --prefix client oxlint client/src     # no errors
npm --prefix client run build             # passes
```
Then in the browser (`npm run dev`, http://localhost:5173), logged in as each role:
- the allowed role sees the nav entry and page; another role is redirected to its home;
- DevTools device toolbar at **375px**: no horizontal page scroll, tables scroll inside `.table-wrap`;
- dark mode (`prefers-color-scheme: dark`) is readable; an SSE event updates the page without reload;
- empty DB (`npm --prefix server run reset`) shows the empty state, a stopped server shows the error state.
