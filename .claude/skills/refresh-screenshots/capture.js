// Seeds a realistic day and captures the README screenshots (docs/screenshots/02…12).
// Run against a freshly reset DB with `npm run dev` up and Chrome listening on a debug port.
// See SKILL.md next to this file. puppeteer-core is NOT a project dependency: install it in a
// temp dir and run with NODE_PATH pointing there.
//
// Env: APP (default http://localhost:5173) · CHROME_URL (default http://localhost:9333)
//      DATA_DIR (server data dir, default <repo>/server/data) · ONLY=03,07 (save only these shots)
const path = require('node:path')
const puppeteer = require('puppeteer-core')
const { DatabaseSync } = require('node:sqlite')

const APP = (process.env.APP || 'http://localhost:5173').replace(/\/$/, '')
const CHROME_URL = process.env.CHROME_URL || 'http://localhost:9333'
const ROOT = path.resolve(__dirname, '..', '..', '..') // refresh-screenshots → skills → .claude → repo
const OUT = path.join(ROOT, 'docs', 'screenshots')
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'server', 'data')
const ONLY = (process.env.ONLY || '').split(',').map((s) => s.trim()).filter(Boolean)
const db = new DatabaseSync(path.join(DATA_DIR, 'gatekeeper.db'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Runs in the page: placeholder avatar + sample ID card drawn on canvas, and a
// getUserMedia stub that streams them (face for "user", ID card for "environment").
const PAGE_HELPERS = () => {
  const COLORS = ['#5b7fff', '#12825a', '#b56b00', '#c4314b', '#7a4fd6', '#0f8b8d']
  window.__avatar = (name, w = 480, h = 480) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const g = c.getContext('2d')
    const col = COLORS[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % COLORS.length]
    g.fillStyle = col; g.fillRect(0, 0, w, h)
    g.fillStyle = 'rgba(255,255,255,.25)'
    g.beginPath(); g.arc(w / 2, h * 0.42, h * 0.2, 0, 7); g.fill()
    g.beginPath(); g.ellipse(w / 2, h * 1.02, w * 0.36, h * 0.36, 0, 0, 7); g.fill()
    g.fillStyle = '#fff'; g.font = `bold ${h * 0.16}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillText(name.split(' ').map((p) => p[0]).join('').slice(0, 2), w / 2, h * 0.42)
    return c
  }
  window.__idCard = (name) => {
    const c = document.createElement('canvas'); c.width = 640; c.height = 400
    const g = c.getContext('2d')
    g.fillStyle = '#e9edf5'; g.fillRect(0, 0, 640, 400)
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(40, 40, 560, 320, 18); g.fill()
    g.fillStyle = '#2f5bea'; g.beginPath(); g.roundRect(40, 40, 560, 60, [18, 18, 0, 0]); g.fill()
    g.fillStyle = '#fff'; g.font = 'bold 24px system-ui'; g.fillText('IDENTITY CARD · SAMPLE', 64, 80)
    g.drawImage(window.__avatar(name, 150, 180), 64, 130)
    g.fillStyle = '#1b2333'; g.font = 'bold 26px system-ui'; g.fillText(name, 240, 170)
    g.font = '18px system-ui'; g.fillStyle = '#6b7486'
    g.fillText('DOB  14/02/1996', 240, 215); g.fillText('ID No.  2341 2341 2346', 240, 250)
    g.fillText('Issued  2019', 240, 285)
    return c
  }
  window.__dataUrl = (canvas) => canvas.toDataURL('image/jpeg', 0.85)
  window.__camName = 'Visitor'
  navigator.mediaDevices.getUserMedia = async (constraints) => {
    const env = JSON.stringify(constraints).includes('environment')
    const src = env ? window.__idCard(window.__camName) : window.__avatar(window.__camName, 640, 480)
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height
    const g = c.getContext('2d')
    const draw = () => { g.drawImage(src, 0, 0); requestAnimationFrame(draw) }
    draw()
    return c.captureStream(15)
  }
}

async function main() {
  // connect, not launch: puppeteer.launch fails in sandboxed environments.
  const browser = await puppeteer.connect({ browserURL: CHROME_URL })
  const page = await browser.newPage()
  await page.setViewport({ width: 1280, height: 820, deviceScaleFactor: 1 })
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }])
  await page.evaluateOnNewDocument(PAGE_HELPERS)
  const ctx = browser.defaultBrowserContext()
  await ctx.overridePermissions(APP, ['camera', 'notifications'])

  const shot = async (name, opts = {}) => {
    if (ONLY.length && !ONLY.includes(name.slice(0, 2))) return console.log('  skip ', name)
    await sleep(opts.wait ?? 900)
    // Never capture a half-loaded page ("Loading…" text or the dimmed reloading table).
    await page.waitForFunction(
      () => !document.body.innerText.includes('Loading…') && !document.querySelector('.ta-dim'),
      { timeout: 15000 },
    ).catch(() => console.warn(`  WARN ${name}: page still loading after 15s, check the image`))
    // fullPage shots of a scrolled page duplicate the sticky header mid-image.
    if (opts.fullPage) { await page.evaluate(() => window.scrollTo(0, 0)); await sleep(200) }
    await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: opts.fullPage ?? false })
    console.log('  saved', name)
  }
  const loginAs = async (email) => {
    await page.goto(`${APP}/login`)
    await page.evaluate(async (email) => {
      const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'password123' }) })
      const { token, user } = await r.json()
      localStorage.setItem('gk_token', token); localStorage.setItem('gk_user', JSON.stringify(user))
    }, email)
  }
  const call = (path, body) => page.evaluate(async (path, body) => {
    const r = await fetch(path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${localStorage.getItem('gk_token')}` }, body: body ? JSON.stringify(body) : undefined })
    return r.json()
  }, path, body)

  // Seed: three on-site visits (one ending soon, one overdue), one denied
  await loginAs('security@corp.test')
  const today = await page.evaluate(() => new Date().toLocaleDateString('en-CA'))
  const cands = await call(`/api/candidates?date=${today}`)
  console.log('  candidates:', cands.map((c) => c.name).join(', '))
  if (!Array.isArray(cands) || cands.length < 5 || cands.some((x) => x.status !== 'scheduled')) {
    throw new Error('Need the 6 demo candidates in "scheduled" state: stop the app, run `npm --prefix server run reset`, start it again')
  }
  const [a, b, c, d, wizard] = cands
  const visits = []
  for (const [cand, mins] of [[a, 60], [b, 45], [c, 30]]) {
    const v = await page.evaluate(async (cand, mins) => {
      const body = { candidateId: cand.id, photo: __dataUrl(__avatar(cand.name)), idPhoto: __dataUrl(__idCard(cand.name)), idType: 'aadhaar', idNumber: '234123412346', durationMinutes: mins, nameMatchConfirmed: true, consent: true }
      const r = await fetch('/api/visits/check-in', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${localStorage.getItem('gk_token')}` }, body: JSON.stringify(body) })
      return r.json()
    }, cand, mins)
    visits.push(v)
  }
  await call(`/api/candidates/${d.id}/deny`, { reason: 'Name on ID did not match registration' })
  const now = Date.now()
  const backdate = (id, inAgoMin, outInMin) => db.prepare('UPDATE visits SET check_in_at=?, expected_out_at=? WHERE id=?')
    .run(new Date(now - inAgoMin * 60000).toISOString(), new Date(now + outInMin * 60000).toISOString(), id)
  backdate(visits[0].id, 22, 38)   // comfortable
  backdate(visits[1].id, 39, 6)    // ending soon
  backdate(visits[2].id, 34, -4)   // overdue
  console.log('  waiting for scheduler alerts…')
  await sleep(32000)

  // 2. Security arrivals
  await page.goto(`${APP}/security`)
  await shot('02-security-arrivals', { fullPage: true })

  // 3–4. Check-in wizard with the stubbed camera
  await page.goto(`${APP}/security/check-in/${wizard.id}`)
  await page.evaluate((n) => { window.__camName = n }, wizard.name)
  await sleep(600)
  await clickText('Next →')
  await sleep(1200); await clickText('📸 Capture'); await sleep(400)
  await clickText('Next →')
  await page.select('.sec-id-fields select', 'aadhaar')
  await page.type('.sec-id-fields input', '2341 2341 2346')
  await sleep(1200); await clickText('📸 Capture')
  await shot('03-checkin-id-validation', { fullPage: true })
  await clickText('Next →')
  await sleep(800)
  for (const cb of await page.$$('.sec-checks input[type=checkbox]')) await cb.click()
  await shot('04-checkin-review', { fullPage: true })
  await clickText('Allow entry')
  await page.waitForFunction(() => location.pathname.startsWith('/badge/'))
  await shot('05-visitor-badge', { wait: 1500 })

  // 6. On-site
  await page.goto(`${APP}/security/on-site`)
  await shot('06-security-onsite', { fullPage: true })

  // 7–9. TA screens
  await loginAs('ta@corp.test')
  await page.goto(`${APP}/ta`)
  await shot('07-ta-live-board', { fullPage: true, wait: 1500 })
  await page.click('.bell')
  await shot('08-notifications')
  await page.goto(`${APP}/ta/candidates`)
  await shot('09-ta-candidates', { fullPage: true })
  await page.goto(`${APP}/ta/reports`)
  await shot('10-ta-reports', { fullPage: true })

  // 11. Admin audit
  await loginAs('admin@corp.test')
  await page.goto(`${APP}/admin/audit`)
  await shot('11-admin-audit')

  // 12. Mobile + dark: security arrivals on a phone
  await loginAs('security@corp.test')
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 })
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }])
  await page.goto(`${APP}/security/on-site`)
  await shot('12-mobile-dark-onsite')

  await browser.disconnect()

  async function clickText(text) {
    const el = await page.waitForSelector(`::-p-text(${text})`, { timeout: 8000 })
    await page.waitForFunction((e) => !e.disabled, { timeout: 8000 }, el)
    await el.click()
  }
}

main().catch((e) => { console.error(e); process.exit(1) })
