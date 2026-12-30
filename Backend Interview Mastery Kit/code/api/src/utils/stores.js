// #region memoryStore
// Small key-value store with expiry. Good for one process, tests and interviews.
export class MemoryStore {
  #entries = new Map();
  constructor(now = Date.now) {
    this.now = now;
  }
  async get(key) {
    const entry = this.#entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= this.now()) { // lazy expiry: remove it when somebody asks
      this.#entries.delete(key);
      return null;
    }
    return entry.value;
  }
  async set(key, value, ttlSeconds) {
    this.#entries.set(key, { value, expiresAt: this.now() + ttlSeconds * 1000 });
  }
  async setIfAbsent(key, value, ttlSeconds) {
    if ((await this.get(key)) !== null) return false;
    await this.set(key, value, ttlSeconds);
    return true;
  }
  async delete(key) {
    this.#entries.delete(key);
  }
  async increment(key, ttlSeconds) {
    const entry = this.#entries.get(key);
    if (!entry || entry.expiresAt <= this.now()) {
      await this.set(key, 1, ttlSeconds);
      return 1;
    }
    return ++entry.value; // keeps the first expiry, so the window does not move
  }
  sweep() { // call it from a timer, or keys nobody reads again stay forever
    for (const [key, entry] of this.#entries) if (entry.expiresAt <= this.now()) this.#entries.delete(key);
  }
  get size() {
    return this.#entries.size;
  }
}
// #endregion

// #region redisStore
// Same methods on Redis, so several servers share one view
export class RedisStore {
  constructor(redis) {
    this.redis = redis; // an ioredis client
  }
  async get(key) {
    const text = await this.redis.get(key);
    return text === null ? null : JSON.parse(text);
  }
  async set(key, value, ttlSeconds) {
    await this.redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  }
  async setIfAbsent(key, value, ttlSeconds) {
    return (await this.redis.set(key, JSON.stringify(value), 'EX', ttlSeconds, 'NX')) === 'OK';
  }
  async delete(key) {
    await this.redis.del(key);
  }
  async increment(key, ttlSeconds) {
    // Lua runs as one step. INCR then EXPIRE as two calls can crash in between and leave a key forever.
    return this.redis.eval(
      `local n = redis.call('INCR', KEYS[1])
       if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
       return n`, 1, key, ttlSeconds);
  }
}
// #endregion
