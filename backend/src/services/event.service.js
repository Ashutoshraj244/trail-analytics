import mongoose from 'mongoose';
import { eventRepository } from '../repositories/event.repository';
import { sessionRepository } from '../repositories/session.repository';
import { userRepository } from '../repositories/user.repository';
import { getIO } from '../sockets/io';
import { broadcastNewEvent } from '../sockets/liveVisitors';

export const eventService = {
  async ingest(input) {
    const events = (Array.isArray(input) ? input : [input]).map(event => ({
      ...event,
      timestamp: new Date(event.timestamp),
      metadata: event.metadata ?? {}
    }));

    // Concurrent first inserts can surface an E11000 instead of a transient
    // transaction error. Start a fresh transaction so it sees the winning write.
    let inserted;
    for (let attempt = 1; ; attempt += 1) {
      try {
        inserted = await mongoose.connection.transaction(async transaction => {
          const committedEvents = [];
          for (const event of events) {
            if (!(await eventRepository.insertIfNew(event, transaction))) continue;
            const created = await sessionRepository.applyEvent(event, transaction);
            await userRepository.applyEvent(event, created, transaction);
            committedEvents.push(event);
          }
          return committedEvents;
        });
        break;
      } catch (error) {
        if (error.code !== 11000 || attempt === 3) throw error;
      }
    }

    const io = getIO();
    if (io) {
      for (const { projectId, sessionId, eventType, pageUrl, timestamp } of inserted) {
        broadcastNewEvent(io, { projectId, sessionId, eventType, pageUrl, timestamp: timestamp.toISOString() });
      }
    }
    return { accepted: inserted.length, duplicates: events.length - inserted.length };
  }
};
