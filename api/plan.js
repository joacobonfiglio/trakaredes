import * as storage from '@vercel/blob';
import { guard } from '../lib/auth.js';
import { loadPlan, savePlan } from '../lib/plans.js';
export default async function handler(req, res) {
  if (!guard(req, res)) return;
  try {
    if (req.method === 'GET') return res.status(200).json(await loadPlan(storage));
    if (req.method !== 'PUT') return res.status(405).json({ error: 'Método no permitido' });
    if (!req.body || (req.body.etag !== null && typeof req.body.etag !== 'string')) return res.status(400).json({ error: 'Versión inválida' });
    return res.status(200).json(await savePlan(storage, req.body.data, req.body.etag));
  } catch (error) {
    if (error instanceof storage.BlobPreconditionFailedError || /already exists/i.test(error.message)) return res.status(409).json({ error: 'Hay cambios guardados desde otra computadora. Descargá una copia antes de actualizar la página.' });
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Cloud plan failed', error.name);
    return res.status(503).json({ error: 'No se pudo acceder a la nube. Tus cambios se conservan en este navegador. Reintentá sin cerrar la página.' });
  }
}
