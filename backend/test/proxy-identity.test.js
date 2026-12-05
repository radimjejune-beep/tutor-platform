const test = require('node:test'), assert = require('node:assert/strict'), { createHmac } = require('node:crypto');
const { proxyIdentity } = require('../src/middleware/proxy-identity');
const key = 'local-test-proxy-secret-at-least-32-characters', now = 1796130000000;
function request(overrides = {}) {
  const req = { method: 'GET', originalUrl: '/api/auth/me?x=1', ip: '198.51.100.9', headers: { 'x-lessonfold-proxy': '1', 'x-lessonfold-client-ip': '192.0.2.5', 'x-lessonfold-proxy-time': String(Math.floor(now / 1000)) } };
  req.headers['x-lessonfold-proxy-signature'] = createHmac('sha256', key).update(`v1\n${req.headers['x-lessonfold-proxy-time']}\nGET\n${req.originalUrl}\n192.0.2.5`).digest('hex');
  return Object.assign(req, overrides);
}
function run(req, secret = key) {
  let status = 200, next = false, body;
  proxyIdentity({ secret, now: () => now })(req, { status(n) { status = n; return this; }, json(value) { body = value; return this; } }, () => { next = true; });
  return { status, next, body };
}
test('a signed proxy identity survives a hosting edge rewriting the ordinary client chain', () => {
  const req = request(); assert.equal(run(req).next, true); assert.equal(req.ip, '192.0.2.5'); assert.deepEqual(req.ips, ['192.0.2.5']); assert.equal(req.headers['x-forwarded-for'], '192.0.2.5');
});
test('forged IP, changed method/path, stale proof, malformed proof and wrong secret cannot override client IP', () => {
  for (const change of [r => { r.headers['x-lessonfold-client-ip'] = '192.0.2.6'; }, r => { r.method = 'POST'; }, r => { r.originalUrl = '/api/auth/login'; }, r => { r.headers['x-lessonfold-proxy-time'] = String(Math.floor(now / 1000) - 61); }, r => { r.headers['x-lessonfold-proxy-signature'] = 'bad'; }]) {
    const req = request(); change(req); const result = run(req); assert.equal(result.status, 403); assert.equal(result.next, false); assert.equal(req.ip, '198.51.100.9');
  }
  assert.equal(run(request(), key + '-wrong').status, 403);
});
test('direct API clients keep their existing identity; missing proxy setup fails explicitly', () => {
  const req = request(); delete req.headers['x-lessonfold-proxy']; assert.equal(run(req).next, true); assert.equal(req.ip, '198.51.100.9');
  assert.equal(run(request(), '').status, 503);
});
test('different users through one frontend retain separate login attempt limits', async t => {
  const { createServer } = require('node:http'), rateLimit = require('express-rate-limit'), express = require('express');
  const { staticServer } = await import('../../frontend/scripts/static-server.mjs');
  const app = express(); app.set('trust proxy', 1);
  // Simulate the API edge replacing the ordinary X-Forwarded-For chain.
  app.use((req, _res, next) => { req.headers['x-forwarded-for'] = '198.51.100.9'; next(); });
  app.use(proxyIdentity({ secret: key })); app.use(rateLimit({ windowMs: 60000, limit: 2, standardHeaders: false, legacyHeaders: false })); app.get('/api/test', (req, res) => res.json({ ip: req.ip }));
  async function listen(server) { await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => new Promise(r => { server.closeAllConnections(); server.close(r); })); return `http://127.0.0.1:${server.address().port}`; }
  const upstream = await listen(createServer(app)); const site = await listen(staticServer('/tmp', { api: { target: upstream, secret: key, log: () => {} } }));
  const get = ip => fetch(site + '/api/test', { headers: { 'X-Forwarded-For': ip } });
  assert.equal((await get('192.0.2.10')).status, 200); assert.equal((await get('192.0.2.10')).status, 200); assert.equal((await get('192.0.2.10')).status, 429);
  const second = await get('192.0.2.11'); assert.equal(second.status, 200); assert.equal((await second.json()).ip, '192.0.2.11');
});
