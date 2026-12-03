import { createServer } from 'node:http';
import { once } from 'node:events';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { createDashboardAccess } from '../src/middleware/dashboardAccess';
import { registerLiveVisitors, broadcastNewEvent } from '../src/sockets/liveVisitors';
import { setIO } from '../src/sockets/io';

test('authenticates a live socket and joins only its authenticated project room', async () => {
  const http = createServer();
  const io = new Server(http);
  const alpha = 'alpha_fixture_token_01234567890123';
  const beta = 'beta_fixture_token_012345678901234';
  const stop = registerLiveVisitors(io, createDashboardAccess({ alpha, beta }));
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const url = 'http://127.0.0.1:' + http.address().port;
  const clients = [undefined, alpha, beta].map(token => connect(url, {
    auth: { token }, autoConnect: false, reconnection: false, forceNew: true
  }));
  const [anonymous, alphaClient, betaClient] = clients;
  try {
    const unauthorized = new Promise(resolve => anonymous.once('connect_error', resolve));
    anonymous.connect();
    expect((await unauthorized).message).toBe('Dashboard token required');

    const connected = Promise.all([alphaClient, betaClient].map(client => once(client, 'connect')));
    alphaClient.connect();
    betaClient.connect();
    await connected;

    expect(io.sockets.adapter.rooms.get('project:alpha')).toEqual(new Set([alphaClient.id]));
    expect(io.sockets.adapter.rooms.get('project:beta')).toEqual(new Set([betaClient.id]));
    const alphaEvent = once(alphaClient, 'event:new');
    const betaEvent = once(betaClient, 'event:new');
    broadcastNewEvent(io, { projectId: 'alpha', sessionId: 'first' });
    broadcastNewEvent(io, { projectId: 'beta', sessionId: 'second' });
    expect((await alphaEvent)[0]).toMatchObject({ projectId: 'alpha' });
    expect((await betaEvent)[0]).toMatchObject({ projectId: 'beta' });
  } finally {
    for (const client of clients) client.disconnect();
    stop();
    setIO(null);
    await io.close();
  }
});

test('polls without overlap, recovers from a database error and stops cleanly', async () => {
  const { sessionRepository } = require('../src/repositories/session.repository');
  const { logger } = require('../src/utils/logger');
  jest.useFakeTimers();
  let rejectCount;
  const count = jest.spyOn(sessionRepository, 'countActiveSince').mockImplementationOnce(
    () => new Promise((_, reject) => { rejectCount = reject; })
  ).mockResolvedValue(3);
  const warn = jest.spyOn(logger, 'warn').mockImplementation(() => {});
  const emit = jest.fn();
  const fakeIO = {
    use: jest.fn(), on: jest.fn(), to: () => ({ emit }),
    sockets: { adapter: { rooms: new Map([['project:alpha', new Set(['socket'])]]) } }
  };
  const stop = registerLiveVisitors(fakeIO);
  try {
    await jest.advanceTimersByTimeAsync(20_000);
    expect(count).toHaveBeenCalledTimes(1);
    rejectCount(new Error('simulated database failure'));
    await jest.advanceTimersByTimeAsync(5000);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith('live:count', { projectId: 'alpha', count: 3 });
    stop();
    await jest.advanceTimersByTimeAsync(20_000);
    expect(count).toHaveBeenCalledTimes(2);
  } finally {
    stop();
    setIO(null);
    jest.restoreAllMocks();
    jest.useRealTimers();
  }
});
