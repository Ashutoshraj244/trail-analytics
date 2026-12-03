import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

const source = readFileSync(resolve(__dirname, '../../tracker-sdk/tracker.js'), 'utf8');
const response = (status, retryAfter) => ({ ok: status < 300, status, headers: { get: () => retryAfter } });

function setup({ fetch = jest.fn().mockResolvedValue(response(202)), sendBeacon = jest.fn(), batchSize = 200, storageUnavailable = false, trackClicks = false, storage = new Map(), projectId = 'example', search = '', referrer = '', sdkConfig = {} } = {}) {
  const listeners = {};
  const documentListeners = {};
  let now = Date.now();
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const window = {
    localStorage: {
      getItem(key) {
        if (storageUnavailable) throw new Error('storage blocked');
        return storage.get(key);
      },
      setItem(key, value) {
        if (storageUnavailable) throw new Error('storage blocked');
        storage.set(key, value);
      }
    },
    innerWidth: 1000, innerHeight: 800,
    location: { pathname: '/', search, href: 'https://example.test/' },
    addEventListener: (name, handler) => { listeners[name] = handler; }
  };
  runInNewContext(source, {
    window, document: { referrer, addEventListener(name, handler) { documentListeners[name] = handler; } }, Date: Clock, fetch,
    navigator: { sendBeacon }, screen: {}, history: { pushState() {}, replaceState() {} },
    TextEncoder, AbortController, URL, URLSearchParams, Blob, setTimeout, clearTimeout, setInterval: jest.fn()
  });
  const sdk = window.Analytics;
  sdk.init({ projectId, batchSize, trackPerformance: false, trackClicks, trackScrollDepth: false, trackRageClicks: false, trackDeadClicks: false, ...sdkConfig });
  return {
    sdk, fetch, listeners, documentListeners, sendBeacon, window,
    advance: milliseconds => { now += milliseconds; }
  };
}

test('preserves event IDs across network errors and Retry-After backoff', async () => {
  const fetch = jest.fn().mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(response(429, '3')).mockResolvedValueOnce(response(202));
  const { sdk, advance } = setup({ fetch });
  await sdk.flush();
  await sdk.flush();
  expect(fetch).toHaveBeenCalledTimes(1);
  advance(1000);
  await sdk.flush();
  advance(2999);
  await sdk.flush();
  expect(fetch).toHaveBeenCalledTimes(2);
  advance(1);
  await sdk.flush();
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(new Set(fetch.mock.calls.map(([, options]) => options.body)).size).toBe(1);
});

test('uses keepalive fetch when the browser rejects the unload beacon', async () => {
  const { fetch, listeners, sendBeacon } = setup({ sendBeacon: jest.fn().mockReturnValue(false), sdkConfig: { apiUrl: '/api/events' } });
  listeners.pagehide();
  await Promise.resolve();
  expect(sendBeacon).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][1].keepalive).toBe(true);
  expect(JSON.parse(fetch.mock.calls[0][1].body).map(event => event.eventType)).toContain('page_leave');
});

test('bounds queue and payload size during a slow request', async () => {
  let resolveFirst;
  const fetch = jest.fn().mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }))
    .mockResolvedValue(response(202));
  const { sdk } = setup({ fetch });
  const first = sdk.flush();
  for (let index = 0; index < 600; index++) sdk.track('custom', { value: 'é'.repeat(500) });
  sdk.track('oversize', { value: 'é'.repeat(50000) });
  expect(fetch).toHaveBeenCalledTimes(1);
  resolveFirst(response(202));
  await first;
  for (let index = 0; index < 30; index++) await sdk.flush();
  const batches = fetch.mock.calls.map(([, options]) => options.body);
  expect(batches.reduce((total, body) => total + JSON.parse(body).length, 0)).toBe(500);
  for (const payload of batches) {
    expect(Buffer.byteLength(payload)).toBeLessThanOrEqual(48 * 1024);
    expect(JSON.parse(payload).length).toBeLessThanOrEqual(200);
  }
});

test('starts a new session before recording the next interaction after idle time', async () => {
  const { sdk, fetch, advance } = setup();
  await sdk.flush();
  advance(30 * 60 * 1000);
  sdk.track('custom');
  await sdk.flush();
  const original = JSON.parse(fetch.mock.calls[0][1].body);
  const renewed = JSON.parse(fetch.mock.calls[1][1].body);
  expect(renewed.map(event => event.eventType)).toEqual(['session_start', 'custom']);
  expect(renewed[1].sessionId).toBe(renewed[0].sessionId);
  expect(renewed[1].sessionId).not.toBe(original[0].sessionId);
  expect(renewed[1].userId).toBe(original[0].userId);
});

