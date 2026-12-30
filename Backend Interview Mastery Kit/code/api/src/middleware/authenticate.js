// #region authenticate
import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '../errors/AppError.js';

export const JWT_OPTIONS = { algorithms: ['HS256'], issuer: 'shop-api', audience: 'shop-web' };

export function verifyAccessToken(token, secret) {
  try {
    return jwt.verify(token, secret, JWT_OPTIONS); // checks signature, expiry, issuer and audience
  } catch (error) {
    throw new UnauthorizedError(error.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token');
  }
}

export function createAuthenticate({ secret, isRevoked = async () => false }) {
  return async function authenticate(req, res, next) {
    const [scheme, token] = (req.get('authorization') ?? '').split(' ');
    if (scheme.toLowerCase() !== 'bearer' || !token) throw new UnauthorizedError('Missing bearer token');

    const payload = verifyAccessToken(token, secret);
    if (await isRevoked(payload.jti)) throw new UnauthorizedError('Token was revoked');

    req.user = { id: Number(payload.sub), role: payload.role, jti: payload.jti, exp: payload.exp };
    next();
  };
}
// #endregion
