// #region loginTest
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { createLogin } from '../login.js';

describe('login', () => {
  const user = { id: 7, role: 'user', passwordHash: 'hash' };
  let deps;
  let login;

  beforeEach(() => { // new mocks each time, so tests cannot affect each other
    deps = {
      users: { findByEmail: jest.fn().mockResolvedValue(user) },
      passwords: { compare: jest.fn().mockResolvedValue(true) },
      tokens: { sign: jest.fn().mockReturnValue('signed-token') },
    };
    login = createLogin(deps);
  });

  test('returns a token for correct credentials', async () => {
    await expect(login({ email: ' Asha@X.com ', password: 'secret' })).resolves.toEqual({ token: 'signed-token' });
    expect(deps.users.findByEmail).toHaveBeenCalledWith('asha@x.com'); // cleaned up first
    expect(deps.tokens.sign).toHaveBeenCalledWith({ id: 7, role: 'user' }); // and no password hash
  });

  test('rejects a wrong password and creates no token', async () => {
    deps.passwords.compare.mockResolvedValue(false);
    await expect(login({ email: 'a@x.com', password: 'bad' })).rejects.toMatchObject({ statusCode: 401 });
    expect(deps.tokens.sign).not.toHaveBeenCalled();
  });

  test('gives the same message for an unknown email', async () => {
    deps.users.findByEmail.mockResolvedValue(null);
    await expect(login({ email: 'no@x.com', password: 'bad' })).rejects.toThrow('Email or password is wrong');
  });

  test('passes on a database error instead of calling it a wrong password', async () => {
    deps.users.findByEmail.mockRejectedValue(new Error('db down'));
    await expect(login({ email: 'a@x.com', password: 'x' })).rejects.toThrow('db down');
  });
});
// #endregion
