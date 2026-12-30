// Returns a connected ioredis client, or null when no Redis is running (tests that need it are then skipped)
import Redis from 'ioredis';
export const REDIS_URL = process.env.REDIS_URL ?? 'redis://127.0.0.1:6399';
export async function connectRedis() {
  const redis = new Redis(REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: null, retryStrategy: () => null });
  redis.on('error', () => {});
  try { await redis.connect(); return redis; } catch { redis.disconnect(); return null; }
}
