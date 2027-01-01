# System design questions: basic to advanced

Practise these in order. Give yourself 40–45 minutes each. Draw the architecture, explain decisions, and discuss bottlenecks and trade-offs. Try the problem on paper before watching any solution.

Use this structure every time:

1. Requirements (functional and non-functional)
2. Scale estimation (users, QPS, storage, bandwidth)
3. API design
4. Database / data model
5. High-level architecture
6. Deep dives that the problem needs (cache, queue, WebSockets, CDN, and so on)
7. Scalability, reliability, and bottlenecks

---

## Basic

Start here. One clear core problem each. Good for applying fundamentals from the video.

| # | System | Focus | Video |
| --- | --- | --- | --- |
| 1 | URL Shortener | Hashing, redirects, unique IDs, basic DB and cache | ⭐ [Hello Interview: Design Bitly](https://www.youtube.com/watch?v=iUU4O1sWtJA) |
| 2 | Rate Limiter | Counters, windows, Redis, abuse protection | ⭐ [Hello Interview: Distributed Rate Limiter](https://www.youtube.com/watch?v=MIJFyUPG4Z4) |
| 3 | Pastebin / text paste service | Short-lived storage, expiry, read-heavy traffic | [System Design: Pastebin](https://www.youtube.com/watch?v=9wAj-5IMdyU) ⚠️ · [System Design Mock Interview: Design Pastebin](https://www.youtube.com/watch?v=a2UEfsGzNUw) ⚠️ |
| 4 | Key-value store | Put/get, replication basics, consistency choices | [TechPrep: Design a Distributed Key-Value Store](https://www.youtube.com/watch?v=Uqk7IQFS-Eo) (used for the Q4 note) · [System Design Interview: Distributed Key Value Store](https://www.youtube.com/watch?v=PRxiPa4LVos) ⚠️ |

---

## Intermediate

More moving parts. Caching, queues, and fan-out start to matter.

| # | System | Focus | Video |
| --- | --- | --- | --- |
| 5 | Notification System | Fan-out, queues, email/SMS/push, retries, idempotency | [Notification Service at Scale (1 Billion/Day)](https://www.youtube.com/watch?v=lQar05ZOq7g) ⚠️ |
| 6 | News Feed | Fan-out on write vs read, ranking, timeline storage | ⭐ [Hello Interview: Design FB News Feed](https://www.youtube.com/watch?v=Qj4-GruzyDU) |
| 7 | Instagram (photos) | Object storage, CDN, feed, likes/comments | [IGotAnOffer: Design Instagram (ex-Meta engineer)](https://www.youtube.com/watch?v=DXpJCh5_KT4) · feed part: ⭐ [Hello Interview: News Feed](https://www.youtube.com/watch?v=Qj4-GruzyDU) |
| 8 | Twitter / X (posts + timeline) | High write rate, fan-out, hot users | [NeetCode: Design Twitter](https://www.youtube.com/watch?v=o5n85GRKuzk) · fan-out: ⭐ [Hello Interview: News Feed](https://www.youtube.com/watch?v=Qj4-GruzyDU) |
| 9 | Dropbox / Google Drive (file storage) | Chunking, object storage, sync, metadata DB | ⭐ [Hello Interview: Design Dropbox / Google Drive](https://www.youtube.com/watch?v=_UZ1ngy-kOI) |
| 10 | Web crawler | Queues, politeness, dedup, URL frontier | ⭐ [Hello Interview: Design a Web Crawler](https://www.youtube.com/watch?v=krsuaUp__pM) |

---

## Advanced

Real-time, media, maps, or heavy scale. Use after the intermediate set feels comfortable.

| # | System | Focus | Video |
| --- | --- | --- | --- |
| 11 | WhatsApp / chat | WebSockets, message delivery, receipts, groups, online status | ⭐ [Hello Interview: Design WhatsApp](https://www.youtube.com/watch?v=cr6p0n0N-VA) |
| 12 | YouTube | Upload pipeline, transcoding, CDN, recommendations at a high level | ⭐ [Hello Interview: Design YouTube](https://www.youtube.com/watch?v=IUrQ5_g3XKs) |
| 13 | Netflix | CDN, catalog, streaming, personalization at a high level | ⭐ Related: [Hello Interview: Design YouTube](https://www.youtube.com/watch?v=IUrQ5_g3XKs) (same streaming + CDN core) · [Design Netflix mock interview](https://www.youtube.com/watch?v=BwTyZmYEGpk) ⚠️ |
| 14 | Uber / ride sharing | Matching, geo indexing, real-time location, dispatch | ⭐ [Hello Interview: Design Uber](https://www.youtube.com/watch?v=lsKU38RKQSo) |
| 15 | Ticketmaster / book-my-show | Inventory, locks, payments, hot events, idempotency | ⭐ [Hello Interview: Design Ticketmaster](https://www.youtube.com/watch?v=fhdPyoO6aXI) |
| 16 | Google Docs (collaborative editing) | Concurrency, conflict resolution, real-time sync | ⭐ [Hello Interview: Real-Time Collaboration Explained](https://www.youtube.com/watch?v=EX5uZV3Tzss) |

**Legend:** ⭐ = Hello Interview video · ⚠️ = from another channel I haven't checked; watch it critically · "Related" = Hello Interview doesn't have this exact problem, but this video covers the same core design.

Most Hello Interview videos also have a free written breakdown linked in the video description. Read it after watching.

---

## Suggested order (do these first)

If you only have time for a short list, do this sequence:

1. URL Shortener  
2. Rate Limiter  
3. Notification System  
4. WhatsApp  
5. Instagram  
6. YouTube  
7. Netflix  
8. Uber  

That matches a solid path from simple CRUD-style design to real-time and media systems.

---

## Tracking

Copy this checklist and tick as you go:

- [ ] URL Shortener  
- [ ] Rate Limiter  
- [ ] Pastebin  
- [ ] Key-value store  
- [ ] Notification System  
- [ ] News Feed  
- [ ] Instagram  
- [ ] Twitter / X  
- [ ] Dropbox / Drive  
- [ ] Web crawler  
- [ ] WhatsApp  
- [ ] YouTube  
- [ ] Netflix  
- [ ] Uber  
- [ ] Ticket booking  
- [ ] Google Docs  

Goal: independently design at least 7–8 systems and explain why you chose each database, cache, queue, and architecture choice.
