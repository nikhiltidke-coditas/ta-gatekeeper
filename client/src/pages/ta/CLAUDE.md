# TA + Admin module — owner: `frontend-developer` (module: ta-admin)

| Route | File | Purpose |
|---|---|---|
| `/ta` | `Dashboard.jsx` | Stats, ending-soon/overdue strip, on-site cards, today's timeline |
| `/ta/candidates` | `Candidates.jsx` (+ `CandidateForm`, `CandidateDetail`, `ImportCsv`) | Schedule management |
| `/ta/reports` | `Reports.jsx` | Date-range visits, summary, CSV export |
| `/admin/users` | `../admin/Users.jsx` | User list and add |
| `/admin/settings` | `../admin/Settings.jsx` | warning_minutes, default_duration, max_extensions |
| `/admin/audit` | `../admin/Audit.jsx` | Audit log with action filter |

Helpers: `helpers.js` (date and duration utils), `ui.jsx` (`Modal`, `Loading`, `Empty`), `useFetch.js` (load + `reload()`).
CSS lives in the `/* === ta/admin === */` block of `styles.css`, with classes prefixed `ta-`.
