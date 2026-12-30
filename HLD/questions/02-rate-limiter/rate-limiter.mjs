// Distributed token-bucket rate limiter: a runnable simulation (no real Redis needed).
// Run: node rate-limiter.mjs

// ---- a fake clock, so the test is deterministic ----
let nowMs = 0;
const now = () => nowMs;

// ---- a fake Redis: every command is a network round trip (await) ----
class FakeRedis {
  constructor() { this.data = new Map(); this.commands = 0; }
  async #roundTrip() { this.commands++; await new Promise((r) => setImmediate(r)); }
  async hmget(key, ...fields) { await this.#roundTrip(); const h = this.data.get(key) ?? {}; return fields.map((f) => h[f] ?? null); }
  async hset(key, obj) { await this.#roundTrip(); this.data.set(key, { ...(this.data.get(key) ?? {}), ...obj }); }
  // EVAL: Redis runs a Lua script start-to-finish with nothing else in between.
  // Here the script is a plain synchronous JS function, so nothing can interleave.
  async eval(script, key, ...args) { await this.#roundTrip(); return script(this.data, key, ...args); }
}

// ---- the token bucket maths (same in both versions) ----
function refill(tokens, lastRefill, capacity, ratePerSec, t) {
  if (tokens === null) return capacity;                       // new client starts full
  const added = ((t - lastRefill) / 1000) * ratePerSec;
  return Math.min(capacity, tokens + added);
}

// ❌ Version 1: read → decide → write as separate commands (race condition)
export async function isAllowedNaive(redis, clientId, { capacity, ratePerSec }) {
  const key = `bucket:{${clientId}}`;
  const [tokensRaw, lastRaw] = await redis.hmget(key, 'tokens', 'last');
  const t = now();
  let tokens = refill(tokensRaw === null ? null : Number(tokensRaw), Number(lastRaw), capacity, ratePerSec, t);
  const allowed = tokens >= 1;
  if (allowed) tokens -= 1;
  await redis.hset(key, { tokens, last: t });                  // another gateway may have written in between!
  return allowed;
}

// ✅ Version 2: one atomic script (what the Lua script does in real Redis)
function tokenBucketScript(data, key, capacity, ratePerSec, t) {
  const h = data.get(key) ?? {};
  let tokens = refill(h.tokens ?? null, h.last ?? t, capacity, ratePerSec, t);
  const allowed = tokens >= 1;
  if (allowed) tokens -= 1;
  data.set(key, { tokens, last: t });
  const retryAfterSec = allowed ? 0 : Math.ceil((1 - tokens) / ratePerSec);
  return { allowed, remaining: Math.floor(tokens), retryAfterSec };
}

export async function isAllowed(redis, clientId, rule) {
  return redis.eval(tokenBucketScript, `bucket:{${clientId}}`, rule.capacity, rule.ratePerSec, now());
}

// ---- turning the result into an HTTP response ----
export function toResponse(result, rule) {
  const headers = {
    'X-RateLimit-Limit': String(rule.capacity),
    'X-RateLimit-Remaining': String(result.remaining),
  };
  if (result.allowed) return { status: 200, headers };
  return { status: 429, headers: { ...headers, 'Retry-After': String(result.retryAfterSec) } };
}

// ---- sliding window counter estimate ----
export function slidingWindowEstimate(prevCount, currCount, fractionIntoWindow) {
  return currCount + prevCount * (1 - fractionIntoWindow);
}

// ---- Redis Cluster: which of the 16,384 hash slots does a key live in? (CRC16-XMODEM) ----
export function keySlot(key) {
  const open = key.indexOf('{');                               // hash tags: only {...} is hashed
  if (open !== -1) {
    const close = key.indexOf('}', open + 1);
    if (close > open + 1) key = key.slice(open + 1, close);
  }
  let crc = 0;
  for (const byte of Buffer.from(key)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc % 16384;
}

// ---- test ----
const rule = { capacity: 5, ratePerSec: 1 };                  // burst of 5, then 1 request/second

// two gateways, 20 simultaneous requests from alice, bucket holds 5
const r1 = new FakeRedis();
const naive = await Promise.all(Array.from({ length: 20 }, () => isAllowedNaive(r1, 'alice', rule)));
console.log('naive  allowed:', naive.filter(Boolean).length, 'of 20 (limit 5)');

const r2 = new FakeRedis();
const atomic = await Promise.all(Array.from({ length: 20 }, () => isAllowed(r2, 'alice', rule)));
console.log('atomic allowed:', atomic.filter((r) => r.allowed).length, 'of 20 (limit 5)');
console.log('rejected response:', toResponse(atomic[19], rule));

nowMs += 3000;                                                 // 3 seconds later → 3 new tokens
const later = await Promise.all(Array.from({ length: 5 }, () => isAllowed(r2, 'alice', rule)));
console.log('after 3 s allowed:', later.filter((r) => r.allowed).length, 'of 5');

const bob = await isAllowed(r2, 'bob', rule);
console.log('bob is separate:', bob.allowed, 'remaining', bob.remaining);

console.log('sliding window estimate (prev 8, curr 6, 70% in):', slidingWindowEstimate(8, 6, 0.7).toFixed(1));
console.log('keySlot foo:', keySlot('foo'), '| bucket:{alice} = alice:', keySlot('bucket:{alice}') === keySlot('alice'));
console.log('shards needed for 1M rps at 50k/node:', Math.ceil(1_000_000 / 50_000));
