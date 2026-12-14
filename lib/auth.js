export function authorized(request, env = process.env) {
  if (!env.TRAKA_USER || !env.TRAKA_PASS) return false;
  const header = request.headers?.get ? request.headers.get('authorization') : request.headers?.authorization;
  if (!header?.startsWith('Basic ')) return false;
  try {
    const text = new TextDecoder().decode(Uint8Array.from(atob(header.slice(6)), c => c.charCodeAt(0)));
    const i = text.indexOf(':');
    return i >= 0 && same(text.slice(0, i), env.TRAKA_USER) && same(text.slice(i + 1), env.TRAKA_PASS);
  } catch { return false; }
}
function same(a, b) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}
export function guard(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!authorized(req)) { res.setHeader('WWW-Authenticate', 'Basic realm="Traka Contenidos", charset="UTF-8"'); res.status(401).json({ error: 'Iniciá sesión para acceder a Traka.' }); return false; }
  if (!['GET', 'HEAD'].includes(req.method)) {
    const origin = req.headers.origin;
    if (!validOrigin(origin, req.headers.host)) { res.status(403).json({ error: 'Origen no permitido' }); return false; }
  }
  return true;
}

function validOrigin(origin, host) { try { return !!origin && new URL(origin).host === host; } catch { return false; } }
