const express = require('express')
const cors = require('cors')
require('./db') // init schema + seed
const { requireAuth } = require('./auth')
const events = require('./events')
const scheduler = require('./scheduler')

const app = express()
const PORT = Number(process.env.PORT) || 4000

app.disable('x-powered-by')
app.use(cors())
app.use(express.json({ limit: '15mb' }))

app.get('/api/health', (req, res) => res.json({ ok: true }))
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
    console.log(`GateKeeper API listening on http://localhost:${PORT}`)
    scheduler.start()
  })
}

module.exports = app
