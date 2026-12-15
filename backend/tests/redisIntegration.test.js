import { once } from 'node:events';
import { performance } from 'node:perf_hooks';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { redisConfig } from '../src/config/env';
import { closeRedis, redisConnection } from '../src/config/redis';
import { createApp } from '../src/app';
import { cacheAnalytics } from '../src/services/analyticsCache';
import { runInsightJob } from '../src/services/insightJobs';
import { startInsightWorker } from '../src/services/insightWorker';
import { InsightJob } from '../src/models/InsightJob.model';
import { Insight } from '../src/models/Insight.model';
import { Project } from '../src/models/Project.model';
import { Account } from '../src/models/Account.model';
import { AuthSession } from '../src/models/AuthSession.model';
import { hashToken, randomToken } from '../src/services/auth.service';
import { analyticsService } from '../src/services/analytics.service';

const redisUrl = process.env.TRAIL_TEST_REDIS_URL;
(redisUrl ? describe : describe.skip)('real Redis and MongoDB integration', () => {
  let mongo;
  const original = { ...redisConfig };
  const oldKey = process.env.GEMINI_API_KEY;
  const accountId = new mongoose.Types.ObjectId();

  beforeAll(async () => {
    Object.assign(redisConfig, {
      cache: redisUrl, rate: redisUrl, queue: redisUrl, prefix: 'trail-test-' + randomBytes(6).toString('hex')
    });
    process.env.GEMINI_API_KEY = 'fixture-only-not-used';
    for (const role of ['cache', 'rate', 'queue']) {
      const client = redisConnection(role);
      if (client.status !== 'ready') await once(client, 'ready', { signal: AbortSignal.timeout(5000) });
    }
    mongo = await MongoMemoryReplSet.create();
    await mongoose.connect(mongo.getUri());
    await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  });
  afterAll(async () => {
    closeRedis();
    Object.assign(redisConfig, original);
    if (oldKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = oldKey;
    await mongoose.disconnect();
    await mongo?.stop();
  });

  test('shares the fixed window across distinct Express applications', async () => {
    const rateLimits = { windowMs: 30_000, max: 2 };
    const first = createApp({ rateLimits });
    const second = createApp({ rateLimits });
    await request(first).get('/api/health').expect(200);
    await request(second).get('/api/health').expect(200);
    await request(first).get('/api/health').expect(429);
  });

  test('counts login attempts against the normalized email', async () => {
    const email = 'student@example.com';
    const api = request(createApp());
    for (const input of [email, email.toUpperCase().padEnd(255)]) {
      await api.post('/api/auth/login').set('Origin', 'http://localhost:3000')
        .send({ email: input, password: '' }).expect(401);
    }
    const key = redisConfig.prefix + ':rate:login-account:' + hashToken(email);
    expect(await redisConnection('rate').get(key)).toBe('2');
  });

  test('replaces a malformed cached response with the fresh calculation', async () => {
    const params = [1, 7];
    const key = redisConfig.prefix + ':v1:analytics:{' + hashToken('repair') + '}:pages:' + hashToken(JSON.stringify(params));
    await redisConnection('cache').set(key, JSON.stringify({ version: 1, result: { success: true, pages: [{}] } }));
    const result = { success: true, pages: [] };
    const calculate = jest.fn(async () => result);
    expect(await cacheAnalytics('repair', 'pages', params, calculate)).toEqual(result);
    expect(await cacheAnalytics('repair', 'pages', params, calculate)).toEqual(result);
    expect(calculate).toHaveBeenCalledTimes(1);
  });

  test('avoids MongoDB aggregations for warm HTTP overview responses', async () => {
    const account = await Account.create({ email: 'cache@fixture.test', name: 'Cache' });
    await Project.create({ _id: 'cache-project', ownerId: account._id, name: 'Cache' });
    const token = randomToken();
    await AuthSession.create({ _id: hashToken(token), accountId: account._id, expiresAt: new Date(Date.now() + 60_000) });
    const app = createApp();
    const overview = jest.spyOn(analyticsService, 'overview');
    const measure = async () => {
      const start = performance.now();
      await request(app).get('/api/analytics/overview?projectId=cache-project')
        .set('Cookie', 'trail_session=' + token).expect(200);
      return performance.now() - start;
    };
    try {
      const cold = await measure();
      const warm = [];
      for (let i = 0; i < 8; i++) warm.push(await measure());
      warm.sort((a, b) => a - b);
      expect(overview).toHaveBeenCalledTimes(1);
      console.log('Local overview timing (ms)', { cold: Math.round(cold), warmMedian: Math.round((warm[3] + warm[4]) / 2) });
    } finally { overview.mockRestore(); }
  });

  test('caches repeated queries, distinguishes ordered funnels and falls back on Redis loss', async () => {
    const result = { success: true, funnel: [{ step: '/a', sessions: 2, conversionFromStart: 100, dropOffFromPrevious: 0 }] };
    const calculate = jest.fn(async () => result);
    expect(await cacheAnalytics('one', 'funnel', [7, ['/a', '/b']], calculate)).toEqual(result);
    expect(await cacheAnalytics('one', 'funnel', [7, ['/a', '/b']], calculate)).toEqual(result);
    expect(calculate).toHaveBeenCalledTimes(1);
    await cacheAnalytics('one', 'funnel', [7, ['/b', '/a']], calculate);
    await cacheAnalytics('two', 'funnel', [7, ['/a', '/b']], calculate);
    expect(calculate).toHaveBeenCalledTimes(3);
    redisConnection('cache').disconnect();
    await cacheAnalytics('one', 'funnel', [7, ['/a', '/b']], calculate);
    expect(calculate).toHaveBeenCalledTimes(4);
  });

  test('reconciles a durable job left by a stopped worker and commits one result', async () => {
    await Account.create({ _id: accountId, email: 'queue@fixture.test', name: 'Work' });
    await Project.create({ _id: 'queue-project', ownerId: accountId, name: 'Work' });
    const token = randomToken();
    await AuthSession.create({ _id: hashToken(token), accountId, expiresAt: new Date(Date.now() + 60_000) });
    const api = request(createApp());
    const admit = () => api.post('/api/insights/analyze')
      .set('Cookie', 'trail_session=' + token).set('Origin', 'http://localhost:3000').send({ projectId: 'queue-project' });
    const replies = await Promise.all([admit(), admit(), admit()]);
    expect(replies.map(reply => reply.status).sort()).toEqual([202, 429, 429]);
    const { id } = replies.find(reply => reply.status === 202).body.job;
    await api.get('/api/insights/jobs/' + id + '?projectId=queue-project')
      .set('Cookie', 'trail_session=' + token).expect(200)
      .expect(response => expect(response.body.job.status).toBe('queued'));
    await InsightJob.updateOne({ _id: id }, {
      $set: { status: 'running', attempts: 1, leaseUntil: new Date(0), runToken: 'expired', dispatchAt: new Date(0) }
    });
    const analyze = jest.fn(async () => ({
      finding: 'One visitor', evidence: 'One visit', suggestedAction: 'Continue tracking', toolsUsed: ['getPageStats']
    }));
    const worker = startInsightWorker({ analyze });
    try {
      const until = Date.now() + 15_000;
      let status;
      do {
        status = (await InsightJob.findById(id).lean()).status;
        if (status === 'completed') break;
        await new Promise(resolve => setTimeout(resolve, 100));
      } while (Date.now() < until);
      expect(status).toBe('completed');
      await api.get('/api/insights/jobs?projectId=queue-project').set('Cookie', 'trail_session=' + token)
        .expect(200).expect(response => expect(response.body.job.status).toBe('completed'));
      await runInsightJob(id, analyze);
      expect(analyze).toHaveBeenCalledTimes(1);
      expect(await Insight.countDocuments({ jobId: id })).toBe(1);
    } finally { await worker.close(); }
  });
});
