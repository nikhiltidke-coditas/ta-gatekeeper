// Shared helpers for TA/admin pages.

// ISO -> "YYYY-MM-DDTHH:mm" in local time (for <input type="datetime-local">)
export function toLocalInput(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

// "YYYY-MM-DDTHH:mm" (local) -> ISO UTC
export function fromLocalInput(v) {
  if (!v) return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

// YYYY-MM-DD local date, offset by days from today
export function dateStrOffset(days) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toLocaleDateString('en-CA')
}

export function visitMinutes(v) {
  if (!v?.check_in_at || !v?.check_out_at) return null
  return Math.max(0, Math.round((new Date(v.check_out_at) - new Date(v.check_in_at)) / 60000))
}

export function fmtMinutes(m) {
  if (m == null || Number.isNaN(m)) return '—'
  const n = Math.round(m)
  if (n < 60) return `${n} min`
  return `${Math.floor(n / 60)}h ${n % 60}m`
}

