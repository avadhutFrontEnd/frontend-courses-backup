import { DatabaseSync } from 'node:sqlite';

// ---- base62 ----
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
export function toBase62(n) {
  let s = '';
  do { s = ALPHABET[n % 62] + s; n = Math.floor(n / 62); } while (n > 0);
  return s;
}

// ---- "Redis" global counter (INCRBY is atomic in real Redis) ----
let redisCounter = 62 ** 5;                 // start here so every code is 6 chars
const redis = { async incrby(n) { redisCounter += n; return redisCounter; } };

// ---- counter batching: each write-service instance reserves 1,000 ids at a time ----
function makeIdAllocator(batchSize = 1000) {
  let next = 0, end = 0, refill = null;
  return async function nextId() {
    while (next >= end) {
      // share ONE in-flight refill, otherwise every concurrent request reserves its own batch
      refill ??= redis.incrby(batchSize).then((newEnd) => {
        next = newEnd - batchSize; end = newEnd; refill = null;
      });
      await refill;
    }
    return next++;
  };
}

// ---- database ----
const db = new DatabaseSync(':memory:');
db.exec(`CREATE TABLE urls (
  short_code TEXT PRIMARY KEY,               -- unique + indexed
  long_url   TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER
)`);

export function makeWriteService() {
  const nextId = makeIdAllocator();
  return async function createShortUrl({ longUrl, customAlias, expiresAt }) {
    try { new URL(longUrl); } catch { return { status: 400, error: 'invalid url' }; }
    // custom aliases live in their own namespace ("-" prefix never appears in generated codes)
    const code = customAlias ? `-${customAlias}` : toBase62(await nextId());
    try {
      db.prepare('INSERT INTO urls VALUES (?, ?, ?, ?)').run(code, longUrl, Date.now(), expiresAt ?? null);
    } catch (e) {
      if (String(e.message).includes('UNIQUE')) return { status: 409, error: 'alias taken' };
      throw e;
    }
    return { status: 201, shortUrl: `https://short.ly/${code}` };
  };
}

// ---- read service with a read-through cache ----
const cache = new Map();                     // stand-in for Redis (LRU + TTL in real life)
export function redirect(code) {
  let row = cache.get(code);
  if (!row) {
    row = db.prepare('SELECT long_url, expires_at FROM urls WHERE short_code = ?').get(code);
    if (!row) return { status: 404 };
    cache.set(code, row);
  }
  if (row.expires_at && row.expires_at < Date.now()) return { status: 410 };   // Gone
  return { status: 302, location: row.long_url };
}

// ---- test ----
const services = [makeWriteService(), makeWriteService(), makeWriteService()];
const results = await Promise.all(
  Array.from({ length: 9000 }, (_, i) => services[i % 3]({ longUrl: `https://example.com/page/${i}` }))
);
const codes = results.map(r => r.shortUrl.split('/').pop());
console.log('created', codes.length, 'unique', new Set(codes).size, 'lengths', [...new Set(codes.map(c => c.length))]);
console.log('first codes', codes.slice(0, 3), 'redis calls', (redisCounter - 62 ** 5) / 1000);
const [a, b] = await Promise.all([
  services[0]({ longUrl: 'https://a.com', customAlias: 'evan' }),
  services[1]({ longUrl: 'https://b.com', customAlias: 'evan' }),
]);
console.log('same alias twice ->', a.status, b.status);
const code = codes[0];
console.log('redirect', redirect(code), 'missing', redirect('zzzzzz'));
const exp = await services[0]({ longUrl: 'https://c.com', expiresAt: Date.now() - 1 });
console.log('expired ->', redirect(exp.shortUrl.split('/').pop()).status);
console.log('bad url ->', (await services[0]({ longUrl: 'not a url' })).status);
console.log('toBase62', toBase62(0), toBase62(61), toBase62(62), toBase62(125), toBase62(62 ** 6 - 1));
