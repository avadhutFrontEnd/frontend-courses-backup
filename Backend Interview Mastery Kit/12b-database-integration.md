# 12b. Database integration in Node.js

---

## 1. A connection pool with `pg`

<!-- code: api/src/db/pool.js#pool -->
```js
import pg from 'pg';

export function createPool(connectionString, logger = console) {
  const pool = new pg.Pool({
    connectionString,
    max: 10,                         // per process! 4 processes x 10 = 40 database connections
    idleTimeoutMillis: 30_000,       // close connections nobody uses
    connectionTimeoutMillis: 3_000,  // wait at most 3 s for a free connection, then fail
    statement_timeout: 10_000,       // the server stops queries that run longer than 10 s
  });

  // An idle connection can break (database restart, network). Without this listener, the
  // 'error' event is unhandled and the whole Node process crashes.
  pool.on('error', (error) => logger.error({ err: error }, 'idle database client failed'));
  return pool;
}
```

**Explain each option.** `max` is per process. `connectionTimeoutMillis` is the one most people forget: its default is 0, so when the pool is empty, requests wait **forever**. With a limit they fail quickly and you see the problem.

Create **one** pool for the app, not one per request.

## 2. Parameterized INSERT

```js
const { rows } = await pool.query(
  'INSERT INTO users (name, email) VALUES ($1, $2) RETURNING id, name, email',
  [name, email],
);
const user = rows[0];
```
`RETURNING` gives you the new row without a second query.

**Many rows in one statement:**
```js
await pool.query(
  'INSERT INTO tags (name) SELECT * FROM unnest($1::text[])',
  [names],
);
```

## 3. Parameterized UPDATE

```js
const { rows } = await pool.query(
  'UPDATE users SET name = $2, updated_at = now() WHERE id = $1 RETURNING id, name',
  [id, name],
);
if (rows.length === 0) throw new NotFoundError('User');
```
Check the result. An update that matches nothing is not an error for PostgreSQL. And never forget the `WHERE`.

## 4 and 5. A transaction on several tables, with rollback

A helper keeps the difficult part in one place:

<!-- code: api/src/db/transaction.js#withTransaction -->
```js
export async function withTransaction(pool, work) {
  const client = await pool.connect(); // one connection for the whole transaction
  let broken;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      broken = rollbackError; // the connection itself is dead
    }
    throw error; // always tell the caller: a swallowed error looks like success
  } finally {
    client.release(broken); // always runs, so no leak. Passing an error removes the client from the pool.
  }
}
```

**The three rules**
1. All statements must use the **same client**. `pool.query('BEGIN')` is a real bug: the next `pool.query` may use another connection.
2. On any error: `ROLLBACK`, then throw again.
3. `release()` in `finally`, always.

An order that touches four tables (`orders`, `products`, `order_items`, `outbox`):

<!-- code: api/src/orders/order.service.js#createOrder -->
```js
import { withRetryableTransaction } from '../db/transaction.js';
import { ConflictError } from '../errors/AppError.js';

export function createOrder(pool, { userId, items }) {
  // Always lock products in the same order, or two orders can deadlock (A then B, B then A)
  const sorted = [...items].sort((a, b) => a.productId - b.productId);

  return withRetryableTransaction(pool, async (client) => { // use client, never pool, in here
    const { rows: [order] } = await client.query(
      'INSERT INTO orders (user_id) VALUES ($1) RETURNING id', [userId]);

    for (const { productId, quantity } of sorted) {
      // Check and reduce stock in one statement. Two buyers cannot both take the last item.
      const { rows: [product] } = await client.query(
        `UPDATE products SET stock = stock - $2
         WHERE id = $1 AND stock >= $2 RETURNING price`, [productId, quantity]);
      if (!product) throw new ConflictError(`Product ${productId} is out of stock`, 'OUT_OF_STOCK');

      await client.query(
        'INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES ($1, $2, $3, $4)',
        [order.id, productId, quantity, product.price]); // price from the database, not from the client
    }

    const { rows: [saved] } = await client.query(
      `UPDATE orders SET total_amount = (SELECT sum(quantity * unit_price) FROM order_items WHERE order_id = $1)
       WHERE id = $1 RETURNING id, total_amount AS "totalAmount", status`, [order.id]);

    // Same transaction: the event exists if, and only if, the order exists (outbox pattern)
    await client.query('INSERT INTO outbox (type, payload) VALUES ($1, $2)',
      ['order.created', JSON.stringify({ orderId: saved.id, userId })]);
    return saved;
  });
}
```

**What to say about it**
- If the second product is out of stock, the first stock change and the order row disappear too. There is a test for this.
- `stock >= $2` inside the `UPDATE` makes check and change one step. Ten buyers, one item left: exactly one succeeds. This is tested too.
- **No HTTP call inside a transaction.** A slow payment provider would hold the row locks for everyone.

A deadlock or serialization failure is safe to repeat, so there is a version with retry:

<!-- code: api/src/db/transaction.js#retryTransaction -->
```js
const RETRYABLE = new Set(['40001', '40P01']); // serialization failure, deadlock detected

export async function withRetryableTransaction(pool, work, attempts = 3) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await withTransaction(pool, work);
    } catch (error) {
      if (!RETRYABLE.has(error.code) || attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 50 * attempt));
    }
  }
}
```

## 6. Handling connection errors

Three moments, three answers:

| When | What to do |
|---|---|
| At startup | Retry a few times, then exit with an error |
| An idle connection breaks | `pool.on('error')`, or the process crashes |
| During a request | Fail fast, answer 500 or 503, log it, let the health check show it |

<!-- code: api/src/db/pool.js#connectWithRetry -->
```js
// At startup the database may still be booting: try a few times, then give up loudly
export async function waitForDatabase(pool, { attempts = 5, delayMs = 500 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (error) {
      if (attempt >= attempts) throw new Error('Database is not reachable', { cause: error });
      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
    }
  }
}
```

## 7. How to prevent connection leaks
**Say it:** A leak is a client that was borrowed and never returned. After ten of them, the pool is empty and every request hangs. I use `pool.query` for single statements, because it returns the client by itself. For transactions I use one helper with `release` in `finally`.

**How to notice it:** `pool.idleCount` stays 0 and `pool.waitingCount` grows, while the database is not busy. The export test in this kit closes the browser connection in the middle and then checks that no client is missing.

## 8. The repository pattern

The complete example is `createUserRepository` in chapter [10](10-express.md), task 1.

**Say it:** One module holds the SQL for one entity, and offers functions such as findById and create. The service does not know which database is behind it, so I can pass a fake in tests.

**The useful trick:** the repository takes `db`, which is a pool *or* a transaction client:
```js
await withTransaction(pool, async (client) => {
  const users = createUserRepository(client); // same functions, now inside the transaction
  await users.create(input);
});
```

**Is it always good?** With Prisma or TypeORM you already have such a layer. Another one on top can be useless code. Say this if they ask about ORMs.

**Raw SQL, query builder or ORM?** ORM: fast to write, typed, but check the SQL it creates (N+1). Raw SQL: full control, more manual work. Many teams use an ORM for simple work and raw SQL for reports.
