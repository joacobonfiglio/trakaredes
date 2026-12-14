import { uploadMedia } from './blob-upload.js';
export async function readLegacy() {
  if (indexedDB.databases && !(await indexedDB.databases()).some(db => db.name === 'traka-contenidos')) return null;
  const db = await new Promise((resolve, reject) => { const r = indexedDB.open('traka-contenidos'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  try {
    if (!['clients','posts','media'].every(s => db.objectStoreNames.contains(s))) return null;
    const read = s => new Promise((resolve, reject) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    const [clients, posts, media] = await Promise.all(['clients','posts','media'].map(read));
    return clients.length || posts.length ? { clients, posts, media } : null;
  } finally { db.close(); }
}
export function createCloud({ store, meta, setMeta, snapshot, hydrate, status, upload = uploadMedia }) {
  let etag = null, dirty = false, seq = 0, started = false, conflict = false, checking = false, busy = false, timer;
  let mediaIndex = new Map(), migrationPending = false;
  const pathFor = m => '/api/media?path=' + encodeURIComponent(m.pathname);
  const read = async () => {
    const response = await fetch('/api/plan', { cache: 'no-store' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'No se pudo abrir la nube.');
    return result;
  };
  const info = (text, error = false) => status({ text, error, dirty, conflict, busy });
  const mark = () => {
    if (!started) return;
    dirty = true; seq++;
    setMeta('cloudDirty', true).catch(() => {});
    info(conflict?'Hay otra versión en la nube. Descargá una copia y actualizá para recuperarla.':'Cambios pendientes…',conflict);
    clearTimeout(timer); timer = setTimeout(() => sync(), 900);
  };
  const mediaBlob = async m => {
    if (m.blob) return m.blob;
    if (!m.pathname) throw new Error('Falta un archivo local. Conservá tu copia de seguridad.');
    const response = await fetch(pathFor(m));
    if (!response.ok) throw new Error('No se pudo descargar un archivo de la nube.');
    return response.blob();
  };
  async function sync() {
    clearTimeout(timer);
    if (!started || busy || !dirty || conflict) return;
    busy = true; const version = seq; info('Guardando en la nube…');
    try {
      if (checking) {
        const remote = await read();
        if (remote.etag !== etag) { conflict = true; throw new Error('Hay cambios desde otra computadora. Descargá una copia antes de actualizar.'); }
        checking = false;
      }
      const data = snapshot();
      data.posts=data.posts.map(p=>({...p,media:p.media||[]}));
      const allMedia = await store.all('media');
      const referenced = new Set(data.posts.flatMap(p => (p.media || []).map(m => m.id)).concat(data.clients.filter(c => c.avatar).map(c => c.avatar.id)));
      const metadata = [];
      for (const id of referenced) {
        const m = allMedia.find(m => m.id === id);
        if (!m) throw new Error('No encontramos uno de los archivos. Descargá una copia antes de cerrar.');
        let pathname = m.pathname;
        if (m.blob) {
          const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await m.blob.arrayBuffer()))].map(x => x.toString(16).padStart(2, '0')).join('');
          pathname = 'media/' + hash;
          if (mediaIndex.get(id)?.pathname !== pathname) {
            const existing = await fetch('/api/media?path=' + encodeURIComponent(pathname), { method: 'HEAD' });
            if (existing.status === 404) await upload(pathname, m.blob);
            else if (!existing.ok) throw new Error('No pudimos comprobar un archivo en la nube.');
          }
        }
        if (!pathname) throw new Error('Un archivo no se pudo sincronizar. Reintentá el guardado.');
        const record = { id, pathname, type: m.type || m.blob?.type, name: m.name, size: m.size || m.blob?.size };
        metadata.push(record); mediaIndex.set(id, record);
      }
      const response = await fetch('/api/plan', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { ...data, media: metadata }, etag }) });
      const result = await response.json();
      if (response.status === 409) conflict = true;
      if (!response.ok) throw new Error(result.error || 'No se pudo guardar en la nube.');
      etag = result.etag; await setMeta('cloudEtag', etag);
      if (migrationPending) { await setMeta('legacyMigrated', true); await setMeta('conflictBackup', null); migrationPending = false; }
      if (seq === version) { dirty = false; await setMeta('cloudDirty', false); }
      info(dirty ? 'Cambios pendientes…' : 'Guardado en la nube');
    } catch (error) { info(error.message || 'Sin conexión. Tus cambios siguen en este navegador.', true); }
    finally { busy = false; if (seq !== version && !conflict) timer = setTimeout(() => sync(), 900); }
  }
  return {
    mark, sync, mediaBlob, pathFor,
    close() { clearTimeout(timer); started=false; },
    get pending() { return dirty || busy; },
    async start(fallback) {
      const local = { ...snapshot(), media: await store.all('media') };
      etag = (await meta('cloudEtag')) || null;
      const localDirty = await meta('cloudDirty');
      let legacy = (await meta('conflictBackup')) || (!(await meta('legacyMigrated')) ? await readLegacy() : null);
      try {
        const remote = await read();
        mediaIndex = new Map((remote.data?.media || []).map(m => [m.id, m]));
        if (localDirty && (local.clients.length || local.posts.length)) {
          dirty = true;
          if (etag !== remote.etag) conflict = true;
          await hydrate(local);
        } else {
          etag = remote.etag; await setMeta('cloudEtag', etag);
          if (remote.data) await hydrate(remote.data);
          else if (legacy) { await hydrate(legacy); dirty = true; migrationPending = true; legacy = null; }
          else await hydrate(local.clients.length ? local : fallback());
        }
        started = true;
        info(conflict ? 'Tenés cambios locales y otra versión en la nube. Descargá una copia antes de actualizar.' : dirty ? 'Trasladando contenidos a la nube…' : remote.data ? 'Guardado en la nube' : 'Listo para guardar en la nube', conflict);
        if (dirty && !conflict) { await setMeta('cloudDirty', true); timer = setTimeout(() => sync(), 100); }
        return { legacy };
      } catch (error) {
        checking = true;
        await hydrate(local.clients.length ? local : legacy || fallback());
        if (!local.clients.length && legacy) { migrationPending = true; legacy = null; dirty = true; }
        else dirty = !!localDirty;
        started = true;
        info(error.message, true);
        return { legacy };
      }
    },
    async refresh({preserve=false}={}) {
      if (busy) throw new Error('Esperá a que termine el guardado antes de actualizar.');
      if(dirty&&!preserve)throw new Error('Descargá una copia antes de actualizar.');
      const remote = await read();
      const backup=dirty?{...snapshot(),media:await store.all('media')}:null;
      if(backup)await setMeta('conflictBackup',backup);
      if (remote.data) {
        started = false;
        try { await hydrate(remote.data); etag = remote.etag; await setMeta('cloudEtag', etag); mediaIndex = new Map(remote.data.media.map(m => [m.id, m])); }
        finally { started = true; }
        dirty=false;conflict=false;checking=false;await setMeta('cloudDirty',false);
      }
      info('Guardado en la nube');
      return {backup};
    },
    importingLegacy() { migrationPending = true; mark(); }
  };
}
