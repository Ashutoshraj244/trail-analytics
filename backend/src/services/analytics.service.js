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
  async pages(projectId, days, options, limit) {
    const stats = await eventRepository.pageStats(projectId, sinceDate(days), options, limit);
    return stats.map(({ avgSeconds, ...row }) => ({
      ...row, avgTimeOnPageSeconds: Math.round(avgSeconds ?? 0)
    }));
  },
  async funnel(projectId, steps, days, options) {
    const counts = await eventRepository.funnelCounts(projectId, steps, sinceDate(days), options);
    const first = counts[0]?.sessions || 0;
    return counts.map((c, i) => ({
      step: c.step,
      sessions: c.sessions,
      conversionFromStart: first > 0 ? Number((c.sessions / first * 100).toFixed(1)) : 0,
      dropOffFromPrevious: i === 0 || counts[i - 1].sessions === 0
        ? 0 : Number((100 - c.sessions / counts[i - 1].sessions * 100).toFixed(1))
    }));
  },
  async retention(projectId, options) {
    const days = [1, 7, 30];
    const dayMs = 86_400_000;
    // Each eligible visitor contributes at most one return per milestone.
    const rows = await User.collection.aggregate([
      { $match: { projectId } },
      { $project: { userId: 1, firstSeen: 1, day: { $literal: days } } },
      { $unwind: '$day' },
      { $set: { start: { $add: ['$firstSeen', { $multiply: ['$day', dayMs] }] } } },
      { $match: { $expr: { $lte: ['$start', '$$NOW'] } } },
      { $lookup: {
        from: Session.collection.name,
        let: { visitor: '$userId', start: '$start', end: { $add: ['$start', dayMs] } },
        pipeline: [
          { $match: { projectId, $expr: { $and: [
            { $eq: ['$userId', '$$visitor'] }, { $gte: ['$startTime', '$$start'] }, { $lt: ['$startTime', '$$end'] }
          ] } } },
          { $limit: 1 }, { $project: { _id: 1 } }
        ],
        as: 'returns'
      } },
      { $group: { _id: '$day', eligibleUsers: { $sum: 1 }, retainedUsers: { $sum: { $size: '$returns' } } } }
    ], options).toArray();
    return days.map(day => {
      const { eligibleUsers = 0, retainedUsers = 0 } = rows.find(row => row._id === day) ?? {};
      return { day, eligibleUsers, retainedUsers,
        retentionRate: eligibleUsers ? Number((retainedUsers / eligibleUsers * 100).toFixed(1)) : 0 };
    });
  }
};
