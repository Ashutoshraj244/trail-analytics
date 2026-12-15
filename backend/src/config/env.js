import dotenv from 'dotenv';
dotenv.config();
function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}
export const env = {
  port: Number(process.env.PORT ?? 4000),
  dashboardDemoToken: process.env.DASHBOARD_DEMO_TOKEN || null,
  dashboardProjectTokens: process.env.DASHBOARD_PROJECT_TOKENS ?? '{}',
  nodeEnv: process.env.NODE_ENV ?? 'development',
  mongoUri: required('MONGO_URI', 'mongodb://127.0.0.1:27017/trail-analytics'),
  clientOrigins: (process.env.CLIENT_ORIGIN ?? 'http://localhost:3000').split(',').map(origin => origin.trim()),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS ?? 60_000),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX ?? 300),
  sessionIdleTimeoutMin: Number(process.env.SESSION_IDLE_TIMEOUT_MIN ?? 30),
  liveVisitorWindowSec: Number(process.env.LIVE_VISITOR_WINDOW_SEC ?? 60)
};