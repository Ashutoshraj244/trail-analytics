import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { createApp } from '../src/app';
import { AuthSession } from '../src/models/AuthSession.model';
import { Account } from '../src/models/Account.model';
import { googleAccount } from '../src/services/auth.service';

const origin = 'http://localhost:3000';
const password = 'fixture-password-2026';
let mongo;
let owner;
let stranger;
const app = createApp({ rateLimits: { windowMs: 60_000, max: 300, useRedis: false } });
const form = (agent, path, fields) => agent.post('/api/auth/' + path).set('Origin', origin).send(fields);

beforeAll(async () => {
  mongo = await MongoMemoryReplSet.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  owner = request.agent(app);
  stranger = request.agent(app);
  for (const [agent, name] of [[owner, 'Owner'], [stranger, 'Stranger']]) {
    await form(agent, 'register', { name, email: name + '@example.test', password }).expect(202);
    await form(agent, 'login', { email: name.toLowerCase() + '@example.test', password }).expect(200);
  }
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

test('normalizes duplicate registrations, protects cookie writes and revokes opaque sessions', async () => {
  await form(owner, 'register', { name: 'Duplicate', email: ' OWNER@example.test ', password }).expect(202);
  expect(await Account.countDocuments({ email: 'owner@example.test' })).toBe(1);
  const browser = request.agent(app);
  await form(browser, 'login', { email: 'owner@example.test', password: 'incorrect-password' }).expect(401);
  await browser.post('/api/auth/login').set('Origin', 'https://other.example').send({ email: 'owner@example.test', password }).expect(403);
  const response = await form(browser, 'login', { email: 'OWNER@example.test', password }).expect(200);
  expect(response.body.account).not.toHaveProperty('passwordHash');
  expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly.*SameSite=Lax/);
  const cookie = response.headers['set-cookie'][0].split(';')[0];
  await browser.get('/api/auth/me').expect(200);
  await form(browser, 'logout', {}).expect(204);
  await request(app).get('/api/auth/me').set('Cookie', cookie).expect(401);
  const login = await form(browser, 'login', { email: 'owner@example.test', password }).expect(200);
  await AuthSession.updateMany({ revokedAt: null, accountId: login.body.account.id }, { $set: { expiresAt: new Date(0) } });
  await browser.get('/api/auth/me').expect(401);
  await form(owner, 'login', { email: 'owner@example.test', password }).expect(200);
});

test('isolates owned analytics, exports, project edits, job polling and public ingestion', async () => {
  const project = await owner.post('/api/projects').set('Origin', origin)
    .send({ name: 'Example', websiteUrl: 'https://example.test', allowedOrigins: ['https://example.test/landing'] }).expect(201);
  const id = project.body.project.id;
  expect(id).toMatch(/^[A-Za-z0-9_-]{43}$/);
  const event = { projectId: id, eventId: 'event', eventType: 'page_view', sessionId: 's', userId: 'u', pageUrl: '/', timestamp: Date.now() };
  const post = (value, site) => request(app).post('/api/events').set('Origin', site).send(value);
  await post({ ...event, projectId: 'made-up' }, 'https://example.test').expect(404);
  await post(event, 'https://elsewhere.test').expect(403);
  await post(event, 'https://example.test').expect(202);
  await owner.get('/api/analytics/overview').query({ projectId: id }).expect(200);
  for (const path of ['/analytics/overview', '/sessions/s', '/export', '/insights/jobs']) {
    await stranger.get('/api' + path).query({ projectId: id }).expect(404);
  }
  await stranger.patch('/api/projects/' + id).set('Origin', origin).send({ name: 'Other' }).expect(404);
  await owner.patch('/api/projects/' + id).set('Origin', origin).send({ name: 'Updated' }).expect(200);
  await owner.delete('/api/projects/' + id).set('Origin', origin).expect(204);
  await post(event, 'https://example.test').expect(404);
  await owner.get('/api/projects/' + id).expect(404);
  const { Event } = require('../src/models/Event.model');
  expect(await Event.countDocuments({ projectId: id })).toBe(1);
});

test('returns a validation error for malformed project URLs', async () => {
  for (const field of [{ websiteUrl: 'https://' }, { allowedOrigins: ['http://'] }]) {
    await owner.post('/api/projects').set('Origin', origin)
      .send({ name: 'Invalid URL', ...field }).expect(400);
  }
});

test('keeps insight history separate from job status for a legacy project named jobs', async () => {
  const { Project } = require('../src/models/Project.model');
  const account = await Account.findOne({ email: 'owner@example.test' });
  await Project.create({ _id: 'jobs', ownerId: account._id, name: 'Legacy jobs site' });
  await owner.get('/api/insights').query({ projectId: 'jobs' }).expect(200, []);
  await owner.get('/api/insights/jobs').query({ projectId: 'jobs' }).expect(200, { job: null });
  await stranger.get('/api/insights').query({ projectId: 'jobs' }).expect(404);
});

test('links returning Google subjects and refuses an email collision with a password account', async () => {
  const google = { sub: 'stable-subject', email: 'google@example.test', name: 'Google' };
  const first = await googleAccount(google);
  const returning = await googleAccount({ ...google, email: 'updated@example.test' });
  expect(String(returning._id)).toBe(String(first._id));
  await expect(googleAccount({ sub: 'different', email: 'owner@example.test', name: 'Collision' }))
    .rejects.toMatchObject({ statusCode: 409 });
});

test('uses Google state, PKCE and nonce and consumes a callback once', async () => {
  const { OAuth2Client } = require('google-auth-library');
  const { env } = require('../src/config/env');
  const config = {
    googleClientId: 'fixture-client.apps.googleusercontent.com',
    googleClientSecret: 'fixture-only', googleRedirectUri: 'http://localhost:4000/api/auth/google/callback'
  };
  const original = Object.fromEntries(Object.keys(config).map(key => [key, env[key]]));
  Object.assign(env, config);
  const exchange = jest.spyOn(OAuth2Client.prototype, 'getToken').mockResolvedValue({ tokens: { id_token: 'mock-id-token' } });
  const verify = jest.spyOn(OAuth2Client.prototype, 'verifyIdToken');
  const googleApp = createApp({ rateLimits: { windowMs: 60_000, max: 300, useRedis: false } });
  const client = request.agent(googleApp);
  try {
    const started = await form(client, 'google', {}).expect(200);
    const url = new URL(started.body.url);
    expect(url.hostname).toBe('accounts.google.com');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const state = url.searchParams.get('state');
    const nonce = url.searchParams.get('nonce');
    expect(nonce).toMatch(/^[A-Za-z0-9_-]{43}$/);
    verify.mockResolvedValue({ getPayload: () => ({
      sub: 'callback-subject', email: 'callback@example.test', email_verified: true, nonce
    }) });
    await client.get('/api/auth/google/callback').query({ code: 'fixture-code', state }).expect(303).expect('Location', origin + '/');
    expect(exchange).toHaveBeenCalledWith(expect.objectContaining({ codeVerifier: expect.any(String) }));
    expect(verify).toHaveBeenCalledWith({ idToken: 'mock-id-token', audience: config.googleClientId });
    await client.get('/api/auth/me').expect(200);
    await client.get('/api/auth/google/callback').query({ code: 'fixture-code', state }).expect(303)
      .expect('Location', origin + '/?login=google-failed');
    expect(exchange).toHaveBeenCalledTimes(1);
  } finally {
    Object.assign(env, original);
    jest.restoreAllMocks();
  }
});

test('checks socket project ownership and disconnects a revoked session', async () => {
  const { createServer } = require('node:http');
  const { once } = require('node:events');
  const { Server } = require('socket.io');
  const { io: connect } = require('socket.io-client');
  const { registerLiveVisitors } = require('../src/sockets/liveVisitors');
  const { setIO } = require('../src/sockets/io');
  const { Project } = require('../src/models/Project.model');
  const browser = request.agent(app);
  const login = await form(browser, 'login', { email: 'owner@example.test', password }).expect(200);
  const cookie = login.headers['set-cookie'][0].split(';')[0];
  await Project.create({ _id: 'owner-live', ownerId: login.body.account.id, name: 'Owner Live' });
  const other = (await stranger.get('/api/auth/me').expect(200)).body.account.id;
  await Project.create({ _id: 'foreign-live', ownerId: other, name: 'Foreign Live' });

  const server = createServer();
  const io = new Server(server);
  const stop = registerLiveVisitors(io, undefined, 50);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  const open = projectId => connect(url, {
    auth: { projectId }, extraHeaders: { Cookie: cookie, Origin: origin },
    autoConnect: false, transports: ['websocket'], reconnection: false, forceNew: true
  });
  const foreign = open('foreign-live');
  const live = open('owner-live');
  try {
    const denied = new Promise(resolve => foreign.once('connect_error', resolve));
    foreign.connect();
    expect((await denied).message).toBe('Project access required');
    const connected = once(live, 'connect');
    live.connect();
    await connected;
    expect(io.sockets.adapter.rooms.has('project:owner-live')).toBe(true);
    const disconnected = once(live, 'disconnect');
    await form(browser, 'logout', {}).expect(204);
    await disconnected;
  } finally {
    foreign.disconnect();
    live.disconnect();
    stop();
    setIO(null);
    await io.close();
  }
});

test('runs the legacy assignment in dry-run and apply modes without changing events', async () => {
  const { mkdtemp, rm, writeFile } = require('node:fs/promises');
  const { tmpdir } = require('node:os');
  const { join } = require('node:path');
  const { promisify } = require('node:util');
  const { execFile } = require('node:child_process');
  const { Event } = require('../src/models/Event.model');
  const { Project } = require('../src/models/Project.model');
  const temporary = await mkdtemp(join(tmpdir(), 'trail-migration-'));
  try {
    await Event.create({
      projectId: 'legacy-site', eventId: 'original', eventType: 'page_view',
      sessionId: 's', userId: 'u', pageUrl: '/', timestamp: new Date()
    });
    const file = join(temporary, 'projects.json');
    await writeFile(file, JSON.stringify([{ projectId: 'legacy-site', ownerEmail: 'owner@example.test', name: 'Legacy' }]));
    const run = (...args) => promisify(execFile)('./node_modules/.bin/tsx', ['scripts/migrateProjects.js', file, ...args],
      { env: { ...process.env, MONGO_URI: mongo.getUri() } });
    await expect(promisify(execFile)('./node_modules/.bin/tsx', ['scripts/migrateProjects.js', file],
      { env: { ...process.env, MONGO_URI: '' } })).rejects.toMatchObject({ stderr: expect.stringContaining('Set MONGO_URI explicitly') });
    await run();
    expect(await Project.findById('legacy-site')).toBeNull();
    await run('--apply');
    await run('--apply');
    expect(await Project.countDocuments({ _id: 'legacy-site' })).toBe(1);
    expect(await Event.countDocuments({ projectId: 'legacy-site', eventId: 'original' })).toBe(1);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});
