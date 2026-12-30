# 18. Real-world scenarios

These questions decide most interviews at three years. The interviewer wants to hear how you think.

**The five steps for every answer**
1. **Clarify:** one or two questions that would change your design.
2. **Name the cause,** not only the symptom.
3. **Simple fix first,** then what you add at larger scale.
4. **Trade-off:** what your solution costs.
5. **Proof:** how you would check that it works.

Your existing [scenario bank](../Nodejs%20Backend%20Kit/scenarios/README.md) has 33 more scenarios, with short spoken answers and memory beats. Links below point to the matching ones.

---

# A. The five detailed scenarios

## Scenario 1: the user clicks "Pay" twice

**Clarify:** "Does the payment provider accept an idempotency key?" "Can a customer have the order open in two tabs?"

**Say it:** The request is slow, so the user clicks again, and the server sees two valid requests. Disabling the button helps the user, but is no protection, because the browser or a proxy can repeat the request too. So the server must recognise the second one. The client creates one idempotency key per payment and sends it with each try. Before I call the provider, I insert a payment row with that key. A unique constraint lets only one request succeed. The second gets the saved result, or "still in progress". I pass the same id to the provider, so it cannot charge twice either.

**The table does most of the work:**

<!-- code: api/src/db/schema.sql#payments -->
```sql
CREATE TABLE payments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         integer        NOT NULL REFERENCES users (id),
  order_id        integer        NOT NULL REFERENCES orders (id),
  amount          numeric(12, 2) NOT NULL,
  status          text           NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed')),
  idempotency_key text           NOT NULL,
  provider_ref    text,
  updated_at      timestamptz    NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)     -- same click, sent twice
);
-- Two tabs with two different keys: still only one live payment per order
CREATE UNIQUE INDEX one_live_payment_per_order ON payments (order_id) WHERE status IN ('pending', 'succeeded');
```

<!-- code: api/src/payments/payment.service.js#payment -->
```js
import { withTransaction } from '../db/transaction.js';
import { AppError, ConflictError, NotFoundError } from '../errors/AppError.js';

export function createPaymentService({ pool, gateway }) {
  return async function pay({ userId, orderId, idempotencyKey }) {
    const { rows: [order] } = await pool.query(
      'SELECT id, total_amount FROM orders WHERE id = $1 AND user_id = $2', [orderId, userId]);
    if (!order) throw new NotFoundError('Order');

    // 1. Claim. Only one request can insert this row; the unique indexes decide who wins.
    const { rows: [created] } = await pool.query(
      `INSERT INTO payments (user_id, order_id, amount, idempotency_key) VALUES ($1, $2, $3, $4)
       ON CONFLICT DO NOTHING RETURNING *`, [userId, orderId, order.total_amount, idempotencyKey]);
    const payment = created ?? await findEarlierPayment({ userId, orderId, idempotencyKey });
    if (payment.status !== 'pending') return payment; // replay the first result

    // 2. Charge, outside any database transaction: a slow provider must not hold locks.
    let charge;
    try {
      charge = await gateway.charge({ amount: payment.amount, idempotencyKey: payment.id });
    } catch (error) {
      // A timeout is not a "no". Money may have moved, so the row stays pending.
      throw new AppError('Payment result is not known yet', 503, { code: 'PAYMENT_UNKNOWN', cause: error });
    }

    // 3. Save the result. The payment and the order change together.
    return withTransaction(pool, async (client) => {
      const { rows: [saved] } = await client.query(
        `UPDATE payments SET status = $2, provider_ref = $3, updated_at = now()
         WHERE id = $1 RETURNING *`, [payment.id, charge.approved ? 'succeeded' : 'failed', charge.id]);
      if (charge.approved) await client.query("UPDATE orders SET status = 'paid' WHERE id = $1", [orderId]);
      return saved;
    });
  };

  async function findEarlierPayment({ userId, orderId, idempotencyKey }) {
    const { rows: [earlier] } = await pool.query(
      'SELECT * FROM payments WHERE user_id = $1 AND idempotency_key = $2', [userId, idempotencyKey]);
    if (!earlier) throw new ConflictError('This order is already paid or being paid', 'ALREADY_PAID');
    if (earlier.order_id !== orderId) throw new AppError('Key was used for another order', 422, { code: 'KEY_REUSED' });
    if (earlier.status !== 'pending') return earlier;

    // Pending: still running, or the server died half way. After a minute, let one request continue.
    // That is safe because the gateway gets the same key and will not charge twice.
    const { rows: [resumed] } = await pool.query(
      `UPDATE payments SET updated_at = now()
       WHERE id = $1 AND status = 'pending' AND updated_at < now() - interval '1 minute' RETURNING *`, [earlier.id]);
    if (!resumed) throw new ConflictError('Payment is in progress, try again shortly', 'IN_PROGRESS');
    return resumed;
  }
}
```

