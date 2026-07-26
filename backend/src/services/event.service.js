import { eventRepository } from '../repositories/event.repository';
import { sessionRepository } from '../repositories/session.repository';
import { userRepository } from '../repositories/user.repository';
import { getIO } from '../sockets/io';
import { broadcastNewEvent } from '../sockets/liveVisitors';
function toArray(input) {
  return Array.isArray(input) ? input : [input];
}
export const eventService = {
  async ingest(input) {
    const events = toArray(input);
    const docs = [];
    for (const evt of events) {
      const timestamp = new Date(evt.timestamp);
      const meta = evt.metadata ?? {};
      docs.push({
        eventId: evt.eventId,
        projectId: evt.projectId,
        sessionId: evt.sessionId,
        userId: evt.userId,
        eventType: evt.eventType,
        pageUrl: evt.pageUrl,
        timestamp,
        metadata: meta
      });

      // Touch the user first so we know if they're new or returning.
      const existingUser = await userRepository.findOne(evt.userId, evt.projectId);
      await userRepository.touchUser(evt.userId, evt.projectId, timestamp, {
        browser: meta.browser,
        os: meta.os,
        device: meta.device,
        screenSize: meta.screenSize,
        language: meta.language,
        timezone: meta.timezone
      });
      if (evt.eventType === 'session_start') {
        await userRepository.incrementSessionCount(evt.userId, evt.projectId);
        if (existingUser) {
          await userRepository.markReturning(evt.userId, evt.projectId);
        }
      }
      const isPageView = evt.eventType === 'page_view';
      await sessionRepository.upsertOnEvent(evt.sessionId, evt.projectId, evt.userId, timestamp, isPageView, evt.pageUrl, evt.eventType === 'session_start' ? {
        pageUrl: evt.pageUrl,
        referrer: meta.referrer,
        utm: meta.utm,
        browser: meta.browser,
        os: meta.os,
        device: meta.device
      } : undefined);
      if (evt.eventType === 'session_end') {
        await sessionRepository.closeSession(evt.sessionId, timestamp);
      }
      const io = getIO();
      if (io) {
        broadcastNewEvent(io, {
          projectId: evt.projectId,
          sessionId: evt.sessionId,
          eventType: evt.eventType,
          pageUrl: evt.pageUrl,
          timestamp: timestamp.toISOString()
        });
      }
    }
    await eventRepository.insertMany(docs);
    return {
      accepted: docs.length
    };
  }
};