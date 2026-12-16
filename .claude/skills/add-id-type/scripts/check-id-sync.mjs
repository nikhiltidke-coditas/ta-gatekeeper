#!/usr/bin/env node
// Asserts server/src/idValidation.js (CommonJS) and client/src/idValidation.js (ESM) behave identically.
// Usage: node .claude/skills/add-id-type/scripts/check-id-sync.mjs   (exit 1 on any mismatch)
// Add a valid + invalid sample for every new ID type to SAMPLES below.
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = process.env.GK_ROOT || resolve(here, '../../../..') // scripts → add-id-type → skills → .claude → repo
const require = createRequire(import.meta.url)
const server = require(resolve(ROOT, 'server/src/idValidation.js'))
const client = await import(pathToFileURL(resolve(ROOT, 'client/src/idValidation.js')).href)

// [idType, idNumber, expectedValid] — expectations come from the README test-ID table and docs/SPEC.md.
const SAMPLES = [
  ['aadhaar', '234123412346', true], ['aadhaar', '2341 2341 2346', true], ['aadhaar', '234123412345', false],
  ['aadhaar', '134123412346', false], ['aadhaar', '23412341234', false],
  ['pan', 'ABCDE1234F', true], ['pan', 'abcde1234f', true], ['pan', 'ABCD1234F', false],
  ['passport', 'A1234567', true], ['passport', '1234567A', false],
  ['voter_id', 'ABC1234567', true], ['voter_id', 'AB1234567', false],
  ['driving_license', 'MH-01-20190012345', true], ['driving_license', 'MH0120190012345', true], ['driving_license', '12345', false],
  ['other', 'ABCD', true], ['other', 'ABC', false],
  ['unknown_type', 'ABCDE1234F', false], ['', '', false], [undefined, undefined, false],
]

let failures = 0
const fail = (msg) => { failures++; console.error(`  FAIL ${msg}`) }

// 1. Same ID_TYPES (values, labels, order).
if (!isDeepStrictEqual(server.ID_TYPES, client.ID_TYPES)) {
  fail(`ID_TYPES differ\n    server: ${JSON.stringify(server.ID_TYPES)}\n    client: ${JSON.stringify(client.ID_TYPES)}`)
}

// 2. Every declared type has a valid and an invalid sample.
for (const { value } of server.ID_TYPES) {
  const rows = SAMPLES.filter(([t]) => t === value)
  if (!rows.some((r) => r[2]) || !rows.some((r) => !r[2])) fail(`no valid+invalid sample for "${value}" in SAMPLES`)
}

// 3. Expected results, and identical {valid, message, masked} on both sides.
const types = [...new Set([...server.ID_TYPES.map((t) => t.value), 'unknown_type'])]
const inputs = [...new Set(SAMPLES.map(([, n]) => n))]
let compared = 0
for (const [type, num, expected] of SAMPLES) {
  const s = server.validateId(type, num)
  if (s.valid !== expected) fail(`${type} "${num}": expected valid=${expected}, server says ${s.valid} (${s.message})`)
}
for (const type of types) {
  for (const num of inputs) { // cross product: every input against every type
    const s = server.validateId(type, num)
    const c = client.validateId(type, num)
    compared++
    if (!isDeepStrictEqual(s, c)) fail(`${type} "${num}": server ${JSON.stringify(s)} vs client ${JSON.stringify(c)}`)
    if (s.valid && s.masked && /[0-9A-Z]{5,}/.test(s.masked.replace(/^X+/, ''))) fail(`${type} "${num}": mask exposes more than 4 chars (${s.masked})`)
  }
}

// 4. Aadhaar checksum fuzz: random 12-digit numbers must agree.
for (let i = 0; i < 2000; i++) {
  const n = String(2 + Math.floor(Math.random() * 8)) + String(Math.floor(Math.random() * 1e11)).padStart(11, '0')
  compared++
  if (server.validateId('aadhaar', n).valid !== client.validateId('aadhaar', n).valid) fail(`aadhaar fuzz "${n}" disagrees`)
}

// 5. maskId agrees.
for (const n of ['1234', '123456789012', 'ABCDE1234F']) {
  if (server.maskId(n) !== client.maskId(n)) fail(`maskId("${n}") differs`)
}

if (failures) {
  console.error(`\nID validators OUT OF SYNC: ${failures} failure(s).`)
  process.exit(1)
}
console.log(`ID validators in sync: ${server.ID_TYPES.length} types, ${SAMPLES.length} samples, ${compared} comparisons.`)
