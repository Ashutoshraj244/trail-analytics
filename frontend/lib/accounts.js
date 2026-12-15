import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { MongoClient } from 'mongodb';

const deriveKey = promisify(scrypt);
const emptySalt = Buffer.alloc(16);
const emptyKey = Buffer.alloc(64);

async function accounts() {
  if (!globalThis.trailAuthMongo) {
    const uri = process.env.AUTH_MONGO_URI || 'mongodb://127.0.0.1:27017/trail-analytics';
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    globalThis.trailAuthMongo = client.connect().catch(error => {
      delete globalThis.trailAuthMongo;
      throw error;
    });
  }
  return (await globalThis.trailAuthMongo).db().collection('dashboardAccounts');
}

export function readCredentials(input) {
  const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = input?.password;
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== 'string' || password.length < 12 || password.length > 128) return null;
  return { email, password };
}

const attemptLimits = { register: [40, 4], login: [250, 12] };

export function allowAuthAttempt(action, email) {
  const now = Date.now();
  const windows = globalThis.trailAuthAttempts ??= {};
  if (!windows[action] || windows[action].expires <= now) {
    windows[action] = { expires: now + 10 * 60_000, total: 0, counts: new Map() };
  }
  const window = windows[action];
  const [totalLimit, emailLimit] = attemptLimits[action];
  const count = window.counts.get(email) ?? 0;
  if (window.total >= totalLimit || count >= emailLimit) return false;
  window.total += 1;
  window.counts.set(email, count + 1);
  return true;
}

export async function createAccount({ email, password }) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, 64);
  try {
    await (await accounts()).insertOne({
      _id: email,
      salt: salt.toString('hex'),
      passwordKey: key.toString('hex'),
      createdAt: new Date()
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
}

export async function verifyAccount({ email, password }) {
  const account = await (await accounts()).findOne({ _id: email });
  // Run the same password check even if the address has no account.
  const salt = account ? Buffer.from(account.salt, 'hex') : emptySalt;
  const expected = account ? Buffer.from(account.passwordKey, 'hex') : emptyKey;
  const actual = await deriveKey(password, salt, expected.length);
  return timingSafeEqual(actual, expected) && account ? { id: email, email } : null;
}
