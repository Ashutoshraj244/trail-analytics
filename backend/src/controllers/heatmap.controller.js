import { asyncHandler } from '../utils/asyncHandler';
import { heatmapService } from '../services/heatmap.service';
export const getHeatmap = asyncHandler(async (req, res) => {
  const {
    projectId,
    page
  } = req.query;
  const result = await heatmapService.clicksForPage(projectId, page);
  res.json({
    success: true,
    ...result
  });
});