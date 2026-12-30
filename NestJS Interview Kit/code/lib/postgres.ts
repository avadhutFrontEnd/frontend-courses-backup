// A throwaway PostgreSQL for the tests. No Docker needed.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

export async function startPostgres(port: number) {
  const base = join(import.meta.dirname, '..', '.pgdata');
  mkdirSync(base, { recursive: true });
  const databaseDir = mkdtempSync(join(base, 'pg-'));
  const server = new EmbeddedPostgres({ databaseDir, port, user: 'postgres', password: 'pw', persistent: false, onLog: () => {}, onError: () => {} });
  await server.initialise();
  await server.start();
  return { url: `postgres://postgres:pw@127.0.0.1:${port}/postgres`, stop: async () => { await server.stop(); rmSync(databaseDir, { recursive: true, force: true }); } };
}
