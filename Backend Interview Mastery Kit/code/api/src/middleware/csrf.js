// #region csrf
import { ForbiddenError, UnauthorizedError } from '../errors/AppError.js';
import { verifyAccessToken } from './authenticate.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']); // these must never change data

// Browsers add Origin to cross-site writes, and JavaScript cannot fake it
export const checkOrigin = (allowedOrigins) => (req, res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();
  if (!allowedOrigins.includes(req.get('origin'))) throw new ForbiddenError('Bad origin');
  next();
};
// #endregion

// #region cookieAuth
export const accessCookie = {
  httpOnly: true,   // JavaScript cannot read it, so XSS cannot steal it
  secure: true,     // sent over HTTPS only
  sameSite: 'lax',  // not sent on cross-site POST
  path: '/',
  maxAge: 15 * 60 * 1000,
};

export const authenticateCookie = (secret) => (req, res, next) => {
  const token = req.cookies?.access_token; // needs the cookie-parser middleware
  if (!token) throw new UnauthorizedError();
  const payload = verifyAccessToken(token, secret);
  req.user = { id: Number(payload.sub), role: payload.role };
  next();
};
// Login:  res.cookie('access_token', token, accessCookie)
// Logout: res.clearCookie('access_token', accessCookie)  (same options, or the browser keeps it)
// #endregion
