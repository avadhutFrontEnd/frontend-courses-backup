# 10. Express.js: concepts and all ten coding tasks

Everything here is **Express 5**. More detail: lessons [47 to 62](../Nodejs%20Backend%20Kit/47-express-basics-what-it-is-and-why-a-framework.md). The code comes from one complete API in [code/api/src](code/api/src/app.js), tested against a real PostgreSQL.

---

# A. Fundamentals

### 1. What is Express.js?
**Say it:** A small web framework on top of Node's http module. It adds routing, a middleware chain and easier request and response helpers. It does not decide my project structure, database or validation, so I have to bring that discipline myself. NestJS is the option with more structure.

### 2. How does Express handle a request?
**Say it:** Express keeps an ordered list of middleware and routes. For each request, it walks the list from the top and runs each entry that matches the path and method. Each one either sends a response or calls next. If an error occurs, Express jumps to the error handlers.

```text
request → logger → helmet → cors → rate limit → json parser → router → authenticate → validate → controller
                                                                                                    │
response ←──────────────────────────────────────────── error handler ←── any error, from anywhere ←─┘
```

### 3. What is middleware?
**Say it:** A function with request, response and next. It can read or change the request, end the response, or pass control on. I use it for work many routes share: logging, authentication, validation, errors.

### 4. What is the execution order?
**Say it:** The order in which I register it in the code. So the body parser must come before routes that read the body, authentication before protected routes, the 404 handler after all routes, and the error handler last.

### 5. `app.use()` or `app.get()`?
**Say it:** `app.use('/api')` matches every method and every path that *starts* with `/api`. `app.get('/api')` matches only GET (and HEAD) and the complete path. `use` is for middleware and routers, `get` for an endpoint.

### 6. Application-level or router-level middleware?
**Say it:** Application-level runs for the whole app, for example `app.use(helmet())`. Router-level belongs to one router, for example authentication only on `/users`. The function itself is the same.

### 7. What is error-handling middleware?
**Say it:** Middleware with four parameters, error first. Express runs it only when something threw, rejected, or called next with an error. See chapter [09](09-error-handling.md).

### 8. What is `next()`?
**Say it:** It passes control to the next matching function. `next(error)` skips all normal middleware and goes to the error handler.
**Trap:** `next()` does not stop your function. Write `return next()`, or the code after it still runs and you may get "Cannot set headers after they are sent".

### 9. What is `next('route')`?
**Say it:** It skips the remaining handlers of the *current* route and looks for the next route that matches.

```js
app.get('/report', (req, res, next) => (req.query.beta ? next() : next('route')), newReport);
app.get('/report', oldReport);
```
It works only in `app.get`, `router.post` and similar, not in `app.use`. `next('router')` leaves the whole router.

### 10. What if you neither call `next()` nor respond?
**Say it:** The request hangs. The client waits until a timeout, and the connection and memory stay in use. It usually comes from an `if` branch without a response.

### 11. How do route parameters work?
**Say it:** `/users/:id` puts that part of the path in `req.params.id`, always as a string. I convert and validate it. Fixed paths such as `/users/me` must be registered before `/users/:id`, or "me" is taken as an id.

### 12. `req.params`, `req.query` or `req.body`?

| | From | Use for | Notes |
|---|---|---|---|
| `req.params` | The path, `/users/5` | Which resource | String |
| `req.query` | After `?` | Filter, sort, page | Strings or arrays. Read-only getter in Express 5 |
| `req.body` | The request body | Data to create or change | `undefined` in Express 5 when no parser matched |

### 13. How does Express handle async errors?
**Say it:** Express 5 waits for the returned promise and sends a rejection to the error handler. Express 4 does not. There, an uncaught rejection crashes the process, so each async handler needs a wrapper. In both versions, an error inside a plain callback, such as setTimeout, is not caught.

### 14. What is `express.Router()`?
**Say it:** A small app of its own with routes and middleware, which I mount on a path. I use one router per feature.

### 15. How do you handle 404 routes?
**Say it:** I put a middleware after all routes. If a request gets there, nothing matched, so I create a not-found error. Express does not treat an unknown route as an error by itself.

