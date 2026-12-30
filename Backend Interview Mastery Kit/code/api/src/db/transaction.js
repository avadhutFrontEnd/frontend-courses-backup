// #region withTransaction
export async function withTransaction(pool, work) {
  const client = await pool.connect(); // one connection for the whole transaction
  let broken;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      broken = rollbackError; // the connection itself is dead
    }
    throw error; // always tell the caller: a swallowed error looks like success
  } finally {
    client.release(broken); // always runs, so no leak. Passing an error removes the client from the pool.
  }
}
// #endregion

// #region retryTransaction
const RETRYABLE = new Set(['40001', '40P01']); // serialization failure, deadlock detected

export async function withRetryableTransaction(pool, work, attempts = 3) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await withTransaction(pool, work);
    } catch (error) {
      if (!RETRYABLE.has(error.code) || attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 50 * attempt));
    }
  }
}
// #endregion
