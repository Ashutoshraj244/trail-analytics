import { asyncHandler } from '../utils/asyncHandler';
import { analyticsService } from '../services/analytics.service';
import { ApiError } from '../utils/ApiError';
export const getOverview = asyncHandler(async (req, res) => {
  const {
    projectId,
    days
  } = req.query;
  const [overview, dailySessions, dailyPageViews, eventDistribution] = await Promise.all([analyticsService.overview(projectId, Number(days) || 7), analyticsService.dailySessions(projectId, Number(days) || 7), analyticsService.dailyPageViews(projectId, Number(days) || 7), analyticsService.eventDistribution(projectId, Number(days) || 7)]);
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
  const pages = await analyticsService.pages(projectId, Number(days) || 7);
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
  const events = await analyticsService.eventDistribution(projectId, Number(days) || 7);
  res.json({
    success: true,
    events
  });
});
export const getFunnel = asyncHandler(async (req, res) => {
  const {
    projectId,
    days
  } = req.query;
  const stepsRaw = req.query.steps;
  if (!stepsRaw || typeof stepsRaw !== 'string') {
    throw new ApiError(400, 'Provide ?steps=/a,/b,/c (comma separated page URLs, in order)');
  }
  const steps = stepsRaw.split(',').map(s => s.trim()).filter(Boolean);
  const funnel = await analyticsService.funnel(projectId, steps, Number(days) || 30);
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