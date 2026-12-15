const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { UPLOAD_DIR } = require('./db')
const { HttpError } = require('./services')

// Local-time day bounds for YYYY-MM-DD → [startIso, endIso)
function dayBounds(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''))
  if (!m) throw new HttpError(400, 'Date must be YYYY-MM-DD')
  const start = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const end = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1)
  return [start.toISOString(), end.toISOString()]
}

function todayStr(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function parseDateIso(v) {
  if (v === undefined || v === null || v === '') return null
  const d = new Date(String(v).trim())
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString()
}

const MAX_IMAGE_BYTES = 7 * 1024 * 1024

// Decode a data URL (jpeg/png) and write it to uploads. Returns the stored filename.
function saveDataUrlImage(dataUrl, label) {
  if (typeof dataUrl !== 'string' || !dataUrl) throw new HttpError(400, `${label} is required`)
  const m = /^data:image\/(jpeg|jpg|png);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl)
  if (!m) throw new HttpError(400, `${label} must be a JPEG or PNG data URL`)
  const buf = Buffer.from(m[2], 'base64')
  if (buf.length < 8) throw new HttpError(400, `${label} is empty or corrupt`)
  if (buf.length > MAX_IMAGE_BYTES) throw new HttpError(413, `${label} is too large`)
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8
  if (!isPng && !isJpeg) throw new HttpError(400, `${label} is not a valid JPEG/PNG image`)
  const file = `${crypto.randomBytes(16).toString('hex')}.${isPng ? 'png' : 'jpg'}`
  fs.writeFileSync(path.join(UPLOAD_DIR, file), buf)
  return file
}

function removeUpload(file) {
  if (!file) return
  try { fs.unlinkSync(path.join(UPLOAD_DIR, path.basename(file))) } catch { /* ignore */ }
}

// Minimal RFC4180-ish CSV parser. Returns array of {line, fields}.
function parseCsv(text) {
  const rows = []
  let field = ''
  let fields = []
  let inQuotes = false
  let line = 1
  let rowLine = 1
  const s = String(text || '').replace(/^﻿/, '')
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i++ } else inQuotes = false
      } else {
        if (ch === '\n') line++
        field += ch
      }
      continue
    }
    if (ch === '"') inQuotes = true
    else if (ch === ',') { fields.push(field); field = '' }
    else if (ch === '\r') { /* skip */ }
    else if (ch === '\n') {
      fields.push(field)
      rows.push({ line: rowLine, fields })
      fields = []; field = ''
      line++; rowLine = line
    } else field += ch
  }
  if (field !== '' || fields.length) {
    fields.push(field)
    rows.push({ line: rowLine, fields })
  }
  return rows.filter((r) => r.fields.some((f) => f.trim() !== ''))
}

function csvEscape(v) {
  if (v === null || v === undefined) return ''
  const s = String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const BADGE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
function randomBadge() {
  const bytes = crypto.randomBytes(8)
  let out = ''
  for (let i = 0; i < 8; i++) out += BADGE_CHARS[bytes[i] % BADGE_CHARS.length]
  return out
}

function toInt(v) {
  if (v === undefined || v === null || v === '') return null
  const n = Number(v)
  return Number.isInteger(n) ? n : NaN
}

module.exports = { dayBounds, todayStr, parseDateIso, saveDataUrlImage, removeUpload, parseCsv, csvEscape, randomBadge, toInt }
