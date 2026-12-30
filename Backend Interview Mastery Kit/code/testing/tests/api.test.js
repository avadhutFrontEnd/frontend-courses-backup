// #region setup
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../api/src/app.js';
import { signAccessToken } from '../../api/src/auth/tokens.js';
import { MemoryStore } from '../../api/src/utils/stores.js';

const secret = 'test-secret-that-is-long-enough-123';
const silent = { info() {}, warn() {}, error() {} };
let pool;
let app;

beforeEach(() => {
  pool = { query: jest.fn() }; // a fake database: each test decides what it answers
  app = createApp({
    pool, logger: silent, store: new MemoryStore(), mailer: {}, gateway: {},
    config: { JWT_SECRET: secret, CORS_ORIGIN: 'http://localhost', BCRYPT_ROUNDS: 4 },
  });
});
const adminToken = signAccessToken({ id: 1, role: 'admin' }, secret);
// #endregion

// #region post
describe('POST /api/users', () => {
  const post = (body) => request(app).post('/api/users').set('Authorization', `Bearer ${adminToken}`).send(body);

  test('creates a user', async () => {
    pool.query.mockResolvedValue({ rows: [{ id: 5, name: 'Bob', email: 'bob@x.com' }] });
    const response = await post({ name: 'Bob', email: 'Bob@X.com' });
    expect(response.status).toBe(201);
    expect(response.headers.location).toBe('/api/users/5');
    expect(response.body).toMatchObject({ success: true, data: { id: 5 } });

    const [sql, values] = pool.query.mock.calls[0];
    expect(sql).toMatch(/INSERT INTO users/);
    expect(values).toEqual(['Bob', 'bob@x.com', null, null]); // values travel apart from the SQL
  });

  test('rejects bad input without touching the database', async () => {
    const response = await post({ name: 'B', email: 'nope', role: 'admin' });
    expect(response.status).toBe(400);
    expect(response.body.error.details.map((d) => d.field)).toEqual(expect.arrayContaining(['name', 'email']));
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('answers 409 when the email exists', async () => {
    pool.query.mockRejectedValue(Object.assign(new Error('duplicate key'), { code: '23505' }));
    const response = await post({ name: 'Bob', email: 'bob@x.com' });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EMAIL_TAKEN');
  });
});
// #endregion

// #region dbDown
test('database unavailable: 500 without internal details, and not ready', async () => {
  pool.query.mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.5:5432'));
  const response = await request(app).get('/api/products');
  expect(response.status).toBe(500);
  expect(response.body.error.code).toBe('INTERNAL');
  expect(JSON.stringify(response.body)).not.toContain('10.0.0.5');
  await request(app).get('/health/ready').expect(503);
  await request(app).get('/health/live').expect(200); // the process itself is fine: do not restart it
});
// #endregion

// #region jwt
describe('invalid tokens', () => {
  const options = { subject: '1', issuer: 'shop-api', audience: 'shop-web' };
  test.each([
    ['no header', undefined],
    ['wrong scheme', 'Basic abc'],
    ['not a token', 'Bearer abc'],
    ['wrong signature', `Bearer ${jwt.sign({ role: 'admin' }, 'another-secret', options)}`],
    ['expired', `Bearer ${jwt.sign({ role: 'admin' }, secret, { ...options, expiresIn: -10 })}`],
    ['alg none', `Bearer ${jwt.sign({ role: 'admin' }, null, { ...options, algorithm: 'none' })}`],
    ['wrong audience', `Bearer ${jwt.sign({ role: 'admin' }, secret, { ...options, audience: 'other' })}`],
  ])('%s gives 401', async (name, header) => {
    const call = request(app).get('/api/users');
    if (header) call.set('Authorization', header);
    await call.expect(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('a valid token with the wrong role gives 403, not 401', async () => {
    const userToken = signAccessToken({ id: 2, role: 'user' }, secret);
    await request(app).get('/api/users').set('Authorization', `Bearer ${userToken}`).expect(403);
  });
});
// #endregion

// #region pagination
describe('pagination', () => {
  const list = (query) => request(app).get(`/api/users${query}`).set('Authorization', `Bearer ${adminToken}`);

  test('sends the right LIMIT and OFFSET and returns the totals', async () => {
    pool.query.mockImplementation(async (sql) =>
      (sql.includes('count(*)') ? { rows: [{ total: 95 }] } : { rows: [{ id: 11 }] }));
    const response = await list('?page=2&limit=10').expect(200);
    expect(response.body).toMatchObject({ page: 2, limit: 10, totalRecords: 95, totalPages: 10 });
    expect(pool.query).toHaveBeenCalledWith(expect.stringContaining('LIMIT'), [10, 10]);
  });

  test.each(['?page=0', '?page=-1', '?limit=0', '?limit=101', '?page=abc'])('%s gives 400', async (query) => {
    await list(query).expect(400);
  });
});
// #endregion
