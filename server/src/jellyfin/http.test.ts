import { describe, expect, it } from 'vitest';
import { JellyfinError } from './errors.js';
import { buildUrl, createJellyfinHttp } from './http.js';
import { TEST_API_KEY, TEST_BASE_URL, fakeClient, fakeFetch } from './testing/fake-fetch.js';

// The HTTP layer every Jellyfin call goes through (#13): the key only in the header, timeouts, bounded retry for
// GETs only, and a typed error for every failure.

async function failure(promise: Promise<unknown>): Promise<JellyfinError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof JellyfinError) {
      return error;
    }
    throw error;
  }
  throw new Error('expected the call to fail');
}

describe('the API key', () => {
  it('goes in the Authorization header and never in the address', async () => {
    const client = fakeClient(() => ({ json: { ok: true } }));
    await client.http.getJson('/Items', { userId: 'u1' });
    expect(client.calls[0].headers.authorization).toBe(
      `MediaBrowser Client="GGTV", Device="GGTV server", DeviceId="ggtv-server", Version="0.1.2", Token="${TEST_API_KEY}"`,
    );
    expect(client.calls[0].url).toBe(`${TEST_BASE_URL}/Items?userId=u1`);
    expect(client.calls[0].url).not.toContain(TEST_API_KEY);
  });

  it('is left out of an anonymous call', async () => {
    const client = fakeClient(() => ({ json: {} }));
    await client.http.send('POST', '/Users/AuthenticateByName', { body: { Username: 'a' }, anonymous: true });
    expect(client.calls[0].headers.authorization).not.toContain('Token=');
    expect(client.calls[0].headers['content-type']).toBe('application/json');
    expect(client.calls[0].body).toBe('{"Username":"a"}');
  });

  it('never appears in a log line or an error, even when every attempt fails', async () => {
    const client = fakeClient((call, index) => (index === 0 ? 'unreachable' : { status: 500, text: TEST_API_KEY }));
    const error = await failure(client.http.getJson('/Sessions', { activeWithinSeconds: 60 }));
    expect(error.kind).toBe('http');
    expect(client.logLines).toHaveLength(3);
    expect(client.logLines[0]).toMatch(/^jellyfin GET \/Sessions failed \(network\) after \d+ ms$/);
    expect(client.logLines[1]).toMatch(/^jellyfin GET \/Sessions 500 in \d+ ms$/);
    for (const line of [...client.logLines, error.message, error.endpoint]) {
      expect(line).not.toContain(TEST_API_KEY);
      expect(line).not.toContain('activeWithinSeconds');
    }
  });
});

describe('retry', () => {
  it('retries a GET after a 5xx answer and returns the next good answer', async () => {
    const client = fakeClient((call, index) => (index === 0 ? { status: 503 } : { json: { Version: '12.4.0' } }));
    await expect(client.http.getJson('/System/Info/Public')).resolves.toEqual({ Version: '12.4.0' });
    expect(client.calls).toHaveLength(2);
  });

  it('stops after the bounded number of attempts with an http error', async () => {
    const client = fakeClient(() => ({ status: 503 }));
    const error = await failure(client.http.getJson('/Items'));
    expect(client.calls).toHaveLength(3);
    expect(error.kind).toBe('http');
    expect(error.status).toBe(503);
    expect(error.endpoint).toBe('GET /Items');
  });

  it('does not retry a 4xx answer', async () => {
    const client = fakeClient(() => ({ status: 404 }));
    const error = await failure(client.http.getJson('/Items'));
    expect(client.calls).toHaveLength(1);
    expect(error.status).toBe(404);
  });

  it('never retries a POST or a DELETE', async () => {
    const client = fakeClient(() => ({ status: 503 }));
    expect((await failure(client.http.send('POST', '/Playlists'))).status).toBe(503);
    expect((await failure(client.http.send('DELETE', '/Videos/ActiveEncodings'))).status).toBe(503);
    expect(client.calls.map((call) => call.method)).toEqual(['POST', 'DELETE']);
  });

  it('retries an unreachable server and then reports a network error', async () => {
    const client = fakeClient(() => 'unreachable');
    const error = await failure(client.http.getText('/Videos/x/master.m3u8'));
    expect(client.calls).toHaveLength(3);
    expect(error.kind).toBe('network');
    expect(error.status).toBeNull();
  });

  it('times out an attempt that never answers', async () => {
    const client = fakeClient(() => 'hang');
    const error = await failure(client.http.getJson('/Items'));
    expect(error.kind).toBe('timeout');
    expect(error.message).toBe('GET /Items: no answer within 50 ms');
    expect(client.calls).toHaveLength(3);
  });

  it('retries a GET after a 429 answer and returns the next good answer', async () => {
    const client = fakeClient((call, index) => (index === 0 ? { status: 429 } : { json: { ok: true } }));
    await expect(client.http.getJson('/Items')).resolves.toEqual({ ok: true });
    expect(client.calls).toHaveLength(2);
  });

  it('waits longer before each retry', async () => {
    const times: number[] = [];
    const fake = fakeFetch(() => {
      times.push(Date.now());
      return { status: 503 };
    });
    const http = createJellyfinHttp({
      baseUrl: TEST_BASE_URL,
      apiKey: TEST_API_KEY,
      clientVersion: '0.1.2',
      retryDelayMs: 20,
      fetch: fake.fetch,
    });
    expect((await failure(http.getJson('/Items'))).status).toBe(503);
    expect(times).toHaveLength(3);
    // The waits are 20 ms, then 40 ms; a timer may fire a millisecond or two early by the clock.
    expect(times[1] - times[0]).toBeGreaterThanOrEqual(18);
    expect(times[2] - times[1]).toBeGreaterThanOrEqual(38);
  });
});

