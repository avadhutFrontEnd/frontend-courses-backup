# Circuit Breakers, Retries and Timeouts: System Design

> **In one line:** remote calls fail all the time. **Timeouts** stop you waiting forever, **retries with backoff and jitter** get past brief glitches, and a **circuit breaker** stops calling a service that is clearly broken. Together they stop **one failing service from taking down the whole system**.

---

## Table of contents

1. [Explain it simply](#1-explain-it-simply)
2. [The problem: failures are normal, and slow is worse than down](#2-the-problem-failures-are-normal-and-slow-is-worse-than-down)
3. [Cascading failures](#3-cascading-failures)
4. [Timeouts: the first line of defence](#4-timeouts-the-first-line-of-defence)
5. [Retries: what to retry and what not to](#5-retries-what-to-retry-and-what-not-to)
6. [Exponential backoff](#6-exponential-backoff)
7. [Jitter: why randomness saves servers](#7-jitter-why-randomness-saves-servers)
8. [Retry storms and retry budgets](#8-retry-storms-and-retry-budgets)
9. [Circuit breaker: closed, open, half-open](#9-circuit-breaker-closed-open-half-open)
10. [Fallbacks: what the user sees instead](#10-fallbacks-what-the-user-sees-instead)
11. [Bulkheads: isolate the damage](#11-bulkheads-isolate-the-damage)
12. [Putting it all together](#12-putting-it-all-together)
13. [Code: tested JavaScript implementations](#13-code-tested-javascript-implementations)
14. [From the frontend's point of view](#14-from-the-frontends-point-of-view)
15. [Tools and real-world usage](#15-tools-and-real-world-usage)
16. [More points worth knowing](#16-more-points-worth-knowing)
17. [Common mistakes and misconceptions](#17-common-mistakes-and-misconceptions)
18. [How it connects to other topics](#18-how-it-connects-to-other-topics)
19. [Cheat sheet / revision](#19-cheat-sheet--revision)

---

## 1. Explain it simply

> ☎️ **Calling a friend who doesn't pick up:**
>
> - **Timeout:** you don't let it ring for an hour. After ~30 seconds, you hang up.
> - **Retry:** maybe they were in the shower, so you try again.
> - **Backoff:** you don't redial every second. You wait 1 minute, then 5, then 15.
> - **Jitter:** if 50 people are all trying to reach the same busy helpline, it helps if they don't all redial at exactly the same moment.
> - **Circuit breaker:** after 5 failed calls you think "their phone is off", and **stop calling for an hour**, telling anyone who asks "can't reach them right now". Later you try **once** to see if they're back.

> 🏠 **The name comes from your home's electrical fuse box.** When a fault draws too much current, the breaker **trips** and cuts the circuit, so one bad appliance doesn't burn down the house. You flip it back on once the fault is fixed.

---

## 2. The problem: failures are normal, and slow is worse than down

In a system of many services talking over a network, **something is always failing somewhere**: a server restarting, a deploy rolling out, a network blip, a database under load, a third-party API having a bad day.

| Kind of failure | Example | What helps |
|---|---|---|
| **Transient** (brief) | One dropped packet, a server restarting, a 503 during a deploy | **Retry** (with backoff) |
| **Persistent** (lasting) | Service crashed, bad deploy, database down | **Circuit breaker + fallback**; retries just add load |
| **Slow** (the worst kind) | Overloaded service replying in 30 s instead of 50 ms | **Timeouts**, breaker on slow calls, bulkheads |

> 🧠 **A service that fails fast is easy to handle. A service that hangs is dangerous,** because every caller waiting on it is holding a thread, a connection and memory.

---

## 3. Cascading failures

![Cascading failure](images/01-cascading-failure.svg)

1. **Payment** slows down.
2. **Order service** calls it with no timeout, so its workers wait and wait, and **its pool fills up**.
3. Order service can't serve **anyone**, even requests that don't touch payment, so the **gateway's** pool fills up too.
4. **Retries** at every layer pile even more load on payment, so it never recovers.

**One sick service → the whole site is down.** Each technique below breaks this chain at a different point.

---

## 4. Timeouts: the first line of defence

**Every network call needs a timeout.** Many defaults are dangerous: Node's `fetch` and many HTTP clients have **no** overall timeout by default, or one of minutes.

![Timeouts](images/02-timeouts.svg)

**Kinds of timeouts:**

| Timeout | Limits | Typical value |
|---|---|---|
| **Connect timeout** | Time to open the TCP/TLS connection | Short: 0.5–2 s |
| **Read / response timeout** | Time waiting for the response | Based on the dependency's latency |
| **Overall deadline** | The whole operation, including retries | What the user can tolerate |

**How to choose values:**

- Measure the dependency's latency and set the timeout **a bit above its p99** (if p99 = 300 ms, then 500 ms–1 s).
- **Inner timeouts must be shorter than outer ones.** If the gateway gives up after 5 s but the payment call has a 10 s timeout, the payment work continues for nobody.
- **Propagate deadlines:** pass "you have 3.1 s left" down the call chain (gRPC does this natively, or use a header). If the budget is spent, stop immediately.

---

## 5. Retries: what to retry and what not to

Retries are great for **transient** failures, but only for the right errors, and only when the operation is **safe to repeat**.

| Retry ✅ | Don't retry ❌ |
|---|---|
| Timeouts, connection reset/refused | `400 Bad Request`: it will fail the same way again |
| `408 Request Timeout` | `401` / `403`: fix auth, not retry |
| `429 Too Many Requests` (**respect `Retry-After`**) | `404 Not Found` |
| `500`, `502 Bad Gateway`, `503 Service Unavailable`, `504 Gateway Timeout` | `409` / `422`: validation or conflict errors |
| | Anything when the **circuit breaker is open** |

### The golden rule: only retry idempotent operations

A request **timed out**. Did the server process it or not? **You can't know.** Retrying a non-idempotent operation might **charge the card twice**.

- **Safe to retry:** `GET`, `PUT`, `DELETE` (idempotent by design) and reads.
- **Unsafe to retry blindly:** `POST /payments`, `POST /orders`, sending an email.
- **Make them safe** with an **idempotency key**: the client sends `Idempotency-Key: <uuid>`, and the server stores the result per key and returns the same result for repeats. This is how Stripe's API works (topic 9 in the missing-topics list).

### Limit the attempts

Always cap retries: typically **2–3 retries (3–4 attempts total)**, and keep the total within the caller's deadline.

---

## 6. Exponential backoff

Retrying **immediately** usually fails again: the service hasn't recovered yet, and you've added load. **Wait longer after each failure:**

![Exponential backoff](images/04-backoff.svg)

```text
delay = min(cap, base × 2^attempt)          → 100 ms, 200 ms, 400 ms, 800 ms … up to cap
```

- **base:** first delay (e.g. 100 ms)
- **cap:** maximum single delay (e.g. 10–20 s)
- **max attempts:** when to give up

Backoff gives the failing service **breathing room** to recover, and keeps your retries from becoming part of the problem.

---

## 7. Jitter: why randomness saves servers

Problem: when a service blips, **thousands of clients fail at the same moment**. With plain backoff, they **all retry at exactly the same moments** (100 ms, 300 ms, 700 ms…) and hit the recovering server in synchronized waves (a **thundering herd**).

**Fix: add randomness (jitter)** so clients spread out:

```text
full jitter:  delay = random(0, min(cap, base × 2^attempt))
```

![Jitter simulation](images/05-jitter-simulation.svg)

> 📊 **Simulated** (1,000 clients, 4 retries each): without jitter, **all 1,000** retries land in the same 50 ms window, four separate times. With full jitter, the same 4,000 retries spread over ~1.4 s, and the busiest 50 ms window gets 698.

"Full jitter" is the approach recommended by AWS's well-known *Exponential Backoff and Jitter* article, and it's what AWS SDKs do. Variants exist ("equal jitter", "decorrelated jitter"), but **any** jitter is far better than none.

---

## 8. Retry storms and retry budgets

Retries **multiply across layers**:

![Retry amplification](images/03-retry-amplification.svg)

If the frontend, gateway and order service each make 3 attempts, **one click can become 27 calls** to the failing payment service, exactly when it's weakest.

**Fixes:**

1. **Retry at one layer**, not every layer. Other layers should fail fast and pass the error up.
2. **Retry budgets:** allow retries to add at most ~10% extra traffic. When the budget is used up, stop retrying. (Some service meshes and gRPC support this.)
3. **Circuit breakers** in front of dependencies, so a known-broken service gets **zero** calls.
4. **Respect `Retry-After`** and `429` / `503`: the server is telling you how long to back off.

---

## 9. Circuit breaker: closed, open, half-open

Retries handle **blips**. When a dependency is **really down**, retrying just wastes time and makes things worse. A circuit breaker **detects that** and **stops calling** it for a while.

![Circuit breaker states](images/06-circuit-states.svg)

| State | Behaviour | Moves to… |
|---|---|---|
| 🟢 **Closed** (normal) | Calls go through; successes and failures are counted over a sliding window | **Open** when the failure rate crosses the threshold |
| 🔴 **Open** | Calls **fail immediately** without touching the service (fast failure → fallback) | **Half-open** after a cool-down (e.g. 30 s) |
| 🟡 **Half-open** | Let a **few test calls** through | **Closed** if they succeed; **open** again if one fails |

### Settings you tune

| Setting | Example | Why |
|---|---|---|
| **Failure-rate threshold** | 50% | How bad before tripping |
| **Minimum calls** | 10–20 | Don't trip on 1 failure out of 2 calls |
| **Sliding window** | Last 20 calls, or last 60 s | What "recent" means |
| **Slow-call threshold** | Calls over 2 s count as failures | Catches the "slow but not erroring" case |
| **Open duration (cool-down)** | 30 s | Time to let the service recover |
| **Half-open test calls** | 3 | How much evidence before trusting it again |

**What counts as a failure:** timeouts, connection errors and 5xx responses. **Not** 4xx client errors: a `404` means the service is working fine.

![Breaker timeline](images/07-breaker-timeline.svg)

> 📊 **Tested** (the code in section 13): while the fake service was down, **30 user requests** arrived but **only 5 reached the service**. The breaker tripped and the other 25 failed instantly. After the cool-down, 3 test calls succeeded and the breaker closed again.

**Why fast failure is a feature:** the user gets an answer (an error or fallback) **in milliseconds** instead of after a 30 s timeout, your workers stay free, and the struggling service gets **room to recover**.

---

## 10. Fallbacks: what the user sees instead

When the breaker is open (or retries run out), **decide what to return**. Options, from best to worst:

| Fallback | Example |
|---|---|
| **Cached / stale data** | Show yesterday's recommendations or the last known price, labelled if needed |
| **Default / degraded result** | Show "Popular items" instead of personalized recommendations |
| **Queue it for later** | "Your order is placed, payment confirmation will follow": process it when the service is back |
| **Hide the feature** | Don't show the reviews widget; the rest of the page works |
| **Clear, fast error** | "Payments are temporarily unavailable, please try again in a minute" |

> 💡 **Graceful degradation:** core features (browse, checkout) keep working, and non-essential features (recommendations, reviews, "people also bought") turn off quietly. Netflix is famous for designing like this.

---

## 11. Bulkheads: isolate the damage

Even with timeouts, a slow dependency can eat **all** your workers or connections. **Bulkheads** give each dependency its **own limited pool**:

![Bulkheads](images/09-bulkhead.svg)

- Separate **thread pools / concurrency limits** per downstream service (e.g. at most 20 concurrent calls to recommendations).
- Separate **connection pools** per database or API.
- At a bigger scale: separate **pods, queues or clusters** for critical vs non-critical traffic.

When recommendations fills its 20 slots, extra calls are **rejected immediately** (→ fallback), and checkout keeps its own 50.

---

## 12. Putting it all together

![Layers](images/08-layers.svg)

A common order (the default in **resilience4j**, for example) is, from outside to inside:

```text
Fallback → Retry → Circuit breaker → (Bulkhead) → Timeout → the actual call
```

- **Timeout** bounds each single attempt.
- **Circuit breaker** sees every attempt and trips on a high failure or slow-call rate.
- **Retry** wraps it, so each retry goes through the breaker. If the breaker is open, **don't retry**: fail fast.
- **Fallback** decides the final response.
- Keep `attempts × timeout + total backoff` **within the caller's deadline**.

---

## 13. Code: tested JavaScript implementations

### Retry with exponential backoff + full jitter

```js
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const RETRYABLE = new Set([408, 429, 500, 502, 503, 504]);
const isRetryable = (err) =>
  err.name === 'TimeoutError' || err.code === 'ECONNRESET' || RETRYABLE.has(err.status);

async function retry(fn, { attempts = 4, baseMs = 100, capMs = 5000 } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      if (attempt + 1 >= attempts || !isRetryable(err)) throw err;          // give up
      const backoff = Math.random() * Math.min(capMs, baseMs * 2 ** attempt); // full jitter
      await sleep(Math.max(backoff, err.retryAfterMs ?? 0));                // respect Retry-After
    }
  }
}
```

### Circuit breaker

```js
class CircuitBreaker {
  constructor({ failureThreshold = 0.5, minCalls = 10, windowSize = 20, openMs = 30000, halfOpenProbes = 3 } = {}) {
    Object.assign(this, { failureThreshold, minCalls, windowSize, openMs, halfOpenProbes });
    this.state = 'CLOSED'; this.results = []; this.openedAt = 0; this.probes = 0; this.probeOk = 0;
  }

  async call(fn) {
    if (this.state === 'OPEN') {
      if (Date.now() - this.openedAt < this.openMs) throw Object.assign(new Error('Circuit open'), { code: 'CIRCUIT_OPEN' });
      this.state = 'HALF_OPEN'; this.probes = 0; this.probeOk = 0;           // cool-down over: test it
    }
    if (this.state === 'HALF_OPEN' && this.probes >= this.halfOpenProbes)
      throw Object.assign(new Error('Circuit half-open, probe limit reached'), { code: 'CIRCUIT_OPEN' });
    if (this.state === 'HALF_OPEN') this.probes++;

    try {
      const res = await fn();
      this.#record(true);
      return res;
    } catch (err) {
      this.#record(false);
      throw err;
    }
  }

  #record(ok) {
    if (this.state === 'HALF_OPEN') {
      if (!ok) return this.#trip();                                         // test failed → open again
      if (++this.probeOk >= this.halfOpenProbes) { this.state = 'CLOSED'; this.results = []; }
      return;
    }
    this.results.push(ok);                                                  // sliding window of results
    if (this.results.length > this.windowSize) this.results.shift();
    const failures = this.results.filter((r) => !r).length;
    if (this.results.length >= this.minCalls && failures / this.results.length >= this.failureThreshold) this.#trip();
  }

  #trip() { this.state = 'OPEN'; this.openedAt = Date.now(); }
}
```

### Using them together (with a timeout and a fallback)

```js
const paymentBreaker = new CircuitBreaker();

async function getPaymentStatus(orderId) {
  try {
    return await retry(() =>
      paymentBreaker.call(async () => {
        const res = await fetch(`https://payments.internal/orders/${orderId}`, {
          signal: AbortSignal.timeout(1000),                               // timeout per attempt
        });
        if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
        return res.json();
      })
    );
  } catch (err) {
    return { status: 'unknown', message: 'Payment status is temporarily unavailable' }; // fallback
  }
}
```

The `CIRCUIT_OPEN` error is **not** in the retryable list, so an open breaker stops the retries immediately.

> In production, use a maintained library instead of rolling your own (section 15). The point here is to show how little magic is involved.

---

## 14. From the frontend's point of view

The browser is also a client of unreliable services:

- **Always set a timeout on `fetch`.** It has none by default: use `AbortSignal.timeout(8000)`, or an `AbortController` to cancel when the user navigates away.
- **Know your library's defaults.** TanStack (React) Query retries failed **queries 3 times** with exponential backoff (`min(1000 × 2^attempt, 30 s)`) by default, but **doesn't retry mutations**, which is the right default because mutations usually aren't idempotent.
- **Don't retry `4xx`.** Configure `retry: (count, err) => err.status >= 500 && count < 3`.
- **Mutations:** if you must retry a `POST`, send an **idempotency key** generated once per user action.
- **Show something useful:** cached data with a "showing saved data" banner, skeletons, a retry button, and **error boundaries** so one broken widget doesn't blank the whole page.
- **Offline:** `navigator.onLine` and the `online` / `offline` events: pause retries while offline and resume when back.
- **Don't create a retry storm from the browser:** millions of clients retrying in sync can take down your own backend after an outage. Use backoff and jitter on reconnects (WebSockets too).

```js
// TanStack Query: sensible retry policy
useQuery({
  queryKey: ['orders'],
  queryFn: fetchOrders,
  retry: (failureCount, error) => error.status >= 500 && failureCount < 3,
  retryDelay: (attempt) => Math.random() * Math.min(1000 * 2 ** attempt, 30000), // full jitter
});
```

---

## 15. Tools and real-world usage

| Tool | Where | Notes |
|---|---|---|
| **Netflix Hystrix** (Java) | Made the pattern famous | In maintenance mode since 2018 |
| **resilience4j** (Java) | Hystrix's modern successor | Retry, CircuitBreaker, Bulkhead, TimeLimiter, RateLimiter |
| **Polly** (.NET) | .NET resilience library | Same building blocks |
| **opossum** (Node.js) | Circuit breaker for Node | `timeout`, `errorThresholdPercentage`, `resetTimeout`, `fallback` |
| **Envoy / Istio / Linkerd** (service mesh) | Outside your code, in the network layer | Timeouts, retries, retry budgets, outlier detection (ejecting bad hosts), all set in config |
| **AWS SDKs, Google Cloud client libraries** | Built in | Automatic retries with exponential backoff + jitter for throttling and 5xx |
| **gRPC** | Built in | Deadlines propagated across calls; configurable retry policies |

```js
// Node.js with opossum
const CircuitBreaker = require('opossum');

const breaker = new CircuitBreaker(callPaymentService, {
  timeout: 1000,                 // count calls slower than 1 s as failures
  errorThresholdPercentage: 50,  // trip at 50% failures
  resetTimeout: 30000,           // stay open 30 s, then half-open
});
breaker.fallback(() => ({ status: 'pending' }));

const result = await breaker.fire(orderId);
```

---

## 16. More points worth knowing

### Load shedding (server side)

Breakers protect the **caller**. **Load shedding** protects the **callee**: when overloaded, the server **rejects excess requests early** (fast `503` or `429`) instead of accepting everything and getting slow for everyone. Pair it with rate limiting, and prioritise important traffic (checkout over analytics).

### Hedged requests (for tail latency)

If a read hasn't answered within the p95 time, **send a second copy to another replica** and use whichever answers first. This cuts the slowest-request latency a lot, for a few % extra load. Use it **only for idempotent reads**.

### Health checks and outlier detection

Load balancers and service meshes **stop routing to unhealthy instances**: an active health check (`/health`) or passive outlier detection (e.g. "5 consecutive 5xx → eject this host for 30 s"). It's a per-instance circuit breaker.

### Test your failure handling

You only know it works if you've **seen it fail**. Inject latency and errors in staging (**chaos engineering**: Netflix's Chaos Monkey, AWS Fault Injection Service) and check that timeouts fire, breakers trip, and fallbacks look right.

### Monitor it

Alert on **breaker state changes**, **retry rates** and **timeout rates**. A breaker that opens is a symptom to investigate, not just to tolerate.

---

## 17. Common mistakes and misconceptions

| Mistake / myth | Reality |
|---|---|
| No timeout ("the default is fine") | Defaults are often infinite or minutes. One slow dependency → exhausted pools → cascade. |
| Retrying immediately, without backoff | Hammers a struggling service exactly when it needs room. |
| Backoff without jitter | Clients retry in synchronized waves (thundering herd). |
| Retrying every error | `400`/`401`/`404`/`422` will never succeed. Retry only transient errors. |
| Retrying non-idempotent `POST`s | Double charges and duplicate orders. Use idempotency keys or don't retry. |
| Retries at every layer | 3 × 3 × 3 = 27× load. Retry in one place, and use budgets. |
| Unlimited retries | Infinite loops during outages. Cap the attempts and the total time. |
| Inner timeout longer than outer | Wasted work after the caller has gone. Inner timeouts must be shorter. |
| Counting 4xx as breaker failures | A burst of bad user input trips the breaker for everyone. |
| Breaker with no fallback | Users just see a different error. Decide what degraded experience to show. |
| One breaker for all dependencies | One bad dependency blocks calls to healthy ones. Use one breaker per dependency (or per host). |
| "Circuit breakers fix the failing service." | They protect **you** and give it room to recover. Someone still has to fix it. |

---

## 18. How it connects to other topics

- **Rate limiting:** a `429` is the server asking you to back off. Retry only after `Retry-After`, with backoff and jitter. Rate limiting (server) and backoff (client) are two halves of the same contract (see [rate limiting](../03-rate-limiting/rate-limiter.md)).
- **Idempotency (topic 9):** retries are only safe for idempotent operations. Idempotency keys make `POST`s retryable.
- **Eventual consistency:** queue-and-process-later fallbacks and retried events make systems eventually consistent, and consumers must handle duplicates (see [eventual consistency](../06-eventual-consistency/eventual-consistency.md)).
- **WebSockets:** reconnecting after a server restart needs exponential backoff with jitter, or 50,000 clients reconnect in the same second (see [WebSockets](../05-websockets/websockets.md)).
- **CDN:** "serve stale if the origin is down" (`stale-if-error`) is a fallback built into the CDN layer (see [CDN](../01-cdn/cdn.md)).
- **Object storage (S3):** S3 returns `503 Slow Down` when you exceed its request rate per prefix. AWS SDKs retry it with backoff and jitter automatically (see [object storage](../02-object-storage-s3/object-storage-s3.md)).
- **Database indexing:** a missing index can turn a query from milliseconds into seconds and trigger timeouts and breaker trips upstream. Sometimes the real fix is an index (see [database indexing](../07-database-indexing/database-indexing.md)).

---

## 19. Cheat sheet / revision

```text
PROBLEM     remote calls fail; SLOW is worse than down → pools fill → cascading failure
TIMEOUTS    every call · connect + read + overall deadline · set ≈ above dependency p99
            inner < outer · propagate the remaining budget (gRPC deadlines)
RETRY       only transient errors: timeouts, conn reset, 408, 429 (Retry-After), 500/502/503/504
            never 400/401/403/404/422 · only idempotent ops (or idempotency key) · 2–3 retries max
BACKOFF     delay = min(cap, base × 2^n) → 100, 200, 400, 800 ms …
JITTER      delay = random(0, min(cap, base × 2^n)) (full jitter) → no synchronized retry waves
STORMS      retries multiply per layer (3×3×3 = 27) → retry at one layer, retry budget (~10%)
BREAKER     CLOSED (count results) → failure rate ≥ X% over ≥ N calls → OPEN (fail fast)
            → after cool-down → HALF-OPEN (few test calls) → success: CLOSED / fail: OPEN
            count timeouts + 5xx (+ slow calls), not 4xx · one breaker per dependency
FALLBACK    cached/stale data · default · queue for later · hide feature · clear fast error
BULKHEAD    separate pools per dependency → one slow service can't eat all workers
ORDER       Fallback → Retry → Circuit breaker → Bulkhead → Timeout → call
FRONTEND    AbortSignal.timeout on fetch · React Query retries queries 3× (not mutations) · no 4xx retries
TOOLS       resilience4j, Polly, opossum, Envoy/Istio, AWS SDK built-ins (Hystrix = retired)
```

### 30-second interview answer

> "Every remote call gets a timeout a bit above the dependency's p99, and we propagate the remaining deadline down the chain. Transient failures (timeouts, 503s, 429s) are retried a few times with exponential backoff and full jitter, and only for idempotent operations or with an idempotency key, at one layer, to avoid retry storms. Each dependency has a circuit breaker: when the failure or slow-call rate crosses a threshold it opens and fails fast, then after a cool-down lets a few test calls through before closing. Open breakers trigger fallbacks such as cached data, a degraded feature, or queueing work for later, and bulkheads keep one slow dependency from exhausting all our workers. Together these prevent cascading failures."

### Self-check questions

1. Why is a *slow* dependency more dangerous than one that's *down*?
2. Walk through how one slow service can take down a whole site.
3. Which HTTP status codes should be retried, and which not? Why must the operation be idempotent?
4. What is exponential backoff, and why add jitter? What happens without it?
5. Three layers each retry 3 times. How many calls hit the failing service per user click? How do you prevent it?
6. Describe the three circuit breaker states and what moves the breaker between them.
7. Why shouldn't a `404` count as a failure for the breaker?
8. Give three fallback options for a failing recommendations service.
9. What is a bulkhead, and what problem does it solve that a timeout doesn't?
10. What does React Query retry by default, and why doesn't it retry mutations?