**Every case, one by one**

| Situation | Result |
|---|---|
| Two clicks, same key, same moment | One inserts. The other gets 409 "in progress" |
| Repeat after success | The saved result. No second charge |
| Two tabs, two different keys | The second unique index refuses: "already paid" |
| Card declined | Status `failed`. A new key may try again |
| Provider timeout | **Unknown, not failed.** The row stays `pending` |
| Our server dies after charging | Still `pending`. After a minute, a retry asks the provider again with the same key and gets the first charge |

**Why is the provider call outside the transaction?** It may take ten seconds. Locks and a pool connection would be held all that time.

**Trade-offs:** one more table, and a `pending` state that somebody must finish. A job should check old pending payments with the provider, and the provider's webhook is the most reliable final answer.

**Proof:** the test sends two requests at the same moment and counts the charges: one.
**More:** [A1 in the scenario bank](../Nodejs%20Backend%20Kit/scenarios/02-api-design.md).

## Scenario 2: export one million records to CSV

**Question inside the question:** *would you load all rows into an array?*

**Say it:** No. A million objects can take hundreds of megabytes, two exports together can crash the process, and the user sees nothing until the end. I read with a database cursor, a thousand rows at a time, turn each row into a CSV line in a transform stream, and send it straight to the response. `pipeline` connects them and handles backpressure: if the user's connection is slow, the cursor waits. Memory stays flat.

<!-- code: api/src/orders/order.export.js#csvExport -->
```js
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import QueryStream from 'pg-query-stream';

const escapeCell = (value) => {
  let text = value === null ? '' : value instanceof Date ? value.toISOString() : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`; // stop Excel from running it as a formula
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export async function exportOrdersCsv(pool, res) {
  const client = await pool.connect(); // a cursor needs its own connection
  let failure;
  try {
    // A server-side cursor: PostgreSQL sends 1000 rows at a time
    const rows = client.query(new QueryStream(
      `SELECT o.id, u.name, o.total_amount, o.status, o.created_at
       FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id`, [], { batchSize: 1000 }));

    const toCsv = new Transform({
      writableObjectMode: true, // rows go in as objects, text comes out
      construct(callback) { this.push('id,name,total,status,created_at\n'); callback(); },
      transform(row, encoding, callback) { callback(null, `${Object.values(row).map(escapeCell).join(',')}\n`); },
    });

    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="orders.csv"' });
    await pipeline(rows, toCsv, res); // a slow browser slows the cursor down: that is backpressure
  } catch (error) {
    failure = error; // for example, the user closed the tab
    throw error;
  } finally {
    client.release(failure);
  }
}
```

**Points that show depth**
- Without a cursor, `pg` loads the full result into memory, even if you use a stream after it.
- If the user closes the tab, `pipeline` fails and the client is released **with the error**, so a half-read connection does not return to the pool. The test does exactly this.
- After the first byte, the status is already 200. An error later can only cut the connection.
- Cells that start with `=` can run as formulas in Excel. That is called CSV injection.

**At larger scale:** a job writes the file to S3 and the user gets a link. That survives timeouts and deploys, and runs against a read replica.
**Trade-off:** streaming is simple and starts at once, but an interrupted download starts again from zero.

## Scenario 3: `/api/dashboard` takes eight seconds

**Clarify:** "Always, or only sometimes? For everyone, or only for big customers? Since when?"

**Say it:** I measure before I change anything. I log the time of each step in the request: each query, each external call. Say I find four queries one after another, and one takes five seconds. I look at its plan with `EXPLAIN ANALYZE`, and add the missing index. Then I run the independent queries together. If the numbers may be one minute old, I cache the result in Redis. And I check that we do not load data the page never shows.

**The order of work**

| Step | Tool | Typical finding |
|---|---|---|
| 1. Where is the time? | Trace, or timing logs | 7 of 8 seconds in the database |
| 2. Which query? | `pg_stat_statements` | One slow, or 200 small ones (N+1) |
| 3. Why? | `EXPLAIN (ANALYZE, BUFFERS)` | Seq Scan, bad estimate |
| 4. Fix | Index, join, `Promise.all` | |
| 5. Avoid the work | Cache, summary table | |
| 6. Check | Compare p95 before and after | |

**Careful with `Promise.all` on queries:** each one takes a pool connection. Ten dashboard users with six parallel queries want 60 connections from a pool of 10.

**Trade-off:** a cache shows old data and must be invalidated. So fix the query first, and do not hide a bad query behind a cache.
**More:** [D1](../Nodejs%20Backend%20Kit/scenarios/05-databases-indexing.md), [C1 and C2](../Nodejs%20Backend%20Kit/scenarios/09-caching-redis.md).

## Scenario 4: two users book the last room

**Clarify:** "Do guests book a specific room, or any room of a type?" "Do we hold the room while they pay?"

**Say it:** The bug is "check, then book". Both requests check at the same time, both see a free room, and both book. The check and the change must be one step, and the database is the right place for that.

**Way 1: any room of a type.** One atomic statement:

<!-- code: api/src/bookings/booking.service.js#conditional -->
```js
// Way 3: a single counter. One atomic statement, no explicit lock needed.
export async function takeOne(db, { roomType, night }) {
  const { rowCount } = await db.query(
    `UPDATE room_inventory SET available = available - 1
     WHERE room_type = $1 AND night = $2 AND available > 0`, [roomType, night]);
  return rowCount === 1; // false: someone else got the last one
}
```

For several nights, lock all nights first, in date order:

<!-- code: api/src/bookings/booking.service.js#inventory -->
```js
// Way 2: "any Deluxe room". One counter per night; every night must have a room left.
export function reserveNights(pool, { roomType, checkIn, checkOut }) {
  return withTransaction(pool, async (client) => {
    // Lock the nights in date order, so overlapping requests wait instead of deadlocking
    const { rows } = await client.query(
      `SELECT night, available FROM room_inventory
       WHERE room_type = $1 AND night >= $2 AND night < $3
       ORDER BY night FOR UPDATE`, [roomType, checkIn, checkOut]);
    const nights = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000);
    if (rows.length !== nights || rows.some((row) => row.available < 1)) {
      throw new ConflictError('No room left for these dates', 'SOLD_OUT');
    }
    await client.query(
      `UPDATE room_inventory SET available = available - 1
       WHERE room_type = $1 AND night >= $2 AND night < $3`, [roomType, checkIn, checkOut]);
  });
}
```

**Way 2: a specific room.** An exclusion constraint makes overlapping dates impossible:

<!-- code: api/src/db/schema.sql#bookings -->
```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE rooms (
  id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL
);

