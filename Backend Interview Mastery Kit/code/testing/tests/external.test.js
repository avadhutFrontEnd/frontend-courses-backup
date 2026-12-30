// #region external
import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import http from 'node:http';
import { once } from 'node:events';
import { getWeather } from '../weather.js';

test('maps the response', async () => {
  const fetchFn = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ temp_c: 31 }) });
  await expect(getWeather('New Delhi', { fetchFn })).resolves.toEqual({ city: 'New Delhi', celsius: 31 });
  expect(fetchFn.mock.calls[0][0]).toContain('city=New%20Delhi');
});

test('fails clearly when the service answers 503', async () => {
  const fetchFn = jest.fn().mockResolvedValue({ ok: false, status: 503 });
  await expect(getWeather('Pune', { fetchFn })).rejects.toThrow('503');
});

// A real local server is closer to production than a mock: it can prove that the timeout works
let server;
beforeEach(async () => {
  server = http.createServer(() => {}); // accepts the request and never answers
  server.listen(0);
  await once(server, 'listening');
});
afterEach(() => { server.closeAllConnections(); server.close(); });

test('gives up when the service hangs', async () => {
  const fetchFn = (url, options) => fetch(`http://127.0.0.1:${server.address().port}`, options);
  await expect(getWeather('Pune', { fetchFn, timeoutMs: 50 })).rejects.toMatchObject({ name: 'TimeoutError' });
});
// #endregion
