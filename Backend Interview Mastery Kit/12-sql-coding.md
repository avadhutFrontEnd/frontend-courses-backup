# 12. SQL coding questions

All queries were run on PostgreSQL 18 with the data in [seed.sql](code/sql/seed.sql), and the results are checked in [sql.test.js](code/sql/sql.test.js).

**Tables:** `users(id, name, email, created_at)`, `orders(id, user_id, total_amount, status, created_at)`. For question 10 we also need `products(id, name, category)` and `order_items(order_id, product_id, quantity)`. Your list does not mention them, so in an interview **ask for them, or state that you assume them**.

**Before you write:** ask which orders count. Do cancelled orders belong to "spending"? Usually only `paid` does. Asking this shows you think about the business.

---

## 1. Users who placed orders

<!-- code: sql/queries.sql#usersWithOrders -->
```sql
SELECT u.id, u.name
FROM users u
WHERE EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id);
```

**Why `EXISTS`?** It stops at the first order it finds. A `JOIN` gives one row per order, so a user with five orders appears five times and you need `DISTINCT`.

## 2. Users who never ordered

<!-- code: sql/queries.sql#usersWithoutOrders -->
```sql
SELECT u.id, u.name
FROM users u
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id);
```

The same with a join (called an anti-join):

<!-- code: sql/queries.sql#usersWithoutOrdersJoin -->
```sql
SELECT u.id, u.name
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.id IS NULL;
```

**Trap:** `WHERE id NOT IN (SELECT user_id FROM orders)` returns **no rows** if a single `user_id` is NULL.

## 3. Total spent by each user

<!-- code: sql/queries.sql#totalPerUser -->
```sql
SELECT u.id, u.name, COALESCE(SUM(o.total_amount), 0) AS total_spent
FROM users u
LEFT JOIN orders o ON o.user_id = u.id AND o.status = 'paid'
GROUP BY u.id
ORDER BY u.id;
```

`LEFT JOIN` keeps users without orders, and `COALESCE` turns NULL into 0. The status is in the `ON` part. In `WHERE`, it would remove those users again.

## 4. Top five customers

<!-- code: sql/queries.sql#topFive -->
```sql
SELECT u.id, u.name, SUM(o.total_amount) AS total_spent
FROM users u
JOIN orders o ON o.user_id = u.id
WHERE o.status = 'paid'
GROUP BY u.id
ORDER BY total_spent DESC, u.id
LIMIT 5;
```

**Follow-up:** *Two customers share place five?* `LIMIT` cuts one off. Use `FETCH FIRST 5 ROWS WITH TIES` with `ORDER BY total_spent DESC` alone.

## 5. Second-highest order amount

<!-- code: sql/queries.sql#secondHighest -->
```sql
SELECT (
  SELECT DISTINCT total_amount
  FROM orders
  ORDER BY total_amount DESC
  LIMIT 1 OFFSET 1
) AS second_highest;
```

`DISTINCT` matters: with 900, 900, 500 the answer is 500. The outer `SELECT` returns NULL, and not zero rows, when there is no second value.

**N-th highest in general:**

<!-- code: sql/queries.sql#nthHighest -->
```sql
SELECT DISTINCT total_amount
FROM (
  SELECT total_amount, DENSE_RANK() OVER (ORDER BY total_amount DESC) AS rnk
  FROM orders
) ranked
WHERE rnk = 2;
```

## 6. Duplicate emails

<!-- code: sql/queries.sql#duplicateEmails -->
```sql
SELECT lower(email) AS email, COUNT(*) AS copies, array_agg(id ORDER BY id) AS user_ids
FROM users
GROUP BY lower(email)
HAVING COUNT(*) > 1;
```

**Follow-up: delete them, keep the oldest**

<!-- code: sql/queries.sql#deleteDuplicates -->
```sql
DELETE FROM users u
USING (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY lower(email) ORDER BY id) AS copy_number
  FROM users
) d
WHERE u.id = d.id AND d.copy_number > 1;
```

Then add a unique index, or the problem comes back. In real life, first move the orders of the deleted users to the one you keep.

## 7. Users with more than five orders

<!-- code: sql/queries.sql#moreThanFive -->
```sql
SELECT u.id, u.name, COUNT(*) AS order_count
FROM users u
JOIN orders o ON o.user_id = u.id
GROUP BY u.id
HAVING COUNT(*) > 5;
```

`HAVING`, because the condition is about the group.

## 8. Latest order for each user

This is a "top 1 per group" question, one of the most useful patterns in SQL.

**PostgreSQL short form**