**Extra: Express 4 to 5 changes people ask about.** Async errors are forwarded. `*` must be written `/*splat`. `:id?` is now `{/:id}`. `req.query` cannot be assigned. `res.status()` accepts only valid integers.

---

# B. The ten coding tasks

## The structure used everywhere

```text
route       which URL, which middleware, which controller function
controller  reads the request, calls the service, sends the response
service     business rules. Knows nothing about HTTP or SQL
repository  SQL only
```

**Why split it?** You can test rules without a server. You can change the database in one place. You find code quickly. **The cost:** more files. For three endpoints it is too much, and it is fine to say that.

The pieces are joined in one place:

<!-- code: api/src/app.js#app -->
```js
import path from 'node:path';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { createAuthRouter } from './auth/auth.routes.js';
import { createAuthService } from './auth/auth.service.js';
import { createAuthenticate } from './middleware/authenticate.js';
import { authorize } from './middleware/authorize.js';
import { createErrorHandler, notFound } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { createRequestLogger } from './middleware/requestLogger.js';
import { createOrderRouter } from './orders/order.routes.js';
import { createProductRouter } from './products/product.routes.js';
import { createUploadRouter } from './uploads/upload.routes.js';
import { createUserController } from './users/user.controller.js';
import { createUserRepository } from './users/user.repository.js';
import { createUserRouter } from './users/user.routes.js';
import { createUserService } from './users/user.service.js';

// Everything the app needs comes in as an argument, so a test can pass fakes.
// This function does not call listen(): Supertest needs the app without a port.
export function createApp({ pool, store, mailer, gateway, logger, config, uploadDir = path.resolve('uploads') }) {
  const app = express();
  app.set('trust proxy', 1); // exactly one proxy in front. Do not use true: clients could fake their IP.

  // Order matters: log first, protect, parse, route, and handle errors last
  app.use(createRequestLogger(logger));
  app.use(helmet());
  app.use(cors({ origin: config.CORS_ORIGIN, credentials: true }));
  app.use(compression());

  app.get('/health/live', (req, res) => res.json({ status: 'ok' })); // is the process running?
  app.get('/health/ready', async (req, res) => {                     // can it serve traffic?
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'database unavailable' });
    }
  });

  app.use('/api', apiLimiter({ limit: config.RATE_LIMIT ?? 100 }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  const users = createUserService({ users: createUserRepository(pool) });
  const auth = createAuthService({ pool, store, mailer, secret: config.JWT_SECRET, bcryptRounds: config.BCRYPT_ROUNDS });
  const authenticate = createAuthenticate({ secret: config.JWT_SECRET, isRevoked: auth.isRevoked });

  app.use('/api/auth', createAuthRouter({ auth, users, authenticate, limiter: apiLimiter({ limit: config.AUTH_RATE_LIMIT ?? 20 }) }));
  app.use('/api/users', createUserRouter({ controller: createUserController(users), authenticate }));
  app.use('/api/products', createProductRouter({ pool, store, authenticate, authorize, logger }));
  app.use('/api/orders', createOrderRouter({ pool, store, gateway, authenticate, authorize }));
  app.use('/api/uploads', createUploadRouter({ directory: uploadDir, publicUrl: config.PUBLIC_URL ?? '', authenticate }));
  app.use('/uploads', express.static(uploadDir, { index: false, dotfiles: 'deny' }));

  app.use(notFound);                    // nothing matched
  app.use(createErrorHandler(logger));  // always last
  return app;
}
```

**Explain the choices:** `createApp` receives its dependencies, so tests pass fakes. It does not call `listen`, so Supertest can use it without a port. The limiter runs before the body parser, so refused requests cost little.

## Task 1: CRUD API with PostgreSQL

**Table** (full file: [schema.sql](code/api/src/db/schema.sql))

