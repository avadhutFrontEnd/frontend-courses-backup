// #region payment
import { withTransaction } from '../db/transaction.js';
import { AppError, ConflictError, NotFoundError } from '../errors/AppError.js';

export function createPaymentService({ pool, gateway }) {
  return async function pay({ userId, orderId, idempotencyKey }) {
    const { rows: [order] } = await pool.query(
      'SELECT id, total_amount FROM orders WHERE id = $1 AND user_id = $2', [orderId, userId]);
    if (!order) throw new NotFoundError('Order');

    // 1. Claim. Only one request can insert this row; the unique indexes decide who wins.
    const { rows: [created] } = await pool.query(
      `INSERT INTO payments (user_id, order_id, amount, idempotency_key) VALUES ($1, $2, $3, $4)
       ON CONFLICT DO NOTHING RETURNING *`, [userId, orderId, order.total_amount, idempotencyKey]);
    const payment = created ?? await findEarlierPayment({ userId, orderId, idempotencyKey });
    if (payment.status !== 'pending') return payment; // replay the first result

    // 2. Charge, outside any database transaction: a slow provider must not hold locks.
    let charge;
    try {
      charge = await gateway.charge({ amount: payment.amount, idempotencyKey: payment.id });
    } catch (error) {
      // A timeout is not a "no". Money may have moved, so the row stays pending.
      throw new AppError('Payment result is not known yet', 503, { code: 'PAYMENT_UNKNOWN', cause: error });
    }

    // 3. Save the result. The payment and the order change together.
    return withTransaction(pool, async (client) => {
      const { rows: [saved] } = await client.query(
        `UPDATE payments SET status = $2, provider_ref = $3, updated_at = now()
         WHERE id = $1 RETURNING *`, [payment.id, charge.approved ? 'succeeded' : 'failed', charge.id]);
      if (charge.approved) await client.query("UPDATE orders SET status = 'paid' WHERE id = $1", [orderId]);
      return saved;
    });
  };

  async function findEarlierPayment({ userId, orderId, idempotencyKey }) {
    const { rows: [earlier] } = await pool.query(
      'SELECT * FROM payments WHERE user_id = $1 AND idempotency_key = $2', [userId, idempotencyKey]);
    if (!earlier) throw new ConflictError('This order is already paid or being paid', 'ALREADY_PAID');
    if (earlier.order_id !== orderId) throw new AppError('Key was used for another order', 422, { code: 'KEY_REUSED' });
    if (earlier.status !== 'pending') return earlier;

    // Pending: still running, or the server died half way. After a minute, let one request continue.
    // That is safe because the gateway gets the same key and will not charge twice.
    const { rows: [resumed] } = await pool.query(
      `UPDATE payments SET updated_at = now()
       WHERE id = $1 AND status = 'pending' AND updated_at < now() - interval '1 minute' RETURNING *`, [earlier.id]);
    if (!resumed) throw new ConflictError('Payment is in progress, try again shortly', 'IN_PROGRESS');
    return resumed;
  }
}
// #endregion
