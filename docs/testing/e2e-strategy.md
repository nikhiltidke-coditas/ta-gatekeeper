# E2E strategy

## Layers
| Layer | Tool | Gate |
|---|---|---|
| Static | `oxlint` on `client/src` | no errors |
| Build | `vite build` | must succeed |
| API end-to-end | `scripts/e2e.sh` (curl through the Vite proxy) | every step passes |
| Manual UI | browser checklist below | before a demo or release |

## `scripts/e2e.sh` covers (17 checks)
| Area | Checks |
|---|---|
| Auth | TA and security login · security cannot create candidates (403) |
| Candidates | create · CSV import (1 created, 1 line error) |
| ID | valid Aadhaar is accepted and masked · bad checksum is rejected · only the masked number is stored |
| Check-in | visit and badge issued · double check-in refused |
| Photos | served with token (200 image/*) · blocked without token (401) |
| Visit | badge lookup · extend +30 · forced overdue → scheduler alert ≤35s · dashboard counts overdue · check-out |
| Reports | visit appears in the CSV export |

Requires the stack to be running (`npm run dev`) against a fresh DB (`npm --prefix server run reset`, then restart).

## Manual UI checklist
- [ ] Camera capture and retake work on the desk device; the file fallback works when permission is denied
- [ ] Invalid Aadhaar shows ✗ and blocks Next
- [ ] Allow entry stays disabled until all three checkboxes are ticked
- [ ] The badge prints on one page with a scannable QR
- [ ] The TA window gets the arrival toast and browser notification while Security checks someone in
- [ ] Warning and overdue alerts appear (set warning_minutes high in Settings to test quickly)
- [ ] Layout works at 375px width and in dark mode