CREATE TABLE bookings (
  id      integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id integer   NOT NULL REFERENCES rooms (id),
  user_id integer   NOT NULL REFERENCES users (id),
  stay    daterange NOT NULL,
  -- The database itself refuses two bookings of one room with overlapping dates
  CONSTRAINT no_double_booking EXCLUDE USING gist (room_id WITH =, stay WITH &&)
);

-- The other common model: a counter per room type and night
CREATE TABLE room_inventory (
  room_type text    NOT NULL,
  night     date    NOT NULL,
  available integer NOT NULL CHECK (available >= 0),
  PRIMARY KEY (room_type, night)
);
```

<!-- code: api/src/bookings/booking.service.js#exclusion -->
```js
// Way 1: a specific room. Requests for the same room queue up, and the constraint is the safety net.
export function bookRoom(pool, { roomId, userId, checkIn, checkOut }) {
  return withTransaction(pool, async (client) => {
    // Without this lock the constraint still prevents double booking, but many
    // simultaneous inserts can deadlock, and each deadlock costs a second.
    const { rowCount } = await client.query('SELECT 1 FROM rooms WHERE id = $1 FOR UPDATE', [roomId]);
    if (rowCount === 0) throw new NotFoundError('Room');
    try {
      const { rows: [booking] } = await client.query(
        `INSERT INTO bookings (room_id, user_id, stay)
         VALUES ($1, $2, daterange($3, $4, '[)')) RETURNING id`, // [) = the check-out day is free again
        [roomId, userId, checkIn, checkOut]);
      return booking;
    } catch (error) {
      if (error.code === '23P01') throw new ConflictError('Room is already booked for these dates', 'ROOM_TAKEN');
      throw error;
    }
  });
}
```

**A lesson from testing this code:** the first version had only the constraint. It never double-booked. But eight requests at the same moment deadlocked, and it took seven seconds. With the lock on the room row, it takes milliseconds. A solution can be correct and still too slow, so test it with parallel requests.

**Holding while paying:** store `held_until = now() + 10 minutes`. A job frees expired holds. Never keep a database transaction open while a person types a card number.

**Trade-off:** pessimistic locks make others wait, but they are predictable. With optimistic locking, nobody waits, but people fail at the end and must try again. For the last room, waiting a few milliseconds is better.

## Scenario 5: order placed, then email, SMS and notification

**Question inside the question:** *should all this happen in the same request?*

**Say it:** Only saving the order. The rest does not decide if the order is valid. If I send the email in the request, the user waits for the mail server, and if it is down, a good order fails. So I save the order and an "order created" event in one transaction. A relay sends the event to a queue. Three separate consumers handle email, SMS and push. Each has its own retries and dead-letter queue, so a broken SMS provider does not stop the emails.

```text
POST /orders ── transaction ──> orders + outbox ──> 201 to the user
                                        │
                                  outbox relay ──> topic "order.created"
                                                     ├─> email queue ──> worker
                                                     ├─> sms queue   ──> worker
                                                     └─> push queue  ──> worker
