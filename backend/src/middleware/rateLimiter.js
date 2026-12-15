import rateLimit, { MemoryStore } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { redisConfig } from '../config/env';
import { logRedisError, redisConnection } from '../config/redis';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { hashToken } from '../services/auth.service';
import { emailSchema } from '../validators/account.validator';

const weightedCounter = `
  local count = redis.call('INCRBY', KEYS[1], ARGV[1])
  if redis.call('PTTL', KEYS[1]) < 0 then redis.call('PEXPIRE', KEYS[1], ARGV[2]) end
  return { count, redis.call('PTTL', KEYS[1]) }
`;

function storeFor(policy, softFailure, useRedis) {
  const client = useRedis ? redisConnection('rate') : null;
  if (!client) return undefined;
  const prefix = redisConfig.prefix + ':rate:' + policy + ':';
  const local = new MemoryStore();
  let config, remote;
  return {
    localKeys: false, prefix,
    init(options) {
      config = options;
      local.init(options);
    },
    async increment(key) {
      try {
        if (client.status !== 'ready') throw new Error('Rate-limit Redis unavailable');
        if (!remote) {
          remote = new RedisStore({
            prefix,
            sendCommand: (...args) => client.call(...args)
          });
          remote.init(config);
          // Consume the read-script preload result even if this policy only increments.
          void remote.get('startup').catch(() => {});
        }
        return await remote.increment(key);
      } catch (error) {
        logRedisError('rate', error);
        if (softFailure) return local.increment(key);
        throw new ApiError(503, 'Request limits are temporarily unavailable');
      }
    },
    async decrement(key) {
      await Promise.allSettled([local.decrement(key), remote?.decrement(key)]);
    },
    async resetKey(key) {
      await Promise.allSettled([local.resetKey(key), remote?.resetKey(key)]);
    },
    shutdown() { local.shutdown(); }
  };
}

export function createRateLimiters({ windowMs, max, useRedis = true }) {
  function limiter(policy, limit, { keyGenerator, skip, softFailure = false, duration = windowMs } = {}) {
    const store = storeFor(policy, softFailure, useRedis);
    return rateLimit({
      windowMs: duration, limit,
      ...(keyGenerator ? { keyGenerator } : {}), ...(skip ? { skip } : {}),
      ...(store ? { store } : {}),
      standardHeaders: 'draft-7', legacyHeaders: false,
      message: { success: false, message: 'Too many requests. Try again later.' }
    });
  }

  const localEvents = new Map();
  let localWindowEnd = 0;
  const eventVolume = asyncHandler(async (req, _res, next) => {
    const now = Date.now();
    const key = hashToken(req.ingestProject);
    const weight = Array.isArray(req.body) ? req.body.length : 1;
    const client = useRedis ? redisConnection('rate') : null;
    let count, ttl;
    if (client) {
      try {
        [count, ttl] = await client.eval(weightedCounter, 1, redisConfig.prefix + ':events:' + key, weight, windowMs);
      } catch (error) {
        logRedisError('event-rate', error);
        throw new ApiError(503, 'Ingestion limits are temporarily unavailable');
      }
    } else {
      if (localWindowEnd <= now) {
        localWindowEnd = now + windowMs;
        localEvents.clear();
      }
      if (localEvents.size >= 25_000 && !localEvents.has(key)) throw new ApiError(503, 'Ingestion limits are busy');
      count = (localEvents.get(key) ?? 0) + weight;
      localEvents.set(key, count);
      ttl = localWindowEnd - now;
    }
    if (count > max * 20) {
      const error = new ApiError(429, 'Project event limit reached');
      error.retryAfter = Math.max(1, Math.ceil(ttl / 1000));
      throw error;
    }
    next();
  });

  return {
    dashboard: limiter('dashboard-ip', max, { softFailure: true }),
    account: limiter('dashboard-account', max, { keyGenerator: req => req.account.id, softFailure: true }),
    ingest: limiter('ingest-ip', max * 4),
    ingestProject: limiter('ingest-project', max * 4, { keyGenerator: req => hashToken(req.ingestProject) }),
    eventVolume,
    login: limiter('login-ip', 40, { duration: 10 * 60_000 }),
    loginAccount: limiter('login-account', 80, {
      duration: 10 * 60_000,
      skip(req) {
        const email = emailSchema.safeParse(req.body?.email);
        if (!email.success) return true;
        req.loginRateKey = hashToken(email.data);
        return false;
      },
      keyGenerator: req => req.loginRateKey
    }),
    register: limiter('register-ip', 15, { duration: 10 * 60_000 }),
    google: limiter('google-start', 25, { duration: 10 * 60_000 }),
    googleCallback: limiter('google-callback', 40, { duration: 10 * 60_000 }),
    analysis: limiter('analysis-account', 10, { duration: 60 * 60_000, keyGenerator: req => req.account.id })
  };
}
