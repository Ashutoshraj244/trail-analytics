import { asyncHandler } from '../utils/asyncHandler';
import { sessionService } from '../services/session.service';
export const listSessions = asyncHandler(async (req, res) => {
  const {
    projectId,
    page,
    limit,
    sort,
    search,
    device,
    browser
  } = req.query;
  const result = await sessionService.list(projectId, Number(page) || 1, Number(limit) || 20, sort || '-startTime', {
    search,
    device,
    browser
  });
  res.json({
    success: true,
    ...result
  });
});
export const getSession = asyncHandler(async (req, res) => {
  const result = await sessionService.getDetail(req.dashboardProject, req.params.id);
  res.json({
    success: true,
    ...result
  });
});