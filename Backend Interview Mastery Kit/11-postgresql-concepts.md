# 11. PostgreSQL concepts

More detail: lessons [73 to 81](../Nodejs%20Backend%20Kit/73-sql-basics-from-node.md) and the [Postgres integrity guide](../Backend/postgres/postgresql-ddl-referential-integrity.md).

---

### 1. What is a primary key?
**Say it:** The column, or columns, that identify each row. It is unique and never null, and PostgreSQL creates an index for it.
**Follow-up, integer or UUID?** An integer is small and fast, but it shows how many rows you have and is easy to guess. A UUID can be created anywhere. Random UUIDs spread inserts over the whole index, so prefer version 7, which is ordered by time (`uuidv7()` is built in from PostgreSQL 18).

### 2. What is a foreign key?
**Say it:** A column that points to a row in another table. The database refuses an order for a user who does not exist. I choose what happens on delete: refuse, cascade, or set null.
**Trap:** PostgreSQL does **not** index the foreign key column by itself. Without an index, joins are slow, and so is deleting a parent row.

### 3. What are indexes?
**Say it:** A separate sorted structure that lets the database find rows without reading the whole table, like the index of a book. The usual type is a B-tree. Reads get faster, writes get a bit slower, and it uses disk space.

| Type | For |
|---|---|
| B-tree (default) | `=`, `<`, `>`, `BETWEEN`, `ORDER BY`, `LIKE 'abc%'` (with `text_pattern_ops` or C collation) |
| GIN | `jsonb`, arrays, full-text, and `LIKE '%abc%'` with `pg_trgm` |
| GiST | Ranges, geography, exclusion constraints |
| BRIN | Huge tables in natural order, such as logs by time |

### 4. When does an index not help?
**Say it:** When the query returns a large part of the table, when the table is small, or when the query does not match the index. Reading most of the table through an index is slower than reading it directly.

**Typical reasons an index is ignored**
- A function on the column: `WHERE lower(email) = …` needs an index on `lower(email)`.
- A wildcard at the start: `LIKE '%son'`.
- A composite index without its first column.
- Few different values, like a status where 99% is `paid`. A **partial index** helps for the rare one: `CREATE INDEX … WHERE status = 'pending'`.
- Old statistics: run `ANALYZE`.

### 5. What is a composite index?
**Say it:** One index on several columns. The order matters. An index on `(user_id, created_at)` helps queries on user_id, or on both, but not on created_at alone. It is like a phone book sorted by last name, then first name.

**Rule for the order:** columns with `=` first, then the column for the range or the sort.
**Covering index:** `INCLUDE (total)` stores an extra column, so the query may not need the table at all (Index Only Scan).

### 6. What is a unique constraint?
**Say it:** The database refuses a second row with the same value. It is the only safe protection against duplicates, because a check in my code can be passed by two requests at the same time.
**Trap:** several NULLs are allowed, unless you write `UNIQUE NULLS NOT DISTINCT`.

### 7. What are transactions?
**Say it:** A group of statements that succeed or fail together. If I take money from one account and the second step fails, rollback undoes the first.

### 8. Explain ACID

| Letter | Meaning | Example: transfer 100 |
|---|---|---|
| **Atomicity** | All or nothing | Both balances change, or none |
| **Consistency** | Rules stay true | `CHECK (balance >= 0)` holds |
| **Isolation** | Parallel transactions do not disturb each other | Nobody sees the money missing in between |
| **Durability** | After commit, it survives a crash | Written to the log on disk first (WAL) |

**Isolation levels (very common follow-up)**

| Level in PostgreSQL | What it does | What can still go wrong |
|---|---|---|
| Read committed (default) | Each statement sees what is committed at its start | Two reads in one transaction can differ; lost updates in read-then-write code |
| Repeatable read | The whole transaction sees one snapshot | Write skew. Conflicting updates fail with `40001` |
| Serializable | As if transactions ran one by one | Nothing, but you must retry on `40001` |

