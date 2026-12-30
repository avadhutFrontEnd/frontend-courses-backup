import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withPg } from '../lib/pg.mjs';
const here = import.meta.dirname;
const text = readFileSync(`${here}/queries.sql`, 'utf8');
const q = Object.fromEntries([...text.matchAll(/-- #region (\w+)\n([\s\S]*?)-- #endregion/g)].map((m) => [m[1], m[2]]));
test('every SQL answer', () => withPg(5462, async ({ pool }) => {
  await pool.query("ALTER DATABASE postgres SET timezone = 'UTC'"); const c = await pool.connect(); await c.query("SET timezone = 'UTC'");
  await c.query(readFileSync(`${here}/seed.sql`, 'utf8')); await c.query("CREATE TABLE categories(id int, name text, parent_id int); INSERT INTO categories VALUES (1,'All',NULL),(2,'Books',1),(3,'Fiction',2)");
  const left = new Set(Object.keys(q)); const run = async (n) => { left.delete(n); return (await c.query({ text: q[n], rowMode: 'array' })).rows.map((r) => r.map((v) => (v instanceof Date ? new Date(v - v.getTimezoneOffset() * 60000).toISOString().slice(0, 10) : v))); };
  const ids = async (n, i = 0) => (await run(n)).map((r) => r[i]);
  assert.deepEqual((await ids('usersWithOrders')).sort(), [1, 2, 3, 4]); assert.deepEqual((await ids('usersWithoutOrders')).sort(), [5, 6]); assert.deepEqual((await ids('usersWithoutOrdersJoin')).sort(), [5, 6]);
  assert.deepEqual(await ids('totalPerUser', 2), ['1490.00', '940.00', '500.00', '10.00', '0', '0']); assert.deepEqual(await ids('topFive'), [1, 2, 3, 4]); assert.deepEqual(await run('secondHighest'), [['500.00']]); assert.deepEqual(await run('nthHighest'), [['500.00']]);
  assert.deepEqual(await ids('moreThanFive'), [1]); for (const n of ['latestOrder', 'latestOrderWindow', 'latestOrderLateral']) assert.deepEqual((await run(n)).map((r) => r.slice(0, 2)).sort(), [[1, 6], [2, 8], [3, 10], [4, 11]], n);
  assert.deepEqual((await run('monthlyRevenue')).map((r) => r[1]), ['1400.00', '920.00', '580.00', '30.00', '10.00']); assert.deepEqual((await run('monthlyRevenueGaps')).map((r) => r[1]), ['1400.00', '920.00', '580.00', '0', '30.00', '10.00']);
  assert.deepEqual(await run('topProductPerCategory'), [['books', 'Novel', '3'], ['electronics', 'Laptop', '2'], ['electronics', 'Phone', '2'], ['home', 'Lamp', '1']]);
  assert.deepEqual(await ids('consecutiveMonths'), [1, 3]); assert.deepEqual((await run('threeInARow')).map((r) => [r[0], r[2]]), [[1, '3']]);
  assert.deepEqual(await ids('offsetPage'), [9, 8, 4, 3]); assert.deepEqual(await ids('keysetPage'), [9, 8, 4, 3]); assert.equal((await ids('runningTotal', 3)).at(-1), '1490.00'); assert.deepEqual(await ids('monthOverMonth', 2), [null, '-34.3', '-37.0', '-94.8', '-66.7']);
  assert.deepEqual((await run('pivotStatus')).map((r) => r.slice(1)), [['2', '0', '0'], ['2', '0', '0'], ['3', '0', '0'], ['0', '1', '0'], ['1', '0', '1'], ['1', '0', '0']]); assert.deepEqual(await ids('boughtBoth'), [1]); assert.deepEqual(await ids('aboveAverage'), [1, 2, 7, 9]);
  assert.deepEqual((await run('ranking')).map((r) => r.slice(2)), [['1', '1', '1'], ['2', '1', '1'], ['3', '3', '2'], ['4', '3', '2'], ['5', '5', '3']]); await run('upsert'); assert.equal((await run('upsert')).length, 1); assert.deepEqual(await ids('recursive', 2), [1, 2, 3]);
  await c.query("DROP INDEX users_email_key; INSERT INTO users(name,email) VALUES ('Z','ASHA@x.com')"); assert.deepEqual(await run('duplicateEmails'), [['asha@x.com', '2', [1, 7]]]); await run('deleteDuplicates'); assert.deepEqual(await run('duplicateEmails'), []); left.delete('deleteDuplicates');
  assert.deepEqual([...left], []); c.release();
}));
test('claims about indexes, isolation and locks', () => withPg(5463, async ({ pool }) => {
  await pool.query("INSERT INTO users(name,email) SELECT 'n'||g,'u'||g||'@x.com' FROM generate_series(1,1000) g; INSERT INTO orders(user_id,total_amount,status,created_at) SELECT 1+g%1000, g%500, CASE WHEN g%100=0 THEN 'pending' ELSE 'paid' END, now()-g*interval '1 minute' FROM generate_series(1,200000) g; ANALYZE");
  const plan = async (s) => JSON.stringify((await pool.query(`EXPLAIN (FORMAT JSON) ${s}`)).rows[0]);
  assert.match(await plan('SELECT * FROM orders WHERE user_id = 5 ORDER BY created_at DESC LIMIT 10'), /orders_user_created_idx/); assert.match(await plan("SELECT * FROM orders WHERE status='paid'"), /Seq Scan/); assert.match(await plan("SELECT * FROM users WHERE email='u5@x.com'"), /Seq Scan/); assert.match(await plan("SELECT * FROM users WHERE lower(email)='u5@x.com'"), /users_email_key/); assert.match(await plan("SELECT * FROM users WHERE lower(email) LIKE '%5@x.com'"), /Seq Scan/);
  await pool.query('CREATE INDEX t1 ON orders(user_id, status)'); await pool.query('ANALYZE orders'); assert.match(await plan('SELECT * FROM orders WHERE user_id=5'), /Index Name/); 
  assert.equal((await pool.query('SELECT 1 WHERE 1 NOT IN (SELECT NULL::int)')).rowCount, 0); assert.equal(typeof (await pool.query('SELECT count(*) c FROM users')).rows[0].c, 'string'); assert.equal((await pool.query('SELECT ARRAY[1] a, 1::numeric n')).rows[0].n, '1');
  const a = await pool.connect(), b = await pool.connect(); // lost update under read committed vs repeatable read
  for (const [level, fails] of [['READ COMMITTED', false], ['REPEATABLE READ', true]]) { for (const x of [a, b]) { await x.query(`BEGIN ISOLATION LEVEL ${level}`); await x.query('SELECT stock FROM products WHERE id=1'); await x.query('SELECT version FROM users WHERE id=1'); } await a.query('UPDATE users SET version=version+1 WHERE id=1'); const w = b.query('UPDATE users SET version=version+1 WHERE id=1').then(() => null, (e) => e.code); await a.query('COMMIT'); assert.equal(await w, fails ? '40001' : null); await b.query('ROLLBACK'); }
  a.release(); b.release();
}));
