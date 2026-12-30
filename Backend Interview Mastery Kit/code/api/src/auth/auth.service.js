import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcrypt';
import { withTransaction } from '../db/transaction.js';
import { AppError, BadRequestError, ConflictError, TooManyRequestsError, UnauthorizedError } from '../errors/AppError.js';
import { randomToken, sha256, signAccessToken } from './tokens.js';

export function createAuthService({ pool, store, mailer, secret, bcryptRounds = 12 }) {
  // Compared against when the email is unknown, so both cases take about the same time
  const dummyHash = bcrypt.hashSync('not a real password', bcryptRounds);

  // #region register
  async function register({ name, email, phone, password }) {
    const passwordHash = await bcrypt.hash(password, bcryptRounds); // the salt is made and stored inside the hash
    try {
      const { rows } = await pool.query(
        `INSERT INTO users (name, email, phone, password_hash) VALUES ($1, $2, $3, $4)
         RETURNING id, name, email, role`,
        [name, email, phone, passwordHash]);
      return rows[0];
    } catch (error) {
      if (error.code === '23505') throw new ConflictError('Email is already registered', 'EMAIL_TAKEN');
      throw error;
    }
  }
  // #endregion

  // #region login
  async function login({ email, password, ip }) {
    await assertNotLocked(email, ip);

    const { rows: [user] } = await pool.query(
      'SELECT id, role, password_hash FROM users WHERE lower(email) = lower($1)', [email]);
    const matches = await bcrypt.compare(password, user?.password_hash ?? dummyHash);

    if (!user?.password_hash || !matches) {
      await recordFailure(email, ip);
      throw new UnauthorizedError('Email or password is wrong'); // never say which one
    }
    await clearFailures(email, ip);
    return issueTokens(user, randomUUID()); // a new login starts a new token family
  }
  // #endregion

  // #region bruteForce
  const MAX_FAILURES = 5;
  const WINDOW_SECONDS = 15 * 60;
  // Email plus IP: an attacker cannot lock the real user out from another address
  const failureKey = (email, ip) => `login-fail:${email.toLowerCase()}:${ip}`;

  async function assertNotLocked(email, ip) {
    const failures = Number(await store.get(failureKey(email, ip)) ?? 0);
    if (failures >= MAX_FAILURES) throw new TooManyRequestsError('Too many attempts. Try again in 15 minutes.');
  }
  const recordFailure = (email, ip) => store.increment(failureKey(email, ip), WINDOW_SECONDS);
  const clearFailures = (email, ip) => store.delete(failureKey(email, ip));
  // #endregion

  // #region refresh
  const REFRESH_DAYS = 30;

  async function issueTokens(user, familyId, db = pool) {
    const refreshToken = randomToken();
    await db.query(
      `INSERT INTO refresh_tokens (token_hash, user_id, family_id, expires_at)
       VALUES ($1, $2, $3, now() + make_interval(days => $4))`,
      [sha256(refreshToken), user.id, familyId, REFRESH_DAYS]);
    return { accessToken: signAccessToken(user, secret), refreshToken };
  }

  async function refresh(oldToken) {
    const hash = sha256(oldToken);
    const tokens = await withTransaction(pool, async (client) => {
      // Check and use in one statement, so two requests cannot both use the same token
      const { rows: [row] } = await client.query(
        `UPDATE refresh_tokens t SET used_at = now()
         FROM users u
         WHERE t.token_hash = $1 AND u.id = t.user_id
           AND t.used_at IS NULL AND t.revoked_at IS NULL AND t.expires_at > now()
         RETURNING u.id, u.role, t.family_id`, [hash]);
      return row ? issueTokens(row, row.family_id, client) : null;
    });
    if (tokens) return tokens;

    // A token that was already used came back: someone has a copy. End the whole family.
    await pool.query(
      `UPDATE refresh_tokens SET revoked_at = now()
       WHERE revoked_at IS NULL AND family_id =
         (SELECT family_id FROM refresh_tokens WHERE token_hash = $1 AND used_at IS NOT NULL)`, [hash]);
    throw new UnauthorizedError('Please log in again');
  }
  // #endregion

  // #region logout
  async function logout({ refreshToken, accessPayload }) {
    if (refreshToken) {
      await pool.query(
        `UPDATE refresh_tokens SET revoked_at = now()
         WHERE family_id = (SELECT family_id FROM refresh_tokens WHERE token_hash = $1)`,
        [sha256(refreshToken)]);
    }
    if (accessPayload) {
      // The access token stays valid until it expires, so remember its id until then
      const secondsLeft = accessPayload.exp - Math.floor(Date.now() / 1000);
      if (secondsLeft > 0) await store.set(`revoked:${accessPayload.jti}`, 1, secondsLeft);
    }
  }
  const isRevoked = async (jti) => (await store.get(`revoked:${jti}`)) !== null;

  const logoutEverywhere = (userId, db = pool) => db.query(
    'UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
  // #endregion

  // #region forgotPassword
  async function forgotPassword(email) {
    const { rows: [user] } = await pool.query('SELECT id, email FROM users WHERE lower(email) = lower($1)', [email]);
    if (!user) return; // the caller always gets the same answer, so emails cannot be guessed
    const token = randomToken();
    await pool.query(
      `INSERT INTO password_resets (token_hash, user_id, expires_at)
       VALUES ($1, $2, now() + interval '30 minutes')`, [sha256(token), user.id]);
    // Do not wait for the mail server: slow answers would reveal that the email exists.
    // In production, put this on a queue so it also survives a crash.
    mailer.send({ to: user.email, template: 'reset-password', token }).catch(() => {});
  }

  async function resetPassword({ token, password }) {
    const passwordHash = await bcrypt.hash(password, bcryptRounds);
    await withTransaction(pool, async (client) => {
      const { rows: [reset] } = await client.query(
        `UPDATE password_resets SET used_at = now()
         WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
         RETURNING user_id`, [sha256(token)]);
      if (!reset) throw new BadRequestError('Link is invalid or expired');
      await client.query('UPDATE users SET password_hash = $2 WHERE id = $1', [reset.user_id, passwordHash]);
      await client.query('UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [reset.user_id]);
      await logoutEverywhere(reset.user_id, client); // the attacker may be the one who is logged in
    });
  }
  // #endregion

  // #region otp
  const MAX_OTP_ATTEMPTS = 5;
  // A 6-digit code has only a million options, so a plain hash is easy to reverse. HMAC needs our secret.
  const hashOtp = (userId, code) => createHmac('sha256', secret).update(`${userId}:${code}`).digest('hex');

  async function sendEmailOtp(user) {
    const sent = await store.increment(`otp-send:${user.id}`, 3600);
    if (sent > 5) throw new TooManyRequestsError('Too many codes requested');
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0'); // crypto random, not Math.random
    await pool.query(
      `INSERT INTO email_otps (user_id, code_hash, expires_at) VALUES ($1, $2, now() + interval '10 minutes')
       ON CONFLICT (user_id) DO UPDATE
       SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, attempts = 0`,
      [user.id, hashOtp(user.id, code)]);
    await mailer.send({ to: user.email, template: 'verify-email', code });
  }

  async function verifyEmailOtp(userId, code) {
    // Count the attempt first, in one statement, so parallel guesses cannot pass the limit
    const { rows: [otp] } = await pool.query(
      `UPDATE email_otps SET attempts = attempts + 1
       WHERE user_id = $1 AND expires_at > now() AND attempts < $2
       RETURNING code_hash`, [userId, MAX_OTP_ATTEMPTS]);
    const expected = Buffer.from(otp?.code_hash ?? '', 'hex');
    const actual = Buffer.from(hashOtp(userId, code), 'hex');
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      throw new AppError('Code is wrong or expired', 400, { code: 'BAD_OTP' });
    }
    await withTransaction(pool, async (client) => {
      await client.query('DELETE FROM email_otps WHERE user_id = $1', [userId]); // works once
      await client.query('UPDATE users SET email_verified_at = now() WHERE id = $1', [userId]);
    });
  }
  // #endregion

  return { register, login, refresh, logout, logoutEverywhere, isRevoked, forgotPassword, resetPassword, sendEmailOtp, verifyEmailOtp };
}
