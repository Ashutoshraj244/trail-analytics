import { Event } from '../models/Event.model';
export const eventRepository = {
  async insertMany(events) {
    // ordered:false so one duplicate eventId (e.g. a retried beacon) doesn't
    // sink the rest of the batch.
    return Event.insertMany(events, {
      ordered: false
    }).catch(err => {
      if (err?.writeErrors) return err.insertedDocs ?? [];
      throw err;
    });
  },
  async timelineForSession(sessionId) {
    return Event.find({
      sessionId
    }).sort({
      timestamp: 1
    }).lean();
  },
  async heatmapClicks(projectId, pageUrl) {
    return Event.find({
      projectId,
      pageUrl,
      eventType: 'click'
    }, {
      'metadata.x': 1,
      'metadata.y': 1,
      'metadata.viewportWidth': 1,
      'metadata.viewportHeight': 1,
      _id: 0
    }).lean();
  },
  async eventTypeDistribution(projectId, since) {
    return Event.aggregate([{
      $match: {
        projectId,
        timestamp: {
          $gte: since
        }
      }
    }, {
      $group: {
        _id: '$eventType',
        count: {
          $sum: 1
        }
      }
    }, {
      $sort: {
        count: -1
      }
    }, {
      $project: {
        _id: 0,
        eventType: '$_id',
        count: 1
      }
    }]);
  },
  async dailySeries(projectId, eventType, since) {
    return Event.aggregate([{
      $match: {
        projectId,
        eventType,
        timestamp: {
          $gte: since
        }
      }
    }, {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: '$timestamp'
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
  async pageStats(projectId, since) {
    return Event.aggregate([{
      $match: {
        projectId,
        timestamp: {
          $gte: since
        }
      }
    }, {
      $group: {
        _id: '$pageUrl',
        views: {
          $sum: {
            $cond: [{
              $eq: ['$eventType', 'page_view']
            }, 1, 0]
          }
        },
        clicks: {
          $sum: {
            $cond: [{
              $eq: ['$eventType', 'click']
            }, 1, 0]
          }
        },
        uniqueVisitors: {
          $addToSet: '$userId'
        }
      }
    }, {
      $project: {
        _id: 0,
        pageUrl: '$_id',
        views: 1,
        clicks: 1,
        uniqueVisitors: {
          $size: '$uniqueVisitors'
        }
      }
    }, {
      $sort: {
        views: -1
      }
    }]);
  },
  async avgTimeOnPage(projectId, since) {
    return Event.aggregate([{
      $match: {
        projectId,
        eventType: 'page_leave',
        timestamp: {
          $gte: since
        },
        'metadata.timeOnPageSeconds': {
          $exists: true
        }
      }
    }, {
      $group: {
        _id: '$pageUrl',
        avgSeconds: {
          $avg: '$metadata.timeOnPageSeconds'
        }
      }
    }, {
      $project: {
        _id: 0,
        pageUrl: '$_id',
        avgSeconds: 1
      }
    }]);
  },
  async funnelCounts(projectId, steps, since) {
    // For each step, count distinct sessions that hit a page_view on that URL,
    // restricted to sessions that already cleared the previous step.
    const results = [];
    let allowedSessions = null;
    for (const step of steps) {
      const match = {
        projectId,
        eventType: 'page_view',
        pageUrl: step,
        timestamp: {
          $gte: since
        }
      };
      if (allowedSessions) match.sessionId = {
        $in: allowedSessions
      };
      const sessionIds = await Event.distinct('sessionId', match);
      results.push({
        step,
        sessions: sessionIds.length
      });
      allowedSessions = sessionIds;
    }
    return results;
  }
};