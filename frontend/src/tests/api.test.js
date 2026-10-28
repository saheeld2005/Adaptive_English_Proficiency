// Tests for api.js, with fetch replaced by a fake so no server is needed.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api } from '../api';

function fakeResponse(status, body) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => (body === undefined ? Promise.reject(new Error('no body')) : Promise.resolve(body)),
  });
}

describe('api.js', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn();
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('prefixes /api and sends JSON', async () => {
    fetch.mockReturnValue(fakeResponse(200, { ok: true }));
    await api.post('/learn/review/complete', { answers: { 1: 'a' } });

    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe('/api/learn/review/complete');
    expect(options.method).toBe('POST');
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(options.body)).toEqual({ answers: { 1: 'a' } });
  });

  test('attaches the saved token', async () => {
    localStorage.setItem('token', 'abc123');
    fetch.mockReturnValue(fakeResponse(200, {}));
    await api.get('/progress');
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer abc123');
  });

  test('sends no Authorization header when logged out', async () => {
    fetch.mockReturnValue(fakeResponse(200, {}));
    await api.get('/tests');
    expect(fetch.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  test('turns an error response into an exception with the server message', async () => {
    fetch.mockReturnValue(fakeResponse(403, { error: 'Finish the previous lesson first' }));
    await expect(api.get('/learn/lessons/2')).rejects.toThrow('Finish the previous lesson first');
  });

  test('copes with an error response that has no JSON body', async () => {
    fetch.mockReturnValue(fakeResponse(500, undefined));
    await expect(api.get('/dashboard')).rejects.toThrow('Request failed');
  });
});
