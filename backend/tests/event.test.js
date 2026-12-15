"use strict";

var _supertest = _interopRequireDefault(require("supertest"));
var _mongoose = _interopRequireDefault(require("mongoose"));
var _mongodbMemoryServer = require("mongodb-memory-server");
var _app = require("../src/app");
function _interopRequireDefault(e) { return e && e.__esModule ? e : { default: e }; }
let mongo;
const { Account } = require('../src/models/Account.model');
const { AuthSession } = require('../src/models/AuthSession.model');
const { Project } = require('../src/models/Project.model');
const { hashToken, randomToken } = require('../src/services/auth.service');
const projectIds = ['demo-project', 'idle-sessions', 'ordered-funnel', 'mixed-heatmaps', 'access-one', 'access-two', 'exports-test', 'exports-byte-limit', 'literal-search'];
const tokens = Object.fromEntries(projectIds.map(projectId => [projectId, randomToken()]));
const app = (0, _app.createApp)({ ingestAccess(req, _res, next) {
  req.ingestProject = (Array.isArray(req.body) ? req.body[0] : req.body).projectId;
  next();
} });
const authorized = (url, projectId = 'demo-project') => {
  const request = (0, _supertest.default)(app).get(url).set('Cookie', 'trail_session=' + tokens[projectId]);
  return url.includes('projectId=') ? request : request.query({ projectId });
};
beforeAll(async () => {
  mongo = await _mongodbMemoryServer.MongoMemoryReplSet.create({ instanceOpts: [{ args: ['--setParameter', 'enableTestCommands=1'] }] });
  await _mongoose.default.connect(mongo.getUri(), { monitorCommands: true });
  await Promise.all(Object.values(_mongoose.default.models).map(model => model.init()));
  for (const projectId of projectIds) {
    const owner = await Account.create({ email: projectId + '@fixture.test', name: projectId });
    await Project.create({ _id: projectId, ownerId: owner._id, name: projectId });
    await AuthSession.create({ _id: hashToken(tokens[projectId]), accountId: owner._id, expiresAt: new Date(Date.now() + 600_000) });
  }
});
afterAll(async () => {
  await _mongoose.default.disconnect();
  await mongo?.stop();
});
describe('POST /api/events', () => {
  it('accepts a single valid event', async () => {
    const res = await (0, _supertest.default)(app).post('/api/events').send({
      eventId: 'evt_1',
      projectId: 'demo-project',
      sessionId: 'sess_1',
      userId: 'user_1',
      eventType: 'page_view',
      pageUrl: '/home',
      timestamp: new Date().toISOString(),
      metadata: {
        browser: 'Chrome',
        os: 'macOS'
      }
    });
    expect(res.status).toBe(202);
    expect(res.body.success).toBe(true);
    expect(res.body.accepted).toBe(1);
  });
  it('accepts a batch of events', async () => {
    const now = Date.now();
    const res = await (0, _supertest.default)(app).post('/api/events').send([{
      eventId: 'evt_2',
      projectId: 'demo-project',
      sessionId: 'sess_2',
      userId: 'user_2',
      eventType: 'session_start',
      pageUrl: '/home',
      timestamp: new Date(now).toISOString()
    }, {
      eventId: 'evt_3',
      projectId: 'demo-project',
      sessionId: 'sess_2',
      userId: 'user_2',
      eventType: 'click',
      pageUrl: '/home',
      timestamp: new Date(now + 1000).toISOString(),
      metadata: {
        x: 120,
        y: 240,
        viewportWidth: 1440,
        viewportHeight: 900
      }
    }]);
    expect(res.status).toBe(202);
    expect(res.body.accepted).toBe(2);
  });
  it('rejects a malformed event', async () => {
    const res = await (0, _supertest.default)(app).post('/api/events').send({
      projectId: 'demo-project'
    });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});
describe('GET /api/sessions', () => {
  it('requires a projectId', async () => {
    const res = await (0, _supertest.default)(app).get('/api/sessions')
      .set('Cookie', 'trail_session=' + tokens['demo-project']);
    expect(res.status).toBe(400);
  });
  it('lists sessions for a project', async () => {
    const res = await authorized('/api/sessions').query({
      projectId: 'demo-project'
    });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.items)).toBe(true);
  });
});
describe('GET /api/analytics/overview', () => {
  it('returns aggregate numbers for a project', async () => {
    const res = await authorized('/api/analytics/overview').query({
      projectId: 'demo-project',
      days: 7
    });
    expect(res.status).toBe(200);
    expect(res.body.overview).toHaveProperty('totalSessions');
    expect(res.body.overview).toHaveProperty('bounceRate');
  });
});
const { Event } = require('../src/models/Event.model');
const { Session } = require('../src/models/Session.model');
const { User } = require('../src/models/User.model');
const { userRepository } = require('../src/repositories/user.repository');
const { setIO } = require('../src/sockets/io');

