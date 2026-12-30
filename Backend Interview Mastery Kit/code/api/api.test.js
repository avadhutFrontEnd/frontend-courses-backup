import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import pg from 'pg';
import { withPg } from '../lib/pg.mjs';
import { createApp } from './src/app.js';
import { loadConfig } from './src/config.js';
import { createPool, waitForDatabase } from './src/db/pool.js';
import { withTransaction } from './src/db/transaction.js';
import { MemoryStore } from './src/utils/stores.js';
import { createIdempotency } from './src/middleware/idempotency.js';
import { createFixedWindowLimiter } from './src/middleware/rateLimit.js';
import { createErrorHandler } from './src/middleware/errorHandler.js';
import { requestContext } from './src/middleware/requestLogger.js';
import { requirePermission } from './src/middleware/authorize.js';
import { accessCookie, authenticateCookie, checkOrigin } from './src/middleware/csrf.js';
import cookieParser from 'cookie-parser';
import { bookRoom, reserveNights, takeOne } from './src/bookings/booking.service.js';
import { createOrder, relayOutbox } from './src/orders/order.service.js';
import { createPaymentService } from './src/payments/payment.service.js';
import { getProductCached, singleFlight, updatePrice } from './src/products/product.routes.js';
import { updateNameIfUnchanged } from './src/users/user.repository.js';
import { signAccessToken } from './src/auth/tokens.js';

const secret = 'x'.repeat(40);
const config = { JWT_SECRET: secret, CORS_ORIGIN: 'http://web', BCRYPT_ROUNDS: 4, RATE_LIMIT: 100000, AUTH_RATE_LIMIT: 100000, PUBLIC_URL: 'http://cdn' };
const uploadDir = join(import.meta.dirname, '../.tmp/uploads');
let pool, url, stopPg, app, release, finished, mails, logs, charges, gatewayMode, admin, userToken, uid;
const logger = Object.fromEntries(['info', 'warn', 'error'].map((l) => [l, (o, m) => logs.push({ l, m, ...o })]));
const reg = { name: 'Asha', email: 'Asha@X.com', phone: '+919876543210', password: 'correct horse 1' };
const auth = (r, t) => r.set('Authorization', `Bearer ${t}`);
const cookie = (res) => res.headers['set-cookie'].find((c) => c.startsWith('refresh_token')).split(';')[0];

before(async () => {
  mails = []; logs = []; charges = []; gatewayMode = 'ok';
  await new Promise((ready, fail) => {
    finished = withPg(5461, async (ctx) => { ({ pool, url, stop: stopPg } = ctx); ready(); await new Promise((r) => { release = r; }); }); finished.catch(fail);
  });
  const seen = new Set();
  const gateway = { charge: async ({ idempotencyKey, amount }) => {
    await new Promise((r) => setTimeout(r, 30));
    if (gatewayMode === 'decline') return { approved: false, id: 'd' };
    if (!seen.has(idempotencyKey)) { seen.add(idempotencyKey); charges.push(amount); }
    if (gatewayMode === 'timeout') throw new Error('ETIMEDOUT');
    return { approved: true, id: 'c1' };
  } };
  app = createApp({ pool, store: new MemoryStore(), mailer: { send: async (m) => { mails.push(m); } }, gateway, logger, config, uploadDir });
  const { rows } = await pool.query("INSERT INTO users(name,email,role) VALUES ('Root','root@x.com','admin') RETURNING id, role"); admin = signAccessToken(rows[0], secret);
  await pool.query("INSERT INTO products(name,category,price,stock) SELECT 'P'||g, CASE WHEN g%2=0 THEN 'electronics' ELSE 'books' END, g*500, 1 FROM generate_series(1,100) g");
});
after(async () => { release?.(); await finished; rmSync(uploadDir, { recursive: true, force: true }); });

