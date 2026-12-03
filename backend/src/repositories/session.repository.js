import { escapeRegExp } from '../utils/escapeRegExp';
import { Session } from '../models/Session.model';
import { Event } from '../models/Event.model';
import { env } from '../config/env';
import { MAX_FUTURE_SKEW_MS } from '../config/eventTime';
import { ApiError } from '../utils/ApiError';
export function withActivityStatus(session, now = Date.now()) {
  return {
    ...session,
    isActive: Boolean(session.isActive && session.endTime >= new Date(now - env.sessionIdleTimeoutMin * 60_000) &&
      session.endTime <= new Date(now + MAX_FUTURE_SKEW_MS))
  };
}

export const sessionRepository = {
  async applyEvent(event, transaction) {
    const { sessionId, projectId, userId, timestamp, eventType, pageUrl, metadata } = event;
    const identity = { sessionId, projectId };
    const session = await Session.findOne(identity).session(transaction).lean();
    if (session && session.userId !== userId) {
      throw new ApiError(409, 'Session belongs to a different visitor');
    }
    const isPageView = eventType === 'page_view';
    const isNewest = !session?.endTime || timestamp >= session.endTime;
    const isEarliest = !session || timestamp < session.startTime;
    const startTime = isEarliest ? timestamp : session.startTime;
    const endTime = isNewest ? timestamp : session.endTime;
    const fields = { startTime, endTime };
    if (isEarliest) fields.entryPage = pageUrl;
    let exitPageAt = session?.exitPageAt;
    if (isPageView && session?.exitPage && !exitPageAt) {
      const previous = await Event.findOne({
        projectId, sessionId, eventType: 'page_view', eventId: { $ne: event.eventId }
      }).sort({ timestamp: -1, eventId: -1 }).select('timestamp pageUrl').session(transaction).lean();
      exitPageAt = previous?.timestamp ?? session.endTime;
      fields.exitPageAt = exitPageAt;
      if (previous) fields.exitPage = previous.pageUrl;
      // Legacy arrival-ordered projections can also have reversed time bounds.
      // Include the event just inserted in this transaction when recovering them.
      const first = await Event.findOne(identity).sort({ timestamp: 1, eventId: 1 })
        .select('timestamp pageUrl').session(transaction).lean();
      const last = await Event.findOne(identity).sort({ timestamp: -1, eventId: -1 })
        .select('timestamp').session(transaction).lean();
      if (first && first.timestamp <= fields.startTime) {
        fields.startTime = first.timestamp;
        fields.entryPage = first.pageUrl;
      }
      if (last && last.timestamp > fields.endTime) fields.endTime = last.timestamp;
    }
    if (isPageView && (!exitPageAt || timestamp >= exitPageAt)) {
      fields.exitPage = pageUrl;
      fields.exitPageAt = timestamp;
    }
    if (eventType === 'session_start' && (!session?.sessionStartAt || timestamp <= session.sessionStartAt)) {
      fields.sessionStartAt = timestamp;
      for (const key of ['referrer', 'utm', 'browser', 'os', 'device']) {
        if (metadata[key] !== undefined) fields[key] = metadata[key];
      }
    }
    fields.duration = Math.max(0, Math.round((fields.endTime - fields.startTime) / 1000));
    // Closing a session ID is terminal, even when its end notification arrives late.
    if (eventType === 'session_end') fields.isActive = false;
    await Session.updateOne(identity, {
      $setOnInsert: { userId },
      $set: fields,
      $inc: { eventsCount: 1, pageViews: Number(isPageView) }
    }, { upsert: true, session: transaction });
    return !session;
  },
  async list(projectId, page, limit, sort, filters) {
    const query = {
      projectId
    };
    if (filters.userId) query.userId = filters.userId;
    if (filters.search) {
      const search = escapeRegExp(filters.search);
      query.$or = [{
        sessionId: {
          $regex: search,
          $options: 'i'
        }
      }, {
        userId: {
          $regex: search,
          $options: 'i'
        }
      }, {
        entryPage: {
          $regex: search,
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
      items: items.map(item => withActivityStatus(item)),
      total
    };
  },
  async findById(projectId, sessionId) {
    const session = await Session.findOne({ projectId, sessionId }).lean();
    return session && withActivityStatus(session);
  },
  async countActiveSince(projectId, sinceMs) {
    const now = Date.now();
    return Session.countDocuments({
      projectId,
      isActive: true,
      endTime: { $gte: new Date(now - sinceMs), $lte: new Date(now + MAX_FUTURE_SKEW_MS) }
    });
  }
};
