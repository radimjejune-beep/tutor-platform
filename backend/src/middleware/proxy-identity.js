const { createHmac, timingSafeEqual } = require('node:crypto');
const { isIP } = require('node:net');

// The hosting edge may replace X-Forwarded-For between frontend and API.
// Trust a client identity only when the frontend has signed this exact request.
function proxyIdentity({ secret = () => process.env.API_PROXY_SECRET || '', now = Date.now } = {}) {
  return (req, res, next) => {
    if (req.headers['x-lessonfold-proxy'] !== '1') return next();
    const key = typeof secret === 'function' ? secret() : secret;
    if (typeof key !== 'string' || key.length < 32) return res.status(503).json({ error: 'Не настроено серверное подключение сайта к API. Сообщите в поддержку.' });
    const ip = req.headers['x-lessonfold-client-ip'], at = req.headers['x-lessonfold-proxy-time'], signature = req.headers['x-lessonfold-proxy-signature'];
    if (typeof ip !== 'string' || !isIP(ip) || typeof at !== 'string' || !/^\d{10,12}$/.test(at) || Math.abs(Math.floor(now() / 1000) - Number(at)) > 60 || typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature)) return res.status(403).json({ error: 'Не удалось подтвердить серверное подключение сайта. Сообщите в поддержку.' });
    const payload = `v1\n${at}\n${req.method}\n${req.originalUrl || req.url}\n${ip}`;
    const expected = createHmac('sha256', key).update(payload).digest();
    if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) return res.status(403).json({ error: 'Не удалось подтвердить серверное подключение сайта. Сообщите в поддержку.' });
    Object.defineProperty(req, 'ip', { value: ip, configurable: true });
    Object.defineProperty(req, 'ips', { value: [ip], configurable: true });
    req.headers['x-forwarded-for'] = ip;
    next();
  };
}
module.exports = { proxyIdentity };
