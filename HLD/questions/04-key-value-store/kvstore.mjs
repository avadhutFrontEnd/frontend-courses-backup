// Distributed key-value store, piece by piece (Dynamo / Cassandra style).
// Run: node kvstore.mjs   (no dependencies)
// Every mechanism from the note is a small function here, with a test that prints a number.
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const md5 = (s) => createHash('md5').update(s).digest();
const hash32 = (s) => md5(s).readUInt32BE(0);               // position on a 2^32 ring
const log = (...a) => console.log(...a);

// =============== 1. Consistent hashing ring with virtual nodes ===============
function makeRing(nodes, vnodes) {
  const points = [];
  for (const n of nodes) for (let i = 0; i < vnodes; i++) points.push({ pos: hash32(`${n}#${i}`), node: n });
  points.sort((a, b) => a.pos - b.pos);
  return points;
}
function firstIndex(ring, pos) {                              // binary search: first point clockwise
  let lo = 0, hi = ring.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (ring[mid].pos < pos) lo = mid + 1; else hi = mid; }
  return lo % ring.length;
}
// Preference list: walk clockwise, collecting N DISTINCT physical nodes.
function preferenceList(ring, key, n, distinct = true) {
  const out = [];
  for (let i = firstIndex(ring, hash32(key)), steps = 0; out.length < n && steps < ring.length; i = (i + 1) % ring.length, steps++) {
    const node = ring[i].node;
    if (!distinct || !out.includes(node)) out.push(node);
  }
  return out;
}

const NODES = ['A', 'B', 'C', 'D', 'E', 'F'];
const KEYS = Array.from({ length: 60_000 }, (_, i) => `user:${i}`);
{
  log('1. Load per node, 6 nodes, 60,000 keys (perfect = 10,000 each):');
  for (const v of [1, 16, 256]) {
    const ring = makeRing(NODES, v);
    const count = Object.fromEntries(NODES.map((n) => [n, 0]));
    for (const k of KEYS) count[ring[firstIndex(ring, hash32(k))].node]++;
    const vals = Object.values(count);
    log(`   ${String(v).padStart(3)} vnode(s)/node → busiest ${Math.max(...vals)}, quietest ${Math.min(...vals)}, max/avg = ${(Math.max(...vals) / 10_000).toFixed(2)}×`);
  }
  // adding a 7th node: only ~1/7 of keys should move
  const before = makeRing(NODES, 256), after = makeRing([...NODES, 'G'], 256);
  const moved = KEYS.filter((k) => before[firstIndex(before, hash32(k))].node !== after[firstIndex(after, hash32(k))].node).length;
  log(`   add node G → ${(100 * moved / KEYS.length).toFixed(1)}% of keys move (ideal 1/7 = 14.3%; hash mod N would move ~86%)`);

  // replicas: "next N-1 points clockwise" vs "next N-1 DISTINCT machines"
  const ring = makeRing(NODES, 256);
  const naiveBad = KEYS.filter((k) => new Set(preferenceList(ring, k, 3, false)).size < 3).length;
  const fixedBad = KEYS.filter((k) => new Set(preferenceList(ring, k, 3, true)).size < 3).length;
  log(`   N=3 replicas, naive "next 2 points": ${(100 * naiveBad / KEYS.length).toFixed(1)}% of keys have 2+ copies on the SAME machine · distinct walk: ${fixedBad}`);
  assert.equal(fixedBad, 0);
}

// =============== 2. Quorums: W + R > N ===============
// A write is SENT to all N replicas; the coordinator replies after W acks.
// Model the moment of the reply: exactly the W fastest replicas have the new value.
{
  log('2. Stale-read chance right after a successful write (N=3, 100,000 trials each):');
  const N = 3, TRIALS = 100_000;
  const pick = (k) => [0, 1, 2].sort(() => Math.random() - 0.5).slice(0, k);
  for (const [W, R] of [[1, 1], [1, 2], [2, 1], [2, 2], [3, 1], [1, 3]]) {
    let stale = 0;
    for (let t = 0; t < TRIALS; t++) {
      const hasNew = new Set(pick(W));
      if (!pick(R).some((r) => hasNew.has(r))) stale++;
    }
    log(`   W=${W} R=${R}  W+R${W + R > N ? '>' : '≤'}N  → stale ${(100 * stale / TRIALS).toFixed(1)}%`);
    if (W + R > N) assert.equal(stale, 0);
  }
}

