import { env } from '../config/env';
import { sessionRepository } from '../repositories/session.repository';
import { dashboardAccess } from '../middleware/dashboardAccess';
import { logger } from '../utils/logger';
import { setIO } from './io';

export function registerLiveVisitors(io, access = dashboardAccess, intervalMs = 5000) {
  setIO(io);
  io.use((socket, next) => {
    const projectId = access.authenticate(socket.handshake.auth?.token);
    if (!projectId) return next(new Error('Dashboard token required'));
    socket.data.projectId = projectId;
    next();
  });
  io.on('connection', socket => {
    socket.join(`project:${socket.data.projectId}`);
  });

  let stopped = false;
  let timer = setTimeout(poll, intervalMs);
  async function poll() {
    const rooms = io.sockets.adapter.rooms;
    const projectRooms = [...rooms.keys()].filter(room => room.startsWith('project:'));
    const windowMs = Math.min(env.liveVisitorWindowSec * 1000, env.sessionIdleTimeoutMin * 60_000);
    for (const room of projectRooms) {
      if (stopped) return;
      const projectId = room.slice('project:'.length);
      try {
        const count = await sessionRepository.countActiveSince(projectId, windowMs);
        if (!stopped) io.to(room).emit('live:count', { projectId, count });
      } catch (error) {
        logger.warn('Could not refresh live session count', { name: error.name, code: error.code });
      }
    }
    if (!stopped) timer = setTimeout(poll, intervalMs);
  }
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

export function broadcastNewEvent(io, payload) {
  io.to(`project:${payload.projectId}`).emit('event:new', payload);
}
