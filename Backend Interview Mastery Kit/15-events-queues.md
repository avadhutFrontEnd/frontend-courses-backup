# 15. Events, queues and background jobs

More detail: lessons [21](../Nodejs%20Backend%20Kit/21-eventemitter.md), [114](../Nodejs%20Backend%20Kit/114-message-queues-async-jobs.md) and [115](../Nodejs%20Backend%20Kit/115-scheduled-jobs.md).

---

# A. Questions

### 1. What is EventEmitter?
**Say it:** A Node class for the observer pattern. Code registers listeners with `on`, and `emit` calls them. Streams and servers are built on it. It works inside one process only, and events are lost when the process stops. So it is not a message queue.

### 2. How does event-driven architecture work?
**Say it:** A service announces that something happened, such as "order created". Other services react, and the first one does not know them. I can add a new reaction without touching the order code. The price: the flow is harder to follow, and data is correct only after a short delay (eventual consistency).

**Event or command?** An event says what happened, "OrderPlaced". A command asks for something, "SendEmail".

### 3. Synchronous or asynchronous listeners?
**Say it:** `emit` calls all listeners immediately, one after another, and waits for their synchronous part. A slow listener blocks everything. An async listener starts, but emit does not wait for it, and if it fails, the rejection is unhandled. `captureRejections: true` sends such errors to the `error` event.

### 4. What is RabbitMQ?
**Say it:** A message broker. Producers send to an exchange, which routes messages to queues by rules. A consumer takes a message, confirms it, and then it is deleted. It is good for jobs and flexible routing.

### 5. What is Kafka?
**Say it:** A distributed log. Messages are added to a topic and stay there for a set time. Each consumer group remembers its own position, so several groups can read the same data, and I can read old data again. It is made for very large streams of events.

| | RabbitMQ | Kafka | SQS | BullMQ |
|---|---|---|---|---|
| Model | Queue | Log | Managed queue | Library on Redis |
| After reading | Deleted | Stays | Deleted | Kept or removed, as set |
| Read again | No | Yes | No | No |
| Order | Per queue, one consumer | Per partition | Only in FIFO queues | Mostly, with concurrency 1 |
| Choose for | Jobs, routing | Event streams, analytics | Jobs on AWS without operations work | Jobs in a Node app that has Redis |

**Kafka detail:** messages with the same key go to the same partition and keep their order. Use the order id as the key.

### 6. What is a message queue?
**Say it:** A buffer between the part that creates work and the part that does it. The API answers quickly, the worker works at its own speed, and jobs survive if the worker is down. In busy times, the queue gets longer instead of the system failing.

### 7. What is a dead-letter queue?
**Say it:** A place for messages that failed too many times. Without it, a broken message is tried forever and can block others. I set an alert on it, look at the cause, fix it, and send the messages again.

### 8. What is message acknowledgment?
**Say it:** The consumer tells the broker "done, you can delete it". I confirm **after** the work. If the worker crashes first, the message is delivered again. If I confirm before the work, a crash loses it.

SQS does this with a *visibility timeout*: the message is hidden for a while and comes back if it is not deleted. Set this time longer than the job takes.

### 9. What is message retry?
**Say it:** Trying a failed message again with growing pauses and a maximum number of tries, then the dead-letter queue. Errors that can never succeed, such as invalid data, go there directly.

### 10. What is idempotency?
**Say it:** Doing it twice has the same effect as doing it once. Queues deliver *at least once*, so duplicates will come. I store the id of each processed message with a unique constraint, in the same transaction as the work.

**"Exactly once" delivery** over a network is not possible in general. What we build is at-least-once delivery plus idempotent processing.

### 11. Queue or pub/sub?
**Say it:** In a queue, each message goes to **one** worker: share the work. In pub/sub, each message goes to **every** subscriber: tell everyone. On AWS, an SNS topic with several SQS queues combines both. Redis pub/sub does not store anything: a subscriber that is offline misses the message.

### 12. How do you process background jobs?
**Say it:** The API stores a small job, with ids and not whole objects, and answers 202. A separate worker process takes it, with limited concurrency, retries, and a dead-letter queue. I make jobs idempotent, and I watch the queue length and the age of the oldest job.

---

# B. Coding tasks

## 1. Custom EventEmitter
Chapter [03](03-js-advanced.md), question 10.

## 2, 3 and 4. Job processor: retries, and at most three at a time

One class answers all three tasks:

<!-- code: queues/job-queue.js#jobQueue -->
```js
// In-memory job queue: limited concurrency, retries with backoff, dead-letter list, no duplicate ids
import { EventEmitter } from 'node:events';

export class JobQueue extends EventEmitter {
  #handlers = new Map();
  #waiting = [];
  #active = 0;
  #knownIds = new Set();
  #retryTimers = new Set();
  deadLetters = [];

  constructor({ concurrency = 3, maxAttempts = 3, baseDelayMs = 100 } = {}) {
    super();
    Object.assign(this, { concurrency, maxAttempts, baseDelayMs });
  }

  process(type, handler) {
    this.#handlers.set(type, handler);
  }

  // The same id is accepted once, so a double click or a retry does not add a second job
  add(type, data, { id = crypto.randomUUID() } = {}) {
    if (this.#knownIds.has(id)) return false;
    this.#knownIds.add(id); // a real queue would forget old ids after a while
    this.#waiting.push({ id, type, data, attempts: 0 });
    this.#fill();
    return true;
  }

  #fill() {
    while (this.#active < this.concurrency && this.#waiting.length > 0) {
      this.#active++;
      this.#run(this.#waiting.shift());
    }
  }

  async #run(job) {
    job.attempts++;
    try {
      const handler = this.#handlers.get(job.type);
      if (!handler) throw new Error(`No handler for ${job.type}`);
      const result = await handler(job.data, job);
      this.emit('completed', job, result);
    } catch (error) {
      this.#retryOrBury(job, error);
    } finally {
      this.#active--;
      this.#fill();
      if (this.#active === 0 && this.#waiting.length === 0 && this.#retryTimers.size === 0) this.emit('idle');
    }
  }

  #retryOrBury(job, error) {
    if (job.attempts >= this.maxAttempts) {
      this.deadLetters.push({ job, error: error.message }); // keep it: a person can look and replay
      this.emit('dead', job, error);
      return;
    }
    const delay = this.baseDelayMs * 2 ** (job.attempts - 1);
    const timer = setTimeout(() => { // waiting for a retry does not use a concurrency slot
      this.#retryTimers.delete(timer);
      this.#waiting.push(job);
      this.#fill();
    }, delay);
    this.#retryTimers.add(timer);
  }
}
```

**Use it**
```js
const queue = new JobQueue({ concurrency: 3, maxAttempts: 3 });
queue.process('resize', async ({ fileId }) => resize(fileId));
queue.on('dead', (job, error) => alertTeam(job, error));
queue.add('resize', { fileId: 7 }, { id: 'resize-7' });
```

**Walk through it**
- `#fill` starts jobs while fewer than three are active.
- `finally` frees the place, whether the job worked or failed.
- A failed job waits in a timer with 100, 200, 400 ms. It holds no place while waiting.
- After the last try it goes to `deadLetters`.

**Its limit, say it before they do:** the jobs are in memory. A restart loses them, and other servers do not see them. In production I use BullMQ, SQS or RabbitMQ.

## 5. Email notification queue with BullMQ

The producer, in the API:

<!-- code: queues/email-queue.js#producer -->
```js
import { Queue, Worker } from 'bullmq';

export function createEmailQueue(connection) {
  return new Queue('email', {
    connection,
    defaultJobOptions: {
      attempts: 5,
      backoff: { type: 'exponential', delay: 1000, jitter: 0.5 },
      removeOnComplete: { age: 24 * 3600 }, // or Redis memory grows forever
      removeOnFail: false,                  // failed jobs stay: this is our dead-letter list
    },
  });
}

// jobId makes adding idempotent: a second add with the same id is ignored
export const queueOrderEmail = (queue, order) =>
  queue.add('order-confirmation', { orderId: order.id, to: order.email }, { jobId: `order-confirmation-${order.id}` });
```

The worker, in its own process:

<!-- code: queues/email-queue.js#worker -->
```js
// Runs in its own process, so it can be scaled and deployed apart from the API
export function startEmailWorker({ connection, store, sendEmail, concurrency = 3 }) {
  return new Worker('email', async (job) => {
    // Queues deliver "at least once". If we crashed after sending, the job comes again.
    const doneKey = `email-sent:${job.id}`;
    if (await store.get(doneKey)) return 'already sent';
    await sendEmail({ ...job.data, idempotencyKey: job.id }); // the provider can also remove duplicates
    await store.set(doneKey, true, 7 * 24 * 3600);
  }, {
    connection,
    concurrency,
    limiter: { max: 50, duration: 1000 }, // respect the provider: 50 emails per second
  });
}
```

This was tested on a real Redis: the first send fails, the retry works, and adding the same order twice sends one email.

**The honest gap:** if the worker dies after `sendEmail` and before `store.set`, the email goes out twice. That is why the provider also gets an idempotency key. If the provider has no such feature, a rare second email is accepted.

## 6. Scheduled job with node-cron

<!-- code: queues/scheduled.js#cron -->
```js
import cron from 'node-cron';

// Every day at 02:00 in this time zone. Without a zone, the server's own zone decides.
export function scheduleDailyReport({ pool, runReport, logger = console, expression = '0 2 * * *' }) {
  return cron.schedule(expression, async () => {
    try {
      await runOnce(pool, 'daily-report', runReport);
    } catch (error) {
      logger.error(error, 'daily report failed'); // nobody else will catch this
    }
  }, { timezone: 'Asia/Kolkata', noOverlap: true });
}
```

