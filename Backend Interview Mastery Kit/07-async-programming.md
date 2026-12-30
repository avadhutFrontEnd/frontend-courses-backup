# 07. Asynchronous programming

---

### 1. What is callback hell?
**Say it:** Callbacks nested inside callbacks, so the code moves to the right, errors must be handled at each level, and the order is hard to follow.

### 2. How do you avoid it?
**Say it:** I use promises with async/await. For old APIs I wrap them with `util.promisify`. Small named functions also help.

### 3. What are Promises?
**Say it:** A promise is an object for a value that will come later. It ends in success with a value or in failure with a reason, and it can settle only once.

### 4. Explain Promise states
**Say it:** Pending, fulfilled, rejected. When it is fulfilled or rejected we call it settled, and it never changes again.
**Extra point:** "resolved" is not the same as fulfilled. `resolve(anotherPromise)` makes it follow the other promise, which may still be pending.

### 5. `.then()` or `async/await`?
**Say it:** They do the same thing. async/await is built on promises and reads from top to bottom, with normal try/catch, loops and better stack traces. I use await by default and `Promise.all` when things can run together.

### 6. How does `try/catch` work with async/await?
**Say it:** `await` turns a rejection into a thrown error at that line, so catch gets it. Without `await`, the try block has finished before the promise fails, and catch sees nothing.

```js
try { doWork(); } catch {}        // wrong: the rejection is unhandled
try { await doWork(); } catch {}  // right
```

### 7. `Promise.all()` or `Promise.allSettled()`?
**Say it:** `all` gives up at the first failure. `allSettled` waits for everything and tells me the result of each. For a page that needs all data I use `all`. For sending 100 emails, where some may fail, I use `allSettled`.

### 8. `Promise.race()` or `Promise.any()`?
**Say it:** `race` follows the first promise that settles, even if it fails. `any` waits for the first success and fails only if all fail. Race is for timeouts, any is for asking several servers.

### 9. How do you run API calls concurrently?
**Say it:** I start them together and wait with `Promise.all`. The total time is about the slowest call and not the sum. I do this only when they do not need each other's results. *Code below.*

### 10. How do you run them sequentially?
**Say it:** One await after another, or a `for...of` loop with await. I do that when a call needs the previous result, or when order matters. *Code below.*

### 11. How do you handle errors in Promise chains?
**Say it:** One `.catch` at the end handles any failure above it. If a catch returns a value, the chain continues as a success, so I throw again if I cannot really handle the error. I use `finally` for cleanup.

### 12. How do you prevent unhandled rejections?
**Say it:** Every promise must be awaited, returned or have a catch. The ESLint rule `no-floating-promises` finds the missing ones. Since Node 15, an unhandled rejection ends the process, so this is a crash and not only a warning.

**A hidden case:**
```js
const a = loadA();   // starts now
const b = loadB();   // starts now, and may fail while we wait for a
await a;
await b;             // too late: if b failed first, the process is already gone
```
Use `await Promise.all([loadA(), loadB()])`.

### 13. What happens when you forget `await`?
**Say it:** You get a promise object and not the value. `if (isAdmin(user))` is always true, because a promise is truthy, and that can be a security hole. Errors also skip the try/catch. TypeScript and ESLint catch most of these.

### 14. How do you implement retry logic?
**Say it:** Try, and on a temporary failure wait and try again, with a longer wait each time plus some randomness, and a maximum. I retry only timeouts, 429 and 5xx, and only operations that are safe to repeat. *Code below.*

### 15. How do you limit concurrent promises?
**Say it:** I start a fixed number of workers that take the next item from a shared list until it is empty. In a project I might use the `p-limit` package, but I can write it by hand. *Code below.*

---

# Coding questions

## Coding 1: three calls concurrently

<!-- code: node/async.js#concurrent -->
```js
async function loadConcurrently({ getUser, getOrders, getProducts }) {
  // All three start now. Total time is about the slowest one, not the sum.
  const [user, orders, products] = await Promise.all([getUser(), getOrders(), getProducts()]);
  return { user, orders, products };
}

// When a partial result is acceptable: one failure does not lose the other two
async function loadWhatWeCan({ getUser, getOrders, getProducts }) {
  const [user, orders, products] = await Promise.allSettled([getUser(), getOrders(), getProducts()]);
  if (user.status === 'rejected') throw user.reason; // the page is useless without the user
  return {
    user: user.value,
    orders: orders.status === 'fulfilled' ? orders.value : [],
    products: products.status === 'fulfilled' ? products.value : [],
  };
}
```

