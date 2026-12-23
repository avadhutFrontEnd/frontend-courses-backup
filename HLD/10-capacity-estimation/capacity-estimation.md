# Capacity Estimation (Back-of-the-Envelope Math): System Design

> **In one line:** use quick, rounded arithmetic to find out **roughly how big** a system has to be (requests per second, storage, bandwidth, servers). Being within **10×** of the truth is enough to make the right design decision.

📺 Source video: [Back-Of-The-Envelope Estimation / Capacity Planning, ByteByteGo](https://www.youtube.com/watch?v=UC5xf8FbdJc)

---

## Table of contents

1. [Explain it simply](#1-explain-it-simply)
2. [Why and when to estimate](#2-why-and-when-to-estimate)
3. [Numbers to know by heart](#3-numbers-to-know-by-heart)
4. [The trick: scientific notation](#4-the-trick-scientific-notation)
5. [Traffic: DAU to requests per second](#5-traffic-dau-to-requests-per-second)
6. [Read-to-write ratio](#6-read-to-write-ratio)
7. [Storage estimation](#7-storage-estimation)
8. [Bandwidth estimation](#8-bandwidth-estimation)
9. [Memory and cache estimation](#9-memory-and-cache-estimation)
10. [Server capacity: how many machines?](#10-server-capacity-how-many-machines)
11. [Worked example 1: Twitter (from the video)](#11-worked-example-1-twitter-from-the-video)
12. [Worked example 2: a URL shortener, end to end](#12-worked-example-2-a-url-shortener-end-to-end)
13. [How to do it in an interview](#13-how-to-do-it-in-an-interview)
14. [From the frontend's point of view](#14-from-the-frontends-point-of-view)
15. [More points worth knowing](#15-more-points-worth-knowing)
16. [Common mistakes and misconceptions](#16-common-mistakes-and-misconceptions)
17. [How it connects to other topics](#17-how-it-connects-to-other-topics)
18. [Cheat sheet / revision](#18-cheat-sheet--revision)

---

## 1. Explain it simply

> 🍕 **Planning a party.** You don't count every guest's exact appetite. You think: "about 50 people, each eats about 3 slices, so 150 slices. A pizza has 8 slices, so about 20 pizzas. Let's order 25 to be safe."
>
> That's capacity estimation:
>
> - **50 people** = users
> - **3 slices each** = usage per user
> - **order 25, not 20** = headroom for the peak
> - The answer doesn't have to be exact. It only has to tell you **"order about 20–25 pizzas, not 2 and not 200"**.

---

## 2. Why and when to estimate

Back-of-the-envelope math is a **sanity check for a design**. Absolute accuracy doesn't matter; getting within **one or two orders of magnitude** is usually enough.

| If the math says… | You learn… |
|---|---|
| The service must handle **1,000,000 RPS** and one web server handles ~**10,000 RPS** | You need a **cluster of ~100+ servers behind a load balancer** |
| The database sees **10 queries per second** at peak | **One database server is plenty** for a while. No sharding or cache needed yet |
| Media storage is **~900 PB** over 5 years | You need **object storage with cold tiers**, not a database or a disk |
| Video egress is **5 Tbps** | You need a **CDN**. No single data centre can serve that |

> 💡 **Estimation tells you which problems you actually have.** It stops you from over-engineering a 10-QPS app with Kafka and sharding, and from under-engineering a 1M-RPS service with one box.

**When to use it:**

- At the start of a system design interview, after clarifying requirements.
- When choosing between designs (cache or no cache, SQL or NoSQL, sharding or a single node).
- Capacity planning before a launch or a sale event.
- Quickly checking a vendor's or a teammate's claims.

---

## 3. Numbers to know by heart

![Numbers to know](images/02-powers-of-ten.svg)

| Power | Name | Bytes |
|---|---|---|
| 10³ | thousand | KB |
| 10⁶ | million | MB |
| 10⁹ | billion | GB |
| 10¹² | trillion | TB |
| 10¹⁵ | quadrillion | PB |

- **Ignore 1 KB = 1,024 bytes.** 1,000 is fine for estimation.
- **1 day = 86,400 s ≈ 10⁵ s.** 1 month ≈ 2.5 × 10⁶ s. 1 year ≈ 3 × 10⁷ s.
- **1 M per day ≈ 12 per second.** 1 B per day ≈ 12,000 per second.

### Latency numbers (orders of magnitude)

![Latency ladder](images/03-latency-ladder.svg)

| Operation | Rough time |
|---|---|
| L1 cache read | ~1 ns |
| RAM read | ~100 ns |
| Read 1 MB sequentially from RAM | a few µs |
| SSD random read | ~20–100 µs |
| Round trip within a data centre | ~0.5 ms |
| HDD seek | ~10 ms |
| Round trip between continents | ~100–200 ms |

These are rough and vary by hardware. **Remember the ratios:** memory is ~1,000× faster than SSD, and a cross-continent request costs hundreds of thousands of RAM reads. That's why caches, CDNs and keeping data close to the user matter.

### Availability "nines"

| Availability | Downtime per year | Per month |
|---|---|---|
| 99% | ~3.65 days | ~7.2 h |
| 99.9% | ~8.8 h | ~43 min |
| 99.99% | ~53 min | ~4.3 min |
| 99.999% | ~5 min | ~26 s |

---

## 4. The trick: scientific notation

Doing math with big numbers like 150,000,000 ÷ 86,400 is **error-prone**. Convert to **powers of ten**:

![Scientific notation](images/04-scientific-notation.svg)

1. **Convert** every big number: 150 M = 1.5 × 10⁸. 86,400 ≈ 10⁵.
2. **Dividing by 10⁵** = multiplying by 10⁻⁵.
3. **Group** the plain digits together and the powers of ten together.
4. **Multiply the digits**, and **add the exponents** (subtract when dividing).

```text
150 M × 0.5 × 2 ÷ 86,400
= (1.5 × 0.5 × 2) × (10⁸ × 10⁻⁵)
= 1.5 × 10³
≈ 1,500 per second
```

> ✏️ **Round aggressively:** 86,400 → 10⁵, 365 → 400, 1,024 → 1,000, 3.7 → 4. Choose numbers that are easy to multiply. The exact answer here is 1,736. The rounded one is 1,500. The design decision is the same.

---

## 5. Traffic: DAU to requests per second

![Traffic funnel](images/01-traffic-funnel.svg)

**RPS** (requests per second) at the service level, or **QPS** (queries per second) at the database level, is the most useful number by far.

### The three inputs

1. **DAU (daily active users).** If you only have **MAU** (monthly active users), estimate DAU as a percentage of it, typically **20–50%**.
2. **Usage per DAU.** How many times does an active user do **this** action per day? Not everyone posts: for example, 25% of users post, 2 posts each = **0.5 posts per DAU**.
3. **Peak factor.** Traffic has peaks and valleys. How much higher is the peak than the average? For example, **~5×** for maps at commute time, **~2×** for ride sharing on weekend nights, **10–100×** for flash sales.

```text
average RPS = DAU × actions per DAU per day ÷ 86,400
peak RPS    = average RPS × peak factor          ← design for this
```

> 🎯 **Always design for the peak.** The average is where nothing breaks. The peak is where the database melts.

---

## 6. Read-to-write ratio

Estimate **reads and writes separately**: they scale in completely different ways.

![Read-to-write ratio](images/05-read-write-ratio.svg)

| Ratio | Typical systems | Design direction |
|---|---|---|
| **Read-heavy** (10:1 to 1,000:1) | Social feeds, URL shorteners, e-commerce catalogues, news | Caching, CDN, read replicas, denormalised or precomputed data |
| **Balanced** | Chat messaging (each message is written once and read by a few) | Partitioned storage, both paths optimised |
| **Write-heavy** | Logs, metrics, IoT sensors, click tracking | Queues, batching, sharding, LSM-tree stores (Cassandra), few indexes |

```text
reads/s  = writes/s × read:write ratio
Example: 300 writes/s × 100 = 30,000 reads/s → cache in front, writes go to primary
```

---

## 7. Storage estimation

```text
storage = new items per day × average size × days retained × copies (replication)
```

![Storage formula](images/06-storage-formula.svg)

**Rough sizes to assume:**

| Item | Rough size |
|---|---|
| A row of IDs, timestamps and short text (tweet, URL record) | 100 B – 1 KB |
| Compressed photo | 100 KB – 1 MB |
| Short video (a minute or two, compressed) | 10 – 100 MB |
| One hour of HD video | ~1–3 GB |
| UUID / hash | 16 B (binary) – 36 B (text) |

**Don't forget:**

- **Replication:** ×3 for 3 copies. Erasure coding (like S3 uses) costs ~1.5× instead.
- **Indexes and metadata:** add ~20–50% for databases.
- **Retention:** keep 1 year, or forever? Is there **growth** (users increasing ~X% per year)?
- **Hot vs cold:** recent data on fast storage, old data on cheap archive tiers.

---

## 8. Bandwidth estimation

```text
bandwidth = requests per second × average bytes per request
```

![Bandwidth](images/07-bandwidth.svg)

- **Ingress** = data coming in (uploads). **Egress** = data going out (downloads, page loads). Egress is usually **much larger** and is what clouds charge you for.
- **Network speeds are in bits.** 1 byte = 8 bits, so 100 MB/s ≈ 800 Mbps.
- Media-heavy egress (photos, video) almost always means **a CDN** (see [CDN](../01-cdn/cdn.md)).

---

## 9. Memory and cache estimation

**80/20 rule (a heuristic):** about 20% of the items get about 80% of the traffic. Caching the hot 20% handles most reads.

```text
cache size ≈ hot fraction × items read per day × item size
Example: 0.2 × 10⁹ reads/day × 500 B = 10² GB = 100 GB
```

- This is an **upper bound**: many reads hit the same items, so the distinct hot set is often smaller.
- 100 GB fits in RAM on a few cache nodes (e.g. a small Redis cluster). Don't build something huge.
- Also estimate **connection memory** for long-lived connections. For example, 1 M WebSocket connections × ~10–50 KB of state each ≈ 10–50 GB across the fleet.

---

## 10. Server capacity: how many machines?

![Server count](images/08-server-count.svg)

```text
servers = peak RPS ÷ (RPS one server handles × target utilisation)
```

**Ballpark per-node throughput** (simple requests; very workload-dependent, so **measure your own** with a load test):

| Component | Ballpark |
|---|---|
| Stateless web/API server | ~1,000 – 10,000 RPS |
| Relational DB (PostgreSQL/MySQL) node, simple indexed queries | ~thousands to tens of thousands of QPS |
| Redis node | ~100,000+ simple ops/s |
| Kafka broker | hundreds of MB/s of writes |

- **Target utilisation ~50–70%.** This leaves room for spikes, deploys and a server dying (N+1 or N+2 redundancy).
- **Little's law:** `concurrent requests = RPS × latency`. At 10,000 RPS and 200 ms, ~2,000 requests are in flight. This sizes thread pools, DB connection pools and memory. If latency rises, you need more capacity even at the same RPS (see [circuit breakers and retries](../08-circuit-breaker-retries/circuit-breaker-and-retries.md)).

---

## 11. Worked example 1: Twitter (from the video)

> The numbers are **made up for practice**, not Twitter's real figures.

### Tweets created per second

| Input | Assumption |
|---|---|
| MAU | 300 M |
| DAU | 50% of MAU = **150 M** |
| Tweets per DAU | 25% tweet × 2 tweets = **0.5** |
| Peak factor | **2×** (people tweet when the US East Coast wakes up) |

```text
peak = 150 M × 0.5 × 2 ÷ 86,400
     = 1.5×10⁸ × 0.5 × 2 × 10⁻⁵
     = 1.5 × 10³ ≈ 1,500 tweets/second
```

### Media storage for 5 years

| Input | Assumption |
|---|---|
| Tweets per day | 150 M (as used in the video, see the note below) |
| Photos | 10% of tweets, ~100 KB each |
| Videos | 1% of tweets, ~100 MB each |
| Replication | 3 copies |
| Retention | 5 years (≈ 400 days/year for easy math) |

```text
Photos = 1.5×10⁸ × 10⁻¹ × 10⁵ B × 4×10² × 5 × 3
       = (1.5 × 4 × 5 × 3) × 10⁸⁻¹⁺⁵⁺²
       = 90 × 10¹⁴ = 9 × 10¹⁵ B = 9 PB

Videos: 1,000× bigger per file, but 1/10 as common → 100× photos = 900 PB
```

> 🧐 **Small inconsistency in the video:** the first calculation gives **75 M tweets/day** (150 M DAU × 0.5), but the storage calculation uses **150 M tweets/day**. With 75 M, photos are ~4.5 PB and videos ~450 PB. That's half as much, and **the conclusion doesn't change**: video dominates, and you need hundreds of PB of object storage. That's exactly why being "within an order of magnitude" is enough.

> 💡 **The comparison shortcut:** instead of recalculating videos from scratch, compare them to photos (1,000× bigger × 1/10 as common = 100×). Relative reasoning is faster and harder to get wrong.

---

## 12. Worked example 2: a URL shortener, end to end

**Assumptions** (say each one out loud in an interview):

- 10 M new short links per day.
- Read:write ratio of 100:1.
- Peak factor 3×.
- 500 bytes per record.
- Kept for 5 years.

| Quantity | Math | Result |
|---|---|---|
| **Writes/s (avg)** | 10⁷ ÷ 10⁵ | ~**100/s** (exact: 116) |
| **Writes/s (peak)** | 100 × 3 | ~**300/s** |
| **Reads/s (avg)** | 100 × 100 | ~**10,000/s** |
| **Reads/s (peak)** | 10,000 × 3 | ~**30,000/s** |
| **Total links in 5 years** | 10⁷ × 365 × 5 | ~**1.8 × 10¹⁰** (18 B) |
| **Storage** | 1.8×10¹⁰ × 500 B | ~**9 TB** (×3 replicas ≈ 27 TB) |
| **Short-code length** | 62⁶ ≈ 5.7×10¹⁰ > 1.8×10¹⁰ | **6 base62 chars** is enough; 7 (3.5×10¹²) gives lots of room |
| **Read bandwidth** | 10⁴/s × 500 B | ~**5 MB/s** (tiny) |
| **Cache** | 0.2 × 10⁹ reads/day × 500 B | ≤ **100 GB** → a small Redis cluster |
| **App servers** | 30,000 ÷ (say 2,000 × 0.6) | ~**25** instances |

**What the numbers tell us:**

- Writes are low (~300/s), so **one primary database** can handle them.
- Reads are 100× higher, so **cache + read replicas** are the priority.
- 9–27 TB is too much for one comfortable node long-term, so plan **partitioning by short code** later (see [consistent hashing](../04-consistent-hashing/consistent-hashing.md)).
- Bandwidth is not a concern.

---

## 13. How to do it in an interview

1. **Clarify scale first:** "How many users? DAU or MAU? Which features are in scope?"
2. **State assumptions out loud** and write them down: "Let's assume 100 M DAU, each reads 20 posts and writes 1."
3. **Round to easy numbers:** 86,400 → 10⁵, 365 → 400.
4. **Calculate in order:** traffic (avg and peak, read and write) → storage → bandwidth → cache/memory → servers.
5. **Label units** on every number: per second? per day? bytes or bits?
6. **Draw a conclusion from each number:** "30 K reads/s → we need a cache", "10 QPS writes → single primary is fine".
7. **Keep it short:** 3–5 minutes. Estimation supports the design; it isn't the design.

> 🗣️ Interviewers care **far more about the reasoning and the conclusions** than about the exact numbers. "I'll round this to 10⁵ to keep it simple" is a strong signal, not a weak one.

---

## 14. From the frontend's point of view

Estimation isn't only for backend engineers:

- **Bundle size × traffic = cost.** 1 MB of JS × 10 M page views/day = **10 TB/day** of egress (~0.8 Gbps on average). Cutting 300 KB saves ~3 TB/day. Long `Cache-Control` headers and hashed file names mean repeat visitors download almost nothing (see [CDN](../01-cdn/cdn.md)).
- **Polling vs push.** 1 M open tabs polling every 5 s = **200,000 RPS** of mostly empty responses. WebSockets/SSE cost **1 M connections** instead (see [WebSockets](../05-websockets/websockets.md)).
- **Analytics events.** 10 M DAU × 50 events each = 5×10⁸/day ≈ 5,000/s on average. **Batch** events in the browser (e.g. `navigator.sendBeacon` every few seconds) instead of one request each.
- **Image uploads.** Upload directly to object storage with pre-signed URLs, so gigabytes per second don't flow through your API servers (see [object storage](../02-object-storage-s3/object-storage-s3.md)).
- **Retry storms.** A retry policy of 3 attempts can turn 10,000 RPS into 40,000 RPS during an outage. That's why retries need backoff and jitter.

---

## 15. More points worth knowing

- **Estimate growth.** Design for ~2–3 years out ("users grow 2× a year → 4× in 2 years"), not for today, and not for 100 years.
- **Averages hide tails.** Plan capacity for the peak, and latency for the **p99** (the slowest 1% of requests), not the mean.
- **Fan-out multiplies load.** One tweet to 1 M followers is 1 write but potentially 1 M timeline updates. The ratio of **work per request** matters as much as the request count.
- **Concurrent users ≠ DAU.** Peak concurrent users are often ~5–10% of DAU for typical apps (an assumption; state it). This matters for connections and sessions.
- **Cost estimation** uses the same method: storage GB × price per GB, egress GB × price per GB. It's often the number leadership actually cares about.
- **Sanity check the result:** "Does 9 PB for photos sound plausible for a huge social network?" Yes. "Does 9 PB for a todo app?" Then something is wrong.
- **Precision is fake.** Writing "1,736.11 RPS" suggests precision your assumptions don't have. Say "~2,000".

---

## 16. Common mistakes and misconceptions

| Mistake / myth | Reality |
|---|---|
| Spending 15 minutes on exact arithmetic | Round to powers of ten. Within ~10× is enough. Spend the time on the design. |
| Designing for the average | Systems break at the **peak**. Apply a peak factor. |
| Mixing bits and bytes | Network = bits/s, storage = bytes. ×8 between them. |
| Forgetting replication and indexes | Raw data × 3 copies + index overhead is the real footprint. |
| Forgetting retention and growth | "Per day" storage means nothing without how long you keep it. |
| Treating reads and writes as one number | They need different solutions: caches/replicas vs sharding/queues. |
| Confusing DAU with concurrent users | DAU is daily; concurrency (connections, sessions) is a fraction of it. |
| Not saying assumptions out loud | The interviewer can't follow, or correct, assumptions you didn't share. |
| Calculating without concluding | Each number should lead to a decision: "→ so we need X". |
| Believing benchmark numbers blindly | Per-server throughput depends heavily on the workload. Treat it as a ballpark and plan load tests. |

---

## 17. How it connects to other topics

- **CDN:** egress and latency estimates are what justify a CDN (see [CDN](../01-cdn/cdn.md)).
- **Object storage (S3):** petabyte-scale media estimates point straight at object storage, storage tiers and erasure coding (see [object storage](../02-object-storage-s3/object-storage-s3.md)).
- **Rate limiting:** peak RPS and per-user request rates set the limits (see [rate limiting](../03-rate-limiting/rate-limiter.md)).
- **Consistent hashing:** when storage or write QPS exceeds one node, you shard, and consistent hashing spreads the data (see [consistent hashing](../04-consistent-hashing/consistent-hashing.md)).
- **WebSockets:** concurrent-connection estimates size the WebSocket fleet (see [WebSockets](../05-websockets/websockets.md)).
- **Eventual consistency:** a high read:write ratio favours replicas and caches, which are eventually consistent (see [eventual consistency](../06-eventual-consistency/eventual-consistency.md)).
- **Database indexing:** index overhead adds to storage, and each index slows down write-heavy workloads (see [database indexing](../07-database-indexing/database-indexing.md)).
- **Circuit breakers and retries:** Little's law shows why slow dependencies eat capacity, and retry amplification multiplies the peak (see [circuit breakers and retries](../08-circuit-breaker-retries/circuit-breaker-and-retries.md)).
- **Idempotency:** retries mean the real request rate is higher than user actions, and each retry must be safe (see [idempotency](../09-idempotency/idempotency.md)).

---

## 18. Cheat sheet / revision

```text
GOAL        within ~10× of the truth → enough to choose the design
POWERS      10³ K · 10⁶ M · 10⁹ G · 10¹² T · 10¹⁵ P   (1 KB = 1,000 B is fine)
TIME        day ≈ 10⁵ s · month ≈ 2.5×10⁶ s · year ≈ 3×10⁷ s · 1 M/day ≈ 12/s
TRICK       scientific notation: multiply digits, ADD exponents; divide → SUBTRACT
TRAFFIC     peak RPS = DAU × actions per DAU × peak factor ÷ 86,400   (MAU → DAU ≈ 20–50%)
READ:WRITE  read-heavy → cache, CDN, replicas · write-heavy → queues, shards, LSM, few indexes
STORAGE     items/day × size × days kept × copies (+ indexes, + growth)
BANDWIDTH   RPS × bytes per request · egress ≫ ingress · bits = bytes × 8
CACHE       ~20% hot × daily reads × size (upper bound)
SERVERS     peak RPS ÷ (per-server RPS × 0.5–0.7 utilisation) · Little's law: in-flight = RPS × latency
LATENCY     RAM ~100 ns · SSD ~100 µs · same DC ~0.5 ms · HDD seek ~10 ms · cross-continent ~150 ms
NINES       99.9% ≈ 8.8 h/yr · 99.99% ≈ 53 min/yr · 99.999% ≈ 5 min/yr
INTERVIEW   clarify → state assumptions → round → traffic, storage, bandwidth, servers → CONCLUDE
```

### 30-second interview answer

> "I'd start from DAU (or MAU × a daily-active fraction), multiply by actions per user per day, divide by about 10⁵ seconds per day, and apply a peak factor of 2–5×. I'd do that separately for reads and writes, because the read:write ratio decides whether I need caches and replicas or sharding and queues. Storage is items per day × size × retention × replication. Bandwidth is RPS × response size. Server count is peak RPS divided by per-server capacity at about 60% utilisation. I round everything to powers of ten and say each assumption out loud. I only need to be within an order of magnitude, and each number should lead to a design decision, like '30 K reads/s means we need a cache' or '10 QPS means one database is fine'."

### Self-check questions

1. Why is "within an order of magnitude" good enough?
2. Convert 50 TB and 86,400 seconds to scientific notation.
3. 200 M DAU, 10% post 3 times a day, peak factor 3. What's the peak write RPS? *(≈ 2×10⁸ × 0.3 × 3 ÷ 10⁵ ≈ 1,800/s)*
4. What does a 100:1 read:write ratio push you towards? What about 1:10?
5. Estimate 5-year storage for 1 M photos/day at 200 KB with 3 replicas. *(10⁶ × 2×10⁵ × 2×10³ days × 3 ≈ 1.2 PB)*
6. 1 M concurrent viewers at 4 Mbps each: what's the egress, and what does it imply?
7. A service has 5,000 RPS and 400 ms latency. How many requests are in flight? Why does that matter?
8. What does 99.99% availability allow per year?
9. What's the inconsistency in the video's Twitter storage example, and does it change the conclusion?
10. Your JS bundle is 800 KB and you get 5 M page views a day. Roughly how much egress is that per day?
