import test from 'node:test';
import assert from 'node:assert/strict';
import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { ORDER_REPOSITORY, OrdersModule } from './orders.js';
test('nest', async () => {
  const mod = await Test.createTestingModule({ imports: [OrdersModule] }).compile();
  const app = mod.createNestApplication({ logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  await app.init(); const s = app.getHttpServer(); const ok = { productId: 1, quantity: 2, address: 'Pune' };
  await request(s).post('/orders').send(ok).expect(401);
  const r = await request(s).post('/orders').set('x-demo-user', '7:user').send(ok).expect(201); assert.deepEqual(r.body, { success: true, data: { id: 1, userId: 7, productId: 1, quantity: 2 } });
  await request(s).post('/orders').set('x-demo-user', '7:user').send({ ...ok, quantity: 0 }).expect(400); await request(s).post('/orders').set('x-demo-user', '7:user').send({ ...ok, role: 'x' }).expect(400);
  await request(s).get('/orders/1').set('x-demo-user', '7:user').expect(200); await request(s).get('/orders/1').set('x-demo-user', '8:user').expect(404); await request(s).get('/orders/abc').set('x-demo-user', '7:user').expect(400);
  await request(s).delete('/orders/1').set('x-demo-user', '7:user').expect(403); await request(s).delete('/orders/1').set('x-demo-user', '1:admin').expect(204); await app.close();
  const fake = await Test.createTestingModule({ imports: [OrdersModule] }).overrideProvider(ORDER_REPOSITORY).useValue({ findById: async () => null }).compile(); assert.ok(fake);
});
