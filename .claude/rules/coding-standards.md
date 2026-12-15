# Coding standards

## General
- Match the surrounding code: naming, comment density, idioms. Comments explain *why*, not what.
- No new dependency without an ADR (`docs/adr/template.md`). No native npm modules.
- Timestamps are stored and sent as ISO-8601 UTC; format to local time only in the UI (`fmtTime`, `fmtDateTime`).

## Server (`server/`)
- CommonJS, Express 5, `node:sqlite` with prepared statements only (never string-built SQL).
- Errors: throw `HttpError(status, message)` → `{error}`. 400 validation, 403 role, 404 missing, 409 invalid state transition.
- Mutation order: validate → write → `audit()` → `notify()` (if user-facing) → `emitVisit`/`emitCandidate`.
- Serialize responses through `serializers.js` so shapes always match SPEC.

## Client (`client/`)
- React 19 function components and hooks; one page per file; module helpers live in their module folder.
- Data: `api()`; images and downloads use `tokenUrl()`; live data uses `useEvents`.
- Styling: CSS variables from `:root` only (light and dark); module CSS goes in its marked block at the end of `styles.css`.
- Every fetch has loading, error and empty states; buttons are disabled while busy.
- Must work at 375px width with no horizontal page scroll.

## Privacy
- Never store, log or return a full government ID number; use `maskId`.
- Photos are never served statically.
