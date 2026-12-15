import { Queue, Worker } from 'bullmq';
import { redisConfig } from '../config/env';
import { redisConnection } from '../config/redis';
import { InsightJob } from '../models/InsightJob.model';
import { maxAttempts, recordExhaustedJob, runInsightJob } from './insightJobs';
import { logger } from '../utils/logger';

export function startInsightWorker({ analyze } = {}) {
  if (!redisConfig.queue) throw new Error('Configure queue Redis before starting the Insights worker');
  const producer = redisConnection('queue');
  const workerConnection = redisConnection('worker');
  const prefix = redisConfig.prefix + ':jobs';
  const name = 'insights';
  const queue = new Queue(name, { connection: producer, prefix });
  const worker = new Worker(name, job => runInsightJob(job.id, analyze), {
    connection: workerConnection, prefix, concurrency: 2, lockDuration: 100_000,
    limiter: { max: 4, duration: 60_000 }, maxStalledCount: 2
  });
  const report = error => logger.warn('Insights worker operation failed', { name: error.name, code: error.code });
  worker.on('error', report);
  queue.on('error', report);

  let stopping = false;
  let configured = false;
  const reconnected = () => { configured = false; };
  producer.on('ready', reconnected);
  let schedule;
  async function reconcile() {
    if (!stopping && producer.status === 'ready') {
      try {
        if (!configured) {
          await queue.setGlobalConcurrency(2);
          configured = true;
        }
        for (let i = 0; i < 25 && !stopping; i++) {
          const now = new Date();
          const pending = await InsightJob.findOneAndUpdate({
            active: true, dispatchAt: { $lte: now },
            $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }]
          }, { $set: { dispatchAt: new Date(now.getTime() + 30_000) } }, { sort: { dispatchAt: 1 } }).lean();
          if (!pending) break;
          const id = String(pending._id);
          if (pending.attempts >= maxAttempts) {
            await recordExhaustedJob(id);
            continue;
          }
          const existing = await queue.getJob(id);
          if (existing && ['failed', 'completed'].includes(await existing.getState())) await existing.remove();
          await queue.add('analyze', {}, {
            jobId: id, attempts: maxAttempts, backoff: { type: 'exponential', delay: 5000 },
            removeOnComplete: { count: 1000 }, removeOnFail: { count: 1000 }
          });
        }
      } catch (error) { report(error); }
    }
    if (!stopping) schedule = setTimeout(reconcile, 3000);
  }
  void reconcile();
  logger.info('Insights worker started');

  return {
    async close() {
      stopping = true;
      clearTimeout(schedule);
      producer.off('ready', reconnected);
      await worker.close();
      await queue.close();
    }
  };
}
