import { z } from 'zod';
export const projectIdSchema = z.string().min(1).max(128).refine(value => value.trim().length > 0);
const daysSchema = z.coerce.number().int().min(1).max(90);
export const projectQuerySchema = z.object({ projectId: projectIdSchema });
export const paginationSchema = z.object({
  projectId: projectIdSchema,
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  sort: z.string().regex(/^-?(startTime|endTime|duration|eventsCount|pageViews|sessionId|userId|entryPage|exitPage|browser|device|isActive)$/).default('-startTime'),
  search: z.string().max(128).optional(),
  device: z.string().max(40).optional(),
  browser: z.string().max(40).optional(),
  returning: z.coerce.boolean().optional()
});
export const projectRangeSchema = z.object({
  projectId: projectIdSchema,
  days: daysSchema.default(7)
});
export const heatmapQuerySchema = z.object({
  projectId: projectIdSchema,
  page: z.string().min(1).max(2048)
});
export const funnelQuerySchema = projectQuerySchema.extend({
  days: daysSchema.default(30),
  steps: z.string().max(8192)
    .transform(value => value.split(',').map(step => step.trim()).filter(Boolean))
    .pipe(z.array(z.string().max(2048)).min(1).max(20))
});
export const exportQuerySchema = projectQuerySchema.extend({
  type: z.enum(['sessions', 'events']),
  format: z.enum(['csv', 'json'])
});
