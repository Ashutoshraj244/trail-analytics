import { Event } from '../models/Event.model';
export const eventRepository = {
  async insertIfNew(event, transaction) {
    const now = new Date();
    const result = await Event.updateOne({
      projectId: event.projectId,
      eventId: event.eventId
    }, {
      $setOnInsert: { ...event, createdAt: now, updatedAt: now }
    }, { upsert: true, timestamps: false, session: transaction });
    return result.upsertedCount === 1;
  },
  async timelineForSession(projectId, sessionId) {
    return Event.find({
      projectId,
      sessionId
    }).sort({
      timestamp: 1, eventId: 1
    }).lean();
  },
  heatmapClicks(projectId, pageUrl, options) {
    return Event.collection.find({ projectId, pageUrl, eventType: 'click' }, {
      ...options,
      projection: {
        'metadata.x': 1, 'metadata.y': 1, 'metadata.viewportWidth': 1,
        'metadata.viewportHeight': 1, 'metadata.coordinateSpace': 1, _id: 0
      }
    });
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
  async pageStats(projectId, since, options, limit) {
    const pipeline = [
      { $match: { projectId, timestamp: { $gte: since } } },
      { $group: {
        _id: '$pageUrl',
        views: { $sum: { $cond: [{ $eq: ['$eventType', 'page_view'] }, 1, 0] } },
        clicks: { $sum: { $cond: [{ $eq: ['$eventType', 'click'] }, 1, 0] } },
        visitors: { $addToSet: '$userId' },
        avgSeconds: { $avg: { $cond: [{ $eq: ['$eventType', 'page_leave'] }, '$metadata.timeOnPageSeconds', null] } }
      } },
      { $sort: { views: -1, _id: 1 } }
    ];
    if (limit) pipeline.push({ $limit: limit });
    pipeline.push({ $project: { _id: 0, pageUrl: '$_id', views: 1, clicks: 1,
      uniqueVisitors: { $size: '$visitors' }, avgSeconds: 1 } });
    return Event.collection.aggregate(pipeline, { ...options, allowDiskUse: true }).toArray();
  },
  async funnelCounts(projectId, steps, since, options) {
    const results = steps.map(step => ({ step, sessions: 0 }));
    const events = Event.collection.aggregate([
      { $match: { projectId, eventType: 'page_view', pageUrl: { $in: steps }, timestamp: { $gte: since } } },
      { $sort: { sessionId: 1, timestamp: 1, eventId: 1 } },
      { $project: { _id: 0, sessionId: 1, pageUrl: 1 } }
    ], { ...options, allowDiskUse: true });
    let currentSession;
    let nextStep = 0;
    for await (const event of events) {
      if (event.sessionId !== currentSession) {
        currentSession = event.sessionId;
        nextStep = 0;
      }
      if (nextStep < steps.length && event.pageUrl === steps[nextStep]) {
        results[nextStep].sessions++;
        nextStep++;
      }
    }
    return results;
  }
};