// =============== 3. Conflicts: last-write-wins vs vector clocks ===============
const vc = {
  inc: (c, node) => ({ ...c, [node]: (c[node] ?? 0) + 1 }),
  merge: (a, b) => { const m = { ...a }; for (const [k, v] of Object.entries(b)) m[k] = Math.max(m[k] ?? 0, v); return m; },
  compare(a, b) {                       // 'before' | 'after' | 'equal' | 'concurrent'
    let aBig = false, bBig = false;
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if ((a[k] ?? 0) > (b[k] ?? 0)) aBig = true;
      if ((b[k] ?? 0) > (a[k] ?? 0)) bBig = true;
    }
    return aBig && bBig ? 'concurrent' : aBig ? 'after' : bBig ? 'before' : 'equal';
  },
};
{
  // LWW with clock skew: node 2's clock is 5 s behind. The REAL later write loses.
  const w1 = { value: 'cart=[shoes,shirt]', ts: 1_000_000 + 0 };          // node 1, real time t
  const w2 = { value: 'cart=[shoes,hat]', ts: 1_000_000 + 2_000 - 5_000 }; // node 2, real time t+2 s, clock -5 s
  const lww = w1.ts > w2.ts ? w1 : w2;
  log(`3. LWW with a 5 s clock skew: the write made 2 s LATER is ${lww === w1 ? 'DISCARDED' : 'kept'} (kept "${lww.value}")`);
  assert.equal(lww, w1);

  // The video's shopping cart, with vector clocks
  const base = { items: ['shoes'], clock: { N1: 1 } };
  const v1 = { items: [...base.items, 'shirt'], clock: vc.inc(base.clock, 'N1') }; // partition: written on N1
  const v2 = { items: [...base.items, 'hat'], clock: vc.inc(base.clock, 'N2') };   // partition: written on N2
  const rel = vc.compare(v1.clock, v2.clock);
  const merged = { items: [...new Set([...v1.items, ...v2.items])], clock: vc.inc(vc.merge(v1.clock, v2.clock), 'N1') };
  log(`   vector clocks: ${JSON.stringify(v1.clock)} vs ${JSON.stringify(v2.clock)} → ${rel} → both returned as siblings`);
  log(`   client merges → [${merged.items}] with clock ${JSON.stringify(merged.clock)}, which is after both: ${vc.compare(merged.clock, v1.clock)}/${vc.compare(merged.clock, v2.clock)}`);
  assert.equal(rel, 'concurrent');
  assert.equal(vc.compare({ N1: 2 }, { N1: 1 }), 'after');
}

