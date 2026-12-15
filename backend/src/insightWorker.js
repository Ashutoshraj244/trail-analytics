import mongoose from 'mongoose';
import { connectDB } from './config/db';
import { closeRedis } from './config/redis';
import { startInsightWorker } from './services/insightWorker';
import { assertInsightConfigured } from './services/llmClient';
import { logger } from './utils/logger';

async function main() {
  assertInsightConfigured();
  await connectDB();
  const worker = startInsightWorker();
  let stopping = false;
  async function shutdown() {
    if (stopping) return;
    stopping = true;
    try { await worker.close(); } finally {
      closeRedis();
      await mongoose.disconnect();
    }
  }
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
    shutdown().catch(error => {
      logger.error('Insights worker shutdown failed', { name: error.name });
      process.exitCode = 1;
    });
  });
}

main().catch(error => {
  logger.error('Insights worker could not start', { name: error.name, message: error.message });
  closeRedis();
  void mongoose.disconnect();
  process.exitCode = 1;
});
