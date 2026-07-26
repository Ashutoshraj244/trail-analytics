import { Session } from '../models/Session.model';
import { Event } from '../models/Event.model';
import { User } from '../models/User.model';
import { eventRepository } from '../repositories/event.repository';
function sinceDate(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}
export const analyticsService = {
  async overview(projectId, days) {
    const since = sinceDate(days);
    const [sessionAgg, pageViews, totalEvents, distinctUsers] = await Promise.all([Session.aggregate([{
      $match: {
        projectId,
        startTime: {
          $gte: since
        }
      }
    }, {
      $group: {
        _id: null,
        totalSessions: {
          $sum: 1
        },
        avgDuration: {
          $avg: '$duration'
        },
        bounced: {
          $sum: {
            $cond: [{
              $lte: ['$pageViews', 1]
            }, 1, 0]
          }
        }
      }
    }]), Event.countDocuments({
      projectId,
      eventType: 'page_view',
      timestamp: {
        $gte: since
      }
    }), Event.countDocuments({
      projectId,
      timestamp: {
        $gte: since
      }
    }), Session.distinct('userId', {
      projectId,
      startTime: {
        $gte: since
      }
    })]);
    const agg = sessionAgg[0] ?? {
      totalSessions: 0,
      avgDuration: 0,
      bounced: 0
    };
    const bounceRate = agg.totalSessions > 0 ? agg.bounced / agg.totalSessions : 0;
    return {
      totalUsers: distinctUsers.length,
      totalSessions: agg.totalSessions,
      totalPageViews: pageViews,
      totalEvents,
      avgSessionDuration: Math.round(agg.avgDuration || 0),
      bounceRate: Number((bounceRate * 100).toFixed(1)),
      rangeDays: days
    };
  },
  async dailySessions(projectId, days) {
    const since = sinceDate(days);
    return Session.aggregate([{
      $match: {
        projectId,
        startTime: {
          $gte: since
        }
      }
    }, {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: '$startTime'
          }
        },
        count: {
          $sum: 1
        }
      }
    }, {
      $sort: {
        _id: 1
      }
    }, {
      $project: {
        _id: 0,
        date: '$_id',
        count: 1
      }
    }]);
  },
  async dailyPageViews(projectId, days) {
    return eventRepository.dailySeries(projectId, 'page_view', sinceDate(days));
  },
  async eventDistribution(projectId, days) {
    return eventRepository.eventTypeDistribution(projectId, sinceDate(days));
  },
  async pages(projectId, days) {
    const since = sinceDate(days);
    const [stats, avgTimes] = await Promise.all([eventRepository.pageStats(projectId, since), eventRepository.avgTimeOnPage(projectId, since)]);
    const avgByPage = new Map(avgTimes.map(a => [a.pageUrl, a.avgSeconds]));
    return stats.map(s => ({
      ...s,
      avgTimeOnPageSeconds: Math.round(avgByPage.get(s.pageUrl) ?? 0)
    }));
  },
  async funnel(projectId, steps, days) {
    const counts = await eventRepository.funnelCounts(projectId, steps, sinceDate(days));
    const first = counts[0]?.sessions || 0;
    return counts.map((c, i) => ({
      step: c.step,
      sessions: c.sessions,
      conversionFromStart: first > 0 ? Number((c.sessions / first * 100).toFixed(1)) : 0,
      dropOffFromPrevious: i === 0 ? 0 : Number((100 - c.sessions / (counts[i - 1].sessions || 1) * 100).toFixed(1))
    }));
  },
  async retention(projectId) {
    const users = await User.find({
      projectId
    }, {
      userId: 1,
      firstSeen: 1
    }).lean();
    const sessions = await Session.find({
      projectId
    }, {
      userId: 1,
      startTime: 1
    }).lean();
    const offsetsByUser = new Map();
    const firstSeenByUser = new Map();
    for (const u of users) firstSeenByUser.set(u.userId, new Date(u.firstSeen).getTime());
    for (const s of sessions) {
      const first = firstSeenByUser.get(s.userId);
      if (first === undefined) continue;
      const dayOffset = Math.floor((new Date(s.startTime).getTime() - first) / 86_400_000);
      if (!offsetsByUser.has(s.userId)) offsetsByUser.set(s.userId, new Set());
      offsetsByUser.get(s.userId).add(dayOffset);
    }
    const now = Date.now();
    const milestone = targetDay => {
      const eligible = users.filter(u => now - new Date(u.firstSeen).getTime() >= targetDay * 86_400_000);
      const retained = eligible.filter(u => offsetsByUser.get(u.userId)?.has(targetDay));
      return {
        day: targetDay,
        eligibleUsers: eligible.length,
        retainedUsers: retained.length,
        retentionRate: eligible.length > 0 ? Number((retained.length / eligible.length * 100).toFixed(1)) : 0
      };
    };
    return [milestone(1), milestone(7), milestone(30)];
  }
};