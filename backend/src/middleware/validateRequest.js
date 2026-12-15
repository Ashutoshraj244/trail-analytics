import { z } from 'zod';
import { ApiError } from '../utils/ApiError';
export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return next(new ApiError(400, 'Invalid request body', z.flattenError(result.error)));
    }
    req.body = result.data;
    next();
  };
}
export function validateQuery(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      return next(new ApiError(400, 'Invalid query parameters', z.flattenError(result.error)));
    }
    req.query = result.data;
    next();
  };
}