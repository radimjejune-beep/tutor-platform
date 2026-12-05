import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { randomUUID, createHmac } from 'node:crypto';
import { isIP } from 'node:net';

const hopHeaders = ['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade'];
function endToEnd(headers) {
  const blocked = new Set([...hopHeaders, ...String(headers.connection || '').toLowerCase().split(',').map(x => x.trim())]);
  return Object.fromEntries(Object.entries(headers).filter(([name]) => !blocked.has(name.toLowerCase())));
}

// This is a fixed server-side destination, never a URL supplied by the browser.
export function createApiProxy({ target = process.env.API_UPSTREAM || 'https://api.lessonfold.ru', secret = process.env.API_PROXY_SECRET || '', headersTimeoutMs = 20000, idleTimeoutMs = 60000, log = console.warn } = {}) {
  const upstream = new URL(target);
  if (!['http:', 'https:'].includes(upstream.protocol) || upstream.username || upstream.password || upstream.search || upstream.hash || upstream.pathname !== '/') throw Error('API_UPSTREAM must be an HTTP(S) origin without credentials or a path');
  const send = upstream.protocol === 'https:' ? httpsRequest : httpRequest;
  return (req, res, path) => {
    const id = randomUUID();
    const fail = (status, message, code) => {
      if (res.destroyed || res.writableEnded) return;
      log('Lessonfold API proxy', id, code);
      if (res.headersSent) { res.destroy(); return; }
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Lessonfold-Request-Id': id });
      res.end(JSON.stringify({ error: message, request_id: id }));
    };
    if (req.headers['x-lessonfold-proxy'] === '1') {
      fail(508, 'Обнаружена ошибка маршрутизации сервера. Сообщите в поддержку.', 'PROXY_LOOP'); return;
    }
    const headers = endToEnd(req.headers);
    delete headers.cookie;
    delete headers.forwarded;
    delete headers['proxy-connection'];
    delete headers['x-lessonfold-client-ip'];
    delete headers['x-lessonfold-proxy-time'];
    delete headers['x-lessonfold-proxy-signature'];
    headers.host = upstream.host;
    headers['x-lessonfold-proxy'] = '1';
    // Keep the edge proxy's client chain, so login limits remain per client.
    // Without an edge proxy, the peer address is the client address.
    headers['x-forwarded-for'] = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
    if (secret.length >= 32) {
      const candidate = String(headers['x-forwarded-for']).split(',').at(-1).trim();
      const ip = isIP(candidate) ? candidate : req.socket.remoteAddress;
      const at = String(Math.floor(Date.now() / 1000));
      headers['x-lessonfold-client-ip'] = ip;
      headers['x-lessonfold-proxy-time'] = at;
      headers['x-lessonfold-proxy-signature'] = createHmac('sha256', secret).update(`v1\n${at}\n${req.method}\n${path}\n${ip}`).digest('hex');
    }
    let timer, received = false;
    const remote = send(upstream, { method: req.method, path, headers }, response => {
      received = true;
      clearTimeout(timer);
      if (res.destroyed) { response.destroy(); return; }
      const outgoing = endToEnd(response.headers);
      outgoing['cache-control'] = 'no-store';
      outgoing['x-content-type-options'] = 'nosniff';
      outgoing['x-lessonfold-request-id'] = id;
      // Uploaded active documents must not gain access to the website's origin.
      if (/^(?:text\/html|application\/xhtml\+xml|image\/svg\+xml|(?:text|application)\/xml)(?:;|$)/i.test(String(outgoing['content-type'] || ''))) {
        outgoing['content-type'] = 'application/octet-stream';
        outgoing['content-disposition'] = outgoing['content-disposition'] ? String(outgoing['content-disposition']).replace(/^inline/i, 'attachment') : 'attachment';
        outgoing['content-security-policy'] = "sandbox; default-src 'none'; frame-ancestors 'none'";
      }
      // Internal API redirects stay on the website. Never follow redirects with a token.
      if (outgoing.location) {
        try {
          const destination = new URL(outgoing.location, upstream.origin + path);
          if (!['http:', 'https:'].includes(destination.protocol)) delete outgoing.location;
          else if (destination.origin === upstream.origin && (destination.pathname === '/api' || destination.pathname.startsWith('/api/'))) outgoing.location = destination.pathname + destination.search + destination.hash;
        } catch { delete outgoing.location; }
      }
      res.writeHead(response.statusCode || 502, outgoing);
      res.flushHeaders();
      response.on('error', () => fail(502, 'Соединение с сервером прервалось. Попробуйте ещё раз.', 'UPSTREAM_BODY'));
      response.pipe(res);
    });
    timer = setTimeout(() => {
      fail(504, 'Сервер долго не отвечает. Попробуйте ещё раз.', 'UPSTREAM_HEADERS_TIMEOUT');
      remote.destroy();
    }, headersTimeoutMs);
    remote.setTimeout(idleTimeoutMs, () => {
      fail(504, 'Сервер долго не отвечает. Попробуйте ещё раз.', 'UPSTREAM_IDLE_TIMEOUT');
      remote.destroy();
    });
    remote.on('error', error => {
      clearTimeout(timer);
      fail(502, 'Сервер временно недоступен. Попробуйте ещё раз.', error.code || 'UPSTREAM_ERROR');
    });
    req.on('aborted', () => { clearTimeout(timer); remote.destroy(); });
    req.on('error', () => { clearTimeout(timer); remote.destroy(); });
    res.on('close', () => {
      clearTimeout(timer);
      // An SSE response ends only when its browser connection closes.
      if (!res.writableEnded || !received) remote.destroy();
    });
    req.pipe(remote);
  };
}
