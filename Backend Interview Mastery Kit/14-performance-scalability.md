# 14. Performance and scalability

More detail: lessons [10](../Nodejs%20Backend%20Kit/10-blocking-the-event-loop.md), [97 to 102](../Nodejs%20Backend%20Kit/97-the-cluster-module.md) and [107 to 110](../Nodejs%20Backend%20Kit/109-load-testing-and-profiling.md).

---

# A. Questions

### 1. How do you improve the performance of a Node.js application?
**Say it:** I measure first, to find out if the time goes to the database, an external call or my own CPU. In most web apps it is the database. Then I fix the biggest part: indexes and fewer queries, running independent calls together, caching, smaller responses, moving slow work to a queue. After that I add more processes. And I measure again.

### 2. What causes high CPU usage?
**Say it:** Work on the main thread: big loops, large JSON parsing, image or PDF work, sync crypto, slow regular expressions. Or the garbage collector, when memory is almost full.
**How I find it:** record a CPU profile with `node --cpu-prof server.js`, open it in Chrome DevTools, and look for the widest block.

### 3. What causes memory leaks?
References that are never removed: caches without a limit, listeners, timers, closures, promises that never settle. The full list is in chapter [08](08-modules-memory-streams.md), question 12.

### 4. How do you identify a memory leak?
**Say it:** First I look at the graph. If memory rises and falls, that is normal. If the lowest points keep rising, it is a leak. Then I take a heap snapshot, send traffic, take another, and compare them in Chrome DevTools. The object type that keeps growing, and its "retainers", show me the line of code.

**Steps**
1. `process.memoryUsage()`: does `heapUsed` grow (JavaScript objects), or only `rss` and `external` (buffers, native code)?
2. `node --heapsnapshot-signal=SIGUSR2 server.js`, then `kill -USR2 <pid>`. Taking a snapshot stops the process for a moment and needs a lot of memory, so take one instance out of traffic first.
3. Compare two snapshots, and sort by "Delta".
4. Look at what was deployed when it started.

### 5. What is event loop blocking?
**Say it:** My synchronous code runs so long that nothing else can run: no requests, no timers, no health checks. With a 200 ms block, every user waits 200 ms more. I watch it with `perf_hooks.monitorEventLoopDelay()`.

### 6. How do you handle CPU-intensive operations?
**Say it:** I take them off the main thread. For one calculation, a worker thread. For work that can wait, a job queue with a separate worker process. For a medium loop, I split it into parts with `setImmediate` in between.

### 7. What are worker threads?
See chapter [06](06-node-architecture-event-loop.md), question 12, and coding task 6 below.

### 8. What is the cluster module?
See chapter [06](06-node-architecture-event-loop.md), question 13. The code, with restart after a crash:

<!-- code: node/cluster-server.js#cluster -->
```js
import cluster from 'node:cluster';
import http from 'node:http';
import { availableParallelism } from 'node:os';

if (cluster.isPrimary) {
  const count = Number(process.env.WORKERS) || availableParallelism();
  for (let i = 0; i < count; i++) cluster.fork();

  cluster.on('exit', (worker, code, signal) => {
    if (worker.exitedAfterDisconnect) return; // we asked it to stop
    console.error(`worker ${worker.process.pid} died (${signal ?? code}), starting a new one`);
    cluster.fork();
  });
} else {
  http.createServer((req, res) => {
    if (req.url === '/crash') process.exit(1);
    res.end(String(process.pid));
  }).listen(process.env.PORT ?? 3000);
}
```

### 9. How do you scale horizontally?
**Say it:** I run several copies behind a load balancer. The condition is that the app is **stateless**: sessions and caches in Redis, files in S3, scheduled jobs protected with a lock. Then any copy can answer any request. The next limit is usually the database.

**Vertical** scaling means a bigger machine: simple, but with an end, and one machine is one point of failure.

### 10. What is load balancing?
**Say it:** Sharing requests between servers, and sending none to servers that fail their health check. Usual strategies are round robin and least connections. Layer 4 works with connections, layer 7 understands HTTP and can route by path.

**Liveness or readiness?** Liveness: is the process alive? If not, restart it. Readiness: can it take traffic now? If not, only stop sending requests. **Do not check the database in liveness**, or a short database problem restarts all servers.

