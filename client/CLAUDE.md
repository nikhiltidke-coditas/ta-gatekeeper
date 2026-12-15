# client/ — Web module

React 19 + Vite 8, react-router 7, qrcode.react. Vite proxies `/api` → `:4000`. Contract: `../docs/SPEC.md`.

## Shared shell (lead-owned, feature agents only import)
| File | Use |
|---|---|
| `src/api.js` | `api(path, {method, body})`, `tokenUrl(path)` for img/EventSource/downloads, `fmtTime`, `fmtDateTime`, `todayStr`, `homeFor(role)` |
| `src/auth.jsx` | `AuthProvider`, `useAuth()` → `{user, login, logout, hasRole}` |
| `src/useEvents.js` | `useEvents((type, data) => …)` for `notification` / `visit` / `candidate` |
| `src/idValidation.js` | `validateId`, `ID_TYPES`, `maskId`. Mirror of the server copy |
| `src/components/` | `Layout`, `NotificationBell`, `Countdown`, `ExtendDialog`, `StatusPill` |
| `src/App.jsx` | Routes and role guards |
| `src/styles.css` | Tokens and base classes; feature blocks appended at the end, each between `/* === module === */` markers |

## Feature modules
- `src/pages/security/`: see its `CLAUDE.md`
- `src/pages/ta/` + `src/pages/admin/`: see `pages/ta/CLAUDE.md`

## Rules
- Use the CSS variables only; never hardcode colours (exception: the printed badge).
- Works at 375px width; wrap tables in `.table-wrap`.
- Loading, error and empty states on every fetch; disable buttons while busy.
- Image `src` and download links must use `tokenUrl()`.

## Checks
`npm run build` and `npx oxlint src` must pass.
