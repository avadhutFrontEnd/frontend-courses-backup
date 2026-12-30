// #region requestLogger
import { randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';

export const requestContext = new AsyncLocalStorage();

export function createRequestLogger(logger) {
  return (req, res, next) => {
    const start = performance.now();
    req.id = randomUUID();
    res.set('X-Request-Id', req.id); // support can ask the user for this value

    res.on('finish', () => {
      logger.info({
        requestId: req.id,
        method: req.method,
        path: req.originalUrl.split('?')[0], // query strings can hold private data
        status: res.statusCode,
        durationMs: Math.round(performance.now() - start),
        userId: req.user?.id,
      }, 'request');
    });

    // Any function called during this request can read the id without passing it around
    requestContext.run({ requestId: req.id }, next);
  };
}
// #endregion
