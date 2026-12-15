import { Router } from 'express';
import sessionRoutes from './session.routes';
import heatmapRoutes from './heatmap.routes';
import analyticsRoutes from './analytics.routes';
import userRoutes from './user.routes';
import exportRoutes from './export.routes';
import insightRoutes from './insight.routes';
export function createRoutes({ requireViewer, demoToken }) {
  const router = Router();
  router.get('/health', (_req, res) => res.json({ success: true, status: 'ok' }));

  router.get('/dashboard/demo', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!demoToken) return res.status(404).json({ message: 'Demo mode is not available.' });
    return res.json({ token: demoToken });
  });
  router.get('/dashboard/access', requireViewer, (_req, res) => res.json({ success: true }));
  router.use('/sessions', requireViewer, sessionRoutes);
  router.use('/heatmap', requireViewer, heatmapRoutes);
  router.use('/analytics', requireViewer, analyticsRoutes);
  router.use('/users', requireViewer, userRoutes);
  router.use('/export', requireViewer, exportRoutes);
  router.use('/insights', requireViewer, insightRoutes);
  return router;
}
