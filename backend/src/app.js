import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import routes from './routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { apiRateLimiter } from './middleware/rateLimiter';
export function createApp() {
  const app = express();
  app.use(helmet());
  app.use(cors({
    origin: env.clientOrigins,
    credentials: true
  }));
  app.use(express.json({
    limit: '1mb'
  }));
  app.use(morgan(env.nodeEnv === 'development' ? 'dev' : 'combined'));
  app.use('/api', apiRateLimiter);
  app.use('/api', routes);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}