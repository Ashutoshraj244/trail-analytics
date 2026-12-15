import { io } from 'socket.io-client';

export function connectLiveSocket(projectId) {
  const url = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:4000';
  return io(url, { auth: { projectId }, withCredentials: true, transports: ['websocket', 'polling'] });
}
