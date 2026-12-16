// Runtime configuration from environment variables. Zero config = dev defaults;
// NODE_ENV=production switches to strict mode and refuses to start on unsafe settings.
// Contract documented in docs/SPEC.md ("Runtime configuration") and server/CLAUDE.md.
const path = require('node:path')

const DEV_JWT_SECRET = 'gatekeeper-dev-secret-change-me'
const DEV_CORS_ORIGIN = 'http://localhost:5173'

const env = process.env
const isProduction = env.NODE_ENV === 'production'

function fatal(message) {
  console.error(`[config] FATAL: ${message}`)
  process.exit(1)
}

function bool(value, fallback) {
  if (value === undefined || value === '') return fallback
  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase())
}

let jwtSecret = env.JWT_SECRET
if (isProduction) {
  if (!jwtSecret) fatal('JWT_SECRET is required when NODE_ENV=production (use at least 32 random characters, e.g. `openssl rand -hex 32`).')
  if (jwtSecret.length < 32) fatal(`JWT_SECRET must be at least 32 characters in production (got ${jwtSecret.length}).`)
} else if (!jwtSecret) {
  jwtSecret = DEV_JWT_SECRET
  console.warn('[config] JWT_SECRET not set; using the insecure dev secret (never do this in production).')
}

// undefined CORS_ORIGIN: dev allows the Vite origin, production disables CORS (same-origin behind a proxy).
let corsOrigins
if (env.CORS_ORIGIN !== undefined && env.CORS_ORIGIN.trim() !== '') {
  corsOrigins = env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
} else {
  corsOrigins = isProduction ? [] : [DEV_CORS_ORIGIN]
}

const port = Number(env.PORT) || 4000
const dataDir = env.DATA_DIR ? path.resolve(env.DATA_DIR) : path.join(__dirname, '..', 'data')

const loginRateLimit = env.LOGIN_RATE_LIMIT === undefined || env.LOGIN_RATE_LIMIT === ''
  ? 10
  : Number(env.LOGIN_RATE_LIMIT)
if (!Number.isInteger(loginRateLimit) || loginRateLimit < 1) fatal('LOGIN_RATE_LIMIT must be a positive integer.')

const adminPassword = env.ADMIN_PASSWORD || null
if (isProduction && adminPassword && adminPassword.length < 12) {
  fatal('ADMIN_PASSWORD must be at least 12 characters in production.')
}

module.exports = {
  isProduction,
  port,
  jwtSecret,
  corsOrigins,
  trustProxy: bool(env.TRUST_PROXY, false),
  dataDir,
  uploadDir: path.join(dataDir, 'uploads'),
  dbFile: path.join(dataDir, 'gatekeeper.db'),
  seedDemo: bool(env.SEED_DEMO, !isProduction),
  adminEmail: env.ADMIN_EMAIL ? env.ADMIN_EMAIL.trim().toLowerCase() : null,
  adminPassword,
  loginRateLimit,
  loginRateWindowMs: 15 * 60 * 1000,
}
