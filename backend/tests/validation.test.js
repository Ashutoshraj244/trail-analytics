import request from 'supertest';
import { createApp } from '../src/app';
import { createDashboardAccess } from '../src/middleware/dashboardAccess';

const token = 'validation_fixture_token_only_1234';
const app = createApp({ access: createDashboardAccess({ demo: token }) });

test.each(['invalid-date', 9e15])('rejects invalid event timestamp %s', async timestamp => {
  await request(app).post('/api/events').send({
    eventId: 'event', projectId: 'demo', sessionId: 'session', userId: 'user',
    eventType: 'page_view', pageUrl: '/', timestamp
  }).expect(400);
});

test.each([
  '/analytics/funnel?steps=/a,/b',
  '/analytics/funnel?projectId=demo&steps=,',
  '/analytics/funnel?projectId=demo&steps=/a,/b&days=91',
  '/analytics/retention',
  '/sessions?projectId=demo&page=10001',
  '/export?type=events&format=json'
])('rejects invalid query %s', async url => {
  const { body } = await request(app).get('/api' + url).set('Authorization', 'Bearer ' + token).expect(400);
  expect(body.message).toBe('Invalid query parameters');
});

test('returns 400 for malformed JSON without reflecting the body', async () => {
  const { body } = await request(app).post('/api/events').type('json').send('{"private":').expect(400);
  expect(body).toEqual({ success: false, message: 'Malformed JSON' });
});

test('returns 413 for JSON over the parser limit', async () => {
  await request(app).post('/api/events').send({ data: 'x'.repeat(1024 * 1024) }).expect(413);
});

test('gives public ingestion its own fourfold rate budget and CORS policy', async () => {
  const limited = createApp({ rateLimits: { windowMs: 60_000, max: 1 } });
  const origin = 'https://tracker.example.test';
  await request(limited).options('/api/events').set('Origin', origin)
    .set('Access-Control-Request-Method', 'POST').expect('Access-Control-Allow-Origin', '*').expect(204);
  for (let attempt = 0; attempt < 4; attempt++) {
    await request(limited).post('/api/events').set('Origin', origin).send({}).expect(400);
  }
  await request(limited).post('/api/events').send({}).expect(429);
  await request(limited).get('/api/health').set('Origin', origin).expect(200)
    .expect(res => expect(res.header['access-control-allow-origin']).toBeUndefined());
  await request(limited).get('/api/health').expect(429);
});

test.each([{ browser: { family: 'Firefox' } }, { utm: { source: ['invalid'] } }])(
  'rejects a bad session projection before starting the batch', async metadata => {
    const event = { eventId: 'e', sessionId: 's', userId: 'u', projectId: 'demo', pageUrl: '/', timestamp: Date.now() };
    await request(app).post('/api/events').send([
      { ...event, eventType: 'page_view' }, { ...event, eventId: 'bad', eventType: 'session_start', metadata }
    ]).expect(400);
  }
);

test('publishes only the demo token and restricts it to read-only demo access', async () => {
  const demoToken = 'public_demo_fixture_token_only_1234';
  const demo = createApp({ access: createDashboardAccess({ private: token }, demoToken) });
  const bearer = 'Bearer ' + demoToken;

  await request(app).get('/api/dashboard/demo').expect(404);
  await request(demo).get('/api/dashboard/demo').expect('Cache-Control', 'no-store').expect(200, { token: demoToken });
  await request(demo).get('/api/dashboard/access?projectId=demo-project').set('Authorization', bearer).expect(200);
  await request(demo).get('/api/dashboard/access?projectId=private').set('Authorization', bearer).expect(403);
  await request(demo).post('/api/insights/analyze').set('Authorization', bearer).send({ projectId: 'demo-project' }).expect(403);
  expect(() => createDashboardAccess({ 'demo-project': token }, demoToken)).toThrow();
});
