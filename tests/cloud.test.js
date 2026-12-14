import test from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB } from 'fake-indexeddb';
import { authorized, guard } from '../lib/auth.js';
import { savePlan, loadPlan, validatePlan } from '../lib/plans.js';
import { createCloud, readLegacy } from '../src/cloud-sync.js';

globalThis.indexedDB = indexedDB;
const base = () => ({ clients: [{ id: 'aq', name: 'Aquabon', ideas: [{ id: 'idea', body: 'Una idea' }] }], posts: [{ id: 'post', clientId: 'aq', caption: 'Texto', media: [] }], media: [] });
function mockStorage() {
  let current = null, etag = null, counter = 0;
  return {
    async get() { return current ? { stream: new Response(current).body, blob: { etag } } : null; },
    async put(path, content, options) {
      if ((current && !options.allowOverwrite) || (options.ifMatch && options.ifMatch !== etag)) throw Object.assign(new Error('already exists or stale'), { status: 409 });
      current = content; etag = 'revision-' + (++counter); return { etag };
    }
  };
}
function adapter(initial = { clients: [], posts: [], media: [] }) {
  let data = structuredClone(initial);
  const metadata = new Map(), statuses = [];
  const args = {
    store: { all: async () => structuredClone(data.media) },
    meta: async key => metadata.get(key),
    setMeta: async (key, value) => { metadata.set(key, value); },
    snapshot: () => structuredClone({ clients: data.clients, posts: data.posts }),
    hydrate: async next => { data = structuredClone(next); },
    status: s => statuses.push(s),
    upload: async () => {}
  };
  return { cloud: createCloud(args), metadata, statuses, get data() { return data; } };
}
const dbReady = db => new Promise((resolve, reject) => { db.onsuccess = () => resolve(db.result); db.onerror = () => reject(db.error); });
const transactionDone = t => new Promise((resolve, reject) => { t.oncomplete = resolve; t.onerror = () => reject(t.error); });

