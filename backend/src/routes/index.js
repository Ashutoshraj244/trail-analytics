import { Router } from 'express';
import mongoose from 'mongoose';
import { createAuthRoutes } from './auth.routes';
import { projectRoutes } from './project.routes';
import sessionRoutes from './session.routes';
import heatmapRoutes from './heatmap.routes';
import analyticsRoutes from './analytics.routes';
import userRoutes from './user.routes';
import exportRoutes from './export.routes';
import { insightRoutes } from './insight.routes';
import { requireAccount, requireProject } from '../middleware/accountAccess';
import { redisHealth } from '../config/redis';
import { asyncHandler } from '../utils/asyncHandler';

export function createRoutes(limits, access) {
  const router = Router();
  router.get('/health', (_req, res) => res.json({ success: true, status: 'ok' }));
  router.get('/ready', asyncHandler(async (_req, res) => {
    const [cache, rate, queue] = await Promise.all(['cache', 'rate', 'queue'].map(redisHealth));
    const mongo = mongoose.connection.readyState === 1;
    const ready = mongo && rate !== 'unavailable';
    res.status(ready ? 200 : 503).json({ ready, mongo, redis: { cache, rate, queue } });
  }));
  router.use('/auth', createAuthRoutes(limits));
  router.use('/projects', requireAccount, limits.account, projectRoutes);

  const viewer = access ? [access.requireViewer] : [requireAccount, limits.account, requireProject];
  router.use('/sessions', ...viewer, sessionRoutes);
  router.use('/heatmap', ...viewer, heatmapRoutes);
  router.use('/analytics', ...viewer, analyticsRoutes);
  router.use('/users', ...viewer, userRoutes);
  router.use('/export', ...viewer, exportRoutes);
  router.use('/insights', ...viewer, insightRoutes(limits));
  return router;
}