`0 2 * * *` means minute 0, hour 2, every day, every month, every weekday.

**The follow-up is always: "You have three servers. What happens?"** The job runs three times. Use a lock, so one server wins:

<!-- code: queues/scheduled.js#advisoryLock -->
```js
// Three servers all wake up at 02:00. The database lets exactly one of them run the job.
export async function runOnce(pool, name, job) {
  const client = await pool.connect(); // the lock belongs to this connection
  try {
    const { rows: [{ locked }] } = await client.query(
      'SELECT pg_try_advisory_lock(hashtext($1)) AS locked', [name]);
    if (!locked) return false; // someone else is running it
    try {
      await job();
      return true;
    } finally {
      await client.query('SELECT pg_advisory_unlock(hashtext($1))', [name]);
    }
  } finally {
    client.release();
  }
}
```

A lock is not enough if one server is slow and starts after the first has finished. Then a row per day helps:

<!-- code: queues/scheduled.js#dailyKey -->
```js
// A lock stops two runs at the same time. A row per day stops a second run later the same day.
export async function claimDay(pool, name, day) {
  const { rowCount } = await pool.query(
    'INSERT INTO job_runs (name, day) VALUES ($1, $2) ON CONFLICT DO NOTHING', [name, day]);
  return rowCount === 1;
}
// Needs: CREATE TABLE job_runs (name text, day date, PRIMARY KEY (name, day));
```

**Other options:** a Kubernetes CronJob, EventBridge Scheduler on AWS, or the job schedulers in BullMQ. They run outside the web servers.
**Missed runs:** node-cron does not catch up when the process was down at 02:00.

## 7. The same job must not run twice

Three layers. Say which failure each one covers:

| Layer | Stops |
|---|---|
| Fixed job id (`jobId: order-confirmation-7`) | The same job being added twice |
| Lock while running | Two workers at the same moment |
| Processed table with a unique key | A second delivery later |

The Redis lock, done correctly:

<!-- code: queues/redis-lock.js#redisLock -->
```js
import { randomUUID } from 'node:crypto';

export async function withRedisLock(redis, name, ttlMs, work) {
  const key = `lock:${name}`;
  const token = randomUUID(); // proves that the lock is ours
  const locked = await redis.set(key, token, 'PX', ttlMs, 'NX'); // the expiry frees it if we crash
  if (locked !== 'OK') return { ran: false };
  try {
    return { ran: true, value: await work() };
  } finally {
    // Delete only if it is still ours. A plain DEL could remove the next owner's lock.
    await redis.eval(
      `if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0`,
      1, key, token);
  }
}
```

**Why a token?** My job takes longer than the lock time. The lock expires, another worker takes it, then I finish and delete *their* lock. The token prevents that.
**Is a Redis lock enough for money?** No. It can expire while the job still runs. Use a unique constraint in the database as the final protection.

---

# C. Added: the outbox pattern

**The problem:** you save the order, then send "order created" to the queue. If the process dies in between, the order exists and nobody hears about it. If you send first, the event may be about an order that was never saved.

**The solution:** write the event to an `outbox` table **in the same transaction** as the order (see `createOrder` in chapter [12b](12b-database-integration.md)). The table:

<!-- code: api/src/db/schema.sql#outbox -->
```sql
CREATE TABLE outbox (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type       text        NOT NULL,
  payload    jsonb       NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at    timestamptz
);
CREATE INDEX outbox_unsent_idx ON outbox (id) WHERE sent_at IS NULL;
```

A separate loop sends the events:

<!-- code: api/src/orders/order.service.js#outboxRelay -->
```js
// Runs in a background loop. Several copies can run: SKIP LOCKED gives each one different rows.
export async function relayOutbox(pool, publish, batchSize = 50) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT id, type, payload FROM outbox WHERE sent_at IS NULL
       ORDER BY id LIMIT $1 FOR UPDATE SKIP LOCKED`, [batchSize]);
    for (const event of rows) await publish(event); // e.g. queue.add(event.type, event.payload, { jobId: `outbox-${event.id}` })
    await client.query('UPDATE outbox SET sent_at = now() WHERE id = ANY($1)', [rows.map((r) => r.id)]);
    await client.query('COMMIT');
    return rows.length;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error; // not marked as sent, so it is published again: consumers must be idempotent
  } finally {
    client.release();
  }
}
```

- `FOR UPDATE SKIP LOCKED` lets several relays work without taking the same rows. It is also how you can build a simple job queue in PostgreSQL alone.
- A crash after `publish` and before `COMMIT` sends the event again. Consumers must be idempotent.
- The transaction stays open while it publishes, so keep batches small.

**Say it:** I cannot change a database and a message broker in one transaction. So I save the event with the data and send it afterwards, at least once.
