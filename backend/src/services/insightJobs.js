import mongoose from 'mongoose';
import { InsightJob } from '../models/InsightJob.model';
import { InsightRun } from '../models/InsightRun.model';
import { Insight } from '../models/Insight.model';
import { Project } from '../models/Project.model';
import { redisConfig } from '../config/env';
import { assertInsightConfigured, runAgentLoop } from './llmClient';
import { randomToken } from './auth.service';
import { ApiError } from '../utils/ApiError';

export const cooldownMs = 5 * 60_000;
export const maxAttempts = 3;
const leaseMs = 100_000;
const retentionMs = 30 * 24 * 60 * 60_000;

function representation(job) {
  return job ? {
    id: String(job._id), status: job.status, error: job.error, attempts: job.attempts,
    createdAt: job.createdAt, finishedAt: job.finishedAt
  } : null;
}

export async function enqueueInsight(projectId, accountId) {
  if (process.env.INSIGHTS_ENABLED !== 'true') assertInsightConfigured();
  if (!redisConfig.queue) throw new ApiError(503, 'Insights queue is not configured');
  if (await InsightJob.countDocuments({ active: true }).limit(1000) >= 1000) {
    throw new ApiError(503, 'Insights queue is busy');
  }
  try {
    return representation(await mongoose.connection.transaction(async session => {
      const now = new Date();
      await InsightRun.updateOne({ projectId, nextRunAt: { $lte: now } }, {
        $set: { nextRunAt: new Date(now.getTime() + cooldownMs) }
      }, { upsert: true, session });
      const [job] = await InsightJob.create([{ projectId, accountId, dispatchAt: now }], { session });
      return job;
    }));
  } catch (error) {
    if (error.code !== 11000) throw error;
    const cooldown = await InsightRun.findOne({ projectId }).lean();
    const denied = new ApiError(429, 'Analysis already queued or on cooldown');
    denied.retryAfter = Math.max(1, Math.ceil(((cooldown?.nextRunAt ?? new Date()) - Date.now()) / 1000));
    throw denied;
  }
}

export async function insightJobStatus(projectId, id) {
  if (id && !mongoose.isObjectIdOrHexString(id)) throw new ApiError(404, 'Job not found');
  const filter = { projectId, ...(id ? { _id: id } : {}) };
  const job = await InsightJob.findOne(filter).sort({ createdAt: -1 }).lean();
  if (id && !job) throw new ApiError(404, 'Job not found');
  return representation(job);
}

function finished(status, error) {
  const now = new Date();
  return { status, error, active: false, finishedAt: now, expiresAt: new Date(now.getTime() + retentionMs) };
}

export async function recordExhaustedJob(id) {
  await InsightJob.updateOne(
    { _id: id, active: true, attempts: { $gte: maxAttempts },
      $or: [{ leaseUntil: null }, { leaseUntil: { $lte: new Date() } }] },
    { $set: finished('failed', 'Analysis could not finish after several attempts') }
  );
}

export async function runInsightJob(id, analyze = runAgentLoop) {
  const runToken = randomToken();
  const now = new Date();
  const job = await InsightJob.findOneAndUpdate({
    _id: id, active: true, attempts: { $lt: maxAttempts },
    $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }]
  }, {
    $set: { status: 'running', runToken, leaseUntil: new Date(now.getTime() + leaseMs) },
    $inc: { attempts: 1 }
  }, { new: true }).lean();
  if (!job) {
    await recordExhaustedJob(id);
    return;
  }
  const currentRun = { _id: id, runToken, active: true };
  const activeProject = { _id: job.projectId, ownerId: job.accountId, archivedAt: null };
  try {
    if (!(await Project.exists(activeProject))) {
      await InsightJob.updateOne(currentRun, { $set: finished('failed', 'Project is unavailable') });
      return;
    }
    const result = await analyze(job.projectId);
    await mongoose.connection.transaction(async session => {
      const owned = await Project.exists(activeProject).session(session);
      const changes = owned ? finished('completed') : finished('failed', 'Project is unavailable');
      const updated = await InsightJob.updateOne(currentRun, { $set: changes }, { session });
      if (!owned || !updated.modifiedCount) return;
      await Insight.updateOne({ jobId: job._id }, {
        $setOnInsert: { ...result, projectId: job.projectId }
      }, { upsert: true, session, runValidators: true });
    });
  } catch (error) {
    const retryable = !(error instanceof ApiError) || [503, 504].includes(error.statusCode);
    const message = error instanceof ApiError ? error.message : 'Analysis could not finish';
    if (retryable && job.attempts < maxAttempts) {
      await InsightJob.updateOne(currentRun, { $set: { status: 'queued', dispatchAt: new Date() }, $unset: { leaseUntil: 1, runToken: 1 } });
      throw new Error('Retryable analysis failure');
    }
    await InsightJob.updateOne(currentRun, { $set: finished('failed', message) });
  }
}