```

The code: `createOrder` and `relayOutbox` in chapters [12b](12b-database-integration.md) and [15](15-events-queues.md), and the email worker in [15](15-events-queues.md).

**Follow-ups**
- *Why not just `queue.add()` after the insert?* If the process dies in between, the customer never gets an email. The outbox closes this gap.
- *Can an email go out twice?* Yes, delivery is at least once. The consumer remembers finished ids.
- *What does the user see?* The order at once, the email some seconds later.

**Trade-off:** more moving parts, and you must monitor the queue. For a small app, one table and one worker are enough. You do not need Kafka.

---

# B. The fifteen scenarios

### 1. An API takes 10 seconds
See scenario 3. **One more idea:** if the work is really that long, such as a report, make it a job: answer 202 and let the client ask for the status.

### 2. 10,000 requests at the same moment
**Say it:** First I ask if it is a one-time peak or normal traffic, and if it is reading or writing. Node can hold the connections. The database cannot run 10,000 queries together. For reads, a CDN and cache answer most of them. For writes, I put them in a queue and let workers process them at a safe speed. The pool limits queries, the rate limiter stops abuse, and when it is still too much, I answer 503 quickly. A fast "no" is better than everyone waiting until a timeout.
**Proof:** a load test with k6 against a copy of production.
**Trade-off:** with a queue, the user gets "accepted" and not "done".

### 3. The server crashes unexpectedly
**Say it:** First get it running again: the platform should restart it, and several instances mean users hardly notice. If it started after a deploy, I roll back. Then the cause: the last log lines, the exit code, and memory before the crash. Exit code 1 with a stack trace is an uncaught error. 137 means it was killed, often for too much memory. "Heap out of memory" is a leak or one very large request.
**Prevent it:** alerts, error tracking such as Sentry, and a test for the bug.

### 4. The database is not available
**Say it:** Fail fast and clearly. A short connection timeout, so requests do not pile up. 503 with `Retry-After`. Cached data where that is acceptable. The readiness check fails, but **not** the liveness check, because restarting my servers does not repair the database. The pool reconnects by itself. When it comes back, thousands of retries at once can kill it again, so clients need backoff with jitter.
**At the infrastructure level:** a standby with automatic failover, like RDS Multi-AZ.

### 5. The user clicks payment twice
Scenario 1 above.

### 6. Two users update the same record
**Say it:** Without protection, the last save wins and the first person's work disappears without any message. That is a *lost update*. For a form that a person edits for minutes, I use optimistic locking with a version number: the second save gets 409, and the screen shows "this was changed, please reload". For a short automatic change like stock, I use one atomic update.
Code: chapter [11](11-postgresql-concepts.md), question 20. **In HTTP** the same idea is `ETag` with `If-Match`, and 412 as the answer.

### 7. A 500 MB file upload
**Say it:** I do not want it to go through my API at all. The API checks the user and the size, and creates a presigned URL. The browser uploads directly to S3, in parts, so a lost connection repeats only one part. S3 then triggers a job that checks and processes the file. If it must pass through Node, I stream it to storage with a size limit, and never use memory storage.
**Do not trust the browser:** put the size limit in the presigned request, and check the content afterwards.

### 8. An external API is not available
**Say it:** Every call gets a timeout, about two seconds, not the default. For temporary errors, two or three retries with backoff and jitter. If it keeps failing, a circuit breaker stops the calls. And a plan B: the last known value, a simpler page, or a queue that sends it later.
**The danger:** without a timeout, *my* service goes down too, because all requests wait for theirs. This is a cascading failure.

### 9. Memory grows all the time
Chapter [14](14-performance-scalability.md), question 4. **Say also:** as a short-term measure, I restart instances one by one to win time, and say clearly that this is not the fix.
**More:** [PD1](../Nodejs%20Backend%20Kit/scenarios/13-production-debugging.md).

### 10. The API returns duplicate records
**Say it:** I first check if the duplicates are in the table or only in the result. In the result: usually a join with a one-to-many table, or paging without a unique sort. In the table: a missing unique constraint and two requests at once, or a queue message processed twice. The fix is different. For the first, I correct the query with `EXISTS`, or group first. For the second, I clean the data and add the constraint.
**Warning:** adding `DISTINCT` hides the problem, and makes sums wrong elsewhere.

### 11. The JWT expires while the user is working
**Say it:** The user should not notice. The API answers 401, the client calls refresh with the HttpOnly cookie, gets a new access token and repeats the request once. If ten requests fail together, they share one refresh. If the refresh token has expired too, I send the user to login, but keep the form data.
Code: `createApiClient` in chapter [13](13-auth-security.md), task 3.

### 12. The API is slow after a deployment
**Say it:** I compare the graphs before and after the deploy. If users are affected and the deploy is the likely cause, I **roll back first** and investigate later. Then I look at the diff: a new query without an index, an N+1, a new synchronous call, a changed pool size, or a cache that is empty after the restart.
**When can you not roll back?** When a migration removed a column. That is why migrations must work with the old and the new code.
**Prevent it:** canary releases, which send 5% of the traffic to the new version first.

### 13. Several jobs update the same data
**Say it:** Best is to need no lock: an atomic update such as `SET total = total + $1`. If I must read, calculate and write, I lock the row with `FOR UPDATE`, or an advisory lock with the customer's id. I can also send all jobs for one customer to the same partition, so they run one after another.
**Also:** always lock in the same order, or you get deadlocks.

### 14. A background job fails
**Say it:** It depends on the error. Temporary: retry with growing pauses. Permanent, such as invalid data: directly to the dead-letter queue, since retrying cannot help. An alert tells the team, somebody fixes the cause, and the job is sent again. Because a job can fail half way, it must be safe to run twice.
**Watch:** the number of dead jobs, and the age of the oldest waiting job.

### 15. A user sees another user's data
**Say it:** This is a security incident, so I first close the hole, and then find out who was affected from the access logs, and inform the people responsible for security. The usual cause: the endpoint checks the login but not the owner. `/orders/124` works for anyone who changes the number. This is called IDOR, or broken object-level authorization. The fix is to put the owner in the query:

<!-- code: api/src/orders/order.service.js#getOrder -->
```js
// Ownership is part of the query. Someone else's order looks the same as a missing one.
export async function getOrderForUser(db, { orderId, userId }) {
  const { rows } = await db.query(
    'SELECT id, total_amount AS "totalAmount", status FROM orders WHERE id = $1 AND user_id = $2',
    [orderId, userId]);
  return rows[0] ?? null;
}
```

I answer 404 and not 403, so nobody learns that the order exists. UUIDs make guessing harder, but they are not the fix.
**A second possible cause:** a cache. If the key is `/api/profile` without the user id, or a CDN stores a private answer, users see each other's data. Send `Cache-Control: private, no-store`.
**Prevent it:** for each endpoint, a test where user B asks for user A's resource. For many tenants, row-level security in PostgreSQL.

---

# C. Added: more scenarios that are asked often

### 16. A cron job runs three times after scaling
Chapter [15](15-events-queues.md), task 6.

### 17. Random 502 errors behind a load balancer
**Say it:** Node closes idle connections after 5 seconds, the balancer after 60. Sometimes the balancer uses a connection that Node is just closing. I set `keepAliveTimeout` in Node longer than the balancer's. I would also check if they come during deploys, which points to missing graceful shutdown.

### 18. Add a required column to a table with 50 million rows
**Say it:** In steps. Add it as nullable, which is instant. Deploy code that writes it. Fill the old rows in batches of a few thousand. Add a `CHECK (col IS NOT NULL) NOT VALID`, validate it, then set `NOT NULL`. I set a short `lock_timeout`, because a waiting `ALTER TABLE` blocks all queries behind it.

### 19. Everything is fast in development and slow in production
**Say it:** Usually the amount of data. With 100 rows, each query is fast. I would test with realistic data. Other causes: network distance to the database, a smaller CPU limit in the container, and a cold cache.

### 20. A customer says "it does not work", but the logs show nothing
**Say it:** I ask for the time, the account, and the request id from the error message. I check if the request reached us at all: the browser's network tab, the CDN, the load balancer log. CORS errors and blocked requests never appear in the application log.
