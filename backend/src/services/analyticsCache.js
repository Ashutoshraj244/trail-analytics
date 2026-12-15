import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { redisConfig } from '../config/env';
import { logRedisError, redisConnection } from '../config/redis';
import { logger } from '../utils/logger';
import { cachedResponses } from '../validators/analyticsCache.validator';

const policies = {
  overview: [45, 90], pages: [45, 90], events: [45, 90], retention: [600, 1],
  heatmap: [90, 64], funnel: [45, 48]
};
const maxBytes = 192 * 1024;
const inFlight = new Map();
const stats = { hits: 0, misses: 0, errors: 0, requests: 0, redisMs: 0, mongoMs: 0, mongoReads: 0, requestMs: 0 };
let reportAt = Date.now() + 60_000;

const boundedSet = `
  local clock = redis.call('TIME')
  local now = tonumber(clock[1]) * 1000 + math.floor(tonumber(clock[2]) / 1000)
  redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', now)
  if not redis.call('ZSCORE', KEYS[2], KEYS[1]) and redis.call('ZCARD', KEYS[2]) >= tonumber(ARGV[3]) then return 0 end
  redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
  redis.call('ZADD', KEYS[2], now + tonumber(ARGV[2]), KEYS[1])
  redis.call('PEXPIRE', KEYS[2], ARGV[4])
  return 1
`;

const hash = value => createHash('sha256').update(value).digest('hex');

function finish(started) {
  stats.requestMs += performance.now() - started;
  stats.requests++;
  if (Date.now() < reportAt) return;
  const { hits, misses } = stats;
  logger.info('Analytics cache metrics', { ...stats, hitRatio: hits / (hits + misses || 1) });
  for (const key of Object.keys(stats)) stats[key] = 0;
  reportAt = Date.now() + 60_000;
}

export async function cacheAnalytics(projectId, type, parameters, calculate) {
  const client = redisConnection('cache');
  const start = performance.now();
  const runCalculation = async () => {
    const mongoStart = performance.now();
    try { return await calculate(); } finally {
      stats.mongoMs += performance.now() - mongoStart;
      stats.mongoReads++;
    }
  };
  if (!client) {
    try { return await runCalculation(); } finally { finish(start); }
  }

  const base = redisConfig.prefix + ':v1:analytics:{' + hash(projectId) + '}:' + type;
  const key = base + ':' + hash(JSON.stringify(parameters));
  const [seconds, limit] = policies[type];
  const redis = async operation => {
    const redisStart = performance.now();
    try {
      if (client.status !== 'ready') throw new Error('Cache Redis unavailable');
      return await operation();
    } catch (error) {
      stats.errors++;
      logRedisError('cache', error);
      return null;
    } finally { stats.redisMs += performance.now() - redisStart; }
  };

  try {
    const hit = await redis(async () => {
      const cached = await client.get(key);
      if (!cached || Buffer.byteLength(cached) > maxBytes) return null;
      const value = JSON.parse(cached);
      if (value?.version !== 1) throw new Error('Invalid analytics cache version');
      const parsed = cachedResponses[type].safeParse(value.result);
      if (!parsed.success) throw new Error('Invalid analytics cache response');
      return parsed.data;
    });
    if (hit) {
      stats.hits++;
      return hit;
    }
    stats.misses++;
    if (inFlight.has(key)) return await inFlight.get(key);
    const run = async () => {
      const result = await runCalculation();
      const payload = JSON.stringify({ version: 1, result });
      if (result?.success === true && Buffer.byteLength(payload) <= maxBytes) {
        await redis(() => client.eval(
          boundedSet, 2, key, base + ':entries', payload,
          Math.round(seconds * 1000 * (0.9 + Math.random() * 0.2)), limit, seconds * 1200
        ));
      }
      return result;
    };
    if (inFlight.size >= 512) return await run();
    const pending = run();
    inFlight.set(key, pending);
    try { return await pending; } finally { inFlight.delete(key); }
  } finally { finish(start); }
}
