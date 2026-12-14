import { describe, expect, it } from 'vitest';
import { getSessions } from './sessions.js';
import { fakeClient } from './testing/fake-fetch.js';
import { fixtureJson, withoutField } from './testing/fixtures.js';

// Contract tests for the sessions read, against an answer recorded from Jellyfin 12.4.0 (#13). Each "fails when" test
// deletes one field the code relies on and expects a contract error naming it.

describe('getSessions', () => {
  it('reads who is watching what, on which device', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('sessions.json') }));
    const sessions = await getSessions(client.http, { activeWithinSeconds: 960 });
    expect(client.calls[0].url).toBe('http://jellyfin.test:8096/Sessions?activeWithinSeconds=960');
    expect(sessions).toHaveLength(2);
    expect(sessions[0]).toMatchObject({
      id: '50000000000000000000000000000001',
      userId: 'b0000000000000000000000000000002',
      userName: 'viewer-one',
      client: 'Jellyfin Web',
      deviceId: 'device-0001',
      deviceName: 'Living room TV',
      lastActivityDate: '2026-11-27T19:02:11.0000000Z',
      playState: {
        positionTicks: 6000000000,
        isPaused: false,
        mediaSourceId: 'c1000000000000000000000000000001',
        playMethod: 'Transcode',
      },
    });
    expect(sessions[0].nowPlayingItem).toMatchObject({ id: 'c1000000000000000000000000000001', type: 'TvChannel' });
  });

  it('reads a session that plays nothing', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('sessions.json') }));
    const sessions = await getSessions(client.http);
    expect(client.calls[0].url).toBe('http://jellyfin.test:8096/Sessions');
    expect(sessions[1]).toMatchObject({ userName: 'admin-one', nowPlayingItem: null });
    expect(sessions[1].playState).toEqual({
      positionTicks: null,
      isPaused: false,
      mediaSourceId: null,
      playMethod: null,
    });
  });

  it('reads no sessions as an empty list, and a session no one signed in to as having no user', async () => {
    await expect(getSessions(fakeClient(() => ({ json: [] })).http)).resolves.toEqual([]);
    const answer = fixtureJson('sessions.json') as Record<string, unknown>[];
    answer[1].UserId = '00000000-0000-0000-0000-000000000000';
    delete answer[1].UserName;
    const sessions = await getSessions(fakeClient(() => ({ json: answer })).http);
    expect(sessions[1]).toMatchObject({ userId: null, userName: null });
    answer[1].UserId = '00000000000000000000000000000000';
    expect((await getSessions(fakeClient(() => ({ json: answer })).http))[1].userId).toBeNull();
  });

  it.each(['0.Id', '0.DeviceId', '0.LastActivityDate', '0.PlayState', '0.PlayState.IsPaused', '0.NowPlayingItem.Id'])(
    'fails when %s is missing',
    async (path) => {
      const client = fakeClient(() => ({ json: withoutField(fixtureJson('sessions.json'), path) }));
      const where = path.replace(/^0/, 'response[0]');
      await expect(getSessions(client.http)).rejects.toMatchObject({
        kind: 'contract',
        message: `GET /Sessions: ${where} is missing`,
      });
    },
  );

  it('fails when the answer is not a list', async () => {
    await expect(getSessions(fakeClient(() => ({ json: {} })).http)).rejects.toMatchObject({
      kind: 'contract',
      message: 'GET /Sessions: response is not a list',
    });
  });
});
