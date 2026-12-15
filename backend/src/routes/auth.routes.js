import { createHash } from 'node:crypto';
import { Router } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';
import { env } from '../config/env';
import { OAuthAttempt } from '../models/OAuthAttempt.model';
import { requireAccount, requireDashboardOrigin } from '../middleware/accountAccess';
import {
  clearSessionCookie, cookieOptions, googleAccount, hashToken, passwordAccount, publicAccount,
  randomToken, readCookie, register, revokeSession, startSession
} from '../services/auth.service';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../utils/ApiError';

export const emailSchema = z.string().trim().toLowerCase().max(254).email();
const credentials = z.object({
  email: emailSchema,
  password: z.string().min(12).max(72).refine(value => Buffer.byteLength(value) <= 72)
});
const registration = credentials.extend({ name: z.string().trim().min(1).max(100) });
const stateCookie = 'trail_google_state';
const stateMs = 10 * 60_000;

export function createAuthRoutes(limits) {
  const router = Router();
  const google = env.googleClientId && env.googleClientSecret && env.googleRedirectUri
    ? new OAuth2Client(env.googleClientId, env.googleClientSecret, env.googleRedirectUri) : null;

  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.get('/options', (_req, res) => res.json({ google: Boolean(google) }));
  router.get('/me', requireAccount, (req, res) => res.json({ account: req.account }));

  router.post('/register', requireDashboardOrigin, limits.register, asyncHandler(async (req, res) => {
    const input = registration.safeParse(req.body);
    if (!input.success) throw new ApiError(400, 'Enter a name, valid email and password of 12 to 72 bytes');
    await register(input.data);
    res.status(202).json({ message: 'You can now try signing in' });
  }));

  router.post('/login', requireDashboardOrigin, limits.login, limits.loginAccount, asyncHandler(async (req, res) => {
    const input = credentials.safeParse(req.body);
    if (!input.success) throw new ApiError(401, 'Invalid email or password');
    const account = await passwordAccount(input.data);
    await startSession(req, res, account);
    res.json({ account: publicAccount(account) });
  }));

  router.post('/logout', requireDashboardOrigin, asyncHandler(async (req, res) => {
    await revokeSession(req.headers.cookie);
    clearSessionCookie(res);
    res.sendStatus(204);
  }));

  router.post('/google', requireDashboardOrigin, limits.google, asyncHandler(async (_req, res) => {
    if (!google) throw new ApiError(503, 'Google sign-in is unavailable');
    const state = randomToken();
    const verifier = randomToken();
    const nonce = randomToken();
    await OAuthAttempt.create({ _id: hashToken(state), verifier, nonce, expiresAt: new Date(Date.now() + stateMs) });
    res.cookie(stateCookie, state, { ...cookieOptions, maxAge: stateMs });
    const url = google.generateAuthUrl({
      scope: ['openid', 'email', 'profile'], state, nonce,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256'
    });
    res.json({ url });
  }));

  router.get('/google/callback', limits.googleCallback, asyncHandler(async (req, res) => {
    const destination = new URL('/', env.clientOrigins[0]);
    try {
      const state = readCookie(req.headers.cookie, stateCookie);
      res.clearCookie(stateCookie, cookieOptions);
      if (!google || typeof state !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(state) || req.query.state !== state) {
        throw new ApiError(400, 'Invalid login attempt');
      }
      const attempt = await OAuthAttempt.findOneAndDelete({ _id: hashToken(state), expiresAt: { $gt: new Date() } }).lean();
      if (!attempt || typeof req.query.code !== 'string' || req.query.code.length > 4096) {
        throw new ApiError(400, 'Google sign-in ended');
      }
      const { tokens } = await google.getToken({ code: req.query.code, codeVerifier: attempt.verifier });
      const ticket = await google.verifyIdToken({ idToken: tokens.id_token, audience: env.googleClientId });
      const identity = ticket.getPayload();
      const email = emailSchema.safeParse(identity?.email);
      if (!identity?.sub || identity.nonce !== attempt.nonce || !identity.email_verified || !email.success) {
        throw new ApiError(400, 'Google identity could not be verified');
      }
      const account = await googleAccount({
        sub: identity.sub, email: email.data, name: identity.name?.slice(0, 100) || email.data.slice(0, 100),
        picture: identity.picture
      });
      await startSession(req, res, account);
    } catch (error) {
      destination.searchParams.set('login', error.statusCode === 409 ? 'existing-account' : 'google-failed');
    }
    res.redirect(303, destination.href);
  }));
  return router;
}
