import test from 'node:test';
import assert from 'node:assert/strict';
import { createUpdateChecker, installUpdateCheck } from '../src/update-check.js';

const html = name => new Response(`<script type="module" src="/assets/${name}"></script>`, { headers: { 'content-type': 'text/html; charset=utf-8' } });
test('update check uses the page origin without credentials, redirects or duplicate pending requests', async () => {
  let count = 0, finish, at = 100;
  const checker = createUpdateChecker({ url: 'https://www.lessonfold.ru/?lf_reload=1#/schedule', currentAsset: 'index-old.js', now: () => at, fetchImpl: async (url, options) => {
    count++; assert.equal(url, 'https://www.lessonfold.ru/');
    assert.equal(options.mode, 'same-origin'); assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit'); assert.equal(options.cache, 'no-store');
    await new Promise(resolve => { finish = resolve; }); return html('index-new.js');
  } });
  const pending = checker.check(); await checker.check(); assert.equal(count, 1);
  finish(); await pending; assert.equal(checker.outdated, true);
  await checker.check(); assert.equal(count, 1);
  at += 30000; const next = checker.check(); finish(); await next; assert.equal(count, 2);
});

test('the update deadline includes a response body that stops arriving; failures back off', async () => {
  let calls = 0, at = 0;
  const checker = createUpdateChecker({ url: 'https://lessonfold.ru/', currentAsset: 'index-old.js', timeoutMs: 15, now: () => at, fetchImpl: async (_url, options) => {
    calls++;
    return { ok: true, headers: new Headers({ 'content-type': 'text/html' }), text: () => new Promise((resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    }) };
  } });
  await checker.check(); assert.equal(checker.outdated, false);
  await checker.check(); assert.equal(calls, 1);
  at = 60000; await checker.check(); assert.equal(calls, 2);
  at = 120000; await checker.check(); assert.equal(calls, 2);
  at = 180000; await checker.check(); assert.equal(calls, 3);
});

test('failed, wrong MIME and malformed responses cannot announce a new build', async () => {
  for (const response of [new Response('assets/index-fake.js', { status: 503 }), new Response('assets/index-fake.js'), html('wrong.js')]) {
    const checker = createUpdateChecker({ url: 'https://lessonfold.ru/', currentAsset: 'index-old.js', fetchImpl: async () => response });
    await checker.check(); assert.equal(checker.outdated, false);
  }
  const checker = createUpdateChecker({ url: 'https://lessonfold.ru/', currentAsset: 'index-same.js', fetchImpl: async () => html('index-same.js') });
  await checker.check(); assert.equal(checker.outdated, false);
});

test('development without a built entry installs no network polling', () => {
  const cleanup = installUpdateCheck(() => assert.fail('reload'), { doc: { querySelector: () => null }, win: {} });
  cleanup();
});
