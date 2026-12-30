// #region tokens
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';

export const signAccessToken = (user, secret) => jwt.sign(
  { role: user.role },                       // readable by anyone: never put secrets in a JWT
  secret,
  { algorithm: 'HS256', subject: String(user.id), jwtid: randomUUID(), expiresIn: '15m', issuer: 'shop-api', audience: 'shop-web' },
);

export const randomToken = () => randomBytes(32).toString('base64url');
// SHA-256 is fine here because the input is 256 random bits. Passwords need bcrypt or Argon2.
export const sha256 = (value) => createHash('sha256').update(value).digest('hex');
// #endregion
