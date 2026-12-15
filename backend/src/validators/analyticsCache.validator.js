import { z } from 'zod';

const count = z.number().int().nonnegative();
const percent = z.number().min(0).max(100);
const series = z.array(z.object({ date: z.iso.date(), count }));
const distribution = z.array(z.object({ eventType: z.string(), count }));
const response = z.object({ success: z.literal(true) });

export const cachedResponses = {
  overview: response.extend({
    overview: z.object({
      totalUsers: count, totalSessions: count, totalPageViews: count, totalEvents: count,
      avgSessionDuration: z.number(), bounceRate: percent, rangeDays: count
    }),
    dailySessions: series, dailyPageViews: series, eventDistribution: distribution
  }),
  pages: response.extend({ pages: z.array(z.object({
    pageUrl: z.string(), views: count, clicks: count, uniqueVisitors: count, avgTimeOnPageSeconds: z.number()
  })) }),
  events: response.extend({ events: distribution }),
  funnel: response.extend({ funnel: z.array(z.object({
    step: z.string(), sessions: count, conversionFromStart: percent, dropOffFromPrevious: percent
  })) }),
  retention: response.extend({ retention: z.array(z.object({
    day: count, eligibleUsers: count, retainedUsers: count, retentionRate: percent
  })) }),
  heatmap: response.extend({
    pageUrl: z.string(), totalClicks: count,
    points: z.array(z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), clicks: count }))
  })
};