PostgreSQL never shows uncommitted data, not even when you ask for read uncommitted.

**MVCC in one line:** an update writes a new version of the row, so readers do not block writers and writers do not block readers. Old versions are removed by `VACUUM`.

### 9. What is normalization?
**Say it:** Storing each fact once. A customer's address is in one place, not in every order. Then an update cannot leave two different values.

- **1NF:** one value per cell, no lists like `"red,blue"`.
- **2NF:** each column depends on the whole key.
- **3NF:** each column depends on the key only, not on another column.

**Follow-up, when do you break it?** For read speed, on purpose. And `order_items.unit_price` is not a mistake: it is the price *at that time*, which is a different fact from today's price.

### 10 and 11. JOINs
**Say it:** A join combines rows from two tables by a condition.

| Join | Returns |
|---|---|
| INNER | Only rows that match on both sides |
| LEFT | All rows on the left; NULL where the right has no match |
| RIGHT | The mirror of LEFT. Rarely used: swap the tables instead |
| FULL | All rows of both |
| CROSS | Every combination |

**The classic trap**
```sql
SELECT u.name, o.id FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.status = 'paid';           -- removes users without orders: now it is an INNER JOIN
```
Put the condition in the `ON` part to keep all users.

### 12. What is GROUP BY?
**Say it:** It puts rows with the same value in one group and gives one result row per group, usually with count, sum or average. Each selected column must be in the group or inside an aggregate. PostgreSQL allows other columns of a table if you group by its primary key.

### 13. WHERE or HAVING?
**Say it:** WHERE filters rows before grouping. HAVING filters groups after it. So a condition on `COUNT(*)` must go in HAVING. Everything else belongs in WHERE, because it is faster to drop rows early.

**Logical order of a query:** FROM, JOIN, WHERE, GROUP BY, HAVING, SELECT, DISTINCT, ORDER BY, LIMIT. This explains why you cannot use a SELECT alias in WHERE.

### 14. What is a subquery?
**Say it:** A query inside another query. If it uses a column of the outer query, it is correlated, and in the simple case runs once per outer row.
**Trap:** `NOT IN (subquery)` returns nothing at all if the subquery contains a NULL. Use `NOT EXISTS`.

### 15. What is a CTE?
**Say it:** A named temporary result, written with `WITH`. It makes long queries readable, step by step. A recursive CTE can walk a tree, such as categories.
**Detail:** since PostgreSQL 12, a CTE used once is merged into the query. `MATERIALIZED` forces it to run separately.

### 16. What are window functions?
**Say it:** They calculate over a group of related rows, but keep every row. GROUP BY gives one row per group. A window function adds a rank, a running total or the previous value to each row.

`ROW_NUMBER` 1 2 3 4, `RANK` 1 2 2 4, `DENSE_RANK` 1 2 2 3. `LAG` and `LEAD` read the previous and next row. You cannot use them in WHERE, so wrap the query.

### 17. What is a connection pool?
**Say it:** A set of open connections that requests borrow and give back. Opening a PostgreSQL connection is expensive, because the server starts a process for each. The pool also limits how many are open.

**Size:** start with about 10 per process, and count all processes: 5 containers × 10 = 50, and the default server limit is 100. More connections than the database can work on makes everything slower. With Lambda or many containers, use PgBouncer or RDS Proxy.

### 18. What is query optimization?
**Say it:** I measure first. I find slow queries with `pg_stat_statements`, look at the plan with `EXPLAIN (ANALYZE, BUFFERS)`, fix the cause, and measure again.

**What to look for in the plan**
1. `Seq Scan` on a big table with `Rows Removed by Filter` in the thousands: an index is missing.
2. Estimated rows far from actual rows: run `ANALYZE`.
3. `Nested Loop` with a high `loops` value: many small lookups.
4. `Sort Method: external merge Disk`: the sort does not fit in memory.

**Usual fixes:** the right index, fewer columns, no N+1 queries, keyset pagination, and a summary table for heavy reports.

