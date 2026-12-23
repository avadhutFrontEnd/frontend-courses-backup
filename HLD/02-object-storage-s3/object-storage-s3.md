# Object Storage (Amazon S3): System Design

> **In one line:** an object store such as **Amazon S3** is a cheap, practically unlimited place to keep **big, immutable files** (images, videos, pastes, backups, data-lake files). You **write them once and read them many times**, by key, over HTTP.

Google Cloud Storage and Azure Blob Storage are the same idea from the other cloud providers. All are **fully managed**: you never add servers or disks yourself.

---

## Table of contents

1. [Explain it simply](#1-explain-it-simply)
2. [Why not a database or a file system?](#2-why-not-a-database-or-a-file-system)
3. [The object model: buckets, keys, objects](#3-the-object-model-buckets-keys-objects)
4. [How it works inside (high level)](#4-how-it-works-inside-high-level)
5. [Durability: replication vs erasure coding](#5-durability-replication-vs-erasure-coding)
6. [Availability zones vs regions](#6-availability-zones-vs-regions)
7. [Example design: Pastebin](#7-example-design-pastebin)
8. [Consistency model](#8-consistency-model)
9. [Performance 1: pre-signed URLs](#9-performance-1-pre-signed-urls)
10. [Performance 2: multipart uploads](#10-performance-2-multipart-uploads)
11. [Performance 3: prefix partitioning](#11-performance-3-prefix-partitioning)
12. [Performance 4: parallel byte-range reads](#12-performance-4-parallel-byte-range-reads)
13. [Pricing (it shapes real designs)](#13-pricing-it-shapes-real-designs)
14. [Interview follow-ups](#14-interview-follow-ups)
15. [More points worth knowing](#15-more-points-worth-knowing)
16. [Common mistakes and misconceptions](#16-common-mistakes-and-misconceptions)
17. [How it connects to other topics](#17-how-it-connects-to-other-topics)
18. [Cheat sheet / revision](#18-cheat-sheet--revision)

---

## 1. Explain it simply

> 🧥 **Think of a giant coat check.** You hand over a sealed box (your file) and say which ticket number it goes under (the **key**). Later, anyone with that ticket number gets the exact box back.
>
> - You **can't open the box and change one thing**. To update it, you hand in a whole new box under the same ticket.
> - The coat check doesn't care what's in the box, and it **can't search inside boxes** for you. If you need to find "all boxes owned by Bob", keep your own list (a database).
> - It has effectively **unlimited space** and charges a little per box per month, **plus a fee every time someone carries a box out of the building** (egress).

That's object storage: **dumb, enormous, durable and cheap**, which is exactly why it scales.

---

## 2. Why not a database or a file system?

Many systems store **large files that never change after upload**: profile photos, videos, paste contents, logs, backups, Parquet files for analytics.

| Option | Why it is a poor fit for big immutable files |
|---|---|
| **Database** (Postgres, MySQL, DynamoDB) | Built for **small rows that change often**, with indexes, transactions and fine-grained updates. Large blobs bloat it, slow backups and replication, and cost far more per GB. |
| **Distributed file system** (HDFS / Hadoop) | Supports extra features (appending to files, running computation on the storage nodes for data locality) that make it harder to scale and more expensive. Older HDFS designs also scale out less well. |
| **Object store** (S3) ✅ | Does **less**: whole-file writes, no appends, no in-place edits, no compute. Doing less is what lets it be **massively scalable, very durable and cheap**. |

> 🧠 **Remember:** *objects are immutable.* To "change" an object you upload a whole new version that replaces it.

---

## 3. The object model: buckets, keys, objects

![Object model](images/01-object-model.svg)

| Term | Meaning |
|---|---|
| **Bucket** | Top-level container, lives in **one region**, globally unique name |
| **Key** | The object's full name, e.g. `pastes/2026/abc123.txt` |
| **Object** | Data (bytes) + metadata (content type, size, ETag, custom tags) |

**There are no real folders.** The namespace is **flat**: `pastes/2026/` is just part of the key string. Consoles *display* `/` as folders for convenience. Prefixes still matter for performance (section 10).

Basic operations over HTTP: `PUT` (upload), `GET` (download, optionally a byte range), `DELETE`, `HEAD` (metadata only), `LIST` (keys by prefix).

**Size limits:** up to **5 GB** in a single `PUT`. Bigger objects need **multipart upload**. The maximum object size used to be **5 TB** (the number most videos quote) and was raised to **50 TB** in December 2025.

---

## 4. How it works inside (high level)

AWS doesn't publish S3's internals, but Dropbox described its in-house object store (**Magic Pocket**), and S3 almost certainly follows the same general shape:

![Object store architecture](images/02-architecture.svg)

1. **Front end:** authenticates the request and routes it.
2. **Metadata layer:** a huge **partitioned key-value store** mapping each key to *which storage nodes hold its pieces*. Because everyone's keys live here, it is **partitioned by key prefix**, and it is usually the throughput bottleneck.
3. **Storage nodes:** lots of cheap, dense disks (often special hardware) holding the actual bytes, spread across **availability zones**.

The core design choice is **keeping metadata (small, looked up constantly) apart from data (huge, rarely touched)**. Your own systems should do the same (section 6).

> ℹ️ Unlike HDFS, you can't run computation *on* the storage nodes. With fast modern networks that matters less every year.

---

## 5. Durability: replication vs erasure coding

Disks die all the time at this scale, so every object must survive hardware failures.

- **Replication:** store full copies on 2–3 disks. Simple and fast to read, but 2–3× the storage.
- **Erasure coding:** split the file into pieces and add some **parity** pieces computed from them. Any missing piece can be rebuilt from the others. It costs much less storage for the same (or better) safety.

![Erasure coding](images/03-erasure-coding.svg)

**Why it works:** XOR-ing a value twice cancels out, so `B ⊕ (A ⊕ B) = A`.

| | Storage overhead | Survives | Read / rebuild speed |
|---|---|---|---|
| 2 replicas | 2× | 1 failure | Fast |
| 3 replicas | 3× | 2 failures | Fast |
| Erasure coding (e.g. 2 data + 1 parity) | 1.5× | 1 failure | Slower (may need to decode) |

Erasure coding suits S3 well because **objects are immutable**: parity is computed once at write time and never needs updating. S3's goal is **cheap storage at huge scale**, not the lowest latency, so slightly slower reads are an acceptable price. S3 Standard is designed for **99.999999999% (11 nines) durability**.

---

## 6. Availability zones vs regions

![AZs vs regions](images/04-az-vs-region.svg)

| | Availability zone (AZ) | Region |
|---|---|---|
| What | One or more data centers | A geographic area with several AZs (e.g. `ap-south-1` = Mumbai) |
| Distance | AZs in a region are close, with low latency between them | Regions are far apart |
| S3 behaviour | S3 Standard **automatically** stores data across **≥ 3 AZs** | A bucket lives in **one** region. Other regions only get a copy if you enable **Cross-Region Replication**, and you pay extra for it. |

S3 is a **regional** service: AZ failures are handled for you, but surviving a full **region** outage costs extra.

---

## 7. Example design: Pastebin

Pastebin lets users save a block of text (possibly gigabytes) and share a short link such as `pastebin.com/abc`.

![Pastebin with S3](images/06-pastebin.svg)

**Write path**

1. The client asks the app server for an upload URL (a **pre-signed URL**, section 8).
2. The client uploads the paste **directly to S3**.
3. The app saves a small **metadata row** in its own database: `id → s3_key, owner, created_at, expires_at`.

**Read path**

1. Look up `abc` in the DB and get the S3 key (fast, tiny).
2. The client downloads the content straight from S3 (a pre-signed GET, or better, through a **CDN**).

> ✅ **Rule:** big immutable blobs go in the **object store**. The small, queryable facts about them (owner, title, expiry, tags) go in a **database**. Never try to search or list your way through S3 for app queries.

The same pattern works for profile pictures, YouTube videos, Dropbox files and Instagram photos.

---

## 8. Consistency model

![Consistency](images/11-consistency.svg)

- **Strong read-after-write consistency** (since December 2020): once a `PUT` succeeds, **every** following `GET` or `LIST`, from any client, sees the new data. Older material saying "S3 is eventually consistent" is out of date.
- **Concurrent writes to the same key:** if two `PUT`s overlap in time, the last one S3 applies wins, and you can't predict which. There is no locking.
- **Need protection?** S3 now supports **conditional writes**:
  - `If-None-Match: *`: only create the object if the key doesn't exist yet.
  - `If-Match: <ETag>`: only overwrite if the object hasn't changed since you read it.
  - If the condition fails, S3 returns `412 Precondition Failed`.

---

## 9. Performance 1: pre-signed URLs

**Problem:** writing to a bucket requires AWS credentials. If the **server** uploads on the user's behalf, every byte of every file passes through your servers, wasting bandwidth, memory and money.

**Fix:** the server hands the client a **pre-signed URL**: a normal S3 URL plus a signature made with the server's credentials. It allows **one operation on one key for a limited time**.

![Pre-signed URLs](images/05-presigned-url.svg)

Server (Node.js, AWS SDK v3):

```js
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const s3 = new S3Client({ region: 'ap-south-1' });

app.post('/uploads', requireAuth, async (req, res) => {
  const key = `pastes/${crypto.randomUUID()}.txt`;
  const command = new PutObjectCommand({ Bucket: 'my-pastebin-prod', Key: key, ContentType: 'text/plain' });
  const url = await getSignedUrl(s3, command, { expiresIn: 900 }); // 15 minutes
  res.json({ url, key });
});
```

Browser:

```js
const { url, key } = await fetch('/uploads', { method: 'POST' }).then((r) => r.json());
await fetch(url, { method: 'PUT', body: file, headers: { 'Content-Type': 'text/plain' } });
// then tell your API "upload done" with the key, so it saves the metadata row
```

Downloads work the same way with a pre-signed `GET` URL, for example for private files.

> 🔒 The client never sees your AWS keys. The URL only works for that key and that method, until it expires.

---

## 10. Performance 2: multipart uploads

A single `PUT` tops out at **5 GB**, and one huge request is fragile: if it fails at 90%, you start over. **Multipart upload** splits the file into parts.

![Multipart upload](images/07-multipart-upload.svg)

**The API (3 steps):**

1. **`CreateMultipartUpload`** → S3 returns an `UploadId`.
2. **`UploadPart`** for each part (`UploadId` + part number 1…10,000) → S3 returns each part's **ETag** (a checksum).
3. **`CompleteMultipartUpload`** with the list of `{partNumber, ETag}` → S3 checks the parts and joins them into one object.

**Why use it** (AWS recommends it for anything over ~100 MB):

| Benefit | Why |
|---|---|
| **Faster** | Parts upload **in parallel** and land on different storage nodes |
| **Resumable** | A failed part is retried on its own; you can pause after 25 of 100 parts and resume later |
| **Streaming** | You can start uploading **before the file is finished** (e.g. a live recording) |
| **Big objects** | Required for anything over 5 GB |

Limits: each part is 5 MiB–5 GiB (the last part can be smaller), with at most 10,000 parts. In Node, `@aws-sdk/lib-storage`'s `Upload` class does all of this for you.

> 💰 Unfinished multipart uploads keep their parts, and you **pay for them**. Add a lifecycle rule to abort incomplete uploads after a few days.

---

## 11. Performance 3: prefix partitioning

Remember: the metadata layer is **partitioned by key prefix**. S3 promises at least this throughput **per partitioned prefix**:

- **3,500** `PUT` / `COPY` / `POST` / `DELETE` requests per second
- **5,500** `GET` / `HEAD` requests per second

There is **no limit on the number of prefixes**, so spreading keys across more prefixes multiplies your total throughput.

![Prefix partitioning](images/08-prefix-partitioning.svg)

- S3 **splits partitions automatically** as load grows, but scaling takes time, and you may see `503 Slow Down` errors meanwhile.
- If throughput is too low, **change your key naming** so traffic spreads across prefixes (e.g. add a short hash or shard ID near the start of the key).

---

## 12. Performance 4: parallel byte-range reads

Uploads aren't the only thing you can parallelize. A `GET` can ask for **part of an object** with the HTTP `Range` header:

```http
GET /big-dataset.parquet
Range: bytes=0-1048575
```

![Byte-range reads](images/09-byte-range.svg)

- **Parallel downloads:** open several connections, each fetching a different byte range, and join the pieces on the client.
- **Read only what you need:** fetch just a Parquet file's footer, or seek to the middle of a video, without downloading the whole object.

In general, **many parallel connections** beat one big one for S3 throughput.

---

## 13. Pricing (it shapes real designs)

Interviews often ignore cost, but in practice **S3 pricing drives a lot of architecture decisions**.

![Data transfer pricing](images/10-pricing.svg)

| What you pay for | Rough size (S3 Standard, us-east-1, check AWS's pricing page for current values) |
|---|---|
| **Storage** | ~$0.023 per GB per month |
| **Write-type requests** (`PUT`, `COPY`, `POST`, `LIST`) | ~$0.005 per 1,000, about **10× more than reads** |
| **Read requests** (`GET`) | ~$0.0004 per 1,000 |
| **Data in** (uploads from anywhere) | **Free** |
| **Data out to EC2/Lambda in the same region** | **Free** |
| **Data out to another AWS region** | ~$0.02 per GB |
| **Data out to the internet** | ~$0.09 per GB (first 100 GB/month free). Often the **biggest** line on the bill. |

**How this shapes designs:**

- Built for **write-rarely, read-often**: reads are cheap, writes cost more.
- **Internet egress is expensive.** Instead of sending clients huge raw files, process the data on servers **in the same region**, filter it down, and send only the result. For popular public files, put a **CDN** in front (CloudFront → S3 transfer is free, and CDN egress is cheaper and cached).
- **Multi-region resilience costs real money:** cross-region replication means paying for storage twice plus transfer.

### Storage classes

| Class | Use for | Trade-off |
|---|---|---|
| **S3 Standard** | Frequently accessed data | Default; highest storage price |
| **Standard-IA / One Zone-IA** | Infrequently accessed data (backups) | Cheaper storage, per-GB retrieval fee; One Zone keeps a single AZ |
| **Intelligent-Tiering** | Unknown or changing access patterns | Moves objects between tiers automatically |
| **Glacier (Instant / Flexible / Deep Archive)** | Archives, compliance, "keep 7 years, rarely read" | Very cheap storage; retrieval takes milliseconds to hours, and costs extra |
| **S3 Express One Zone** | Latency-sensitive hot data | Single-digit ms latency, one AZ, higher price |

**Lifecycle rules** move objects between classes automatically, e.g. "after 30 days → Standard-IA, after 1 year → Glacier Deep Archive, after 7 years → delete".

---

## 14. Interview follow-ups

**When should I reach for S3 in a design?** Any large, immutable blob: media, user uploads, paste content, static website assets, logs, backups, ML datasets, data-lake files (Parquet). Pair it with a database for metadata and a CDN for delivery.

**How do I serve private user files?** Keep the bucket private. After checking permissions, the app issues short-lived **pre-signed GET URLs** (or CloudFront signed URLs).

**How do I process files after upload?** S3 can emit **event notifications** (to SQS, SNS, Lambda or EventBridge) when an object is created. Example: an upload triggers a Lambda that makes thumbnails or transcodes a video.

**Is S3 a database?** No. There are no queries, indexes or partial updates, and `LIST` is slow and paginated. Keep anything you need to search in a database.

**Versioning?** Enable **bucket versioning** to keep every version of each key. This protects against accidental overwrites and deletes, but you pay for every version stored.

---

## 15. More points worth knowing

### Security basics

- **Block Public Access** is on by default for new buckets. Keep it on unless the bucket truly hosts public content, and even then prefer serving through a CDN.
- Grant access with **IAM roles and bucket policies**, never with long-lived access keys embedded in apps.
- **Encryption at rest is automatic:** since January 2023, S3 encrypts every new object by default (SSE-S3). Use SSE-KMS when you need control over the keys.
- Many data leaks in the news come from **a misconfigured public bucket**, not from an S3 bug.

### S3 is not a file system

| File system operation | In S3 |
|---|---|
| Rename / move a file | **Copy + delete**: slow and costly for big objects or many files |
| Append to a file | Not possible: upload a new object |
| Edit part of a file | Not possible: rewrite the whole object |
| List a folder | `LIST` by prefix, paginated, 1,000 keys per page, and it costs money |

### Many small files are expensive

Requests are billed per call, so **millions of tiny objects** can cost more in requests than in storage. Batch small records into larger files (e.g. Parquet for analytics), or keep them in a database.

---

## 16. Common mistakes and misconceptions

| Mistake / myth | Reality |
|---|---|
| Uploading through your API server | It wastes your bandwidth and memory. Use pre-signed URLs. |
| Using `LIST` to power app features ("show my files") | Slow, paginated and billed per request. Keep metadata in a database. |
| Serving popular files straight from S3 to the internet | Egress is the expensive part. Put a CDN in front. |
| Public bucket "just for testing" | One of the most common causes of data leaks. Keep Block Public Access on. |
| "S3 is eventually consistent." | Out of date. It has been strongly consistent for read-after-write since 2020. |
| Treating it like a disk (renames, appends, partial edits) | Objects are immutable. Design around whole-object writes. |
| Forgetting lifecycle rules | Old logs, versions and abandoned multipart parts pile up on the bill. |
| Expecting database-like latency | Typical first-byte latency is tens of milliseconds. Cache hot data, or use S3 Express One Zone or a cache. |

## 17. How it connects to other topics

- **CDN:** S3 is the most common **CDN origin**. Static sites, images and video chunks live in S3 and are served through CloudFront or another CDN (see [CDN](../01-cdn/cdn.md)).
- **Consistent hashing:** S3 partitions its metadata **by key range (prefix)**, while Dynamo-style stores **hash** keys onto a ring. Compare the trade-offs: range keeps `LIST` fast but risks hot prefixes, hashing spreads load but loses ordering (see [consistent hashing](../04-consistent-hashing/consistent-hashing.md)).
- **Rate limiting:** S3's per-prefix request limits are a rate limiter, and `503 Slow Down` is its "429". Clients should back off and retry (see [rate limiting](../03-rate-limiting/rate-limiter.md)).
- **WebSockets:** in chat apps, upload attachments to S3 with a pre-signed URL and send only the **link** over the socket (see [WebSockets](../05-websockets/websockets.md)).

---

## 18. Cheat sheet / revision

```text
WHAT        Object store: big IMMUTABLE blobs, write once / read many, by key over HTTP
MODEL       bucket (one region) → objects = key + data + metadata · FLAT namespace ("/" is just a char)
LIMITS      single PUT ≤ 5 GB · multipart up to 10,000 parts · max object 50 TB (was 5 TB before Dec 2025)
INSIDE      front end → metadata KV store (partitioned by prefix) → cheap storage nodes across ≥3 AZs
DURABILITY  erasure coding (data + parity, e.g. 1.5× instead of 3×) → 11 nines
CONSISTENCY strong read-after-write · concurrent writes = last applied wins · conditional writes (412)
PATTERN     blob in S3 + metadata row in your DB (+ CDN for delivery)
PERF        pre-signed URLs (client ↔ S3 directly)
            multipart upload (parallel, resumable, >100 MB)
            spread keys over prefixes (3,500 writes / 5,500 reads per sec per prefix)
            parallel byte-range GETs
COST        storage/GB · writes ≈10× reads · IN free · same-region free · cross-region $$ · internet $$$
            storage classes + lifecycle rules (Standard → IA → Glacier)
```

### 30-second interview answer

> "For large immutable files I'd use an object store like S3: effectively unlimited, very durable thanks to erasure coding across availability zones, and cheap. The app database only stores metadata such as owner, title and the S3 key. Clients upload and download **directly** to S3 with **pre-signed URLs**, so our servers never handle the bytes, and large files use **multipart upload** for parallel, resumable transfers. S3 is strongly consistent for read-after-write. For read-heavy public content I'd add a CDN, both for latency and because internet egress from S3 is expensive. Old data moves to cheaper storage classes like Glacier via lifecycle rules."

### Self-check questions

1. Why is a database a bad place for 2 GB video files? Why is S3 a good one?
2. Is `photos/2026/cat.jpg` stored in a folder called `photos`? Why do prefixes still matter?
3. Explain how `A`, `B` and `A ⊕ B` let you survive losing one disk, with only 1.5× storage.
4. Walk through a pre-signed URL upload. Who holds the AWS credentials?
5. What are the three API calls of a multipart upload, and why use it for a 500 MB file?
6. Why might a team filter data on EC2 instead of letting users download raw S3 files?
