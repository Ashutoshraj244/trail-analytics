import { ApiError } from '../utils/ApiError';
import { logger } from '../utils/logger';
export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.path}`
  });
}
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Malformed JSON' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: 'Request body exceeds the size limit' });
  }
  if (err instanceof ApiError) {
    if (err.retryAfter) res.set("Retry-After", String(err.retryAfter));
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      details: err.details
    });
  }
  logger.error('Request failed', { method: req.method, name: err.name, code: err.code });
  return res.status(500).json({
    success: false,
    message: 'Something went wrong on our end. Try again in a bit.'
  });
}