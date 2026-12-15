// Server-side ID validation (mirrored in client/src/idValidation.js) — keep in sync.
const d = [
  [0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],
  [5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0],
]
const p = [
  [0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],
  [9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8],
]
function verhoeff(num) {
  let c = 0
  const digits = num.split('').reverse().map(Number)
  for (let i = 0; i < digits.length; i++) c = d[c][p[i % 8][digits[i]]]
  return c === 0
}

const ID_TYPES = [
  { value: 'aadhaar', label: 'Aadhaar' },
  { value: 'pan', label: 'PAN Card' },
  { value: 'passport', label: 'Passport' },
  { value: 'driving_license', label: 'Driving Licence' },
  { value: 'voter_id', label: 'Voter ID' },
  { value: 'other', label: 'Other' },
]

function maskId(n) {
  return n.length <= 4 ? n : 'X'.repeat(n.length - 4) + n.slice(-4)
}

function validateId(idType, idNumber) {
  const raw = String(idNumber || '').toUpperCase().trim()
  let n = raw
  let ok = false
  let message = 'Valid'
  switch (idType) {
    case 'aadhaar':
      n = raw.replace(/\s/g, '')
      ok = /^[2-9][0-9]{11}$/.test(n) && verhoeff(n)
      if (!ok) message = 'Aadhaar must be 12 digits, not start with 0/1, and pass checksum'
      break
    case 'pan':
      ok = /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(n)
      if (!ok) message = 'PAN format: ABCDE1234F'
      break
    case 'passport':
      ok = /^[A-Z][0-9]{7}$/.test(n)
      if (!ok) message = 'Passport format: A1234567'
      break
    case 'driving_license':
      n = raw.replace(/-/g, '')
      ok = /^[A-Z]{2}[0-9]{2}[0-9A-Z ]{9,13}$/.test(n)
      if (!ok) message = 'Driving licence format: MH0120190012345'
      break
    case 'voter_id':
      ok = /^[A-Z]{3}[0-9]{7}$/.test(n)
      if (!ok) message = 'Voter ID format: ABC1234567'
      break
    case 'other':
      ok = n.length >= 4
      if (!ok) message = 'Enter at least 4 characters'
      break
    default:
      message = 'Select an ID type'
  }
  return { valid: ok, message, masked: ok ? maskId(n.replace(/\s/g, '')) : null }
}

module.exports = { ID_TYPES, maskId, validateId, verhoeff }
