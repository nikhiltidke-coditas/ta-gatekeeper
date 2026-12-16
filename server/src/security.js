// Security headers and login brute-force limiting, implemented in-house (no helmet / rate-limit deps).
const config = require('./config')

function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  // Camera is needed by the security desk check-in; everything else is off.
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()')
  if (/^\/api\/visits\/[^/]+\/(photo|id-photo)$/.test(req.path)) res.setHeader('Cache-Control', 'no-store')
  next()
}

// Failed logins per (IP + email) in a fixed window. In-memory: resets on restart and is
// per-process, which is fine for the single-instance deployment this app targets.
const failures = new Map() // key -> { count, resetAt }

function loginKey(req, email) {
  return `${req.ip}|${String(email).trim().toLowerCase()}`
}

const loginLimiter = {
  // Returns seconds until retry if blocked, else 0.
  blockedFor(key, now = Date.now()) {
    const entry = failures.get(key)
    if (!entry || entry.resetAt <= now) return 0
    return entry.count >= config.loginRateLimit ? Math.ceil((entry.resetAt - now) / 1000) : 0
  },
  fail(key, now = Date.now()) {
    const entry = failures.get(key)
    if (!entry || entry.resetAt <= now) failures.set(key, { count: 1, resetAt: now + config.loginRateWindowMs })
    else entry.count++
  },
  reset(key) {
    failures.delete(key)
  },
}

setInterval(() => {
  const now = Date.now()
  for (const [key, entry] of failures) if (entry.resetAt <= now) failures.delete(key)
}, 60 * 1000).unref()

module.exports = { securityHeaders, loginLimiter, loginKey }
