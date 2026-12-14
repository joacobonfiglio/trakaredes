import { get } from '@vercel/blob';
import { Readable } from 'node:stream';
import { guard } from '../lib/auth.js';
import { mediaPath } from '../lib/plans.js';
export default async function handler(req, res) {
  if (!guard(req, res)) return;
  if (!['GET', 'HEAD'].includes(req.method) || !mediaPath(req.query.path)) return res.status(400).end();
  try {
    const item = await get(req.query.path, { access: 'private', ...(req.headers.range ? { headers: { Range: req.headers.range } } : {}) });
    if (!item) return res.status(404).end();
    for (const header of ['content-type','content-length','content-range','accept-ranges']) { const v = item.headers.get(header); if (v) res.setHeader(header, v); }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(item.headers.has('content-range') ? 206 : 200);
    if (req.method === 'HEAD') { await item.stream.cancel(); return res.end(); }
    Readable.fromWeb(item.stream).on('error', () => res.destroy()).pipe(res);
  } catch { res.status(503).end(); }
}
