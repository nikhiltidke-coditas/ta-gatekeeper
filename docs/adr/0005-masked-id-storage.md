# 0005 — Store only masked ID numbers
**Status:** accepted · **Date:** 2026-12-08
**Context:** Aadhaar and other government ID numbers are sensitive personal data (DPDP Act).
**Decision:** Validate the full number in memory (format plus Verhoeff checksum for Aadhaar), then store only `XXXX…1234`. The ID photo is kept for manual audit and served only to authenticated users.
**Consequences:** The full number cannot be recovered or searched. A retention and purge policy for photos is still pending (Phase 2).
