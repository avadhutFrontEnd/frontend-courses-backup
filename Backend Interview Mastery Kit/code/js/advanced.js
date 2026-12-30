// #region debounce
export function debounce(fn, delay) {
  let timer;
  function debounced(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  }
  debounced.cancel = () => clearTimeout(timer);
  return debounced;
}
// #endregion

// #region debounceImmediate
// Leading option: run on the first call, then ignore calls until things go quiet
export function debounceLeading(fn, delay) {
  let timer;
  return function (...args) {
    const callNow = timer === undefined;
    clearTimeout(timer);
    timer = setTimeout(() => { timer = undefined; }, delay);
    if (callNow) fn.apply(this, args);
  };
}
// #endregion

// #region throttle
// Runs at once, then at most once per interval. The last call in a burst is not lost.
export function throttle(fn, interval) {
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
// #endregion

// #region memoize
export function memoize(fn, keyOf = (...args) => JSON.stringify(args)) {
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
export function memoizeAsync(fn, keyOf = (...args) => JSON.stringify(args)) {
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
// #endregion

// #region deepClone
export function deepClone(value, seen = new WeakMap()) {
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
// #endregion

// #region promiseAll
export function promiseAll(iterable) {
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
// #endregion

// #region promiseRace
export function promiseRace(iterable) {
  return new Promise((resolve, reject) => {
    for (const item of iterable) Promise.resolve(item).then(resolve, reject);
  });
}
// #endregion

// #region promiseAny
export function promiseAny(iterable) {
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
// #endregion

// #region promiseAllSettled
export function promiseAllSettled(iterable) {
  return Promise.all([...iterable].map((item) =>
    Promise.resolve(item).then(
      (value) => ({ status: 'fulfilled', value }),
      (reason) => ({ status: 'rejected', reason }),
    )));
}
// #endregion

// #region sleep
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Can be cancelled with an AbortSignal
export function sleepWithSignal(ms, signal) {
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
// #endregion

// #region retry
export async function retry(fn, {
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
// #endregion

// #region eventEmitter
export class MyEventEmitter {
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
// #endregion

// #region rateLimiters
// Sliding window log: exact, stores one timestamp per accepted request
export class SlidingWindowLimiter {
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
export class TokenBucket {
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
// #endregion

// #region scheduler
// Runs at most `limit` tasks at the same time. A task is a function that returns a promise.
export class TaskScheduler {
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
// #endregion

// #region lruCache
// Uses the insertion order of Map: the first key is always the least recently used
export class LRUCache {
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
// #endregion

// #region lruLinkedList
// The classic answer: hash map for lookup + doubly linked list for order. All O(1).
export class LRUCacheList {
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
// #endregion

// #region curry
export function curry(fn) {
  return function curried(...args) {
    if (args.length >= fn.length) return fn.apply(this, args);
    return (...more) => curried.apply(this, [...args, ...more]);
  };
}
// #endregion

// #region composePipe
export const pipe = (...fns) => (input) => fns.reduce((value, fn) => fn(value), input);
export const compose = (...fns) => (input) => fns.reduceRight((value, fn) => fn(value), input);
// #endregion

// #region bindPolyfill
Function.prototype.myBind = function (thisArg, ...preset) {
  const fn = this;
  return function bound(...args) {
    // Called with new: ignore thisArg, like the real bind
    if (new.target) return Reflect.construct(fn, [...preset, ...args], new.target === bound ? fn : new.target);
    return fn.apply(thisArg, [...preset, ...args]);
  };
};
// #endregion

// #region getPath
export function getPath(obj, path, fallback) {
  const keys = path.replace(/\[(\w+)\]/g, '.$1').split('.').filter(Boolean);
  let current = obj;
  for (const key of keys) {
    if (current === null || current === undefined) return fallback;
    current = current[key];
  }
  return current === undefined ? fallback : current;
}
// #endregion

// #region flattenObject
// { a: { b: 1 } } -> { 'a.b': 1 }
export function flattenObject(obj, prefix = '') {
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
// #endregion

// #region promisify
export function promisify(fn) {
  return function (...args) {
    return new Promise((resolve, reject) => {
      fn.call(this, ...args, (error, result) => (error ? reject(error) : resolve(result)));
    });
  };
}
// #endregion