<!-- code: sql/queries.sql#latestOrder -->
```sql
SELECT DISTINCT ON (o.user_id) o.user_id, o.id AS order_id, o.total_amount, o.created_at
FROM orders o
ORDER BY o.user_id, o.created_at DESC, o.id DESC;
```

**Works in every database**

<!-- code: sql/queries.sql#latestOrderWindow -->
```sql
SELECT user_id, id AS order_id, total_amount, created_at
FROM (
  SELECT o.*, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at DESC, id DESC) AS rn
  FROM orders o
) ranked
WHERE rn = 1;
```

**Fastest when there are few users with many orders each**

<!-- code: sql/queries.sql#latestOrderLateral -->
```sql
SELECT u.id AS user_id, last_order.id AS order_id, last_order.total_amount
FROM users u
CROSS JOIN LATERAL (
  SELECT o.id, o.total_amount
  FROM orders o
  WHERE o.user_id = u.id
  ORDER BY o.created_at DESC, o.id DESC
  LIMIT 1
) last_order;
```

With an index on `(user_id, created_at DESC)`, the last version does one quick index lookup per user. For the latest *three*, use `rn <= 3` or `LIMIT 3`.

## 9. Monthly revenue

<!-- code: sql/queries.sql#monthlyRevenue -->
```sql
SELECT date_trunc('month', created_at)::date AS month, SUM(total_amount) AS revenue
FROM orders
WHERE status = 'paid'
GROUP BY 1
ORDER BY 1;
```

**A month without orders is missing** from this result, and then a chart is wrong. Create the months first:

<!-- code: sql/queries.sql#monthlyRevenueGaps -->
```sql
SELECT m.month::date AS month, COALESCE(SUM(o.total_amount), 0) AS revenue
FROM generate_series(timestamptz '2026-01-01', '2026-06-01', interval '1 month') AS m(month)
LEFT JOIN orders o
  ON o.created_at >= m.month
 AND o.created_at < m.month + interval '1 month'
 AND o.status = 'paid'
GROUP BY m.month
ORDER BY m.month;
```

**Detail:** `date_trunc` on a `timestamptz` uses the time zone of the session. For a report, name it: `date_trunc('month', created_at, 'Asia/Kolkata')`. To filter one month, write a range (`>=` first day, `<` first day of next month). A function on the column would stop the index from being used.

## 10. Top-selling product in each category

<!-- code: sql/queries.sql#topProductPerCategory -->
```sql
WITH sales AS (
  SELECT p.category, p.id, p.name, SUM(oi.quantity) AS units
  FROM order_items oi
  JOIN orders o ON o.id = oi.order_id AND o.status = 'paid'
  JOIN products p ON p.id = oi.product_id
  GROUP BY p.id
), ranked AS (
  SELECT sales.*, RANK() OVER (PARTITION BY category ORDER BY units DESC) AS rnk
  FROM sales
)
SELECT category, name, units
FROM ranked
WHERE rnk = 1
ORDER BY category, name;
```

`RANK` shows both products when they tie. `ROW_NUMBER` would pick one. Ask which they want.

## 11. Users who ordered in consecutive months

<!-- code: sql/queries.sql#consecutiveMonths -->
```sql
WITH months AS (
  SELECT DISTINCT user_id, date_trunc('month', created_at)::date AS month
  FROM orders
), with_previous AS (
  SELECT user_id, month, LAG(month) OVER (PARTITION BY user_id ORDER BY month) AS previous_month
  FROM months
)
SELECT DISTINCT user_id
FROM with_previous
WHERE previous_month = (month - interval '1 month')::date
ORDER BY user_id;
```

**Step by step:** one row per user and month, then `LAG` puts the previous month next to it, then keep rows where it is exactly one month earlier.

**Harder follow-up: three or more months in a row.** This is called *gaps and islands*. Subtract the row number from the month. For months in a row, the result stays the same, so it can be used as a group:

<!-- code: sql/queries.sql#threeInARow -->
```sql
WITH months AS (
  SELECT DISTINCT user_id, date_trunc('month', created_at)::date AS month
  FROM orders
), numbered AS (
  SELECT user_id, month,
         month - (ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY month) * interval '1 month') AS island
  FROM months
)
SELECT user_id, MIN(month) AS first_month, COUNT(*) AS months_in_a_row
FROM numbered
GROUP BY user_id, island
HAVING COUNT(*) >= 3;
```

## 12. Pagination

**LIMIT and OFFSET**

<!-- code: sql/queries.sql#offsetPage -->
```sql
SELECT id, user_id, total_amount, created_at
FROM orders
ORDER BY created_at DESC, id DESC
LIMIT 4 OFFSET 4;          -- page 2, 4 per page: OFFSET (page - 1) * limit
```

