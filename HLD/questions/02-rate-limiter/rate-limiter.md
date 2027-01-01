 # Q2. Design a Distributed Rate Limiter

> **In one line:** limit how many requests each client can make in a time window (e.g. 100/minute), at **1 M requests/second**, adding **under 10 ms** per request. The interesting parts are **where it lives**, **which algorithm**, **shared state in Redis without race conditions**, and **sharding + failure handling**.

📺 Source: [Hello Interview: Design a Distributed Rate Limiter](https://www.youtube.com/watch?v=MIJFyUPG4Z4) (Evan King). Asked often at Microsoft and, recently, OpenAI. Concept background: [rate limiting topic note](../../03-rate-limiting/rate-limiter.md).

> ✍️ **Try it yourself first.** Set a 45-minute timer and design it on paper. Then compare. What you missed is what you need to study.

---

## Table of contents

1. [Explain it simply](#1-explain-it-simply)
2. [Requirements](#2-requirements)
3. [Core entities and system interface](#3-core-entities-and-system-interface)
4. [High-level design: where does it live?](#4-high-level-design-where-does-it-live)
5. [High-level design: identifying clients](#5-high-level-design-identifying-clients)
6. [High-level design: the algorithm](#6-high-level-design-the-algorithm)
7. [High-level design: shared state in Redis](#7-high-level-design-shared-state-in-redis)
8. [High-level design: responding to the client](#8-high-level-design-responding-to-the-client)
9. [Deep dive 1: scaling to 1 M requests/second](#9-deep-dive-1-scaling-to-1-m-requestssecond)
10. [Deep dive 2: availability and fault tolerance](#10-deep-dive-2-availability-and-fault-tolerance)
11. [Deep dive 3: latency under 10 ms](#11-deep-dive-3-latency-under-10-ms)
12. [Deep dive 4: changing rules dynamically](#12-deep-dive-4-changing-rules-dynamically)
13. [Final design](#13-final-design)
14. [Code: a tested simulation](#14-code-a-tested-simulation)
15. [Corrections to the source](#15-corrections-to-the-source)
16. [Follow-up questions interviewers ask](#16-follow-up-questions-interviewers-ask)
17. [From the frontend's point of view](#17-from-the-frontends-point-of-view)
18. [What's expected at each level](#18-whats-expected-at-each-level)
19. [Common mistakes](#19-common-mistakes)
20. [Concepts used (links to the topic notes)](#20-concepts-used-links-to-the-topic-notes)
21. [Cheat sheet / revision](#21-cheat-sheet--revision)

---

## 1. Explain it simply

> 🕺 **A bouncer at a club door.** The bouncer:
>
> - recognises each guest (**identify the client**),
> - knows the house rules, like "max 3 drinks an hour" (**configurable rules**),
> - turns people away **at the door**, before they cause trouble inside (**limit at the edge**),
> - and tells them **when to come back** (**429 + Retry-After**).
>
> A big club has **several doors**, so the bouncers must share one guest list (**Redis**). Otherwise a guest just tries another door.

---

## 2. Requirements

### Functional

1. **Identify** clients by user ID, IP address or API key.
2. **Limit** requests based on **configurable rules** (e.g. 100 requests/minute per user, possibly per endpoint).
3. **Return clear errors**: status code `429` plus headers saying the limit, what's left and when to retry.

### Ask about scale first

"What am I rate limiting? A user-facing app, a developer API, or calls between internal services?"

**Answer in this question:** a social media app with **100 M DAU** and **1 M requests/second**, rate-limited on the **server side**. A client-side limiter can be bypassed, so it's never the real protection.

### Non-functional

| Quality | Requirement in context |
|---|---|
| **Availability > consistency** | The limiter must keep working even if some gateways briefly use old rules or slightly stale counts |
| **Low latency** | Rate-limit checks add **< 10 ms** to each request |
| **Scalability** | **1 M requests/second** |

> 💡 **Quantify and qualify.** "Low latency" is weak. "Rate-limit checks add under 10 ms, because every user request pays this cost" is strong. And everything you write here, you must address later in the design.

### On the whiteboard

```text
Functional                                  Non-functional
- identify clients (user id / IP / API key) - availability > consistency
- limit by configurable rules               - checks add < 10 ms
- return 429 + helpful headers              - scale: 1M req/s (100M DAU)
```

---

## 3. Core entities and system interface

**Entities:** **Request** (incoming), **Client** (who: user ID / IP / API key), **Rule** (e.g. 100/min per user on `/posts`).

No user calls the rate limiter directly; the gateway does. So instead of a REST API, define a **system interface** (a function or internal RPC):

```text
isRequestAllowed(clientId, ruleId) → { passes: boolean, remaining: number, resetTime: timestamp }
```

---

## 4. High-level design: where does it live?

![Placement options](images/01-placement.svg)

| Option | Pros | Cons |
|---|---|---|
| **① In each service's memory** | Fastest, full business context | **No global view**: alice's requests are split across servers, so each copy sees only part of them |
| **② Separate limiter service** | Global view | An **extra network hop** on every request, and bad traffic already reached a service |
| **③ At the edge: API gateway / load balancer** ✅ | Rejects bad traffic **before it gets in**, and services stay simple | Only sees what's **in the HTTP request** |

**Fixing ③'s downside:** the edge only sees the IP, URL, headers and auth token. Put the context you need (user ID, plan = premium) **in the JWT**, so the gateway can apply "premium users get 10×" without calling a database.

---

## 5. High-level design: identifying clients

| Identifier | Good for | Watch out for |
|---|---|---|
| **User ID** (from JWT) | Logged-in users | Not available for anonymous traffic |
| **IP address** | Anonymous traffic, login pages | Many users share one IP (offices, mobile carriers), and attackers rotate IPs |
| **API key** | Developer APIs | Keys leak or get shared |

**The strongest answer is to layer them.** For example: an anonymous IP gets 100/min, a logged-in user 1,000/min, premium 10,000/min, plus a global cap per endpoint. A request must pass **every** rule that applies to it.

---

## 6. High-level design: the algorithm

![Algorithms](images/03-algorithms.svg)

| Algorithm | State per client | Accuracy | Main problem |
|---|---|---|---|
| **Fixed window counter** | 1 counter | Rough | **Boundary burst**: 100 at 12:01:59 + 100 at 12:02:00 = 200 in 2 s. Also starvation |
| **Sliding window log** | Every timestamp | Exact | **Memory**: one entry per request |
| **Sliding window counter** | 2 counters | Approximate | Assumes the previous window was evenly spread |
| **Token bucket** ✅ | 2 numbers (tokens, last refill) | Good | Choosing capacity and refill rate |

**Sliding window counter example:**

- The previous minute had 8 requests. We're 70% into the current minute, which has 6 so far.
- Estimate = 6 + 8 × 0.3 = **8.4**.
- With a limit of 10, allow the request.

**Token bucket, chosen:**

- Each client has a bucket holding up to **capacity** tokens. The capacity is the **burst** allowed.
- Tokens are added at a steady **refill rate**. The rate is the **sustained limit**.
- Each request takes one token. An empty bucket means reject.
- Example: capacity 100, refill 10/min → a client can fire 100 requests at once, then gets 10 per minute.

> In an HLD interview you don't need to code the algorithm. You need to **name the options, compare them and justify your choice.** The [topic note](../../03-rate-limiting/rate-limiter.md) covers each one in depth.

---

## 7. High-level design: shared state in Redis

![High-level design](images/02-high-level.svg)

There are **many gateway instances**, so bucket state can't live in gateway memory: that's option ①'s problem again. Put it in **Redis**, which is in-memory, fast and shared:

```text
bucket:{alice} → { tokens: 4, last: 1735560001000 }
```

**Per request:**

1. Read tokens and last refill: `HMGET bucket:{alice} tokens last`.
2. Refill: `tokens = min(capacity, tokens + elapsed × rate)`.
3. Allow if `tokens ≥ 1`, and take one.
4. Write back: `HSET bucket:{alice} tokens … last now`.

### The race condition

![Race condition](images/04-race-condition.svg)

If steps 1–4 are **separate commands**, two gateways can both read `tokens = 1`, both allow, and both write `0`. That's two requests on one token.

**Fix: run the whole thing as one Lua script.** Redis executes a script **start to finish with nothing in between**, because it runs one command or script at a time. That makes it atomic, and it's also one network round trip instead of two.

> 📊 **Tested** (see [§14](#14-code-a-tested-simulation)): 20 simultaneous requests against a limit of 5 → the separate-commands version allowed **all 20**. The atomic version allowed **exactly 5**.

Add `EXPIRE` on the key so idle clients' buckets disappear and memory doesn't grow forever. The full Lua script is in the [topic note](../../03-rate-limiting/rate-limiter.md#11-race-conditions-and-atomic-lua-scripts).

---

## 8. High-level design: responding to the client

**Fail fast:** over the limit → **reject immediately**. Don't queue. For interactive requests, queuing just makes users wait, retry and pile up a backlog. Queues make sense only for batch or background work that can wait.

```http
HTTP/1.1 429 Too Many Requests
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1735560060
Retry-After: 30
```

**Know `429` by heart.** For the headers, it's enough to say "429 plus headers telling the client its limit, what's remaining, and when to retry".

---

## 9. Deep dive 1: scaling to 1 M requests/second

![Sharding](images/05-sharding.svg)

- **One Redis node** handles roughly **100 K simple operations/second**, depending on hardware. Each check is about two operations' worth (a read and a write), so that's **~50 K checks/s** per node.
- **1 M ÷ 50 K = 20 shards**, plus headroom, so **~25–30**.
- **Shard by client ID**, so each client's bucket lives on exactly one node and no cross-node coordination is needed.
- **Redis Cluster** does the sharding: keys map to **16,384 hash slots** (`CRC16(key) mod 16384`), and the slots are spread across the nodes. Adding a node moves only some slots, which is the same idea as [consistent hashing](../../04-consistent-hashing/consistent-hashing.md).
- **Hash tags:** only the `{…}` part of a key is hashed, so `bucket:{alice}` and `rules:{alice}` land in the same slot. This matters because **a Lua script can only touch keys in one slot**.

**Gateways scale too:** they're stateless, so autoscale them behind the load balancer.

---

## 10. Deep dive 2: availability and fault tolerance

![Failure handling](images/06-failure.svg)

### Preventing outages

**Replicas.** Each Redis shard has 1–2 replicas, and Redis Cluster **promotes a replica automatically** when a primary dies. Replication is **asynchronous**, so a few recent counts can be lost on failover. Alice might get one extra request. That's the availability-over-consistency trade-off we chose.

### If it fails anyway: open, closed, or fallback?

| Mode | Behaviour | When |
|---|---|---|
| **Fail open** | Allow everything | Many public APIs: a limiter outage shouldn't take the whole site down. Envoy's global rate limit filter, for example, allows requests by default when the limit service fails |
| **Fail closed** | Reject everything | Hello Interview's pick for this design (protect the backend). Definitely right for **login, OTP and payments**, where abuse costs more than downtime |
| **Local fallback** ✅ | Each gateway switches to an **in-memory** fixed-window counter | The best of both: approximate protection, and the site stays up |

> 🗣️ There's no single right answer. **Name the trade-off and tie it to the endpoint:** fail open (with local fallback) for `/feed`, fail closed for `/login`.

---

## 11. Deep dive 3: latency under 10 ms

| Technique | Why |
|---|---|
| **Connection pooling** | Reuse open TCP connections to Redis instead of a new handshake (and TLS) per check. Most Redis clients pool automatically; tune the pool size to your traffic |
| **One Lua call per check** | One round trip instead of two (and it fixes the race) |
| **Co-locate Redis with the gateways** | Same region, ideally same data centre. A Tokyo gateway talks to a Tokyo Redis |
| **Rules in gateway memory** | No lookup for the rules themselves (see the next section) |

**Budget:** the Lua script runs in well under 1 ms inside Redis, and a same-region round trip over a pooled connection is around 1 ms. That's far below 10 ms.

---

## 12. Deep dive 4: changing rules dynamically

![Dynamic rules](images/07-dynamic-rules.svg)

| Approach | Problem |
|---|---|
| Hard-code rules and redeploy | Slow, risky |
| **Poll a DB** every N seconds | Stale for up to N s. Polling wastes CPU and loads the DB |
| **Read rules from Redis on every check** | Extra work on every request, for data that rarely changes |
| **Push: etcd / ZooKeeper** ✅ | Gateways load rules at startup, **keep them in memory**, and **watch** for changes over a persistent connection. Changes are pushed within moments, with zero added latency per request |

etcd is the more common choice today (Kubernetes uses it). ZooKeeper is older but works the same way. Gateways briefly using old rules while a change spreads is fine: availability over consistency.

---

## 13. Final design

![Final design](images/08-final-design.svg)

**Request path:**

1. Client → regional **API gateway**.
2. **Identify** the client (user ID from the JWT, IP, API key) and pick the rules held in memory.
3. Call `EVALSHA` on the token-bucket Lua script against the **Redis Cluster shard** that owns that client, over a pooled connection.
4. Allowed → route to the service. Rejected → **429** with `Retry-After` and the `X-RateLimit-*` headers.

**Supporting parts:**

- **etcd/ZooKeeper** pushes rule changes to the gateways.
- **Replicas** handle node failure.
- A **local fallback counter** covers a Redis outage.

---

## 14. Code: a tested simulation

The full file is [rate-limiter.mjs](rate-limiter.mjs). Run it with `node rate-limiter.mjs`.

- No real Redis is needed: a fake Redis makes every command a real async round trip, so races can actually happen.
- Its `eval` runs a synchronous function, which can't be interrupted, just like a Lua script.

```js
// ❌ read → decide → write as separate commands
const [tokensRaw, lastRaw] = await redis.hmget(key, 'tokens', 'last');
let tokens = refill(/* … */);
const allowed = tokens >= 1;
if (allowed) tokens -= 1;
await redis.hset(key, { tokens, last: t });   // another gateway may have written in between!

// ✅ one atomic script (what Lua does in real Redis)
function tokenBucketScript(data, key, capacity, ratePerSec, t) {
  const h = data.get(key) ?? {};
  let tokens = refill(h.tokens ?? null, h.last ?? t, capacity, ratePerSec, t);
  const allowed = tokens >= 1;
  if (allowed) tokens -= 1;
  data.set(key, { tokens, last: t });
  const retryAfterSec = allowed ? 0 : Math.ceil((1 - tokens) / ratePerSec);
  return { allowed, remaining: Math.floor(tokens), retryAfterSec };
}
```

> 📊 **Test results** (rule: capacity 5, refill 1 token/second):
>
> | Check | Result |
> |---|---|
> | 20 simultaneous requests, separate commands | **20 allowed** (limit is 5!) |
> | 20 simultaneous requests, atomic script | **5 allowed** |
> | The 20th response | `429`, `X-RateLimit-Remaining: 0`, `Retry-After: 1` |
> | 3 seconds later | 3 more allowed (refill works) |
> | Bob | Separate bucket, allowed, 4 remaining |
> | Sliding window estimate (prev 8, curr 6, 70%) | **8.4** |
> | `CRC16("foo") mod 16384` | **12182**, matching Redis's documented `CLUSTER KEYSLOT foo` |
> | `bucket:{alice}` and `alice` | Same slot (hash tags work) |

---

## 15. Corrections to the source

| Claim in the video | Correction |
|---|---|
| Redis Cluster has "something like 60,000 hash slots" | **16,384** hash slots |
| A refill rate of "60 a minute… adds one new token every minute" | 60/minute = **one token per second** (1/minute would be a rate of 1/min) |
| Sliding window example "previous window from 1 minute to 1 minute 1 second" | A slip: it means the **previous full minute** |
| "Move the **gateway** over here to the edge" | It means moving the **rate limiter** into the gateway |
| TCP handshake "20 to 50 ms" | A handshake costs **one round trip**: under 1 ms inside a data centre, tens of ms only across regions. Pooling still matters (TLS adds more round trips), and co-location matters more |
| "Typically you're going to fail close" | A valid choice, but many production gateways **fail open** by default (e.g. Envoy). The real answer depends on the endpoint, and local fallback is better than either |

---

## 16. Follow-up questions interviewers ask

| Question | Good answer |
|---|---|
| **Hot key:** one client sends a huge volume to one shard | It's one key, so its bucket stays on one node. Pre-filter at the edge (CDN/WAF blocks obvious abuse), add a local per-gateway counter in front of Redis, or block the client outright |
| **Multi-region:** limits across regions? | Usually **per-region limits** (limit ÷ regions), or async sync of counts between regions. Exact global limits would need cross-region calls on every request, which is too slow |
| **Different limits per endpoint?** | Rule key = `(client, endpoint)`, with several buckets checked in **one** Lua call (keep them in one slot with hash tags) |
| **DDoS?** | A rate limiter is not DDoS protection. Volumetric attacks are absorbed at the network edge (CDN, Cloudflare/Shield, Anycast). The rate limiter handles **application-level** abuse (see [CDN](../../01-cdn/cdn.md)) |
| **How do clients behave when limited?** | Respect `Retry-After`, and retry with **exponential backoff + jitter** (see [circuit breakers and retries](../../08-circuit-breaker-retries/circuit-breaker-and-retries.md)) |
| **Queue instead of reject?** | Only for async or batch work. Interactive requests fail fast |
| **Memory for 100 M clients?** | ~100 M buckets × ~100 B ≈ **10 GB** across the cluster. Easy, and `EXPIRE` removes idle ones |

---

## 17. From the frontend's point of view

- **Handle 429 gracefully:** read `Retry-After`, show "You're doing that too fast, try again in 30 s", and disable the button until then.
- **Don't retry 429 immediately.** Use backoff + jitter. React Query's default retry ignores `Retry-After`, so write a custom `retry` / `retryDelay` for 429.
- **Debounce search-as-you-type** (e.g. 300 ms) and **cancel stale requests** (`AbortController`). Most "rate limit exceeded" errors in a UI come from the client spamming requests.
- **Batch analytics events** instead of one request per click.
- A client-side limiter is a courtesy to save requests, **never** the real protection.
- To read `X-RateLimit-*` or `Retry-After` from JavaScript in a cross-origin call, the server must list them in **`Access-Control-Expose-Headers`**.

---

## 18. What's expected at each level

| Level | Expectations |
|---|---|
| **Mid-level** (~80% breadth, 20% depth) | Knows the algorithms, picks one and justifies it. Places the limiter at the edge. Proposes shared state (Redis). Works through the single-node limit and failure questions **with the interviewer's prompting** |
| **Senior** | **Proactive:** shows the math for why one Redis node isn't enough, how many shards, and what to shard on. Raises fault tolerance, fail open vs closed, and replication trade-offs unprompted |
| **Staff+** | (Asked less often at this level.) Leads all of the above, spots the **race condition** and explains **Lua atomicity**, and adds real operational depth: connection pool sizing, Redis Cluster behaviour, multi-region |

---

## 19. Common mistakes

| Mistake | Better |
|---|---|
| Asking "client-side or server-side?" as if it's open | It's server-side. A client limiter can be bypassed |
| Counters in each server's memory | Shared state (Redis), or the limit is per server rather than per client |
| Separate read and write calls to Redis | One atomic Lua script |
| "Low latency" with no number or context | "Checks add < 10 ms" |
| Listing every algorithm in detail and never choosing | Compare briefly, then **pick** (token bucket) and say why |
| One Redis node at 1 M req/s | ~100 K ops/s per node → shard by client ID (Redis Cluster) |
| No plan for Redis failure | Replicas + fail open/closed/local fallback, per endpoint |
| Polling a DB for rules on every request | Rules in memory, pushed via etcd/ZooKeeper |
| Returning `500` or `403` when limited | `429` + `Retry-After` |
| Queuing interactive requests | Fail fast |

---

## 20. Concepts used (links to the topic notes)

| Concept | Where it shows up | Note |
|---|---|---|
| Rate limiting algorithms, Lua | The core of the design | [03](../../03-rate-limiting/rate-limiter.md) |
| Consistent hashing | Sharding Redis by client ID | [04](../../04-consistent-hashing/consistent-hashing.md) |
| Eventual consistency / CAP | Async replicas, rule propagation | [06](../../06-eventual-consistency/eventual-consistency.md) |
| Retries, backoff, fail-safe defaults | Client behaviour, fail open vs closed | [08](../../08-circuit-breaker-retries/circuit-breaker-and-retries.md) |
| Capacity estimation | 1 M ÷ 50 K = 20 shards, 10 GB memory | [10](../../10-capacity-estimation/capacity-estimation.md) |
| CDN / edge | DDoS is handled before the limiter | [01](../../01-cdn/cdn.md) |
| Q1 URL shortener | Same race lesson: atomic operations, not check-then-write | [Q1](../01-url-shortener/url-shortener.md) |

---

## 21. Cheat sheet / revision

```text
FR          identify (user id / IP / API key) · limit by configurable rules · 429 + headers
NFR         availability > consistency · checks < 10 ms · 1M req/s (100M DAU)
INTERFACE   isRequestAllowed(clientId, ruleId) → {passes, remaining, resetTime}
PLACEMENT   in service ✕ (no global view) · separate service (extra hop) · EDGE/gateway ✓ (context via JWT)
IDENTITY    layered rules: IP (anon) < user < premium, + per-endpoint caps
ALGORITHMS  fixed window (boundary burst) · sliding log (memory) · sliding counter (approx, 2 ints)
            token bucket ✓: capacity = burst, refill rate = sustained, state = tokens + last_refill
STATE       Redis, shared by all gateways · ONE Lua script = atomic read-refill-take-write · EXPIRE idle keys
RESPONSE    fail fast (don't queue) · 429 · X-RateLimit-Limit/Remaining/Reset · Retry-After
SCALE       ~100K ops/s per node, ~2 ops per check → ~50K checks/s → 20+ shards by client ID
            Redis Cluster: 16,384 hash slots, CRC16(key) mod 16384, {hash tags} keep keys together
AVAILABLE   1–2 async replicas, auto failover · fail open (most APIs) / closed (login) / LOCAL FALLBACK ✓
LATENCY     pooled connections · 1 round trip · Redis co-located with gateway · rules in memory
RULES       push via etcd / ZooKeeper (watch), cached in gateway memory, not polling
```

### The 45-minute plan

| Minutes | Step |
|---|---|
| 0–6 | Requirements + scale question (1 M req/s, < 10 ms) |
| 6–9 | Entities + system interface |
| 9–14 | Placement (3 options → edge) + client identification |
| 14–20 | Algorithms (compare 4 → token bucket) |
| 20–26 | Redis state + race condition + Lua + 429 response |
| 26–33 | Scale: shard math, Redis Cluster |
| 33–40 | Availability: replicas, fail open/closed/fallback; latency |
| 40–45 | Dynamic rules (etcd push) + one follow-up |

### Self-check questions

1. What are the 3 functional and 3 non-functional requirements?
2. Compare the 3 placements. Why the gateway, and how do you still apply "premium = 10×"?
3. Why layer user ID, IP and API key instead of picking one?
4. Explain the fixed window boundary problem with numbers.
5. Token bucket: what do capacity and refill rate each control? What state is stored?
6. Show the race condition with two gateways. Why does a Lua script fix it?
7. What status code and headers do you return? Why not queue?
8. How many Redis shards for 1 M req/s, and what's the shard key?
9. How many hash slots does Redis Cluster have, and what are hash tags for?
10. A Redis shard dies. What happens to `/feed` and to `/login`?
11. How do rule changes reach all gateways without adding latency?
