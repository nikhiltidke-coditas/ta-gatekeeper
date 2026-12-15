const jwt = require('jsonwebtoken')
const { db } = require('./db')

const JWT_SECRET = process.env.JWT_SECRET || 'gatekeeper-dev-secret-change-me'
const TOKEN_TTL = '12h'

function publicUser(u) {
  return { id: u.id, name: u.name, email: u.email, role: u.role }
}

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, { expiresIn: TOKEN_TTL })
}

// Accepts `Authorization: Bearer <token>` or `?token=<token>` (for EventSource / <img>).
function requireAuth(req, res, next) {
  let token = null
  const h = req.headers.authorization || ''
  if (h.startsWith('Bearer ')) token = h.slice(7).trim()
  if (!token && req.query && typeof req.query.token === 'string') token = req.query.token
  if (!token) return res.status(401).json({ error: 'Authentication required' })
  try {
    const payload = jwt.verify(token, JWT_SECRET)
    const user = db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(payload.sub)
    if (!user) return res.status(401).json({ error: 'User no longer exists' })
    req.user = publicUser(user)
    next()
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' })
  }
}

// admin always passes
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' })
    if (req.user.role === 'admin' || roles.includes(req.user.role)) return next()
    return res.status(403).json({ error: 'You do not have permission to perform this action' })
  }
}

module.exports = { signToken, requireAuth, requireRole, publicUser, JWT_SECRET }
