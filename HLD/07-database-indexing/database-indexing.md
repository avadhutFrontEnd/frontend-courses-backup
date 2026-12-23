# Database Indexing: System Design

> **In one line:** an index is an extra data structure that tells the database **where** the rows you want are, so it can jump straight to them instead of reading the whole table. It turns *seconds* into *milliseconds*, in exchange for **extra storage and slower writes**.

---

## Table of contents

1. [Explain it simply](#1-explain-it-simply)
2. [The problem: full table scans](#2-the-problem-full-table-scans)
3. [What an index is](#3-what-an-index-is)
4. [B-tree (B+ tree): the default index](#4-b-tree-b-tree-the-default-index)
5. [Hash index](#5-hash-index)
6. [Composite and covering indexes](#6-composite-and-covering-indexes)
7. [Clustered vs secondary indexes](#7-clustered-vs-secondary-indexes)
8. [The cost of indexes](#8-the-cost-of-indexes)
9. [When the database ignores your index](#9-when-the-database-ignores-your-index)
10. [Geospatial indexes: "find places near me"](#10-geospatial-indexes-find-places-near-me)
11. [Inverted index: full-text search](#11-inverted-index-full-text-search)
12. [Choosing the right index](#12-choosing-the-right-index)
13. [Indexing from a frontend developer's view](#13-indexing-from-a-frontend-developers-view)
14. [More points worth knowing](#14-more-points-worth-knowing)
15. [Common mistakes and misconceptions](#15-common-mistakes-and-misconceptions)
16. [How it connects to other topics](#16-how-it-connects-to-other-topics)
17. [Cheat sheet / revision](#17-cheat-sheet--revision)

---

## 1. Explain it simply

> 📖 **Think of the index at the back of a textbook.** To find every page that mentions "photosynthesis", you could read all 600 pages (a **full table scan**), or you could look up "photosynthesis" in the alphabetical index at the back, see "pages 42, 97, 310", and turn straight there (an **index lookup**).
>
> - The index is **sorted** (alphabetical), which is why you find a word quickly.
> - The index is **extra pages** the publisher had to print (**storage cost**).
> - Every time the book is revised, the index must be updated too (**slower writes**).
> - It only helps for what it indexes. An index of *words* doesn't help you find "every page with a diagram".

Different kinds of searches need different kinds of index:

| Search | Index |
|---|---|
| Exact value or range | **B-tree** (the alphabetical index) |
| Words anywhere in a text | **Inverted index** |
| "Near me" on a map | **Geospatial index** |

---

## 2. The problem: full table scans

Databases store rows in fixed-size **pages** on disk: **8 KB in PostgreSQL, 16 KB in MySQL InnoDB**. To use data, a page must be loaded from disk into RAM.

Without an index, finding `WHERE email = 'john@x.com'` means a **full table scan**: load every page, check every row.

![Scan vs index](images/01-scan-vs-index.svg)

**Back-of-the-envelope** (from the video):

- 100 million users, ~100 rows per page → **1,000,000 pages**
- ~100 µs to read one page from an SSD
- Worst case ≈ **100 seconds** for one query. Prefetching and caching bring it down to seconds, still far too slow.

> 📊 **Measured** (SQLite, 1 million rows, in memory, so no disk at all): finding one user by email took **46 ms** with a scan vs **0.004 ms** with an index, about **10,000× faster**. On disk, with real traffic, the gap is far bigger.

---

## 3. What an index is

An index is a **separate data structure, stored on disk**, that maps **values → where the rows are** (which page, or the row's primary key).

```sql
CREATE INDEX idx_users_email ON users (email);
```

With the index, a query: (1) reads a few **index pages** to find the location, then (2) reads **only the data page(s)** it needs. The database's **query planner** decides automatically whether to use an index. You never reference it in the query.

---

## 4. B-tree (B+ tree): the default index

The B-tree is **by far the most common index**. `CREATE INDEX` gives you one by default in PostgreSQL, MySQL, SQLite, Oracle and SQL Server.

- It's a tree where **every node is one disk page** holding a **sorted** list of keys and pointers.
- Internal nodes point to child nodes. **Leaf nodes** point to the actual rows.

### Exact lookup

![B-tree lookup](images/02-btree-lookup.svg)

`WHERE age = 51`: start at the root, follow the pointer for the range that contains 51, repeat until you reach a leaf, then fetch the row.

**Why so few reads?** Each node holds hundreds of keys (high **fan-out**). With a fan-out of ~500:

| Levels | Rows it can index |
|---|---|
| 1 | 500 |
| 2 | 250,000 |
| 3 | 125,000,000 |
| 4 | 62,500,000,000 |

So **3–4 page reads find any row among hundreds of millions**, and the top levels are almost always cached in RAM.

### Range queries and sorting

![B-tree range](images/03-btree-range.svg)

Real databases use a **B+ tree**: all row pointers sit in the **leaves**, and the leaves are **linked in sorted order**. For `WHERE age BETWEEN 51 AND 75`, find the first leaf once, then **walk right along the leaves** until passing 75.

**A B-tree handles:**

- `=`, `<`, `>`, `BETWEEN`, `IN`
- `ORDER BY` (rows are already sorted, so there's no sort step)
- Prefix search: `LIKE 'piz%'`
- `MIN` / `MAX`

> ℹ️ The video's range example loads several branches of the tree. In a B+ tree the database finds the start **once**, then scans the linked leaves.

**Complexity:** search, insert and delete are `O(log n)`.

---

## 5. Hash index

A hash index is just a **hash map on disk**: `hash(value) → bucket → row location`.

![Hash index](images/04-hash-index.svg)

| | Hash index | B-tree |
|---|---|---|
| Exact match `=` | `O(1)` | `O(log n)` (3–4 page reads, nearly as fast in practice) |
| Range / `ORDER BY` / prefix | ❌ (hashing destroys order) | ✅ |

**In practice:** hash indexes are **rarely chosen in databases** because a B-tree is nearly as fast for exact matches and does much more. PostgreSQL does offer `USING hash`, but it's a niche choice. Hash tables are everywhere **in memory**, though: Redis, Memcached, and every language's `Map` / `dict`.

---

## 6. Composite and covering indexes

### Composite (multi-column) index

```sql
CREATE INDEX idx_users_city_age ON users (city, age);
```

The index is sorted by `city` first, then by `age` **within each city**, just like a phone book is sorted by last name, then first name.

![Composite index](images/09-composite-index.svg)

**Leftmost prefix rule:** an index on `(a, b, c)` can be used for `a`, `a + b` or `a + b + c`, but **not** for `b` or `c` alone. You can't use a phone book to find everyone named "Rahul" across all last names.

**Column order tips:**

1. Columns filtered with **`=`** go **first**.
2. Then the column used for a **range or `ORDER BY`**.
3. Example: `WHERE user_id = ? ORDER BY created_at DESC` → index on `(user_id, created_at)`.

### Covering index

If the index **contains every column the query needs**, the database answers **from the index alone** and never touches the table:

```sql
-- index on (city, age): this needs only city and age → "covering"
SELECT city, age FROM users WHERE city = 'Pune' AND age BETWEEN 30 AND 35;
```

> 📊 **Measured** (SQLite `EXPLAIN QUERY PLAN`, 1M rows):
>
> | Query | Plan |
> |---|---|
> | `city=? AND age=?` | `SEARCH … USING INDEX idx_city_age (city=? AND age=?)` ✅ |
> | `city=?` | `SEARCH … USING INDEX idx_city_age (city=?)` ✅ |
> | `age=?` | `SCAN users` ❌ (not the leftmost column) |
> | `SELECT city, age … city=? AND age BETWEEN …` | `SEARCH … USING COVERING INDEX` ✅✅ |

PostgreSQL supports `INCLUDE (...)` to add extra columns to an index purely for covering: `CREATE INDEX ON orders (user_id) INCLUDE (status, total);`

---

## 7. Clustered vs secondary indexes

| | Clustered (primary) index | Secondary index |
|---|---|---|
| What it stores | The **table rows themselves**, sorted by the key | Key → pointer to the row (or its primary key) |
| How many per table | One (the table can only be sorted one way) | As many as you like |
| Example | MySQL InnoDB: the table **is** a B+ tree on the primary key | `CREATE INDEX` on `email`, `city`, … |

- **InnoDB:** a secondary index lookup finds the **primary key**, then does a **second lookup** in the clustered index. That's why covering indexes help so much there.
- **PostgreSQL:** tables are stored as an unordered "heap", and every index points to a row location. (`CLUSTER` can reorder a table once, but it isn't maintained.)
- **Tip for InnoDB:** prefer a **short, ever-increasing primary key** (auto-increment, or a time-ordered ID such as UUIDv7). Random UUIDv4 keys scatter inserts all over the tree, causing page splits.

---

## 8. The cost of indexes

Indexes aren't free. **Every index must be updated on every `INSERT`, on every `UPDATE` of its columns, and on every `DELETE`.**

> 📊 **Measured** (SQLite, 300,000 inserts):
>
> | Indexes on the table | Insert time |
> |---|---|
> | 0 | 0.23 s |
> | 1 | 0.52 s |
> | 2 | 0.78 s |
> | 4 | **1.58 s** (~7× slower) |

**Other costs:**

- **Storage:** indexes can take as much space as the table itself.
- **Memory:** to be fast, the hot parts of an index must fit in RAM.
- **Locking and maintenance:** building an index on a huge table takes time. Use `CREATE INDEX CONCURRENTLY` in PostgreSQL to avoid blocking writes.

**Rule:** index for **the queries you actually run**, especially frequent and slow ones, and drop indexes nobody uses. Read-heavy tables can afford more indexes than write-heavy ones.

---

## 9. When the database ignores your index

Having an index doesn't mean it gets used. Common reasons for a **full scan anyway**:

| Query pattern | Why the index can't help | Fix |
|---|---|---|
| `WHERE LOWER(email) = '…'` | The index stores `email`, not `LOWER(email)` | **Expression index:** `CREATE INDEX ON users (LOWER(email));` |
| `WHERE name LIKE '%pizza%'` | A leading wildcard has no sorted starting point | Inverted / trigram index (section 11) |
| `WHERE age = 30` with index `(city, age)` | Not the leftmost column | Index on `(age)`, or reorder the columns |
| `WHERE status = 'active'`, and 95% of rows are active | **Low selectivity**: a scan is cheaper than millions of index lookups | **Partial index** on the rare values: `… WHERE status = 'pending'` |
| `WHERE phone = 9876543210` with `phone` stored as text | A type mismatch forces a conversion on every row | Compare using the same type |
| `WHERE a = 1 OR b = 2` | One index can't cover both sides | Separate indexes (the database may combine them), or `UNION` |
| Tiny table | Scanning 3 pages is cheaper than using an index | Nothing to fix |

### Always check with `EXPLAIN`

```sql
EXPLAIN ANALYZE SELECT * FROM users WHERE email = 'john@x.com';
-- Bad:  Seq Scan on users  (… rows=100000000 …)
-- Good: Index Scan using idx_users_email on users (… rows=1 …)
```

Look for `Seq Scan` / `SCAN` (full scan) vs `Index Scan` / `Index Only Scan` / `SEARCH … USING INDEX`.

---

## 10. Geospatial indexes: "find places near me"

Interview problems like **Yelp, Uber, Tinder or "find nearby friends"** need queries like "all restaurants within 2 km".

### Why a B-tree struggles

A B-tree sorts in **one dimension**. Location has **two** (latitude and longitude).

![Geo problem](images/05-geo-problem.svg)

An index on `lat` returns a whole horizontal **strip** of the world, an index on `lng` returns a vertical strip, and the database must **intersect** them, reading far more rows than it needs.

### Option 1: Geohash

![Geohash](images/06-geohash.svg)

1. Split the world into a grid, label the cells, and split each cell again, recursively.
2. Each location becomes a **string**. Longer string = smaller cell = more precise.
3. **Nearby places usually share a prefix**, so "near me" becomes a **prefix/range query on a normal B-tree**.

Real geohashes use base32: central Bengaluru is `tdr1v9q`, and nearby Koramangala is `tdr1w6u`. Both start with `tdr1`.

> ⚠️ **Edge case:** two points just across a cell border can have **different prefixes**. Always search the **cell plus its 8 neighbours**, then filter by real distance.

```bash
# Redis GEO stores geohashes in a sorted set
GEOADD places 77.5946 12.9716 "cafe-mg-road"
GEOSEARCH places FROMLONLAT 77.60 12.97 BYRADIUS 2 km ASC
```

### Option 2: Quadtree

Split a region into **4 equal quadrants**, and keep splitting any quadrant that has more than **K** points. Dense cities get deep, small cells, and empty oceans stay as one big cell. It's a **tree**, not a string. Quadtrees were foundational and are still common **in memory** (games, maps, some services), but they're less common as on-disk database indexes.

### Option 3: R-tree

Instead of fixed equal splits, an R-tree **groups nearby objects into bounding rectangles** (which may overlap), then groups those rectangles into bigger ones, and so on. A search only descends into rectangles that intersect the query area. It works for **shapes** too (roads, delivery zones), not just points.

![Quadtree vs R-tree](images/07-quadtree-rtree.svg)

```sql
-- PostgreSQL + PostGIS: R-tree-style index via GiST
CREATE INDEX idx_places_geom ON places USING GIST (geom);

SELECT name FROM places
WHERE ST_DWithin(geom::geography, ST_MakePoint(77.60, 12.97)::geography, 2000); -- within 2 km
```

### Which one where?

| Technique | Where you'll see it | Why |
|---|---|---|
| **Geohash** | Redis GEO, DynamoDB/Cassandra designs, many custom systems | Simple, and reuses ordinary B-tree / sorted-key indexes |
| **Quadtree** | In-memory services, games, map tiling | Adapts to density; easy to build in memory |
| **R-tree** | **PostGIS**, SQLite R*Tree, Oracle Spatial | Handles shapes and ranges well on disk |
| **BKD tree** | **Elasticsearch / OpenSearch** (Lucene) `geo_point` | Lucene's general structure for multi-dimensional points |

**In an interview:** say "this is 2D data, so I need a geospatial index", then name one (e.g. "Redis GEO with geohashes" or "PostGIS"), and mention the trade-off.

---

## 11. Inverted index: full-text search

`WHERE name LIKE '%pizza%'` can't use a B-tree: the B-tree is sorted from the **first** character, so a leading wildcard means a full scan. (`LIKE 'pizza%'` is fine, since that's a prefix.)

An **inverted index** flips the relationship: instead of *document → words*, store **word → list of documents containing it**.

![Inverted index](images/08-inverted-index.svg)

**How it's built (text analysis):**

1. **Tokenize:** split into words.
2. **Normalize:** lowercase, strip accents.
3. **Drop stop words** ("the", "and", "are").
4. **Stem:** "queries" → "query", "running" → "run".

**Searching:** look up each word's list and **intersect** (AND) or **union** (OR) the lists. Ranking (e.g. **BM25**: how often the word appears, and how rare it is overall) orders the results.

| Tool | How |
|---|---|
| **Elasticsearch / OpenSearch** (Lucene) | Built around inverted indexes: search bars, logs, e-commerce search |
| **PostgreSQL full-text** | `CREATE INDEX ON docs USING GIN (to_tsvector('english', body));` then `WHERE to_tsvector('english', body) @@ to_tsquery('pizza')` |
| **PostgreSQL `pg_trgm`** | Trigram GIN index that makes `LIKE '%pizza%'` and fuzzy matches fast: `CREATE INDEX ON businesses USING GIN (name gin_trgm_ops);` |

**In an interview:** "search inside text" → "I'll use an inverted index, e.g. Elasticsearch, kept in sync from the main database via change events".

---

## 12. Choosing the right index

![Decision flowchart](images/10-decision.svg)

1. **Is this query slow or frequent, and is the table big?** If not, don't add an index.
2. **What are you searching by?**
   - Exact values, ranges, sorting, prefixes → **B-tree** (the default, ~all of your indexes)
   - Words inside text → **inverted index**
   - Location → **geospatial index**
   - Pure exact-match key lookups in memory → **hash** (usually a key-value store or cache)

> 💡 In interviews you rarely need to implement an index. What matters is spotting **which queries would be slow**, **which columns to index** (and in what order), and **when you need a special index type**.

---

## 13. Indexing from a frontend developer's view

Every list, filter, sort and search box in your UI becomes a query, and its speed depends on indexes.

### Pagination: avoid big OFFSETs

```sql
-- Page 5000 with OFFSET: the DB still walks and throws away 100,000 rows
SELECT * FROM posts ORDER BY created_at DESC LIMIT 20 OFFSET 100000;

-- Keyset / cursor pagination: jumps straight there using an index on (created_at, id)
SELECT * FROM posts
WHERE (created_at, id) < ('2026-12-01 10:00:00', 98765)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

That's why APIs return a `nextCursor` instead of page numbers for infinite scroll.

### Other UI → index mappings

| UI feature | Query | Index |
|---|---|---|
| "My orders, newest first" | `WHERE user_id = ? ORDER BY created_at DESC` | `(user_id, created_at)` |
| Table with status filter + date sort | `WHERE status = ? ORDER BY created_at` | `(status, created_at)` |
| Search-as-you-type on names | `WHERE name LIKE 'ra%'` | B-tree on `name` (prefix), or a search engine |
| Search bar ("pizza near me") | Text + location | Elasticsearch (inverted + geo) |
| Login by email (case-insensitive) | `WHERE LOWER(email) = ?` | Expression index on `LOWER(email)` |

Also **debounce** search inputs: even with a perfect index, firing a query on every keystroke wastes capacity.

---

## 14. More points worth knowing

### Unique indexes enforce rules

`CREATE UNIQUE INDEX ON users (email);` makes the database **reject duplicates**, even under concurrent sign-ups that app-level checks would miss. Primary keys get one automatically.

### Index your foreign keys

Joins like `orders.user_id = users.id` and cascading deletes need an index on `orders.user_id`. PostgreSQL does **not** create it automatically.

### Partial and expression indexes (PostgreSQL)

```sql
CREATE INDEX ON orders (created_at) WHERE status = 'pending'; -- small index, only the rows you query
CREATE INDEX ON users (LOWER(email));                         -- matches WHERE LOWER(email) = ?
```

### LSM trees: the write-optimized alternative

Write-heavy databases (**Cassandra, RocksDB, LevelDB, ScyllaDB**, and partly DynamoDB) use **LSM trees** instead of B-trees:

1. Writes go to an **in-memory buffer**, which is flushed to disk as **sorted, immutable files**.
2. Background **compaction** merges those files.

| | B-tree | LSM tree |
|---|---|---|
| Writes | In-place updates (random I/O) | Sequential appends: **very fast** |
| Reads | Fast, one tree | May check several files (Bloom filters help) |
| Best for | Read-heavy, OLTP | Write-heavy (logs, events, time series) |

### Indexes in NoSQL and search systems

- **DynamoDB:** you query by partition key (+ sort key). Other access patterns need **Global/Local Secondary Indexes (GSI/LSI)**, which are designed up front.
- **MongoDB:** B-tree indexes much like SQL, including compound, text and `2dsphere` (geo) indexes.

---

## 15. Common mistakes and misconceptions

| Mistake / myth | Reality |
|---|---|
| "Index every column, just in case." | Each index slows writes (measured ~7× with 4 indexes) and uses storage and RAM. Index for real queries. |
| "I added an index, so the query is fast." | Functions, leading `%`, wrong column order or low selectivity can make the DB skip it. Check `EXPLAIN`. |
| Composite index in the wrong order | `(created_at, user_id)` doesn't help `WHERE user_id = ?`. Put equality columns first. |
| Separate single-column indexes instead of one composite | Two indexes on `city` and `age` are usually worse than one on `(city, age)` for queries that use both. |
| Indexing low-selectivity columns (boolean, status with 2 values) | The planner often ignores them. Use a partial index for the rare value. |
| `LIKE '%term%'` on a big table | Always a scan with a B-tree. Use trigram or full-text indexes, or a search engine. |
| Big `OFFSET` pagination | Gets slower every page. Use keyset/cursor pagination. |
| Forgetting foreign-key indexes | Slow joins and slow cascading deletes. |
| Random UUIDv4 as the clustered primary key (InnoDB) | Scattered inserts and page splits. Use sequential or time-ordered IDs. |
| Using lat/lng B-tree indexes for "near me" | Reads huge strips of data. Use a geospatial index. |

---

## 16. How it connects to other topics

- **Consistent hashing:** indexes speed up lookups **within** one database; consistent hashing decides **which database server (shard)** holds a key in the first place. Queries that don't include the shard key must hit every shard, and no index fixes that (see [consistent hashing](../04-consistent-hashing/consistent-hashing.md)).
- **Eventual consistency:** search indexes (Elasticsearch) and NoSQL global secondary indexes are usually updated **asynchronously**, so a just-saved item may not show up in search for a moment (see [eventual consistency](../06-eventual-consistency/eventual-consistency.md)).
- **Object storage (S3):** S3 has no query indexes. Its "index" is the key (with prefix partitioning), which is why you keep searchable metadata in a database with proper indexes (see [object storage](../02-object-storage-s3/object-storage-s3.md)).
- **Rate limiting:** a single unindexed query can take down a database. Rate-limit expensive endpoints like search and export (see [rate limiting](../03-rate-limiting/rate-limiter.md)).
- **CDN / caching:** for hot, read-heavy queries, caching the result (CDN, Redis) avoids hitting the index at all (see [CDN](../01-cdn/cdn.md)).

---

## 17. Cheat sheet / revision

```text
PROBLEM     no index → full table scan: read every page (8 KB Postgres / 16 KB InnoDB)
            100M rows ≈ 1M pages ≈ seconds · measured 1M rows: 46 ms scan vs 0.004 ms index
INDEX       extra on-disk structure: value → row location · planner picks it automatically
B-TREE      default · sorted · shallow (3–4 levels for 100M+ rows) · O(log n)
            B+ tree: leaves linked → ranges, ORDER BY, prefix LIKE 'abc%', MIN/MAX
HASH        O(1) exact match only · no ranges/sort · rare in DBs, common in memory (Redis)
COMPOSITE   (a, b, c) works for a | a+b | a+b+c, NOT b alone · equality columns first, then range/sort
COVERING    index has all needed columns → no table lookup (INCLUDE in Postgres)
CLUSTERED   table stored in PK order (InnoDB); secondary → PK → row
COST        every write updates every index (measured 4 indexes ≈ 7× slower inserts) + storage
IGNORED IF  function on column · leading % · not leftmost · low selectivity · type mismatch → EXPLAIN
GEO         2D → geohash (prefix, + 8 neighbours; Redis) · quadtree (in-memory) · R-tree (PostGIS) · BKD (Elastic)
TEXT        inverted index: word → doc list (tokenize, lowercase, stem) · Elasticsearch, Postgres GIN, pg_trgm
EXTRAS      unique indexes · index foreign keys · partial & expression indexes · LSM trees for heavy writes
FRONTEND    keyset pagination (not OFFSET) · (user_id, created_at) for "my items newest first" · debounce search
```

### 30-second interview answer

> "Without an index the database scans every page of the table, which is too slow at scale. I'd add B-tree indexes on the columns we filter and sort by, composite where queries combine columns, with equality columns first, so lookups take a few page reads, and ranges and ORDER BY come for free. I'd keep the number of indexes in check because each one slows writes, and verify with EXPLAIN. For special queries I'd use special indexes: an inverted index (Elasticsearch or Postgres full-text) for text search, and a geospatial index (geohash in Redis or an R-tree via PostGIS) for 'near me' queries."

### Self-check questions

1. Why is a full table scan slow? Estimate it for 100M rows.
2. Why can a B-tree find one row among 100M with only 3–4 page reads?
3. Why can't a hash index answer `WHERE age > 30`?
4. With an index on `(city, age)`, which of these use it: `city = ?`, `age = ?`, `city = ? AND age > ?`?
5. What is a covering index, and why does it make queries faster?
6. Name three reasons the database might ignore your index.
7. Why is `LIKE '%pizza%'` slow, and what index fixes it?
8. Why don't B-trees work well for "restaurants within 2 km"? Explain how geohashing helps, and its edge case.
9. Why is `OFFSET 100000` slow, and what's the alternative?
