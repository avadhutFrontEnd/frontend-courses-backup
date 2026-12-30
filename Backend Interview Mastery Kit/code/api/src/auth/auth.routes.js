// #region routes
import { Router } from 'express';
import { z } from 'zod';
import { UnauthorizedError } from '../errors/AppError.js';
import { validate } from '../middleware/validate.js';
import { password, registerBody } from '../users/user.schemas.js';
import { sendSuccess } from '../utils/response.js';

const loginBody = z.strictObject({ email: z.email(), password: z.string().min(1).max(200) });
const emailBody = z.strictObject({ email: z.email() });
const resetBody = z.strictObject({ token: z.string().min(20).max(200), password });
const otpBody = z.strictObject({ code: z.string().regex(/^\d{6}$/) });

const refreshCookie = {
  httpOnly: true, secure: true, sameSite: 'strict',
  path: '/api/auth',                    // sent only to these routes, not with every request
  maxAge: 30 * 24 * 3600 * 1000,
};

export function createAuthRouter({ auth, users, authenticate, limiter }) {
  const router = Router();
  router.use(limiter); // stricter than the global limit

  const sendTokens = (res, { accessToken, refreshToken }) => {
    res.cookie('refresh_token', refreshToken, refreshCookie);
    sendSuccess(res, { accessToken }); // the browser keeps this one in memory only
  };

  router.post('/register', validate({ body: registerBody }), async (req, res) => {
    sendSuccess(res, await auth.register(req.validated.body), { status: 201 });
  });
  router.post('/login', validate({ body: loginBody }), async (req, res) => {
    sendTokens(res, await auth.login({ ...req.validated.body, ip: req.ip }));
  });
  router.post('/refresh', async (req, res) => {
    const token = req.cookies.refresh_token;
    if (!token) throw new UnauthorizedError();
    sendTokens(res, await auth.refresh(token));
  });
  router.post('/logout', authenticate, async (req, res) => {
    await auth.logout({ refreshToken: req.cookies.refresh_token, accessPayload: req.user });
    res.clearCookie('refresh_token', refreshCookie).status(204).end();
  });
  router.post('/forgot-password', validate({ body: emailBody }), async (req, res) => {
    await auth.forgotPassword(req.validated.body.email);
    sendSuccess(res, { message: 'If that email exists, we sent a link' }, { status: 202 });
  });
  router.post('/reset-password', validate({ body: resetBody }), async (req, res) => {
    await auth.resetPassword(req.validated.body);
    res.status(204).end();
  });
  router.post('/email-otp', authenticate, async (req, res) => {
    await auth.sendEmailOtp(await users.get(req.user.id));
    res.status(202).end();
  });
  router.post('/email-otp/verify', authenticate, validate({ body: otpBody }), async (req, res) => {
    await auth.verifyEmailOtp(req.user.id, req.validated.body.code);
    res.status(204).end();
  });
  return router;
}
// #endregion