<!-- code: api/src/db/schema.sql#core -->
```sql
CREATE TABLE users (
  id                integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name              text        NOT NULL,
  email             text        NOT NULL,
  phone             text,
  password_hash     text,
  role              text        NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  email_verified_at timestamptz,
  version           integer     NOT NULL DEFAULT 1,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
-- A@x.com and a@x.com are the same person
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TABLE products (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       text           NOT NULL,
  category   text           NOT NULL,
  price      numeric(12, 2) NOT NULL CHECK (price >= 0),
  stock      integer        NOT NULL DEFAULT 0 CHECK (stock >= 0),
  created_at timestamptz    NOT NULL DEFAULT now()
);
CREATE INDEX products_category_price_idx ON products (category, price, id);

CREATE TABLE orders (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      integer        NOT NULL REFERENCES users (id),
  total_amount numeric(12, 2) NOT NULL DEFAULT 0,
  status       text           NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled')),
  created_at   timestamptz    NOT NULL DEFAULT now()
);
-- PostgreSQL does not index foreign keys by itself
CREATE INDEX orders_user_created_idx ON orders (user_id, created_at DESC);

CREATE TABLE order_items (
  order_id   integer        NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_id integer        NOT NULL REFERENCES products (id),
  quantity   integer        NOT NULL CHECK (quantity > 0),
  unit_price numeric(12, 2) NOT NULL, -- copied at order time: later price changes must not alter old orders
  PRIMARY KEY (order_id, product_id)
);
CREATE INDEX order_items_product_idx ON order_items (product_id);
```

**Validation rules**

<!-- code: api/src/users/user.schemas.js#schemas -->
```js
import { z } from 'zod';

export const password = z.string()
  .min(10, 'must be at least 10 characters')
  .refine((p) => Buffer.byteLength(p) <= 72, 'must be at most 72 bytes'); // bcrypt ignores the rest

const profile = {
  name: z.string().trim().min(2).max(100),
  email: z.email().max(254).transform((e) => e.toLowerCase()),
  phone: z.string().regex(/^\+[1-9]\d{7,14}$/, 'use international format, such as +919876543210'),
};

// strictObject rejects unknown fields, so nobody can send { "role": "admin" }
export const registerBody = z.strictObject({ ...profile, password });
export const createUserBody = z.strictObject({ ...profile, phone: profile.phone.optional() });
export const updateUserBody = createUserBody; // PUT replaces the whole resource

export const idParams = z.object({ id: z.coerce.number().int().positive().max(2147483647) });
export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10), // a cap, or ?limit=1000000 hurts
});
```

**Repository**

<!-- code: api/src/users/user.repository.js#repository -->
```js
// The only file that knows the SQL for users. Column list on purpose: never return password_hash.
const COLUMNS = 'id, name, email, phone, role, created_at AS "createdAt"';

export function createUserRepository(db) { // db is a pool, or a client inside a transaction
  return {
    async create({ name, email, phone = null, passwordHash = null }) {
      const { rows } = await db.query(
        `INSERT INTO users (name, email, phone, password_hash)
         VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
        [name, email, phone, passwordHash]);
      return rows[0];
    },
    async findById(id) {
      const { rows } = await db.query(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id]);
      return rows[0] ?? null;
    },
    async findPage({ limit, offset }) {
      const { rows } = await db.query(
        `SELECT ${COLUMNS} FROM users ORDER BY id LIMIT $1 OFFSET $2`, [limit, offset]);
      return rows;
    },
    async count() {
      const { rows } = await db.query('SELECT count(*)::int AS total FROM users');
      return rows[0].total;
    },
    async update(id, { name, email, phone = null }) {
      const { rows } = await db.query(
        `UPDATE users SET name = $2, email = $3, phone = $4, updated_at = now(), version = version + 1
         WHERE id = $1 RETURNING ${COLUMNS}`,
        [id, name, email, phone]);
      return rows[0] ?? null;
    },
    async remove(id) {
      const { rowCount } = await db.query('DELETE FROM users WHERE id = $1', [id]);
      return rowCount === 1;
    },
  };
}
```

**Service**

<!-- code: api/src/users/user.service.js#service -->
```js
// Business rules. No req, no res, no SQL, so it can be tested without a server or a database.
import { ConflictError, NotFoundError } from '../errors/AppError.js';

const emailTaken = (error) => error.code === '23505';

