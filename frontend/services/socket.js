import { io } from 'socket.io-client';
import { getDashboardToken } from './dashboardAccess';

export function connectLiveSocket(projectId) {
  const url = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:4000';
  return io(url, {
    auth: { token: getDashboardToken(projectId) },
    transports: ['websocket', 'polling']
  });
}
