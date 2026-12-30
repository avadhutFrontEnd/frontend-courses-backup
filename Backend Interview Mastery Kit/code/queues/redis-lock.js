// #region redisLock
import { randomUUID } from 'node:crypto';

export async function withRedisLock(redis, name, ttlMs, work) {
  const key = `lock:${name}`;
  const token = randomUUID(); // proves that the lock is ours
  const locked = await redis.set(key, token, 'PX', ttlMs, 'NX'); // the expiry frees it if we crash
  if (locked !== 'OK') return { ran: false };
  try {
    return { ran: true, value: await work() };
  } finally {
    // Delete only if it is still ours. A plain DEL could remove the next owner's lock.
    await redis.eval(
      `if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0`,
      1, key, token);
  }
}
// #endregion

// #region slidingWindow
// Exact rate limit shared by all servers: one sorted set per key, scored by time
export async function allowRequest(redis, key, limit, windowMs) {
  const allowed = await redis.eval(
    `local t = redis.call('TIME')
     local now = t[1] * 1000 + math.floor(t[2] / 1000)
     redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, now - ARGV[2])
     if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[1]) then return 0 end
     redis.call('ZADD', KEYS[1], now, ARGV[3])
     redis.call('PEXPIRE', KEYS[1], ARGV[2])
     return 1`, 1, `rate:${key}`, limit, windowMs, randomUUID());
  return allowed === 1;
}
// #endregion
