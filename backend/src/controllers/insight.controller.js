import { insightService } from '../services/insight.service';
import { asyncHandler } from '../utils/asyncHandler';

export const insightController = {
  analyze: asyncHandler(async (req, res) => {
    res.json(await insightService.analyzeProject(req.dashboardProject));
  }),
  getInsights: asyncHandler(async (req, res) => {
    res.json(await insightService.getInsights(req.dashboardProject));
  })
};
