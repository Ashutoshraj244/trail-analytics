import rateLimit from 'express-rate-limit';

export function createRateLimiters({ windowMs, max }) {
  function limiter(limit, message) {
    return rateLimit({
      windowMs,
      limit,
      standardHeaders: true,
      legacyHeaders: false,
      message: { success: false, message }
    });
  }
  return {
    dashboard: limiter(max, 'Too many requests, slow down a little.'),
    ingest: limiter(max * 4, 'Too many events, slow down a little.')
  };
}
