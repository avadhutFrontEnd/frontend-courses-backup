# Q4. Design a Distributed Key-Value Store (Dynamo / Cassandra)

> **In one line:** `get(key)`, `put(key, value)`, `delete(key)`, but across **thousands of machines** holding **petabytes**, staying up when machines, disks and networks fail. Unlike Q1–Q3, you aren't *using* a database here, you're **building one**. The interesting parts: the **storage engine** on each node, **partitioning**, **replication**, **tunable consistency**, **conflict resolution** and **self-healing**.

📚 Source: [Design a Distributed Key-Value Store](https://www.youtube.com/watch?v=Uqk7IQFS-Eo) (TechPrep), plus Amazon's 2007 [Dynamo paper](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf), which this design follows almost step by step. Several of the video's claims needed fixing; see [§14](#14-corrections-to-the-source). Difficulty: **medium–hard**. Asked at Google, Amazon, Meta and Microsoft.

> ✍️ **Try it yourself first.** Set a 45-minute timer. A good test: can you name the technique for each problem in the table in [§2](#2-how-this-question-is-different), and explain *why* it's needed? Then compare.

---

## Table of contents

1. [Explain it simply](#1-explain-it-simply)
2. [How this question is different](#2-how-this-question-is-different)
3. [Requirements](#3-requirements)
4. [Core entities and API](#4-core-entities-and-api)
5. [High-level design: start with one node](#5-high-level-design-start-with-one-node)
6. [The storage engine (LSM tree)](#6-the-storage-engine-lsm-tree)
7. [Deep dive 1: partitioning with consistent hashing](#7-deep-dive-1-partitioning-with-consistent-hashing)
8. [Deep dive 2: leaderless replication](#8-deep-dive-2-leaderless-replication)
9. [Deep dive 3: tunable consistency with quorums](#9-deep-dive-3-tunable-consistency-with-quorums)
10. [Deep dive 4: conflict resolution](#10-deep-dive-4-conflict-resolution)
11. [Deep dive 5: failure detection and repair](#11-deep-dive-5-failure-detection-and-repair)
12. [Final design](#12-final-design)
13. [Code: a tested simulation](#13-code-a-tested-simulation)
14. [Corrections to the source](#14-corrections-to-the-source)
15. [Follow-up questions interviewers ask](#15-follow-up-questions-interviewers-ask)
16. [From the frontend's point of view](#16-from-the-frontends-point-of-view)
17. [What's expected at each level](#17-whats-expected-at-each-level)
18. [Common mistakes](#18-common-mistakes)
19. [Concepts used (links to the topic notes)](#19-concepts-used-links-to-the-topic-notes)
20. [Cheat sheet / revision](#20-cheat-sheet--revision)

---

## 1. Explain it simply

> 📒 **A huge address book kept by a team of clerks, with no boss.**
>
> - **One clerk's desk (storage engine):** new entries are first scribbled into a **notebook** in pen, in order, so nothing is lost if the clerk faints (write-ahead log). They're also kept on a **sorted sticky-note board** for quick lookups (memtable). When the board is full, it's typed up as a **sorted page** and filed (SSTable). Now and then old pages are **merged** and crossed-out entries thrown away (compaction).
> - **Many clerks (partitioning):** names are split between clerks by a fixed rule everyone knows: hash the name, walk clockwise round a circle, and the first clerk you meet owns it (consistent hashing).
> - **Copies (replication):** each entry is also given to the **next two clerks** round the circle, so one sick clerk loses nothing.
> - **How sure do you want to be? (quorums):** "Tell me once **2 of the 3** clerks have written it down" and "ask **2 of the 3** when reading" means you always reach someone with the latest entry.
> - **Disagreements (vector clocks):** if two clerks were cut off from each other and both changed the same entry, keep **both versions** and let the owner decide.
> - **Sick days (repair):** clerks keep chatting to see who's around (gossip), hold notes for absent colleagues (hinted handoff), and occasionally **compare page checksums** to find exactly which entries differ (Merkle trees).

---

## 2. How this question is different

Q1–Q3 were "build a product on top of a database". This one is **infrastructure**: the interviewer wants to see whether you know the distributed-systems building blocks and their trade-offs. There is little to draw at the product level. Almost all the time goes into the deep dives.

![Every problem has a named technique](images/01-building-blocks.svg)

| Problem | Technique | Main trade-off |
|---|---|---|
| Fast, durable writes on one machine | **LSM tree**: WAL + memtable + SSTables | Writes are cheap; reads may check several files |
| Not wasting disk reads on missing keys | **Bloom filters** + compaction | A little RAM per key; small false-positive rate |
| Spreading data over many nodes | **Consistent hashing + virtual nodes** | No range scans over keys (hash order is random) |
| Surviving node loss without a master | **Leaderless replication** to N nodes | Replicas can disagree, so you need conflict handling |
| Choosing consistency vs latency | **Quorums** N, W, R | Higher W/R means slower and less available |
| Concurrent writes during a partition | **Vector clocks** (or last-write-wins) | Clients may have to merge "siblings" |
| Knowing who is alive | **Gossip** | Membership news takes seconds to spread |
| Brief node outages | **Hinted handoff** (sloppy quorum) | Weakens the quorum overlap guarantee |
| Replicas that drift apart | **Read repair + Merkle-tree anti-entropy** | Repair jobs cost disk I/O and network |

> 💡 This table is essentially Table 1 of the Dynamo paper. If you can rebuild it from memory and explain each row, you're ready for this question.

---

## 3. Requirements

### Functional

1. `get(key)` → the value (or values, if there's an unresolved conflict).
2. `put(key, value)` → insert or overwrite.
3. `delete(key)`.

Keys and values are **opaque bytes**: no schema, no queries by value, no transactions across keys. Keep values small (say ≤ 1 MB). Big blobs belong in object storage, as in [Pastebin](../03-pastebin/pastebin.md).

### Non-functional

| Quality | Requirement |
|---|---|
| **Scale** | Grow **incrementally** to thousands of nodes, petabytes, millions of ops/s. Adding a node must move only a small slice of data |
| **Latency** | Reads and writes **< 10 ms at p99** |
| **Availability (AP)** | During a network partition, **keep accepting reads and writes**. Never reject a write just because some replicas are unreachable |
| **Tunable consistency** | Eventually consistent by default, but **stronger per request** when the caller asks (via quorums) |
| **Durability** | An acknowledged write survives node crashes and disk loss |
| **Symmetry** | Every node runs the same code and has the same responsibilities. **No master**, so no single point of failure |

**Why AP?** The Dynamo paper's example is the shopping cart: "add to cart" must *always* work, even during failures. A cart showing a stale item for a few seconds costs much less than a customer who can't add anything. CAP background: [eventual consistency note §4](../../06-eventual-consistency/eventual-consistency.md#4-the-cap-theorem-the-background-you-need).

### On the whiteboard

```text
Functional                     Non-functional
- get(key) → value(s)          - thousands of nodes, PBs, millions of ops/s, incremental scaling
- put(key, value)              - p99 < 10 ms for reads and writes
- delete(key)                  - AP: always writable during partitions, eventually consistent
                               - tunable: strong reads on request (quorums)
                               - durable · symmetric (no master, no SPOF)
```

### Numbers, if asked (my assumptions; see [capacity estimation](../../10-capacity-estimation/capacity-estimation.md))

| Quantity | Math | Result |
|---|---|---|
| Raw data with replication | 1 PB × N=3 | **3 PB** on disk |
| Usable disk per node | 8 TB SSD, keep ~50% free for compaction and repair | **~4 TB** |
| Nodes for storage | 3 PB ÷ 4 TB | **~750 nodes** |
| Replica operations | 1 M client ops/s × ~3 replicas each | **~3 M ops/s** across the cluster |
| Nodes for throughput | 3 M ÷ ~10–20 K ops/s per node | **150–300 nodes** |
| Bloom filter RAM per node | 4 TB ÷ 1 KB values = 4 × 10⁹ keys × 10 bits | **~5 GB** per node |

**What the numbers decide:** storage, not traffic, sets the node count, so the cluster is ~750–1,000 nodes. Even the Bloom filters take real RAM, which is why they're a tuning knob (bits per key) in real systems.

---

## 4. Core entities and API

- **Key, value**: opaque bytes.
- **Version / context**: the vector clock for a value ([§10](#10-deep-dive-4-conflict-resolution)).
- **Node**: one storage server. **Token / virtual node**: a point on the hash ring a node owns.
- **Replica set (preference list)**: the N nodes responsible for a key.

The API is an **internal RPC** (e.g. gRPC) used by services through a client library, not a public REST API:

```ts
get(key): { values: Value[], context: Context }      // >1 value = concurrent versions ("siblings")
put(key, context, value): Ok | Error                 // context = the version you read (vector clock)
delete(key, context): Ok | Error                     // writes a tombstone
// per-request options: consistency (ONE | QUORUM | ALL), timeout
```

- **Why does `put` take a `context`?** It says *which version you're replacing*. Then the store can tell "you overwrote what you saw" (a normal update) from "you never saw that other write" (a conflict). Read-modify-write = `get`, change, then `put` with the same context.
- **Why can `get` return several values?** With AP, two writes can happen on opposite sides of a partition. The store doesn't silently pick one; the application merges them ([§10](#10-deep-dive-4-conflict-resolution)).
- **Delete is a write.** It stores a **tombstone** marker, because simply removing the data on some replicas would let other replicas copy the old value back.

---

## 5. High-level design: start with one node

Start simple, as in every question:

1. **One server with an in-memory hash map.** `get`/`put` are O(1), and it's lightning fast. But a crash loses everything, and RAM is far smaller than a petabyte.
2. **Make it durable and bigger than RAM** → a proper **storage engine** on disk ([§6](#6-the-storage-engine-lsm-tree)).
3. **Make it bigger than one machine** → **partition** the keys across nodes ([§7](#7-deep-dive-1-partitioning-with-consistent-hashing)).
4. **Survive machine loss** → **replicate** each key to N nodes ([§8](#8-deep-dive-2-leaderless-replication)).
5. Replication brings **consistency** questions ([§9](#9-deep-dive-3-tunable-consistency-with-quorums)) and **conflicts** ([§10](#10-deep-dive-4-conflict-resolution)).
6. Many machines means constant **failures** ([§11](#11-deep-dive-5-failure-detection-and-repair)).

Each step exists because the previous one broke a requirement. Telling the story this way is much stronger than reciting techniques.

---

## 6. The storage engine (LSM tree)

The video calls this "probably the most important section", and interviewers do probe it. Background on LSM vs B-tree: [indexing note §14](../../07-database-indexing/database-indexing.md#lsm-trees-the-write-optimized-alternative).

### Write path

![LSM write path](images/02-lsm-write-path.svg)

1. **Write-ahead log (WAL):** append the write to a sequential log file on disk. Sequential appends are fast on any disk. The log is never read during normal operation, only **replayed after a crash** to rebuild the memtable.
2. **Memtable:** insert into an in-memory **sorted** structure (skiplist or red-black tree). Reads of recent data hit it directly. **Acknowledge** the write now.
3. **Flush:** when the memtable reaches a size limit (e.g. 64 MB), write it out as an **SSTable** (Sorted String Table): one big sequential write of an **immutable**, sorted file. Then delete that WAL segment, because its data is safe in the SSTable.

**An SSTable contains:** data blocks (sorted key-value pairs), an **index** (key → offset in the file, often one entry per block), and a **Bloom filter**. Since the file is sorted and immutable, it never needs locking or in-place updates.

> ⚠️ **"The WAL guarantees durability" only if it's fsynced.** Calling `fsync` on every write is slow, so systems batch it. Cassandra's default `commitlog_sync: periodic` syncs every **10 seconds**, which means a single node's power loss can drop recent writes. That's accepted because the **same write is on N replicas**. Durability comes from replication + WAL together.

### Read path and Bloom filters

![Read path with Bloom filters](images/03-read-path-bloom.svg)

1. Check the **memtable** (newest data).
2. Check SSTables **newest → oldest**. The first one containing the key has its latest value, or its tombstone, which means "deleted".
3. Before opening each file, ask its **Bloom filter**. "Definitely not here" → skip the disk read entirely.

**Bloom filter in one breath:** a bit array plus k hash functions. On insert, set the k bits. On lookup, if **any** of the k bits is 0, the key is **definitely absent**; if all are 1, it's **maybe** there (other keys could have set those bits).

- **No false negatives, some false positives.** The false-positive rate ≈ (1 − e^(−kn/m))^k. With **10 bits per key and k = 7** → ~0.8%. Measured in the code: **0.79%**.
- **Big win:** a read for a missing key, or for a key that's only in an old file, skips nearly every file. In the test, 10,000 missing-key lookups across 10 SSTables **skipped 99.2%** of file checks.
- **You can't delete from a Bloom filter**, but SSTables are immutable, so each file's filter is built once and dropped with the file.

### Compaction and tombstones

![Compaction](images/04-compaction.svg)

Flushes keep producing files, and reads would slow down as they check more and more of them. **Compaction** merges SSTables in the background (a merge-sort of sorted files): the newest value per key wins, overwritten values are dropped, and tombstones eventually remove deleted keys.

- **Strategies:** *size-tiered* (merge files of similar size; cheap writes, more space and read cost) vs *leveled* (keep levels of non-overlapping files; fast reads, more write amplification). This is the classic LSM trade-off between **write, read and space amplification**.
- **⚠️ Tombstones can't be dropped right away.** If a replica was down when the delete happened, it still has the old value. If the others have already dropped the tombstone, repair sees "B has a value, A and C have nothing" and **copies the deleted value back** (resurrection). Cassandra therefore keeps tombstones for `gc_grace_seconds`, **10 days** by default, and repair must run within that window.

---

## 7. Deep dive 1: partitioning with consistent hashing

Full background: [consistent hashing note](../../04-consistent-hashing/consistent-hashing.md). The short version:

![Hash ring with replication](images/05-hash-ring.svg)

- **Why not `hash(key) % numNodes`?** Adding one node changes almost every key's owner (~86% move from 6 → 7 nodes). For petabytes, that's a disaster.
- **The ring:** hash both nodes and keys into the same space (e.g. 0 … 2³²−1) arranged as a circle. A key belongs to the **first node clockwise** from its hash. Adding a node only takes keys from its clockwise neighbour: measured **15.4%** moved when going from 6 to 7 nodes (ideal 1/7 = 14.3%).
- **Virtual nodes:** with one point per node, the arcs are uneven. Each machine instead owns **many** points (`A#0`, `A#1`, …):

| Points per node (6 nodes, 60,000 keys) | Busiest node vs average |
|---|---|
| 1 | **2.41×** |
| 16 | 1.25× |
| 256 | **1.09×** |

  Vnodes also let a **new node take a little from every existing node** (instead of one neighbour), and let **bigger machines own more points**.
- **Who knows the ring?** Every node does: ring membership spreads by gossip ([§11](#11-deep-dive-5-failure-detection-and-repair)). A **smart client** library also caches it, so requests go straight to a replica of the key, without an extra hop.

> **Trade-off to say out loud:** hashing destroys key order, so `scan(from: "user:100", to: "user:200")` is impossible. If you need ranges, use a **compound key**: hash the *partition key* to pick the node, and keep rows **sorted by a clustering key** inside the partition. That's how Cassandra and DynamoDB (partition key + sort key) do it.

---

## 8. Deep dive 2: leaderless replication

- **Replication factor N** (typically 3). The key's first node clockwise is the **coordinator**. The value also goes to the next **N−1 distinct physical nodes** clockwise. Together these are the **preference list**, e.g. `[C, D, E]` in the diagram above.
- **Leaderless:** any replica in the list can coordinate reads and writes for the key. There's no primary to fail over, no election and no single bottleneck, which is the "symmetry" requirement.
- **Distinct machines, not just "the next points".** With vnodes, the next points clockwise often belong to the **same machine**. Measured: a naive "next 2 points" walk put 2+ copies of a key on one machine for **47.5%** of keys, so one dead server would lose two of its three copies. The fix: skip points until you have N *different* machines.
- **Rack / zone awareness:** better still, spread the N copies across **different racks or availability zones**, so one power supply or one data centre failure can't take out all of them.

**Leaderless vs leader-based** (a great senior-level comparison):

| | Leaderless (Dynamo, Cassandra, Riak) | Leader per partition (DynamoDB service, etcd, TiKV, Spanner) |
|---|---|---|
| Writes | Any replica, quorum acks | Only the leader, which replicates via Raft/Paxos |
| During a partition | Both sides can keep writing (AP) | Minority side can't write (CP) |
| Conflicts | Possible → vector clocks / LWW | None: the leader orders all writes |
| Linearizable reads | Not guaranteed | Yes (read from the leader) |
| Failover | Nothing to fail over | Leader election (a few seconds) |

---

## 9. Deep dive 3: tunable consistency with quorums

Background: [eventual consistency note §9](../../06-eventual-consistency/eventual-consistency.md#9-tunable-consistency-quorums).

- **N** = replicas per key. **W** = acks the coordinator waits for before saying "write OK". **R** = replies it waits for before answering a read.
- **The write is always sent to all N replicas.** W only decides **when to reply**. (The video's "we only write to one node" for W=1 is a common misunderstanding: the other replicas get the write too, just slightly later.)
- **W + R > N** → every read set overlaps every write set in at least one replica, so reads see the latest acknowledged write.

![Quorums](images/06-quorum.svg)

**Measured in the code:** chance of a stale read right after a successful write, N = 3:

| W | R | W + R > N? | Stale reads |
|---|---|---|---|
| 1 | 1 | no | **63%** |
| 1 | 2 | no | 38% |
| 2 | 1 | no | 38% |
| 2 | 2 | **yes** | **0%** |
| 3 | 1 | yes | 0% |
| 1 | 3 | yes | 0% |

**Common settings:**

| Setting | Behaviour |
|---|---|
| W=1, R=1 | Fastest and most available. Eventually consistent (stale reads possible for ms to s) |
| **W=2, R=2** (N=3) | "Quorum". Fresh reads, tolerates **one** replica down for both reads and writes. The usual default for important data |
| W=3, R=1 | Fast reads, but a write fails if any replica is down |
| W=1, R=3 | Fast writes, slow and fragile reads |

**Latency note:** with W=2 you wait for the **second-fastest** replica, not the slowest, so p99 stays low. Some systems also send a backup request when a replica is slow ("speculative retry").

> ⚠️ **W + R > N is not linearizability** (see [§14](#14-corrections-to-the-source)). Sloppy quorums, concurrent writes and partially failed writes can still give surprising results. Say "reads see the latest *acknowledged* write under normal operation". If the interviewer needs strict guarantees (e.g. a lock service or a bank balance), switch to a **consensus-based** design (Raft/Paxos per partition).

---

## 10. Deep dive 4: conflict resolution

**When do conflicts happen?** Two clients write the same key concurrently, e.g. on opposite sides of a **network partition** (a cut cable, failed switch, bad firewall rule or heavy packet loss). AP says both writes are accepted, so later the system holds two different versions.

### Option 1: last-write-wins (LWW)

Attach a timestamp to every write; the highest one wins.

- **Pros:** simple, no siblings, no client logic. **Cassandra** uses it (per column), as do **DynamoDB global tables**.
- **Cons:** it **silently drops** the other write. And clocks on different servers drift, so "latest" can be wrong. **Measured:** with a 5-second clock skew, the write made **2 seconds later is the one thrown away**.
- **Fine when:** the data is write-once or immutable, or losing one of two concurrent writes is acceptable (a "last seen" time, a cache).

### Option 2: vector clocks (Dynamo, Riak)

A **vector clock** is a list of `(node, counter)` pairs stored with each version. The node coordinating a write increments its own counter.

![Vector clocks](images/07-vector-clocks.svg)

**Comparing two clocks:**

- Every counter in A ≥ the matching counter in B → **A is newer**: safe to overwrite B.
- A is bigger in some slot and B in another → **concurrent**: a real conflict. Keep **both** ("siblings").

**The cart example (tested):**

1. Start: `[shoes]` with `{N1:1}`.
2. Partition. On N1: add shirt → `{N1:2}`. On N2: add hat → `{N1:1, N2:1}`.
3. Compare: N1's clock is bigger in the N1 slot, N2's is bigger in the N2 slot → **concurrent**.
4. The partition heals. A `get` returns **both carts**. The app merges them (union) → `[shoes, shirt, hat]` and writes back with the merged context.
5. The coordinator takes the element-wise max and increments its own slot → `{N1:3, N2:1}`, which is newer than both siblings, so they're replaced.

**Costs and caveats:**

- **The client must merge.** That pushes complexity into every application, and business logic decides the merge. With a union merge, **a deleted item can reappear** (the Dynamo paper mentions this for carts).
- **Clocks grow** with the number of nodes that ever coordinated writes. Dynamo trimmed old entries past a threshold (about 10), accepting a small risk of false conflicts.
- **Better tools today:** **CRDTs** (data types that merge themselves automatically, e.g. sets and counters; Riak has them) and dotted version vectors. See [eventual consistency note §8](../../06-eventual-consistency/eventual-consistency.md#8-crdts-data-types-that-merge-themselves).

> **What to say in the interview:** "Default to LWW if losing a concurrent write is acceptable, because it's simpler. If not (carts, counters, collaborative data), use vector clocks with app-level merging, or CRDTs."

---

## 11. Deep dive 5: failure detection and repair

At 1,000 nodes, something is broken **every day**. The system must notice, cover and repair without humans.

![Failure handling](images/08-failure-handling.svg)

### ① Gossip: who is alive?

No central membership server. Every second, each node picks a random peer and exchanges its table of **heartbeat counters** for all nodes it knows. A node whose counter hasn't increased for a while is suspected dead.

- News spreads in **O(log N) rounds**. Measured: about **12 rounds for 100 nodes**, so at one round per second that's **~12 seconds**, not milliseconds as the video says.
- Real systems use smarter detectors: Cassandra's **phi-accrual** detector outputs a suspicion level based on heartbeat timing history, instead of a fixed timeout.

### ② Hinted handoff: temporary failures

A replica in the preference list is down, but we promised to accept writes.

- The write goes to the **next healthy node** beyond the preference list, together with a **hint**: "this belongs to D".
- In Dynamo this substitute counts toward W. That's a **sloppy quorum**: writes stay available, but the "W + R > N overlap" guarantee is weaker, because a read may not reach the substitute.
- When gossip says D is back, the substitute **streams the hinted writes** to D and deletes them.
- Hints are kept for a limited time (Cassandra: `max_hint_window`, **3 hours** by default). If a node is down longer, the hints are dropped and only ④ can fix it.

### ③ Read repair: fixing as you read

A quorum read gets replies from several replicas. If one has an **older** version (its vector clock is dominated), the coordinator returns the newest value and **writes it back** to the stale replica.

- Cheap, because the replies arrive anyway.
- But it only fixes keys that are **read**. Cold keys can stay stale forever without ④.

### ④ Anti-entropy with Merkle trees: fixing everything

![Merkle trees](images/09-merkle.svg)

Comparing two replicas key by key would mean sending the whole dataset over the network. Instead, each replica builds a **Merkle tree** (hash tree) over its key ranges:

- **Leaf** = hash of all key-value pairs in one **key range**. **Parent** = hash of its children. **Root** = one hash for everything.
- **Roots equal** → the replicas are identical. One comparison, done.
- **Roots differ** → compare children and **descend only where hashes differ**, until you reach the differing leaf ranges. Then sync just those ranges.
- **Measured:** 100,000 keys, one stale value, 1,024 leaves → **21 hash comparisons** → sync **91 keys** instead of 100,000.
- **Cost:** building the tree means reading all the data on disk, so it runs as a **scheduled job** (Cassandra's `nodetool repair`) and must finish within the tombstone grace period ([§6](#compaction-and-tombstones)).

**Which tool handles which failure:**

| Failure | Handled by |
|---|---|
| Node down for seconds to hours | Hinted handoff |
| A replica missed a write; key is read often | Read repair |
| Long outage, lost hints, bit rot, cold keys | Merkle-tree anti-entropy |
| Node dead for good | Remove it from the ring. Its ranges are **streamed** to the new owners from the surviving replicas |

---

## 12. Final design

![Final design](images/10-final-design.svg)

**Write path** (`put`, N=3, W=2):

1. The service's **smart client** hashes the key, looks up the ring, and sends the request to a replica of the key (C), which coordinates.
2. C builds the new **vector clock** from the client's context (incrementing its own counter).
3. C writes locally (WAL append + memtable) and **forwards the write in parallel** to D and E.
4. Each replica appends to its WAL, updates its memtable, and **acks**.
5. After **2 acks**, C replies "OK". The third replica catches up a moment later. If it's down, a substitute keeps a **hint**.

**Read path** (`get`, R=2):

1. Client → a replica of the key (coordinator).
2. The coordinator asks all 3 replicas and waits for the **first 2** replies.
3. It compares the vector clocks:
   - One version dominates → return it, and **read repair** any stale replica in the background.
   - The versions are **concurrent** → return all of them (siblings) plus the merged context. The client merges and writes back.

**Running in the background on every node:** gossip, hinted handoff replay, compaction, scheduled Merkle repair, and streaming of ranges when nodes join or leave.

> **About the load balancer / API gateway in the video's diagram:** for an internal store with a p99 < 10 ms budget, clients usually connect **directly** to the nodes through a token-aware driver. A gateway adds a network hop and a central component, against the "symmetric, no single point of failure" goal. A thin gateway only makes sense if outside clients must reach the store.

---

## 13. Code: a tested simulation

The full file is [kvstore.mjs](kvstore.mjs). Run it with `node kvstore.mjs`. It has no dependencies, and each mechanism is a small function with its own check. The excerpts below are simplified (the file also counts statistics).

```js
// Preference list: walk clockwise collecting N DISTINCT physical nodes
function preferenceList(ring, key, n) {
  const out = [];
  for (let i = firstIndex(ring, hash32(key)); out.length < n; i = (i + 1) % ring.length)
    if (!out.includes(ring[i].node)) out.push(ring[i].node);
  return out;
}

// Vector clocks: newer, older, equal or concurrent
compare(a, b) {
  let aBig = false, bBig = false;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if ((a[k] ?? 0) > (b[k] ?? 0)) aBig = true;
    if ((b[k] ?? 0) > (a[k] ?? 0)) bBig = true;
  }
  return aBig && bBig ? 'concurrent' : aBig ? 'after' : bBig ? 'before' : 'equal';
}

// Storage engine write: WAL first, then memtable, flush to an SSTable when full
put(k, v) {
  this.wal.push(JSON.stringify({ k, v }));
  this.memtable.set(k, v);
  if (this.memtable.size >= this.memtableLimit) this.flush();  // sorted, immutable, + Bloom filter
}

// Read: memtable, then SSTables newest → oldest, skipping files whose Bloom filter says "no"
for (const t of this.sstables) {
  if (!t.bloom.mightContain(k)) continue;      // no disk read
  const hit = t.get(k);
  if (hit) return hit.value === TOMBSTONE ? undefined : hit.value;
}
```

> 📊 **Test results:**
>
> | Check | Result |
> |---|---|
> | Load balance, 6 nodes | busiest node **2.41×** average with 1 point/node → **1.25×** with 16 → **1.09×** with 256 |
> | Add a 7th node | **15.4%** of keys move (ideal 14.3%; `hash % N` would move ~86%) |
> | Replicas via "next 2 points" with vnodes | **47.5%** of keys get 2+ copies on one machine · distinct-machine walk: **0** |
> | Stale reads right after a write (N=3) | W1/R1 **63%** · W1/R2 38% · W2/R2 **0%** · W3/R1 0% · W1/R3 0% |
> | LWW with 5 s clock skew | the write made 2 s **later** is discarded |
> | Vector clocks (the cart) | `{N1:2}` vs `{N1:1,N2:1}` → **concurrent** · merged `{N1:3,N2:1}` is after both |
> | Compaction (the video's example) | `ant=7, bear=9, dog=4`; apple and cat removed by tombstones |
> | Crash before flush | WAL replay restores the memtable, including the delete |
> | Bloom filter, 10 bits/key | false positives **0.79%** (theory 0.82%), false negatives **0** · 99.2% of missing-key file checks skipped |
> | Cluster N=3, W=2, one replica down | write succeeds, hint stored, handed off on recovery · quorum read repairs a stale replica |
> | Merkle trees, 100,000 keys, 1 differs | **21** hash comparisons → sync **91** keys |
> | Gossip, 100 nodes | everyone knows after **~12 rounds** (≈ 12 s at 1 round/s) |
>
> 🐛 **A bug the test caught:** the first Bloom filter had **4,107 false negatives**, which should be impossible. The cause was JavaScript: `x | 1` converts a large unsigned number into a **negative** 32-bit integer, so `(h1 + i*h2) % m` produced negative bit indexes. The fix is `(x | 1) >>> 0`. The "zero false negatives" check is what caught it, which is why every Bloom filter implementation should test exactly that.

---

## 14. Corrections to the source

| Video's claim | Correction |
|---|---|
| "DynamoDB… acts like W=1 and R=1", presented as this leaderless design | The video mixes up **Dynamo** (the 2007 paper, leaderless) with **DynamoDB** (the AWS service). DynamoDB has a **leader per partition** (Multi-Paxos). Writes go to the leader and are acknowledged once a **quorum** of replicas has them in their logs. Strongly consistent reads are served by the leader. Eventually consistent reads can go to any replica. DynamoDB doesn't expose vector clocks, and global tables use **last-writer-wins** |
| "W=1… we only write to one node" | The coordinator **sends the write to all N** and replies after W acks. The other replicas get it moments later |
| "W + R > N… you will never read stale data / strongly consistent" | Overlap gives "reads see the latest acknowledged write" in normal operation. It is **not linearizability**: sloppy quorums (hinted handoff), concurrent writes, writes that failed overall but reached one replica, and LWW clock skew can all produce stale or odd reads |
| "Two-phase commit, where every node must agree" as the alternative to quorums | 2PC is for **atomic commits across different shards**, not replicating one key. The real alternative for replication is **consensus** (Raft/Paxos), which needs a **majority**, not every node |
| Virtual nodes "ensure perfect load balancing" | **Better, not perfect.** Measured: 2.41× → 1.09× busiest/average with 256 vnodes. Cassandra 4.0 even lowered its default from 256 to **16 tokens** (with a smarter allocation algorithm), since many vnodes make repair and streaming more expensive |
| Replicate to "the next N−1 healthy nodes clockwise" | Must be N−1 **distinct physical machines** (measured: the naive walk doubles up on **47.5%** of keys with vnodes), ideally on different racks/AZs. Also, "skip unhealthy nodes" is the *sloppy quorum* / hinted handoff mechanism, which weakens guarantees. It isn't the normal replica choice |
| SSTable index "points to the offset in memory" | The offset **in the file** on disk (the index itself is often cached in memory) |
| "The write-ahead log… guarantees durability" | Only if it's **fsynced**. Cassandra's default syncs every **10 s**, so one node can lose recent writes. Replication covers that |
| Delete: "background compaction physically removes it" | Only after a **grace period** (Cassandra: `gc_grace_seconds`, 10 days) during which repair must run. Dropping tombstones earlier **resurrects deleted data** |
| Gossip: a failure "propagates through a 100-node cluster in milliseconds" | With one exchange per second, it takes **O(log N) rounds = seconds**. Measured: ~12 rounds for 100 nodes |
| Merkle trees: "isolate the exact key… in O(log N)" | Leaves usually cover a **range of keys**, and the whole range is synced. O(log n) comparisons holds for **one** difference; many differences walk much more of the tree |
| Cart merge result `{N1:2, N2:1}` | Fine for "dominates both", but the write-back is itself a new write, so the coordinator increments its counter: `{N1:3, N2:1}` |
| Load balancer + API gateway in front of the store | For an internal store with a 10 ms p99 target, clients usually connect **directly** via a ring-aware driver ([§12](#12-final-design)) |

---

## 15. Follow-up questions interviewers ask

| Question | Good answer |
|---|---|
| **One key is extremely hot** | Its N replicas are overloaded. Options: let reads be served by **any** replica (R=1) to spread the load, **cache** it in the clients or a cache tier, add more replicas for that key, or **split the key** (`counter#0..#9`, summed on read) for hot write keys |
| **Adding / removing a node** | It takes ownership of some token ranges (many small ones with vnodes) and **streams** that data from current replicas, then joins reads and writes. Removal streams its ranges to the new owners. Only ~1/N of the data moves |
| **Multiple data centres** | Place replicas in each DC (e.g. 3 + 3). Use **LOCAL_QUORUM** so requests wait only for the local DC (low latency), and replicate to the other DC asynchronously. **EACH_QUORUM** when you need both |
| **Range queries?** | Hash partitioning can't do them. Use a partition key + **sorted clustering key** within a partition, or an order-preserving partitioner (risks hot spots) |
| **TTL / expiring keys** | Store an expiry per value. Reads treat expired values as deleted, and compaction drops them (as tombstones). Same idea as expiry in [Pastebin](../03-pastebin/pastebin.md#10-deep-dive-4-expiry-and-cleanup) |
| **Large values (MBs)** | Keep values small (big values hurt compaction and latency for everyone). Put blobs in object storage and store the pointer |
| **Strong consistency for some data** | Quorum reads + writes for most needs. For compare-and-set or locks, use a **consensus** layer per partition (Cassandra's lightweight transactions use Paxos; etcd/TiKV use Raft) |
| **Counters (`incr`)** | Blind read-modify-write loses updates under concurrency. Use **CRDT counters** (per-node counts, summed on read) |
| **Retries and idempotency** | A retried `put` of the same value is harmless. Increments and appends are not, so use CRDTs or idempotency keys (see [idempotency](../../09-idempotency/idempotency.md)) |
| **Size-tiered vs leveled compaction** | Size-tiered: cheaper writes, more disk space and slower reads (good for write-heavy data). Leveled: fast reads, more write amplification (good for read-heavy data) |
| **What do you monitor?** | p99 latency per operation, pending compactions, SSTables per read, hints pending, repair progress, disk usage (keep headroom), dropped messages, GC pauses |

---

## 16. From the frontend's point of view

You won't build Cassandra as a frontend engineer, but the same ideas show up in client code all the time:

- **The browser already has key-value stores:** `localStorage` (synchronous, small, strings only) and **IndexedDB** (async, large, transactional). Choosing between them is a mini version of this design discussion.
- **Offline-first sync is this whole design in miniature:** each device is a "replica" that accepts writes while disconnected (AP), and syncing later needs **versions and conflict resolution**. Libraries like **Yjs** and **Automerge** use **CRDTs** for exactly this, e.g. collaborative editors.
- **"Last save wins" forms are LWW** and silently lose a colleague's edits. Better: send the version you loaded (`If-Match: <ETag>` or a `version` field) and get `412`/`409` on conflict, then show a merge UI. That's optimistic concurrency, the same "context" idea as `put(key, context, value)`.
- **Eventual consistency shows up in the UI:** a user saves, refreshes, and sees old data (a stale replica). Fixes: optimistic UI updates, read-your-writes (route the user's reads to where they wrote), or a short client-side overlay of their recent writes.
- **Shopping cart merges are UX decisions:** when two devices edit the cart offline, union is the Dynamo answer, but deleted items may come back. Tell the user ("We restored 1 item from your other device") instead of doing it silently.

---

## 17. What's expected at each level

| Level | Expectations |
|---|---|
| **Mid-level** | Clear requirements and API. Consistent hashing for partitioning, replication for availability, and the basic N/W/R quorum rule. Knows CAP and picks AP for the stated requirements. Can describe a WAL + memtable at a high level |
| **Senior** | Explains the **LSM write and read paths** (SSTables, Bloom filters, compaction). Virtual nodes and why. Leaderless replication with a coordinator and preference list. Explains quorum math **and its limits**. Compares LWW vs vector clocks with concrete trade-offs. Covers hinted handoff, read repair and Merkle trees, and which failure each one handles |
| **Staff+** | Raises the traps: **tombstone resurrection**, fsync and durability, sloppy quorums weakening W+R>N, distinct physical replicas and rack awareness, the hot-partition remedies. Contrasts leaderless with **leader-based (Raft) designs** and knows when to choose each. Talks about operations: repair scheduling, compaction strategy, monitoring, multi-DC with LOCAL_QUORUM |

---

## 18. Common mistakes

| Mistake | Better |
|---|---|
| Jumping straight to "use Cassandra" | You're designing the store, so explain the pieces |
| `hash(key) % N` for partitioning | Consistent hashing with virtual nodes |
| "Next N−1 nodes clockwise" with vnodes | N−1 **distinct** machines, ideally across racks/AZs |
| "W=1 means writing to one replica" | The write goes to all N; W is when you reply |
| "W+R>N means strongly consistent, full stop" | Latest *acknowledged* write in normal operation; for linearizability use consensus |
| Choosing LWW without saying what it loses | LWW drops concurrent writes and trusts clocks; say when that's OK |
| Vector clocks without saying who merges | The application merges siblings (or use CRDTs) |
| Deleting data instead of writing tombstones | Tombstones, kept for a grace period longer than the repair interval |
| "The WAL makes every write durable" | Only if fsynced. Batching trades a little durability, and replication covers it |
| Forgetting Bloom filters, compaction or the read path | Reads check memtable → newest SSTables; Bloom filters skip files; compaction bounds file count |
| Only one repair mechanism | Hinted handoff (short outages) + read repair (hot keys) + Merkle trees (everything else) |
| Putting a central coordinator / master in a "no SPOF" design | Every node is equal; membership via gossip; clients route via the ring |
| Mixing up Dynamo (paper) and DynamoDB (service) | Dynamo is leaderless; DynamoDB uses a leader per partition with Paxos |

---

## 19. Concepts used (links to the topic notes)

| Concept | Where it shows up | Note |
|---|---|---|
| Consistent hashing | Partitioning, virtual nodes, adding nodes | [04](../../04-consistent-hashing/consistent-hashing.md) |
| Eventual consistency / CAP / quorums / CRDTs | AP choice, N/W/R, conflicts, repair | [06](../../06-eventual-consistency/eventual-consistency.md) |
| Indexing (LSM vs B-tree) | The storage engine | [07](../../07-database-indexing/database-indexing.md) |
| Capacity estimation | Node count, Bloom filter RAM | [10](../../10-capacity-estimation/capacity-estimation.md) |
| Idempotency | Safe retries, counters | [09](../../09-idempotency/idempotency.md) |
| Circuit breakers / timeouts / retries | Slow replicas, speculative retries | [08](../../08-circuit-breaker-retries/circuit-breaker-and-retries.md) |
| Object storage (S3) | Where big values belong; S3 itself is a giant KV store | [02](../../02-object-storage-s3/object-storage-s3.md) |
| Rate limiter (Q2) | Redis Cluster is a KV store with hash slots | [Q2](../02-rate-limiter/rate-limiter.md) |
| Pastebin (Q3) | Expiry/TTL and cleanup, blobs vs metadata | [Q3](../03-pastebin/pastebin.md) |

---

## 20. Cheat sheet / revision

```text
FR          get(key) → value(s) + context · put(key, context, value) · delete = tombstone
NFR         1000s of nodes, PBs, M ops/s, incremental · p99 < 10 ms · AP (always writable)
            tunable consistency · durable · symmetric (no master, no SPOF)
NUMBERS     1 PB × 3 = 3 PB · ~4 TB usable/node → ~750 nodes (storage dominates)
            Bloom: 10 bits/key → ~5 GB RAM/node at 4 B keys
STORAGE     write: WAL append (fsync policy!) → memtable (sorted) → ack → flush → SSTable (immutable)
            read: memtable → SSTables newest→oldest · Bloom filter "definitely not" skips the file
            Bloom 10 bits/key, k=7 → ~0.8% FP, 0 FN · compaction merges (size-tiered vs leveled)
            tombstones kept for gc_grace (10 days) or deleted data RESURRECTS
PARTITION   consistent hashing ring · vnodes (1 → 2.4× busiest, 256 → 1.09×) · ~1/N moves on add
            no range scans → partition key + sorted clustering key
REPLICATE   N=3 · coordinator + next N−1 DISTINCT machines (rack/AZ aware) = preference list
            leaderless (Dynamo/Cassandra/Riak) vs leader+Raft (DynamoDB, etcd, Spanner)
QUORUM      write sent to all N, reply after W · read waits for R · W+R>N → overlap
            W2/R2 standard (tolerates 1 down) · not linearizable (sloppy quorum, concurrent writes)
CONFLICTS   LWW: simple, drops writes, clock skew (Cassandra, DynamoDB global tables)
            vector clocks: newer vs concurrent → siblings → app merges (Dynamo, Riak) · CRDTs
FAILURES    gossip (seconds, phi-accrual) · hinted handoff (sloppy quorum, hints ~3 h)
            read repair (hot keys) · Merkle anti-entropy (roots → differing ranges, scheduled)
            dead node → stream its ranges to new owners
EXTRAS      hot keys: spread reads / cache / split keys · multi-DC LOCAL_QUORUM · CRDT counters
            values small (blobs → S3) · TTL via tombstones
```

### The 45-minute plan

| Minutes | Step |
|---|---|
| 0–5 | Requirements: get/put/delete; scale, p99, **AP**, tunable, symmetric |
| 5–8 | API with `context`, and why `get` can return several values |
| 8–16 | **Storage engine:** WAL, memtable, SSTable, read path, Bloom filters, compaction, tombstones |
| 16–22 | **Partitioning:** ring, vnodes, smart client |
| 22–27 | **Replication:** coordinator, preference list of distinct machines, leaderless |
| 27–33 | **Quorums:** N/W/R, examples, what W+R>N does and doesn't guarantee |
| 33–38 | **Conflicts:** LWW vs vector clocks (cart example) |
| 38–43 | **Failures:** gossip, hinted handoff, read repair, Merkle trees |
| 43–45 | Final write/read path, and one follow-up (hot keys or multi-DC) |

### Self-check questions

1. Walk through what happens on one node when a `put` arrives. When is it acknowledged?
2. Why are SSTables immutable, and why does that make writes fast?
3. How does a Bloom filter answer "definitely not here"? Why can't it say "definitely here"?
4. What does compaction do, and why can't tombstones be dropped immediately?
5. Why consistent hashing instead of `hash % N`? What do virtual nodes fix, and what trap do they add for replication?
6. What's a preference list, and why should it span racks or zones?
7. N=3. What do W=1/R=1 and W=2/R=2 give you? Why does W+R>N work?
8. Name two ways a quorum system can still return stale data even with W+R>N.
9. Why is last-write-wins risky? When is it acceptable?
10. Compare `{A:2, B:1}` with `{A:1, B:2}`. What does the store do, and who resolves it?
11. What's the difference between hinted handoff, read repair and Merkle-tree anti-entropy? Which failure does each handle?
12. How does a Merkle tree find a single differing key range without sending all the data?
13. How long does gossip take to reach 100 nodes, roughly, and why?
14. How is DynamoDB (the service) different from the Dynamo paper design?
15. When would you choose a leader-based (Raft) store over this leaderless design?
