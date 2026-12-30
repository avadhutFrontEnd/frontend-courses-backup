import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createHandler } from './sqs-handler.js';
import { createApiClient } from './api-client.js';
import { verifyWebhook } from './webhook.js';
test('sqs partial batch', async () => { const h = createHandler({ logger: { error() {} }, processMessage: async (b) => { if (b.bad) throw new Error('x'); } }); assert.deepEqual(await h({ Records: [{ messageId: 'a', body: '{}' }, { messageId: 'b', body: '{"bad":1}' }, { messageId: 'c', body: 'nojson' }] }), { batchItemFailures: [{ itemIdentifier: 'b' }, { itemIdentifier: 'c' }] }); });
test('client refreshes once', async () => {
  let valid = 'new', refreshes = 0, ok = true, out = 0; const fetchFn = async (u, o) => { await new Promise((r) => setTimeout(r, 3)); if (u.endsWith('/refresh')) { refreshes++; return ok ? Response.json({ data: { accessToken: valid } }) : new Response('', { status: 401 }); } return new Response('', { status: o.headers.Authorization === `Bearer ${valid}` ? 200 : 401 }); };
  const c = createApiClient({ baseUrl: 'http://x', fetchFn, onLoggedOut: () => { out++; } }); c.setToken('old'); const r = await Promise.all(Array.from({ length: 10 }, () => c.request('/a'))); assert.ok(r.every((x) => x.status === 200)); assert.equal(refreshes, 1); valid = 'z'; ok = false; await assert.rejects(c.request('/a')); assert.equal(out, 1);
});
test('webhook', () => { const t = '1000', b = Buffer.from('{}'), secret = 's'; const signature = createHmac('sha256', secret).update('1000.{}').digest('hex'); const a = { rawBody: b, signature, timestamp: t, secret, now: 1000_000 }; assert.ok(verifyWebhook(a)); assert.ok(!verifyWebhook({ ...a, rawBody: Buffer.from('{ }') })); assert.ok(!verifyWebhook({ ...a, now: 2000_000 })); assert.ok(!verifyWebhook({ ...a, signature: 'zz' })); });