export function createUserService({ users }) {
  return {
    async create(input) {
      try {
        return await users.create(input);
      } catch (error) {
        // Let the unique index decide. "SELECT first, then INSERT" has a race between the two.
        if (emailTaken(error)) throw new ConflictError('Email is already registered', 'EMAIL_TAKEN');
        throw error;
      }
    },
    async list({ page, limit }) {
      const [data, totalRecords] = await Promise.all([
        users.findPage({ limit, offset: (page - 1) * limit }),
        users.count(),
      ]);
      return { data, meta: { page, limit, totalRecords, totalPages: Math.ceil(totalRecords / limit) } };
    },
    async get(id) {
      const user = await users.findById(id);
      if (!user) throw new NotFoundError('User');
      return user;
    },
    async update(id, input) {
      try {
        const user = await users.update(id, input);
        if (!user) throw new NotFoundError('User');
        return user;
      } catch (error) {
        if (emailTaken(error)) throw new ConflictError('Email is already registered', 'EMAIL_TAKEN');
        throw error;
      }
    },
    async remove(id) {
      if (!(await users.remove(id))) throw new NotFoundError('User');
    },
  };
}
```

**Controller**

<!-- code: api/src/users/user.controller.js#controller -->
```js
// Translates HTTP to function calls and back. No rules, no SQL.
import { sendSuccess } from '../utils/response.js';

export function createUserController(service) {
  return {
    async create(req, res) {
      const user = await service.create(req.validated.body);
      res.location(`/api/users/${user.id}`);
      sendSuccess(res, user, { status: 201 });
    },
    async list(req, res) {
      const { data, meta } = await service.list(req.validated.query);
      sendSuccess(res, data, { meta });
    },
    async get(req, res) {
      sendSuccess(res, await service.get(req.validated.params.id));
    },
    async update(req, res) {
      sendSuccess(res, await service.update(req.validated.params.id, req.validated.body));
    },
    async remove(req, res) {
      await service.remove(req.validated.params.id);
      res.status(204).end(); // success, nothing to send back
    },
  };
}
```

**Routes**

<!-- code: api/src/users/user.routes.js#routes -->
```js
import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { authorize, authorizeSelfOrAdmin } from '../middleware/authorize.js';
import { createUserBody, idParams, pageQuery, updateUserBody } from './user.schemas.js';

export function createUserRouter({ controller, authenticate }) {
  const router = Router();
  router.use(authenticate); // everything below needs a login

  router.route('/')
    .post(authorize('admin'), validate({ body: createUserBody }), controller.create)
    .get(authorize('admin'), validate({ query: pageQuery }), controller.list);

  router.route('/:id')
    .get(validate({ params: idParams }), authorizeSelfOrAdmin(), controller.get)
    .put(validate({ params: idParams, body: updateUserBody }), authorizeSelfOrAdmin(), controller.update)
    .delete(validate({ params: idParams }), authorize('admin'), controller.remove);

  return router;
}
```

**Status codes used:** 201 with a `Location` header for create, 200 for read and update, 204 for delete, 400 for bad input, 401 not logged in, 403 not allowed, 404 not found, 409 email taken.

**What to point out**
- `$1, $2` parameters everywhere, so SQL injection is not possible.
- The unique index decides about double emails. "Check, then insert" fails when two requests arrive together.
- `password_hash` can never leak, because the column list does not contain it.
- `strictObject` refuses unknown fields. Without it, `{"role": "admin"}` in a request might make someone an administrator. This attack is called **mass assignment**.

**Follow-up:** *PUT or PATCH?* PUT sends the whole resource, so a missing phone becomes empty. PATCH changes only the fields that were sent.

## Task 2: authentication middleware

<!-- code: api/src/middleware/authenticate.js#authenticate -->
```js
import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '../errors/AppError.js';

export const JWT_OPTIONS = { algorithms: ['HS256'], issuer: 'shop-api', audience: 'shop-web' };

