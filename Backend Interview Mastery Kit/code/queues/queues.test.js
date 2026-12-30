import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { JobQueue } from './job-queue.js';
import { CircuitBreaker } from './circuit-breaker.js';
import { claimDay, runOnce, scheduleDailyReport } from './scheduled.js';
import { createEmailQueue, queueOrderEmail, startEmailWorker } from './email-queue.js';
import { allowRequest, withRedisLock } from './redis-lock.js';
import { RedisStore } from '../api/src/utils/stores.js';
import { connectRedis, REDIS_URL } from '../lib/redis.mjs';
import { withPg } from '../lib/pg.mjs';
import Redis from 'ioredis';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test('job queue', async () => {
  const q = new JobQueue({ concurrency: 3, baseDelayMs: 2 }); let run = 0, max = 0, flaky = 0; const done = []; q.on('completed', (j) => done.push(j.id));
  q.process('ok', async () => { max = Math.max(max, ++run); await wait(5); run--; }); q.process('flaky', async () => { if (++flaky < 3) throw new Error('x'); }); q.process('bad', () => { throw new Error('always'); });
  for (let i = 0; i < 10; i++) q.add('ok', {}, { id: `j${i}` }); assert.equal(q.add('ok', {}, { id: 'j1' }), false); q.add('flaky', {}, { id: 'f' }); q.add('bad', {}, { id: 'b' }); await once(q, 'idle');
  assert.equal(max, 3); assert.equal(done.length, 11); assert.equal(flaky, 3); assert.deepEqual(q.deadLetters.map((d) => [d.job.id, d.job.attempts, d.error]), [['b', 3, 'always']]);
});
test('circuit breaker', async () => {
  let now = 0, calls = 0, ok = false; const b = new CircuitBreaker(async () => { calls++; await wait(1); if (!ok) throw new Error('down'); return 'up'; }, { failureThreshold: 2, resetAfterMs: 100, now: () => now });
  await assert.rejects(b.call(), /down/); await assert.rejects(b.call(), /down/); await assert.rejects(b.call(), /open/); assert.equal(calls, 2); now = 100; await assert.rejects(b.call(), /down/); assert.equal(b.state, 'open'); now = 200; ok = true; const r = await Promise.allSettled([b.call(), b.call(), b.call()]); assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1); assert.equal(calls, 4); assert.equal(b.state, 'closed');
});
test('cron and advisory lock', () => withPg(5464, async ({ pool }) => {
  let n = 0; const r = await Promise.all([1, 2, 3].map(() => runOnce(pool, 'x', async () => { n++; await wait(50); }))); assert.equal(n, 1); assert.equal(r.filter(Boolean).length, 1); await assert.rejects(runOnce(pool, 'x', async () => { throw new Error('e'); })); assert.equal(await runOnce(pool, 'x', async () => {}), true);
  await pool.query('CREATE TABLE job_runs (name text, day date, PRIMARY KEY (name, day))'); assert.deepEqual([await claimDay(pool, 'a', '2027-01-01'), await claimDay(pool, 'a', '2027-01-01')], [true, false]);
  let ran = 0; const t = scheduleDailyReport({ pool, runReport: async () => { ran++; }, expression: '* * * * * *' }); await wait(1600); await t.destroy(); assert.ok(ran >= 1);
}));
test('redis: store, lock, rate limit, bullmq', async (t) => {
  const redis = await connectRedis(); if (!redis) return t.skip('no Redis running'); await redis.flushdb();
  const s = new RedisStore(redis); assert.equal(await s.get('a'), null); await s.set('a', { b: 1 }, 10); assert.deepEqual(await s.get('a'), { b: 1 }); assert.deepEqual([await s.setIfAbsent('z', 1, 5), await s.setIfAbsent('z', 1, 5)], [true, false]); assert.deepEqual([await s.increment('i', 9), await s.increment('i', 9), await s.get('i')], [1, 2, 2]); assert.ok(await redis.ttl('i') > 0); await s.delete('a'); assert.equal(await s.get('a'), null);
  let n = 0; const l = await Promise.all([1, 2, 3].map(() => withRedisLock(redis, 'j', 1000, async () => { n++; await wait(20); }))); assert.equal(l.filter((x) => x.ran).length, 1); await withRedisLock(redis, 'k', 1000, async () => { await redis.set('lock:k', 'other'); }); assert.equal(await redis.get('lock:k'), 'other');
  const a = await Promise.all(Array.from({ length: 10 }, () => allowRequest(redis, 'u', 3, 200))); assert.equal(a.filter(Boolean).length, 3); await wait(220); assert.ok(await allowRequest(redis, 'u', 3, 200));
  const conn = () => new Redis(REDIS_URL, { maxRetriesPerRequest: null }); const c1 = conn(), c2 = conn(); const q = createEmailQueue(c1); const mails = []; let fail = true; const w = startEmailWorker({ connection: c2, store: s, sendEmail: async (m) => { if (fail) { fail = false; throw new Error('smtp'); } mails.push(m); } });
  await queueOrderEmail(q, { id: 7, email: 'a@x' }); await queueOrderEmail(q, { id: 7, email: 'a@x' }); await once(w, 'completed'); assert.equal(mails.length, 1); assert.equal(mails[0].idempotencyKey, 'order-confirmation-7'); await wait(50); await w.close(); await q.close(); await c1.quit(); await c2.quit(); await redis.quit();
});
