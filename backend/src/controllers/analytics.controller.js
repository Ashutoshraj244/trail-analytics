import { asyncHandler } from '../utils/asyncHandler';
import { analyticsService } from '../services/analytics.service';
export const getOverview = asyncHandler(async (req, res) => {
  const {
    projectId,
    days
  } = req.query;
  const [overview, dailySessions, dailyPageViews, eventDistribution] = await Promise.all([analyticsService.overview(projectId, days), analyticsService.dailySessions(projectId, days), analyticsService.dailyPageViews(projectId, days), analyticsService.eventDistribution(projectId, days)]);
  res.json({
    success: true,
    overview,
    dailySessions,
    dailyPageViews,
    eventDistribution
  });
});
export const getPageAnalytics = asyncHandler(async (req, res) => {
  const {
    projectId,
    days
  } = req.query;
  const pages = await analyticsService.pages(projectId, days);
  res.json({
    success: true,
    pages
  });
});
export const getEventDistribution = asyncHandler(async (req, res) => {
  const {
    projectId,
    days
  } = req.query;
  const events = await analyticsService.eventDistribution(projectId, days);
  res.json({
    success: true,
    events
  });
});
export const getFunnel = asyncHandler(async (req, res) => {
  const { projectId, steps, days } = req.query;
  const funnel = await analyticsService.funnel(projectId, steps, days);
  res.json({
    success: true,
    funnel
  });
});
export const getRetention = asyncHandler(async (req, res) => {
  const {
    projectId
  } = req.query;
  const retention = await analyticsService.retention(projectId);
  res.json({
    success: true,
    retention
  });
});