function eventFor(projectId, eventId, overrides = {}) {
  return {
    projectId,
    eventId,
    sessionId: 'shared-session',
    userId: 'shared-user',
    eventType: 'page_view',
    pageUrl: '/',
    timestamp: new Date().toISOString(),
    ...overrides
  };
}

describe('transactional ingestion', () => {
  afterEach(() => {
    setIO(null);
    jest.restoreAllMocks();
  });

  it('accounts for sequential and simultaneous retries once', async () => {
    const projectId = 'concurrent-replay';
    const start = eventFor(projectId, 'start', { eventType: 'session_start' });
    const view = eventFor(projectId, 'view');
    const emit = jest.fn();
    setIO({ to: () => ({ emit }) });
    const input = [start, view];
    const replies = await Promise.all([0, 1, 2].map(() =>
      (0, _supertest.default)(app).post('/api/events').send(input).expect(202)
    ));
    expect(replies.map(reply => reply.body.accepted).sort()).toEqual([0, 0, 2]);
    const replay = await (0, _supertest.default)(app).post('/api/events').send(input).expect(202);
    expect(replay.body).toMatchObject({ accepted: 0, duplicates: 2 });
    expect(await Event.countDocuments({ projectId })).toBe(2);
    expect(await Session.findOne({ projectId }).lean()).toMatchObject({ eventsCount: 2, pageViews: 1 });
    expect(await User.findOne({ projectId }).lean()).toMatchObject({ totalSessions: 1, isReturning: false });
    expect(emit).toHaveBeenCalledTimes(2);
  });

  it('rolls back the entire batch on a projection error and accepts a later retry', async () => {
    const projectId = 'rollback-replay';
    const original = userRepository.applyEvent;
    const emit = jest.fn();
    setIO({ to: () => ({ emit }) });
    const fault = jest.spyOn(userRepository, 'applyEvent').mockImplementation((event, ...args) => {
      if (event.eventId === 'second') throw new Error('simulated projection failure');
      return original(event, ...args);
    });
    const input = [eventFor(projectId, 'first'), eventFor(projectId, 'second')];
    await (0, _supertest.default)(app).post('/api/events').send(input).expect(500);
    for (const model of [Event, Session, User]) {
      expect(await model.countDocuments({ projectId })).toBe(0);
    }
    expect(emit).not.toHaveBeenCalled();
    fault.mockRestore();
    await (0, _supertest.default)(app).post('/api/events').send(input).expect(202);
    expect(await Event.countDocuments({ projectId })).toBe(2);
    expect(await Session.findOne({ projectId }).lean()).toMatchObject({ eventsCount: 2, pageViews: 2 });
    expect(emit).toHaveBeenCalledTimes(2);
  });

  it('keeps concurrent distinct events for a new session', async () => {
    const projectId = 'concurrent-distinct';
    await Promise.all(['first', 'second', 'third'].map(eventId =>
      (0, _supertest.default)(app).post('/api/events').send(eventFor(projectId, eventId)).expect(202)
    ));
    expect(await Event.countDocuments({ projectId })).toBe(3);
    expect(await Session.findOne({ projectId }).lean()).toMatchObject({ eventsCount: 3, pageViews: 3 });
    expect(await User.findOne({ projectId }).lean()).toMatchObject({ totalSessions: 1 });
  });
});

it('migrates a legacy unique index without changing stored records', async () => {
  const { migrateProjectIndexes } = require('../src/config/projectIndexes');
  const database = _mongoose.default.connection.useDb('migration-fixture').db;
  for (const [name, field] of [['events', 'eventId'], ['sessions', 'sessionId']]) {
    const collection = database.collection(name);
    await collection.createIndex({ [field]: 1 }, { unique: true });
    await collection.insertOne({ projectId: 'one', [field]: 'old' });
  }
  await migrateProjectIndexes(database);
  await migrateProjectIndexes(database);
  for (const [name, field] of [['events', 'eventId'], ['sessions', 'sessionId']]) {
    const collection = database.collection(name);
    expect(await collection.countDocuments({ projectId: 'one', [field]: 'old' })).toBe(1);
    await collection.insertOne({ projectId: 'two', [field]: 'old' });
    await expect(collection.insertOne({ projectId: 'one', [field]: 'old' })).rejects.toMatchObject({ code: 11000 });
  }
});

