// #region webhook
import { createHmac, timingSafeEqual } from 'node:crypto';

// The signature covers the exact bytes, so use express.raw() on this route, not express.json()
export function verifyWebhook({ rawBody, signature, timestamp, secret, now = Date.now(), toleranceMs = 5 * 60_000 }) {
  if (!signature || Math.abs(now - Number(timestamp) * 1000) > toleranceMs) return false; // old copy replayed
  const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest();
  const actual = Buffer.from(signature, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
// Route: verify, save the event id in a table with a unique key, answer 200 at once, do the work in a job.
// #endregion
