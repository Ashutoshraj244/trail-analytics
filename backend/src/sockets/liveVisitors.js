import { env } from '../config/env';
import { sessionRepository } from '../repositories/session.repository';
import { setIO } from './io';
export function registerLiveVisitors(io) {
  setIO(io);
  io.on('connection', socket => {
    socket.on('subscribe', projectId => {
      socket.join(`project:${projectId}`);
    });
    socket.on('unsubscribe', projectId => {
      socket.leave(`project:${projectId}`);
    });
  });

  // Periodically recompute the active-visitor count per project so a tab left
  // open shows visitors dropping off even with no new events coming in.
  setInterval(async () => {
    const rooms = io.sockets.adapter.rooms;
    for (const room of rooms.keys()) {
      if (!room.startsWith('project:')) continue;
      const projectId = room.replace('project:', '');
      const active = await sessionRepository.activeSince(projectId, env.liveVisitorWindowSec * 1000);
      io.to(room).emit('live:count', {
        projectId,
        count: active.length
      });
    }
  }, 5000);
}
export function broadcastNewEvent(io, payload) {
  io.to(`project:${payload.projectId}`).emit('event:new', payload);
}