// =============== 4. Storage engine: WAL + memtable + SSTables + Bloom filters + compaction ===============
class BloomFilter {
  constructor(n, bitsPerKey = 10) {
    this.m = Math.max(64, n * bitsPerKey);
    this.k = Math.max(1, Math.round((this.m / n) * Math.LN2));   // optimal k = (m/n)·ln 2
    this.bits = new Uint8Array(Math.ceil(this.m / 8));
  }
  #idx(key) {                                                    // double hashing: h1 + i·h2
    const d = md5(key), h1 = d.readUInt32BE(0), h2 = (d.readUInt32BE(4) | 1) >>> 0;   // `| 1` alone makes it a NEGATIVE int32
    return Array.from({ length: this.k }, (_, i) => (h1 + i * h2) % this.m);
  }
  add(key) { for (const i of this.#idx(key)) this.bits[i >> 3] |= 1 << (i & 7); }
  mightContain(key) { return this.#idx(key).every((i) => this.bits[i >> 3] & (1 << (i & 7))); }
}

const TOMBSTONE = Symbol('tombstone');
class SSTable {                        // immutable, sorted; "on disk"
  constructor(entries) {               // entries: [key, value][] sorted by key
    this.keys = entries.map((e) => e[0]);
    this.values = entries.map((e) => e[1]);
    this.bloom = new BloomFilter(entries.length);
    for (const k of this.keys) this.bloom.add(k);
  }
  get(key, stats) {
    if (!this.bloom.mightContain(key)) { stats.skipped++; return undefined; }  // no disk read
    stats.diskReads++;
    let lo = 0, hi = this.keys.length - 1;                     // binary search the sorted keys
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (this.keys[mid] === key) return { value: this.values[mid] };
      if (this.keys[mid] < key) lo = mid + 1; else hi = mid - 1;
    }
    return undefined;                                          // Bloom false positive
  }
}

class StorageEngine {
  constructor({ memtableLimit = 4, wal = [] } = {}) {
    this.memtableLimit = memtableLimit;
    this.wal = wal;                     // the append-only log "file"
    this.memtable = new Map();
    this.sstables = [];                 // newest first
    this.stats = { diskReads: 0, skipped: 0 };
    for (const line of wal) this.#apply(JSON.parse(line));   // crash recovery = replay the WAL
  }
  #apply({ k, v, del }) { this.memtable.set(k, del ? TOMBSTONE : v); }
  #write(rec) {
    this.wal.push(JSON.stringify(rec));  // 1. append to WAL (durable)
    this.#apply(rec);                   // 2. insert into memtable
    if (this.memtable.size >= this.memtableLimit) this.flush();
  }
  put(k, v) { this.#write({ k, v }); }
  delete(k) { this.#write({ k, del: true }); }   // a delete is a write of a tombstone
  flush() {
    const sorted = [...this.memtable].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    this.sstables.unshift(new SSTable(sorted));
    this.memtable.clear();
    this.wal.length = 0;                // data is safe in the SSTable now, so the WAL can go
  }
  get(k) {
    if (this.memtable.has(k)) { const v = this.memtable.get(k); return v === TOMBSTONE ? undefined : v; }
    for (const t of this.sstables) {    // newest → oldest; the first hit wins
      const hit = t.get(k, this.stats);
      if (hit) return hit.value === TOMBSTONE ? undefined : hit.value;
    }
    return undefined;
  }
  compact() {                           // merge all tables; newest value wins; drop tombstones
    const merged = new Map();
    for (const t of [...this.sstables].reverse()) t.keys.forEach((k, i) => merged.set(k, t.values[i]));
    // (Dropping tombstones is only safe when merging ALL tables and after the grace period: see the note.)
    const live = [...merged].filter(([, v]) => v !== TOMBSTONE).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    this.sstables = [new SSTable(live)];
    return live;
  }
}
{
  // The video's compaction example: file 1 (older) and file 2 (newer)
  const db = new StorageEngine({ memtableLimit: 100 });
  for (const [k, v] of [['ant', 1], ['apple', 3], ['bear', 9], ['cat', 2], ['dog', 4]]) db.put(k, v);
  db.flush();                                                      // SSTable 1
  db.put('ant', 7); db.delete('apple'); db.delete('cat');
  db.flush();                                                      // SSTable 2
  log(`4. before compaction: ${db.sstables.length} SSTables · get(ant)=${db.get('ant')} get(apple)=${db.get('apple')} get(bear)=${db.get('bear')}`);
  const live = db.compact();
  log(`   after compaction: 1 SSTable → ${live.map(([k, v]) => `${k}=${v}`).join(', ')}`);
  assert.deepEqual(live, [['ant', 7], ['bear', 9], ['dog', 4]]);

  // Crash recovery: writes that are still only in the memtable survive via the WAL
  const wal = [];
  const node = new StorageEngine({ memtableLimit: 1000, wal });
  node.put('x', 1); node.put('y', 2); node.delete('x');
  const restarted = new StorageEngine({ memtableLimit: 1000, wal });   // memtable lost, WAL kept
  log(`   crash before flush → replay ${wal.length} WAL lines → get(y)=${restarted.get('y')}, get(x)=${restarted.get('x')}`);
  assert.equal(restarted.get('y'), 2); assert.equal(restarted.get('x'), undefined);

  // Bloom filters: reads for missing keys almost never touch disk
  const big = new StorageEngine({ memtableLimit: 1000 });
  for (let i = 0; i < 10_000; i++) big.put(`key${i}`, i);           // → 10 SSTables
  for (let i = 0; i < 10_000; i++) big.get(`missing${i}`);
  const checks = big.stats.diskReads + big.stats.skipped;
  log(`   10,000 lookups of missing keys × ${big.sstables.length} SSTables: ${big.stats.skipped} of ${checks} file checks skipped by Bloom filters, ${big.stats.diskReads} wasted disk reads`);

  const bf = new BloomFilter(10_000, 10);
  for (let i = 0; i < 10_000; i++) bf.add(`in${i}`);
  let fp = 0; for (let i = 0; i < 100_000; i++) if (bf.mightContain(`out${i}`)) fp++;
  let fn = 0; for (let i = 0; i < 10_000; i++) if (!bf.mightContain(`in${i}`)) fn++;
  const theory = (1 - Math.exp(-bf.k * 10_000 / bf.m)) ** bf.k;
  log(`   Bloom filter, 10 bits/key, k=${bf.k}: false positives ${(100 * fp / 100_000).toFixed(2)}% (theory ${(100 * theory).toFixed(2)}%), false negatives ${fn}`);
  assert.equal(fn, 0);
}

// =============== 5. A tiny cluster: N=3, W=2, R=2, hinted handoff, read repair ===============
class Cluster {
  constructor(nodes, { N = 3, W = 2, R = 2 } = {}) {
    Object.assign(this, { N, W, R });
    this.ring = makeRing(nodes, 64);
    this.data = Object.fromEntries(nodes.map((n) => [n, new Map()]));   // node → key → {value, clock}
    this.hints = Object.fromEntries(nodes.map((n) => [n, []]));          // node → [{for, key, rec}]
    this.down = new Set();
  }
  #store(node, key, rec) {
    const cur = this.data[node].get(key);
    if (!cur || vc.compare(rec.clock, cur.clock) === 'after') this.data[node].set(key, rec);
  }
  put(key, value, context = {}) {
    const pref = preferenceList(this.ring, key, this.N);
    const coord = pref.find((n) => !this.down.has(n));
    const rec = { value, clock: vc.inc(context, coord) };
    let acks = 0;
    // sloppy quorum: a down replica's write goes to the next healthy node outside the list, with a hint
    const extras = preferenceList(this.ring, key, Object.keys(this.data).length).filter((n) => !pref.includes(n) && !this.down.has(n));
    for (const n of pref) {
      if (!this.down.has(n)) { this.#store(n, key, rec); acks++; }
      else if (extras.length) { const h = extras.shift(); this.hints[h].push({ for: n, key, rec }); acks++; }
    }
    if (acks < this.W) throw new Error('write failed: not enough replicas');
    return rec.clock;
  }
  get(key) {
    const pref = preferenceList(this.ring, key, this.N).filter((n) => !this.down.has(n));
    if (pref.length < this.R) throw new Error('read failed');
    const replies = pref.map((n) => ({ n, rec: this.data[n].get(key) }));   // ask all, use the first R
    const used = replies.slice(0, this.R);
    const newest = used.reduce((a, b) => (!a.rec ? b : !b.rec ? a : vc.compare(b.rec.clock, a.rec.clock) === 'after' ? b : a));
    let repaired = 0;                                                         // read repair
    for (const r of replies) if (newest.rec && (!r.rec || vc.compare(newest.rec.clock, r.rec.clock) === 'after')) { this.#store(r.n, key, newest.rec); repaired++; }
    return { value: newest.rec?.value, repaired };
  }
  recover(node) {                                                             // gossip says: node is back
    this.down.delete(node);
    let sent = 0;
    for (const holder of Object.keys(this.hints)) {
      this.hints[holder] = this.hints[holder].filter((h) => (h.for === node ? (this.#store(node, h.key, h.rec), sent++, false) : true));
    }
    return sent;
  }
}
{
  const c = new Cluster(NODES);
  const key = 'cart:42';
  const [r1, r2, r3] = preferenceList(c.ring, key, 3);
  c.down.add(r2);
  const clock = c.put(key, 'v1');
  log(`5. replicas for ${key}: ${r1},${r2},${r3} · ${r2} is down · put still succeeds (W=2) · hint held: ${Object.values(c.hints).flat().length}`);
  log(`   ${r2} has it before handoff? ${c.data[r2].has(key)} · after recover(): handed off ${c.recover(r2)} → ${c.data[r2].get(key)?.value}`);
  assert.equal(c.data[r2].get(key).value, 'v1');

  c.put(key, 'v2', clock);
  c.data[r3].set(key, { value: 'v1', clock });                 // make one replica stale
  const res = c.get(key);
  log(`   ${r3} made stale → quorum get returns "${res.value}", read repair fixed ${res.repaired} replica → ${r3} now "${c.data[r3].get(key).value}"`);
  assert.equal(c.data[r3].get(key).value, 'v2');
}

// =============== 6. Merkle trees: find the one differing key cheaply ===============
function merkle(entries, buckets = 1024) {           // leaves = hash of a key RANGE (bucket)
  const leaves = Array.from({ length: buckets }, () => []);
  for (const [k, v] of entries) leaves[hash32(k) % buckets].push(`${k}=${v}`);
  let level = leaves.map((l) => md5(l.sort().join('|')).toString('hex'));
  const levels = [level];
  while (level.length > 1) {
    const up = [];
    for (let i = 0; i < level.length; i += 2) up.push(md5(level[i] + level[i + 1]).toString('hex'));
    levels.unshift(level = up);
  }
  return { levels, leaves };
}
function diffMerkle(a, b) {                        // walk down only where hashes differ
  let compared = 0, frontier = [0];
  for (let d = 0; d < a.levels.length; d++) {
    const next = [];
    for (const i of frontier) {
      compared++;
      if (a.levels[d][i] !== b.levels[d][i]) next.push(...(d + 1 < a.levels.length ? [2 * i, 2 * i + 1] : [i]));
    }
    frontier = next;
  }
  return { buckets: frontier, compared };
}
{
  const replicaA = new Map(Array.from({ length: 100_000 }, (_, i) => [`k${i}`, `v${i}`]));
  const replicaB = new Map(replicaA);
  replicaB.set('k777', 'stale');
  const A = merkle(replicaA), B = merkle(replicaB);
  const { buckets, compared } = diffMerkle(A, B);
  const toSend = A.leaves[buckets[0]].length;
  log(`6. Merkle: 100,000 keys, 1 differs · roots equal? ${A.levels[0][0] === B.levels[0][0]} · ${compared} hash comparisons → bucket ${buckets} → sync ${toSend} keys instead of 100,000`);
  assert.equal(buckets.length, 1);
  assert(A.leaves[buckets[0]].some((e) => e.startsWith('k777=')));
}

// =============== 7. Gossip: how fast does news spread? ===============
{
  const rounds = [];
  for (let t = 0; t < 200; t++) {
    const n = 100, knows = new Set([0]);
    let r = 0;
    while (knows.size < n) {
      r++;
      for (const i of [...knows]) knows.add(Math.floor(Math.random() * n));   // each informed node tells 1 random peer
    }
    rounds.push(r);
  }
  const avg = rounds.reduce((a, b) => a + b) / rounds.length;
  log(`7. Gossip, 100 nodes, 1 random peer per round: everyone knows after ~${avg.toFixed(1)} rounds (max ${Math.max(...rounds)}) → ~${Math.round(avg)} s at 1 round/s, not milliseconds`);
}
log('all checks passed');