test('API authorization fails closed and checks the origin for writes', () => {
  const env = { TRAKA_USER: 'joaco', TRAKA_PASS: 'secreto' };
  const headers = { authorization: 'Basic ' + Buffer.from('joaco:secreto').toString('base64') };
  assert.equal(authorized({ headers }, env), true);
  assert.equal(authorized({ headers: {} }, env), false);
  assert.equal(authorized({ headers }, {}), false);
  assert.equal(authorized({ headers: { authorization: headers.authorization } }, { ...env, TRAKA_PASS: 'otra' }), false);
  const priorUser=process.env.TRAKA_USER, priorPass=process.env.TRAKA_PASS;
  Object.assign(process.env,env);
  try {
    let code=200;
    const res={setHeader(){},status(n){code=n;return this},json(){}};
    assert.equal(guard({method:'PUT',headers:{...headers,host:'traka.test',origin:'https://evil.test'}},res),false);
    assert.equal(code,403);
    assert.equal(guard({method:'PUT',headers:{...headers,host:'traka.test',origin:'https://traka.test'}},res),true);
  } finally {
    if(priorUser===undefined)delete process.env.TRAKA_USER;else process.env.TRAKA_USER=priorUser;
    if(priorPass===undefined)delete process.env.TRAKA_PASS;else process.env.TRAKA_PASS=priorPass;
  }
});
test('snapshot round trip preserves posts and ideas and refuses stale writers', async () => {
  const storage = mockStorage(), data = base();
  const first = await savePlan(storage, data, null);
  assert.deepEqual((await loadPlan(storage)).data.clients, data.clients);
  assert.deepEqual((await loadPlan(storage)).data.posts, data.posts);
  await assert.rejects(savePlan(storage, data, null));
  const second = await savePlan(storage, data, first.etag);
  assert.notEqual(first.etag, second.etag);
  await assert.rejects(savePlan(storage, data, first.etag));
  assert.equal(validatePlan({ ...data, media: [{ id: 'x', pathname: 'workspace/plan-v1.json' }] }), false);
  assert.equal(validatePlan({ ...data, posts: [{ ...data.posts[0], media: [{ id: 'missing' }] }] }), false);
});
test('new computers do not replace remote data; offline changes recover and conflicts survive reload', async () => {
  const storage = mockStorage();
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    if (options.method === 'PUT') {
      const request = JSON.parse(options.body);
      try { return Response.json(await savePlan(storage, request.data, request.etag)); }
      catch (error) { return Response.json({ error: 'Otra computadora guardó cambios' }, { status: 409 }); }
    }
    return Response.json(await loadPlan(storage));
  };
  const one = adapter(), two = adapter();
  try {
    await one.cloud.start(base);
    assert.equal((await loadPlan(storage)).data, null, 'default examples do not initialize a cloud plan');
    one.data.clients[0].name = 'Aquabon actualizado';
    one.cloud.mark(); await one.cloud.sync();
    assert.equal(one.cloud.pending, false);
    await two.cloud.start(base);
    assert.equal(two.data.clients[0].name, 'Aquabon actualizado');
    one.data.posts[0].caption = 'Guardado desde equipo 1'; one.cloud.mark(); await one.cloud.sync();
    two.data.posts[0].caption = 'Cambio de equipo 2'; two.cloud.mark(); await two.cloud.sync();
    assert.equal(two.cloud.pending, true);
    assert.equal(two.statuses.at(-1).conflict, true);
    assert.equal((await loadPlan(storage)).data.posts[0].caption, 'Guardado desde equipo 1');
    const { backup } = await two.cloud.refresh({ preserve: true });
    assert.equal(backup.posts[0].caption, 'Cambio de equipo 2');
    assert.equal(two.data.posts[0].caption, 'Guardado desde equipo 1');
    assert.equal(two.metadata.get('conflictBackup').posts[0].caption, 'Cambio de equipo 2');
    globalThis.fetch = async () => { throw new Error('Sin conexión'); };
    two.data.clients[0].name = 'Cambio sin internet'; two.cloud.mark(); await two.cloud.sync();
    assert.equal(two.cloud.pending, true);
    assert.equal(two.data.clients[0].name, 'Cambio sin internet');
  } finally { one.cloud.close(); two.cloud.close(); globalThis.fetch = oldFetch; }
});
test('migration keeps the entire original database and transfers media, ideas and texts', async () => {
  const request = indexedDB.open('traka-contenidos', 1);
  request.onupgradeneeded = () => ['clients', 'posts', 'media'].forEach(name => request.result.createObjectStore(name, { keyPath: 'id' }));
  const db = await dbReady(request), original = base();
  original.media.push({ id: 'photo', type: 'image/png', name: 'foto.png', blob: new Blob(['image bytes'], { type: 'image/png' }) });
  original.posts[0].media.push({ id: 'photo', kind: 'image' });
  const tx = db.transaction(['clients','posts','media'], 'readwrite');
  for (const store of ['clients','posts','media']) original[store].forEach(item => tx.objectStore(store).put(item));
  await transactionDone(tx); db.close();
  const oldFetch = globalThis.fetch;
  const storage = mockStorage(); let uploads = 0;
  globalThis.fetch = async (url, options = {}) => {
    if (options.method === 'HEAD') return new Response(null, { status: 404 });
    if (options.method === 'PUT') { const req = JSON.parse(options.body); return Response.json(await savePlan(storage, req.data, req.etag)); }
    return Response.json(await loadPlan(storage));
  };
  const data = { clients: [], posts: [], media: [] }, metadata = new Map();
  const cloud = createCloud({ store: { all: async () => data.media }, meta: async k => metadata.get(k), setMeta: async (k,v) => metadata.set(k,v), snapshot: () => ({ clients: data.clients, posts: data.posts }), hydrate: async next => Object.assign(data, next), status() {}, upload: async () => uploads++ });
  try {
    await cloud.start(base); await cloud.sync();
    assert.equal(uploads, 1);
    const saved = await loadPlan(storage);
    assert.equal(saved.data.clients[0].ideas[0].body, 'Una idea');
    assert.match(saved.data.media[0].pathname, /^media\/[a-f0-9]{64}$/);
    assert.equal(metadata.get('legacyMigrated'), true);
    const legacy = await readLegacy();
    assert.equal(await legacy.media[0].blob.text(), 'image bytes');
    assert.equal(legacy.posts[0].caption, 'Texto');
  } finally { cloud.close(); globalThis.fetch = oldFetch; }
});
