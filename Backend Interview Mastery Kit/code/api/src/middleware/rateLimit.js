// #region library
import { rateLimit } from 'express-rate-limit';
import { TooManyRequestsError } from '../errors/AppError.js';

export const apiLimiter = (options = {}) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,                    // per IP per window
  standardHeaders: 'draft-8',    // tells the client how many requests are left
  legacyHeaders: false,
  handler: (req, res, next) => next(new TooManyRequestsError()),
  // store: new RedisStore(...)  // needed with more than one server: the default store is in memory
  ...options,
});
// Behind a load balancer also set app.set('trust proxy', 1), or every user shares the balancer's IP.
// #endregion

// #region custom
// The same idea without a library: fixed window counter per IP
export function createFixedWindowLimiter({ store, limit, windowSeconds, keyOf = (req) => req.ip }) {
  return async function limiter(req, res, next) {
    const count = await store.increment(`rate:${keyOf(req)}`, windowSeconds);
    res.set('RateLimit-Limit', String(limit));
    res.set('RateLimit-Remaining', String(Math.max(0, limit - count)));
    if (count > limit) {
      res.set('Retry-After', String(windowSeconds));
      throw new TooManyRequestsError();
    }
    next();
  };
}
// #endregion
