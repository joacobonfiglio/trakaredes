import { handleUploadPresigned } from '@vercel/blob/client';
import { issueSignedToken } from '@vercel/blob';
import { guard } from '../lib/auth.js';
import { mediaPath } from '../lib/plans.js';

// The connected store uses OIDC. The legacy handleUpload helper requires a
// permanent read-write key, while presigned uploads support this connection.
export function createUploadHandler({ issue = issueSignedToken } = {}) {
  return async function handler(req, res) {
    if (!guard(req, res)) return;
    if (req.method !== 'POST' || req.body?.type !== 'blob.generate-presigned-url') return res.status(400).json({ error: 'Solicitud inválida' });
    try {
      const result = await handleUploadPresigned({
        request: req,
        body: req.body,
        getSignedToken: async pathname => {
          if (!mediaPath(pathname)) throw new Error('Destino de archivo no permitido');
          const token = await issue({
            pathname,
            operations: ['put'],
            maximumSizeInBytes: 250 * 1024 * 1024,
            validUntil: Date.now() + 60 * 60 * 1000,
            allowedContentTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic', 'image/heif', 'video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'],
          });
          return { token, urlOptions: { addRandomSuffix: false, allowOverwrite: false } };
        },
      });
      return res.status(200).json(result);
    } catch (error) {
      console.error('Upload authorization failed', { name: error.name, code: error.code });
      return res.status(503).json({ error: 'No pudimos autorizar la subida. Tus archivos siguen guardados en este navegador. Reintentá en unos segundos.' });
    }
  };
}
export default createUploadHandler();
