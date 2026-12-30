# 03. Advanced JavaScript coding

These questions test whether you understand closures, timers and promises. Learn to **write them without notes** and to explain each line.

---

## 1. Debounce

**In one sentence:** wait until the calls stop for a while, then run once.

**Use it for:** search as you type, saving a draft, window resize.

<!-- code: js/advanced.js#debounce -->
```js
function debounce(fn, delay) {
  let timer;
  function debounced(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  }
  debounced.cancel = () => clearTimeout(timer);
  return debounced;
}
```

**How it works**
- `timer` lives in the closure, so all calls share it.
- Each call cancels the previous timer and starts a new one. Only the last call survives.
- The inner function is a normal function so that it has its own `this`. The arrow function inside `setTimeout` then keeps that `this`.

**Follow-up:** *Run at the first call instead (leading edge)?* This suits a submit button:

<!-- code: js/advanced.js#debounceImmediate -->
```js
// Leading option: run on the first call, then ignore calls until things go quiet
function debounceLeading(fn, delay) {
  let timer;
  return function (...args) {
    const callNow = timer === undefined;
    clearTimeout(timer);
    timer = setTimeout(() => { timer = undefined; }, delay);
    if (callNow) fn.apply(this, args);
  };
}
```

**React trap:** creating `debounce(...)` inside the component body makes a new timer on every render, so nothing is debounced. Keep it in `useRef` or `useMemo`, and cancel it when the component unmounts.

## 2. Throttle

**In one sentence:** however many calls come, run at most once per interval.

**Use it for:** scroll, mouse move, progress updates.

<!-- code: js/advanced.js#throttle -->
```js
// Runs at once, then at most once per interval. The last call in a burst is not lost.
function throttle(fn, interval) {
  let timer = null;
  let pending = null;
  return function throttled(...args) {
    if (timer !== null) {
      pending = { self: this, args }; // remember only the newest call
      return;
    }
    fn.apply(this, args);
    const tick = () => {
      if (pending === null) {
        timer = null;
        return;
      }
      const { self, args: latest } = pending;
      pending = null;
      timer = setTimeout(tick, interval);
      fn.apply(self, latest);
    };
    timer = setTimeout(tick, interval);
  };
}
```

**Debounce or throttle?** Debounce waits for silence. Throttle runs at a steady rate. If someone types for ten seconds without a pause, debounce runs once at the end and throttle runs many times on the way.

**Common bug:** a simple throttle drops the final call, so the last scroll position is never handled. Here `pending` keeps the newest call and runs it when the interval ends.

## 3. Memoization

**In one sentence:** remember the result for each set of arguments.

<!-- code: js/advanced.js#memoize -->
```js
function memoize(fn, keyOf = (...args) => JSON.stringify(args)) {
  const cache = new Map();
  return function (...args) {
    const key = keyOf(...args);
    if (cache.has(key)) return cache.get(key);
    const result = fn.apply(this, args);
    cache.set(key, result);
    return result;
  };
}

// Async version: caches the promise, so ten calls at once cause one request.
// A failure is removed, so the next call can try again.
function memoizeAsync(fn, keyOf = (...args) => JSON.stringify(args)) {
  const cache = new Map();
  return function (...args) {
    const key = keyOf(...args);
    if (!cache.has(key)) {
      const promise = Promise.resolve(fn.apply(this, args));
      cache.set(key, promise);
      promise.catch(() => cache.delete(key));
    }
    return cache.get(key);
  };
}
```

**What to say about it**
- It works only for **pure functions**: the same input always gives the same output.
- `JSON.stringify` as a key is slow for big objects, drops functions, and fails on circular ones. That is why the key function can be passed in.
- The cache never shrinks, so in a long-running server it is a **memory leak**. Limit it with an LRU cache or an expiry time.
- For async functions, cache the promise, not the value. Then ten calls at the same moment share one request. Remove failures, or one error is remembered forever.

## 4. Deep clone

