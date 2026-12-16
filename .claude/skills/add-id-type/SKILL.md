---
name: add-id-type
description: Adds or changes a government ID type (e.g. ration card, OCI, a new driving licence format) in GateKeeper - edits server/src/idValidation.js and client/src/idValidation.js identically, updates the SPEC ID rules, the README test-ID table and e2e checks, and proves both validators agree with a sync script. Use when asked to "add an ID type", "support a new document at check-in", "change the PAN/Aadhaar/passport rule", or when the two idValidation.js files may have drifted.
---

# Add or change an ID type

Why there are two copies: `.claude/rules/architecture.md` ("Duplication on purpose"). Masking and
storage rules: `docs/adr/0005-masked-id-storage.md`, `.claude/rules/coding-standards.md` (Privacy).
Server copy is authoritative; client copy only gives instant feedback.

## 1. Spec
Add a bullet under **ID validation rules** in `docs/SPEC.md`: `` `value`: regex / checksum, normalisation ``
(what is stripped: spaces, `-`). Values are snake_case and stored in `visits.id_type`, so never rename
an existing value; add a new one instead (renaming needs a `db-migration`).

## 2. Validators - make the same edit in both files
`server/src/idValidation.js` (CommonJS, `module.exports`) and `client/src/idValidation.js` (ESM `export`).
The bodies must stay byte-identical apart from the header comment and `export` / `module.exports`.
1. `ID_TYPES`: add `{ value: 'ration_card', label: 'Ration Card' }` **before** `{ value: 'other', … }`.
   The check-in wizard (`client/src/pages/security/CheckIn.jsx`) renders this list; no UI edit needed.
2. `validateId`: add a `case` before `case 'other'`:
   ```js
   case 'ration_card':
     n = raw.replace(/[\s-]/g, '')
     ok = /^[A-Z]{2}[0-9]{10}$/.test(n)
     if (!ok) message = 'Ration card format: MH1234567890'
     break
   ```
   Normalise `n` before testing; it is what `maskId` masks. The message shows a format example,
   never the user's input. A checksum is a pure helper like `verhoeff()`, copied to both files.
3. Diff the two bodies:
   ```bash
   diff -B <(sed 1d server/src/idValidation.js | sed 's/^export //;/module.exports/d') \
        <(sed 1d client/src/idValidation.js | sed 's/^export //')
   ```
   No output expected.

## 3. Samples
- Add a valid and an invalid row to `SAMPLES` in [scripts/check-id-sync.mjs](scripts/check-id-sync.mjs)
  (the script fails if any `ID_TYPES` value has no valid + invalid sample).
- Add the same pair to the **Test ID numbers** table in `README.md`. Use synthetic numbers only;
  never a real person's ID. For checksum types, generate a number that passes, e.g. with
  `node -e "const {validateId}=require('./server/src/idValidation');console.log(validateId('aadhaar','234123412346'))"`.

## 4. E2E (`scripts/e2e.sh`, owner `test-engineer`)
Next to the existing Aadhaar checks:
```bash
[[ $(post /id/validate "$SEC" '{"idType":"ration_card","idNumber":"MH1234567890"}' | json 'd.valid && d.masked==="XXXXXXXX7890"') == true ]] \
  && ok "ration card valid + masked" || fail "ration card valid"
[[ $(post /id/validate "$SEC" '{"idType":"ration_card","idNumber":"12345"}' | json 'd.valid') == false ]] \
  && ok "bad ration card rejected" || fail "bad ration card rejected"
```

## Checklist
- [ ] SPEC ID rules bullet
- [ ] Same `ID_TYPES` entry and `case` in both `idValidation.js` files; `other` stays last
- [ ] Message shows a format example, not the input; only `masked` leaves `validateId`
- [ ] Valid + invalid sample in `check-id-sync.mjs` and the README table
- [ ] e2e valid + invalid step
- [ ] `privacy-check` skill if the type carries extra personal data (e.g. photo side, address)

## Verify
```bash
node .claude/skills/add-id-type/scripts/check-id-sync.mjs    # "ID validators in sync" + exit 0
npx --prefix client oxlint client/src && npm --prefix client run build
npm --prefix server run reset && bash scripts/e2e.sh          # with npm run dev running
```
In the UI: check-in wizard → ID step shows the new type, the valid sample turns green, the invalid one shows the message.