it('makes session and visitor timestamps monotonic across delayed delivery', async () => {
  const projectId = 'delayed-events';
  const now = Date.now();
  const event = (eventId, offset, pageUrl) =>
    eventFor(projectId, eventId, { timestamp: now + offset, pageUrl });
  await (0, _supertest.default)(app).post('/api/events')
    .send([event('end', 0, '/end'), event('first', -20000, '/first'), event('middle', -10000, '/middle')])
    .expect(202);
  expect(await Session.findOne({ projectId }).lean()).toMatchObject({
    startTime: new Date(now - 20000), endTime: new Date(now),
    duration: 20, entryPage: '/first', exitPage: '/end'
  });
  expect(await User.findOne({ projectId }).lean()).toMatchObject({
    firstSeen: new Date(now - 20000), lastSeen: new Date(now)
  });
});

it('reports expired sessions as inactive without rewriting them', async () => {
  const projectId = 'idle-sessions';
  await (0, _supertest.default)(app).post('/api/events')
    .send(eventFor(projectId, 'old', { timestamp: Date.now() - 31 * 60 * 1000 })).expect(202);
  const response = await authorized('/api/sessions', projectId).query({ projectId }).expect(200);
  expect(response.body.items[0].isActive).toBe(false);
  expect((await Session.findOne({ projectId }).lean()).isActive).toBe(true);
});

it('counts funnel steps in chronological order and consumes one view per repeated step', async () => {
  const projectId = 'ordered-funnel';
  const now = Date.now() - 10000;
  const visit = (sessionId, index, pageUrl) => eventFor(projectId, sessionId + index, {
    sessionId, timestamp: now + index, pageUrl
  });
  await (0, _supertest.default)(app).post('/api/events').send([
    visit('reversed', 0, '/b'), visit('reversed', 1, '/a'),
    visit('one-a', 0, '/a'), visit('one-a', 1, '/b'),
    visit('complete', 2, '/b'), visit('complete', 1, '/a'), visit('complete', 0, '/a'),
    visit('partial', 1, '/a'), visit('partial', 0, '/a')
  ]).expect(202);
  const { body } = await authorized('/api/analytics/funnel', projectId)
    .query({ projectId, steps: '/a,/a,/b' }).expect(200);
  expect(body.funnel.map(step => step.sessions)).toEqual([4, 2, 1]);
  expect(body.funnel[2].dropOffFromPrevious).toBe(50);
});

it('keeps legacy heatmap points and bins corrected viewport clicks', async () => {
  const projectId = 'mixed-heatmaps';
  const click = (id, metadata) => eventFor(projectId, id, { eventType: 'click', metadata });
  await (0, _supertest.default)(app).post('/api/events').send([
    click('legacy', { x: 500, y: 2200, viewportWidth: 1000, viewportHeight: 800 }),
    click('viewport', { x: 500, y: 200, viewportWidth: 1000, viewportHeight: 800, coordinateSpace: 'viewport' })
  ]).expect(202);
  const { body } = await authorized('/api/heatmap', projectId).query({ projectId, page: '/' }).expect(200);
  expect(body.points).toEqual(expect.arrayContaining([
    { x: 0.5, y: 1, clicks: 1 }, { x: 0.5, y: 0.25, clicks: 1 }
  ]));
});

it('requires an account for private data and scopes shared session IDs and timelines', async () => {
  for (const projectId of ['access-one', 'access-two']) {
    await (0, _supertest.default)(app).post('/api/events')
      .send(eventFor(projectId, 'same-event-id', { pageUrl: '/' + projectId })).expect(202);
  }
  await (0, _supertest.default)(app).get('/api/analytics/overview?projectId=access-one').expect(401);
  await (0, _supertest.default)(app).get('/api/export?projectId=access-one&type=events&format=json').expect(401);
  await authorized('/api/analytics/overview?projectId=access-two', 'access-one').expect(404);
  await authorized('/api/insights/access-two', 'access-one').expect(404);
  for (const projectId of ['access-one', 'access-two']) {
    const { body } = await authorized('/api/sessions/shared-session', projectId).expect(200);
    expect(body.session.projectId).toBe(projectId);
    expect(body.timeline.map(event => event.pageUrl)).toEqual(['/' + projectId]);
  }
  const { body } = await authorized('/api/users/shared-user?projectId=access-one', 'access-one').expect(200);
  expect(body.user.projectId).toBe('access-one');
  expect(body.sessions.map(session => session.projectId)).toEqual(['access-one']);
});