export function verifyAccessToken(token, secret) {
  try {
    return jwt.verify(token, secret, JWT_OPTIONS); // checks signature, expiry, issuer and audience
  } catch (error) {
    throw new UnauthorizedError(error.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token');
  }
}

export function createAuthenticate({ secret, isRevoked = async () => false }) {
  return async function authenticate(req, res, next) {
    const [scheme, token] = (req.get('authorization') ?? '').split(' ');
    if (scheme.toLowerCase() !== 'bearer' || !token) throw new UnauthorizedError('Missing bearer token');

    const payload = verifyAccessToken(token, secret);
    if (await isRevoked(payload.jti)) throw new UnauthorizedError('Token was revoked');

    req.user = { id: Number(payload.sub), role: payload.role, jti: payload.jti, exp: payload.exp };
    next();
  };
}
```

**Each requirement:** the header is split into scheme and token, `jwt.verify` checks it, `sub` holds the user id, and the result goes to `req.user`. Any problem gives 401.

**What makes it strong**
- **`algorithms: ['HS256']`** is fixed. The token must not choose how it is checked.
- **`verify`, not `decode`.** `decode` checks nothing.
- **Issuer and audience** stop a token made for another app.
- `isRevoked` supports logout. See chapter [13](13-auth-security.md).

**Trade-off:** the role comes from the token. If an admin loses that role, the old token still says admin for up to 15 minutes. For sensitive actions, load the user from the database.

## Task 3: role-based authorization

<!-- code: api/src/middleware/authorize.js#authorize -->
```js
import { ForbiddenError, UnauthorizedError } from '../errors/AppError.js';

// A function that returns middleware, so each route can say which roles it accepts
export const authorize = (...roles) => (req, res, next) => {
  if (!req.user) throw new UnauthorizedError();                 // 401: we do not know who you are
  if (!roles.includes(req.user.role)) throw new ForbiddenError(); // 403: we know, and the answer is no
  next();
};
// Usage: router.delete('/:id', authenticate, authorize('admin'), controller.remove);
```

**401 or 403?** 401 means "log in first". 403 means "I know you, and you may not".

A role is not enough when users own data. User 5 must not read user 6:

<!-- code: api/src/middleware/authorize.js#ownerOrAdmin -->
```js
export const authorizeSelfOrAdmin = (param = 'id') => (req, res, next) => {
  if (!req.user) throw new UnauthorizedError();
  const isOwner = String(req.user.id) === String(req.params[param]);
  if (!isOwner && req.user.role !== 'admin') throw new ForbiddenError();
  next();
};
```

In a larger system, check **permissions** and not role names. A new role then needs one line, not a search through all routes:

<!-- code: api/src/middleware/authorize.js#permissions -->
```js
const PERMISSIONS = {
  user: ['order:create', 'order:read:own'],
  support: ['order:read:any'],
  admin: ['order:create', 'order:read:any', 'order:refund', 'user:delete'],
};

export const requirePermission = (permission) => (req, res, next) => {
  if (!req.user) throw new UnauthorizedError();
  if (!PERMISSIONS[req.user.role]?.includes(permission)) throw new ForbiddenError();
  next();
};
```

## Task 4: request validation

The registration rules are `registerBody` in the schema above: name, email, password and phone. The middleware is reusable for any schema:

<!-- code: api/src/middleware/validate.js#validate -->
```js
import { BadRequestError } from '../errors/AppError.js';

// schemas: { body, params, query }. Clean values go to req.validated.
// In Express 5 req.query is a getter, so it cannot be overwritten.
export const validate = (schemas) => (req, res, next) => {
  const validated = {};
  const details = [];
  for (const [part, schema] of Object.entries(schemas)) {
    const result = schema.safeParse(req[part] ?? {});
    if (result.success) validated[part] = result.data;
    else {
      for (const issue of result.error.issues) {
        details.push({ in: part, field: issue.path.join('.'), message: issue.message });
      }
    }
  }
  if (details.length > 0) throw new BadRequestError('Validation failed', details);
  req.validated = validated;
  next();
};
```

Use it as `validate({ body: registerBody })`.

**Say it:** I collect all problems and return them together, so the user can fix the form in one go. The cleaned values go to `req.validated`, so the handler can only use checked data.

**Why validate on the server if React already does?** Anyone can call the API without your page. Browser checks are for comfort, server checks are for safety.

## Task 5: pagination

`GET /api/users?page=2&limit=10` uses `findPage`, `count` and `list` from task 1. The answer:

```json
{ "success": true, "data": [], "page": 2, "limit": 10, "totalRecords": 100, "totalPages": 10 }
```

It is the shape from your question, plus `success` from the standard format in task 9.

**The rules**
- `offset = (page - 1) * limit` and `totalPages = ceil(total / limit)`.
- Always `ORDER BY` something unique. Without it, rows can repeat or go missing between pages.
- Put a maximum on `limit`.

**Follow-up:** *Page 50,000 is slow. Why?* `OFFSET 500000` makes the database read and throw away 500,000 rows. Use a cursor: "give me rows after the last one I saw". See chapter [12](12-sql-coding.md), question 12.

## Task 6: file upload with Multer

<!-- code: api/src/uploads/upload.routes.js#upload -->
```js
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { BadRequestError } from '../errors/AppError.js';
import { sendSuccess } from '../utils/response.js';

const upload = multer({
  storage: multer.memoryStorage(),                 // fine for small images only
  limits: { fileSize: 2 * 1024 * 1024, files: 1 }, // 2 MB. Multer stops reading when it is passed.
  fileFilter: (req, file, callback) => {           // first, cheap check: the client controls this value
    const ok = ['image/png', 'image/jpeg', 'image/webp'].includes(file.mimetype);
    callback(ok ? null : new BadRequestError('Only PNG, JPEG or WebP images are allowed'), ok);
  },
});

// Second, real check: look at the first bytes of the content
function detectImage(buffer) {
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export function createUploadRouter({ directory, publicUrl, authenticate }) {
  const router = Router();
  router.post('/images', authenticate, upload.single('image'), async (req, res) => {
    if (!req.file) throw new BadRequestError('Field "image" is required');
    const extension = detectImage(req.file.buffer);
    if (!extension) throw new BadRequestError('File content is not a supported image');

    // Our own name: the user's file name could be "../../app.js" or overwrite another file
    const name = `${randomUUID()}.${extension}`;
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, name), req.file.buffer, { flag: 'wx' });
    sendSuccess(res, { url: `${publicUrl}/uploads/${name}`, size: req.file.size }, { status: 201 });
  });
  return router;
}
```

**The five risks and their answers**

| Risk | Answer |
|---|---|
| Huge file fills memory or disk | `limits.fileSize` |
| HTML or a script named `photo.png` | Check the first bytes, not only the MIME type, which the client writes |
| Name like `../../app.js` | Create our own name with a UUID |
| Overwriting another file | UUID, and the `wx` flag |
| Browser runs an uploaded file | Helmet sends `nosniff`. Serve files from another domain if you can |

**Follow-up:** *What changes in production?* Containers lose their disk and there are several of them, so store files in S3. For large files, give the browser a **presigned URL** so it uploads straight to S3 and your server never touches the bytes.

## Task 7: rate limiting, 100 per IP in 15 minutes

<!-- code: api/src/middleware/rateLimit.js#library -->
```js
import { rateLimit } from 'express-rate-limit';
import { TooManyRequestsError } from '../errors/AppError.js';

