-- #region usersWithOrders
SELECT u.id, u.name
FROM users u
WHERE EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id);
-- #endregion

-- #region usersWithoutOrders
SELECT u.id, u.name
FROM users u
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id);
-- #endregion

-- #region usersWithoutOrdersJoin
SELECT u.id, u.name
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.id IS NULL;
-- #endregion

-- #region totalPerUser
SELECT u.id, u.name, COALESCE(SUM(o.total_amount), 0) AS total_spent
FROM users u
LEFT JOIN orders o ON o.user_id = u.id AND o.status = 'paid'
GROUP BY u.id
ORDER BY u.id;
-- #endregion

-- #region topFive
SELECT u.id, u.name, SUM(o.total_amount) AS total_spent
FROM users u
JOIN orders o ON o.user_id = u.id
WHERE o.status = 'paid'
GROUP BY u.id
ORDER BY total_spent DESC, u.id
LIMIT 5;
-- #endregion

-- #region secondHighest
SELECT (
  SELECT DISTINCT total_amount
  FROM orders
  ORDER BY total_amount DESC
  LIMIT 1 OFFSET 1
) AS second_highest;
-- #endregion

-- #region nthHighest
SELECT DISTINCT total_amount
FROM (
  SELECT total_amount, DENSE_RANK() OVER (ORDER BY total_amount DESC) AS rnk
  FROM orders
) ranked
WHERE rnk = 2;
-- #endregion

-- #region duplicateEmails
SELECT lower(email) AS email, COUNT(*) AS copies, array_agg(id ORDER BY id) AS user_ids
FROM users
GROUP BY lower(email)
HAVING COUNT(*) > 1;
-- #endregion

-- #region deleteDuplicates
DELETE FROM users u
USING (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY lower(email) ORDER BY id) AS copy_number
  FROM users
) d
WHERE u.id = d.id AND d.copy_number > 1;
-- #endregion

-- #region moreThanFive
SELECT u.id, u.name, COUNT(*) AS order_count
FROM users u
JOIN orders o ON o.user_id = u.id
GROUP BY u.id
HAVING COUNT(*) > 5;
-- #endregion

-- #region latestOrder
SELECT DISTINCT ON (o.user_id) o.user_id, o.id AS order_id, o.total_amount, o.created_at
FROM orders o
ORDER BY o.user_id, o.created_at DESC, o.id DESC;
-- #endregion

-- #region latestOrderWindow
SELECT user_id, id AS order_id, total_amount, created_at
FROM (
  SELECT o.*, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at DESC, id DESC) AS rn
  FROM orders o
) ranked
WHERE rn = 1;
-- #endregion

-- #region latestOrderLateral
SELECT u.id AS user_id, last_order.id AS order_id, last_order.total_amount
FROM users u
CROSS JOIN LATERAL (
  SELECT o.id, o.total_amount
  FROM orders o
  WHERE o.user_id = u.id
  ORDER BY o.created_at DESC, o.id DESC
  LIMIT 1
) last_order;
-- #endregion

-- #region monthlyRevenue
SELECT date_trunc('month', created_at)::date AS month, SUM(total_amount) AS revenue
FROM orders
WHERE status = 'paid'
GROUP BY 1
ORDER BY 1;
-- #endregion

-- #region monthlyRevenueGaps
SELECT m.month::date AS month, COALESCE(SUM(o.total_amount), 0) AS revenue
FROM generate_series(timestamptz '2026-01-01', '2026-06-01', interval '1 month') AS m(month)
LEFT JOIN orders o
  ON o.created_at >= m.month
 AND o.created_at < m.month + interval '1 month'
 AND o.status = 'paid'
GROUP BY m.month
ORDER BY m.month;
-- #endregion

-- #region topProductPerCategory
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
-- #endregion

-- #region consecutiveMonths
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
-- #endregion

-- #region threeInARow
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
-- #endregion

-- #region offsetPage
SELECT id, user_id, total_amount, created_at
FROM orders
ORDER BY created_at DESC, id DESC
LIMIT 4 OFFSET 4;          -- page 2, 4 per page: OFFSET (page - 1) * limit
-- #endregion

-- #region keysetPage
SELECT id, user_id, total_amount, created_at
FROM orders
WHERE (created_at, id) < ('2026-04-01', 10)   -- the last row of the previous page
ORDER BY created_at DESC, id DESC
LIMIT 4;
-- #endregion

-- #region runningTotal
SELECT id, created_at::date AS day, total_amount,
       SUM(total_amount) OVER (ORDER BY created_at, id) AS running_total
FROM orders
WHERE user_id = 1 AND status = 'paid'
ORDER BY created_at, id;
-- #endregion

-- #region monthOverMonth
WITH revenue AS (
  SELECT date_trunc('month', created_at)::date AS month, SUM(total_amount) AS amount
  FROM orders WHERE status = 'paid' GROUP BY 1
)
SELECT month, amount,
       ROUND(100 * (amount - LAG(amount) OVER (ORDER BY month)) / LAG(amount) OVER (ORDER BY month), 1) AS growth_percent
FROM revenue
ORDER BY month;
-- #endregion

-- #region pivotStatus
SELECT date_trunc('month', created_at)::date AS month,
       COUNT(*) FILTER (WHERE status = 'paid')      AS paid,
       COUNT(*) FILTER (WHERE status = 'pending')   AS pending,
       COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled
FROM orders
GROUP BY 1
ORDER BY 1;
-- #endregion

-- #region boughtBoth
SELECT o.user_id
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
JOIN products p ON p.id = oi.product_id
WHERE p.name IN ('Phone', 'Laptop')
GROUP BY o.user_id
HAVING COUNT(DISTINCT p.name) = 2;
-- #endregion

-- #region aboveAverage
SELECT id, user_id, total_amount
FROM (
  SELECT o.*, AVG(total_amount) OVER (PARTITION BY user_id) AS user_average
  FROM orders o
) x
WHERE total_amount > user_average
ORDER BY id;
-- #endregion

-- #region ranking
SELECT id, total_amount,
       ROW_NUMBER() OVER (ORDER BY total_amount DESC, id) AS row_number,
       RANK()       OVER (ORDER BY total_amount DESC)     AS rank,
       DENSE_RANK() OVER (ORDER BY total_amount DESC)     AS dense_rank
FROM orders
ORDER BY total_amount DESC, id
LIMIT 5;
-- #endregion

-- #region upsert
INSERT INTO room_inventory (room_type, night, available)
VALUES ('suite', '2027-01-01', 3)
ON CONFLICT (room_type, night)
DO UPDATE SET available = EXCLUDED.available
RETURNING *;
-- #endregion

-- #region recursive
WITH RECURSIVE tree AS (
  SELECT id, name, parent_id, 1 AS depth
  FROM categories WHERE parent_id IS NULL
  UNION ALL
  SELECT c.id, c.name, c.parent_id, tree.depth + 1
  FROM categories c JOIN tree ON c.parent_id = tree.id
)
SELECT id, name, depth FROM tree ORDER BY depth, id;
-- #endregion