**N+1:** one query for 50 orders, then one query per order for its user, is 51 queries. Use a join, or one query with `WHERE id = ANY($1)`.

### 19. What is SQL injection?
**Say it:** User input that is put in the SQL text and becomes part of the command. I always send values separately as parameters, so the database never reads them as SQL. For names of columns, I use a fixed list.

```js
db.query(`SELECT * FROM users WHERE email = '${email}'`);  // ' OR '1'='1  returns everyone
db.query('SELECT * FROM users WHERE email = $1', [email]); // safe
```

### 20. Optimistic or pessimistic locking?
**Say it:** Pessimistic means I lock the row first with `SELECT … FOR UPDATE`, and others wait. Optimistic means I do not lock. I read a version number, and my update only works if the version is still the same. If not, I answer 409 and the user reloads.

<!-- code: api/src/users/user.repository.js#optimistic -->
```js
// Optimistic locking: the update works only if nobody changed the row since we read it
export async function updateNameIfUnchanged(db, { id, name, version }) {
  const { rows } = await db.query(
    `UPDATE users SET name = $2, version = version + 1
     WHERE id = $1 AND version = $3 RETURNING id, name, version`,
    [id, name, version]);
  return rows[0] ?? null; // null: someone else was first. Answer 409, let the client reload.
}
```

| | Pessimistic | Optimistic |
|---|---|---|
| Choose it when | Conflicts are common, the work is short | Conflicts are rare, or a person edits a form for minutes |
| Cost | Waiting, deadlocks | Retries |

**Often the best answer is neither:** one atomic statement, `UPDATE products SET stock = stock - 1 WHERE id = $1 AND stock > 0`.

---

# Extra questions I added

### 21. What is a deadlock?
**Say it:** Two transactions each hold a lock the other one needs. PostgreSQL notices after about a second and stops one with error `40P01`. I prevent it by always locking rows in the same order, and I retry the stopped transaction.

### 22. DELETE, TRUNCATE or DROP?
`DELETE` removes chosen rows and can be slow. `TRUNCATE` empties the table at once. `DROP` removes the table itself. In PostgreSQL all three can be rolled back.

### 23. How do you change a large live table safely?
**Say it:** In small steps that work with both the old and the new code. Add a nullable column, deploy code that writes both, fill old rows in batches, then switch reading, and remove the old column in a later release. I create indexes with `CONCURRENTLY` so writes are not blocked, and set a short `lock_timeout`.

### 24. `json` or `jsonb`?
`jsonb` is stored in a parsed form and can be indexed. Use it for data without a fixed shape. If you filter on a field all the time, give it a real column.

### 25. `timestamp` or `timestamptz`?
Always `timestamptz`. It stores a moment in time. `timestamp` has no zone, so nobody knows what it means later.

### 26. Replication or partitioning or sharding?
**Replica:** a copy for reading. It can be slightly behind, so read your own fresh writes from the primary. **Partitioning:** one table split into pieces in one server, for example by month. **Sharding:** data split over several servers. It is the last step, because joins and transactions across shards are hard.

### 27. PostgreSQL or MongoDB?
**Say it:** PostgreSQL by default, because most business data is related and needs transactions and joins. MongoDB fits documents that are read as a whole and have changing shapes. MongoDB also has transactions and `$lookup` joins, but the design works best when one document holds what one screen needs.

**MongoDB in five lines, if they ask**
- *Embed or reference?* Embed what you read together and what stays small. Reference what grows without limit or is shared. A document may have at most 16 MB.
- *Indexes:* the same B-tree ideas. For compound indexes, remember **ESR**: equality, sort, range.
- *Aggregation:* stages such as `$match`, `$group`, `$sort`, `$lookup`. Put `$match` first, so it can use an index.
- *Injection:* `{ "password": { "$ne": null } }` in a JSON body. Validate that fields are strings.
- *Mongoose:* adds schemas and hooks. Use `.lean()` for reads that need no document methods.
