import { handleUpload } from '@vercel/blob/client';
import { guard } from '../lib/auth.js';
import { mediaPath } from '../lib/plans.js';
export default async function handler(req, res) {
  if (!guard(req, res)) return;
  if (req.method !== 'POST' || req.body?.type !== 'blob.generate-client-token') return res.status(400).json({ error: 'Solicitud inválida' });
  try {
    const result = await handleUpload({ request: req, body: req.body, onBeforeGenerateToken: async pathname => {
      if (!mediaPath(pathname)) throw new Error('Destino de archivo no permitido');
      return { addRandomSuffix: false, allowOverwrite: false, maximumSizeInBytes: 250 * 1024 * 1024, validUntil: Date.now() + 60 * 60 * 1000, allowedContentTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic', 'image/heif', 'video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'] };
    } });
    res.status(200).json(result);
  } catch { res.status(400).json({ error: 'No pudimos autorizar la subida del archivo.' }); }
}
