import { next } from '@vercel/functions';

// Acceso con usuario y contraseña (Basic Auth) para toda la herramienta.
// Las credenciales se configuran en Vercel → Settings → Environment Variables:
//   TRAKA_USER y TRAKA_PASS
export default function proxy(request) {
  const user = process.env.TRAKA_USER;
  const pass = process.env.TRAKA_PASS;

  if (!user || !pass) {
    return new Response(
      'Falta configurar TRAKA_USER y TRAKA_PASS en Vercel (Settings → Environment Variables) y volver a desplegar.',
      { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
    );
  }

  const header = request.headers.get('authorization') || '';
  if (header.startsWith('Basic ')) {
    let decoded = '';
    try {
      const bin = atob(header.slice(6));
      decoded = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    } catch (e) {}
    const i = decoded.indexOf(':');
    if (i > -1 && same(decoded.slice(0, i), user) && same(decoded.slice(i + 1), pass)) {
      return next();
    }
  }

  return new Response('Acceso restringido', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="Traka Contenidos", charset="UTF-8"',
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
}

// Comparación en tiempo constante para no filtrar pistas sobre la contraseña
function same(a, b) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}
