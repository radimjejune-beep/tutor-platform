// Optional update discovery must never hold up a page or accumulate requests.
export function createUpdateChecker({ url, currentAsset, fetchImpl = globalThis.fetch, now = Date.now, timeoutMs = 8000 }) {
  const target = new URL('/', url);
  let busy = false, nextCheck = 0, failures = 0, outdated = false;
  return {
    get outdated() { return outdated; },
    async check() {
      if (busy || now() < nextCheck || !currentAsset) return;
      busy = true;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(target.href, {
          cache: 'no-store', credentials: 'omit', mode: 'same-origin',
          redirect: 'error', signal: controller.signal,
        });
        if (!response.ok || !/^text\/html\b/i.test(response.headers.get('content-type') || '')) throw Error('Unexpected update response');
        const html = await response.text();
        const latest = html.match(/assets\/(index-[\w-]+\.js)/)?.[1];
        if (!latest) throw Error('Missing entry asset');
        outdated = latest !== currentAsset;
        failures = 0;
        nextCheck = now() + 30000;
      } catch {
        // A failed background check says nothing about whether a new build exists.
        failures += 1;
        nextCheck = now() + Math.min(300000, 60000 * 2 ** Math.min(failures - 1, 3));
      } finally {
        clearTimeout(timer);
        busy = false;
      }
    },
  };
}

export function installUpdateCheck(reload, { doc = document, win = window } = {}) {
  const currentAsset = (doc.querySelector('script[type="module"][src*="/assets/index-"]')?.getAttribute('src') || '').split('/').pop();
  if (!currentAsset) return () => {}; // Development has no hashed entry asset.
  const checker = createUpdateChecker({ url: win.location.href, currentAsset });
  const check = () => {
    if (doc.visibilityState !== 'hidden' && win.navigator.onLine !== false) void checker.check();
  };
  const onRoute = () => { if (checker.outdated) reload(); };
  const first = win.setTimeout(check, 30000);
  const interval = win.setInterval(check, 300000);
  doc.addEventListener('visibilitychange', check);
  win.addEventListener('online', check);
  win.addEventListener('hashchange', onRoute);
  return () => {
    win.clearTimeout(first); win.clearInterval(interval);
    doc.removeEventListener('visibilitychange', check);
    win.removeEventListener('online', check);
    win.removeEventListener('hashchange', onRoute);
  };
}
