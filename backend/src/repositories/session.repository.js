import { Session } from '../models/Session.model';
export const sessionRepository = {
  async upsertOnEvent(sessionId, projectId, userId, timestamp, isPageView, pageUrl, startInfo) {
    const update = {
      $setOnInsert: {
        userId,
        startTime: timestamp,
        entryPage: startInfo?.pageUrl ?? pageUrl,
        referrer: startInfo?.referrer,
        utm: startInfo?.utm,
        browser: startInfo?.browser,
        os: startInfo?.os,
        device: startInfo?.device,
        isActive: true
      },
      $set: {
        endTime: timestamp
      },
      $inc: {
        eventsCount: 1,
        ...(isPageView ? {
          pageViews: 1
        } : {})
      }
    };
    if (isPageView) {
      update.$set.exitPage = pageUrl;
    }
    const session = await Session.findOneAndUpdate({
      sessionId,
      projectId
    }, update, {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true
    });

    // duration in whole seconds between first and most recent event
    const duration = Math.max(0, Math.round((session.endTime.getTime() - session.startTime.getTime()) / 1000));
    if (duration !== session.duration) {
      session.duration = duration;
      await session.save();
    }
    return session;
  },
  async closeSession(sessionId, timestamp) {
    return Session.findOneAndUpdate({
      sessionId
    }, {
      $set: {
        isActive: false,
        endTime: timestamp
      }
    }, {
      new: true
    });
  },
  async closeIdleSessions(projectId, idleSinceMs) {
    const cutoff = new Date(Date.now() - idleSinceMs);
    return Session.updateMany({
      projectId,
      isActive: true,
      endTime: {
        $lt: cutoff
      }
    }, {
      $set: {
        isActive: false
      }
    });
  },
  async list(projectId, page, limit, sort, filters) {
    const query = {
      projectId
    };
    if (filters.search) {
      query.$or = [{
        sessionId: {
          $regex: filters.search,
          $options: 'i'
        }
      }, {
        userId: {
          $regex: filters.search,
          $options: 'i'
        }
      }, {
        entryPage: {
          $regex: filters.search,
          $options: 'i'
        }
      }];
    }
    if (filters.device) query.device = filters.device;
    if (filters.browser) query.browser = filters.browser;
    const sortField = sort.startsWith('-') ? sort.slice(1) : sort;
    const sortDir = sort.startsWith('-') ? -1 : 1;
    const [items, total] = await Promise.all([Session.find(query).sort({
      [sortField]: sortDir
    }).skip((page - 1) * limit).limit(limit).lean(), Session.countDocuments(query)]);
    return {
      items,
      total
    };
  },
  async findById(sessionId) {
    return Session.findOne({
      sessionId
    }).lean();
  },
  async activeSince(projectId, sinceMs) {
    const cutoff = new Date(Date.now() - sinceMs);
    return Session.find({
      projectId,
      isActive: true,
      endTime: {
        $gte: cutoff
      }
    }).sort({
      endTime: -1
    }).lean();
  }
};