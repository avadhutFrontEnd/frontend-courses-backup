# 17. Testing and debugging

More detail: lessons [89 to 94](../Nodejs%20Backend%20Kit/89-debugging-nodejs.md).

---

# A. Topics

### 1. Unit testing
**Say it:** Testing one function or class alone, with its dependencies replaced. It is fast, and shows exactly what broke. I use it for business rules with many cases.

### 2. Integration testing
**Say it:** Testing several parts together, usually an API route with a real database in a container. It finds what unit tests cannot: wrong SQL, missing constraints, middleware in the wrong order. For a CRUD backend, these give the most value.

### 3. End-to-end testing
**Say it:** Testing a complete user flow in a browser, with the real frontend and backend, using Playwright or Cypress. They are slow and break easily, so I keep a few for the most important flows, such as login and checkout.

### 4. Jest
**Say it:** A test runner with assertions and mocks in one package. Vitest has almost the same interface and suits Vite projects. Node also has its own runner, `node:test`.

### 5. Supertest
**Say it:** It sends HTTP requests to the Express app without opening a fixed port. That is why I export the app separately from `listen`.

### 6 and 7. Mocking and stubbing
**Say it:** A stub gives fixed answers: "when asked, return this user". A mock also checks how it was called: "send was called once with this address". A spy watches a real function. In Jest, `jest.fn()` does all of these.
**Do not mock everything.** If I mock the database, the test does not tell me that my SQL is right. I mock what I do not control: payment, email, time.

### 8. Code coverage
**Say it:** The share of code that ran during the tests. Low coverage shows what is untested. High coverage does not prove quality, because code can run without being checked. I look at branches and error paths, not at a perfect number.

### 9. Debugging
**Say it:** I reproduce it, make it small, look at the evidence, form one idea and test it. Then I write a test that fails, and fix the code.
**Tools:** `node --inspect` with breakpoints in VS Code or Chrome, `git bisect` to find the commit that broke it, and `EXPLAIN` for a query.

### 10. Logging
**Say it:** Structured JSON logs with a level, a message and a request id, written to stdout. The platform collects them. I use pino, because it is fast. I never log passwords, tokens or card data.
**Levels:** `error` needs someone to act, `warn` is unusual but handled, `info` is a normal event, `debug` is off in production.

---

# B. Coding tasks

**The pattern for each test: Arrange, Act, Assert.** Prepare, do one thing, check the result. The name says what should happen.

## 1. Unit tests for a login function

The function, with its dependencies passed in:

<!-- code: testing/login.js#login -->
```js
import { UnauthorizedError } from '../api/src/errors/AppError.js';

export function createLogin({ users, passwords, tokens }) {
  return async function login({ email, password }) {
    const user = await users.findByEmail(email.trim().toLowerCase());
    if (!user || !(await passwords.compare(password, user.passwordHash))) {
      throw new UnauthorizedError('Email or password is wrong');
    }
    return { token: tokens.sign({ id: user.id, role: user.role }) };
  };
}
```

<!-- code: testing/tests/login.test.js#loginTest -->
```js
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { createLogin } from '../login.js';

describe('login', () => {
  const user = { id: 7, role: 'user', passwordHash: 'hash' };
  let deps;
  let login;

  beforeEach(() => { // new mocks each time, so tests cannot affect each other
    deps = {
      users: { findByEmail: jest.fn().mockResolvedValue(user) },
      passwords: { compare: jest.fn().mockResolvedValue(true) },
      tokens: { sign: jest.fn().mockReturnValue('signed-token') },
    };
    login = createLogin(deps);
  });

  test('returns a token for correct credentials', async () => {
    await expect(login({ email: ' Asha@X.com ', password: 'secret' })).resolves.toEqual({ token: 'signed-token' });
    expect(deps.users.findByEmail).toHaveBeenCalledWith('asha@x.com'); // cleaned up first
    expect(deps.tokens.sign).toHaveBeenCalledWith({ id: 7, role: 'user' }); // and no password hash
  });

  test('rejects a wrong password and creates no token', async () => {
    deps.passwords.compare.mockResolvedValue(false);
    await expect(login({ email: 'a@x.com', password: 'bad' })).rejects.toMatchObject({ statusCode: 401 });
    expect(deps.tokens.sign).not.toHaveBeenCalled();
  });

  test('gives the same message for an unknown email', async () => {
    deps.users.findByEmail.mockResolvedValue(null);
    await expect(login({ email: 'no@x.com', password: 'bad' })).rejects.toThrow('Email or password is wrong');
  });

  test('passes on a database error instead of calling it a wrong password', async () => {
    deps.users.findByEmail.mockRejectedValue(new Error('db down'));
    await expect(login({ email: 'a@x.com', password: 'x' })).rejects.toThrow('db down');
  });
});
```

**The last test is the one others forget.** If the database is down, the user must not see "wrong password".

## 2. Test a POST API with Supertest

<!-- code: testing/tests/api.test.js#setup -->
```js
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
```

<!-- code: testing/tests/api.test.js#post -->
```js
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
```

Check the status, the body, **and** that the database was not touched for invalid input.

## 3. Mock a PostgreSQL call

Above, a fake pool is passed in. If the code creates its own pool, you must replace the module:

<!-- code: testing/mock-pg/userRepo.js#repo -->
```js
const { Pool } = require('pg');
const pool = new Pool();

exports.findUser = async (id) => {
  const { rows } = await pool.query('SELECT id, name FROM users WHERE id = $1', [id]);
  return rows[0] ?? null;
};
```