<!-- code: js/advanced.js#deepClone -->
```js
function deepClone(value, seen = new WeakMap()) {
  if (value === null || typeof value !== 'object') return value; // primitives and functions
  if (seen.has(value)) return seen.get(value); // circular reference: reuse the copy
  if (value instanceof Date) return new Date(value);
  if (value instanceof RegExp) return new RegExp(value.source, value.flags);

  if (value instanceof Map) {
    const copy = new Map();
    seen.set(value, copy);
    for (const [k, v] of value) copy.set(deepClone(k, seen), deepClone(v, seen));
    return copy;
  }
  if (value instanceof Set) {
    const copy = new Set();
    seen.set(value, copy);
    for (const v of value) copy.add(deepClone(v, seen));
    return copy;
  }

  const copy = Array.isArray(value) ? [] : Object.create(Object.getPrototypeOf(value));
  seen.set(value, copy); // register before going deeper, or a cycle never ends
  for (const key of Reflect.ownKeys(value)) copy[key] = deepClone(value[key], seen);
  return copy;
}
```

**Compare the options**

| Way | Problem |
|---|---|
| `{ ...obj }` | Shallow: nested objects are still shared |
| `JSON.parse(JSON.stringify(obj))` | Dates become strings, `undefined` and functions disappear, `Map` becomes `{}`, circular references throw |
| `structuredClone(obj)` | Best built-in. Handles dates, maps and cycles. Throws on functions and loses class prototypes |

**How cycles are solved:** the `WeakMap` stores original to copy. When we meet the same object again, we return the copy we already started. It must be stored *before* going into the children.

## 5. `Promise.all`

<!-- code: js/advanced.js#promiseAll -->
```js
function promiseAll(iterable) {
  return new Promise((resolve, reject) => {
    const items = [...iterable];
    const results = new Array(items.length);
    let remaining = items.length;
    if (remaining === 0) return resolve([]);
    items.forEach((item, index) => {
      Promise.resolve(item).then((value) => {
        results[index] = value; // write by index, not push: this keeps the order
        remaining--;
        if (remaining === 0) resolve(results);
      }, reject); // the first rejection wins; later calls to reject do nothing
    });
  });
}
```

**Why is the order kept, even when promises finish in a different order?** Each callback remembers its own `index` through a closure and writes to `results[index]`. Finishing order decides *when* a slot is filled, not *which* slot.

**Other questions you will get**
- *Why a counter and not `results.length`?* If the last item finishes first, `results[2] = x` makes the length 3 while two items are missing.
- *Why `Promise.resolve(item)`?* The list may contain plain values.
- *What happens to the others when one fails?* They keep running. `Promise.all` only stops waiting for them. To really cancel, use an `AbortController`.
- *Empty list?* It must resolve with `[]`. Without that check, it never settles.

The version in your question is also correct. This one also accepts any iterable, such as a `Set`.

## 6. `Promise.race`

<!-- code: js/advanced.js#promiseRace -->
```js
function promiseRace(iterable) {
  return new Promise((resolve, reject) => {
    for (const item of iterable) Promise.resolve(item).then(resolve, reject);
  });
}
```

A promise can settle only once, so the first call to `resolve` or `reject` wins and the rest do nothing. With an empty list it stays pending forever, exactly like the real one.

**Typical use:** a timeout. For `fetch`, `AbortSignal.timeout(2000)` is better, because it also cancels the request.

## 7. `Promise.any` and `Promise.allSettled`

<!-- code: js/advanced.js#promiseAny -->
```js
function promiseAny(iterable) {
  return new Promise((resolve, reject) => {
    const items = [...iterable];
    const errors = new Array(items.length);
    let remaining = items.length;
    const fail = () => reject(new AggregateError(errors, 'All promises were rejected'));
    if (remaining === 0) return fail();
    items.forEach((item, index) => {
      Promise.resolve(item).then(resolve, (error) => {
        errors[index] = error;
        remaining--;
        if (remaining === 0) fail();
      });
    });
  });
}
```

