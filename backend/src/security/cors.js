const DEFAULT_DEV_ORIGINS = [
  'http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost:5173', 'http://127.0.0.1:5173', 'http://[::1]:3000', 'http://[::1]:5173',
  'https://localhost:3000', 'https://127.0.0.1:3000', 'https://localhost:5173', 'https://127.0.0.1:5173', 'https://[::1]:3000', 'https://[::1]:5173',
];

export function createCors(origins = '') {
  const configuredOrigins = origins.trim() ? origins.split(',') : DEFAULT_DEV_ORIGINS;
  const allowed = new Set(configuredOrigins.map(origin => origin.trim()).filter(Boolean));
  for (const origin of allowed) {
    const url = new URL(origin);
    if (!['https:', 'http:'].includes(url.protocol) || url.origin !== origin) {
      throw new Error('CORS_ORIGINS must contain exact HTTP(S) origins without paths or trailing slashes.');
    }
  }
  return (req, res, next) => {
    const origin = req.headers.origin;
    res.vary('Origin');
    if (!origin) return next();
    if (!allowed.has(origin)) return res.status(403).json({ error: { code: 'ORIGIN_NOT_ALLOWED', message: 'Origin not allowed.' } });
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Expose-Headers', 'Location, Retry-After');
    if (req.method === 'OPTIONS') {
      res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      return res.sendStatus(204);
    }
    next();
  };
}
