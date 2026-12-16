const express = require('express')
const bcrypt = require('bcryptjs')
const { db } = require('../db')
const { signToken, requireAuth, publicUser } = require('../auth')
const { loginLimiter, loginKey } = require('../security')

const router = express.Router()

router.post('/login', (req, res) => {
  const { email, password } = req.body || {}
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' })
  const key = loginKey(req, email)
  const retryAfter = loginLimiter.blockedFor(key)
  if (retryAfter) {
    res.setHeader('Retry-After', String(retryAfter))
    return res.status(429).json({ error: 'Too many failed login attempts. Try again later.' })
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email).trim().toLowerCase())
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    loginLimiter.fail(key)
    return res.status(401).json({ error: 'Invalid email or password' })
  }
  loginLimiter.reset(key)
  res.json({ token: signToken(user), user: publicUser(user) })
})

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user })
})

module.exports = router
