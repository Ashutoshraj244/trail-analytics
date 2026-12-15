/* global window */
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { createServer } = require('node:http');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { once } = require('node:events');
const { readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const repo = resolve(__dirname, '../..');
const backend = repo + '/backend';
const { chromium } = require('playwright-core');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { Server } = require('socket.io');
const password = randomBytes(20).toString('base64url');
const email = 'smoke@example.test';
const frontend = resolve(repo, 'frontend');
let dashboard, dashboardServer, nextApp;
const api = 'http://127.0.0.1:4100/api';
let mongodb, browser, sockets, stopLive;

async function seed(projectId, path) {
  const now = Date.now();
  const visits = ['/', path].map((pageUrl, i) => ({
    projectId, eventId: 'smoke-event-' + i, userId: 'smoke-user', sessionId: 'chapter 1/section%20',
    pageUrl, timestamp: now + i, eventType: 'page_view'
  }));
  visits.push({
    ...visits[0], eventId: 'smoke-click', eventType: 'click',
    metadata: { coordinateSpace: 'viewport', x: 30, y: 50, viewportWidth: 100, viewportHeight: 100 }
  });
  const reply = await fetch(api + '/events', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(visits)
  });
  assert.equal(reply.status, 202);
  assert.equal((await reply.json()).accepted, 3);
}

