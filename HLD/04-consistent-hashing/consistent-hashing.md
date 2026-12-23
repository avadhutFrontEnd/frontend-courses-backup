# Consistent Hashing: System Design

> **In one line:** consistent hashing decides *which server owns which key* so that when servers are **added or removed, only a small fraction of keys move**, instead of almost all of them.

Amazon DynamoDB, Apache Cassandra, Discord and Akamai's CDN all use it.

---

## Table of contents

1. [Explain it simply](#1-explain-it-simply)
2. [The problem: spreading data across servers](#2-the-problem-spreading-data-across-servers)
3. [Simple hashing (hash mod N)](#3-simple-hashing-hash-mod-n)
4. [Why simple hashing breaks](#4-why-simple-hashing-breaks)
5. [The core idea: the hash ring](#5-the-core-idea-the-hash-ring)
6. [Adding a server](#6-adding-a-server)
7. [Removing a server](#7-removing-a-server)
8. [The flaw: uneven segments](#8-the-flaw-uneven-segments)
9. [The fix: virtual nodes](#9-the-fix-virtual-nodes)
10. [Implementation (JavaScript)](#10-implementation-javascript)
11. [Where it is used in the real world](#11-where-it-is-used-in-the-real-world)
12. [Interview follow-ups](#12-interview-follow-ups)
13. [More points worth knowing](#13-more-points-worth-knowing)
14. [Common mistakes and misconceptions](#14-common-mistakes-and-misconceptions)
15. [How it connects to other topics](#15-how-it-connects-to-other-topics)
16. [Cheat sheet / revision](#16-cheat-sheet--revision)

---

## 1. Explain it simply

> 🕰️ **Picture a clock face.** Servers stand at a few spots on the clock: one at 2 o'clock, one at 5, one at 9. Every key gets a spot on the clock too, from its hash. To find a key's owner, **walk clockwise from the key until you bump into a server**.
>
> - A **new server** steps onto the clock at 7 o'clock. Only the keys between 5 and 7, which used to walk on to 9, now stop at 7. Everyone else is untouched.
> - A **server leaves**. Only *its* keys keep walking to the next server.

Compare that with `hash % N`, which is like **re-assigning every seat in the room whenever one guest arrives or leaves**.

**Virtual nodes** = each server stands at *many* spots around the clock instead of one, so everyone ends up with a similar amount of the clock.

---

## 2. The problem: spreading data across servers

In a large system the data **does not fit on one machine**, so it is split across many. Adding machines like this is called **horizontal scaling**.

For predictable performance we want two things:

1. **Even distribution:** every server gets roughly the same amount of data and traffic.
2. **Stable mapping:** a given key always goes to the same server, so we can find it again.

Typical cases: a **distributed cache** (which Redis/Memcached node holds `user:42`?), a **sharded database**, or a **load balancer** with sticky connections.

---

## 3. Simple hashing (hash mod N)

The obvious approach:

1. **Hash the key** with a hash function such as MD5 or MurmurHash. A good hash function spreads outputs evenly across its whole range.
2. **Take the result modulo N**, where N = number of servers. That gives a server index from `0` to `N-1`.

```text
server = hash(key) % N
```

![Simple hashing](images/01-simple-hashing.svg)

As long as **N stays the same**, the same key always maps to the same server. Lookup is fast and needs no extra metadata.

---

## 4. Why simple hashing breaks

Servers fail, and new servers get added when traffic grows. **Both change N.**

The hash of each key does *not* change, but we now take `% 3` instead of `% 4`, so the answer changes for most keys:

![Rehash problem](images/02-rehash-problem.svg)

- **6 of the 8 keys move**, even though only one server went away.
- Keys that lived on *healthy* servers move too. It is not just the dead server's keys.

At scale this is a disaster:

| System | What happens when most keys move |
|---|---|
| Distributed cache | Almost every lookup misses at once (a **cache miss storm**) and the load falls on the database |
| Sharded database | Huge amounts of data must be copied between servers |

> 📊 **Measured:** with 100,000 keys, going from **10 to 11 servers** with `hash % N` moved **90.8%** of keys. Ideally only about 1/11 ≈ **9%** need to move (the new server's fair share).

In systems where servers come and go often, this design is **not workable**.

---

## 5. The core idea: the hash ring

**Goal:** when servers change, keep almost every key on the server it was already on.

**Key insight:** hash the **servers** too, with the **same hash function**, and put keys and servers on the same circle.

### Step by step

1. **Hash space:** the hash function outputs a number in a fixed range, say `0` to `2³² − 1`.
2. **Bend it into a ring:** join both ends, so after `2³² − 1` comes `0` again. This is the **hash ring**.
3. **Place servers:** hash each server's name or IP and put it at that position.
4. **Place keys:** hash each key and put it on the ring as well. **No modulo**: the hash itself is the position.
5. **Find the owner:** from the key's position, **walk clockwise until you hit a server**. That server owns the key.

![Hash ring](images/03-hash-ring.svg)

Each server owns the **arc of the ring just before it** (counter-clockwise up to the previous server). The coloured segments in the diagram show this.

> 🧠 **Remember:** *same hash for keys and servers → place both on the ring → walk clockwise.*

---

## 6. Adding a server

New server `s4` lands between `k0` and `s0`:

![Adding a server](images/04-add-server.svg)

- Walking clockwise from `k0`, the first server is now `s4`, so **only `k0` moves** (from `s0` to `s4`).
- `k1`, `k2`, `k3` don't move.
- `s4` takes over only part of **one** server's segment. No other server is affected.

---

## 7. Removing a server

Server `s1` goes down:

![Removing a server](images/05-remove-server.svg)

- `k1` keeps walking clockwise past the empty spot and reaches `s2`, so **only `k1` moves**.
- Every other key stays where it is.

### The general rule

| | Keys that move when one server is added/removed |
|---|---|
| `hash % N` | **Almost all** keys (≈ N/(N+1), so ~91% for 10 → 11 servers) |
| Consistent hashing | Only the keys in **one segment** (≈ 1/N of the keys on average) |

> 📊 **Measured:** the same 100,000 keys, 10 → 11 servers, on a hash ring with virtual nodes: only **10.4%** of keys moved.

---

## 8. The flaw: uneven segments

Servers land at **random** points on the ring. Random points almost never cut a circle into equal pieces.

![Uneven segments](images/06-uneven.svg)

Two problems:

1. **Bad luck at placement:** servers can bunch together (left). One server ends up owning most of the ring, and so most of the data and traffic.
2. **It gets worse as servers come and go:** even with perfectly spaced servers (right), removing `s1` hands its whole segment to `s2`, which now owns **twice** as much as its neighbours.

> 📊 **Measured:** 10 servers with **one position each**, 100,000 keys: the busiest server got **30,396** keys and the quietest only **1,290**. That's a 23× difference.

---

## 9. The fix: virtual nodes

**Idea:** put each physical server on the ring **many times**, at many different positions. Each position is a **virtual node** (vnode).

- Hash `"server0#0"`, `"server0#1"`, `"server0#2"`… and place all of them.
- Every vnode of server 0 maps back to **the same physical server 0**.
- Lookup is unchanged: walk clockwise to the first vnode and use the physical server behind it.

![Virtual nodes](images/07-virtual-nodes.svg)

### Why this helps

- Each server now owns **many small segments** spread around the ring, not one big random one. The random sizes **average out**.
- When a server is removed, its many small segments go to **many different** servers, not all to one neighbour. The same happens in reverse when a server is added: it takes small slices from many servers.
- **Different server sizes:** give a bigger machine more vnodes (e.g. 200 vs 100) so it gets a bigger share.

### How many vnodes?

![Virtual node balance](images/08-vnode-balance.svg)

More vnodes → more even load, but also **more metadata** (ring entries) to store and search. It is a tunable **trade-off**. Real systems use from tens to hundreds of vnodes per server.

---

## 10. Implementation (JavaScript)

The ring is just a **sorted array of positions**. Finding the owner is a **binary search** for the first position ≥ the key's hash, wrapping to index 0 at the end, so each lookup takes `O(log V)`, where V = total vnodes.

```js
const crypto = require('crypto');

// 32-bit position on the ring from the first 8 hex chars of MD5
function hash(str) {
  return parseInt(crypto.createHash('md5').update(str).digest('hex').slice(0, 8), 16);
}

class HashRing {
  constructor(vnodes = 100) {
    this.vnodes = vnodes;
    this.ring = []; // sorted array of { pos, server }
  }

  addServer(server) {
    for (let i = 0; i < this.vnodes; i++) {
      this.ring.push({ pos: hash(`${server}#${i}`), server });
    }
    this.ring.sort((a, b) => a.pos - b.pos);
  }

  removeServer(server) {
    this.ring = this.ring.filter((n) => n.server !== server);
  }

  // first virtual node clockwise from the key (binary search), wrapping to the start
  getServer(key) {
    if (this.ring.length === 0) return null;
    const h = hash(key);
    let lo = 0, hi = this.ring.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.ring[mid].pos < h) lo = mid + 1;
      else hi = mid;
    }
    return this.ring[lo % this.ring.length].server; // wrap around
  }
}

// --- demo ---
const ring = new HashRing(100);
['cache-a', 'cache-b', 'cache-c'].forEach((s) => ring.addServer(s));

const keys = Array.from({ length: 10000 }, (_, i) => `user:${i}`);
const before = new Map(keys.map((k) => [k, ring.getServer(k)]));

ring.addServer('cache-d');
const moved = keys.filter((k) => ring.getServer(k) !== before.get(k)).length;
console.log(`moved ${moved} of ${keys.length} keys`);
// → moved 2664 of 10000 keys (26.6%). The ideal is 25%: the new server's fair share.
```

Every key that moved went **to** `cache-d`. Keys never shuffle between the old servers.

---

## 11. Where it is used in the real world

| System | What consistent hashing does there |
|---|---|
| **Amazon DynamoDB, Apache Cassandra** | **Data partitioning:** decides which node stores each row. Keeps data movement small when nodes join or leave (rebalancing). |
| **CDNs (e.g. Akamai)** | Spreads web content evenly across edge servers, so each object is cached on a predictable server. |
| **Load balancers (e.g. Google's)** | Spreads **persistent connections** across backends. When a backend dies, only its connections need to be re-established. |
| **Distributed caches** (Memcached client libraries) | Picks the cache node for each key. Adding a node doesn't wipe out the whole cache. |
| **Discord** | Routes each chat server to the process that owns it. |

---

## 12. Interview follow-ups

### Replication: how does it work with copies?

Walk clockwise and store the key on the **first R distinct physical servers** (skip vnodes that belong to a server you have already picked). This is how Dynamo-style databases choose replicas. With R = 3, losing one server still leaves 2 copies, and the next server clockwise already has the data.

### Who keeps the ring?

Every client or router needs the same view of the ring. Options:

- A coordination service (ZooKeeper / etcd) stores membership; nodes watch it for changes.
- **Gossip protocol** (Cassandra): nodes tell each other about membership changes.

### Hot keys

Consistent hashing balances **keys**, not **traffic**. One very popular key (a celebrity's profile) still lands on one server. Fixes: replicate hot keys to several servers, add a local cache in front, or split the key (`key#1`, `key#2`, …).

### Consistent hashing vs fixed slots

Redis Cluster uses a related idea: **16,384 fixed hash slots** (`CRC16(key) % 16384`), with slots assigned to nodes. Moving a slot moves only its keys, so it gets the same benefit with an explicit lookup table.

---

## 13. More points worth knowing

### Keys moving still means data moving

Consistent hashing makes the **number** of moved keys small. Those keys' **data** still has to be copied to the new owner. In a database, a new node **streams** its share of data from the others before it starts serving. In a cache, the moved keys simply miss once and get refilled from the database.

### Alternatives you may hear about

| Technique | Idea | When it's used |
|---|---|---|
| **Hash ring + vnodes** (this note) | Walk clockwise on a ring | Dynamo, Cassandra, many cache clients |
| **Rendezvous (HRW) hashing** | For each key, score every server with `hash(key, server)` and pick the highest | Simple, no ring to store; good with a small number of servers |
| **Jump consistent hash** (Google) | A tiny formula that maps a key to a bucket number `0…N-1` | Very fast, almost no memory; servers can only be added or removed at the end |
| **Fixed hash slots** | `hash % 16384` slots, with a table mapping slots to nodes | Redis Cluster; moving one slot moves only its keys |
| **Consistent hashing with bounded loads** | Like the ring, but a full server passes the key on to the next one | Load balancers (e.g. HAProxy) to stop hot servers overflowing |

### Picking the hash function

Use a fast, **uniform** hash such as **MurmurHash** or xxHash (MD5 also works, just slower). Don't use a weak hash such as a language's built-in string hash, which may cluster or differ between processes. Cryptographic strength is not needed here.

---

## 14. Common mistakes and misconceptions

| Mistake / myth | Reality |
|---|---|
| "Consistent hashing balances load." | It balances **keys**. One very hot key still lands on one server. Handle hot keys separately (replicate, cache, split). |
| Skipping virtual nodes | Plain rings are badly unbalanced (23× difference in our measurement). |
| "No data moves when servers change." | About 1/N of the keys move, and their data must be copied or re-fetched. |
| Different clients with different ring views | During membership changes, two clients may route the same key to different servers. Use a shared membership source (ZooKeeper/etcd/gossip) and plan for brief inconsistency. |
| Forgetting replication | One owner per key means losing that server loses the data. Store on the next R distinct servers. |
| Using it when N never changes | If the server count is truly fixed, `hash % N` is simpler and perfectly fine. |

## 15. How it connects to other topics

- **CDN:** inside a PoP, consistent hashing picks **which edge server caches which URL**, so each object is cached once per PoP instead of on every machine (see [CDN](../01-cdn/cdn.md)).
- **Object storage (S3):** S3's metadata layer splits keys into **ranges by prefix**, a different strategy (range partitioning). It keeps nearby keys together for fast `LIST`, at the risk of hot prefixes (see [object storage](../02-object-storage-s3/object-storage-s3.md)).
- **Rate limiting:** rate-limit counters in a Redis Cluster are spread with hash slots, the same idea (see [rate limiting](../03-rate-limiting/rate-limiter.md)).
- **WebSockets:** hash the **room or game ID** to pick the server that hosts it, so a room's users share one server and cross-server messages drop (see [WebSockets](../05-websockets/websockets.md)).

---

## 16. Cheat sheet / revision

```text
PROBLEM   hash(key) % N  → when N changes, ~all keys move → cache miss storm / mass data copy
IDEA      Hash SERVERS and KEYS with the same function onto a RING (0 … 2^32-1, wrapped)
LOOKUP    From the key's position, walk CLOCKWISE → first server owns it
          (sorted array + binary search → O(log V))
ADD/REMOVE  only keys in ONE segment move  (~1/N of keys, measured 10.4% vs 90.8%)
FLAW      random positions → uneven segments; removal dumps load on one neighbour
FIX       VIRTUAL NODES: each server at many points → many small segments → even load
          more vnodes = more balance, more metadata (tunable)
          bigger machine → more vnodes
USED BY   DynamoDB, Cassandra (partitioning) · CDNs · load balancers · cache clients
```

### 30-second interview answer

> "With `hash(key) % N`, changing N remaps almost every key, which causes cache miss storms or huge data movement. Consistent hashing puts both servers and keys on a hash ring using the same hash function; a key belongs to the first server clockwise from it. Adding or removing a server only moves the keys in one segment, about 1/N of them. Because random placement gives uneven segments, each server is placed many times as **virtual nodes**, which evens out the load and spreads a failed server's keys across many servers. DynamoDB and Cassandra use this for partitioning."

### Self-check questions

1. With `hash % N`, why do keys on *healthy* servers move when one server dies?
2. On the ring, which server owns a key? What happens at the end of the ring?
3. A server is added. Which keys move, and where do they go?
4. Why do we need virtual nodes? Name two problems they fix.
5. What is the cost of adding more virtual nodes?