<!-- code: testing/mock-pg/userRepo.test.js#mockPg -->
```js
// The name must start with "mock": Jest moves jest.mock to the top of the file
const mockQuery = jest.fn();
jest.mock('pg', () => ({ Pool: jest.fn(() => ({ query: mockQuery })) }));

const { findUser } = require('./userRepo');

afterEach(() => mockQuery.mockReset());

test('returns the user and sends the id as a parameter', async () => {
  mockQuery.mockResolvedValue({ rows: [{ id: 1, name: 'Asha' }] });
  await expect(findUser(1)).resolves.toEqual({ id: 1, name: 'Asha' });
  expect(mockQuery).toHaveBeenCalledWith(expect.stringContaining('$1'), [1]);
});

test('returns null when there is no row', async () => {
  mockQuery.mockResolvedValue({ rows: [] });
  await expect(findUser(99)).resolves.toBeNull();
});
```

**Which is better?** Passing it in. The test does not depend on file paths or on how Jest loads modules. This example uses CommonJS, because `jest.mock` does not work the same way with ES modules. There you need `jest.unstable_mockModule` and a dynamic import.

## 4. The database is unavailable

<!-- code: testing/tests/api.test.js#dbDown -->
```js
test('database unavailable: 500 without internal details, and not ready', async () => {
  pool.query.mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.5:5432'));
  const response = await request(app).get('/api/products');
  expect(response.status).toBe(500);
  expect(response.body.error.code).toBe('INTERNAL');
  expect(JSON.stringify(response.body)).not.toContain('10.0.0.5');
  await request(app).get('/health/ready').expect(503);
  await request(app).get('/health/live').expect(200); // the process itself is fine: do not restart it
});
```

## 5. Invalid JWT tokens

<!-- code: testing/tests/api.test.js#jwt -->
```js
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
```

`test.each` runs the same test for each row. `alg none` is a famous attack: a token without a signature.

## 6. Pagination

<!-- code: testing/tests/api.test.js#pagination -->
```js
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
```

Cases to name in the interview: first page, last page that is not full, a page after the end, and invalid values.

## 7. An API that depends on an external service

<!-- code: testing/weather.js#weather -->
```js
export async function getWeather(city, { fetchFn = fetch, timeoutMs = 2000 } = {}) {
  const response = await fetchFn(`https://api.weather.example/v1?city=${encodeURIComponent(city)}`, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Weather service answered ${response.status}`);
  const body = await response.json();
  return { city, celsius: body.temp_c };
}
```

<!-- code: testing/tests/external.test.js#external -->
```js
import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import http from 'node:http';
import { once } from 'node:events';
import { getWeather } from '../weather.js';

test('maps the response', async () => {
  const fetchFn = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ temp_c: 31 }) });
  await expect(getWeather('New Delhi', { fetchFn })).resolves.toEqual({ city: 'New Delhi', celsius: 31 });
  expect(fetchFn.mock.calls[0][0]).toContain('city=New%20Delhi');
});

test('fails clearly when the service answers 503', async () => {
  const fetchFn = jest.fn().mockResolvedValue({ ok: false, status: 503 });
  await expect(getWeather('Pune', { fetchFn })).rejects.toThrow('503');
});

// A real local server is closer to production than a mock: it can prove that the timeout works
let server;
beforeEach(async () => {
  server = http.createServer(() => {}); // accepts the request and never answers
  server.listen(0);
  await once(server, 'listening');
});
afterEach(() => { server.closeAllConnections(); server.close(); });

test('gives up when the service hangs', async () => {
  const fetchFn = (url, options) => fetch(`http://127.0.0.1:${server.address().port}`, options);
  await expect(getWeather('Pune', { fetchFn, timeoutMs: 50 })).rejects.toMatchObject({ name: 'TimeoutError' });
});
```

Three cases: it works, it fails, **it hangs**. The third causes the worst production problems and is tested least.

## 8. An async function that throws

<!-- code: testing/tests/async-error.test.js#asyncError -->
```js
import { expect, jest, test } from '@jest/globals';
import { retry } from '../../js/advanced.js';

const failing = async () => { throw new TypeError('bad input'); };

test('rejects with the right error', async () => {
  await expect(failing()).rejects.toThrow('bad input'); // the await is required
  await expect(failing()).rejects.toBeInstanceOf(TypeError);
});

test('the try/catch form needs expect.assertions', async () => {
  expect.assertions(1); // fails the test if nothing was thrown
  try {
    await failing();
  } catch (error) {
    expect(error.message).toBe('bad input');
  }
});

test('retry gives up after the last attempt', async () => {
  const fn = jest.fn().mockRejectedValue(new Error('down'));
  await expect(retry(fn, { retries: 2, baseDelay: 1 })).rejects.toThrow('down');
  expect(fn).toHaveBeenCalledTimes(3);
});
```

**Trap:** without `await` (or `return`) before `expect(...).rejects`, the test ends too early and passes, even when it should fail.

---

# C. Added: integration tests with a real database

The test for the complete API is [api.test.js](code/api/api.test.js). It starts a real PostgreSQL and checks things a mock cannot show:
- ten buyers for the last item: one order,
- a failed order leaves nothing behind,
- two payment clicks: one charge.

**Keep tests independent.** Three ways: a transaction with rollback for each test, `TRUNCATE` between tests, or unique data for each test. In a team, *Testcontainers* starts a PostgreSQL container for the tests.

**Flaky tests** (sometimes red) usually come from real time, shared data, or a fixed `sleep`. Inject the clock, as `SlidingWindowLimiter` does, or use fake timers.
