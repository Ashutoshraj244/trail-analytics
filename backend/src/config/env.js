import dotenv from 'dotenv';
dotenv.config();
function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}
export const env = {
  port: Number(process.env.PORT ?? 4000),
  googleClientId: process.env.GOOGLE_CLIENT_ID,
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET,
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI,
  trustProxyHops: Number(process.env.TRUST_PROXY_HOPS || 0),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  mongoUri: required('MONGO_URI', 'mongodb://127.0.0.1:27017/trail-analytics'),
  clientOrigins: (process.env.CLIENT_ORIGIN ?? 'http://localhost:3000').split(',').map(origin => origin.trim()),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS ?? 60_000),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX ?? 300),
  sessionIdleTimeoutMin: Number(process.env.SESSION_IDLE_TIMEOUT_MIN ?? 30),
  liveVisitorWindowSec: Number(process.env.LIVE_VISITOR_WINDOW_SEC ?? 60)
};
const redisUrl = (name, fallback = '') => {
  const value = process.env[name] ?? fallback;
  if (!value) return null;
  let url;
  try { url = new URL(value); } catch { throw new Error(name + ' must be a Redis URL'); }
  if (!['redis:', 'rediss:'].includes(url.protocol) || !url.hostname) throw new Error(name + ' must be a Redis URL');
  return value;
};

export const redisConfig = {
  cache: redisUrl('CACHE_REDIS_URL', process.env.REDIS_URL),
  rate: redisUrl('RATE_LIMIT_REDIS_URL', process.env.REDIS_URL),
  queue: redisUrl('QUEUE_REDIS_URL', process.env.REDIS_URL),
  prefix: process.env.REDIS_PREFIX || 'trail'
};
if (!/^[a-zA-Z0-9_-]{1,40}$/.test(redisConfig.prefix)) throw new Error('Invalid REDIS_PREFIX');

if (env.nodeEnv === 'production' && !redisConfig.rate) throw new Error('Production requires rate-limit Redis');
if (!env.clientOrigins.length || env.clientOrigins.some(value => {
  try { return !/^https?:/.test(value) || new URL(value).origin !== value; } catch { return true; }
})) throw new Error('CLIENT_ORIGIN must contain explicit HTTP or HTTPS origins');
if (env.nodeEnv === 'production' && env.clientOrigins.some(value => !value.startsWith('https:'))) {
  throw new Error('Production dashboard origins must use HTTPS');
}
const googleSettings = [env.googleClientId, env.googleClientSecret, env.googleRedirectUri];
if (googleSettings.some(Boolean) && !googleSettings.every(Boolean)) {
  throw new Error('Configure all Google OAuth variables together');
}
