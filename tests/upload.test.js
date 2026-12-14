import test from 'node:test';
import assert from 'node:assert/strict';
import { createUploadHandler } from '../api/upload.js';

test('private upload issuance works without a permanent read-write token', async () => {
  const prior = { user: process.env.TRAKA_USER, pass: process.env.TRAKA_PASS, key: process.env.BLOB_WEBHOOK_PUBLIC_KEY, rw: process.env.BLOB_READ_WRITE_TOKEN };
  process.env.TRAKA_USER = 'test'; process.env.TRAKA_PASS = 'test';
  process.env.BLOB_WEBHOOK_PUBLIC_KEY = 'test-webhook-public-key';
  delete process.env.BLOB_READ_WRITE_TOKEN;
  const auth = 'Basic ' + Buffer.from('test:test').toString('base64');
  const pathname = 'media/' + 'a'.repeat(64);
  let issued;
  const handler = createUploadHandler({ issue: async options => {
    issued = options;
    return {
      delegationToken: Buffer.from(JSON.stringify({ ...options, storeId: 'test-store' })).toString('base64url') + '.test-signature',
      clientSigningToken: Buffer.alloc(32, 1).toString('base64url'),
      validUntil: options.validUntil,
    };
  } });
  const response = () => ({ code: null, body: null, setHeader(){}, status(code){ this.code=code; return this; }, json(body){ this.body=body; return this; } });
  try {
    for (const multipart of [false, true]) {
      const res=response();
      await handler({ method:'POST', headers:{ authorization:auth, origin:'https://traka.test', host:'traka.test' }, body:{ type:'blob.generate-presigned-url', payload:{ pathname, multipart } } },res);
      assert.equal(res.code,200);
      assert.equal(res.body.type,'blob.generate-presigned-url');
      assert.ok(res.body.presignedUrlPayload.signature);
      assert.equal(issued.pathname,pathname);
      assert.deepEqual(issued.operations,['put']);
      assert.equal(issued.maximumSizeInBytes,250*1024*1024);
      assert.equal(res.body.presignedUrlPayload.params['vercel-blob-allow-overwrite'],'false');
    }
    const denied=response();
    await handler({method:'POST',headers:{origin:'https://traka.test',host:'traka.test'},body:{}},denied);
    assert.equal(denied.code,401);
    const foreign=response();
    await handler({method:'POST',headers:{authorization:auth,origin:'https://evil.test',host:'traka.test'},body:{}},foreign);
    assert.equal(foreign.code,403);
  } finally {
    for(const [name,value] of [['TRAKA_USER',prior.user],['TRAKA_PASS',prior.pass],['BLOB_WEBHOOK_PUBLIC_KEY',prior.key],['BLOB_READ_WRITE_TOKEN',prior.rw]]){if(value===undefined)delete process.env[name];else process.env[name]=value;}
  }
});
