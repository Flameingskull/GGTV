import { describe, expect, it } from 'vitest';
import { getSystemInfo, getUsers, signIn, signOut } from './auth.js';
import { JellyfinError } from './errors.js';
import { TEST_API_KEY, fakeClient } from './testing/fake-fetch.js';
import { fixtureJson, withoutField } from './testing/fixtures.js';

// Contract tests for sign-in, users and the server's identity, against answers recorded from Jellyfin 12.4.0 (#13).
// Each "fails when" test deletes one field the code relies on and expects a contract error naming it.

describe('signIn', () => {
  it('reads the user and their token, and sends the name and password without the API key', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('sign-in.json') }));
    const result = await signIn(client.http, 'viewer-one', 'secret', 'ggtv-gui-1');
    expect(result).toEqual({
      user: { id: 'b0000000000000000000000000000002', name: 'viewer-one', isAdministrator: false },
      accessToken: 'made-up-access-token-0001',
    });
    expect(client.calls[0].method).toBe('POST');
    expect(client.calls[0].url).toBe('http://jellyfin.test:8096/Users/AuthenticateByName');
    expect(client.calls[0].body).toBe('{"Username":"viewer-one","Pw":"secret"}');
    expect(client.calls[0].headers.authorization).not.toContain('Token=');
    expect(client.logLines.join('\n')).not.toContain('secret');
  });

  it('reports a wrong password as an http error with status 401, sent once', async () => {
    const client = fakeClient(() => ({ status: 401, text: 'Error processing request.' }));
    const error = await signIn(client.http, 'viewer-one', 'wrong', 'ggtv-gui-1').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(JellyfinError);
    expect(error).toMatchObject({ kind: 'http', status: 401 });
    expect(client.calls).toHaveLength(1);
  });

  it.each(['AccessToken', 'User', 'User.Id', 'User.Name', 'User.Policy', 'User.Policy.IsAdministrator'])(
    'fails when %s is missing',
    async (path) => {
      const client = fakeClient(() => ({ json: withoutField(fixtureJson('sign-in.json'), path) }));
      await expect(signIn(client.http, 'viewer-one', 'secret', 'ggtv-gui-1')).rejects.toMatchObject({
        kind: 'contract',
        message: `POST /Users/AuthenticateByName: response.${path} is missing`,
      });
    },
  );
});

describe('signIn devices', () => {
  it('sends each sign-in with its own device id, so a second sign-in never ends the first', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('sign-in.json') }));
    await signIn(client.http, 'viewer-one', 'secret', 'ggtv-gui-1');
    await signIn(client.http, 'viewer-one', 'secret', 'ggtv-gui-2');
    expect(client.calls[0].headers.authorization).toContain('DeviceId="ggtv-gui-1"');
    expect(client.calls[1].headers.authorization).toContain('DeviceId="ggtv-gui-2"');
    expect(client.calls[1].headers.authorization).not.toContain('ggtv-server');
  });

  it('refuses an empty device id without calling Jellyfin', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('sign-in.json') }));
    await expect(signIn(client.http, 'viewer-one', 'secret', ' ')).rejects.toThrow(RangeError);
    expect(client.calls).toHaveLength(0);
  });
});

describe('signOut', () => {
  it('ends the session with the token of the person, never the API key, sent once', async () => {
    const client = fakeClient(() => ({ status: 204 }));
    await expect(signOut(client.http, 'made-up-access-token-0001')).resolves.toBeUndefined();
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0].method).toBe('POST');
    expect(client.calls[0].url).toBe('http://jellyfin.test:8096/Sessions/Logout');
    expect(client.calls[0].headers.authorization).toContain('Token="made-up-access-token-0001"');
    expect(client.calls[0].headers.authorization).not.toContain(TEST_API_KEY);
  });

  it('reports a refused sign-out as an http error, never retried', async () => {
    const client = fakeClient(() => ({ status: 401 }));
    await expect(signOut(client.http, 'made-up-access-token-0001')).rejects.toMatchObject({
      kind: 'http',
      status: 401,
    });
    expect(client.calls).toHaveLength(1);
  });
});

describe('getUsers', () => {
  it('reads every user and who is an administrator', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('users.json') }));
    const users = await getUsers(client.http);
    expect(users).toEqual([
      { id: 'b0000000000000000000000000000001', name: 'admin-one', isAdministrator: true },
      { id: 'b0000000000000000000000000000002', name: 'viewer-one', isAdministrator: false },
    ]);
    expect(client.calls[0].url).toBe('http://jellyfin.test:8096/Users');
  });

  it('reads no users as an empty list, and a non-list as a contract error', async () => {
    await expect(getUsers(fakeClient(() => ({ json: [] })).http)).resolves.toEqual([]);
    await expect(getUsers(fakeClient(() => ({ json: {} })).http)).rejects.toMatchObject({
      kind: 'contract',
      message: 'GET /Users: response is not a list',
    });
  });

  it.each(['1.Id', '1.Name', '1.Policy.IsAdministrator'])('fails when %s is missing', async (path) => {
    const client = fakeClient(() => ({ json: withoutField(fixtureJson('users.json'), path) }));
    const where = path.replace(/^1/, 'response[1]');
    await expect(getUsers(client.http)).rejects.toMatchObject({ message: `GET /Users: ${where} is missing` });
  });
});

describe('getSystemInfo', () => {
  it('reads the server id, name and version', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('system-info.json') }));
    await expect(getSystemInfo(client.http)).resolves.toEqual({
      id: 'f0000000000000000000000000000001',
      serverName: 'Example Server',
      version: '12.4.0',
    });
  });

  it.each(['Id', 'ServerName', 'Version'])('fails when %s is missing', async (path) => {
    const client = fakeClient(() => ({ json: withoutField(fixtureJson('system-info.json'), path) }));
    await expect(getSystemInfo(client.http)).rejects.toMatchObject({
      kind: 'contract',
      message: `GET /System/Info/Public: response.${path} is missing`,
    });
  });
});
