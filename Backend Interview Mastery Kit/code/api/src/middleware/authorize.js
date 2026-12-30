// #region authorize
import { ForbiddenError, UnauthorizedError } from '../errors/AppError.js';

// A function that returns middleware, so each route can say which roles it accepts
export const authorize = (...roles) => (req, res, next) => {
  if (!req.user) throw new UnauthorizedError();                 // 401: we do not know who you are
  if (!roles.includes(req.user.role)) throw new ForbiddenError(); // 403: we know, and the answer is no
  next();
};
// Usage: router.delete('/:id', authenticate, authorize('admin'), controller.remove);
// #endregion

// #region ownerOrAdmin
export const authorizeSelfOrAdmin = (param = 'id') => (req, res, next) => {
  if (!req.user) throw new UnauthorizedError();
  const isOwner = String(req.user.id) === String(req.params[param]);
  if (!isOwner && req.user.role !== 'admin') throw new ForbiddenError();
  next();
};
// #endregion

// #region permissions
const PERMISSIONS = {
  user: ['order:create', 'order:read:own'],
  support: ['order:read:any'],
  admin: ['order:create', 'order:read:any', 'order:refund', 'user:delete'],
};

export const requirePermission = (permission) => (req, res, next) => {
  if (!req.user) throw new UnauthorizedError();
  if (!PERMISSIONS[req.user.role]?.includes(permission)) throw new ForbiddenError();
  next();
};
// #endregion
