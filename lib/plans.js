import { randomUUID } from 'node:crypto';
export const PLAN_PATH = 'workspace/plan-v1.json';
export const mediaPath = value => typeof value === 'string' && /^media\/[a-f0-9]{64}$/.test(value);
export function validatePlan(data) {
  if (!data || !Array.isArray(data.clients) || !Array.isArray(data.posts) || !Array.isArray(data.media)) return false;
  if (data.clients.length > 2000 || data.posts.length > 20000 || data.media.length > 100000) return false;
  const ids = new Set();
  for (const c of data.clients) { if (!c || typeof c.id !== 'string' || typeof c.name !== 'string' || ids.has(c.id)) return false; ids.add(c.id); }
  const media = new Set();
  for (const m of data.media) { if (!m || typeof m.id !== 'string' || !mediaPath(m.pathname) || media.has(m.id)) return false; media.add(m.id); }
  const posts = new Set();
  for (const p of data.posts) { if (!p || typeof p.id !== 'string' || !ids.has(p.clientId) || posts.has(p.id) || !Array.isArray(p.media) || p.media.some(m => !media.has(m.id))) return false; posts.add(p.id); }
  return data.clients.every(c => !c.avatar || media.has(c.avatar.id));
}
export async function loadPlan(storage) {
  const item = await storage.get(PLAN_PATH, { access: 'private', useCache: false });
  if (!item) return { data: null, etag: null };
  return { data: JSON.parse(await new Response(item.stream).text()), etag: item.blob.etag };
}
export async function savePlan(storage, data, etag) {
  if (!validatePlan(data)) throw Object.assign(new Error('Datos de contenidos inválidos'), { status: 400 });
  const payload = JSON.stringify({ ...data, version: 1, savedAt: new Date().toISOString(), nonce: randomUUID() });
  if (Buffer.byteLength(payload) > 3000000) throw Object.assign(new Error('El plan supera el tamaño permitido'), { status: 413 });
  const result = await storage.put(PLAN_PATH, payload, { access: 'private', addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: 60, ...(etag ? { ifMatch: etag, allowOverwrite: true } : { allowOverwrite: false }) });
  return { etag: result.etag };
}
