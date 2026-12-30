// #region env
export function validateEnv(env: Record<string, unknown>) {
  const secret = String(env.JWT_SECRET ?? '');
  if (secret.length < 32) throw new Error('JWT_SECRET must have at least 32 characters');
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is missing');
  return { ...env, PORT: Number(env.PORT ?? 3000) };
}
// #endregion