<!-- code: js/advanced.js#promiseAllSettled -->
```js
function promiseAllSettled(iterable) {
  return Promise.all([...iterable].map((item) =>
    Promise.resolve(item).then(
      (value) => ({ status: 'fulfilled', value }),
      (reason) => ({ status: 'rejected', reason }),
    )));
}
```

| Method | Resolves when | Rejects when | Use for |
|---|---|---|---|
| `all` | all succeed | one fails | You need every result |
| `allSettled` | all finish | never | Partial results are fine |
| `race` | first to finish succeeds | first to finish fails | Timeouts |
| `any` | first success | all fail (`AggregateError`) | Several sources, take the fastest that works |

## 8. `sleep(ms)`

<!-- code: js/advanced.js#sleep -->
```js
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Can be cancelled with an AbortSignal
function sleepWithSignal(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
```

Use it as `await sleep(1000)`. It does not block the thread: other requests run in the meantime. A `while` loop that waits for the clock does block everything.

The second version can be cancelled. It also removes its listener, so a long-lived signal does not collect dead listeners.

## 9. Retry

<!-- code: js/advanced.js#retry -->
```js
async function retry(fn, {
  retries = 3,                 // extra attempts after the first one
  baseDelay = 200,
  maxDelay = 5000,
  shouldRetry = () => true,    // return false for errors that will never succeed, such as a 400
} = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (error) {
      if (attempt >= retries || !shouldRetry(error)) throw error;
      const backoff = Math.min(maxDelay, baseDelay * 2 ** attempt); // 200, 400, 800...
      const delay = Math.random() * backoff; // jitter: clients do not all retry together
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}
```

**The four things that separate a good answer from a basic one**
1. **Backoff:** wait longer each time, so a struggling service can recover.
2. **Jitter:** a random part, so a thousand clients do not all come back in the same second.
3. **Only retry what can succeed later:** timeouts, 429 and 5xx. Never a 400 or 404.
4. **Only retry safe operations:** a retried payment needs an idempotency key.

**Trap:** `return fn()` without `await` inside `try`. The rejection escapes the `catch`, and nothing is retried.

## 10. EventEmitter

<!-- code: js/advanced.js#eventEmitter -->
```js
class MyEventEmitter {
  #listeners = new Map();

  on(event, listener) {
    if (!this.#listeners.has(event)) this.#listeners.set(event, []);
    this.#listeners.get(event).push(listener);
    return this;
  }

  once(event, listener) {
    const wrapper = (...args) => {
      this.off(event, wrapper); // remove first, so a nested emit cannot run it twice
      listener.apply(this, args);
    };
    wrapper.original = listener; // lets off(event, listener) find the wrapper
    return this.on(event, wrapper);
  }

  off(event, listener) {
    const list = this.#listeners.get(event);
    if (!list) return this;
    const index = list.findLastIndex((l) => l === listener || l.original === listener);
    if (index === -1) return this;
    const next = list.toSpliced(index, 1); // new array: an emit in progress is not disturbed
    if (next.length > 0) this.#listeners.set(event, next);
    else this.#listeners.delete(event);
    return this;
  }

  emit(event, ...args) {
    const list = this.#listeners.get(event);
    if (!list) {
      if (event === 'error') throw args[0] instanceof Error ? args[0] : new Error('Unhandled error event');
      return false;
    }
    for (const listener of [...list]) listener.apply(this, args); // synchronous, in order
    return true;
  }

  listenerCount(event) {
    return this.#listeners.get(event)?.length ?? 0;
  }
}
```

**Details that score points**
- `emit` calls listeners **synchronously, in order**. It is not async.
- `once` must remove itself *before* it calls the listener.
- `emit` walks over a copy, so a listener may remove itself safely.
- An `error` event with no listener throws. Node does the same, and it crashes the process.

## 11. Rate limiter