it('exports predictable columns, nested JSON and safe spreadsheet text', async () => {
  const projectId = 'exports-test';
  await (0, _supertest.default)(app).post('/api/events').send(eventFor(projectId, 'export', {
    userId: '=untrusted', metadata: { nested: { value: 2 } }
  })).expect(202);
  const csv = await authorized('/api/export', projectId).query({ projectId, type: 'events', format: 'csv' })
    .expect('X-Export-Truncated', 'false').expect('X-Export-Row-Limit', '5000').expect(200);
  expect(csv.text.split('\r\n')[0]).toBe('_id,projectId,sessionId,userId,eventId,eventType,pageUrl,timestamp,metadata,createdAt,updatedAt');
  expect(csv.text).toContain("'=untrusted");
  expect(csv.text).toContain('"{""nested"":{""value"":2}}"');
  const json = await authorized('/api/export', projectId).query({ projectId, type: 'events', format: 'json' }).expect(200);
  expect(json.body[0]).toMatchObject({ userId: '=untrusted', metadata: { nested: { value: 2 } } });
});

it('signals when an export contains only the most recent 5,000 rows', async () => {
  const projectId = 'exports-test';
  await Event.collection.insertMany(Array.from({ length: 5001 }, (_, index) => ({
    projectId, eventId: 'generated-' + index, timestamp: new Date(index)
  })));
  const result = await authorized('/api/export', projectId).query({ projectId, type: 'events', format: 'json' })
    .expect('X-Export-Truncated', 'true').expect(200);
  expect(result.body).toHaveLength(5000);
  expect(result.body.map(event => event.eventId)).toContain('generated-5000');
  expect(result.body.map(event => event.eventId)).not.toContain('generated-0');
});

it('treats punctuation as literal text in visitor and session search', async () => {
  const projectId = 'literal-search';
  await (0, _supertest.default)(app).post('/api/events')
    .send([
      eventFor(projectId, 'search', { userId: 'visitor[beta]', pageUrl: '/route[beta]' }),
      eventFor(projectId, 'other', { sessionId: 'session-b', userId: 'visitor-a', pageUrl: '/route/b' })
    ]).expect(202);
  const sessions = await authorized('/api/sessions', projectId).query({ projectId, search: '[beta]' }).expect(200);
  const visitors = await authorized('/api/users', projectId).query({ projectId, search: '[beta]' }).expect(200);
  expect(sessions.body.items.map(item => item.entryPage)).toEqual(['/route[beta]']);
  expect(visitors.body.items.map(item => item.userId)).toEqual(['visitor[beta]']);
});

it('reports byte-limit truncation and returns valid JSON below the export cap', async () => {
  const projectId = 'exports-byte-limit';
  const payload = 'x'.repeat(1024 * 1024);
  await Event.collection.insertMany(Array.from({ length: 17 }, (_, index) => ({
    projectId, eventId: 'large-' + index, timestamp: new Date(index), metadata: { payload }
  })));
  const result = await authorized('/api/export', projectId).query({ projectId, type: 'events', format: 'json' })
    .expect('X-Export-Truncated', 'true').expect(200);
  expect(result.body.length).toBeGreaterThan(0);
  expect(result.body.length).toBeLessThan(17);
  expect(Buffer.byteLength(result.text)).toBeLessThanOrEqual(16 * 1024 * 1024);
});

it('keeps explicit closure terminal across delayed end and passive events', async () => {
  const { sessionRepository } = require('../src/repositories/session.repository');
  const p = 'terminal-close', now = Date.now();
  const types = ['page_view', 'session_end', 'page_leave', 'visibility_change'];
  await (0, _supertest.default)(app).post('/api/events').send(types.map((eventType, i) =>
    eventFor(p, String(i), { eventType, timestamp: now + [0, -1000, 500, 1000][i] }))).expect(202);
  expect(await Session.findOne({ projectId: p }).lean()).toMatchObject({ isActive: false, eventsCount: 4 });
  expect(await sessionRepository.countActiveSince(p, 60000)).toBe(0);
});

