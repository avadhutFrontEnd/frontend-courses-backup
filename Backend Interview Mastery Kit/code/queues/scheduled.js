// #region cron
import cron from 'node-cron';

// Every day at 02:00 in this time zone. Without a zone, the server's own zone decides.
export function scheduleDailyReport({ pool, runReport, logger = console, expression = '0 2 * * *' }) {
  return cron.schedule(expression, async () => {
    try {
      await runOnce(pool, 'daily-report', runReport);
    } catch (error) {
      logger.error(error, 'daily report failed'); // nobody else will catch this
    }
  }, { timezone: 'Asia/Kolkata', noOverlap: true });
}
// #endregion

// #region advisoryLock
// Three servers all wake up at 02:00. The database lets exactly one of them run the job.
export async function runOnce(pool, name, job) {
  const client = await pool.connect(); // the lock belongs to this connection
  try {
    const { rows: [{ locked }] } = await client.query(
      'SELECT pg_try_advisory_lock(hashtext($1)) AS locked', [name]);
    if (!locked) return false; // someone else is running it
    try {
      await job();
      return true;
    } finally {
      await client.query('SELECT pg_advisory_unlock(hashtext($1))', [name]);
    }
  } finally {
    client.release();
  }
}
// #endregion

// #region dailyKey
// A lock stops two runs at the same time. A row per day stops a second run later the same day.
export async function claimDay(pool, name, day) {
  const { rowCount } = await pool.query(
    'INSERT INTO job_runs (name, day) VALUES ($1, $2) ON CONFLICT DO NOTHING', [name, day]);
  return rowCount === 1;
}
// Needs: CREATE TABLE job_runs (name text, day date, PRIMARY KEY (name, day));
// #endregion
