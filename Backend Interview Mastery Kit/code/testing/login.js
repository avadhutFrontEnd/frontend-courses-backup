// #region login
import { UnauthorizedError } from '../api/src/errors/AppError.js';

export function createLogin({ users, passwords, tokens }) {
  return async function login({ email, password }) {
    const user = await users.findByEmail(email.trim().toLowerCase());
    if (!user || !(await passwords.compare(password, user.passwordHash))) {
      throw new UnauthorizedError('Email or password is wrong');
    }
    return { token: tokens.sign({ id: user.id, role: user.role }) };
  };
}
// #endregion
