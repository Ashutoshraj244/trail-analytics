import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app';
import { createDashboardAccess } from '../src/middleware/dashboardAccess';
import { analyticsService } from '../src/services/analytics.service';
import { runAgentLoop } from '../src/services/llmClient';
import { Insight } from '../src/models/Insight.model';
import { InsightRun } from '../src/models/InsightRun.model';

const mockGenerateContent = jest.fn();
jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({ models: { generateContent: mockGenerateContent } }))
}));

const token = 'insights_fixture_token_01234567890123';
const app = createApp({ access: createDashboardAccess({ 'my-project': token }) });
const analyze = () => request(app).post('/api/insights/analyze')
  .set('Authorization', 'Bearer ' + token).send({ projectId: 'my-project' });
const complete = {
  text: JSON.stringify({ finding: 'Traffic is limited', evidence: 'One page view', suggestedAction: 'Collect more samples' })
};
const call = { functionCalls: [
  { id: 'first', name: 'getPageStats', args: { projectId: 'other-project', days: 7 } },
  { id: 'second', name: 'getRetention', args: {} }
] };

let mongo;
const previousKey = process.env.GEMINI_API_KEY;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all([Insight.init(), InsightRun.init()]);
});

afterAll(async () => {
  if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = previousKey;
  await mongoose.disconnect();
  await mongo?.stop();
});

beforeEach(async () => {
  mockGenerateContent.mockReset();
  process.env.GEMINI_API_KEY = 'fixture-only-provider-key';
  await Promise.all([Insight.deleteMany({}), InsightRun.deleteMany({})]);
});
afterEach(() => jest.restoreAllMocks());

test('returns an explicit provider error without storing fabricated data', async () => {
  mockGenerateContent.mockRejectedValue(Object.assign(new Error('private provider detail'), { status: 429 }));
  const { body } = await analyze().expect(503);
  expect(body.message).toBe('Insights provider is temporarily unavailable');
  expect(mockGenerateContent).toHaveBeenCalledTimes(1);
  expect(await Insight.countDocuments()).toBe(0);
  await analyze().expect(429);
  expect(mockGenerateContent).toHaveBeenCalledTimes(1);
});

test('validates data, supplies a response per tool call and binds tools to the authorized project', async () => {
  const pages = jest.spyOn(analyticsService, 'pages').mockResolvedValue([{ views: 1 }]);
  const retention = jest.spyOn(analyticsService, 'retention').mockResolvedValue([]);
  mockGenerateContent.mockResolvedValueOnce(call).mockResolvedValueOnce(complete);
  const result = await runAgentLoop('my-project');
  expect(result.toolsUsed).toEqual(['getPageStats', 'getRetention']);
  const dbBudget = expect.objectContaining({ signal: expect.any(AbortSignal), maxTimeMS: expect.any(Number) });
  expect(pages).toHaveBeenCalledWith('my-project', 7, dbBudget, 50);
  expect(retention).toHaveBeenCalledWith('my-project', dbBudget);
  expect(mockGenerateContent.mock.calls[1][0].contents.at(-1).parts.map(part => part.functionResponse.id))
    .toEqual(['first', 'second']);
});

test('does not save missing or malformed fields', async () => {
  jest.spyOn(analyticsService, 'retention').mockResolvedValue([]);
  mockGenerateContent.mockResolvedValueOnce({ functionCalls: [call.functionCalls[1]] })
    .mockResolvedValueOnce({ text: '{"finding":"partial"}' });
  await analyze().expect(502);
  expect(await Insight.countDocuments()).toBe(0);
});

test('reserves cooldown before concurrent paid work and persists a valid result once', async () => {
  jest.spyOn(analyticsService, 'retention').mockResolvedValue([]);
  mockGenerateContent.mockResolvedValueOnce({ functionCalls: [call.functionCalls[1]] }).mockResolvedValueOnce(complete);
  const replies = await Promise.all([analyze(), analyze(), analyze()]);
  expect(replies.map(reply => reply.status).sort()).toEqual([200, 429, 429]);
  expect(replies.find(reply => reply.status === 429).headers['retry-after']).toMatch(/^\d+$/);
  expect(mockGenerateContent).toHaveBeenCalledTimes(2);
  expect(await Insight.countDocuments({ projectId: 'my-project' })).toBe(1);
});

test('stops analysis on a database time limit and saves no insight', async () => {
  jest.spyOn(analyticsService, 'retention').mockRejectedValue(Object.assign(new Error('query deadline'), { code: 50 }));
  mockGenerateContent.mockResolvedValueOnce({ functionCalls: [call.functionCalls[1]] });
  await analyze().expect(504);
  expect(mockGenerateContent).toHaveBeenCalledTimes(1);
  expect(await Insight.countDocuments()).toBe(0);
});

test('all tool reads respect cancellation at the MongoDB driver', async () => {
  const { executeTool } = require('../src/services/agentTools');
  const controller = new AbortController();
  controller.abort(new Error('budget elapsed'));
  for (const [name, args] of [
    ['getPageStats', { days: 7 }], ['getRetention', {}],
    ['getFunnel', { steps: ['/'], days: 7 }], ['getHeatmapSummary', { pageUrl: '/' }]
  ]) {
    await expect(executeTool(name, args, 'my-project', { signal: controller.signal, maxTimeMS: 100 }))
      .rejects.toThrow('budget elapsed');
  }
});

test('refuses migration on standalone MongoDB before changing any index', async () => {
  const { migrateProjectIndexes } = require('../src/config/projectIndexes');
  const db = mongoose.connection.useDb('standalone-migration').db;
  await db.collection('events').createIndex({ eventId: 1 }, { unique: true });
  const before = await db.collection('events').indexes();
  await expect(migrateProjectIndexes(db)).rejects.toThrow(/replica set/);
  expect(await db.collection('events').indexes()).toEqual(before);
  expect(await db.listCollections({ name: 'sessions' }).toArray()).toEqual([]);
});
