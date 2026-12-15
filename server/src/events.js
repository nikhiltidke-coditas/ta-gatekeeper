// Server-Sent Events hub
const clients = new Set()

function subscribe(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })
  res.write('retry: 3000\n\n')
  res.write(': connected\n\n')
  const client = { res, user: req.user }
  clients.add(client)
  const hb = setInterval(() => {
    try { res.write(': heartbeat\n\n') } catch { /* ignore */ }
  }, 25000)
  req.on('close', () => {
    clearInterval(hb)
    clients.delete(client)
  })
}

function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
  for (const c of clients) {
    try { c.res.write(payload) } catch { clients.delete(c) }
  }
}

function clientCount() {
  return clients.size
}

module.exports = { subscribe, broadcast, clientCount }
