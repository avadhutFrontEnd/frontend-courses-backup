import { type INestApplication, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startPostgres } from '../lib/postgres.js';
import { Product } from '../src/products/product.entity.js';

let app: INestApplication;
let db: Awaited<ReturnType<typeof startPostgres>>;
let token: string;
let admin: string;
const cred = { email: 'asha@x.com', password: 'correct horse 1' };
const as = (t: string) => ({ Authorization: `Bearer ${t}` });

beforeAll(async () => {
  db = await startPostgres(5481);
  Object.assign(process.env, { DATABASE_URL: db.url, JWT_SECRET: 's'.repeat(40), NODE_ENV: 'test' });
  Logger.overrideLogger(false);
  const { AppModule } = await import('../src/app.module.js');
  const { setupApp } = await import('../src/setup.js');
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication();
  setupApp(app);
  await app.init();
  await app.get(DataSource).getRepository(Product).save([{ name: 'Pen', priceInPaise: 500, stock: 5 }, { name: 'Last one', priceInPaise: 900, stock: 1 }]);
});
afterAll(async () => { await app?.close(); await db?.stop(); });

it('register and login', async () => {
  const s = app.getHttpServer();
  const r = await request(s).post('/auth/register').send(cred).expect(201);
  expect(r.body).toEqual({ success: true, data: { id: 1, email: cred.email } });
  await request(s).post('/auth/register').send(cred).expect(409);
  await request(s).post('/auth/register').send({ ...cred, email: 'z@x.com', role: 'admin' }).expect(400);
  await request(s).post('/auth/login').send({ ...cred, password: 'wrong password' }).expect(401);
  token = (await request(s).post('/auth/login').send(cred).expect(200)).body.data.accessToken;
  admin = await app.get(JwtService).signAsync({ sub: 99, role: 'admin' });
});

// #region e2e
it('protects, validates and creates orders', async () => {
  const server = app.getHttpServer();
  await request(server).post('/orders').send({ productId: 1, quantity: 2 }).expect(401);
  await request(server).post('/orders').set(as(token)).send({ productId: 1, quantity: 0 }).expect(400);

  const response = await request(server).post('/orders').set(as(token)).send({ productId: 1, quantity: 2 }).expect(201);
  expect(response.body).toMatchObject({ success: true, data: { quantity: 2, totalInPaise: 1000 } });
});

it('sells the last item once, even with five buyers at the same time', async () => {
  const buy = () => request(app.getHttpServer()).post('/orders').set(as(token)).send({ productId: 2, quantity: 1 });
  const answers = await Promise.all([buy(), buy(), buy(), buy(), buy()]);
  expect(answers.map((a) => a.status).sort()).toEqual([201, 409, 409, 409, 409]);
});
// #endregion

it('reads, ownership, roles, errors', async () => {
  const s = app.getHttpServer();
  const l = await request(s).get('/orders?page=1&limit=1').set(as(token)).expect(200);
  expect(l.body.data).toMatchObject({ page: 1, limit: 1, total: 2, items: [{ product: { name: 'Last one' } }] });
  await request(s).get('/orders?limit=1000').set(as(token)).expect(400);
  await request(s).get('/orders/1').set(as(token)).expect(200);
  await request(s).get('/orders/1').set(as(admin)).expect(404);
  await request(s).get('/orders/abc').set(as(token)).expect(400);
  await request(s).get('/orders/1').set(as('junk')).expect(401);
  await request(s).delete('/orders/1').set(as(token)).expect(403);
  await request(s).delete('/orders/1').set(as(admin)).expect(204);
  const e = await request(s).post('/orders').set(as(admin)).send({ productId: 1, quantity: 1 }).expect(500); // user 99 does not exist
  expect(e.body).toEqual({ success: false, error: { message: 'Something went wrong' } });
  const p = await app.get(DataSource).getRepository(Product).findOneByOrFail({ id: 1 });
  expect(p.stock).toBe(3); // the failed order was rolled back
});
it('refuses to start with a bad config', async () => { const { validateEnv } = await import('../src/config/env.js'); expect(() => validateEnv({ JWT_SECRET: 'x' })).toThrow(/32/); });