**Explain while you write:** calling `getUser()` starts the work. `Promise.all` does not start anything, it only waits. So this version is slow, because the second call starts only after the first is done:

```js
const user = await getUser();     // 1 s
const orders = await getOrders(); // +1 s, did not start until the user was there
```

**Follow-up:** *One of the three fails. What does the user see?* With `all`, an error for the whole page. The second version above still shows the user, with empty orders.

## Coding 2: one after another

<!-- code: node/async.js#sequential -->
```js
async function loadSequentially({ getUser, getOrders, getProducts }) {
  const user = await getUser();
  const orders = await getOrders(user.id); // needs the user, so it must wait
  const products = await getProducts(orders);
  return { user, orders, products };
}

// The same idea for a list of any length
async function runInOrder(tasks) {
  const results = [];
  for (const task of tasks) results.push(await task());
  return results;
}
```

**Trap:** `tasks.forEach(async ...)` is not sequential. See puzzle 10 in chapter [06](06-node-architecture-event-loop.md).

## Coding 3: retry three times

<!-- code: node/async.js#fetchWithRetry -->
```js
async function fetchWithRetry(apiFunction, retries = 3, delayMs = 200) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await apiFunction(); // the await matters: without it, catch never sees the rejection
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, delayMs * 2 ** (attempt - 1)));
      }
    }
  }
  throw lastError;
}
```

**Clarify first:** "Does three mean three tries in total, or one try plus three retries?" Here it is three tries in total.

In a real service, I would add a timeout, a status check and jitter:

<!-- code: node/async.js#httpRetry -->
```js
// What I would use for a real HTTP call: timeout, status check, and no retry on client errors
async function fetchJson(url, { retries = 3, timeoutMs = 2000, baseDelay = 200 } = {}) {
  for (let attempt = 0; ; attempt++) {
    let retryable = true;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (response.ok) return await response.json();
      retryable = response.status >= 500 || response.status === 429;
      throw new Error(`HTTP ${response.status}`); // fetch does not reject on 404 or 500 by itself
    } catch (error) {
      if (!retryable || attempt >= retries) throw error;
      const delay = Math.random() * baseDelay * 2 ** attempt;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}
```

**Three facts many people miss**
- `fetch` does **not** reject on 404 or 500. You must check `response.ok`.
- `fetch` has no short default timeout for the whole call. Without `AbortSignal.timeout`, a hanging service hangs you too.
- Retrying a `POST` can create something twice. Send an idempotency key.

## Coding 4: 100 requests, at most five at a time

<!-- code: node/async.js#mapWithLimit -->
```js
async function mapWithLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;

  async function runWorker() {
    while (next < items.length) {
      const index = next++; // safe without a lock: no await between the read and the write
      results[index] = await worker(items[index], index);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, runWorker);
  await Promise.all(workers);
  return results;
}
// Usage: const pages = await mapWithLimit(urls, 5, (url) => fetchJson(url));
```

**How it works:** five workers share the counter `next`. Each takes one index, waits for its own request, then takes the next. When a request is slow, only that worker waits.

**Why no lock?** JavaScript cannot be interrupted between `next < items.length` and `next++`, because there is no `await` between them.

The simple version works in batches:

<!-- code: node/async.js#batches -->
```js
// Simpler but slower: each batch waits for its slowest item
async function mapInBatches(items, size, worker) {
  const results = [];
  for (let i = 0; i < items.length; i += size) {
    results.push(...await Promise.all(items.slice(i, i + size).map(worker)));
  }
  return results;
}
```

**Compare:** with batches, one slow request in a group of five leaves four places unused. The worker version keeps five running all the time.

**Follow-up:** *What if one fails?* `Promise.all` rejects, but the other workers go on until the list ends. To collect failures, catch inside `worker` and return `{ error }`.

**Follow-up:** *Why limit at all?* You protect the other service (429 errors), your own memory and your database pool.
