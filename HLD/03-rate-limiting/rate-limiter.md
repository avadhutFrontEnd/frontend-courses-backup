# Rate Limiter: System Design

> **In one line:** a rate limiter decides, for every request, *"has this client already used up its allowance for now?"* If yes, the request is rejected with **HTTP 429** before it reaches your servers.

GitHub, Stripe and AWS all do this. Send too many requests and you get `429 Too Many Requests` instead of an answer.

![What a rate limiter does](images/01-overview.svg)

---

## Table of contents

1. [Explain it simply](#1-explain-it-simply)
2. [Why do we need it?](#2-why-do-we-need-it)
3. [Requirements](#3-requirements)
4. [Approach 1: fixed window counter](#4-approach-1-fixed-window-counter)
5. [Where do we store the counters?](#5-where-do-we-store-the-counters)
6. [The flaw: window boundary bursts](#6-the-flaw-window-boundary-bursts)
7. [Approach 2: token bucket (the industry standard)](#7-approach-2-token-bucket-the-industry-standard)
8. [Other algorithms (quick comparison)](#8-other-algorithms-quick-comparison)
9. [Where should the rate limiter live?](#9-where-should-the-rate-limiter-live)
10. [Final architecture](#10-final-architecture)
11. [Race conditions and atomic Lua scripts](#11-race-conditions-and-atomic-lua-scripts)
12. [Response headers](#12-response-headers)
13. [Deeper topics (interview follow-ups)](#13-deeper-topics-interview-follow-ups)
14. [More points worth knowing](#14-more-points-worth-knowing)
15. [Common mistakes and misconceptions](#15-common-mistakes-and-misconceptions)
16. [How it connects to other topics](#16-how-it-connects-to-other-topics)
17. [Cheat sheet / revision](#17-cheat-sheet--revision)

---

## 1. Explain it simply

> 🎟️ **Think of an arcade that gives you tokens.** You get a cup that holds at most **100 tokens**, and an attendant drops in **one new token every 0.6 seconds**. Every game (request) costs one token. Run out, and you wait until more tokens drop in.
>
> - The **size of the cup** = how big a burst you can make at once (**capacity**).
> - The **speed of the attendant** = your long-term average (**refill rate**).
> - The attendant **never** overfills the cup, so saving up only helps up to 100.

A rate limiter is that attendant for an API. It doesn't care *who* you are or *what* you ask for; it just answers **"do you have a token right now?"** in under a millisecond, for every request.

**HTTP 429 is a polite "come back later",** not an error in your code. Good clients read `Retry-After` and wait.

---

## 2. Why do we need it?

| Problem | What the rate limiter does about it |
|---|---|
| A buggy script calls your API in an infinite loop | Caps it, so the rest of your users don't suffer |
| Someone tries to brute-force passwords or scrape data | Slows them down to a harmless rate |
| One big customer uses all the capacity | Gives every client a **fair share** |
| Traffic spike overloads databases | Protects the backend from **overload** |
| Paid API tiers (free vs premium) | Enforces "free = 100/hr, premium = 1000/hr" |

**Main idea:** protect the system *and* keep access fair for legitimate users.

---

## 3. Requirements

### Functional

- Limit requests using **configurable rules**, for example *100 requests per minute per user*.
- When a limit is exceeded, **reject with HTTP 429** and send helpful headers:
  - how many requests are **remaining**
  - when the limit **resets** / when to retry

### Non-functional

- **Low latency:** the check is on *every* request, so it must be cheap (target: **under 3 ms at P95**).
- **Highly available:** if the limiter is down, the API should not be down.
- **Distributed:** many API servers must share the **same** view of each user's count.

> 💡 **P95 under 3 ms** means 95% of rate-limit checks finish in under 3 ms. This single requirement rules out "query the main database on every request".

---

## 4. Approach 1: fixed window counter

The simplest idea: **split time into fixed buckets of 1 minute** and count requests in each.

- Each user has a counter per window.
- Every request does `counter += 1`.
- If `counter > limit`, reject.
- At the start of the next minute the counter starts again from **0**.

![Fixed window counter](images/02-fixed-window.svg)

### Pseudo-code

```text
key   = "rl:" + userId + ":" + currentMinute      // e.g. rl:user42:10:00
count = INCR key                                   // atomic +1 in Redis
if count == 1: EXPIRE key 60                       // auto-delete after the window
if count > 100: return 429
else: forward request
```

✅ Very simple, very cheap (one counter per user).
❌ Has a serious flaw at window edges (see section 5).

---

## 5. Where do we store the counters?

| Option | Speed | Works with many servers? | Verdict |
|---|---|---|---|
| **Main database** (Postgres, MySQL) | Slow (disk, network, locks) | Yes | ❌ Adds a DB query to **every** request. The limiter could overload the very system it is protecting. |
| **In-memory on each server** (a JS `Map`) | Very fast | ❌ No | ❌ Each server has its own counter. |
| **Redis** (shared in-memory store) | Very fast (sub-millisecond) | ✅ Yes | ✅ **Use this.** |

### Why in-memory per server breaks

With 2 servers behind a load balancer, each keeps its own count:

```text
User sends 100 requests → Server A   (A's counter: 100, OK)
User sends 100 requests → Server B   (B's counter: 100, OK)
                                      ----------------------
                       Actual total:  200/min  (limit was 100!)
```

### Why Redis is a good fit

- It is **in memory**, so it is fast.
- It is **shared** by all API servers, so there is one source of truth.
- It has built-in primitives: `INCR` (atomic increment) and `EXPIRE` / TTL (auto reset).
- It can run **Lua scripts atomically** (we will need this in section 10).

---

## 6. The flaw: window boundary bursts

Fixed windows reset at a **hard edge**. A client can exploit that edge:

- 100 requests in the **last 10 s** of minute 1 → allowed (100 ≤ 100)
- 100 requests in the **first 10 s** of minute 2 → allowed (new window, counter reset)

![Boundary problem](images/03-boundary-problem.svg)

Each window looks fine on its own, but the server just took **200 requests in 20 seconds**. This can happen at **every** window boundary.

We need an algorithm without a hard reset point.

---

## 7. Approach 2: token bucket (the industry standard)

Used (in some form) by AWS API Gateway, Stripe and many others.

### The mental model

Imagine every user has a **bucket of tokens**:

1. The bucket holds at most **C** tokens (the **capacity**).
2. Tokens are **added at a steady rate R** (the **refill rate**), for example 100 per minute.
3. **Every request must take 1 token.**
4. **No token left?** The request is rejected with 429.
5. If the bucket is already full, new tokens are simply dropped (it never holds more than C).

![Token bucket](images/04-token-bucket.svg)

### The two knobs

| Parameter | Controls | Example |
|---|---|---|
| **Capacity (C)** | The **biggest burst** allowed at once | C = 100 → up to 100 requests instantly |
| **Refill rate (R)** | The **long-term average** rate | R = 100/min → 100 requests/min sustained |

> 🧠 **Remember:** *capacity = burst, refill rate = average.*

### Why it fixes the boundary problem

There is **no "minute mark"** where everything resets. Tokens only come back at the steady refill rate.

![Token bucket timeline](images/05-token-bucket-timeline.svg)

Walk through the same attack as before (C = 100, R = 100/min ≈ 1.67 tokens per second):

| Time | What happens | Tokens left |
|---|---|---|
| 10:00:00 – 10:00:50 | Quiet. Bucket is full and stays at the cap. | 100 |
| 10:00:50 | Burst of 100 requests → **all allowed** | 0 |
| 10:01:00 | 10 s passed → ~17 tokens refilled. Burst of 100 → **~17 allowed, ~83 rejected** | 0 |

So instead of 200 requests in 20 seconds, the client gets roughly **100 + 33 = 133**, and after that it is held to 100/min.

> ⚠️ **To be precise:** a token bucket does *not* promise "never more than 100 in any 60 seconds". A client with a full bucket can use the 100 saved tokens plus up to 100 refilled during the next minute. What it guarantees is a **bounded burst (C)** plus a **steady average (R)**. Quiet periods let real users burst, but nobody can beat the average over time.

### How it is implemented (no background timer needed)

You do **not** run a job that adds tokens every second. Each bucket stores two numbers:

```text
tokens       = how many tokens were left last time
last_refill  = when we last updated it (timestamp)
```

On every request, refill **lazily**:

```text
elapsed     = now - last_refill
tokens      = min(capacity, tokens + elapsed * refillRate)
last_refill = now

if tokens >= 1:
    tokens -= 1
    ALLOW
else:
    REJECT (429), retry after (1 - tokens) / refillRate seconds
```

Two numbers per user, a few arithmetic operations, so it is very cheap.

---

## 8. Other algorithms (quick comparison)

The token bucket is the usual default, but you should know the others by name in an interview.

| Algorithm | How it works (one line) | Pros | Cons |
|---|---|---|---|
| **Fixed window counter** | Count per fixed minute, reset at the edge | Simplest, 1 counter | Boundary burst (2× limit) |
| **Sliding window log** | Store the timestamp of every request; count the ones in the last 60 s | Exact | Memory heavy (one entry per request) |
| **Sliding window counter** | `current window count + previous window count × overlap %` | Cheap, smooths the boundary | Approximation |
| **Leaky bucket** | Requests go into a queue that drains at a fixed rate | Perfectly smooth output | No bursts allowed; requests can wait in the queue |
| **Token bucket** ✅ | Tokens refill at rate R, up to C; each request takes 1 | Allows bursts, cheap, simple | Two parameters to tune |

**Sliding window counter example** (limit 100/min). At 10:01:15 we are 25% into the current minute, so 75% of the previous minute still overlaps our 60-second view:

```text
previous minute: 80 requests, current minute so far: 30
estimated count = 30 + 80 × 0.75 = 90   → 90 < 100 → allow
```

---

## 9. Where should the rate limiter live?

![Placement options](images/06-placement.svg)

| Placement | Good | Bad |
|---|---|---|
| **Client side** | Saves wasted calls | **Never trust it.** Users can modify or bypass client code. Use it only as a courtesy, never for protection. |
| **Server side** (inside your app code) | Full control, custom logic | Mixed with business logic; every service re-implements it |
| **Middleware** (API gateway, reverse proxy or a dedicated service) | One place for all policies; services stay clean | One more component to run and scale |

### How to choose

- Already have an **API gateway** doing auth? → Add rate limiting there.
- Need a very **custom algorithm** tied to business data? → Server side.
- **Most systems** → Middleware gives the best balance.

---

## 10. Final architecture

![Final architecture](images/07-architecture.svg)

### Components

| Component | Responsibility |
|---|---|
| **Rules / config service** | Stores rules such as *free: 100/hr*, *premium: 1000/hr*, *login endpoint: 5/min per IP*. |
| **Rate limiter middleware** | Stateless instances. Each one identifies the client, looks up the rule (cached in memory) and checks the bucket. |
| **Redis** | Holds the **token bucket state** for every client. Shared by all middleware instances. |
| **API servers** | Only receive requests that passed the check. |

### Request flow (step by step)

1. Request arrives at the middleware.
2. **Identify the client:** user ID, API key, or IP address for anonymous traffic.
3. **Find the rule:** for example, premium user → 1000 per hour.
4. **Check the bucket in Redis**, in one atomic call:
   - Tokens available → take one, then **forward to the API servers** (add `X-RateLimit-Remaining` to the response).
   - No tokens → **return 429** right away with `Retry-After`. The API servers never see the request.

---

## 11. Race conditions and atomic Lua scripts

With **many middleware servers** hitting the same Redis key at the same time, a naive "read, then write" breaks:

![Race condition](images/08-race-condition.svg)

```text
Server A: GET count → 3
Server B: GET count → 3          (A hasn't written yet)
Server A: 3 < limit → SET 4
Server B: 3 < limit → SET 4      (overwrites A!)
Result: 4, but 5 requests were made → one request was "free"
```

Under heavy load this happens constantly, and users get well over their limit.

### The fix: make read, check and update a single atomic step

Redis runs a **Lua script as one indivisible unit**. While one script runs, no other command touches the data. So the whole "refill, check, take token, save" happens together.

```lua
-- token_bucket.lua
-- KEYS[1] = bucket key, e.g. "rl:user42"
-- ARGV[1] = capacity, ARGV[2] = refill rate (tokens per second), ARGV[3] = now (ms)
local capacity = tonumber(ARGV[1])
local rate     = tonumber(ARGV[2])
local now      = tonumber(ARGV[3])

local data   = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local tokens = tonumber(data[1]) or capacity   -- new user starts with a full bucket
local ts     = tonumber(data[2]) or now

-- lazy refill
local elapsed = math.max(0, now - ts) / 1000
tokens = math.min(capacity, tokens + elapsed * rate)

local allowed = 0
if tokens >= 1 then
  tokens = tokens - 1
  allowed = 1
end

redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
-- drop idle buckets: after this long, the bucket would be full again anyway
redis.call('PEXPIRE', KEYS[1], math.ceil(capacity / rate * 1000))

return { allowed, math.floor(tokens) }
```

Calling it from Node.js middleware (with `ioredis`):

```js
const Redis = require('ioredis');
const fs = require('fs');

const redis = new Redis();
redis.defineCommand('tokenBucket', {
  numberOfKeys: 1,
  lua: fs.readFileSync('./token_bucket.lua', 'utf8'),
});

const CAPACITY = 100;
const REFILL_PER_SEC = 100 / 60; // 100 per minute

async function rateLimit(req, res, next) {
  const key = `rl:${req.user?.id ?? req.ip}`;
  const [allowed, remaining] = await redis.tokenBucket(key, CAPACITY, REFILL_PER_SEC, Date.now());

  res.set('X-RateLimit-Limit', String(CAPACITY));
  res.set('X-RateLimit-Remaining', String(remaining));

  if (allowed === 1) return next();

  res.set('Retry-After', String(Math.ceil(1 / REFILL_PER_SEC))); // seconds until 1 token is back
  return res.status(429).json({ error: 'Too many requests' });
}
```

> 💡 **Note on `now`:** the code above passes the app server's clock. If server clocks can drift, read the time inside the script with `redis.call('TIME')`, so every server uses Redis's clock.

Even the simple fixed window has a small version of this problem: `INCR` and `EXPIRE` are two commands, and a crash between them leaves a key that never expires. Wrap them in a Lua script (or a `MULTI` transaction) as well.

---

## 12. Response headers

Good rate limiters tell clients **where they stand**, so well-behaved clients can slow down by themselves.

```http
HTTP/1.1 429 Too Many Requests
Content-Type: application/json
X-RateLimit-Limit: 100          ← your limit for this window
X-RateLimit-Remaining: 0        ← requests you have left
X-RateLimit-Reset: 1766300460   ← when it resets (Unix seconds)
Retry-After: 12                 ← wait this many seconds before retrying

{ "error": "Too many requests" }
```

- `Retry-After` is a standard HTTP header.
- The `X-RateLimit-*` headers are a widely used convention (GitHub uses them, for example). The exact names vary between APIs, and there is an IETF draft for standard `RateLimit-*` headers.
- Send `X-RateLimit-Remaining` on **successful** responses too, not only on 429s.

**Client side, the right reaction to 429:** wait for `Retry-After`, then retry with **exponential backoff + jitter**. Never retry immediately in a tight loop.

---

## 13. Deeper topics (interview follow-ups)

These are the usual "what about…?" questions once the basic design is done.

### Fail open or fail closed?

What if Redis is down?

| Choice | Behaviour | When to use |
|---|---|---|
| **Fail open** | Let all requests through without limiting | Most public APIs. A limiter outage should not become a full API outage. |
| **Fail closed** | Reject everything | Sensitive endpoints such as login, OTP or payments, where abuse costs more than downtime |

A common middle ground: fail open, but fall back to a **local in-memory limiter** on each server (approximate, but better than nothing).

### Hot keys

A few heavy clients can hammer the same Redis key, and the Redis node holding it.

- **Shard** Redis (Redis Cluster) so different users live on different nodes.
- For extreme cases, give each server a small **local token allowance** and sync with Redis in batches, trading a little accuracy for a lot less load.

### Multi-region deployments

A user hitting US and EU regions: should both share one bucket?

- **One global Redis** → accurate, but cross-region calls add tens of ms, which breaks the 3 ms budget.
- **Per-region Redis** (most common) → fast. Either accept that limits are per region, or split the global limit between regions and sync counts asynchronously.

### Updating rules without restarting

- Store rules in a **config service** (or a database plus a cache).
- The middleware **caches rules in memory** and refreshes them periodically or on a push notification.
- Rule changes then take effect within seconds, with no deploy.

### Choosing the key

| Key | Good for | Watch out |
|---|---|---|
| **User ID / API key** | Logged-in or paid APIs | Needs auth to run first |
| **IP address** | Anonymous traffic, login pages | Many users behind one NAT/office IP share a limit |
| **Endpoint + user** | Expensive endpoints (search, export) | More keys to store |

You can stack several rules, for example 1000/hr per user **and** 10/min on `/login` per IP.

---

## 14. More points worth knowing

### Rate limits come in layers

Real systems rarely have just one limit. Requests pass through several, from cheapest to most specific:

| Layer | Example limit | Purpose |
|---|---|---|
| **CDN / WAF edge** | 1,000 req/s per IP | Stop floods and bots before they touch your infrastructure |
| **API gateway** | 100 req/min per API key | Fair use per customer / pricing tier |
| **Per endpoint** | 5 req/min per IP on `/login` | Protect expensive or sensitive actions (brute force, OTP abuse) |
| **Per service / downstream** | 500 req/s to the payment provider | Don't exceed a partner's limits |

### Related terms that sound alike

| Term | Meaning |
|---|---|
| **Rate limiting** | Reject requests over the limit (429) |
| **Throttling** | Often used as a synonym. Sometimes means *slowing down* (queueing or delaying) instead of rejecting. |
| **Quota** | A large budget over a long period, e.g. 10,000 calls per month |
| **Load shedding** | The server drops low-priority work **because it is overloaded**, whatever any per-user limit says |
| **Circuit breaker** | The *client* stops calling a failing service for a while (topic 8 in the missing-topics list) |

### Handling 429 on the client (frontend view)

- Read `Retry-After` and wait at least that long.
- Retry with **exponential backoff + jitter** (1 s, 2 s, 4 s … plus randomness), so thousands of clients don't retry at the same instant.
- **Debounce** search-as-you-type and other chatty UI actions, so you don't hit the limit in the first place.
- Only auto-retry **safe or idempotent** requests (GET, or POST with an idempotency key, topic 9). Never blindly retry a payment.

---

## 15. Common mistakes and misconceptions

| Mistake / myth | Reality |
|---|---|
| Keeping counters in the main database | Adds a DB round trip to every request and can overload the DB you meant to protect. Use Redis. |
| Each server counts in its own memory | With N servers, users effectively get N× the limit. Use shared state. |
| Read → check → write as separate Redis calls | Race conditions lose counts. Use one atomic Lua script. |
| Limiting only by IP | Offices, universities and mobile carriers put thousands of users behind one IP (NAT). Prefer user ID or API key, and use IP only for anonymous traffic. |
| One global limit for every endpoint | `/login` and `/export` need much tighter limits than `/health`. |
| Returning 429 with no headers | Clients can't know when to retry, so they guess and retry too soon. |
| Failing **closed** by accident when Redis is down | The rate limiter becomes the cause of a full outage. Decide fail-open vs fail-closed on purpose. |
| "Token bucket guarantees max 100 per minute" | It guarantees a **burst ≤ capacity** and an **average ≤ refill rate**. Up to capacity + refill can pass in one 60-second window. |
| Retrying 429s instantly in a loop | Makes the overload worse. Back off. |

## 16. How it connects to other topics

- **CDN:** most CDNs can rate limit **at the edge**, so abusive traffic is rejected before it ever reaches your servers (see [CDN](../01-cdn/cdn.md)).
- **Object storage (S3):** S3 has its own rate limits, **3,500 writes / 5,500 reads per second per prefix**, and returns `503 Slow Down` when you exceed them (see [object storage](../02-object-storage-s3/object-storage-s3.md)).
- **Consistent hashing:** with many users, rate-limit keys are spread across a **Redis Cluster**, which uses hash slots (a cousin of consistent hashing) to decide which node holds each key (see [consistent hashing](../04-consistent-hashing/consistent-hashing.md)).
- **WebSockets:** one long-lived connection can send thousands of messages, so limit **messages per second per connection** with the same token bucket (see [WebSockets](../05-websockets/websockets.md)).

---

## 17. Cheat sheet / revision

```text
WHAT     Limit requests per client per time → reject with 429 + headers
WHERE    Middleware / API gateway (never trust the client)
STORE    Redis: shared + in-memory + atomic ops + TTL
ALGO     Token bucket
           capacity    = max burst
           refill rate = long-term average
           lazy refill: tokens += elapsed × rate (capped at capacity)
WHY NOT  Fixed window → 2× burst at window edges
         DB → too slow · local memory → each server counts separately
RACES    read-check-write from many servers → lost counts
         fix: one atomic Redis Lua script
HEADERS  X-RateLimit-Limit / -Remaining / -Reset, Retry-After
FOLLOW-UPS  fail open vs closed · hot keys · multi-region · live rule updates
```

### 30-second interview answer

> "I'd put a rate limiter in the API gateway or as middleware, using the **token bucket** algorithm: each client has a bucket with a capacity (max burst) that refills at a fixed rate (average limit). Bucket state lives in **Redis**, so all gateway instances share it, and the refill-check-decrement runs as one **atomic Lua script** to avoid race conditions. Rules like *free 100/hr, premium 1000/hr* come from a config service cached in memory. Over the limit, we return **429 with `Retry-After` and `X-RateLimit-*` headers**. If Redis is down we usually **fail open**, except on sensitive endpoints like login."

### Self-check questions

1. Why is a fixed window counter not enough? *(Hint: 10:00:50 → 10:01:10.)*
2. In a token bucket, which parameter controls bursts, and which controls the average?
3. Why not keep counters in each server's memory?
4. Two servers read `count = 3` at the same time. What goes wrong, and how does Redis Lua fix it?
5. Redis goes down. Should `/search` fail open or closed? What about `/login`?
