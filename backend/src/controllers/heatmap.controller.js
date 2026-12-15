import { asyncHandler } from '../utils/asyncHandler';
import { heatmapService } from '../services/heatmap.service';
import { cacheAnalytics } from '../services/analyticsCache';

export const getHeatmap = asyncHandler(async (req, res) => {
  const { page } = req.query;
  const projectId = req.dashboardProject;
  res.json(await cacheAnalytics(projectId, 'heatmap', [req.analyticsVersion ?? 1, page], async () => ({
    success: true, ...await heatmapService.clicksForPage(projectId, page)
  })));
});