async function main() {
  nextApp = require(resolve(frontend, 'node_modules/next'))({ dir: frontend, dev: false });
  await nextApp.prepare();
  dashboardServer = createServer(nextApp.getRequestHandler());
  dashboardServer.listen(0, '127.0.0.1');
  await once(dashboardServer, 'listening');
  dashboard = 'http://127.0.0.1:' + dashboardServer.address().port;
  mongodb = await MongoMemoryReplSet.create();
  process.env.MONGO_URI = mongodb.getUri();
  process.env.NODE_ENV = 'development'; // The isolated API uses HTTP loopback.
  process.env.CLIENT_ORIGIN = dashboard;
  process.env.GEMINI_API_KEY = ''; // Also prevents dotenv from loading a provider key.
  const { createApp } = require(backend + '/src/app.js');
  const { connectDB } = require(backend + '/src/config/db.js');
  const { registerLiveVisitors } = require(backend + '/src/sockets/liveVisitors.js');
  await connectDB();
  const { register } = require(backend + '/src/services/auth.service.js');
  const { Account } = require(backend + '/src/models/Account.model.js');
  const { Project } = require(backend + '/src/models/Project.model.js');
  await register({ email, name: 'Smoke test', password });
  const owner = await Account.findOne({ email });
  await Project.create(['demo-project', 'smoke-project-b', 'departure-fixture'].map(id => ({
    _id: id, name: id, ownerId: owner._id
  })));
  const server = createServer(createApp());
  sockets = new Server(server, { cors: { origin: dashboard } });
  stopLive = registerLiveVisitors(sockets, undefined, 250);
  server.listen(4100, '127.0.0.1');
  await once(server, 'listening');

  await seed('demo-project', '/pricing');
  await seed('smoke-project-b', '/other');
  const tools = await promisify(execFile)(backend + '/node_modules/.bin/tsx', ['scripts/testTools.js'], { cwd: backend });
  assert.match(tools.stdout, /Found 1 clicks/);
  assert.equal(tools.stderr, '');
  console.log('Standalone analytics tool diagnostic passed against isolated data');
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true });
  const page = await browser.newPage({ acceptDownloads: true });
  page.setDefaultTimeout(15000);
  const appErrors = [];
  page.on('pageerror', error => appErrors.push(error.message));
  await page.context().route('**/*', route => {
    const origin = new URL(route.request().url()).origin;
    return origin === dashboard || origin === new URL(api).origin ? route.continue() : route.abort();
  });
  await page.goto(dashboard);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('heading', { name: 'Sign in to Trail' }).waitFor();
  assert.ok(await dialog.evaluate(element => window.getComputedStyle(element, '::backdrop').backdropFilter.includes('blur')));
  await page.route('**/api/analytics/overview?**', route => route.abort());
  await dialog.getByLabel('Email').fill(email);
  await dialog.getByLabel('Password').fill(password);
  await dialog.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByText("Couldn't load the overview").waitFor();
  await page.unroute('**/api/analytics/overview?**');
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByText('Total sessions', { exact: true }).waitFor();
  console.log('Account sign-in and overview recovery passed');

  await page.getByRole('link', { name: 'Sessions', exact: true }).first().click();
  await page.getByText('chapter …', { exact: true }).waitFor();
  await page.getByText('chapter …', { exact: true }).click();
  await page.getByText('chapter 1/section%20', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Sessions', exact: true }).first().click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export', exact: true }).click()
  ]);
  assert.equal(download.suggestedFilename(), 'sessions.csv');
  assert.match(await readFile(await download.path(), 'utf8'), /chapter 1\/section%20/);
  console.log('Session detail, timeline, and authenticated download passed');

  await page.getByRole('link', { name: 'Users', exact: true }).first().click();
  await page.getByText('smoke-us…', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Pages', exact: true }).first().click();
  await page.getByText('/pricing', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Heatmaps', exact: true }).first().click();
  await page.locator('select').filter({ has: page.locator('option[value="/"]') }).selectOption('/');
  await page.getByText('1 clicks captured', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Funnels', exact: true }).first().click();
  await page.getByText('0% drop-off to next step', { exact: true }).waitFor();
  await page.getByPlaceholder('/next-step').first().fill('/');
  const [funnelReply] = await Promise.all([
    page.waitForResponse(reply => reply.url().includes('/analytics/funnel') && reply.status() === 200),
    page.getByRole('button', { name: 'Analyze funnel' }).click()
  ]);
  assert.deepEqual((await funnelReply.json()).funnel.map(step => step.sessions), [1, 0, 0]);
  console.log('Visitors, page analytics, heatmap, and repeated-step funnel passed');

  await page.getByRole('link', { name: 'Live', exact: true }).first().click();
  await page.getByText('Live — connected').waitFor();
  await page.addScriptTag({ path: repo + '/tracker-sdk/tracker.js' });
  await page.evaluate(async endpoint => {
    window.Analytics.init({ projectId: 'demo-project', apiUrl: endpoint, trackPerformance: false });
    window.Analytics.track('browser_smoke');
    await window.Analytics.flush();
  }, api + '/events');
  await page.getByText('browser smoke', { exact: true }).waitFor();

  await page.getByRole('combobox', { name: 'Select project' }).selectOption('smoke-project-b');
  await page.getByText('Live — connected').waitFor();
  await page.getByText('Waiting for activity').waitFor();
  assert.equal(await page.getByText('browser smoke', { exact: true }).count(), 0);
  console.log('Real tracker ingestion, live feed, and project switch isolation passed');

  await page.route('**/api/insights/smoke-project-b?**', route => route.abort());
  await page.getByRole('link', { name: 'Insights', exact: true }).first().click();
  await page.getByText('Could not load insights', { exact: true }).waitFor();
  await page.unroute('**/api/insights/smoke-project-b?**');
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await page.getByText('No insights yet', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Run Analysis', exact: true }).click();
  await page.getByText('Insights provider is not configured', { exact: true }).waitFor();
  // Navigate away from a fresh page to check that Chromium sends the unload request.
  const tracked = await browser.newPage();
  await tracked.goto(dashboard);
  await tracked.addScriptTag({ path: resolve(repo, 'tracker-sdk/tracker.js') });
  await tracked.evaluate(async endpoint => {
    window.Analytics.init({ projectId: 'departure-fixture', apiUrl: endpoint, trackPerformance: false, flushInterval: 60000 });
    await window.Analytics.flush();
    window.Analytics.track('session_start', { browser: { family: 'invalid' } });
    window.Analytics.track('valid_neighbor');
    // After the pair is rejected, the tracker retries each event on its own.
    await window.Analytics.flush();
    await window.Analytics.flush();
    await window.Analytics.flush();
    window.Analytics.track('last_action');
  }, api + '/events');
  await tracked.goto('about:blank');
  const events = mongoose.connection.collection('events');
  const match = { projectId: 'departure-fixture', eventType: { $in: ['last_action', 'page_leave'] } };
  const until = Date.now() + 5000;
  while (await events.countDocuments(match) < 2 && Date.now() < until) {
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(await events.countDocuments({ projectId: 'departure-fixture', eventType: 'valid_neighbor' }), 1);
  assert.equal(await events.countDocuments({ projectId: 'departure-fixture', eventType: 'session_start' }), 1);
  assert.deepEqual((await events.distinct('eventType', match)).sort(), ['last_action', 'page_leave']);
  console.log('Cross-origin unload stored the final action and page leave');
  await page.getByRole('link', { name: 'Projects', exact: true }).first().click();
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Project name').fill('Browser project');
  await page.getByLabel('Website URL').fill('https://example.test');
  await page.getByRole('button', { name: 'Create project' }).click();
  const snippet = page.getByRole('textbox', { name: 'Tracking snippet' });
  await snippet.waitFor();
  assert.match(await snippet.inputValue(), /"projectId":"[A-Za-z0-9_-]{43}"/);
  await page.getByLabel('Project name').fill('Updated browser project');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await page.getByRole('status').getByText('Project saved.').waitFor();
  await page.getByRole('button', { name: 'Archive project', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm archive' }).click();
  await page.waitForFunction(() => !Array.from(window.document.querySelectorAll('option'))
    .some(option => option.textContent === 'Updated browser project'));
  await page.getByRole('button', { name: 'Sign out' }).click();
  await dialog.getByRole('heading', { name: 'Sign in to Trail' }).waitFor();
  console.log('Project creation, snippet, settings, archive, and sign-out passed');
  assert.deepEqual(appErrors, []);
  console.log('Query failure recovery and disabled-provider message passed');
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close();
  stopLive?.();
  if (sockets) await sockets.close();
  await mongoose.disconnect();
  await mongodb?.stop();
  if (dashboardServer?.listening) await new Promise(done => dashboardServer.close(done));
  await nextApp?.close();
});