### 11. What is caching?
**Say it:** Keeping a result close, so the next request does not repeat the work. Levels: browser, CDN, memory in the process, Redis. I cache data that is read often and changes rarely.

### 12. What is Redis?
**Say it:** A very fast store in memory with useful data types: strings, hashes, lists, sets, sorted sets, streams. I use it for caching, sessions, rate limits, locks and job queues. Each command is atomic, because Redis runs commands one at a time.
**When memory is full:** set `maxmemory` and a policy. `allkeys-lru` for a cache, `noeviction` for queues. BullMQ requires `noeviction`, so do not mix the two in one instance.

### 13. What is cache invalidation?
**Say it:** Removing or renewing cached data when the real data changes. My default is cache-aside: read from the cache, else from the database and store it with an expiry time. On a write, I update the database and then *delete* the key. The expiry time is the safety net if the delete fails.

**Why delete and not write the new value?** Two writes at the same time can reach the cache in the wrong order, and the old value stays.
**The remaining race:** a reader loads the old value, a writer updates and deletes, then the reader stores the old value. The expiry time limits how long it lives.

### 14. What is connection pooling?
Chapter [11](11-postgresql-concepts.md), question 17.

### 15. How do you handle thousands of simultaneous requests?
**Say it:** Holding many connections is easy for Node. The problem is what each request needs. So I keep the main thread free, limit how many database queries run at once with the pool, cache frequent reads, put slow work in a queue, refuse excess traffic with 429 or 503, and run more copies. I would test with a tool like k6, to know the real limit.

**Little's law, useful for estimates:** requests in progress = requests per second × seconds per request. 1,000 per second at 0.05 s means 50 at the same time.

### 16. How do you optimize slow database queries?
Chapter [11](11-postgresql-concepts.md), question 18.

### 17. What is response compression?
**Say it:** Making text responses smaller with gzip or Brotli. JSON often shrinks to a fifth or less. It costs CPU, so it is better done in the load balancer or CDN. Images and videos are already compressed.

### 18. What is backpressure?
Chapter [08](08-modules-memory-streams.md), coding question 6.

### 19. What is graceful shutdown?
Chapter [09](09-error-handling.md), question 10.

### 20. How do you monitor Node.js performance?
**Say it:** I watch four things for each service: traffic, errors, latency and saturation. For Node I add event loop delay, heap size and garbage collection time. I use percentiles, not averages. Logs carry a request id, and traces with OpenTelemetry show which step was slow.

**p95 = 300 ms** means 95 of 100 requests were faster than 300 ms. An average hides the slow ones.

---

# B. Coding tasks

## 1. Redis caching layer for a GET API

<!-- code: api/src/products/product.routes.js#cacheAside -->
```js
export async function getProductCached({ db, store, logger = console }, id) {
  const key = `product:${id}`;
  try {
    const cached = await store.get(key);
    if (cached) return cached;
  } catch (error) {
    logger.warn({ err: error }, 'cache read failed'); // the cache is an extra: go on without it
  }
  const { rows: [product] } = await db.query(
    'SELECT id, name, category, price::float8 AS price, stock FROM products WHERE id = $1', [id]);
  if (!product) return null;
  const ttl = 60 + Math.floor(Math.random() * 15); // jitter, so many keys do not expire together
  await store.set(key, product, ttl).catch((error) => logger.warn({ err: error }, 'cache write failed'));
  return product;
}

export async function updatePrice({ db, store }, id, price) {
  const { rowCount } = await db.query('UPDATE products SET price = $2 WHERE id = $1', [id, price]);
  await store.delete(`product:${id}`); // after the database write. Delete, do not overwrite.
  return rowCount === 1;
}
```

**What to say**
- If Redis is down, the API still works, only slower. A cache must not be a new reason to fail.
- Expiry with a random part, so keys stored together do not expire together.
- The controller needs the store and not Redis itself, so tests use a memory version.

**Follow-up: cache stampede.** A popular key expires, and 500 requests go to the database at once. Inside one process, share one load:

<!-- code: api/src/products/product.routes.js#stampede -->
```js
// Many requests miss the same key at once: only the first one asks the database
const inFlight = new Map();
export function singleFlight(key, load) {
  if (inFlight.has(key)) return inFlight.get(key);
  const promise = Promise.resolve().then(load).finally(() => inFlight.delete(key));
  inFlight.set(key, promise);
  return promise;
}
```

