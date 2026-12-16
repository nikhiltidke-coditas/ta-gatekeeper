const express = require('express')
const cors = require('cors')
const config = require('./config') // validates env first; exits on unsafe production config
require('./db') // run migrations + seed
const { version } = require('../package.json')
const { securityHeaders } = require('./security')
const { requireAuth } = require('./auth')
const events = require('./events')
const scheduler = require('./scheduler')

const app = express()
const PORT = config.port

app.disable('x-powered-by')
if (config.trustProxy) app.set('trust proxy', 1) // one reverse proxy (Caddy/nginx) in front
app.use(securityHeaders)
// No CORS middleware at all when no origins are configured (production default: same-origin).
if (config.corsOrigins.length) app.use(cors({ origin: config.corsOrigins }))
app.use(express.json({ limit: '15mb' }))

app.get('/api/health', (req, res) => res.json({ ok: true, version }))
app.use('/api/auth', require('./routes/auth'))

// Everything below requires auth (Bearer header or ?token=)
app.use('/api', requireAuth)
app.get('/api/events', (req, res) => events.subscribe(req, res))
app.use('/api/candidates', require('./routes/candidates'))
app.use('/api/id', require('./routes/id'))
app.use('/api/visits', require('./routes/visits'))
app.use('/api/notifications', require('./routes/notifications'))
app.use('/api/dashboard', require('./routes/dashboard'))
app.use('/api/reports', require('./routes/reports'))
app.use('/api/audit', require('./routes/audit'))
app.use('/api/users', require('./routes/users'))
app.use('/api/settings', require('./routes/settings'))

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }))

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  let status = err.status || err.statusCode || 500
  let message = err.message || 'Internal server error'
  if (err.type === 'entity.parse.failed') message = 'Malformed JSON body'
  if (err.type === 'entity.too.large') message = 'Request body too large'
  if (status >= 500) {
    console.error(err)
    message = 'Internal server error'
  }
  if (res.headersSent) return
  res.status(status).json({ error: message })
})

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`GateKeeper API v${version} listening on http://localhost:${PORT} (${config.isProduction ? 'production' : 'development'})`)
    scheduler.start()
  })
}

module.exports = app
