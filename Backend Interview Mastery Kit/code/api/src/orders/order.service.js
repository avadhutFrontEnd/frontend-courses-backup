// #region createOrder
import { withRetryableTransaction } from '../db/transaction.js';
import { ConflictError } from '../errors/AppError.js';

export function createOrder(pool, { userId, items }) {
  // Always lock products in the same order, or two orders can deadlock (A then B, B then A)
  const sorted = [...items].sort((a, b) => a.productId - b.productId);

  return withRetryableTransaction(pool, async (client) => { // use client, never pool, in here
    const { rows: [order] } = await client.query(
      'INSERT INTO orders (user_id) VALUES ($1) RETURNING id', [userId]);

    for (const { productId, quantity } of sorted) {
      // Check and reduce stock in one statement. Two buyers cannot both take the last item.
      const { rows: [product] } = await client.query(
        `UPDATE products SET stock = stock - $2
         WHERE id = $1 AND stock >= $2 RETURNING price`, [productId, quantity]);
      if (!product) throw new ConflictError(`Product ${productId} is out of stock`, 'OUT_OF_STOCK');

      await client.query(
        'INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES ($1, $2, $3, $4)',
        [order.id, productId, quantity, product.price]); // price from the database, not from the client
    }

    const { rows: [saved] } = await client.query(
      `UPDATE orders SET total_amount = (SELECT sum(quantity * unit_price) FROM order_items WHERE order_id = $1)
       WHERE id = $1 RETURNING id, total_amount AS "totalAmount", status`, [order.id]);

    // Same transaction: the event exists if, and only if, the order exists (outbox pattern)
    await client.query('INSERT INTO outbox (type, payload) VALUES ($1, $2)',
      ['order.created', JSON.stringify({ orderId: saved.id, userId })]);
    return saved;
  });
}
// #endregion

// #region outboxRelay
// Runs in a background loop. Several copies can run: SKIP LOCKED gives each one different rows.
export async function relayOutbox(pool, publish, batchSize = 50) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT id, type, payload FROM outbox WHERE sent_at IS NULL
       ORDER BY id LIMIT $1 FOR UPDATE SKIP LOCKED`, [batchSize]);
    for (const event of rows) await publish(event); // e.g. queue.add(event.type, event.payload, { jobId: `outbox-${event.id}` })
    await client.query('UPDATE outbox SET sent_at = now() WHERE id = ANY($1)', [rows.map((r) => r.id)]);
    await client.query('COMMIT');
    return rows.length;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error; // not marked as sent, so it is published again: consumers must be idempotent
  } finally {
    client.release();
  }
}
// #endregion

// #region getOrder
// Ownership is part of the query. Someone else's order looks the same as a missing one.
export async function getOrderForUser(db, { orderId, userId }) {
  const { rows } = await db.query(
    'SELECT id, total_amount AS "totalAmount", status FROM orders WHERE id = $1 AND user_id = $2',
    [orderId, userId]);
  return rows[0] ?? null;
}
// #endregion