describe('answers', () => {
  it('treats an empty or non-JSON answer to a GET as a contract error, never as an empty result', async () => {
    for (const text of ['', 'not json']) {
      const client = fakeClient(() => ({ text }));
      const error = await failure(client.http.getJson('/Items'));
      expect(error.kind).toBe('contract');
      expect(error.message).toBe('GET /Items: the answer is not valid JSON');
    }
  });

  it('resolves a send with no body to null and one with JSON to the parsed value', async () => {
    const empty = fakeClient(() => ({ status: 204 }));
    await expect(empty.http.send('DELETE', '/Playlists/p1/Items')).resolves.toBeNull();
    const json = fakeClient(() => ({ json: { Id: 'p1' } }));
    await expect(json.http.send('POST', '/Playlists', { body: { Name: 'x' } })).resolves.toEqual({ Id: 'p1' });
  });

  it('reports an address that is not a URL as a network error without calling fetch', async () => {
    let called = false;
    const http = createJellyfinHttp({
      baseUrl: 'not a url',
      apiKey: TEST_API_KEY,
      clientVersion: '0.1.2',
      fetch: async () => {
        called = true;
        return new Response('{}');
      },
    });
    const error = await failure(http.getJson('/Items'));
    expect(error.kind).toBe('network');
    expect(called).toBe(false);
  });

  it('refuses an address without http:// or https://, without calling fetch', async () => {
    const message = 'the Jellyfin address is not a valid http:// or https:// address';
    for (const baseUrl of ['jellyfin:8096', 'localhost:8096', 'ftp://host:8096', '192.168.1.5:8096', '']) {
      const fake = fakeFetch(() => ({ json: {} }));
      const http = createJellyfinHttp({ baseUrl, apiKey: TEST_API_KEY, clientVersion: '0.1.2', fetch: fake.fetch });
      const read = await failure(http.getJson('/Items'));
      expect(read.kind).toBe('network');
      expect(read.message).toBe(`GET /Items: ${message}`);
      const write = await failure(http.send('POST', '/Playlists'));
      expect(write.message).toBe(`POST /Playlists: ${message}`);
      expect(fake.calls).toHaveLength(0);
    }
  });

  it('still answers when the log throws', async () => {
    const fake = fakeFetch(() => ({ json: { ok: true } }));
    const http = createJellyfinHttp({
      baseUrl: TEST_BASE_URL,
      apiKey: TEST_API_KEY,
      clientVersion: '0.1.2',
      log: () => {
        throw new Error('the log is broken');
      },
      fetch: fake.fetch,
    });
    await expect(http.getJson('/Items')).resolves.toEqual({ ok: true });
    expect(fake.calls).toHaveLength(1);
  });

  it('refuses an API key or version a header cannot carry, before any call and without the key in the error', () => {
    const fake = fakeFetch(() => ({ json: {} }));
    const create =
      (apiKey: string, clientVersion = '0.1.2') =>
      () =>
        createJellyfinHttp({ baseUrl: TEST_BASE_URL, apiKey, clientVersion, fetch: fake.fetch });
    expect(create('abc\ndef')).toThrow("configuration: the Jellyfin API key holds a character a header can't carry");
    expect(create('abc"def')).toThrow(JellyfinError);
    expect(create('abc\u00e9')).toThrow(JellyfinError);
    expect(create(TEST_API_KEY, '0.1.2\r')).toThrow("GGTV's version holds a character a header can't carry");
    expect(fake.calls).toHaveLength(0);
  });

  it('refuses a device id or token a header cannot carry, without calling Jellyfin', async () => {
    const client = fakeClient(() => ({ json: {} }));
    const unsafeToken = client.http.send('POST', '/Sessions/Logout', { accessToken: 'a"b' });
    await expect(unsafeToken).rejects.toMatchObject({ kind: 'contract', endpoint: 'POST /Sessions/Logout' });
    const unsafeDevice = client.http.send('POST', '/Users/AuthenticateByName', { anonymous: true, deviceId: 'd\n1' });
    await expect(unsafeDevice).rejects.toMatchObject({ kind: 'contract' });
    expect(client.calls).toHaveLength(0);
  });
});

describe('buildUrl', () => {
  it('joins lists with commas, skips unset values and keeps a path prefix', () => {
    expect(
      buildUrl('http://host:8096/jellyfin/', '/Items', {
        fields: ['Overview', 'Genres'],
        limit: 5,
        recursive: true,
        parentId: undefined,
        seriesId: null,
      }),
    ).toBe('http://host:8096/jellyfin/Items?fields=Overview%2CGenres&limit=5&recursive=true');
  });

  it('throws for an address without http:// or https://, and builds one with either', () => {
    for (const baseUrl of ['jellyfin:8096', 'localhost:8096', 'ftp://host:8096']) {
      expect(() => buildUrl(baseUrl, '/Items')).toThrow('not a valid http:// or https:// address');
    }
    expect(buildUrl('https://jellyfin.example/', '/Items')).toBe('https://jellyfin.example/Items');
    expect(buildUrl(' HTTP://host:8096 ', '/Items')).toBe('http://host:8096/Items');
  });

  it('keeps a query the path already carries', () => {
    expect(buildUrl('http://host:8096', '/Videos/x/main.m3u8?DeviceId=d', { start: 0 })).toBe(
      'http://host:8096/Videos/x/main.m3u8?DeviceId=d&start=0',
    );
  });
});
