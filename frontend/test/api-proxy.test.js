import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { staticServer } from '../scripts/static-server.mjs';
import { createApiProxy } from '../scripts/api-proxy.mjs';

async function listen(t, server) {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  return `http://127.0.0.1:${server.address().port}`;
}
async function fixture(t, handler, options = {}) {
  const target = await listen(t, createServer(handler));
  const root = await mkdtemp(join(tmpdir(), 'lf-proxy-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'index.html'), '<h1>Website</h1>');
  const site = await listen(t, staticServer(root, { api: { target, log: () => {}, ...options } }));
  return { site, target };
}
const body = async req => { const pieces = []; for await (const data of req) pieces.push(data); return Buffer.concat(pieces); };

test('same-origin API preserves login JSON, authorization, query, individual client IP and validation statuses', async t => {
  const observed = [];
  const { site } = await fixture(t, async (req, res) => {
    observed.push({ method: req.method, path: req.url, headers: req.headers, body: (await body(req)).toString() });
    res.writeHead(req.method === 'POST' ? 400 : 401, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=900' });
    res.end(JSON.stringify({ error: 'Expected rejection without credentials' }));
  });
  let response = await fetch(site + '/api/auth/me?student_id=7', { headers: { Authorization: 'Bearer local-test-only', 'X-Forwarded-For': '192.0.2.20' } });
  assert.equal(response.status, 401); assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.match(response.headers.get('x-lessonfold-request-id'), /^[a-f0-9-]{36}$/);
  response = await fetch(site + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(response.status, 400); assert.ok((await response.json()).error);
  assert.equal(observed[0].headers.authorization, 'Bearer local-test-only');
  assert.equal(observed[0].headers['x-forwarded-for'], '192.0.2.20');
  assert.equal(observed[0].path, '/api/auth/me?student_id=7');
  assert.equal(observed[1].body, '{}'); assert.equal(observed[1].headers['content-type'], 'application/json');
});

test('uploads, binary ranges and compressed downloads retain their bytes and metadata', async t => {
  const binary = Buffer.from([0, 255, 1, 128, 99]), upload = Buffer.alloc(2 * 1024 * 1024, 71);
  const { site } = await fixture(t, async (req, res) => {
    if (req.method === 'PUT') { const bytes = await body(req); assert.deepEqual(bytes, upload); res.writeHead(204); res.end(); return; }
    if (req.url === '/api/compressed') { const bytes = gzipSync('compressed lesson material'); res.writeHead(200, { 'Content-Encoding': 'gzip', 'Content-Length': bytes.length }); res.end(bytes); return; }
    assert.equal(req.headers.range, 'bytes=0-4');
    res.writeHead(206, { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="lesson.pdf"', 'Content-Range': 'bytes 0-4/10' }); res.end(binary);
  });
  const saved = await fetch(site + '/api/files/7', { method: 'PUT', body: upload }); assert.equal(saved.status, 204);
  const download = await fetch(site + '/api/files/7', { headers: { Range: 'bytes=0-4' } });
  assert.equal(download.status, 206); assert.equal(download.headers.get('content-range'), 'bytes 0-4/10');
  assert.match(download.headers.get('content-disposition'), /lesson\.pdf/); assert.deepEqual(Buffer.from(await download.arrayBuffer()), binary);
  assert.equal(await (await fetch(site + '/api/compressed')).text(), 'compressed lesson material');
});

test('SSE remains open after the GET request ends and disconnects upstream when its reader closes', async t => {
  let disconnected = false;
  const { site } = await fixture(t, (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' }); res.write('data: first\n\n');
    const timer = setInterval(() => res.write('data: next\n\n'), 20);
    res.on('close', () => { clearInterval(timer); disconnected = true; });
  }, { headersTimeoutMs: 50, idleTimeoutMs: 1000 });
  const response = await fetch(site + '/api/live/lessons/1/stream'); const reader = response.body.getReader();
  assert.match(new TextDecoder().decode((await reader.read()).value), /first/);
  await new Promise(resolve => setTimeout(resolve, 90));
  assert.equal(disconnected, false); assert.match(new TextDecoder().decode((await reader.read()).value), /next/);
  await reader.cancel();
  for (let i = 0; i < 30 && !disconnected; i++) await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(disconnected, true);
});

test('fixed routing never follows an external redirect with a token; internal API redirects stay on the site', async t => {
  let externalCalls = 0;
  const external = await listen(t, createServer((_req, res) => { externalCalls++; res.end('should not be requested'); }));
  let target;
  const f = await fixture(t, (req, res) => { res.writeHead(302, { Location: req.url.startsWith('/api/internal') ? target + '/api/next?x=1' : external + '/outside' }); res.end(); });
  target = f.target;
  const internal = await fetch(f.site + '/api/internal', { redirect: 'manual' }); assert.equal(internal.headers.get('location'), '/api/next?x=1');
  const redirect = await fetch(f.site + '/api/outside?target=' + encodeURIComponent(external), { redirect: 'manual', headers: { Authorization: 'Bearer local-test-only' } });
  assert.equal(redirect.headers.get('location'), external + '/outside'); assert.equal(externalCalls, 0);
});

test('hop headers and unrelated browser cookies are removed; loop and malformed routes are rejected before upstream', async t => {
  let requests = 0;
  const { site } = await fixture(t, (req, res) => {
    requests++;
    for (const name of ['cookie', 'x-remove', 'proxy-authorization']) assert.equal(req.headers[name], undefined);
    res.writeHead(200, { Connection: 'close, x-internal-only', 'X-Internal-Only': 'remove', 'Content-Type': 'application/json' }); res.end('{}');
  });
  const raw = await new Promise((resolve, reject) => {
    const req = request(site + '/api/test', { headers: { Connection: 'keep-alive, x-remove', 'X-Remove': 'remove', Cookie: 'unrelated-cookie', 'Proxy-Authorization': 'remove' } }, res => { res.resume(); res.on('end', () => resolve(res)); }); req.on('error', reject); req.end();
  });
  assert.equal(raw.headers['x-internal-only'], undefined);
  const loop = await fetch(site + '/api/test', { headers: { 'X-Lessonfold-Proxy': '1' } }); assert.equal(loop.status, 508);
  const malformed = await fetch(site + '/api%2Ftest'); assert.equal(malformed.status, 400);
  assert.equal(requests, 1);
  assert.throws(() => createApiProxy({ target: 'https://user:password@example.org' }));
  assert.throws(() => createApiProxy({ target: 'https://example.org/path' }));
});

test('an unavailable upstream and a server that never sends headers return bounded JSON errors, never SPA HTML', async t => {
  const { site } = await fixture(t, () => {}, { headersTimeoutMs: 30 });
  const response = await fetch(site + '/api/wait'); assert.equal(response.status, 504);
  const data = await response.json(); assert.match(data.error, /долго не отвечает/); assert.ok(data.request_id);
  const failed = await fixture(t, (_req, res) => res.socket.destroy());
  const disconnected = await fetch(failed.site + '/api/auth/me'); assert.equal(disconnected.status, 502); assert.ok((await disconnected.json()).error);
  const staticPost = await fetch(site + '/', { method: 'POST' }); assert.equal(staticPost.status, 405);
});

test('uploaded HTML and SVG cannot execute with the website origin', async t => {
  const { site } = await fixture(t, (req, res) => {
    res.writeHead(200, { 'Content-Type': req.url.includes('svg') ? 'image/svg+xml' : 'text/html; charset=utf-8', 'Content-Disposition': 'inline; filename="document.html"' });
    res.end('<script>untrusted uploaded content</script>');
  });
  for (const path of ['/api/files/html', '/api/files/svg']) {
    const response = await fetch(site + path);
    assert.equal(response.headers.get('content-type'), 'application/octet-stream');
    assert.match(response.headers.get('content-disposition'), /^attachment/);
    assert.match(response.headers.get('content-security-policy'), /sandbox/);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  }
});
