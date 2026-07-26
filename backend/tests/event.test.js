"use strict";

var _supertest = _interopRequireDefault(require("supertest"));
var _mongoose = _interopRequireDefault(require("mongoose"));
var _mongodbMemoryServer = require("mongodb-memory-server");
var _app = require("../src/app");
function _interopRequireDefault(e) { return e && e.__esModule ? e : { default: e }; }
let mongo;
const app = (0, _app.createApp)();
beforeAll(async () => {
  mongo = await _mongodbMemoryServer.MongoMemoryServer.create();
  await _mongoose.default.connect(mongo.getUri());
});
afterAll(async () => {
  await _mongoose.default.disconnect();
  await mongo.stop();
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
    const res = await (0, _supertest.default)(app).get('/api/sessions');
    expect(res.status).toBe(400);
  });
  it('lists sessions for a project', async () => {
    const res = await (0, _supertest.default)(app).get('/api/sessions').query({
      projectId: 'demo-project'
    });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.items)).toBe(true);
  });
});
describe('GET /api/analytics/overview', () => {
  it('returns aggregate numbers for a project', async () => {
    const res = await (0, _supertest.default)(app).get('/api/analytics/overview').query({
      projectId: 'demo-project',
      days: 7
    });
    expect(res.status).toBe(200);
    expect(res.body.overview).toHaveProperty('totalSessions');
    expect(res.body.overview).toHaveProperty('bounceRate');
  });
});