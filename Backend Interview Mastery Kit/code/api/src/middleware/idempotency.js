// #region idempotency
import { createHash } from 'node:crypto';
import { AppError, BadRequestError, ConflictError } from '../errors/AppError.js';

export function createIdempotency({ store, ttlSeconds = 24 * 3600, lockSeconds = 60 }) {
  return async function idempotency(req, res, next) {
    const key = req.get('idempotency-key');
    if (!key) throw new BadRequestError('Idempotency-Key header is required');

    const id = `idem:${req.user.id}:${req.method}:${req.path}:${key}`; // keys belong to one user
    const hash = createHash('sha256').update(JSON.stringify(req.body ?? null)).digest('hex');

    const claimed = await store.setIfAbsent(id, { state: 'running', hash }, lockSeconds);
    if (!claimed) {
      const saved = await store.get(id);
      if (!saved || saved.state === 'running') throw new ConflictError('This request is still being processed');
      if (saved.hash !== hash) throw new AppError('Key was used with a different body', 422, { code: 'KEY_REUSED' });
      return res.status(saved.status).json(saved.body); // replay the first answer
    }

    const sendJson = res.json.bind(res);
    res.json = async (body) => {
      // Save the answer before sending it. A server error is not saved, so a retry can run again.
      try {
        if (res.statusCode < 500) await store.set(id, { state: 'done', hash, status: res.statusCode, body }, ttlSeconds);
        else await store.delete(id);
      } catch {} // the work is done, so still answer. The short lock expires by itself.
      return sendJson(body);
    };
    next();
  };
}
// #endregion
