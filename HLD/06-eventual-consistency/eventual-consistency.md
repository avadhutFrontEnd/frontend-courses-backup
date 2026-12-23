# Eventual Consistency: System Design

> **In one line:** with eventual consistency, a write is confirmed **immediately** and copied to the other replicas **in the background**. For a short time different replicas may give different answers, but **once updates stop, they all converge to the same value**.

It is how large systems stay **fast and available** even when servers crash and networks split: Amazon's shopping cart, Cassandra, DynamoDB's default reads, DNS, CDN caches, social media like counts.

---

## Table of contents

1. [Explain it simply](#1-explain-it-simply)
2. [Why consistency is hard: replicas and failures](#2-why-consistency-is-hard-replicas-and-failures)
3. [Strong vs eventual consistency](#3-strong-vs-eventual-consistency)
4. [The CAP theorem (the background you need)](#4-the-cap-theorem-the-background-you-need)
5. [Consistency is a spectrum](#5-consistency-is-a-spectrum)
6. [Replication lag: what users actually see](#6-replication-lag-what-users-actually-see)
7. [Conflicts and how to resolve them](#7-conflicts-and-how-to-resolve-them)
8. [CRDTs: data types that merge themselves](#8-crdts-data-types-that-merge-themselves)
9. [Tunable consistency: quorums](#9-tunable-consistency-quorums)
10. [How replicas actually catch up](#10-how-replicas-actually-catch-up)
11. [Real systems and their choices](#11-real-systems-and-their-choices)
12. [Eventual consistency in the frontend](#12-eventual-consistency-in-the-frontend)
13. [More points worth knowing](#13-more-points-worth-knowing)
14. [Common mistakes and misconceptions](#14-common-mistakes-and-misconceptions)
15. [How it connects to other topics](#15-how-it-connects-to-other-topics)
16. [Cheat sheet / revision](#16-cheat-sheet--revision)

---

## 1. Explain it simply

> 📰 **Think of a news story spreading between newspapers.** A big event happens. One paper prints it immediately, others an hour later, a small local paper tomorrow morning. For a while, depending on which paper you read, you get different news. **But give it a day, and every paper says the same thing.**
>
> That's eventual consistency. Nobody waits for every paper to agree before printing. The news **spreads**, and everyone **catches up**.

Compare with **strong consistency**, which is like a **live TV broadcast**: everyone sees the same thing at the same moment, but if the broadcast link fails, **nobody sees anything**.

The rest of this note answers three questions:

1. **Why accept stale data at all?** Speed and availability (sections 2–4).
2. **What goes wrong, and how do we fix it?** Lag, conflicts, CRDTs (sections 6–8).
3. **How do real systems make "eventually" happen?** Quorums and repair (sections 9–10).

---

## 2. Why consistency is hard: replicas and failures

To be **fast** worldwide and to **survive failures**, systems keep **copies (replicas)** of data on several machines, often in several regions.

The moment you have copies, a write has to reach all of them, and the network between them is unreliable:

- Servers crash and disks fail.
- **Network partitions** happen: two groups of servers can't talk to each other, even though both are running.
- Messages are delayed, reordered or duplicated.

> 🧠 **Reliability isn't about preventing failures. It's about continuing to work correctly when they happen.**

So for every write we must decide: **wait** until the copies agree (safe, slow), or **reply now** and sync later (fast, temporarily inconsistent)?

---

## 3. Strong vs eventual consistency

![Strong vs eventual](images/01-strong-vs-eventual.svg)

| | **Strong consistency** | **Eventual consistency** |
|---|---|---|
| Write | Waits until enough replicas confirm | Confirmed by one replica, then copied **asynchronously** |
| Read | Always sees the latest completed write | **May return stale data** for a short time |
| Latency | Higher (wait for the slowest needed replica, maybe across regions) | Low |
| During failures / partitions | May **reject** requests | **Keeps working** |
| Mental model | "There is only one copy" | "Copies catch up soon" |

**The promise of eventual consistency, precisely:** *if no new updates are made to an item, eventually all reads of it return the same value.* It does **not** say how long "eventually" is. In practice it's usually **milliseconds to about a second** when things are healthy, and longer during outages.

---

## 4. The CAP theorem (the background you need)

A distributed system can't guarantee all three of these at once:

- **C: Consistency.** Every read sees the latest write, as if there were only one copy (formally, *linearizability*).
- **A: Availability.** Every request to a working node gets a (non-error) response.
- **P: Partition tolerance.** The system keeps working even when the network splits.

![CAP partition](images/02-cap-partition.svg)

**The important part:** in a distributed system, **partitions will happen**, so P isn't optional. CAP really says: **during a partition, choose C or A.**

- **CP:** stay correct, but some requests fail until the network heals (banks, seat booking, leader election).
- **AP:** keep answering, accept temporary inconsistency, and reconcile later (carts, feeds, likes, DNS).

> ⚠️ The popular "pick any 2 of 3" phrasing is misleading. A "CA" distributed system doesn't really exist, because you can't opt out of partitions.

### PACELC: the more useful version

CAP only talks about partitions, which are rare. **PACELC** adds the everyday case:

> **If Partition:** choose **A**vailability or **C**onsistency. **Else** (normal operation): choose **L**atency or **C**onsistency.

Even with a perfectly healthy network, **strong consistency costs latency** (waiting for replicas). That everyday trade-off matters more than the rare partition.

| System | During a partition | Normal operation |
|---|---|---|
| Cassandra, Dynamo-style stores | A | L (fast, eventual by default) |
| Google Spanner | C | C (pays latency for global strong consistency) |
| DynamoDB | Depends on the setup (see section 11) | L by default (eventually consistent reads); C if you ask for strongly consistent reads |

---

## 5. Consistency is a spectrum

"Strong vs eventual" is a simplification. There are useful levels in between:

![Consistency spectrum](images/03-consistency-spectrum.svg)

| Level | Guarantee | Example |
|---|---|---|
| **Eventual** | Replicas converge sometime | View counts, like counts, DNS |
| **Read-your-writes** | *You* always see your own updates | Post a comment, refresh, it's there |
| **Monotonic reads** | You never see data go "back in time" | Comment count never drops on refresh |
| **Causal** | If B was caused by A, everyone sees A before B | A reply never appears before the question |
| **Strong (linearizable)** | Acts like a single copy | Bank balance, last concert ticket, unique username |

> 💡 **Most real apps mix levels per feature:** strong for money and inventory, read-your-writes for user content, eventual for counters and feeds.

---

## 6. Replication lag: what users actually see

A very common setup is **one leader (primary) database** that accepts writes and **read replicas** that copy from it asynchronously. Reads go to replicas to spread the load, so **reads can lag behind writes**.

![Replication lag anomalies](images/04-replication-lag.svg)

| Anomaly | What the user sees | Fix |
|---|---|---|
| **Read-your-writes violation** | "I posted it, I refreshed, it's gone!" | Read the user's own recent data from the leader; or track the write's version and only accept replicas that have it; or keep it in the UI optimistically |
| **Monotonic reads violation** | Data appears, disappears, reappears | Pin each user to one replica (e.g. hash user ID → replica) |
| **Causality violation** | Reply shown before the question | Causal consistency: carry version info (e.g. vector clocks) with writes |

---

## 7. Conflicts and how to resolve them

If an **AP** system lets **two replicas accept writes to the same item** while they can't talk (or simply at the same time), the replicas end up with **different values**. When they sync, the system must pick or merge.

![LWW conflict](images/05-conflict-lww.svg)

| Strategy | How it works | Good | Bad |
|---|---|---|---|
| **Last write wins (LWW)** | Keep the value with the latest timestamp | Simple, always converges | **Silently loses data**; clock skew can pick the "wrong" latest |
| **CRDTs** | Data types designed so merges always produce the same result | Automatic, no data loss | Only for data that fits a CRDT shape; more metadata |
| **Application merge** | Keep both versions ("siblings") and let app code merge them | Business-aware (e.g. union of two carts) | More code; the merge must be correct |
| **Avoid conflicts** | Route all writes for an item to one leader / home region | No conflicts at all | Less available for that item if its leader is down |

**Classic example: Amazon's shopping cart** (from the 2007 Dynamo paper). The cart must **always** accept "add to cart", even during failures, because a refused add means lost sales. Conflicting versions of a cart were **merged by taking the union** of items. The known side effect: an item you **deleted** could occasionally **reappear**, an acceptable trade-off for a cart, and unacceptable for a bank.

### Detecting conflicts: vector clocks

How does a system know two versions are **concurrent** (a real conflict) rather than one being simply newer? **Version vectors / vector clocks**: each replica keeps a counter per node. Version A is *newer* than B if all of A's counters ≥ B's. If neither dominates, they are **concurrent** and must be merged. Plain timestamps can't tell the difference, which is why LWW loses data.

---

## 8. CRDTs: data types that merge themselves

**CRDT = Conflict-free Replicated Data Type.** The trick: design the data and its merge function so that **merging in any order, any grouping, any number of times gives the same result**. Mathematically, merge is *commutative, associative and idempotent*. Then replicas **always converge** with no coordination.

![CRDT counter](images/06-crdt-counter.svg)

```js
// G-Counter CRDT: each replica only increments its own slot; merge = max per slot
const inc = (c, id) => ({ ...c, [id]: (c[id] || 0) + 1 });
const merge = (a, b) => {
  const out = { ...a };
  for (const [id, n] of Object.entries(b)) out[id] = Math.max(out[id] || 0, n);
  return out;
};
const value = (c) => Object.values(c).reduce((s, n) => s + n, 0);

let A = {}, B = {};
A = inc(inc(inc(A, 'A'), 'A'), 'A'); // 3 likes on replica A
B = inc(inc(B, 'B'), 'B');            // 2 likes on replica B (during a partition)

value(merge(A, B)); // 5
value(merge(B, A)); // 5   ← order doesn't matter
value(merge(merge(A, B), merge(A, B))); // 5   ← repeating doesn't matter
```

Common CRDTs:

| CRDT | Use |
|---|---|
| **G-Counter / PN-Counter** | Likes, views (PN = with decrements) |
| **G-Set / OR-Set** | Tags, shopping cart, set of followers (OR-Set supports remove) |
| **LWW-Register** | A single value where last-write-wins is acceptable |
| **Sequence CRDTs** (Yjs, Automerge) | Collaborative text editing, offline-first apps |

---

## 9. Tunable consistency: quorums

Dynamo-style databases (Cassandra, Riak, ScyllaDB) let **you choose** the trade-off per request with three numbers:

- **N:** how many replicas store each item (e.g. 3)
- **W:** how many must confirm a **write** before it's OK
- **R:** how many are asked on a **read**

![Quorum](images/07-quorum.svg)

**Rule:** if **W + R > N**, every read touches at least one replica that has the latest write, so reads see the latest value (in the normal case).

| Setting (N=3) | Behaviour |
|---|---|
| W=1, R=1 | Fastest, most available, **eventual** (reads may be stale) |
| W=2, R=2 | **Quorum**: reads see the latest write; tolerates one replica down |
| W=3, R=1 | Fast reads, but one dead replica blocks all writes |
| W=1, R=3 | Fast writes, but slow reads that need everyone |

In Cassandra this is the **consistency level** per query (`ONE`, `QUORUM`, `ALL`, `LOCAL_QUORUM`…). In DynamoDB it's the `ConsistentRead` flag on reads.

> ⚠️ Quorums are not full linearizability on their own: edge cases (sloppy quorums, concurrent writes, failed partial writes) can still surface stale or conflicting data. But they get you most of the way.

---

## 10. How replicas actually catch up

"Eventually" isn't magic. Background mechanisms push replicas back into agreement:

![Anti-entropy](images/08-anti-entropy.svg)

| Mechanism | When it runs | What it fixes |
|---|---|---|
| **Asynchronous replication** | On every write | The normal path: the leader/coordinator streams changes to the other replicas |
| **Read repair** | During reads | A stale replica noticed during a read is updated |
| **Hinted handoff** | While a replica is down | Another node holds its writes and replays them when it returns |
| **Anti-entropy with Merkle trees** | Periodic background job | Finds and fixes differences, even in data that is **never read** |
| **Gossip** | Continuously | Nodes share membership and state, so everyone learns about changes |

---

## 11. Real systems and their choices

| System | Default stance | Notes |
|---|---|---|
| **Google Spanner** | **Strong** (CP) | Uses **TrueTime** (GPS + atomic clocks) to order transactions globally. During a partition, only the side with a majority of replicas keeps serving writes and strong reads; the minority side can serve older snapshot reads at best. |
| **Amazon Dynamo** (2007 paper, shopping cart) | **Eventual** (AP) | Sloppy quorums, hinted handoff, vector clocks, app-level merges. |
| **Amazon DynamoDB** (the service) | Configurable | Not the same as the Dynamo paper. Inside a region, reads are **eventually consistent by default** (cheaper), with optional **strongly consistent reads**. **Global tables** (multi-region) replicate asynchronously and resolve conflicts with **last-writer-wins**. |
| **Apache Cassandra** | Tunable (AP leaning) | Consistency level per query; LWW by timestamp for conflicts. |
| **PostgreSQL / MySQL + read replicas** | Strong on the leader, eventual on async replicas | The most common source of replication lag bugs. |
| **DNS, CDN caches** | Eventual | Changes spread as TTLs expire. |

> ℹ️ The source video says "DynamoDB chooses availability and accepts writes during partitions with last-write-wins". That mixes up the **Dynamo paper** with the **DynamoDB service**. LWW applies to DynamoDB **global tables** across regions, and default reads are eventually consistent; it isn't a multi-leader free-for-all inside one region.

**How to choose:** ask *"What is the cost of showing stale data, or of losing a concurrent write?"*

- **High cost** (money, inventory, bookings, unique usernames) → **strong**.
- **Low cost** (likes, views, feeds, recommendations, "last seen") → **eventual**.

---

## 12. Eventual consistency in the frontend

Frontend developers deal with eventual consistency all the time, often without calling it that:

- **Optimistic UI:** show the like or comment **immediately**, send the request, and roll back on error. Your UI is a replica that's *ahead* of the server.
- **Client caches:** React Query / SWR with `stale-while-revalidate` show cached (possibly stale) data instantly, then refresh in the background.
- **Read-your-writes in the UI:** after a mutation, **update the local cache with the server response** instead of re-fetching from a possibly lagging replica.
- **Multiple tabs / devices:** each tab is a replica. Use `BroadcastChannel`, storage events or WebSockets to sync them.
- **Offline-first apps:** store changes locally and sync later. Conflicts are real here, which is where CRDT libraries like **Yjs** and **Automerge** shine.

```js
// Optimistic like with rollback (e.g. React Query)
useMutation({
  mutationFn: likePost,
  onMutate: async (postId) => {
    const prev = queryClient.getQueryData(['post', postId]);
    queryClient.setQueryData(['post', postId], (p) => ({ ...p, likes: p.likes + 1, likedByMe: true }));
    return { prev };
  },
  onError: (_err, postId, ctx) => queryClient.setQueryData(['post', postId], ctx.prev), // roll back
});
```

---

## 13. More points worth knowing

### Eventual consistency between microservices

When an order service and an inventory service each have their **own database**, a single ACID transaction across both isn't possible. Instead:

- Services communicate through **events** (Kafka, SQS). The inventory catches up shortly after the order is placed.
- **Outbox pattern:** write the business change **and** the event to the same database in one transaction; a relay publishes the event afterwards. No more "saved but never published".
- **Sagas:** a multi-step business process where each step has a **compensating action** (e.g. refund if shipping fails).
- Consumers must be **idempotent**, because messages can be delivered more than once (topic 9 in the missing-topics list).

### Measuring "eventually"

- Track **replication lag** (seconds behind the leader) as a metric and alert on it.
- Know your system's typical convergence time: it's what decides whether users notice.

### "Strong" has a price tag

- Cross-region strong consistency adds **round trips between regions** (often 50–200 ms) to every write.
- Strongly consistent reads in DynamoDB cost **twice** as much as eventually consistent ones.

---

## 14. Common mistakes and misconceptions

| Mistake / myth | Reality |
|---|---|
| "Eventual consistency means data might be lost." | No. It means reads can be **temporarily stale**. Data loss comes from a bad **conflict strategy** (e.g. LWW on a counter). |
| "Eventually means it might take hours." | Usually milliseconds to a second when healthy. Measure it. |
| "CAP means pick any 2 of 3." | Partitions are unavoidable. The choice is C vs A **during a partition**, and latency vs consistency the rest of the time (PACELC). |
| Using last-write-wins for counters, carts or documents | Concurrent updates silently vanish. Use CRDTs or merge logic. |
| Trusting server clocks to order events | Clocks drift by milliseconds or more. Use version vectors, or a single leader per item. |
| Reading from replicas right after a write | Classic "my change disappeared" bug. Read your own writes from the leader, or use the write's response. |
| Making everything strongly consistent "to be safe" | Slower, less available, more expensive. Use strong consistency only where staleness really hurts. |
| Making money or inventory eventually consistent | Overselling and double spending. Use strong consistency or a single source of truth with transactions. |
| Non-idempotent event consumers | Duplicate messages → duplicate charges or emails. Make handlers idempotent. |

---

## 15. How it connects to other topics

- **Consistent hashing:** decides which replicas own a key (the **next N servers clockwise**), the same N used in quorums (see [consistent hashing](../04-consistent-hashing/consistent-hashing.md)).
- **CDN:** a CDN cache is an eventually consistent replica of your origin. TTLs and purges control how stale it can get (see [CDN](../01-cdn/cdn.md)).
- **Object storage (S3):** S3 used to be eventually consistent for overwrites and became **strongly consistent** in 2020. A real-world example of moving along the spectrum (see [object storage](../02-object-storage-s3/object-storage-s3.md)).
- **Rate limiting:** a distributed rate limiter is a consistency problem. Exact counts need atomic operations on shared state (Redis + Lua); per-region limiters are faster but only *approximately* consistent (see [rate limiting](../03-rate-limiting/rate-limiter.md)).
- **WebSockets:** pushing changes to clients over WebSockets is how UIs **converge** quickly, and message IDs let clients catch up after reconnecting (see [WebSockets](../05-websockets/websockets.md)).

---

## 16. Cheat sheet / revision

```text
EVENTUAL   reply after 1 replica, copy async → reads may be stale briefly → converge when writes stop
STRONG     wait for replicas → always latest → slower, may refuse during partitions
CAP        partitions are unavoidable → during one choose C (refuse) or A (answer, reconcile later)
PACELC     Else (normal): Latency vs Consistency → the everyday trade-off
SPECTRUM   eventual < read-your-writes / monotonic reads < causal < linearizable
LAG BUGS   "my post vanished" → read-your-writes · "data went back in time" → monotonic reads
CONFLICTS  LWW (simple, loses data, clock skew) · CRDTs (auto-merge) · app merge (cart union) · avoid (single leader)
DETECT     vector clocks: newer vs concurrent
CRDT       merge is commutative + associative + idempotent → always converges (G-Counter, OR-Set, Yjs)
QUORUM     N replicas, W write acks, R read replies · W + R > N → reads see latest
CATCH-UP   async replication · read repair · hinted handoff · Merkle-tree anti-entropy · gossip
CHOOSE     cost of stale/lost data high (money, stock, bookings) → strong; low (likes, feeds) → eventual
FRONTEND   optimistic UI · stale-while-revalidate · update cache from mutation response · Yjs offline
```

### 30-second interview answer

> "Eventual consistency means a write is acknowledged by one replica and propagated asynchronously, so reads may be briefly stale, but all replicas converge once writes stop. It trades consistency for lower latency and higher availability. By CAP, during a partition you choose consistency or availability, and PACELC adds the everyday latency trade-off. I'd use it for likes, feeds and carts, but keep money and inventory strongly consistent. To make it safe I'd provide read-your-writes for users' own changes, resolve conflicts with CRDTs or merge logic instead of blind last-write-wins, and tune quorums with W + R > N where reads must be fresh. Replicas converge through read repair, hinted handoff and Merkle-tree anti-entropy."

### Self-check questions

1. In one sentence, what does eventual consistency promise, and what doesn't it promise?
2. During a network partition, what does a CP system do? An AP system?
3. A user posts a comment, refreshes, and it's gone. What happened, and what are two fixes?
4. Why does last-write-wins lose data? Give an example where that's fine and one where it isn't.
5. Why does a G-Counter never lose increments, whatever the merge order?
6. With N = 3, which W and R guarantee that reads see the latest write? Why?
7. How do replicas fix data that is never read?
8. Which parts of an e-commerce site would you make strongly consistent, and which eventually consistent?