test('attributes SPA departure and dwell time to the previous path with storage disabled', async () => {
  const { sdk, fetch, listeners, window, advance } = setup({ storageUnavailable: true });
  advance(4200);
  window.location.pathname = '/next';
  listeners.popstate();
  listeners.popstate();
  await sdk.flush();
  const batch = JSON.parse(fetch.mock.calls[0][1].body);
  expect(batch.map(event => [event.eventType, event.pageUrl])).toEqual([
    ['session_start', '/'], ['page_view', '/'], ['page_leave', '/'], ['page_view', '/next']
  ]);
  expect(batch[2].metadata.timeOnPageSeconds).toBe(4);
  expect(new Set(batch.map(event => event.userId)).size).toBe(1);
  expect(new Set(batch.map(event => event.sessionId)).size).toBe(1);
  expect(batch[0].sessionId).toBeTruthy();
  expect(batch[0].userId).toBeTruthy();
});

test('captures viewport clicks after scrolling', async () => {
  const { sdk, fetch, documentListeners } = setup({ trackClicks: true });
  documentListeners.click({
    pageX: 500, pageY: 2200, clientX: 500, clientY: 200,
    target: { nodeType: 1, tagName: 'BUTTON', textContent: 'click' }
  });
  await sdk.flush();
  const click = JSON.parse(fetch.mock.calls[0][1].body).find(event => event.eventType === 'click');
  expect(click.metadata).toMatchObject({ x: 500, y: 200, coordinateSpace: 'viewport' });
});

test('isolates browser identifiers by project while sharing a project across loads', async () => {
  const storage = new Map();
  async function firstEvent(projectId) {
    const { sdk, fetch } = setup({ storage, projectId });
    await sdk.flush();
    return JSON.parse(fetch.mock.calls[0][1].body)[0];
  }
  const a = await firstEvent('a');
  const b = await firstEvent('b');
  const repeat = await firstEvent('a');
  expect(b.userId).not.toBe(a.userId);
  expect(b.sessionId).not.toBe(a.sessionId);
  expect(repeat.userId).toBe(a.userId);
  expect(repeat.sessionId).toBe(a.sessionId);
  expect(repeat.eventType).toBe('page_view');
});

test('omits query strings and click text by default and redacts referrer parameters', async () => {
  const { sdk, fetch, documentListeners } = setup({
    trackClicks: true, search: '?search=private',
    referrer: 'https://origin.test/page?private=value#detail'
  });
  documentListeners.click({
    clientX: 50, clientY: 100,
    target: { nodeType: 1, tagName: 'BUTTON', textContent: 'private text' }
  });
  await sdk.flush();
  const events = JSON.parse(fetch.mock.calls[0][1].body);
  expect(events.map(event => event.pageUrl)).toEqual(['/', '/', '/']);
  expect(events[0].metadata.referrer).toBe('https://origin.test/page');
  expect(events[2].metadata).not.toHaveProperty('text');
});

test('retains explicitly allowed query names in a stable order', async () => {
  const { sdk, fetch } = setup({
    search: '?z=last&private=yes&a=first', sdkConfig: { queryAllowlist: ['z', 'a'] }
  });
  await sdk.flush();
  const events = JSON.parse(fetch.mock.calls[0][1].body);
  expect(events.map(event => event.pageUrl)).toEqual(['/?a=first&z=last', '/?a=first&z=last']);
});

test('uses credentialless keepalive for a cross-origin departure', async () => {
  const { listeners, fetch, sendBeacon } = setup({ sendBeacon: jest.fn(() => true) });
  listeners.pagehide();
  expect(sendBeacon).not.toHaveBeenCalled();
  expect(fetch.mock.calls[0][1]).toMatchObject({ credentials: 'omit', keepalive: true });
});

test('isolates permanent record failures without losing valid neighbors or changing IDs', async () => {
  const delivered = [];
  const fetch = jest.fn(async (_url, { body }) => {
    const events = JSON.parse(body);
    if (events.some(event => event.eventType === 'invalid')) return response(400);
    delivered.push(...events);
    return response(202);
  });
  const { sdk } = setup({ fetch });
  sdk.track('invalid');
  sdk.track('valid');
  await sdk.flush();
  const initial = JSON.parse(fetch.mock.calls[0][1].body);
  for (let i = 0; i < 8; i++) await sdk.flush();
  expect(delivered.map(e => e.eventId)).toEqual(initial.filter(e => e.eventType !== 'invalid').map(e => e.eventId));
  expect(fetch.mock.calls.length).toBeLessThanOrEqual(2 * initial.length - 1);
});

test('drops an individually oversized record even with available queue capacity', async () => {
  const { sdk, fetch } = setup();
  sdk.track('large', { data: 'é'.repeat(50000) });
  sdk.track('small');
  await sdk.flush();
  expect(JSON.parse(fetch.mock.calls[0][1].body).map(e => e.eventType)).toEqual(['session_start', 'page_view', 'small']);
});
