// #region config
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.url(),
  JWT_SECRET: z.string().min(32, 'use at least 32 random characters'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
});

// Read process.env in one place, check it at startup, fail fast with a clear message
export function loadConfig(env = process.env) {
  const result = schema.safeParse(env);
  if (!result.success) throw new Error(`Bad configuration:\n${z.prettifyError(result.error)}`);
  return Object.freeze(result.data);
}
// #endregion
