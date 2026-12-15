import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { createRoutes } from './routes';
import { eventRoutes } from './routes/event.routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { createRateLimiters } from './middleware/rateLimiter';

export function createApp({
  access, ingestAccess,
  rateLimits = { windowMs: env.rateLimitWindowMs, max: env.rateLimitMax }
} = {}) {
  const app = express();
  app.set('query parser', 'simple');
  if (!Number.isInteger(env.trustProxyHops) || env.trustProxyHops < 0) throw new Error('Invalid TRUST_PROXY_HOPS');
  app.set('trust proxy', env.trustProxyHops);
  const limits = createRateLimiters(rateLimits);
  app.use(helmet());
  app.use(morgan(':method :status :response-time ms'));
  app.use('/api/events', cors({
    origin: '*', methods: ['POST', 'OPTIONS'], allowedHeaders: ['Content-Type'], exposedHeaders: ['Retry-After']
  }), limits.ingest, express.json({ limit: '1mb' }), eventRoutes(limits, ingestAccess), notFoundHandler);
  app.use('/api', cors({
    origin: env.clientOrigins, credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    exposedHeaders: ['Retry-After', 'X-Export-Truncated', 'X-Export-Row-Limit']
  }), limits.dashboard, express.json({ limit: '16kb' }), createRoutes(limits, access));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