test('register, validation, login', async () => {
  const r = await request(app).post('/api/auth/register').send(reg).expect(201); uid = r.body.data.id; assert.equal(r.body.data.password_hash, undefined); assert.equal(r.body.data.email, 'asha@x.com');
  await request(app).post('/api/auth/register').send({ ...reg, email: 'ASHA@x.com' }).expect(409);
  const bad = await request(app).post('/api/auth/register').send({ ...reg, email: 'no', phone: '123', role: 'admin', password: 'short' }).expect(400); assert.deepEqual(new Set(bad.body.error.details.map((d) => d.field)), new Set(['email', 'phone', 'password', '']));
  await request(app).post('/api/auth/register').set('Content-Type', 'application/json').send('{bad').expect(400); await request(app).post('/api/auth/register').expect(400);
  const a = await request(app).post('/api/auth/login').send({ email: reg.email, password: 'wrong' }).expect(401); const b = await request(app).post('/api/auth/login').send({ email: 'none@x.com', password: 'wrong' }).expect(401); assert.equal(a.body.error.message, b.body.error.message);
  const ok = await request(app).post('/api/auth/login').send({ email: reg.email, password: reg.password }).expect(200); userToken = ok.body.data.accessToken; assert.match(ok.headers['set-cookie'][0], /HttpOnly; Secure; SameSite=Strict/);
});
test('jwt errors', async () => {
  const get = (h) => { const r = request(app).get(`/api/users/${uid}`); return h ? r.set('Authorization', h) : r; };
  await get().expect(401); await get('Bearer junk').expect(401); await get('Basic abc').expect(401);
  const o = { issuer: 'shop-api', audience: 'shop-web', subject: String(uid) };
  await get(`Bearer ${jwt.sign({ role: 'admin' }, secret, { ...o, expiresIn: -1 })}`).expect(401); await get(`Bearer ${jwt.sign({ role: 'admin' }, 'other-secret', o)}`).expect(401); await get(`Bearer ${jwt.sign({}, null, { ...o, algorithm: 'none' })}`).expect(401); await get(`Bearer ${jwt.sign({}, secret, { ...o, audience: 'z' })}`).expect(401);
  await get(`bearer ${userToken}`).expect(200);
});
test('users crud, roles, pagination', async () => {
  await auth(request(app).get('/api/users'), userToken).expect(403); await auth(request(app).get('/api/users/1'), userToken).expect(403); await auth(request(app).get('/api/users/abc'), admin).expect(400); await auth(request(app).get('/api/users/99999'), admin).expect(404); await auth(request(app).get('/api/users/99999999999'), admin).expect(400);
  const c = await auth(request(app).post('/api/users'), admin).send({ name: 'Bob', email: 'bob@x.com' }).expect(201); assert.match(c.headers.location, /\/api\/users\/\d+/);
  await auth(request(app).put(c.headers.location), admin).send({ name: 'Bobby', email: 'root@x.com' }).expect(409); const up = await auth(request(app).put(c.headers.location), admin).send({ name: 'Bobby', email: 'bobby@x.com' }).expect(200); assert.equal(up.body.data.name, 'Bobby'); await auth(request(app).delete(c.headers.location), admin).expect(204); await auth(request(app).delete(c.headers.location), admin).expect(404);
  await pool.query("INSERT INTO users(name,email) SELECT 'u'||g, 'u'||g||'@y.com' FROM generate_series(1,98) g");
  const p = await auth(request(app).get('/api/users?page=2&limit=10'), admin).expect(200); assert.equal(p.body.data.length, 10); const { data, ...meta } = p.body; assert.deepEqual(meta, { success: true, page: 2, limit: 10, totalRecords: 100, totalPages: 10 }); await auth(request(app).get('/api/users?limit=1000'), admin).expect(400);
  await request(app).get('/nope').expect(404);
});
test('refresh rotation, reuse, races, logout', async () => {
  const login = () => request(app).post('/api/auth/login').send({ email: reg.email, password: reg.password }).expect(200); const ref = (c) => request(app).post('/api/auth/refresh').set('Cookie', c);
  const c1 = cookie(await login()); const c2 = cookie(await ref(c1).expect(200)); const c3 = cookie(await ref(c2).expect(200)); await ref(c1).expect(401); await ref(c3).expect(401); await request(app).post('/api/auth/refresh').expect(401);
  const d = cookie(await login()); const rs = await Promise.all([ref(d), ref(d), ref(d)]); assert.equal(rs.filter((r) => r.status === 200).length, 1);
  const l = await login(); const t = l.body.data.accessToken; await auth(request(app).post('/api/auth/logout'), t).set('Cookie', cookie(l)).expect(204); await auth(request(app).get(`/api/users/${uid}`), t).expect(401); await ref(cookie(l)).expect(401);
});
test('forgot, reset, otp, lockout', async () => {
  const live = cookie(await request(app).post('/api/auth/login').send({ email: reg.email, password: reg.password }));
  const a = await request(app).post('/api/auth/forgot-password').send({ email: reg.email }).expect(202); const b = await request(app).post('/api/auth/forgot-password').send({ email: 'no@x.com' }).expect(202); assert.deepEqual(a.body, b.body); assert.equal(mails.length, 1);
  const token = mails[0].token; const next = 'a brand new pass'; await request(app).post('/api/auth/reset-password').send({ token, password: next }).expect(204); await request(app).post('/api/auth/reset-password').send({ token, password: next }).expect(400); await request(app).post('/api/auth/refresh').set('Cookie', live).expect(401); await request(app).post('/api/auth/login').send({ email: reg.email, password: next }).expect(200);
  await auth(request(app).post('/api/auth/email-otp'), userToken).expect(202); const code = mails.at(-1).code; const v = (c) => auth(request(app).post('/api/auth/email-otp/verify'), userToken).send({ code: c }); const wrong = code === '000000' ? '111111' : '000000'; await v(wrong).expect(400); await v(code).expect(204); await v(code).expect(400);
  await auth(request(app).post('/api/auth/email-otp'), userToken).expect(202); await Promise.all(Array.from({ length: 5 }, () => v(wrong))); await v(mails.at(-1).code).expect(400);
  for (let i = 0; i < 5; i++) await request(app).post('/api/auth/login').send({ email: 'u1@y.com', password: 'bad' }).expect(401); await request(app).post('/api/auth/login').send({ email: 'u1@y.com', password: 'bad' }).expect(429);
});
test('products: filter, sort, injection, cache', async () => {
  const r = await request(app).get('/api/products?category=electronics&minPrice=1000&maxPrice=50000&sort=price&page=1&limit=20').expect(200); assert.equal(r.body.totalRecords, 50); assert.equal(r.body.data.length, 20); assert.equal(r.body.data[0].price, 1000);
  await request(app).get('/api/products?sort=price;DROP TABLE users').expect(400); await request(app).get('/api/products?minPrice=9&maxPrice=1').expect(400); const inj = await request(app).get('/api/products').query({ category: "x' OR '1'='1" }).expect(200); assert.equal(inj.body.totalRecords, 0);
  await request(app).get('/api/products/1').expect(200); await pool.query('UPDATE products SET price = 7 WHERE id = 1'); assert.equal((await request(app).get('/api/products/1')).body.data.price, 500); await auth(request(app).patch('/api/products/1/price'), admin).send({ price: 9 }).expect(204); assert.equal((await request(app).get('/api/products/1')).body.data.price, 9); await request(app).get('/api/products/5555').expect(404);
  const broken = { get: async () => { throw new Error('down'); }, set: async () => { throw new Error('down'); } }; assert.equal((await getProductCached({ db: pool, store: broken, logger }, 1)).price, 9);
  let n = 0; await Promise.all(Array.from({ length: 50 }, () => singleFlight('k', async () => { n++; await new Promise((x) => setTimeout(x, 5)); }))); assert.equal(n, 1);
});
test('upload', async () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(50)]); const post = (b, o) => auth(request(app).post('/api/uploads/images'), userToken).attach('image', b, o);
  const r = await post(png, { filename: '../../evil.png', contentType: 'image/png' }).expect(201); assert.match(r.body.data.url, /^http:\/\/cdn\/uploads\/[0-9a-f-]{36}\.png$/); await request(app).get(new URL(r.body.data.url).pathname).expect(200);
  await post(Buffer.from('<script>'), { filename: 'a.png', contentType: 'image/png' }).expect(400); await post(png, { filename: 'a.txt', contentType: 'text/plain' }).expect(400); await post(Buffer.alloc(3e6), { filename: 'a.png', contentType: 'image/png' }).expect(413); await auth(request(app).post('/api/uploads/images'), userToken).expect(400);
});
test('orders: transaction, rollback, stock race, ownership, outbox', async () => {
  const o = await auth(request(app).post('/api/orders'), userToken).send({ items: [{ productId: 10, quantity: 1 }, { productId: 4, quantity: 1 }] }).expect(201); assert.equal(o.body.data.totalAmount, '7000.00');
  const before = (await pool.query('SELECT count(*)::int n FROM orders')).rows[0].n; await auth(request(app).post('/api/orders'), userToken).send({ items: [{ productId: 12, quantity: 1 }, { productId: 14, quantity: 5 }] }).expect(409); assert.equal((await pool.query('SELECT stock FROM products WHERE id=12')).rows[0].stock, 1); assert.equal((await pool.query('SELECT count(*)::int n FROM orders')).rows[0].n, before);
  const race = await Promise.allSettled(Array.from({ length: 10 }, () => createOrder(pool, { userId: uid, items: [{ productId: 20, quantity: 1 }] }))); assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1);
  await pool.query('UPDATE products SET stock = 1000 WHERE id IN (30,31)'); const mix = await Promise.allSettled(Array.from({ length: 30 }, (_, i) => createOrder(pool, { userId: uid, items: (i % 2 ? [30, 31] : [31, 30]).map((productId) => ({ productId, quantity: 1 })) }))); assert.ok(mix.every((r) => r.status === 'fulfilled'));
  await auth(request(app).get(`/api/orders/${o.body.data.id}`), userToken).expect(200); await auth(request(app).get(`/api/orders/${o.body.data.id}`), admin).expect(404);
  const sent = []; await assert.rejects(relayOutbox(pool, async () => { throw new Error('broker down'); })); await Promise.all([relayOutbox(pool, async (e) => sent.push(e.id)), relayOutbox(pool, async (e) => sent.push(e.id))]); while (await relayOutbox(pool, async (e) => sent.push(e.id))); assert.equal(new Set(sent).size, sent.length); assert.equal(sent.length, 32);
});
test('payments', async () => {
  const mk = async () => (await createOrder(pool, { userId: uid, items: [{ productId: 30, quantity: 1 }] })).id; const pay = (id, k) => auth(request(app).post(`/api/orders/${id}/payments`), userToken).set('Idempotency-Key', k); charges.length = 0;
  const a = await mk(); const two = await Promise.all([pay(a, 'k1'), pay(a, 'k1')]); assert.deepEqual(two.map((r) => r.status).sort(), [201, 409]); await pay(a, 'k1').expect(201); assert.equal(charges.length, 1); await pay(a, 'k2').expect(409); assert.equal(charges.length, 1); assert.equal((await pool.query('SELECT status FROM orders WHERE id=$1', [a])).rows[0].status, 'paid');
  const b = await mk(); const tabs = await Promise.all([pay(b, 't1'), pay(b, 't2')]); assert.deepEqual(tabs.map((r) => r.status).sort(), [201, 409]); assert.equal(charges.length, 2); const c = await mk(); await pay(c, 'k1').expect(422);
  gatewayMode = 'decline'; await pay(c, 'd1').expect(402); await pay(c, 'd1').expect(402); gatewayMode = 'ok'; await pay(c, 'd2').expect(201); assert.equal(charges.length, 3);
  const d = await mk(); gatewayMode = 'timeout'; await pay(d, 'z').expect(503); gatewayMode = 'ok'; await pay(d, 'z').expect(409); await pool.query("UPDATE payments SET updated_at = now() - interval '2 minutes' WHERE order_id=$1", [d]); await pay(d, 'z').expect(201); assert.equal(charges.length, 4); await auth(request(app).post(`/api/orders/${d}/payments`), userToken).expect(400); await auth(request(app).post(`/api/orders/${d}/payments`), admin).set('Idempotency-Key', 'q').expect(404);
});
test('booking', async () => {
  const id = (await pool.query("INSERT INTO rooms(name) VALUES('101') RETURNING id")).rows[0].id; const b = (i, o) => bookRoom(pool, { roomId: id, userId: uid, checkIn: i, checkOut: o });
  const r = await Promise.allSettled(Array.from({ length: 8 }, () => b('2027-01-10', '2027-01-12'))); assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1); assert.ok(r.every((x) => x.status === 'fulfilled' || x.reason.code === 'ROOM_TAKEN')); await b('2027-01-12', '2027-01-13'); await assert.rejects(b('2027-01-11', '2027-01-14'), { code: 'ROOM_TAKEN' });
  await pool.query("INSERT INTO room_inventory SELECT 'deluxe', d::date, 2 FROM generate_series('2027-02-01'::date,'2027-02-03','1 day') d"); const n = await Promise.allSettled(Array.from({ length: 8 }, () => reserveNights(pool, { roomType: 'deluxe', checkIn: '2027-02-01', checkOut: '2027-02-04' }))); assert.equal(n.filter((x) => x.status === 'fulfilled').length, 2); await assert.rejects(reserveNights(pool, { roomType: 'deluxe', checkIn: '2027-02-03', checkOut: '2027-02-05' }), { code: 'SOLD_OUT' });
  await pool.query("INSERT INTO room_inventory VALUES ('std','2027-03-01',1)"); assert.deepEqual((await Promise.all([1, 2, 3].map(() => takeOne(pool, { roomType: 'std', night: '2027-03-01' })))).sort(), [false, false, true]);
});
test('optimistic lock, transaction helper, pool, config', async () => {
  const r = await Promise.all([updateNameIfUnchanged(pool, { id: uid, name: 'A', version: 1 }), updateNameIfUnchanged(pool, { id: uid, name: 'B', version: 1 })]); assert.equal(r.filter(Boolean).length, 1);
  const small = new pg.Pool({ connectionString: url, max: 1 }); for (let i = 0; i < 5; i++) await assert.rejects(withTransaction(small, () => { throw new Error('x'); }), /x/); await assert.rejects(withTransaction(small, async (c) => { await c.query('SELECT 1/0'); })); assert.equal((await small.query('SELECT 1 AS a')).rows[0].a, 1); assert.equal(small.idleCount, 1); await small.end();
  const dead = createPool('postgres://a:b@127.0.0.1:1/x', logger); await assert.rejects(waitForDatabase(dead, { attempts: 2, delayMs: 1 }), /not reachable/); await dead.end();
  assert.throws(() => loadConfig({ DATABASE_URL: 'postgres://a', JWT_SECRET: 'short' }), /32/); assert.equal(loadConfig({ DATABASE_URL: 'postgres://a/b', JWT_SECRET: secret, PORT: '81' }).PORT, 81);
});
test('csv export and client abort', async () => {
  await pool.query("INSERT INTO users(name,email) VALUES ('=cmd, \"x\"','f@x.com')"); const f = (await pool.query("SELECT id FROM users WHERE email='f@x.com'")).rows[0].id; await pool.query('INSERT INTO orders(user_id,total_amount) SELECT $1, 5 FROM generate_series(1,200000)', [f]);
  const n = (await pool.query('SELECT count(*)::int n FROM orders')).rows[0].n; const r = await auth(request(app).get('/api/orders/export.csv'), admin).buffer(true).parse((res, cb) => { let t = ''; res.on('data', (x) => { t += x; }); res.on('end', () => cb(null, t)); }).expect(200); const lines = r.body.trim().split('\n'); assert.equal(lines.length, n + 1); assert.equal(lines[0], 'id,name,total,status,created_at'); assert.match(lines.at(-1), /^\d+,"'=cmd, ""x""",5\.00,pending,20/); await auth(request(app).get('/api/orders/export.csv'), userToken).expect(403);
  const s = app.listen(0); await new Promise((x) => s.once('listening', x)); const ac = new AbortController(); const f2 = await fetch(`http://127.0.0.1:${s.address().port}/api/orders/export.csv`, { headers: { authorization: `Bearer ${admin}` }, signal: ac.signal }); await f2.body.getReader().read(); ac.abort(); await new Promise((x) => setTimeout(x, 300)); s.closeAllConnections(); s.close(); assert.equal(pool.totalCount - pool.idleCount, 0, 'no leaked client'); await pool.query('SELECT 1');
});
test('middleware pieces', async () => {
  const mini = (fn) => { const a = express(); a.use(express.json(), cookieParser()); fn(a); a.use(createErrorHandler(logger)); return a; };
  let runs = 0; const store = new MemoryStore(); const i = mini((a) => a.post('/x', (q, r, n) => { q.user = { id: 1 }; n(); }, createIdempotency({ store }), async (q, r) => { runs++; await new Promise((x) => setTimeout(x, 20)); if (q.body.fail) throw new Error('bug'); r.status(201).json({ runs }); })); const p = (k, b) => request(i).post('/x').set('Idempotency-Key', k).send(b);
  assert.deepEqual((await Promise.all([p('a', { v: 1 }), p('a', { v: 1 })])).map((r) => r.status).sort(), [201, 409]); const rep = await p('a', { v: 1 }).expect(201); assert.equal(rep.body.runs, 1); await p('a', { v: 2 }).expect(422); await p('f', { fail: 1 }).expect(500); await p('f', { fail: 1 }).expect(500); assert.equal(runs, 3); await request(i).post('/x').expect(400);
  const l = mini((a) => a.get('/', createFixedWindowLimiter({ store: new MemoryStore(), limit: 2, windowSeconds: 60 }), (q, r) => r.end())); await request(l).get('/').expect(200); await request(l).get('/').expect(200); const no = await request(l).get('/').expect(429); assert.equal(no.headers['retry-after'], '60');
  const lim = createApp({ pool, store: new MemoryStore(), mailer: {}, gateway: {}, logger, config: { ...config, RATE_LIMIT: undefined } }); for (let k = 0; k < 100; k++) await request(lim).get('/api/products?limit=1').expect(200); await request(lim).get('/api/products?limit=1').expect(429);
  const ck = mini((a) => { a.use(checkOrigin(['http://web'])); a.all('/', authenticateCookie(secret), (q, r) => r.json(q.user)); }); const C = `access_token=${admin}`; await request(ck).get('/').set('Cookie', C).expect(200); await request(ck).post('/').set('Cookie', C).set('Origin', 'http://evil').expect(403); await request(ck).post('/').set('Cookie', C).set('Origin', 'http://web').expect(200); await request(ck).get('/').expect(401); assert.ok(accessCookie.httpOnly);
  const pm = mini((a) => a.get('/', (q, r, n) => { q.user = { role: q.query.r }; n(); }, requirePermission('order:refund'), (q, r) => r.end())); await request(pm).get('/?r=admin').expect(200); await request(pm).get('/?r=user').expect(403);
  const e = mini((a) => a.get('/', () => { throw new Error('secret detail'); })); const er = await request(e).get('/').expect(500); assert.ok(!JSON.stringify(er.body).includes('secret')); assert.ok(logs.some((x) => x.m === 'request' && x.requestId && x.durationMs >= 0)); assert.equal(requestContext.getStore(), undefined);
  const ms = new MemoryStore(); await ms.set('a', 1, -1); ms.sweep(); assert.equal(ms.size, 0); const h = await request(app).get('/health/live').expect(200); assert.ok(h.headers['content-security-policy']); assert.equal(h.headers['access-control-allow-origin'], 'http://web');
});
test('database down', async () => { await request(app).get('/health/ready').expect(200); await stopPg(); await request(app).get('/health/ready').expect(503); const r = await request(app).get('/api/products').expect(500); assert.equal(r.body.error.code, 'INTERNAL'); });
