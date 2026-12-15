import { asyncHandler } from '../utils/asyncHandler';
import { analyticsService } from '../services/analytics.service';
import { cacheAnalytics } from '../services/analyticsCache';

function analytics(type, parameters, calculate) {
  return asyncHandler(async (req, res) => {
    const projectId = req.dashboardProject;
    const result = await cacheAnalytics(projectId, type, [req.analyticsVersion ?? 1, ...parameters(req.query)],
      async () => ({ success: true, ...await calculate(projectId, req.query) }));
    res.json(result);
  });
}

export const getOverview = analytics('overview', ({ days }) => [days], async (projectId, { days }) => {
  const [overview, dailySessions, dailyPageViews, eventDistribution] = await Promise.all([
    analyticsService.overview(projectId, days),
    analyticsService.dailySessions(projectId, days),
    analyticsService.dailyPageViews(projectId, days),
    analyticsService.eventDistribution(projectId, days)
  ]);
  return { overview, dailySessions, dailyPageViews, eventDistribution };
});
export const getPageAnalytics = analytics('pages', ({ days }) => [days], async (projectId, { days }) => ({
  pages: await analyticsService.pages(projectId, days)
}));
export const getEventDistribution = analytics('events', ({ days }) => [days], async (projectId, { days }) => ({
  events: await analyticsService.eventDistribution(projectId, days)
}));
export const getFunnel = analytics('funnel', ({ days, steps }) => [days, steps], async (projectId, { days, steps }) => ({
  funnel: await analyticsService.funnel(projectId, steps, days)
}));
export const getRetention = analytics('retention', () => [], async projectId => ({
  retention: await analyticsService.retention(projectId)
}));
