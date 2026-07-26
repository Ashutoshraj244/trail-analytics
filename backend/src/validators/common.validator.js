import { z } from 'zod';
export const paginationSchema = z.object({
  projectId: z.string().min(1),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  sort: z.string().optional().default('-startTime'),
  search: z.string().optional(),
  device: z.string().optional(),
  browser: z.string().optional(),
  returning: z.coerce.boolean().optional()
});
export const projectRangeSchema = z.object({
  projectId: z.string().min(1),
  days: z.coerce.number().int().min(1).max(90).optional().default(7)
});
export const heatmapQuerySchema = z.object({
  projectId: z.string().min(1),
  page: z.string().min(1)
});