it('keeps the latest observation of each visitor field across sparse out-of-order deliveries', async () => {
  const now = Date.now();
  for (const order of [[0, 1, 2], [2, 0, 1], [2, 1, 0]]) {
    const projectId = 'visitor-clocks-' + order.join('');
    const observations = [{ browser: 'Chrome', device: 'tablet' }, { browser: 'Firefox' }, {}];
    await (0, _supertest.default)(app).post('/api/events').send(order.map(i =>
      eventFor(projectId, String(i), { timestamp: now + i, metadata: observations[i] }))).expect(202);
    const user = await User.findOne({ projectId }).lean();
    expect(user).toMatchObject({ browser: 'Firefox', device: 'tablet', lastSeen: new Date(now + 2) });
    expect(user).not.toHaveProperty('deviceObservedAt');
  }
});

it('recovers the legacy exit URL and its timestamp together', async () => {
  const p = 'legacy-exit', now = Date.now();
  const e = (id, offset) => eventFor(p, id, { timestamp: new Date(now + offset), pageUrl: '/' + id });
  await Event.insertMany([e('latest', 2000), e('old', 0)]);
  await Session.create({ ...e('old', 0), startTime: new Date(now + 2000), endTime: new Date(now), exitPage: '/old' });
  await (0, _supertest.default)(app).post('/api/events').send(e('middle', 1000)).expect(202);
  expect(await Session.findOne({ projectId: p }).lean()).toMatchObject({ exitPage: '/latest', exitPageAt: new Date(now + 2000),
    startTime: new Date(now), endTime: new Date(now + 2000), duration: 2, entryPage: '/old' });
});

it('normalizes each available legacy dimension and requires both for tagged clicks', async () => {
  const p = 'partial-viewport';
  const { heatmapService } = require('../src/services/heatmap.service');
  const click = (id, dimensions) => eventFor(p, id, { eventType: 'click', metadata: { x: 600, y: 450, ...dimensions } });
  await (0, _supertest.default)(app).post('/api/events').send([
    click('width', { viewportWidth: 1200 }), click('height', { viewportHeight: 450 }),
    click('invalid', { coordinateSpace: 'viewport', viewportWidth: 1200 })
  ]).expect(202);
  const result = await heatmapService.clicksForPage(p, '/');
  expect(result.totalClicks).toBe(3);
  expect(result.points).toEqual(expect.arrayContaining([{ x: 0.5, y: 0.5, clicks: 1 }, { x: 0.425, y: 1, clicks: 1 }]));
  expect(result.points).toHaveLength(2);
});

it('admits history and small clock skew, rejects tomorrow, and excludes future legacy sessions from live reads', async () => {
  const { sessionRepository } = require('../src/repositories/session.repository');
  const p = 'clock-skew', now = Date.now(), tomorrow = new Date(now + 86400000);
  const post = body => (0, _supertest.default)(app).post('/api/events').send(body);
  await post(eventFor(p, 'future', { timestamp: tomorrow })).expect(400);
  await post(eventFor(p, 'past', { timestamp: now - 365 * 86400000 })).expect(202);
  await post(eventFor(p, 'skew', { timestamp: now + 60000 })).expect(202);
  await Session.updateOne({ projectId: p }, { $set: { endTime: tomorrow } });
  expect(await sessionRepository.countActiveSince(p, 60000)).toBe(0);
  expect((await sessionRepository.findById(p, 'shared-session')).isActive).toBe(false);
});

it.each([
  ['update', 112, 'TransientTransactionError'],
  ['commitTransaction', 91, 'UnknownTransactionCommitResult']
])('retains one durable effect and broadcast after a retried %s', async (command, errorCode, label) => {
  const admin = _mongoose.default.connection.db.admin();
  const projectId = 'fault-' + command;
  const emit = jest.fn();
  setIO({ to: () => ({ emit }) });
  try {
    await admin.command({ configureFailPoint: 'failCommand', mode: { times: 1 },
      data: { failCommands: [command], errorCode, errorLabels: [label] } });
    await (0, _supertest.default)(app).post('/api/events').send(eventFor(projectId, 'event')).expect(202);
    expect(await Event.countDocuments({ projectId })).toBe(1);
    expect(await Session.findOne({ projectId }).lean()).toMatchObject({ eventsCount: 1 });
    expect(await User.findOne({ projectId }).lean()).toMatchObject({ totalSessions: 1 });
    expect(emit).toHaveBeenCalledTimes(1);
  } finally {
    setIO(null);
    await admin.command({ configureFailPoint: 'failCommand', mode: 'off' });
  }
});

