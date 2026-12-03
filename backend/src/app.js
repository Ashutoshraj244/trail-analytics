import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { createRoutes } from './routes';
import eventRoutes from './routes/event.routes';
import { dashboardAccess } from './middleware/dashboardAccess';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { createRateLimiters } from './middleware/rateLimiter';

export function createApp({
  access = dashboardAccess,
  rateLimits = { windowMs: env.rateLimitWindowMs, max: env.rateLimitMax }
} = {}) {
  const app = express();
  app.set('query parser', 'simple');
  const limits = createRateLimiters(rateLimits);
  const parseJson = express.json({ limit: '1mb' });
  app.use(helmet());
  app.use(morgan(':method :status :response-time ms'));
  app.use('/api/events', cors({
    origin: '*',
    methods: ['POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
    exposedHeaders: ['Retry-After']
  }), limits.ingest, parseJson, eventRoutes, notFoundHandler);
  app.use('/api', cors({
    origin: env.clientOrigins,
    methods: ['GET', 'POST', 'OPTIONS'],
    exposedHeaders: ['Retry-After', 'X-Export-Truncated', 'X-Export-Row-Limit']
  }), limits.dashboard, parseJson, createRoutes(access));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