Across several servers, use a short Redis lock, or refresh the key in the background shortly before it expires.

## 2. Cache with expiration time

<!-- code: api/src/utils/stores.js#memoryStore -->
```js
// Small key-value store with expiry. Good for one process, tests and interviews.
export class MemoryStore {
  #entries = new Map();
  constructor(now = Date.now) {
    this.now = now;
  }
  async get(key) {
    const entry = this.#entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= this.now()) { // lazy expiry: remove it when somebody asks
      this.#entries.delete(key);
      return null;
    }
    return entry.value;
  }
  async set(key, value, ttlSeconds) {
    this.#entries.set(key, { value, expiresAt: this.now() + ttlSeconds * 1000 });
  }
  async setIfAbsent(key, value, ttlSeconds) {
    if ((await this.get(key)) !== null) return false;
    await this.set(key, value, ttlSeconds);
    return true;
  }
  async delete(key) {
    this.#entries.delete(key);
  }
  async increment(key, ttlSeconds) {
    const entry = this.#entries.get(key);
    if (!entry || entry.expiresAt <= this.now()) {
      await this.set(key, 1, ttlSeconds);
      return 1;
    }
    return ++entry.value; // keeps the first expiry, so the window does not move
  }
  sweep() { // call it from a timer, or keys nobody reads again stay forever
    for (const [key, entry] of this.#entries) if (entry.expiresAt <= this.now()) this.#entries.delete(key);
  }
  get size() {
    return this.#entries.size;
  }
}
```

**Two ways to remove old keys, and you need both:** *lazy* when somebody asks for the key, and *active* with a timer (`sweep`), for keys nobody asks for again. Redis does both.

The Redis version has the same methods, so you can swap them:

<!-- code: api/src/utils/stores.js#redisStore -->
```js
// Same methods on Redis, so several servers share one view
export class RedisStore {
  constructor(redis) {
    this.redis = redis; // an ioredis client
  }
  async get(key) {
    const text = await this.redis.get(key);
    return text === null ? null : JSON.parse(text);
  }
  async set(key, value, ttlSeconds) {
    await this.redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  }
  async setIfAbsent(key, value, ttlSeconds) {
    return (await this.redis.set(key, JSON.stringify(value), 'EX', ttlSeconds, 'NX')) === 'OK';
  }
  async delete(key) {
    await this.redis.del(key);
  }
  async increment(key, ttlSeconds) {
    // Lua runs as one step. INCR then EXPIRE as two calls can crash in between and leave a key forever.
    return this.redis.eval(
      `local n = redis.call('INCR', KEYS[1])
       if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
       return n`, 1, key, ttlSeconds);
  }
}
```

## 3. Rate limiter
In-memory versions are in chapter [03](03-js-advanced.md), question 11. For several servers, this one keeps an exact sliding window in Redis:

<!-- code: queues/redis-lock.js#slidingWindow -->
```js
// Exact rate limit shared by all servers: one sorted set per key, scored by time
export async function allowRequest(redis, key, limit, windowMs) {
  const allowed = await redis.eval(
    `local t = redis.call('TIME')
     local now = t[1] * 1000 + math.floor(t[2] / 1000)
     redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, now - ARGV[2])
     if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[1]) then return 0 end
     redis.call('ZADD', KEYS[1], now, ARGV[3])
     redis.call('PEXPIRE', KEYS[1], ARGV[2])
     return 1`, 1, `rate:${key}`, limit, windowMs, randomUUID());
  return allowed === 1;
}
```

**Why Lua?** "Count, then add" in two commands lets two servers pass together. A script runs as one step. It also uses the clock of Redis, so servers with different clocks agree.

## 4. Task queue
`JobQueue` in chapter [15](15-events-queues.md).

## 5. Large CSV with streams
Reading: `importCsv` in chapter [08](08-modules-memory-streams.md). Writing a million rows: scenario 2 in chapter [18](18-scenarios.md).

## 6. Worker thread for a calculation

The main thread:

<!-- code: node/workers.js#main -->
```js
import { Worker } from 'node:worker_threads';

export function countPrimesInWorker(max) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./prime.worker.js', import.meta.url), { workerData: { max } });
    worker.once('message', resolve);
    worker.once('error', reject); // an exception inside the worker
    worker.once('exit', (code) => {
      if (code !== 0) reject(new Error(`Worker stopped with exit code ${code}`));
    });
  });
}
```

