// #region server
import { once } from 'node:events';
import pino from 'pino';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createPool, waitForDatabase } from './db/pool.js';
import { MemoryStore } from './utils/stores.js';

const config = loadConfig();
const logger = pino({ redact: ['req.headers.authorization', 'password', '*.password'] });
const pool = createPool(config.DATABASE_URL, logger);
await waitForDatabase(pool);

const app = createApp({
  pool, logger, config,
  store: new MemoryStore(), // one server only. Use RedisStore when there are several.
  mailer: { send: async ({ to, template }) => logger.info({ to, template }, 'pretending to send mail') },
  gateway: { charge: async ({ idempotencyKey }) => ({ approved: true, id: `fake-${idempotencyKey}` }) },
});

const server = app.listen(config.PORT);
await once(server, 'listening'); // rejects if the port is taken
server.keepAliveTimeout = 65_000; // longer than the load balancer's idle timeout, or it sees random 502s
logger.info({ port: config.PORT }, 'listening');

let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'shutting down');
  setTimeout(() => process.exit(1), 10_000).unref();
  await new Promise((resolve) => server.close(resolve)); // finish current requests
  await pool.end();                                      // then close the database
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
// #endregion