<!-- code: js/advanced.js#rateLimiters -->
```js
// Sliding window log: exact, stores one timestamp per accepted request
class SlidingWindowLimiter {
  #hits = new Map();
  constructor(limit, windowMs, now = Date.now) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.now = now; // injected clock, so tests do not have to wait
  }
  allow(key) {
    const now = this.now();
    const recent = (this.#hits.get(key) ?? []).filter((time) => now - time < this.windowMs);
    const allowed = recent.length < this.limit;
    if (allowed) recent.push(now);
    this.#hits.set(key, recent);
    return allowed;
  }
}

// Token bucket: allows a short burst, then a steady rate. Two numbers per key.
class TokenBucket {
  #buckets = new Map();
  constructor(capacity, refillPerSecond, now = Date.now) {
    this.capacity = capacity;
    this.refillPerSecond = refillPerSecond;
    this.now = now;
  }
  allow(key) {
    const now = this.now();
    const bucket = this.#buckets.get(key) ?? { tokens: this.capacity, updated: now };
    const elapsed = (now - bucket.updated) / 1000;
    bucket.tokens = Math.min(this.capacity, bucket.tokens + elapsed * this.refillPerSecond);
    bucket.updated = now;
    this.#buckets.set(key, bucket);
    if (bucket.tokens < 1) return false;
    bucket.tokens -= 1;
    return true;
  }
}
```

| Algorithm | Good | Bad |
|---|---|---|
| Fixed window | One counter, very cheap | Allows up to double the limit around the window edge |
| Sliding window log | Exact | Stores every timestamp |
| Token bucket | Small, allows short bursts | Slightly harder to explain |

**Follow-up:** *Three servers?* In-memory counts are separate, so users get three times the limit. Keep the count in Redis and update it with a Lua script, so that reading and writing is one step. See [14](14-performance-scalability.md).

## 12. Task scheduler with a concurrency limit

<!-- code: js/advanced.js#scheduler -->
```js
// Runs at most `limit` tasks at the same time. A task is a function that returns a promise.
class TaskScheduler {
  #running = 0;
  #queue = [];
  constructor(limit) {
    this.limit = limit;
  }
  add(task) {
    return new Promise((resolve, reject) => {
      this.#queue.push({ task, resolve, reject });
      this.#next();
    });
  }
  #next() {
    if (this.#running >= this.limit || this.#queue.length === 0) return;
    const { task, resolve, reject } = this.#queue.shift();
    this.#running++;
    Promise.resolve()
      .then(task) // a task that throws synchronously also becomes a rejection
      .then(resolve, reject)
      .finally(() => {
        this.#running--;
        this.#next();
      });
  }
}
```

**How it works:** `add` puts the task in a queue and returns a promise at once. `#next` starts a task only if there is a free place. When a task finishes, in `finally`, it frees the place and calls `#next` again. A failed task must also free its place, or the scheduler slowly stops. That is why it is `finally` and not `then`.

**Note the input:** tasks are *functions*. If you pass promises, the work has already started and there is nothing left to limit.

## 13. LRU cache

**LRU** means least recently used. When the cache is full, remove the item nobody has touched for the longest time.

<!-- code: js/advanced.js#lruCache -->
```js
// Uses the insertion order of Map: the first key is always the least recently used
class LRUCache {
  #map = new Map();
  constructor(capacity) {
    if (!(capacity > 0)) throw new RangeError('capacity must be positive');
    this.capacity = capacity;
  }
  get(key) {
    if (!this.#map.has(key)) return undefined;
    const value = this.#map.get(key);
    this.#map.delete(key); // delete and set again: moves the key to the newest position
    this.#map.set(key, value);
    return value;
  }
  set(key, value) {
    this.#map.delete(key);
    this.#map.set(key, value);
    if (this.#map.size > this.capacity) {
      this.#map.delete(this.#map.keys().next().value); // oldest key
    }
  }
  get size() {
    return this.#map.size;
  }
}
```

**Why it works:** a `Map` keeps insertion order. Deleting and adding a key again moves it to the end, so the first key is always the oldest. Everything is O(1).

If the interviewer says "without relying on Map order", give the classic version:

<!-- code: js/advanced.js#lruLinkedList -->
```js
// The classic answer: hash map for lookup + doubly linked list for order. All O(1).
class LRUCacheList {
  constructor(capacity) {
    this.capacity = capacity;
    this.nodes = new Map();
    this.head = {}; // sentinel nodes: no null checks at the ends
    this.tail = {};
    this.head.next = this.tail;
    this.tail.prev = this.head;
  }
  #remove(node) {
    node.prev.next = node.next;
    node.next.prev = node.prev;
  }
  #addToFront(node) {
    node.next = this.head.next;
    node.prev = this.head;
    this.head.next.prev = node;
    this.head.next = node;
  }
  get(key) {
    const node = this.nodes.get(key);
    if (!node) return undefined;
    this.#remove(node);
    this.#addToFront(node);
    return node.value;
  }
  set(key, value) {
    const existing = this.nodes.get(key);
    if (existing) {
      existing.value = value;
      this.#remove(existing);
      this.#addToFront(existing);
      return;
    }
    if (this.nodes.size >= this.capacity) {
      const oldest = this.tail.prev;
      this.#remove(oldest);
      this.nodes.delete(oldest.key);
    }
    const node = { key, value };
    this.nodes.set(key, node);
    this.#addToFront(node);
  }
}
```

**Why both structures?** The map finds a node in O(1). The doubly linked list moves or removes a node in O(1), because each node knows its two neighbours. With an array, moving an item is O(n).

---

# Extra questions I added

These are asked often and were not in your list.

## 14. Currying

`sum(1)(2)(3)` equals `sum(1, 2, 3)`.

<!-- code: js/advanced.js#curry -->
```js
function curry(fn) {
  return function curried(...args) {
    if (args.length >= fn.length) return fn.apply(this, args);
    return (...more) => curried.apply(this, [...args, ...more]);
  };
}
```

It collects arguments until there are at least `fn.length`. Note that `fn.length` does not count rest parameters or parameters after a default value.

## 15. `pipe` and `compose`

<!-- code: js/advanced.js#composePipe -->
```js
const pipe = (...fns) => (input) => fns.reduce((value, fn) => fn(value), input);
const compose = (...fns) => (input) => fns.reduceRight((value, fn) => fn(value), input);
```

`pipe` runs left to right, `compose` right to left. Express middleware is the same idea with a `next` function.

## 16. `bind` polyfill

<!-- code: js/advanced.js#bindPolyfill -->
```js
Function.prototype.myBind = function (thisArg, ...preset) {
  const fn = this;
  return function bound(...args) {
    // Called with new: ignore thisArg, like the real bind
    if (new.target) return Reflect.construct(fn, [...preset, ...args], new.target === bound ? fn : new.target);
    return fn.apply(thisArg, [...preset, ...args]);
  };
};
```

`call` and `apply` run the function now (separate arguments, or an array). `bind` returns a new function for later.

## 17. Read a nested path safely, like lodash `get`

<!-- code: js/advanced.js#getPath -->
```js
function getPath(obj, path, fallback) {
  const keys = path.replace(/\[(\w+)\]/g, '.$1').split('.').filter(Boolean);
  let current = obj;
  for (const key of keys) {
    if (current === null || current === undefined) return fallback;
    current = current[key];
  }
  return current === undefined ? fallback : current;
}
```

Use `??` or an `undefined` check for the default. With `||`, a real value of `0` or `''` would be replaced.

## 18. Flatten an object

<!-- code: js/advanced.js#flattenObject -->
```js
// { a: { b: 1 } } -> { 'a.b': 1 }
function flattenObject(obj, prefix = '') {
  const result = {};
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && Object.keys(value).length > 0) {
      Object.assign(result, flattenObject(value, path));
    } else {
      result[path] = value;
    }
  }
  return result;
}
```

## 19. Promisify a callback function

<!-- code: js/advanced.js#promisify -->
```js
function promisify(fn) {
  return function (...args) {
    return new Promise((resolve, reject) => {
      fn.call(this, ...args, (error, result) => (error ? reject(error) : resolve(result)));
    });
  };
}
```

Node has it built in: `util.promisify`.