The worker (`prime.worker.js`):

<!-- code: node/prime.worker.js#worker -->
```js
import { parentPort, workerData } from 'node:worker_threads';

function countPrimes(max) {
  let count = 0;
  for (let n = 2; n <= max; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) {
      if (n % d === 0) { prime = false; break; }
    }
    if (prime) count++;
  }
  return count;
}

if (workerData.max < 0) throw new RangeError('max must not be negative');
parentPort.postMessage(countPrimes(workerData.max));
```

The test starts a 5 ms timer while the worker counts primes up to two million. The timer keeps firing, which proves that the main thread is free. Handle all three events: `message`, `error` and `exit`.

## 7. Prevent duplicate requests

A reusable middleware for any `POST`:

<!-- code: api/src/middleware/idempotency.js#idempotency -->
```js
import { createHash } from 'node:crypto';
import { AppError, BadRequestError, ConflictError } from '../errors/AppError.js';

export function createIdempotency({ store, ttlSeconds = 24 * 3600, lockSeconds = 60 }) {
  return async function idempotency(req, res, next) {
    const key = req.get('idempotency-key');
    if (!key) throw new BadRequestError('Idempotency-Key header is required');

    const id = `idem:${req.user.id}:${req.method}:${req.path}:${key}`; // keys belong to one user
    const hash = createHash('sha256').update(JSON.stringify(req.body ?? null)).digest('hex');

    const claimed = await store.setIfAbsent(id, { state: 'running', hash }, lockSeconds);
    if (!claimed) {
      const saved = await store.get(id);
      if (!saved || saved.state === 'running') throw new ConflictError('This request is still being processed');
      if (saved.hash !== hash) throw new AppError('Key was used with a different body', 422, { code: 'KEY_REUSED' });
      return res.status(saved.status).json(saved.body); // replay the first answer
    }

    const sendJson = res.json.bind(res);
    res.json = async (body) => {
      // Save the answer before sending it. A server error is not saved, so a retry can run again.
      try {
        if (res.statusCode < 500) await store.set(id, { state: 'done', hash, status: res.statusCode, body }, ttlSeconds);
        else await store.delete(id);
      } catch {} // the work is done, so still answer. The short lock expires by itself.
      return sendJson(body);
    };
    next();
  };
}
```

**How it works:** the client creates one key per action and sends the same key when it repeats the request. The first request claims the key. A second one, while the first is running, gets 409. Later ones get the saved answer.

**Limit:** if the server dies after the work but before saving the answer, the key is free again after a minute and the work can run twice. For money, keep the key **in the same database as the data**. See scenario 1 in chapter [18](18-scenarios.md).

## 8. Graceful shutdown on SIGTERM
The simple version is in chapter [09](09-error-handling.md). In the full API:

<!-- code: api/src/server.js#server -->
```js
import { once } from 'node:events';
import pino from 'pino';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createPool, waitForDatabase } from './db/pool.js';
import { MemoryStore } from './utils/stores.js';

const config = loadConfig();
const logger = pino({ redact: ['req.headers.authorization', 'password', '*.password'] });
const pool = createPool(config.DATABASE_URL, logger);
await waitForDatabase(pool);

const app = createApp({
  pool, logger, config,
  store: new MemoryStore(), // one server only. Use RedisStore when there are several.
  mailer: { send: async ({ to, template }) => logger.info({ to, template }, 'pretending to send mail') },
  gateway: { charge: async ({ idempotencyKey }) => ({ approved: true, id: `fake-${idempotencyKey}` }) },
});

const server = app.listen(config.PORT);
await once(server, 'listening'); // rejects if the port is taken
server.keepAliveTimeout = 65_000; // longer than the load balancer's idle timeout, or it sees random 502s
logger.info({ port: config.PORT }, 'listening');

let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'shutting down');
  setTimeout(() => process.exit(1), 10_000).unref();
  await new Promise((resolve) => server.close(resolve)); // finish current requests
  await pool.end();                                      // then close the database
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
```

**`keepAliveTimeout`:** Node closes idle connections after 5 seconds by default, and an AWS load balancer keeps them for 60. If Node closes one just when the balancer sends a request, the user gets a 502. Make Node's time longer than the balancer's.