Simple, and users can jump to any page. But the database reads all skipped rows, so late pages are slow. And if a new row arrives while someone is reading, they see a row twice.

**Keyset (cursor) pagination**

<!-- code: sql/queries.sql#keysetPage -->
```sql
SELECT id, user_id, total_amount, created_at
FROM orders
WHERE (created_at, id) < ('2026-04-01', 10)   -- the last row of the previous page
ORDER BY created_at DESC, id DESC
LIMIT 4;
```

Always fast with an index on `(created_at DESC, id DESC)`, and stable when rows are added. The price: only next and previous, no "page 37".

---

# Extra questions I added

## 13. Running total

<!-- code: sql/queries.sql#runningTotal -->
```sql
SELECT id, created_at::date AS day, total_amount,
       SUM(total_amount) OVER (ORDER BY created_at, id) AS running_total
FROM orders
WHERE user_id = 1 AND status = 'paid'
ORDER BY created_at, id;
```

## 14. Growth compared with the month before

<!-- code: sql/queries.sql#monthOverMonth -->
```sql
WITH revenue AS (
  SELECT date_trunc('month', created_at)::date AS month, SUM(total_amount) AS amount
  FROM orders WHERE status = 'paid' GROUP BY 1
)
SELECT month, amount,
       ROUND(100 * (amount - LAG(amount) OVER (ORDER BY month)) / LAG(amount) OVER (ORDER BY month), 1) AS growth_percent
FROM revenue
ORDER BY month;
```

## 15. Count by status in columns (pivot)

<!-- code: sql/queries.sql#pivotStatus -->
```sql
SELECT date_trunc('month', created_at)::date AS month,
       COUNT(*) FILTER (WHERE status = 'paid')      AS paid,
       COUNT(*) FILTER (WHERE status = 'pending')   AS pending,
       COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled
FROM orders
GROUP BY 1
ORDER BY 1;
```

One pass over the table instead of three queries. Good for dashboards.

## 16. Users who bought product A **and** product B

<!-- code: sql/queries.sql#boughtBoth -->
```sql
SELECT o.user_id
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
JOIN products p ON p.id = oi.product_id
WHERE p.name IN ('Phone', 'Laptop')
GROUP BY o.user_id
HAVING COUNT(DISTINCT p.name) = 2;
```

`WHERE name = 'Phone' AND name = 'Laptop'` can never be true, because one row has one name.

## 17. Orders above the user's own average

<!-- code: sql/queries.sql#aboveAverage -->
```sql
SELECT id, user_id, total_amount
FROM (
  SELECT o.*, AVG(total_amount) OVER (PARTITION BY user_id) AS user_average
  FROM orders o
) x
WHERE total_amount > user_average
ORDER BY id;
```

## 18. ROW_NUMBER, RANK and DENSE_RANK side by side

<!-- code: sql/queries.sql#ranking -->
```sql
SELECT id, total_amount,
       ROW_NUMBER() OVER (ORDER BY total_amount DESC, id) AS row_number,
       RANK()       OVER (ORDER BY total_amount DESC)     AS rank,
       DENSE_RANK() OVER (ORDER BY total_amount DESC)     AS dense_rank
FROM orders
ORDER BY total_amount DESC, id
LIMIT 5;
```

## 19. Insert or update (upsert)

<!-- code: sql/queries.sql#upsert -->
```sql
INSERT INTO room_inventory (room_type, night, available)
VALUES ('suite', '2027-01-01', 3)
ON CONFLICT (room_type, night)
DO UPDATE SET available = EXCLUDED.available
RETURNING *;
```

Atomic, so it is safe when two requests arrive together. `EXCLUDED` is the row you tried to insert.

## 20. Walk a tree (recursive CTE)

<!-- code: sql/queries.sql#recursive -->
```sql
WITH RECURSIVE tree AS (
  SELECT id, name, parent_id, 1 AS depth
  FROM categories WHERE parent_id IS NULL
  UNION ALL
  SELECT c.id, c.name, c.parent_id, tree.depth + 1
  FROM categories c JOIN tree ON c.parent_id = tree.id
)
SELECT id, name, depth FROM tree ORDER BY depth, id;
```

---

## Which tool for which question?

| The question says | Use |
|---|---|
| "never", "without" | `NOT EXISTS` |
| "for each user, the latest / top 3" | `ROW_NUMBER` or `DISTINCT ON` |
| "more than N orders" | `GROUP BY` + `HAVING` |
| "compared with previous" | `LAG` |
| "in a row", "streak" | Date minus `ROW_NUMBER` |
| "running", "cumulative" | `SUM() OVER (ORDER BY …)` |
| "include zero" | `LEFT JOIN` + `COALESCE`, or `generate_series` |
