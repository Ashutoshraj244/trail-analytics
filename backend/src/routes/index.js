import { Router } from 'express';
import eventRoutes from './event.routes';
import sessionRoutes from './session.routes';
import heatmapRoutes from './heatmap.routes';
import analyticsRoutes from './analytics.routes';
import userRoutes from './user.routes';
import exportRoutes from './export.routes';
import insightRoutes from './insight.routes';
const router = Router();
router.get('/health', (_req, res) => res.json({
  success: true,
  status: 'ok'
}));
router.use('/events', eventRoutes);
router.use('/sessions', sessionRoutes);
router.use('/heatmap', heatmapRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/users', userRoutes);
router.use('/export', exportRoutes);
router.use('/insights', insightRoutes);
export default router;