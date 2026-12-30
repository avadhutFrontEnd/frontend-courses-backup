// #region pool
import pg from 'pg';

export function createPool(connectionString, logger = console) {
  const pool = new pg.Pool({
    connectionString,
    max: 10,                         // per process! 4 processes x 10 = 40 database connections
    idleTimeoutMillis: 30_000,       // close connections nobody uses
    connectionTimeoutMillis: 3_000,  // wait at most 3 s for a free connection, then fail
    statement_timeout: 10_000,       // the server stops queries that run longer than 10 s
  });

  // An idle connection can break (database restart, network). Without this listener, the
  // 'error' event is unhandled and the whole Node process crashes.
  pool.on('error', (error) => logger.error({ err: error }, 'idle database client failed'));
  return pool;
}
// #endregion

// #region connectWithRetry
// At startup the database may still be booting: try a few times, then give up loudly
export async function waitForDatabase(pool, { attempts = 5, delayMs = 500 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (error) {
      if (attempt >= attempts) throw new Error('Database is not reachable', { cause: error });
      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
    }
  }
}
// #endregion
