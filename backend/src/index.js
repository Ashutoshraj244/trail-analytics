import http from 'http';
import { Server } from 'socket.io';
import { createApp } from './app';
import { connectDB } from './config/db';
import { env } from './config/env';
import { registerLiveVisitors } from './sockets/liveVisitors';
import { logger } from './utils/logger';
async function bootstrap() {
  await connectDB();
  const app = createApp();
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: env.clientOrigins,
      credentials: true
    }
  });
  registerLiveVisitors(io);
  server.listen(env.port, () => {
    logger.info(`Trail API listening on http://localhost:${env.port}`);
  });
}
bootstrap().catch(err => {
  logger.error('Failed to start server', err);
  process.exit(1);
});