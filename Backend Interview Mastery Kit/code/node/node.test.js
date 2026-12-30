import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, createWriteStream } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import { pipeline } from 'node:stream/promises';
import { Readable, Writable } from 'node:stream';
import { mkdirSync } from 'node:fs';
import * as A from './async.js';
import * as S from './streams/streams.js';
import { countPrimesInWorker } from './workers.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const here = import.meta.dirname;
mkdirSync(join(here, '../.tmp'), { recursive: true });

test('async', async () => {
  const order = []; const api = (n, v, ms = 30) => async () => { order.push(`${n}+`); await wait(ms); order.push(`${n}-`); return v; };
  const mk = () => ({ getUser: api('u', { id: 1 }), getOrders: api('o', [1]), getProducts: api('p', [2]) });
  assert.deepEqual(await A.loadConcurrently(mk()), { user: { id: 1 }, orders: [1], products: [2] }); assert.deepEqual(order.slice(0, 3), ['u+', 'o+', 'p+']);
  order.length = 0; await A.loadSequentially(mk()); assert.deepEqual(order, ['u+', 'u-', 'o+', 'o-', 'p+', 'p-']);
  assert.deepEqual((await A.loadWhatWeCan({ ...mk(), getOrders: async () => { throw new Error(); } })).orders, []);
  let n = 0; assert.equal(await A.fetchWithRetry(async () => { if (++n < 3) throw new Error('x'); return 'ok'; }, 3, 1), 'ok'); assert.equal(n, 3);
  n = 0; await assert.rejects(A.fetchWithRetry(async () => { n++; throw new Error('x'); }, 3, 1)); assert.equal(n, 3);
  let run = 0, max = 0; const work = async (i) => { max = Math.max(max, ++run); await wait(2); run--; return i * 2; };
  const items = Array.from({ length: 100 }, (_, i) => i); assert.deepEqual(await A.mapWithLimit(items, 5, work), items.map((i) => i * 2)); assert.equal(max, 5);
  max = 0; assert.equal((await A.mapInBatches(items, 5, work)).length, 100); assert.equal(max, 5); assert.deepEqual(await A.runInOrder([async () => 1, async () => 2]), [1, 2]);
});
test('fetchJson', async () => {
  let hits = 0; const s = http.createServer((q, r) => { hits++; if (q.url === '/404') { r.statusCode = 404; return r.end(); } if (q.url === '/hang') return; if (hits < 3) { r.statusCode = 503; return r.end(); } r.end('{"ok":1}'); }).listen(0); await once(s, 'listening'); const u = `http://127.0.0.1:${s.address().port}`;
  assert.deepEqual(await A.fetchJson(u, { baseDelay: 1 }), { ok: 1 }); assert.equal(hits, 3);
  hits = 0; await assert.rejects(A.fetchJson(u + '/404', { baseDelay: 1 }), /404/); assert.equal(hits, 1);
  await assert.rejects(A.fetchJson(u + '/hang', { retries: 0, timeoutMs: 30 }), { name: 'TimeoutError' }); s.closeAllConnections(); s.close();
});
test('streams', async () => {
  const d = mkdtempSync(join(here, '../.tmp/s-')); const f = join(d, 'a.txt'); writeFileSync(f, 'héllo\nERROR one\nok\n'.repeat(5000));
  assert.equal((await S.countLines(f)).lines, 15000); let e = 0; await S.findErrors(f, () => { e++; }); assert.equal(e, 5000);
  await S.copyFile(f, join(d, 'b.txt')); assert.equal(readFileSync(join(d, 'b.txt'), 'utf8'), readFileSync(f, 'utf8'));
  const text = async (r) => { let t = ''; for await (const c of r) t += c; return t; };
  assert.equal(await text(S.numberStream(3)), '1\n2\n3\n'); assert.equal(await text(new S.CounterStream(3)), '1\n2\n3\n');
  const buf = Buffer.from('é😀x'); let out = ''; await pipeline(Readable.from([...buf].map((b) => Buffer.from([b]))), new S.UpperCaseTransform(), new Writable({ write(c, _, cb) { out += c; cb(); } })); assert.equal(out, 'É😀X');
  assert.deepEqual(await S.safeCopy(join(d, 'nope'), join(d, 'c')), { ok: false, code: 'ENOENT' }); assert.deepEqual(await S.safeCopy(f, join(d, 'c')), { ok: true });
  const slow = new S.SlowWritable({ highWaterMark: 1024 }); const p = await S.writeMany(slow, 5000); await once(slow, 'finish'); assert.ok(p > 10); assert.ok(slow.peakBuffered < 1100);
  const csv = join(d, 'big.csv'); const cw = createWriteStream(csv); await pipeline(Readable.from((function* () { yield 'id,name\n'; let s = ''; for (let i = 0; i < 1_000_000; i++) { s += `${i},user${i}\n`; if (i % 5000 === 4999) { yield s; s = ''; } } yield '1000000,last'; })()), cw);
  let saved = 0, sizes = new Set(), last, peak = 0; const total = await S.importCsv(csv, async (b) => { saved += b.length; sizes.add(b.length); last = b.at(-1); peak = Math.max(peak, process.memoryUsage().heapUsed); });
  assert.equal(total, 1_000_001); assert.equal(saved, total); assert.deepEqual([...sizes], [1000, 1]); assert.deepEqual(last, { id: '1000000', name: 'last' }); assert.ok(peak < 300e6, `heap ${peak}`);
  rmSync(d, { recursive: true });
});
test('worker keeps the loop free', async () => {
  let ticks = 0; const t = setInterval(() => ticks++, 5); assert.equal(await countPrimesInWorker(2_000_000), 148933); clearInterval(t); assert.ok(ticks > 10, `ticks ${ticks}`); await assert.rejects(countPrimesInWorker(-1), RangeError);
});
test('cluster, graceful shutdown, process errors', async () => {
  const start = async (file, env) => { const c = spawn(process.execPath, [join(here, file)], { env: { ...process.env, ...env } }); c.out = ''; c.stdout.on('data', (x) => { c.out += x; }); c.stderr.on('data', (x) => { c.out += x; }); return c; };
  const until = async (fn) => { for (let i = 0; i < 100; i++) { try { const v = await fn(); if (v) return v; } catch {} await wait(50); } throw new Error('timeout'); };
  const get = async (u) => (await fetch(u, { headers: { connection: 'close' } })).text();
  const c = await start('cluster-server.js', { WORKERS: '2', PORT: '39411' }); await until(() => get('http://127.0.0.1:39411'));
  const pids = new Set(); await until(async () => { pids.add(await get('http://127.0.0.1:39411')); return pids.size === 2; }); await get('http://127.0.0.1:39411/crash').catch(() => {}); await until(() => c.out.includes('starting a new one')); await until(async () => { pids.add(await get('http://127.0.0.1:39411')); return pids.size === 3; }); c.kill(); await once(c, 'exit');
  const g = await start('graceful-server.js', { PORT: '39412' }); await until(() => g.out.includes('listening')); const slow = fetch('http://127.0.0.1:39412/slow').then((r) => r.text()); await wait(100); g.kill('SIGTERM'); await wait(50); await assert.rejects(fetch('http://127.0.0.1:39412/new')); const [body, [code]] = await Promise.all([slow, once(g, 'exit')]); assert.equal(body, 'finished'); assert.equal(code, 0); assert.match(g.out, /closed cleanly/);
  for (const [a, origin] of [['throw', 'uncaughtException'], ['reject', 'unhandledRejection']]) { const x = spawn(process.execPath, [join(here, 'process-errors.js'), a]); let o = ''; x.stderr.on('data', (y) => { o += y; }); const [cd] = await once(x, 'close'); assert.equal(cd, 1); assert.match(o, new RegExp(`fatal ${origin}`)); }
});
