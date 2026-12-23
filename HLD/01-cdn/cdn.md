# CDN (Content Delivery Network): System Design

> **In one line:** a CDN is a worldwide network of servers that **keeps copies of your content close to your users**, so pages load faster, your origin server does less work, and you get security and availability for free.

CDNs date back to the late 1990s, when they were built to speed up static HTML. Today the rule of thumb is: **if you serve HTTP traffic, put a CDN in front of it.**

![Without vs with a CDN](images/01-without-vs-with-cdn.svg)

---

## Table of contents

1. [Explain it simply](#1-explain-it-simply)
2. [The problem: distance is slow](#2-the-problem-distance-is-slow)
3. [Key terms: origin, PoP, edge server](#3-key-terms-origin-pop-edge-server)
4. [Routing users to the closest PoP: DNS vs Anycast](#4-routing-users-to-the-closest-pop-dns-vs-anycast)
5. [Caching at the edge: hit vs miss](#5-caching-at-the-edge-hit-vs-miss)
6. [Controlling the cache: headers, TTL and invalidation](#6-controlling-the-cache-headers-ttl-and-invalidation)
7. [Content optimization at the edge](#7-content-optimization-at-the-edge)
8. [TLS termination: why even dynamic traffic goes through a CDN](#8-tls-termination-why-even-dynamic-traffic-goes-through-a-cdn)
9. [Security: DDoS protection](#9-security-ddos-protection)
10. [Availability](#10-availability)
11. [Pull vs push CDNs](#11-pull-vs-push-cdns)
12. [Interview follow-ups](#12-interview-follow-ups)
13. [More points worth knowing](#13-more-points-worth-knowing)
14. [Common mistakes and misconceptions](#14-common-mistakes-and-misconceptions)
15. [How it connects to other topics](#15-how-it-connects-to-other-topics)
16. [Cheat sheet / revision](#16-cheat-sheet--revision)

---

## 1. Explain it simply

> 🏪 **Think of a supermarket chain.** The **central warehouse** (your origin server) is far away. Instead of every customer driving there, the chain opens **local stores in every city** (PoPs). Each store keeps the popular items on its shelves (the cache).
>
> - Item on the shelf → you buy it immediately (**cache hit**).
> - Not on the shelf → the store orders it from the warehouse, sells it to you, **and keeps a few for the next customer** (**cache miss**).
> - Items have a **best-before date** (TTL). After that, the store checks with the warehouse again.

A CDN does exactly this for your website's files, and on top of that it acts as the **security guard and front door** (TLS, DDoS protection) for your whole site.

---

## 2. The problem: distance is slow

Data travels through cables at a finite speed, and every network round trip between a user and a far-away server costs time. A user in Mumbai talking to a server in Virginia pays roughly 150–250 ms **per round trip**, and loading a page takes many round trips.

Performance directly affects **user engagement and retention**: slow pages lose users.

**Fix:** bring the content **closer to the user**.

---

## 3. Key terms: origin, PoP, edge server

| Term | Meaning |
|---|---|
| **Origin server** | *Your* server (or S3 bucket) that holds the real, original content |
| **PoP (Point of Presence)** | A CDN location, a data center in a city. Big CDNs have **hundreds** worldwide. |
| **Edge server** | A server inside a PoP. It acts as a **reverse proxy with a huge cache**. |

Because there are PoPs everywhere, **every user has a fast edge server nearby**.

> 🧠 **Reverse proxy** = a server that sits *in front of* your servers and receives requests on their behalf. Clients talk to the proxy, never directly to the origin.

---

## 4. Routing users to the closest PoP: DNS vs Anycast

How does a user's request end up at the *nearest* PoP? Two common techniques:

![DNS vs Anycast routing](images/02-routing.svg)

| | **DNS-based routing** | **Anycast** |
|---|---|---|
| IP addresses | Each PoP has **its own** IP | **All** PoPs share **the same** IP |
| Who picks the PoP | The CDN's DNS server looks at where the user is and returns the nearest PoP's IP | The internet's routing (BGP) sends packets to the nearest PoP announcing that IP |
| Failover | Slower: clients and resolvers cache DNS answers until their TTL expires | Fast: a failed PoP stops announcing the IP and traffic flows to the next one |
| Extra strength | Fine control (route by load, cost, health) | Naturally spreads DDoS traffic across all PoPs |

Many CDNs combine both.

---

## 5. Caching at the edge: hit vs miss

![Cache hit and miss](images/03-cache-hit-miss.svg)

1. A user requests `/logo.png`. The request reaches the nearest edge server.
2. **Cache hit:** the edge has a fresh copy and returns it immediately. The origin is not involved.
3. **Cache miss:** the edge fetches the file from the origin, **stores a copy**, and returns it. The next user at that PoP gets a hit.

**Why it matters:**

- Users get responses from a nearby server, so it is **faster**.
- The origin only serves misses, so there is far **less load and bandwidth** on it.
- **Cache hit ratio** (hits ÷ total requests) is the key CDN metric. Higher is better.

### What to cache

| Content | Cache it? |
|---|---|
| JS/CSS bundles, images, fonts, videos | ✅ Yes, for a long time (static, same for everyone) |
| `index.html` | ✅ Briefly, or revalidate each time (it points to the latest bundles) |
| Public API responses (product list, blog posts) | ✅ Often, with a short TTL |
| Personalised responses (`/me`, cart, account) | ❌ No. Pass straight through to the origin. |

---

## 6. Controlling the cache: headers, TTL and invalidation

The origin tells the CDN (and browsers) **how long** content may be cached with HTTP headers.

```http
# Hashed static assets: cache for a year, never revalidate
Cache-Control: public, max-age=31536000, immutable

# index.html: always check with the server before reusing
Cache-Control: no-cache

# API response: browser caches 60 s, CDN caches 5 min, may serve stale while refreshing
Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=30

# Private data: never store in shared caches
Cache-Control: private, no-store
```

| Directive | Meaning |
|---|---|
| `max-age=N` | Fresh for N seconds (browser and CDN) |
| `s-maxage=N` | Like `max-age`, but only for **shared caches** (the CDN). Overrides `max-age` there. |
| `no-cache` | May store, but must **revalidate** with the origin before each use (cheap `304 Not Modified` if unchanged) |
| `no-store` | Don't store at all |
| `private` | Only the user's browser may cache it, not the CDN |
| `immutable` | Content at this URL will never change; don't even revalidate |
| `stale-while-revalidate=N` | Serve the old copy for up to N s while fetching a fresh one in the background |

### Getting new versions out: invalidation

The hard part of caching is updating content. Two approaches:

1. **Purge / invalidate:** tell the CDN to drop a URL (or path pattern) from every PoP. It works, but it takes time to propagate and some CDNs charge for it.
2. **Versioned file names (preferred for assets):** put a content hash in the file name.

![Cache busting with versioned file names](images/07-cache-busting.svg)

> 💡 Frontend build tools (Vite, webpack, Next.js) already emit hashed names like `app.3f9a1c.js`. Cache those forever, and keep `index.html` on `no-cache`.

### Cache key

The CDN stores each response under a **cache key**, usually *host + path + query string*. Watch out for:

- Random query params (`?utm_source=…`, `?t=123`) create many keys for the same file, which lowers the hit ratio. Configure the CDN to ignore them.
- `Vary` headers (e.g. `Vary: Accept-Encoding`) store separate copies per header value.

---

## 7. Content optimization at the edge

A modern CDN can also **transform** content on the fly:

- **Minify** JavaScript and CSS bundles.
- **Convert images** from old formats (JPEG/PNG) to modern ones (**WebP, AVIF**), and resize them per device.
- **Compress** text responses (gzip, Brotli).

The origin stays simple, and users download fewer bytes.

---

## 8. TLS termination: why even dynamic traffic goes through a CDN

Every HTTPS connection starts with **handshakes**:

- **TCP handshake:** 1 round trip
- **TLS 1.2 handshake:** 2 more round trips (TLS 1.3 cuts this to 1)

If the server is far away, each of those round trips is slow. A CDN **terminates TLS at the edge**: the user's encrypted connection ends at the nearby edge server.

![TLS termination](images/04-tls-termination.svg)

- The handshake round trips happen over the **short hop** (user → nearby edge).
- The edge keeps **already-open, warm connections** to the origin and reuses them, so there is no new handshake to the origin for every user.

That's why many apps send even **dynamic, uncacheable** traffic (API calls) through a CDN: connections get set up faster, even when nothing is cached.

---

## 9. Security: DDoS protection

A **DDoS** (Distributed Denial of Service) attack floods a site with traffic from thousands of machines (a botnet) until it can't serve real users.

![DDoS protection](images/05-ddos.svg)

- CDNs have **enormous total network capacity**, far bigger than most attackers can generate.
- With **Anycast**, each bot's traffic goes to the PoP nearest *that bot*, so the attack is **spread over hundreds of PoPs** instead of hitting one site.
- Each PoP filters its share. Only clean traffic reaches the origin.
- The origin's real IP is hidden behind the CDN, so attackers can't easily bypass it.

Most CDNs also offer a **WAF** (Web Application Firewall), bot detection and rate limiting at the edge.

---

## 10. Availability

A CDN is **highly distributed by design**:

- Content is copied to **many PoPs**. If one edge server or a whole PoP fails, users are routed to another one.
- It can withstand far more hardware failures than a single origin cluster.
- Many CDNs can keep **serving stale cached content if the origin is down** (e.g. `stale-if-error`).

![CDN benefits summary](images/06-cdn-benefits.svg)

---

## 11. Pull vs push CDNs

| | **Pull CDN** (most common) | **Push CDN** |
|---|---|---|
| How content gets to the edge | The edge fetches from the origin **on the first miss** | **You upload** content to the CDN ahead of time |
| Good for | Websites and APIs with lots of content and changing traffic | Large, rarely changing files (big downloads, video libraries) |
| Downside | The first request at each PoP is slow (a miss) | You manage uploads and storage yourself |

---

## 12. Interview follow-ups

**When would you NOT use a CDN?** Mostly internal traffic (service to service inside one data center), or strict data-residency rules that a CDN's locations can't meet. For public HTTP traffic, the answer is almost always to use one.

**How do you serve private files (paid videos, user uploads) through a CDN?** Use **signed URLs or signed cookies**: the app issues a URL that is valid for a short time, and the edge checks the signature before serving.

**How do you update a file that's cached everywhere?** Prefer versioned file names. Otherwise purge it, or use short TTLs for content that changes often.

**What does a typical setup look like?** Static site in an **S3 bucket** (origin) → **CloudFront** (or Cloudflare, Fastly, Akamai) in front → users. API servers can sit behind the same CDN with caching turned off for dynamic routes.

**What is the "thundering herd" on a miss?** When a popular object expires, many simultaneous misses all hit the origin. CDNs use **request collapsing** (one fetch, many waiters) and **origin shield** (an extra cache layer between the PoPs and the origin) to prevent it.

---

## 13. More points worth knowing

### Metrics to watch

| Metric | What it tells you |
|---|---|
| **Cache hit ratio** | % of requests served from the edge. Static assets should be well above 90%. |
| **TTFB** (time to first byte) | How fast the first byte arrives. Drops a lot with a CDN. |
| **Origin offload / egress** | Bytes the origin no longer has to send, which means lower cost. |

### Edge computing

Modern CDNs can run **your code at the edge** (Cloudflare Workers, CloudFront Functions / Lambda@Edge, Vercel/Netlify edge functions):

- Redirects, A/B tests, auth checks, header rewrites
- Personalising a cached page (e.g. swap in the user's country or language)
- Answering simple API calls without ever reaching the origin

### Video streaming is a CDN workload

Netflix and YouTube split videos into **small chunks** (HLS/DASH segments a few seconds long). Each chunk is a normal cacheable file, so popular videos come almost entirely from the edge. Netflix even places its own cache servers **inside ISPs** (Open Connect).

### Frontend checklist

- Hashed asset names (`app.3f9a.js`) with `Cache-Control: public, max-age=31536000, immutable`
- `index.html` with `Cache-Control: no-cache`
- Images in WebP/AVIF, sized per device (or let an image CDN do it)
- Use HTTP/2 or HTTP/3 (most CDNs enable this for you)

---

## 14. Common mistakes and misconceptions

| Mistake / myth | Reality |
|---|---|
| "CDN is only for images and JS." | Even uncacheable API traffic benefits (TLS at the edge, warm origin connections, DDoS protection). |
| Caching personalised responses | A cached `/account` page can show **one user's data to another**. Mark them `private` / `no-store`, and never cache responses with `Set-Cookie`. |
| Long TTL on `index.html` | Users keep loading old HTML that points to old bundles after a deploy. |
| Purging on every deploy instead of versioning | Purges are slow to propagate and sometimes cost money. Hashed file names are instant and safe. |
| Random query strings (`?v=123`, `utm_*`) on assets | Each variant is a separate cache key, so the hit ratio collapses. |
| Origin still reachable directly | Attackers bypass the CDN and its DDoS protection. Only allow traffic from the CDN (e.g. S3 + CloudFront Origin Access Control, or firewall rules). |
| "The CDN keeps my files forever." | Edges **evict** rarely used objects even before the TTL. The origin must always have the real copy. |

## 15. How it connects to other topics

- **Object storage (S3):** the classic static-site setup is an **S3 bucket as the origin with CloudFront in front**. Users get faster downloads, and you pay less than S3 internet egress (see [object storage](../02-object-storage-s3/object-storage-s3.md)).
- **Rate limiting:** CDNs can enforce rate limits **at the edge**, stopping abusive traffic far from your servers (see [rate limiting](../03-rate-limiting/rate-limiter.md)).
- **Consistent hashing:** used inside PoPs and by CDNs like Akamai to decide **which server caches which object** (see [consistent hashing](../04-consistent-hashing/consistent-hashing.md)).
- **WebSockets:** CDNs can proxy WebSocket connections (TLS at the edge and DDoS protection) but **cannot cache** the messages (see [WebSockets](../05-websockets/websockets.md)).

---

## 16. Cheat sheet / revision

```text
WHAT       Global network of edge servers caching content close to users
TERMS      Origin (your server) · PoP (CDN location) · Edge server (reverse proxy + cache)
ROUTING    DNS-based: PoP-specific IPs, DNS picks nearest  (fine control, slower failover)
           Anycast: one IP everywhere, BGP picks nearest   (fast failover, spreads DDoS)
CACHING    hit → serve from edge · miss → fetch origin, store, serve
           control with Cache-Control: max-age, s-maxage, no-cache, no-store, private, immutable
           new versions → hashed filenames (app.3f9a.js) > purging
OPTIMIZE   minify JS/CSS · images → WebP/AVIF · gzip/Brotli
TLS        terminate at edge → handshakes over the short hop + warm origin connections
           → even dynamic API traffic benefits
SECURITY   huge capacity + Anycast spreads DDoS · hides origin · WAF
AVAILABILITY  many PoPs · failover · serve stale if origin is down
RULE       Serving HTTP traffic? Use a CDN.
```

### 30-second interview answer

> "A CDN is a network of edge servers in hundreds of PoPs worldwide. Users are routed to the nearest PoP via DNS-based routing or Anycast. Each edge server is a reverse proxy with a large cache: hits are served locally, misses are fetched from the origin and cached according to `Cache-Control`. That cuts latency and origin load. Edges also terminate TLS close to the user, which speeds up even dynamic traffic, and the CDN's huge Anycast capacity absorbs DDoS attacks. For deployments I'd use content-hashed asset names with long TTLs and keep `index.html` on `no-cache`."

### Self-check questions

1. What is the difference between a PoP and an edge server?
2. DNS-based routing vs Anycast: which fails over faster, and why?
3. What happens on a cache miss? Why does the hit ratio matter?
4. Why do apps send *uncacheable* API traffic through a CDN?
5. You deployed a new `app.js` but users still get the old one. Why, and how do you prevent it?