it('keeps the old constraint if building the second replacement fails', async () => {
  const db = _mongoose.default.connection.useDb('migration-conflict').db;
  const { migrateProjectIndexes } = require('../src/config/projectIndexes');
  await db.collection('events').createIndex({ eventId: 1 }, { unique: true });
  await db.collection('sessions').insertMany([1, 2].map(() => ({ projectId: 'one', sessionId: 'same' })));
  await expect(migrateProjectIndexes(db)).rejects.toMatchObject({ code: 11000 });
  expect(await db.collection('events').indexes()).toEqual(expect.arrayContaining([
    expect.objectContaining({ key: { eventId: 1 }, unique: true })
  ]));
});

it('keeps project scope, repeated returns and exact elapsed-day boundaries in retention', async () => {
  const { analyticsService } = require('../src/services/analytics.service');
  const day = 86400000, start = Date.now() - 32 * day, projectId = 'retention-query';
  const dates = [0, day, day + 1000, 8 * day, 30 * day];
  const events = dates.map((offset, index) => eventFor(projectId, String(index), {
    sessionId: 's-' + index, timestamp: start + offset
  }));
  events.push(eventFor(projectId, 'new-user', { sessionId: 'new-session', userId: 'new', timestamp: Date.now() }));
  await (0, _supertest.default)(app).post('/api/events').send(events).expect(202);
  await (0, _supertest.default)(app).post('/api/events').send(eventFor('other-retention', 'foreign', { timestamp: start + 7 * day })).expect(202);
  expect(await analyticsService.retention(projectId)).toEqual([
    { day: 1, eligibleUsers: 1, retainedUsers: 1, retentionRate: 100 },
    { day: 7, eligibleUsers: 1, retainedUsers: 0, retentionRate: 0 },
    { day: 30, eligibleUsers: 1, retainedUsers: 1, retentionRate: 100 }
  ]);
});

it('cancels a tool query after dispatch to MongoDB', async () => {
  const { executeTool } = require('../src/services/agentTools');
  const connection = _mongoose.default.connection;
  const admin = connection.db.admin(), client = connection.getClient();
  const controller = new AbortController();
  const onCommand = command => {
    if (command.commandName === 'aggregate') setTimeout(() => controller.abort(new Error('analysis deadline')), 20);
  };
  await admin.command({ configureFailPoint: 'failCommand', mode: { times: 1 },
    data: { failCommands: ['aggregate'], blockConnection: true, blockTimeMS: 1000 } });
  client.on('commandStarted', onCommand);
  try {
    await expect(executeTool('getRetention', {}, 'in-flight', { signal: controller.signal, maxTimeMS: 5000 }))
      .rejects.toThrow('analysis deadline');
  } finally {
    client.off('commandStarted', onCommand);
    await admin.command({ configureFailPoint: 'failCommand', mode: 'off' });
  }
});

it('limits provider page stats while preserving complete dashboard counts and average dwell', async () => {
  const { analyticsService } = require('../src/services/analytics.service');
  const { executeTool } = require('../src/services/agentTools');
  const p = 'top-pages';
  const records = Array.from({ length: 51 }, (_, i) => eventFor(p, String(i), { pageUrl: '/p' + i }));
  records.push(eventFor(p, 'extra', { pageUrl: '/p0' }));
  for (const seconds of [2, 4]) records.push(eventFor(p, 'leave-' + seconds, {
    eventType: 'page_leave', pageUrl: '/p0', metadata: { timeOnPageSeconds: seconds }
  }));
  await Event.insertMany(records);
  const dashboard = await analyticsService.pages(p, 7);
  const summary = await executeTool('getPageStats', { days: 7 }, p);
  expect(dashboard).toHaveLength(51);
  expect(summary).toEqual(dashboard.slice(0, 50));
  expect(summary[0]).toMatchObject({ pageUrl: '/p0', views: 2, uniqueVisitors: 1, avgTimeOnPageSeconds: 3 });
});
