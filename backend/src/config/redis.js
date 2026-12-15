import Redis from 'ioredis';
import { redisConfig } from './env';
import { logger } from '../utils/logger';

const clients = new Map();
const lastError = new Map();

export function logRedisError(role, error) {
  const now = Date.now();
  if (now - (lastError.get(role) ?? 0) < 30_000) return;
  lastError.set(role, now);
  logger.warn('Redis operation failed', { role, code: error.code, name: error.name });
}

export function redisConnection(role) {
  const url = redisConfig[role === 'worker' ? 'queue' : role];
  if (!url) return null;
  if (!clients.has(role)) {
    const worker = role === 'worker';
    const client = new Redis(url, {
      connectTimeout: 1500,
      ...(worker ? {} : { commandTimeout: role === 'queue' ? 2500 : 250 }),
      maxRetriesPerRequest: worker ? null : 0,
      enableOfflineQueue: worker,
      retryStrategy: attempt => Math.min(100 * attempt, 3000)
    });
    client.on('error', error => logRedisError(role, error));
    clients.set(role, client);
  }
  return clients.get(role);
}

export async function redisHealth(role) {
  const client = redisConnection(role);
  if (!client) return 'disabled';
  if (client.status !== 'ready') return 'unavailable';
  return (await client.ping().catch(() => null)) === 'PONG' ? 'ready' : 'unavailable';
}

export function closeRedis() {
  for (const client of clients.values()) client.disconnect();
  clients.clear();
}
