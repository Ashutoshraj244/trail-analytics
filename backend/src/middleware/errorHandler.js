import { ApiError } from '../utils/ApiError';
import { logger } from '../utils/logger';
export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.path}`
  });
}
export function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      details: err.details
    });
  }
  logger.error(err);
  return res.status(500).json({
    success: false,
    message: 'Something went wrong on our end. Try again in a bit.'
  });
}