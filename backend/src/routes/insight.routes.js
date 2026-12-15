import { Router } from 'express';
import { insightRepository } from '../repositories/insight.repository';
import { enqueueInsight, insightJobStatus } from '../services/insightJobs';
import { requireDashboardOrigin } from '../middleware/accountAccess';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../utils/ApiError';

export function insightRoutes(limits) {
  const router = Router();
  router.post('/analyze', requireDashboardOrigin, limits.analysis, asyncHandler(async (req, res) => {
    const job = await enqueueInsight(req.dashboardProject, req.account.id);
    res.status(202).json({ job });
  }));
  router.get('/jobs', asyncHandler(async (req, res) => {
    res.json({ job: await insightJobStatus(req.dashboardProject) });
  }));
  router.get('/jobs/:id', asyncHandler(async (req, res) => {
    res.json({ job: await insightJobStatus(req.dashboardProject, req.params.id) });
  }));
  router.get(['/', '/:projectId'], asyncHandler(async (req, res) => {
    if (req.params.projectId !== undefined && req.params.projectId !== req.dashboardProject) throw new ApiError(404, 'Project not found');
    res.json(await insightRepository.getInsightsForProject(req.dashboardProject));
  }));
  return router;
}
