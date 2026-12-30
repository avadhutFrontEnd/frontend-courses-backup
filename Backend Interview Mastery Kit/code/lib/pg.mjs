// Runs fn({ pool, url, stop }) against a throwaway PostgreSQL. No Docker and no installed database needed.
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export async function withPg(port, fn) {
  const base = join(import.meta.dirname, '..', '.pgdata');
  mkdirSync(base, { recursive: true });
  const dir = mkdtempSync(join(base, 'pg-'));
  const server = new EmbeddedPostgres({ databaseDir: dir, port, user: 'postgres', password: 'pw', persistent: false, onLog: () => {}, onError: () => {} });
  await server.initialise();
  await server.start();
  const url = `postgres://postgres:pw@127.0.0.1:${port}/postgres`;
  const pool = new pg.Pool({ connectionString: url, max: 20 });
  pool.on('error', () => {});
  let stopped = false;
  const stop = async () => { if (!stopped) { stopped = true; await server.stop(); } };
  try {
    await pool.query(readFileSync(join(import.meta.dirname, '../api/src/db/schema.sql'), 'utf8'));
    return await fn({ pool, url, stop });
  } finally {
    await pool.end().catch(() => {});
    await stop();
    rmSync(dir, { recursive: true, force: true });
  }
}
