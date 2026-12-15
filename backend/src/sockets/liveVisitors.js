import { env } from '../config/env';
import { sessionRepository } from '../repositories/session.repository';
import { ownedProject } from '../middleware/accountAccess';
import { authenticateSession } from '../services/auth.service';
import { logger } from '../utils/logger';
import { setIO } from './io';

async function authorizeSocket(socket) {
  if (!env.clientOrigins.includes(socket.handshake.headers.origin)) return null;
  const auth = await authenticateSession(socket.handshake.headers.cookie);
  if (!auth) return null;
  const project = await ownedProject(auth.account.id, socket.handshake.auth?.projectId);
  return project?._id;
}

export function registerLiveVisitors(io, access, intervalMs = 5000) {
  setIO(io);
  const authorize = access ? socket => access.authenticate(socket.handshake.auth?.token) : authorizeSocket;
  io.use(async (socket, next) => {
    try {
      const projectId = await authorize(socket);
      if (!projectId) return next(new Error('Project access required'));
      socket.data.projectId = projectId;
      next();
    } catch { next(new Error('Project access unavailable')); }
  });
  io.on('connection', socket => {
    socket.join(`project:${socket.data.projectId}`);
  });

  let stopped = false;
  let timer = setTimeout(poll, intervalMs);
  async function poll() {
    if (!access && io.sockets.sockets) {
      for (const socket of io.sockets.sockets.values()) {
        try {
          if (await authorize(socket) !== socket.data.projectId) socket.disconnect(true);
        } catch { socket.disconnect(true); }
      }
    }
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