export const apiLimiter = (options = {}) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,                    // per IP per window
  standardHeaders: 'draft-8',    // tells the client how many requests are left
  legacyHeaders: false,
  handler: (req, res, next) => next(new TooManyRequestsError()),
  // store: new RedisStore(...)  // needed with more than one server: the default store is in memory
  ...options,
});
// Behind a load balancer also set app.set('trust proxy', 1), or every user shares the balancer's IP.
```

If they say "without a library":

<!-- code: api/src/middleware/rateLimit.js#custom -->
```js
// The same idea without a library: fixed window counter per IP
export function createFixedWindowLimiter({ store, limit, windowSeconds, keyOf = (req) => req.ip }) {
  return async function limiter(req, res, next) {
    const count = await store.increment(`rate:${keyOf(req)}`, windowSeconds);
    res.set('RateLimit-Limit', String(limit));
    res.set('RateLimit-Remaining', String(Math.max(0, limit - count)));
    if (count > limit) {
      res.set('Retry-After', String(windowSeconds));
      throw new TooManyRequestsError();
    }
    next();
  };
}
```

`store.increment` is in [stores.js](code/api/src/utils/stores.js), with an in-memory and a Redis version.

**Say it:** Behind a load balancer, all requests seem to come from one IP, so I set `trust proxy` to the exact number of proxies. With several servers, the counter must be in Redis.

**Follow-up:** *Many users behind one office IP?* Limit by user id after login, and by IP only for login and public routes.

## Task 8: global error handler

Shown with a full explanation in chapter [09](09-error-handling.md).

## Task 9: standard response format

<!-- code: api/src/utils/response.js#response -->
```js
// Success: { success: true, data, ...meta }     Failure: { success: false, error: { code, message, ... } }
export function sendSuccess(res, data, { status = 200, meta = {} } = {}) {
  return res.status(status).json({ success: true, data, ...meta });
}

