import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { parse } from 'cookie';
import { Account } from '../models/Account.model';
import { AuthSession } from '../models/AuthSession.model';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';

const sessionCookie = 'trail_session';
const sessionMs = 7 * 24 * 60 * 60_000;
const rounds = 12;
const dummyHash = bcrypt.hashSync('trail-no-such-account', rounds);

export const randomToken = () => randomBytes(32).toString('base64url');
export const hashToken = token => createHash('sha256').update(token).digest('hex');
export const cookieOptions = { httpOnly: true, secure: env.nodeEnv === 'production', sameSite: 'lax', path: '/' };

export function readCookie(header, name) {
  return parse(header || '')[name];
}

function sessionId(header) {
  const token = readCookie(header, sessionCookie);
  return typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token) ? hashToken(token) : null;
}

export function publicAccount({ _id, email, name, picture, emailVerified }) {
  return { id: String(_id), email, name, picture, emailVerified };
}

export async function register({ email, password, name }) {
  const passwordHash = await bcrypt.hash(password, rounds);
  try {
    await Account.create({ email, passwordHash, name });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
}

export async function passwordAccount({ email, password }) {
  const account = await Account.findOne({ email }).select('+passwordHash').lean();
  const valid = await bcrypt.compare(password, account?.passwordHash || dummyHash);
  if (!valid || !account?.passwordHash || !account.active) throw new ApiError(401, 'Invalid email or password');
  return account;
}

export async function googleAccount({ sub, email, name, picture }) {
  const existing = await Account.findOne({ googleSubject: sub }).lean();
  if (existing?.active) return existing;
  if (existing) throw new ApiError(403, 'Account unavailable');

  try {
    return await Account.create({ googleSubject: sub, email, name, picture, emailVerified: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const concurrent = await Account.findOne({ googleSubject: sub, active: true }).lean();
    if (concurrent) return concurrent;
    throw new ApiError(409, 'Use your original sign-in method for this email');
  }
}

export async function authenticateSession(header) {
  const id = sessionId(header);
  if (!id) return null;
  const session = await AuthSession.findOne({ _id: id, revokedAt: null, expiresAt: { $gt: new Date() } }).lean();
  if (!session) return null;
  const account = await Account.findOne({ _id: session.accountId, active: true }).lean();
  return account ? { account: publicAccount(account), session } : null;
}

export async function revokeSession(header) {
  const id = sessionId(header);
  if (id) await AuthSession.updateOne({ _id: id, revokedAt: null }, { $set: { revokedAt: new Date() } });
}

export async function startSession(req, res, account) {
  await revokeSession(req.headers.cookie);
  const token = randomToken();
  await AuthSession.create({ _id: hashToken(token), accountId: account._id, expiresAt: new Date(Date.now() + sessionMs) });
  res.cookie(sessionCookie, token, { ...cookieOptions, maxAge: sessionMs });
}

export function clearSessionCookie(res) {
  res.clearCookie(sessionCookie, cookieOptions);
}
