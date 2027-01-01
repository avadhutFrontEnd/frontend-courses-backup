# Q3. Design Pastebin (a text paste service)

> **In one line:** a user pastes a block of text, gets a short link like `paste.ly/q7Xk2mP9aZ`, and anyone with the link can read it until it **expires**. It's the [URL shortener](../01-url-shortener/url-shortener.md) with one big change: the thing behind the link is **the content itself** (up to MBs), not a 100-byte URL. That one change brings in **object storage, a CDN, unguessable keys and cleanup**.

📚 Source: written from scratch for this repo (there's no Hello Interview breakdown for Pastebin), using the same framework as Q1 and Q2. Facts about S3 and Postgres were checked against their docs, and the code in [pastebin.mjs](pastebin.mjs) is tested. For a second opinion, the videos linked in [system-design-questions.md](../../system-design-questions.md) are other people's takes. Difficulty: **easy**. Pattern: **scaling reads + blob storage**.

> ✍️ **Try it yourself first.** Set a 45-minute timer and design it on paper before reading further. A good self-test: "what do I do differently from the URL shortener, and why?" Then compare. What you missed is what you need to study.

---

## Table of contents

1. [Explain it simply](#1-explain-it-simply)
2. [Same as the URL shortener, and what's new](#2-same-as-the-url-shortener-and-whats-new)
3. [Requirements](#3-requirements)
4. [Core entities](#4-core-entities)
5. [API](#5-api)
6. [High-level design](#6-high-level-design)
7. [Deep dive 1: where does the content live?](#7-deep-dive-1-where-does-the-content-live)
8. [Deep dive 2: unguessable paste keys](#8-deep-dive-2-unguessable-paste-keys)
9. [Deep dive 3: fast reads everywhere (cache + CDN)](#9-deep-dive-3-fast-reads-everywhere-cache--cdn)
10. [Deep dive 4: expiry and cleanup](#10-deep-dive-4-expiry-and-cleanup)
11. [Deep dive 5: large uploads with pre-signed URLs](#11-deep-dive-5-large-uploads-with-pre-signed-urls)
12. [Deep dive 6: burn after reading](#12-deep-dive-6-burn-after-reading)
13. [Deep dive 7: scale and availability](#13-deep-dive-7-scale-and-availability)
14. [Final design](#14-final-design)
15. [Code: a tested mini version](#15-code-a-tested-mini-version)
16. [Myths you'll hear (and corrections)](#16-myths-youll-hear-and-corrections)
17. [Follow-up questions interviewers ask](#17-follow-up-questions-interviewers-ask)
18. [From the frontend's point of view](#18-from-the-frontends-point-of-view)
19. [What's expected at each level](#19-whats-expected-at-each-level)
20. [Common mistakes](#20-common-mistakes)
21. [Concepts used (links to the topic notes)](#21-concepts-used-links-to-the-topic-notes)
22. [Cheat sheet / revision](#22-cheat-sheet--revision)

---

## 1. Explain it simply

> 🧳 **A left-luggage office at a train station.**
>
> - You hand over a suitcase (the paste). The clerk writes **one line in a ledger**: ticket number, which shelf in the back warehouse, and the pickup deadline. The suitcase itself goes to the **warehouse**, not into the ledger. *(Ledger = database, warehouse = S3.)*
> - Ticket numbers are **random**, not 1, 2, 3…, otherwise anyone could walk up and say "ticket 1043, please" and take a stranger's bag. *(Unguessable keys.)*
> - Popular items get **copies in lockers at every station**, so nobody has to travel to the main office. *(CDN.)*
> - After the deadline, the clerk **refuses to hand the bag out**, even if the cleanup crew hasn't thrown it away yet. *(Check expiry on every read; clean up later.)*
> - Some bags can be collected **only once**: the clerk crosses out the ledger line *before* handing it over, so two people can't both collect it. *(Burn after reading, atomically.)*
>
> The URL shortener was a **coat check** where the "coat" is a tiny slip with an address on it. That fits in the ledger. A suitcase does not.

---

## 2. Same as the URL shortener, and what's new

![What's reused from the URL shortener and what's new](images/01-vs-url-shortener.svg)

| | URL shortener (Q1) | Pastebin (Q3) | Why it's different |
|---|---|---|---|
| Payload | ~100-byte URL | 10 KB average, up to **10 MB** | Content goes to **object storage**, metadata stays in the DB |
| Read response | `302` redirect | `200` + the text | The bytes are served by us, so a **CDN** matters |
| Keys | Counter + base62 is fine (links are public anyway) | **Random**, long enough to be unguessable | Unlisted pastes often contain secrets, logs and API keys |
| Expiry | Ignore or delete a row | Also delete the **blob** | Otherwise storage grows (and costs) forever |
| Storage math | ~500 GB → one DB, done | ~18 TB in 5 years | The estimate actually changes the design |
| Extras | Click analytics | Burn after reading, raw view, syntax highlighting | New correctness and frontend problems |

> 💡 **Say this early in the interview:** *"It's a URL shortener where the payload is large. I'll reuse the key + cache ideas, keep metadata in a database and content in object storage, and serve reads through a CDN."* It shows you see the pattern, and it saves you 10 minutes.

---

## 3. Requirements

### Functional ("users should be able to…")

1. **Create a paste** from text, and get back a short link.
   - Optional **expiry**: 10 minutes, 1 hour, 1 day, 1 week, 1 month, never.
   - Optional **burn after reading** (deleted after the first view).
2. **View a paste** by its link (formatted page and a raw text version).

**Out of scope** (mention them, then agree to skip): user accounts, editing pastes, search, a "recent public pastes" page, analytics, syntax highlighting (a frontend concern, see [§18](#18-from-the-frontends-point-of-view)).

### Non-functional ("the system should be…")

| Quality | Requirement in context |
|---|---|
| **Durability** | A paste is **never lost** before it expires. This is new compared to Bitly, and S3 gives it to us almost for free |
| **Latency** | Reads feel instant everywhere: **< 200 ms** worldwide |
| **Availability** | 99.99% for reads, **availability > consistency** in general |
| **Read-your-writes** | The creator can open their link **immediately** after creating it (the one place we want consistency) |
| **Privacy** | Unlisted pastes can't be found by **guessing** links |
| **Scale** | **1 M new pastes/day**, reads 10× that, average 10 KB, max 10 MB |

**Why availability over consistency:** a paste never changes after it's created, so there's no "stale version" to read. The only consistency issue is a brand-new paste briefly showing 404 on a lagging replica, and we handle that one case on purpose ([§13](#13-deep-dive-7-scale-and-availability)).

### On the whiteboard

```text
Functional                              Non-functional
- create paste → short link             - durable: never lose a paste before expiry
  - optional expiry                     - reads < 200 ms worldwide
  - optional burn after reading         - 99.99% available, availability >> consistency
- view paste (page + raw)               - read-your-writes for the creator
                                        - unguessable links
                                        - 1M pastes/day, 10:1 reads, avg 10 KB, max 10 MB
```

### Numbers (see [capacity estimation](../../10-capacity-estimation/capacity-estimation.md))

| Quantity | Math | Result |
|---|---|---|
| Writes (avg) | 1 M/day ÷ 10⁵ s | ~**10/s** (peak ~100/s) |
| Reads (avg) | 10 M/day ÷ 10⁵ s | ~**100/s**. A viral paste can spike to **thousands/s** on one key |
| Content per day | 1 M × 10 KB | **10 GB/day** |
| Content per 5 years | 10 GB × 365 × 5 | **~18 TB** (before expiry deletes anything) |
| Metadata per 5 years | 1.8 B rows × ~500 B (row + index) | **~0.9 TB** |
| Peak read bandwidth | 10 K/s × 10 KB | ~**100 MB/s**, which is CDN territory |
| S3 cost for 18 TB | 18,000 GB × ~$0.023 | **~$400/month**. Storing it in the DB would cost several times more |

**What the numbers decide:**

- 18 TB of text doesn't belong in the primary database, so the content goes to **S3**.
- The metadata (~1 TB) still fits in **one Postgres** plus replicas for years.
- Reads are spiky and the content never changes, so a **CDN** is the obvious fit.

---

## 4. Core entities

- **Paste:** the metadata. Key, where the content is, size, created/expires times, burn flag, status.
- **Paste content:** the text itself (a blob).
- **User:** optional, for "my pastes" and deleting.

Unlike Bitly, the paste and its content are **two separate things** on purpose: one is small and queryable, the other is big and dumb. This split is the core idea of the whole design.

---

## 5. API

```http
POST /pastes
{
  "content": "def main():\n    print('hi')",
  "expires_in": "1d",            // optional: 10m | 1h | 1d | 1w | 1M | never
  "burn_after_read": false       // optional
}
→ 201 Created
{
  "key": "q7Xk2mP9aZ",
  "url": "https://paste.ly/q7Xk2mP9aZ",
  "expires_at": "2027-01-01T10:00:00Z",
  "delete_token": "…"            // lets an anonymous creator delete it later
}
→ 400 empty · 413 too large (> 10 MB) · 429 rate limited

GET /pastes/{key}          → 200 { content, created_at, expires_at }  · 404 unknown · 410 expired
GET /raw/{key}             → 200 text/plain (for curl, scripts, "view raw")
POST /pastes/{key}/reveal  → 200 { content } once, then 404   (burn-after-read pastes only)
DELETE /pastes/{key}       → 204   (owner, or with the delete_token)
```

- **`410 Gone` vs `404`:** 410 says "this existed and expired", which lets the UI show "This paste has expired" instead of "Not found".
- **Why `POST …/reveal` instead of a plain `GET`:** GET must be **safe** (no side effects). Link-preview bots and prefetchers send GETs freely. See [§12](#12-deep-dive-6-burn-after-reading).
- **Why a `delete_token`:** without accounts, how would anyone delete their own paste? Return a random secret once at creation and store only its hash.

---

## 6. High-level design

Start with the simplest thing that satisfies the functional requirements, then improve it in the deep dives. The key generator stays a black box for now, just as in Q1.

![High-level design v1](images/02-high-level-v1.svg)

### Flow 1: create a paste

1. Client → `POST /pastes {content, expires_in}`.
2. Server checks the size (≤ 10 MB) and generates a key (black box for now).
3. `INSERT INTO pastes (key, content, created_at, expires_at, …)`.
4. Return `201 {key, url}`.

### Flow 2: view a paste

1. Client → `GET /pastes/{key}`.
2. `SELECT … WHERE key = ?` (a primary-key lookup, fast thanks to the B-tree index).
3. Missing → `404`. `expires_at ≤ now` → `410`. Otherwise → `200` + content.

This design is **correct** and would work fine for a hobby project. The interviewer's next question will be "what breaks at 1 M pastes/day?", which leads straight into deep dive 1.

---

## 7. Deep dive 1: where does the content live?

**The problem with content in the database:**

- **Size:** 3.6 TB/year of text inside Postgres means slow backups, slow replica rebuilds and expensive SSD storage, all for data that is never queried, only fetched by key.
- **Memory:** big values compete with the indexes for the DB's memory cache (buffer pool), so the queries that matter get slower.
- **Bandwidth:** every read pulls up to 10 MB through the database and the app server.

> ⚠️ **Accuracy check:** Postgres *can* store it. Large values are moved out of line automatically (TOAST, up to 1 GB per value). The argument is **cost and operations**, not "databases can't store big text". Saying the second one is a red flag for interviewers who know databases.

**The fix: split metadata from content** (the same pattern as Dropbox, YouTube and Instagram; see the [S3 note §7](../../02-object-storage-s3/object-storage-s3.md#7-example-design-pastebin)).

![Metadata in Postgres, content in S3](images/03-metadata-and-blob.svg)

```sql
CREATE TABLE pastes (
  key             TEXT PRIMARY KEY,        -- 10 random base62 chars, in the URL
  s3_key          TEXT NOT NULL,           -- 'pastes/<uuid>', where the content lives
  size            INTEGER NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL,
  expires_at      TIMESTAMPTZ,             -- NULL = never
  burn_after_read BOOLEAN NOT NULL DEFAULT false,
  status          TEXT NOT NULL DEFAULT 'ready',   -- pending | ready | burned
  owner_id        BIGINT,                  -- NULL for anonymous
  delete_token_hash TEXT
);
CREATE INDEX ON pastes (expires_at);       -- for the cleanup job
```

### Three details that separate good answers from great ones

1. **Write the blob first, then the row.** If the server crashes between the two steps, you get an **orphan blob** that nothing points to, which is harmless and gets cleaned up later. Doing it the other way round can leave a row pointing at a **missing blob**, which shows users a broken paste.
2. **Name the blob independently of the paste key** (`pastes/<uuid>`, not `pastes/<key>`). If the blob is named after the key and written first, a key collision **overwrites someone else's paste** before the database even gets a chance to reject the duplicate. The [test](#15-code-a-tested-mini-version) shows exactly this: Alice's paste silently becomes Bob's text. (Another fix is an S3 conditional write with `If-None-Match: *`, which refuses to overwrite an existing object.)
3. **Small pastes can stay inline.** Some real systems keep content under ~1 KB in the DB row and only send larger content to S3. That saves an S3 round trip for tiny pastes, at the cost of two code paths. Mention it as an optimization, but don't start with it.

---

## 8. Deep dive 2: unguessable paste keys

In Q1 we chose **counter + base62**: unique by construction, with no collision checks. That's fine for short links, which are meant to be public. For pastes it is a **security bug**.

![Counter keys are guessable, random keys are not](images/04-keys.svg)

**Why counters fail here:** people paste stack traces with database passwords, `.env` files and private notes as "unlisted" pastes. With sequential keys, anyone can loop over `100abc`, `100abd`, `100abe`… and read them all. Shuffling the counter (Sqids/Hashids) only hides the order. Sqids' own docs say it is **not encryption**, so don't rely on it for secrecy.

**The choice: 10 random base62 characters from a cryptographic random generator.**

| | 6 chars (Bitly-sized) | **10 chars (chosen)** |
|---|---|---|
| Possible keys | 62⁶ ≈ 5.7 × 10¹⁰ | 62¹⁰ ≈ **8.4 × 10¹⁷** (~59.5 bits) |
| Collisions over 1.8 B pastes (n² / 2N) | ~29 **million** | **~2** |
| Chance a random guess hits a paste | ~3% | **2 × 10⁻⁹** |
| 1 M guesses by an attacker find | ~30,000 pastes | **~0.002** |

**How to generate and insert one:**

```js
import { randomInt } from 'node:crypto';
const key = Array.from({ length: 10 }, () => ALPHABET[randomInt(62)]).join('');
// INSERT … ; on a UNIQUE violation, generate another key and retry (≈ twice in 5 years)
```

- **Use `crypto.randomInt`, never `Math.random()`.** `Math.random` isn't designed to be unpredictable.
- **Watch for modulo bias:** `randomBytes(1)[0] % 62` makes the first 8 characters slightly more likely, because 256 isn't a multiple of 62. `randomInt` already avoids this.
- **No coordination needed:** every write server generates keys on its own. There's no Redis counter, no counter batching and no counter-failover problem from Q1. Random keys actually make the system *simpler*.
- **Insert, don't check first.** "SELECT to see if it exists, then INSERT" is a race. Let the primary key reject duplicates (the same lesson as Q1's custom aliases).
- **Rate-limit reads per IP** too, so guessing at scale is impossible anyway (see [rate limiting](../../03-rate-limiting/rate-limiter.md)). Defense in depth.

> 🧠 **Why not hash the content (MD5/SHA) to get the key?** Two users pasting the same text would get the **same link**, so they'd share one expiry, one burn and one delete. Worse, anyone could hash a guess ("does a paste of `password123` exist?") and check the URL. Content hashes are fine *internally* for deduplicating blobs, but never as the public key.

---

## 9. Deep dive 3: fast reads everywhere (cache + CDN)

Pastes are **immutable**: once created, the content at a key never changes. Immutable data is the easiest thing in the world to cache. The only catches are expiry and deletion.

![Read path through the CDN](images/05-read-path.svg)

**Layers, from closest to the user outwards:**

1. **CDN edge** (see the [CDN note](../../01-cdn/cdn.md)): caches the response for each URL in hundreds of cities. A viral paste is served almost entirely from the edge, and the origin sees one request per edge location per TTL.
2. **Read service:** stateless. On a CDN miss it checks the metadata (expiry, status) and builds the response.
3. **Redis:** metadata by key (plus the content itself for small, hot pastes). TTL ≤ time until expiry.
4. **Postgres → S3:** on a Redis miss, a primary-key lookup, then fetch the blob.

**The `Cache-Control` header is where expiry and caching meet** (see [CDN note §6](../../01-cdn/cdn.md#6-controlling-the-cache-headers-ttl-and-invalidation)):

```http
# never expires: browser 1 min, CDN up to 1 day
Cache-Control: public, max-age=60, s-maxage=86400

# expires in 1 hour: the CDN must not keep it longer than that
Cache-Control: public, max-age=60, s-maxage=3600

# burn-after-read or private: always go to the origin
Cache-Control: no-store
```

- **Rule:** `s-maxage = min(1 day, seconds until expiry)`. Otherwise the CDN keeps serving a paste after it expired.
- **Why cap at 1 day if it never changes?** Deletes and takedowns. On delete you **purge** the CDN URL and delete the Redis key. If a purge ever fails, the cap bounds how long the content stays visible.
- **Don't cache 404s for long.** A paste created a moment ago might 404 on a lagging replica. Caching that 404 at the edge would break the link for everyone. Use `no-store` or a few seconds.
- **The CDN's origin is the read service, not S3 directly.** If the CDN pulled straight from the bucket, nothing would check expiry or burn status on a cache miss. (A variant: the read service returns a short-lived **pre-signed S3 GET URL**. It's good for very large pastes, but you lose CDN caching unless the CDN signs requests to S3 itself.)

**Result:** most reads never touch our servers. The origin handles roughly the "100/s average" from the numbers, and the CDN absorbs the spikes.

---

## 10. Deep dive 4: expiry and cleanup

Two separate jobs, and mixing them up is the most common mistake on this question:

1. **Correctness:** an expired paste must **never be shown**.
2. **Cleanup:** an expired paste's storage must **eventually be freed**.

![Expiry: check on read, clean up in the background](images/07-expiry-cleanup.svg)

**① Check on every read (correctness).** `if expires_at <= now → 410`. This one line makes expiry exact to the second, no matter how far behind the cleanup is. All caches also get TTL ≤ time left.

**② A sweeper job (cleanup).** Every few minutes:

```sql
SELECT key, s3_key FROM pastes
WHERE expires_at <= now() OR status = 'burned'
LIMIT 1000;                          -- uses the expires_at index
```

Then call S3 `DeleteObjects` (up to 1,000 keys per call), and **then** delete those rows. Repeat until no rows are left.

> **Why blob first, row second?** If you delete the row first and the S3 call then fails, nothing remembers the blob any more. It **leaks forever**, and you pay for it every month. Deleting the blob first means a failure leaves an expired row behind, which still returns 410 and gets retried on the next run. **Every step is safe to repeat** (idempotent, see [idempotency](../../09-idempotency/idempotency.md)).

**③ S3 lifecycle rules (safety net, not the main mechanism).** S3 can delete objects automatically by **prefix, tag or age in days**, e.g. "delete objects tagged `ttl=7d` 7 days after creation". But:

- It works in **whole days** and runs **asynchronously**. S3 queues expired objects and removes them later, so it can't do "10 minutes".
- It **can't see your database**, so it doesn't know about early deletes, burns or takedowns.
- It's great for catching **orphan blobs** (e.g. "delete anything under `uploads/pending/` older than 1 day").

**Alternative to the sweeper:** partition the `pastes` table by creation month and **drop whole partitions** once everything in them has expired. Dropping a partition is instant, while `DELETE` of millions of rows is slow and leaves bloat behind. This only works cleanly if expiries are bounded (e.g. "never" really means "1 year").

---

## 11. Deep dive 5: large uploads with pre-signed URLs

With a 10 MB limit, sending the content through the write service is **acceptable**: 100 writes/s × 10 KB is tiny. The interviewer may raise the limit ("what if pastes can be 1 GB?") or ask how to keep servers out of the byte path. Then the answer is a **pre-signed URL** (see the [S3 note §9](../../02-object-storage-s3/object-storage-s3.md#9-performance-1-pre-signed-urls)).

![Pre-signed upload flow](images/06-presigned-upload.svg)

1. Client → `POST /pastes {size, expires_in}`. The server inserts a row with `status = 'pending'` and signs an upload URL for `pastes/<uuid>`, valid for 15 minutes.
2. Server → `{key, upload_url}`.
3. Client uploads the bytes **directly to S3**. Our servers never touch them.
4. S3 sends an **`ObjectCreated` event** (or the client calls `POST /pastes/{key}/complete`). The server checks the object's size and sets `status = 'ready'`.

**Details worth saying:**

- **Reads of a pending paste → 404.** Rows stuck in `pending` for over an hour are cleaned up by the sweeper.
- **Enforce the size limit at S3, not just in the client.** A **pre-signed POST** policy can include `content-length-range`. With a pre-signed PUT, sign the exact `Content-Length`. Otherwise anyone holding the URL can upload 5 GB.
- **Huge files:** multipart upload, in parallel parts, with retries per part ([S3 note §10](../../02-object-storage-s3/object-storage-s3.md#10-performance-2-multipart-uploads)).
- **Trade-off:** two round trips and a pending state instead of one simple POST. For a 10 KB average paste that's not worth it, so **say when you'd switch**.

---

## 12. Deep dive 6: burn after reading

"Delete after the first view" sounds trivial. It's actually a **concurrency** problem, the same check-then-act race as the [rate limiter](../02-rate-limiter/rate-limiter.md#7-high-level-design-shared-state-in-redis).

![Burn after reading](images/08-burn-after-read.svg)

**The naive version:** read the row, fetch the blob, show it, then mark it burned. Two people who open the link at the same moment **both** pass the check before either one marks it. In the test, **10 simultaneous readers → 10 saw the secret**.

**The fix: claim it with one atomic, conditional UPDATE.**

```sql
UPDATE pastes SET status = 'burned'
WHERE key = $1 AND status = 'ready'
  AND (expires_at IS NULL OR expires_at > now())
RETURNING s3_key;
```

- The database locks the row, so the two UPDATEs run one after the other. The second one finds `status = 'burned'` and matches **0 rows**.
- 1 row returned → you won: fetch the blob and show it. 0 rows → `404`. In the test, **10 readers → exactly 1**.
- The sweeper deletes the blob later (status `burned` is in its query).
- **Trade-off:** if fetching the blob fails *after* winning, the paste is gone. That's the right failure for this feature, because "at most once" is the promise.

**The trap almost everyone misses: link previews.** Paste the link into Slack, WhatsApp or Teams, and their bot GETs the URL to build a preview card. If a GET burned the paste, **the bot is the one reader** and the real recipient sees 404.

- **Fix:** `GET /pastes/{key}` returns a "Click to reveal" page with **no content** and `Cache-Control: no-store`. The button sends `POST /pastes/{key}/reveal`, which runs the UPDATE.
- Bots don't click buttons, and HTTP says GET must be safe, so prefetchers are allowed to send it freely.
- **Never cache these pastes at the CDN**, otherwise a "one-time" secret gets served to many people from the edge.

---

## 13. Deep dive 7: scale and availability

| Part | How it scales | How it survives failure |
|---|---|---|
| **CDN** | Absorbs read spikes and viral pastes | Many PoPs. If one fails, traffic moves to the next |
| **Read / write services** | Stateless, behind a load balancer, autoscaled. Reads and writes are split so read spikes can't starve writes | Lose a server → the load balancer stops sending to it |
| **Redis** | One node holds the metadata of millions of hot pastes. Add a cluster if needed | Losing it is only **slower** (falls back to Postgres), never incorrect |
| **Postgres** | ~10 writes/s is nothing. Read replicas for cache misses. **Shard by key hash** only when metadata reaches several TB (see [consistent hashing](../../04-consistent-hashing/consistent-hashing.md)) | Primary + synchronous standby for failover, plus backups |
| **S3** | Effectively unlimited. Thousands of requests/s per prefix, and random UUID names spread the load | Designed for **11 nines durability** and 99.99% availability. **Cross-region replication** for disaster recovery |

**Read-your-writes for the creator** (the one consistency requirement):

- **The problem:** the creator gets `201`, opens the link at once, and the read service checks a **replica that hasn't received the row yet**, so they get 404. That's a bad first impression.
- **Option 1:** on a miss, **retry the lookup on the primary** before returning 404. Misses are rare (bad links and guessers), so the primary barely notices. This is the simplest option.
- **Option 2: write-through.** The write service puts the new metadata into Redis right after the INSERT, so the first read hits the cache.
- **S3 is not the problem:** since December 2020 it has **strong read-after-write consistency**. A blob is readable the moment its PUT succeeds.

**Hot keys:** one paste on the front page of Hacker News → the CDN handles it. Without a CDN, an in-process LRU cache on each read server (a few seconds' TTL) protects Redis from one hot key.

---

## 14. Final design

![Final design](images/09-final-design.svg)

**Write path:**

1. Client → API gateway (auth if logged in, **rate limit per IP/user**) → write service.
2. Validate: not empty, ≤ 10 MB.
3. `PUT` the content to S3 as `pastes/<uuid>`.
4. Generate 10 random base62 chars → `INSERT` the row (retry with a new key on a UNIQUE violation).
5. Optionally write the metadata to Redis (read-your-writes). Return `201 {key, url, delete_token}`.

**Read path:**

1. Client → CDN. On a hit, done.
2. Miss → read service → Redis → (miss) Postgres replica → (miss) primary.
3. Missing → `404` (not cached). Expired → `410`. Burn → the reveal page.
4. Otherwise fetch from S3 → `200` with `Cache-Control: s-maxage = min(1 day, time left)`.

**Background:** the sweeper deletes expired, burned and stuck-pending pastes (blob first, then row). An S3 lifecycle rule catches orphans.

---

## 15. Code: a tested mini version

The full file is [pastebin.mjs](pastebin.mjs). Run it with `node pastebin.mjs` (Node 22.5+, for the built-in `node:sqlite` module). SQLite stands in for Postgres, and a small `FakeS3` class with async methods stands in for S3, so the concurrency races are real.

```js
// Keys: 10 random base62 chars from a CSPRNG (randomInt is unbiased)
const randomKey = (len = 10) => Array.from({ length: len }, () => ALPHABET[randomInt(62)]).join('');

// Create: blob first (with its OWN random name), then the row; retry on key collision
const s3Key = `pastes/${randomUUID()}`;
await s3.putObject(s3Key, content);
for (let attempt = 0; attempt < 5; attempt++) {
  const key = keyGen();
  try { insert.run(key, s3Key, size, now, expiresAt, burn); return { status: 201, key }; }
  catch (e) { if (!String(e.message).includes('UNIQUE')) throw e; /* collision: pick another */ }
}

// Read: expiry checked on EVERY read; CDN TTL never outlives the paste
if (row.expires_at !== null && row.expires_at <= now) return { status: 410 };
const cdn = Math.min(86_400, secondsLeft);
headers['Cache-Control'] = `public, max-age=${Math.min(60, cdn)}, s-maxage=${cdn}`;

// Burn after reading: one atomic conditional UPDATE, so exactly one caller wins
UPDATE pastes SET status = 'burned'
WHERE key = ? AND status = 'ready' AND burn_after_read = 1
  AND (expires_at IS NULL OR expires_at > ?)
RETURNING s3_key

// Sweeper: delete blobs (≤ 1,000 per call), THEN rows
await s3.deleteObjects(rows.map((r) => r.s3_key));
for (const r of rows) del.run(r.key);
```

> 📊 **Test results:**
>
> | Check | Result |
> |---|---|
> | 10,000 concurrent creates | **10,000 unique** keys, all 10 chars (e.g. `5Q6QmfN2pc`), content reads back correctly |
> | Forced key collision, **blob named after the key** | Bob gets a 500, and **Alice's paste now shows Bob's text** 😱 |
> | Forced key collision, **blob named with a UUID** | Bob gets a new key after 1 retry, Alice's paste is intact |
> | `Cache-Control` | never: `s-maxage=86400` · 1 h left: `s-maxage=3600` · 30 s left: `max-age=30, s-maxage=30` |
> | After expiry / too big / empty / unknown | `410` / `413` / `400` / `404` |
> | Burn after read, 10 simultaneous readers, **read-then-delete** | **10 of 10** saw the secret |
> | Burn after read, **atomic UPDATE … RETURNING** | **exactly 1 of 10**, then GET → `404` |
> | Sweeper (2,500 expired + 1 burned + 500 live) | removed **2,501** in **3** `DeleteObjects` calls; **0 orphan blobs, 0 rows pointing at missing blobs** |
> | Key-length math | 62¹⁰ = 8.39 × 10¹⁷ · **~2.0** expected collisions over 1.83 B pastes · 1 M guesses find **~0.002** pastes |

---

## 16. Myths you'll hear (and corrections)

Older blog posts and videos about Pastebin often repeat these.

| Claim | Correction |
|---|---|
| "S3 is eventually consistent, so a new paste might 404" | Out of date. S3 has had **strong read-after-write consistency since December 2020** |
| "You can't store big text in a database" | Postgres stores values up to **1 GB** (TOAST). The reasons to use S3 are **cost, backups and memory**, not possibility |
| "Use the MD5 of the content as the key" | Identical pastes collide on purpose (shared expiry/burn/delete), and the key reveals the content to anyone who can guess it. Use content hashes only for **internal** deduplication |
| "Use a counter, then encode it with Hashids/Sqids for privacy" | That's **obfuscation, not security**, as Sqids' docs say. Use random keys from a CSPRNG |
| "S3 lifecycle rules handle expiry" | They work in **whole days**, run asynchronously, and can't see your DB. Check expiry on **read**; lifecycle rules are only a safety net |
| "Use base64 for the keys" | Standard base64 has `+` and `/`, which break URLs. Use **base62** or **base64url** |
| "A pre-signed URL limits the upload size" | A pre-signed PUT allows **any size** unless you sign `Content-Length`. Use a pre-signed POST with `content-length-range` |
| "Pastebin needs a key-generation service like the URL shortener" | With 10 random characters, collisions are ~2 in 5 years. A **PK + retry** is all you need, with no extra service to run |

---

## 17. Follow-up questions interviewers ask

| Question | Good answer |
|---|---|
| **Let users edit pastes?** | Keep content immutable: each edit is a **new blob** + a version row (`paste_versions`). The link shows the latest version. Purge the CDN URL on edit, or put the version in the URL so caches stay correct |
| **Private pastes (owner only)?** | Require auth on the read. `Cache-Control: private, no-store`, so the CDN never shares them. Optionally serve the content via a short-lived pre-signed GET |
| **Password-protected / end-to-end encrypted?** | Encrypt **in the browser** (Web Crypto, AES-GCM) and put the key in the URL **fragment** (`#…`), which browsers never send to the server. The server stores only ciphertext (this is how PrivateBin works). Trade-off: you can't scan for abuse |
| **Abuse: malware, leaked credentials, spam?** | Rate-limit creates, cap sizes, scan new pastes asynchronously (secret patterns, malware hashes), and support reports and takedowns (delete + CDN purge). CAPTCHA for anonymous bursts |
| **Count views?** | Not an `UPDATE views = views + 1` per read (hot rows, and CDN hits never reach you). Use CDN logs or async events → a queue → aggregated counts. Approximate is fine |
| **Deduplicate identical content?** | Name blobs by **content hash** (`sha256/<hash>`) and keep a reference count. Deleting a paste decrements the count, and the blob goes at zero. Saves storage on popular snippets, but adds bookkeeping. Usually not worth it at 18 TB |
| **Search public pastes?** | Out of scope by default. An async indexer → Elasticsearch, **public pastes only** |
| **Multi-region?** | CDN already serves reads globally. Writes go to one primary region. S3 cross-region replication + DB replicas for disaster recovery |
| **Compression?** | Text compresses 3–10×. Store gzip/brotli in S3 and serve with `Content-Encoding`. Cuts storage and bandwidth cost a lot |
| **Very large pastes (GBs)?** | Pre-signed multipart upload, and serve with byte-range requests. The page shows the first N KB plus a "download raw" link |
| **Retry after a timeout creates two pastes?** | An **idempotency key** on `POST /pastes`, so the retry returns the first paste (see [idempotency](../../09-idempotency/idempotency.md)) |

---

## 18. From the frontend's point of view

This question has more frontend surface than most HLD questions. Bring these up and you'll stand out.

- **Never render a paste as HTML: it's an XSS hole.** Insert it as text (`textContent`), and make sure the syntax highlighter escapes its input.
- **Serve raw content from a separate, cookie-less domain** with `Content-Type: text/plain; charset=utf-8` and `X-Content-Type-Options: nosniff`. That way an HTML/JS paste can't run in your main site's origin or read its cookies. GitHub does this with `raw.githubusercontent.com`.
- **Burn-after-read needs a "Click to reveal" interstitial**, so Slack/WhatsApp preview bots don't consume it ([§12](#12-deep-dive-6-burn-after-reading)).
- **Syntax highlighting in the browser**, loaded lazily (Prism, highlight.js, Shiki). It costs the server nothing and works the same from the CDN.
- **Big pastes:** virtualize the line list (render only visible lines). Past ~1 MB, show the first part and a "view raw" link instead of freezing the tab.
- **Check the size on the client before sending** (`new Blob([text]).size` gives bytes, not characters). The server must still enforce it.
- **Disable the "Create" button while pending** and send an idempotency key, so a double-click doesn't create two pastes.
- **Line links** like `#L12` use the URL fragment, so the same CDN-cached page serves them all.
- **End-to-end encryption lives entirely in the frontend:** the key goes in the `#fragment`, and everything is encrypted and decrypted with Web Crypto.
- **Clear expiry UX:** a "Expires in 3 h" badge, and a friendly **410 page** ("This paste expired") instead of a generic 404.

---

## 19. What's expected at each level

| Level | Expectations |
|---|---|
| **Mid-level** | A working design for create + view. Says content should go to object storage with metadata in a DB. Checks expiry. Adds a cache when nudged. Knows keys must be unique |
| **Senior** | Drives it from the URL shortener comparison. Justifies S3 with **numbers** (TB/year). Chooses **random, unguessable keys** and explains why a counter is wrong here. Separates **expiry-on-read from cleanup**. Uses a CDN with TTLs bounded by expiry. Gets the write order (blob then row) right |
| **Staff+** | Brings up the edge cases: **burn-after-read race and link-preview bots**, read-your-writes after replica lag, blob naming vs collisions, cleanup ordering and idempotency, pre-signed upload limits, XSS and raw-domain isolation, abuse/takedown flows with CDN purges, cost (compression, storage classes) |

---

## 20. Common mistakes

| Mistake | Better |
|---|---|
| Storing all the content in the main database "because it's text" | Metadata in the DB, content in S3. Justify it with the TB/year number |
| Saying "databases can't store large values" | They can. The argument is cost, backups and cache pressure |
| Reusing the counter keys from the URL shortener | Unlisted pastes need **random, long** keys from a CSPRNG |
| `Math.random()` or `bytes % 62` for keys | `crypto.randomInt`: unpredictable and unbiased |
| Check-if-key-exists, then insert | Insert and let the primary key reject duplicates; retry |
| Writing the row before the blob | Blob first, then row. Orphans are harmless; dangling rows are not |
| Naming the blob after the paste key | Independent UUID names (or an S3 conditional write) |
| Relying on the cleanup job (or S3 lifecycle) for expiry | Check `expires_at` on **every read**; cleanup only frees storage |
| CDN TTL longer than the paste's remaining life | `s-maxage = min(cap, seconds left)` |
| Deleting the row first in the sweeper | Delete the blob first, so failures are retried instead of leaked |
| Burning a paste on `GET` | Reveal page + `POST`, with an atomic conditional UPDATE |
| Rendering pastes as HTML | Text only; raw content on a separate cookie-less domain |
| Pre-signed uploads with no size limit | `content-length-range` in a POST policy, or a signed `Content-Length` |

---

## 21. Concepts used (links to the topic notes)

| Concept | Where it shows up | Note |
|---|---|---|
| Object storage (S3) | Content blobs, pre-signed uploads, lifecycle rules, durability | [02](../../02-object-storage-s3/object-storage-s3.md) |
| CDN | Serving immutable pastes, `s-maxage`, purges on delete | [01](../../01-cdn/cdn.md) |
| Capacity estimation | 10 GB/day → 18 TB, 100 MB/s peak, key length | [10](../../10-capacity-estimation/capacity-estimation.md) |
| Indexing | PK lookup by key, `expires_at` index for the sweeper | [07](../../07-database-indexing/database-indexing.md) |
| Eventual consistency | Replica lag vs read-your-writes for the creator | [06](../../06-eventual-consistency/eventual-consistency.md) |
| Rate limiting | Abuse of creates, stopping key guessing | [03](../../03-rate-limiting/rate-limiter.md) |
| Idempotency | Safe POST retries, a sweeper that's safe to re-run | [09](../../09-idempotency/idempotency.md) |
| Consistent hashing | Sharding metadata by key later | [04](../../04-consistent-hashing/consistent-hashing.md) |
| Circuit breakers / timeouts | Read service → S3 / Redis calls | [08](../../08-circuit-breaker-retries/circuit-breaker-and-retries.md) |
| URL shortener (Q1) | Keys, caching, 410, read/write split | [Q1](../01-url-shortener/url-shortener.md) |
| Rate limiter (Q2) | The same check-then-act race as burn-after-read | [Q2](../02-rate-limiter/rate-limiter.md) |

---

## 22. Cheat sheet / revision

```text
PATTERN     URL shortener + big payload → metadata in DB, content in S3, reads via CDN
FR          create paste (expiry?, burn after read?) · view paste (page + raw)
NFR         durable · reads <200 ms worldwide · 99.99% · availability > consistency
            (except read-your-writes for the creator) · unguessable links
            1M pastes/day, 10:1 reads, avg 10 KB, max 10 MB
NUMBERS     10 writes/s · 100 reads/s avg (spiky) · 10 GB/day → ~18 TB/5y content
            ~1 TB metadata · S3 ≈ $400/month · peak ~100 MB/s → CDN
ENTITIES    paste (metadata) · paste content (blob) · user
API         POST /pastes → 201 {key, url, delete_token} · 413 too big
            GET /pastes/{key} → 200 · 404 · 410 expired · GET /raw/{key} → text/plain
            POST /pastes/{key}/reveal (burn) · DELETE /pastes/{key}
STORAGE     blob FIRST (name = uuid, not key), row SECOND → orphans harmless, never dangling
KEYS        10 random base62 (CSPRNG, crypto.randomInt) · 62¹⁰ ≈ 8.4e17
            ~2 collisions / 5 years → INSERT + PK + retry · counters/Sqids = guessable ✕
            content hash as key ✕ (shared fate + leaks content)
READS       CDN → read svc → Redis → PG replica → primary → S3
            s-maxage = min(1 day, time left) · burn/private = no-store · don't cache 404s
            purge CDN + delete Redis key on delete
EXPIRY      correctness = check on every read (410) · cleanup = sweeper (index on expires_at,
            DeleteObjects ≤1000, blob then row, idempotent) · S3 lifecycle = days, safety net
UPLOADS     big → pre-signed POST (content-length-range) → S3 event → status ready
BURN        GET = reveal page (bots!) · POST reveal = UPDATE … WHERE status='ready' RETURNING
SCALE       stateless services · Redis loss = slower only · PG primary + replicas, shard by key later
            S3: 11 nines, cross-region replication · read-your-writes: retry on primary / write-through
FRONTEND    never render as HTML (XSS) · raw on cookie-less domain + nosniff · lazy highlighting
            E2E encryption with key in #fragment · virtualize big pastes
```

### The 45-minute plan

| Minutes | Step |
|---|---|
| 0–5 | Requirements. Say "URL shortener + big payload" out loud. Durability and unguessable links |
| 5–8 | Numbers that decide things (10 GB/day → 18 TB, ~1 TB metadata), entities, API |
| 8–15 | High-level design v1 (content in DB), then split: metadata DB + S3, write order |
| 15–22 | **Deep dive: keys.** Why not a counter, 10 random chars, collision math, PK + retry |
| 22–30 | **Deep dive: reads.** CDN + Redis, `s-maxage` bounded by expiry, purges |
| 30–37 | **Deep dive: expiry.** Check on read vs sweeper vs lifecycle, blob-then-row |
| 37–42 | Scale + availability: read-your-writes, S3 durability, replicas |
| 42–45 | One bonus: burn-after-read race *or* pre-signed uploads *or* XSS/raw domain |

### Self-check questions

1. In one sentence, how is Pastebin different from a URL shortener, and what does that change in the design?
2. Why not keep paste content in Postgres? (Give the real reason, not "it can't".)
3. Why must the blob be written before the metadata row? What goes wrong the other way round?
4. Why must the blob's name be independent of the paste key?
5. Why is a counter + base62 key a security problem here but fine for Bitly?
6. How long should a random key be? Show the collision and guessing math.
7. What `Cache-Control` do you send for a paste that expires in 20 minutes? For a burn-after-read paste?
8. Why check expiry on every read if a sweeper deletes expired pastes anyway?
9. In the sweeper, why delete the blob before the row?
10. What are the limits of S3 lifecycle rules for expiry?
11. Two people open a burn-after-read link at the same moment. How do you make sure only one sees it?
12. Why does a Slack link preview break a naive burn-after-read, and how do you fix it?
13. The creator opens their new link and gets 404. Why might that happen, and how do you prevent it?
14. How do you stop a pre-signed upload URL from being used to upload 5 GB?
15. Why serve raw pastes from a separate domain?
