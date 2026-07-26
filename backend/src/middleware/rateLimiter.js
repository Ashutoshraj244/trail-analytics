import rateLimit from 'express-rate-limit';
import { env } from '../config/env';
export const apiRateLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests, slow down a little.'
  }
});

// Ingestion gets a more generous ceiling since one page load can fire a batch of events.
export const ingestRateLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.rateLimitMax * 4,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many events, slow down a little.'
  }
});