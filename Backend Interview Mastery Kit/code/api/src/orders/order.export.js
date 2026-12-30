// #region csvExport
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import QueryStream from 'pg-query-stream';

const escapeCell = (value) => {
  let text = value === null ? '' : value instanceof Date ? value.toISOString() : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`; // stop Excel from running it as a formula
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export async function exportOrdersCsv(pool, res) {
  const client = await pool.connect(); // a cursor needs its own connection
  let failure;
  try {
    // A server-side cursor: PostgreSQL sends 1000 rows at a time
    const rows = client.query(new QueryStream(
      `SELECT o.id, u.name, o.total_amount, o.status, o.created_at
       FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id`, [], { batchSize: 1000 }));

    const toCsv = new Transform({
      writableObjectMode: true, // rows go in as objects, text comes out
      construct(callback) { this.push('id,name,total,status,created_at\n'); callback(); },
      transform(row, encoding, callback) { callback(null, `${Object.values(row).map(escapeCell).join(',')}\n`); },
    });

    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="orders.csv"' });
    await pipeline(rows, toCsv, res); // a slow browser slows the cursor down: that is backpressure
  } catch (error) {
    failure = error; // for example, the user closed the tab
    throw error;
  } finally {
    client.release(failure);
  }
}
// #endregion