export function sendError(res, status, { code, message, details, requestId }) {
  return res.status(status).json({ success: false, error: { code, message, details, requestId } });
}
```

```json
{ "success": false, "error": { "code": "EMAIL_TAKEN", "message": "Email is already registered", "requestId": "…" } }
```

**Say it:** The frontend can write one function that handles every answer. It checks `code`, which never changes, and not `message`, which may be translated.
**Do not** send status 200 with `success: false`. Caches, monitoring and `fetch` rely on the real status code. The official standard for error bodies is RFC 9457, "Problem Details". Naming it is a plus.

## Task 10: filtering and sorting

`GET /api/products?category=electronics&minPrice=1000&maxPrice=50000&sort=price&page=1&limit=20`

<!-- code: api/src/products/product.routes.js#productQuery -->
```js
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { NotFoundError } from '../errors/AppError.js';
import { sendSuccess } from '../utils/response.js';
import { idParams } from '../users/user.schemas.js';

// Column names cannot be sent as $1 parameters, so map allowed words to fixed SQL
const SORTS = {
  price: 'price ASC, id ASC',        // id makes the order exact when prices are equal
  '-price': 'price DESC, id DESC',
  name: 'name ASC, id ASC',
  '-created': 'created_at DESC, id DESC',
};

const productQuery = z.object({
  category: z.string().trim().min(1).max(50).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z.enum(Object.keys(SORTS)).default('-created'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, {
  message: 'minPrice must not be greater than maxPrice', path: ['minPrice'],
});

export async function searchProducts(db, { category, minPrice, maxPrice, sort, page, limit }) {
  const where = [];
  const values = [];
  const add = (condition, value) => { // builds "category = $1", "price >= $2", ...
    values.push(value);
    where.push(condition.replace('?', `$${values.length}`));
  };
  if (category !== undefined) add('category = ?', category);
  if (minPrice !== undefined) add('price >= ?', minPrice);
  if (maxPrice !== undefined) add('price <= ?', maxPrice);
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const [items, count] = await Promise.all([
    db.query(
      `SELECT id, name, category, price::float8 AS price FROM products ${whereSql}
       ORDER BY ${SORTS[sort]} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, limit, (page - 1) * limit]),
    db.query(`SELECT count(*)::int AS total FROM products ${whereSql}`, values),
  ]);
  const totalRecords = count.rows[0].total;
  return { data: items.rows, meta: { page, limit, totalRecords, totalPages: Math.ceil(totalRecords / limit) } };
}
```

**The important point:** values go through `$1`, but a **column name cannot be a parameter**. If you put `req.query.sort` into the SQL text, that is SQL injection. Map the allowed words to fixed SQL instead.

**The index for this query** is `(category, price, id)`. First the column compared with `=`, then the range and sort column.

**Trap:** `WHERE ($1 IS NULL OR category = $1)` looks tidy, but it often makes the planner choose a worse plan. Add only the conditions you need.

---

## Request logging, used in all of these

<!-- code: api/src/middleware/requestLogger.js#requestLogger -->
```js
import { randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';

export const requestContext = new AsyncLocalStorage();

export function createRequestLogger(logger) {
  return (req, res, next) => {
    const start = performance.now();
    req.id = randomUUID();
    res.set('X-Request-Id', req.id); // support can ask the user for this value

    res.on('finish', () => {
      logger.info({
        requestId: req.id,
        method: req.method,
        path: req.originalUrl.split('?')[0], // query strings can hold private data
        status: res.statusCode,
        durationMs: Math.round(performance.now() - start),
        userId: req.user?.id,
      }, 'request');
    });

    // Any function called during this request can read the id without passing it around
    requestContext.run({ requestId: req.id }, next);
  };
}
```

Each request gets an id. It is in the log and in the response, so one id connects a user complaint with the exact log lines.
