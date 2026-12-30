 # Q1. Design a URL Shortener (Bitly)

> **In one line:** turn a long URL into a short code like `short.ly/100abc` that **redirects** to the original. The interesting parts are **generating unique short codes**, making **redirects fast**, and **scaling reads**, which are ~1,000× more common than writes.

📚 Source: Hello Interview's [Bitly written breakdown](https://www.hellointerview.com/learn/system-design/problem-breakdowns/bitly) and its video walkthrough (Evan King). Difficulty: **easy**. Pattern: **scaling reads**. Asked at Amazon, Microsoft and many more.

> ✍️ **Try it yourself first.** Set a 45-minute timer and design it on paper using the [framework](#2-the-interview-framework) before reading further. Then compare. What you missed is what you need to study.

---

## Table of contents

1. [Explain it simply](#1-explain-it-simply)
2. [The interview framework](#2-the-interview-framework)
3. [Requirements](#3-requirements)
4. [Core entities](#4-core-entities)
5. [API](#5-api)
6. [High-level design](#6-high-level-design)
7. [301 vs 302 redirect](#7-301-vs-302-redirect)
8. [Deep dive 1: unique short codes](#8-deep-dive-1-unique-short-codes)
9. [Deep dive 2: fast redirects](#9-deep-dive-2-fast-redirects)
10. [Deep dive 3: scaling to 100M DAU and 1B URLs](#10-deep-dive-3-scaling-to-100m-dau-and-1b-urls)
11. [Deep dive 4: high availability](#11-deep-dive-4-high-availability)
12. [Final design](#12-final-design)
13. [Code: a tested mini version](#13-code-a-tested-mini-version)
14. [Corrections to the sources](#14-corrections-to-the-sources)
15. [Follow-up questions interviewers ask](#15-follow-up-questions-interviewers-ask)
16. [From the frontend's point of view](#16-from-the-frontends-point-of-view)
17. [What's expected at each level](#17-whats-expected-at-each-level)
18. [Common mistakes](#18-common-mistakes)
19. [Concepts used (links to the topic notes)](#19-concepts-used-links-to-the-topic-notes)
20. [Cheat sheet / revision](#20-cheat-sheet--revision)

---

## 1. Explain it simply

> 🧥 **A coat check.** You hand over a big coat (the long URL) and get a small numbered token (the short code). Anyone with the token can get the coat back.
>
> - The tokens must be **unique**: two coats with token #42 is a disaster.
> - Handing coats back must be **fast**, because far more people collect coats than drop them off.
> - When the coat room gets busy, you add **more attendants**, and they must not hand out the same token number.
>
> That's the whole problem: **unique tokens, fast lookups, and scaling.**

---

## 2. The interview framework

![Framework](images/01-framework.svg)

| Step | What you do | URL shortener version |
|---|---|---|
| **1. Requirements** | Top 2–3 features + the system's key qualities | Shorten, redirect · unique, fast, available, scalable |
| **2. Core entities** | List the nouns (future tables), no columns yet | Original URL, Short URL, User |
| **3. API** | Usually one endpoint per functional requirement | `POST /urls`, `GET /{code}` |
| **4. High-level design** | Simple boxes that satisfy the **functional** requirements | Client → server → database |
| **5. Deep dives** | Evolve the design to meet each **non-functional** requirement | Code generation, cache, scaling, availability |

> 💡 **Two habits from the video worth copying:**
>
> 1. **Black-box the hard part** ("a magic function generates the short code") until the basic design is finished. Candidates who dive deep too early run out of time before covering all the features.
> 2. **Don't do the math up front just to do it.** Do it when the answer changes a decision. E.g. "500 GB → one database is enough".

---

## 3. Requirements

### Functional ("users should be able to…")

1. Create a **short URL** from a long URL.
   - Optionally with a **custom alias** (`short.ly/evan`).
   - Optionally with an **expiration time**.
2. Be **redirected** to the original URL when they visit the short URL.

**Out of scope:** user accounts and auth, click analytics. Mention them, and agree with the interviewer to leave them out.

### Non-functional ("the system should be…")

| Quality | Requirement in context |
|---|---|
| **Uniqueness** | Each short code maps to exactly **one** long URL |
| **Latency** | Redirects are fast: **< 100 ms** (written version) / ~200 ms (video). Both mean "feels instant" |
| **Availability** | 99.99%, **availability > consistency** |
| **Scale** | **100 M DAU**, **1 B** total short URLs |

**Why availability over consistency (CAP):** ask yourself, "does every read need the very latest write, or else something breaks?" For a ticket booking or bank, yes. Here, no: after a link is created it takes seconds to minutes to share, so a brief delay before it works everywhere is harmless (see [eventual consistency](../../06-eventual-consistency/eventual-consistency.md)).

**Key insight to state early:** reads ≫ writes, roughly **1,000 clicks per link created**. This shapes the whole design: caching, a read/write split, and scaling reads.

### On the whiteboard

```text
Functional                              Non-functional
- create short url from long url        - unique short codes
  - optional custom alias               - low-latency redirects (<100 ms)
  - optional expiration                 - availability >> consistency (99.99%)
- redirect short url → original url     - scale: 1B urls, 100M DAU
                                        - reads ≫ writes (~1000:1)
```

### Numbers, if you need them (see [capacity estimation](../../10-capacity-estimation/capacity-estimation.md))

| Quantity | Math | Result |
|---|---|---|
| Redirects (avg) | 100 M DAU × 1 click ÷ 10⁵ s | ~**1,000/s** |
| Redirects (peak) | × 10 to 100 | **10 K – 100 K/s** |
| New links | ~100 K/day ÷ 10⁵ s | ~**1/s** (tiny) |
| Storage | 1 B rows × 500 B | ~**500 GB** (fits on one machine) |
| Code length | 62⁶ ≈ 56.8 B > 1 B | **6 base62 chars** |

---

## 4. Core entities

- **Original URL:** the long URL.
- **Short URL:** the code + domain.
- **User:** who created it.

Keep this as a simple list and tell the interviewer you'll fill in the columns during the high-level design. Here it's so simple that original and short URL become **one `urls` table**.

---

## 5. API

```http
POST /urls
{
  "long_url": "https://www.example.com/some/very/long/url",
  "custom_alias": "evan",            // optional
  "expiration_date": "2027-01-31"    // optional
}
→ 201 { "short_url": "https://short.ly/100abc" }

GET /{short_code}
→ 302 Found, Location: https://www.example.com/some/very/long/url
→ 404 if unknown · 410 Gone if expired
```

- Use the right verbs: **POST** creates, **GET** reads, **PUT/PATCH** updates, **DELETE** deletes. Use **plural nouns** for paths (`/urls`).
- The redirect endpoint lives at the **root of our own domain** (`short.ly/{code}`). That's why every click reaches our server.

---

## 6. High-level design

![High-level design](images/02-high-level.svg)

**Data model:**

```text
urls
  short_code   PK          ← unique + indexed automatically
  long_url
  created_at
  expires_at   nullable
  created_by   → users.id

users  (id, email, …)       ← don't spend interview time here
```

### Flow 1: create a short URL

1. Client sends `POST /urls`.
2. Server **validates** the URL format.
3. Server **generates a short code** (black box for now). If a **custom alias** was given, that becomes the code, provided it doesn't already exist.
4. **Insert** the row and return the short URL.

**Deduplication?** Should the same long URL return the same code? Usually **no**: different users want their own expiry, analytics or alias. Deduplication saves storage but loses those features. It's a trade-off worth mentioning.

### Flow 2: redirect

1. Browser sends `GET /100abc` to our server.
2. Server looks up `100abc` by primary key.
3. Not found → **404**. Expired (`now > expires_at`) → **410 Gone**.
4. Otherwise → **302** with `Location: <long_url>`. The browser follows it automatically.

**Expiry cleanup:** a periodic background job deletes (or archives) expired rows, and **cache TTLs must be ≤ the link's expiry** so the cache can't keep serving dead links.

---

## 7. 301 vs 302 redirect

![301 vs 302](images/03-301-vs-302.svg)

| | **301 Moved Permanently** | **302 Found** ✅ |
|---|---|---|
| Browser caches the redirect? | Yes (often indefinitely) | No, unless you send cache headers |
| Repeat clicks reach your server? | ❌ No | ✅ Yes |
| Analytics / monitoring | Lost | Possible |
| Change, expire or delete a link | Doesn't reach browsers that cached it | Works immediately |
| Server load | Lower | Higher, so cache and scale |

**Choose 302.**

- Even without analytics as a feature, seeing every click is how you **notice when something breaks** (traffic suddenly drops off a cliff).
- It also keeps **expiry and takedowns** working.
- 301 only wins when server cost matters more than control.

---

## 8. Deep dive 1: unique short codes

The black box: we need a code that is **unique**, **short** (5–7 chars) and **fast** to generate.

![Short code options](images/04-short-code-options.svg)

### Option 1: prefix of the long URL ❌

Every `twitter.com/...` URL gets the same code. One code maps to many URLs, so this is broken.

### Option 2: random number + base62 ✅ (with a check)

- Pick a random number in [0, 62⁶) and **base62-encode** it.
- **Birthday paradox:** among just 23 people, there's a >50% chance two share a birthday. Similarly, 1 B random codes in 56.8 B slots give about **8.8 million collisions**.
- Fix: rely on the **UNIQUE / primary key** constraint (insert, and on conflict generate a new code and retry), or check first. That's one extra step per write, which is fine since writes are ~1/s.

### Option 3: hash the long URL ✅ (with a check)

- `md5` / `murmur` / `sha256` → base62 → first 6 chars.
- A good hash output **looks random**, so collisions are **exactly the same** as option 2, and you still need the check.
- Side effect: the same URL always gets the same code (deduplication), unless you add a salt per user.

### Option 4: counter + base62 ✅ (chosen)

- Codes are 1, 2, 3, … encoded in base62. They are **never duplicated**, so **no collision check** is needed.
- 6 chars give 56.8 B codes.

![Base62](images/05-base62.svg)

**Downsides and fixes:**

| Problem | Fix |
|---|---|
| **Predictable.** Anyone can count through codes to scrape all URLs, or estimate your volume | **Bijective (one-to-one) encoding** such as [Sqids](https://sqids.org), or a shuffle/XOR with a secret, so codes look random but stay unique. Rate-limit lookups. Warn users not to shorten private URLs |
| Codes start short (`"1"`, `"2"`) | **Start the counter at 62⁵** (916,132,832), so every code is exactly 6 chars |
| One counter shared by many servers | A **global counter** in Redis (see [deep dive 3](#10-deep-dive-3-scaling-to-100m-dau-and-1b-urls)) |
| Custom aliases could clash with future generated codes | **Separate namespaces.** E.g. generated codes never contain `-`, and aliases always start with it, or aliases live in their own table |

> 🗣️ Options 2, 3 and 4 are **all passing answers**. What interviewers want is the trade-off: **random/hash → collision checks** vs **counter → coordination and predictability**.

### Custom alias race

Two people asking for `/evan` at the same moment must not both succeed. Don't use "SELECT, then INSERT" (both see it's free). Just **INSERT and let the primary key reject the second**, then return **409**. It's the same race-condition lesson as in [rate limiting](../../03-rate-limiting/rate-limiter.md) and [idempotency](../../09-idempotency/idempotency.md).

---

## 9. Deep dive 2: fast redirects

![Read path with cache](images/06-read-path-cache.svg)

1. **Index.** Without one, finding a code means scanning 1 B rows. The **primary key creates a B-tree index**, so a lookup touches only a few pages (O(log n)). A separate hash index (O(1)) is possible, but modern B-trees are already very fast at exact-match lookups (see [database indexing](../../07-database-indexing/database-indexing.md)).
2. **Cache (Redis/Memcached), read-through + LRU.**
   - **Key** = `short_code`, **value** = `long_url`.
   - **Read-through:** check the cache first. On a miss, read the DB and fill the cache.
   - **LRU (least recently used) eviction:** links are hot for a while, then go cold, so keep the hot ones.
   - Set **TTL ≤ expires_at**.
3. **CDN / edge cache (optional).** Serve redirects from servers near the user (e.g. a user in India doesn't wait on a server in California). Same trade-off as 301: the origin no longer sees clicks, unless the edge logs them (see [CDN](../../01-cdn/cdn.md)).

**Negative caching (my addition):** bots hammering random codes cause cache misses that all hit the DB. Cache "not found" briefly (e.g. 60 s), and rate-limit per IP.

---

## 10. Deep dive 3: scaling to 100M DAU and 1B URLs

Work **left to right** through the design and ask "does this need to scale?"

### Servers

- Peak redirects: **10 K–100 K/s**. One modest instance handles on the order of a thousand requests per second (very workload-dependent), so we need **many**.
- **Vertical scaling** (a bigger box) has limits and costs more. **Horizontal scaling** (more boxes behind a load balancer) is the default.
- **Split read and write services:** redirects are ~1,000× more frequent than creates, so scale them **independently**, with an **API gateway** routing by endpoint.
  - Honest trade-off: it's two services to maintain for very little code. Keeping one service is also a valid answer.
- In practice: **autoscaling groups** (e.g. add an instance above 75% CPU, remove one below 20%) behind a load balancer.

### The counter problem

With several write instances, an in-memory counter on each would hand out **the same numbers**. Move it to a **global counter**: Redis `INCR`. It's **atomic**, because Redis runs commands one at a time, and it's very fast because it's in memory.

**Counter batching:** each instance reserves **1,000 ids at once** (`INCRBY counter 1000`) and uses them locally. That's one network call per 1,000 links. If an instance crashes, its unused ids are skipped, which is fine: we need **unique**, not **gap-free**.

![Counter batching](images/08-counter-batching.svg)

**Multi-region:** give each region its **own id range** (region A: 0–1 B, region B: 1–2 B…), so writes never need cross-region coordination.

### Database

- **Size:** short code ~8 B + long URL ~100 B + timestamps ~16 B + alias ~100 B ≈ 200–250 B, round up to **500 B**. **1 B × 500 B = 500 GB**, which fits on **one** modern SSD.
- **Write rate:** ~1/s. Any database works: **Postgres**, MySQL or DynamoDB. Pick what you know (Postgres if unsure).
- **Read rate:** mostly absorbed by the cache.
- **If it ever outgrows one node:** shard by `short_code`. Use **consistent hashing** rather than `hash % N`, so adding a shard doesn't move most of the data (see [consistent hashing](../../04-consistent-hashing/consistent-hashing.md)).

---

## 11. Deep dive 4: high availability

| Component | If it dies… | Protection |
|---|---|---|
| Read/write services | Others take over | Multiple instances, health checks, autoscaling |
| **Redis cache** | Slower (misses go to the DB) but **still works** | Replica optional. Watch the DB load during warm-up |
| **Global counter** | **No new links** can be created | Redis Sentinel/Cluster failover, AOF persistence, or a DB sequence instead |
| **Database** | Everything stops | **Replica** (promote on failure) + **periodic snapshots to S3** |

> ⚠️ **The failover trap (my addition, not in the sources).** Redis replication is **asynchronous**. If the primary hands out ids up to 5,000 and dies before the replica catches up (replica at 4,000), the promoted replica hands out 4,000–4,999 **again**. That's **duplicate codes**, not just "a few lost values".
>
> **Defences:**
> - The **UNIQUE constraint** on `short_code` rejects duplicates. On conflict, grab a fresh batch and retry.
> - **Jump the counter ahead** (e.g. +1 M) after any failover.

---

## 12. Final design

![Final design](images/07-final-design.svg)

**Write path:**

1. Client → API gateway (rate-limited) → write service.
2. Validate the URL.
3. Take the next id from the local batch (refilled from Redis `INCRBY 1000`).
4. Base62 (optionally shuffled) → `INSERT` (the PK guards uniqueness).
5. Return `201`.

**Read path:**

1. Client → API gateway → read service.
2. Redis cache → on a miss, Postgres by PK → fill the cache.
3. Expired → `410`, missing → `404`, otherwise → `302 Location`.

---

## 13. Code: a tested mini version

The full file is [shortener.mjs](shortener.mjs). Run it with `node shortener.mjs` (Node 22.5+, which has the built-in `node:sqlite` module).

```js
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
function toBase62(n) {
  let s = '';
  do { s = ALPHABET[n % 62] + s; n = Math.floor(n / 62); } while (n > 0);
  return s;
}

// Counter batching: reserve 1,000 ids from Redis at a time
function makeIdAllocator(batchSize = 1000) {
  let next = 0, end = 0, refill = null;
  return async function nextId() {
    while (next >= end) {
      // share ONE in-flight refill, otherwise every concurrent request reserves its own batch
      refill ??= redis.incrby(batchSize).then((newEnd) => {
        next = newEnd - batchSize; end = newEnd; refill = null;
      });
      await refill;
    }
    return next++;
  };
}

// Write: custom aliases get a "-" prefix so they can never clash with generated codes
const code = customAlias ? `-${customAlias}` : toBase62(await nextId());
db.prepare('INSERT INTO urls VALUES (?, ?, ?, ?)').run(code, longUrl, Date.now(), expiresAt ?? null);
// a UNIQUE violation → 409 "alias taken"

// Read: cache → DB → 404 / 410 / 302
```

> 📊 **Test results** (3 simulated write services, 9,000 concurrent creates):
>
> | Check | Result |
> |---|---|
> | Uniqueness | 9,000 created, **9,000 unique**, all exactly 6 chars (`100000`, `1000G8`, …) |
> | Redis calls | **9** (one per 1,000 ids) |
> | Same alias twice | `201` then `409` |
> | Redirect | `302` with the right `Location` |
> | Unknown code | `404` |
> | Expired link | `410` |
> | Invalid URL | `400` |
>
> 🐛 **A bug the test caught:** the first version checked "batch empty?" and then awaited Redis. 3,000 requests arriving at once **all** saw an empty batch, so it made **9,000 Redis calls** and wasted 999 of every 1,000 ids. The fix is to **share the one in-flight refill promise**. It's the same check-then-act race as everywhere else in system design.

---

## 14. Corrections to the sources

| Claim | Correction |
|---|---|
| Video: 1 B random 6-char codes → "~880 K collisions" | ≈ n²/2N = 10¹⁸ / (2 × 5.68×10¹⁰) ≈ **8.8 million**. The point stands: collisions are real, so check for them |
| Video: counter has "up to 3.5 trillion until we need the seventh character" | 3.5 T (62⁷) is the limit of **7** chars. 6 chars run out at 56.8 B |
| Written: "If Redis fails… you might lose a few values" | Async replication can also make the counter go **backwards**, which **reuses** values. The UNIQUE constraint is what makes this safe (see [§11](#11-deep-dive-4-high-availability)) |
| Video: "the index is kept in memory" | Roughly true: hot index pages stay in the DB's memory cache (Postgres buffer pool). A big index lives on disk and its pages get cached |
| Latency target 100 ms (written) vs 200 ms (video) | Either is fine; just state a number |

---

## 15. Follow-up questions interviewers ask

| Question | Good answer |
|---|---|
| **Add click analytics?** | Keep the 302. On each redirect, **publish an event to a queue** (Kafka) asynchronously, so the redirect doesn't wait. Consumers aggregate counts into an analytics store. Never `UPDATE clicks = clicks + 1` on the hot row per click |
| **Malicious / phishing URLs?** | Check new URLs against a blocklist / Google Safe Browsing at creation time and periodically. Allow takedowns (302 makes this work instantly) |
| **Someone spams link creation?** | Rate-limit `POST /urls` per user/IP at the gateway; CAPTCHA for anonymous users (see [rate limiting](../../03-rate-limiting/rate-limiter.md)) |
| **Client retries the POST after a timeout?** | Idempotency key on `POST /urls`, so the retry returns the same short URL instead of creating two (see [idempotency](../../09-idempotency/idempotency.md)) |
| **One link goes viral (hot key)?** | The cache handles it. Add a small **in-process cache** on each read server for the very hottest keys, or replicate the hot key across cache nodes |
| **Edit or delete a link?** | Update the DB and **delete the cache key** (cache invalidation). 302 means browsers pick up the change |
| **Custom domains (`go.brand.com/x`)?** | Key = `(domain, code)`, and the domain's DNS points at our load balancer |
| **Multi-region?** | Per-region counter ranges for writes. Reads served from regional caches and DB replicas (eventually consistent, which we said is OK) |

---

## 16. From the frontend's point of view

- **Link previews / unfurling:** Slack, WhatsApp and Twitter bots fetch the short URL to build a preview. That's lots of non-human "clicks". Detect bots by user agent if you count clicks.
- **Client-side validation** (URL format, alias characters `[A-Za-z0-9_-]`) gives instant feedback. **The server must validate again.**
- **Disable the "Shorten" button** while the request is pending, and send an idempotency key to avoid duplicate links.
- **Copy to clipboard** (`navigator.clipboard.writeText`) and a **QR code** are the features users actually use.
- **Show expiry clearly**, and design a friendly **410 "this link has expired"** page, since that page is served by us.
- The **redirect itself must not need JavaScript**: it's a plain HTTP 302, which is fast and works for bots, curl and email clients.

---

## 17. What's expected at each level

| Level | Expectations |
|---|---|
| **Mid-level** | A working high-level design (shorten + redirect). Knows codes must be unique and proposes **one** approach (hash or counter). Understands why 302. Basic indexing. Suggests a cache when nudged |
| **Senior** | **Drives** the conversation. Compares hashing (collisions) vs counter (coordination) unprompted. Discusses caching in detail, **including invalidation for expired URLs**. Justifies the DB choice. Separates read/write services. Scales the counter with Redis |
| **Staff+** | Treats it as read-heavy from the start. Raises **multi-region counter ranges**, **Redis failover** behaviour, **predictable-code security**, custom alias collisions, expiry cleanup, and how the system evolves and is **operated** |

---

## 18. Common mistakes

| Mistake | Better |
|---|---|
| Spending 10 minutes on up-front math that changes nothing | Do the math when it informs a decision (e.g. "500 GB → one DB") |
| Going deep on code generation before the basic design exists | Black-box it, finish both flows, then come back |
| Spending time on the users table (password hashes, salts…) | Not the core of the problem: one line and move on |
| Saying "hash the URL" with no collision handling | A hash collides exactly like random numbers. You need a UNIQUE constraint and retry |
| Check-then-insert for aliases | Insert and let the primary key reject duplicates |
| Choosing 301 without discussing it | State the trade-off: 302 keeps visibility and control |
| One in-memory counter with several write servers | A global atomic counter (Redis `INCR`/`INCRBY`) or per-instance ranges |
| Sharding a 500 GB database | One node + replica. Shard only when the numbers say so |
| Forgetting expiry in the cache | TTL ≤ expiry, or the cache keeps redirecting dead links |
| Counting analytics with a DB write per click | Async events through a queue, aggregated later |

---

## 19. Concepts used (links to the topic notes)

| Concept | Where it shows up | Note |
|---|---|---|
| Capacity estimation | 1 K–100 K RPS, 500 GB, 6 chars | [10](../../10-capacity-estimation/capacity-estimation.md) |
| Indexing (B-tree PK) | Fast lookup by short code | [07](../../07-database-indexing/database-indexing.md) |
| Eventual consistency / CAP | Availability > consistency | [06](../../06-eventual-consistency/eventual-consistency.md) |
| Consistent hashing | Sharding later, cache cluster | [04](../../04-consistent-hashing/consistent-hashing.md) |
| Rate limiting | Abuse of create and of lookups | [03](../../03-rate-limiting/rate-limiter.md) |
| CDN | Optional edge redirects | [01](../../01-cdn/cdn.md) |
| Idempotency | Safe retries of `POST /urls` | [09](../../09-idempotency/idempotency.md) |
| Circuit breakers / timeouts | Read service → cache/DB calls | [08](../../08-circuit-breaker-retries/circuit-breaker-and-retries.md) |

---

## 20. Cheat sheet / revision

```text
FR          shorten (custom alias?, expiry?) · redirect
NFR         unique codes · redirect <100 ms · availability > consistency · 1B urls, 100M DAU · reads ≫ writes (~1000:1)
ENTITIES    original url, short url, user → one urls table (PK short_code)
API         POST /urls {long_url, custom_alias?, expiration_date?} → short_url
            GET /{code} → 302 Location · 404 unknown · 410 expired
REDIRECT    302 (not cached → analytics, monitoring, expiry/takedown) vs 301 (cached → less load, no control)
CODES       prefix ✕ · random/hash → base62 + collision check (birthday paradox: ~8.8M of 1B)
            counter → base62: unique, no check; predictable → bijective shuffle (Sqids); start at 62⁵ for 6 chars
            62⁶ ≈ 56.8B · 62⁷ ≈ 3.5T · aliases in a separate namespace · INSERT + PK, not check-then-insert
FAST        PK B-tree index → Redis read-through LRU (TTL ≤ expiry) → optional CDN · negative-cache 404s
SCALE       horizontal + autoscaling · read/write services behind API gateway · Redis global counter
            INCRBY 1000 batching · per-region ranges · DB: 500 GB, ~1 write/s → one Postgres + replica
AVAILABLE   cache loss = slower only · counter needs HA (failover can go BACKWARDS → UNIQUE saves you)
            DB replica + snapshots to S3
EXTRAS      analytics via async queue · safe-browsing checks · rate-limit creates · idempotency key on POST
```

### The 45-minute plan

| Minutes | Step |
|---|---|
| 0–5 | Requirements (FR + NFR, mention read-heavy) |
| 5–8 | Entities + API |
| 8–18 | High-level design: both flows, data model, 302 vs 301 |
| 18–28 | Deep dive: short code generation (options → counter + base62) |
| 28–35 | Deep dive: index + cache |
| 35–42 | Deep dive: scaling (read/write split, global counter + batching, DB size) |
| 42–45 | Availability + one follow-up (analytics or security) |

### Self-check questions

1. What are the functional and non-functional requirements, and why availability over consistency?
2. Why 302 instead of 301? When would 301 be reasonable?
3. Why is hashing the long URL no better than a random number for collisions?
4. How many 6-character base62 codes exist? Is that enough for 1 B URLs?
5. What are the downsides of a counter, and how do you fix predictability?
6. How do you stop two users from claiming the same custom alias at the same time?
7. Why does a read-through LRU cache work so well here? What TTL do you set?
8. How do you keep the counter unique across 20 write servers? What does batching save?
9. How can a Redis failover create duplicate codes, and what protects you?
10. Do you need to shard the database? Show the math.
11. How would you add click analytics without slowing down redirects?
