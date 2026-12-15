# Security desk module — owner: `frontend-developer` (module: security)

| Route | File | Purpose |
|---|---|---|
| `/security` | `Arrivals.jsx` | Today's list, search/filter, deny/no-show, badge-code quick checkout |
| `/security/check-in/:candidateId` | `CheckIn.jsx` | 4-step wizard: details → face → ID → review |
| `/security/on-site` | `OnSite.jsx` | Active visits, extend, check out, evacuation roster |
| `/badge/:visitId` | `Badge.jsx` | Printable pass with QR (rendered outside Layout) |
| — | `Camera.jsx` | `getUserMedia` capture → JPEG data URL; file input fallback |
| — | `ReasonDialog.jsx` | Shared reason/confirm modal |

Invariants:
- Allow entry needs **both** photos, a server-validated ID, both match checkboxes and consent.
- Stop camera tracks on capture, on step change and on unmount.
- CSS lives in the `/* === security === */` block of `styles.css`.
