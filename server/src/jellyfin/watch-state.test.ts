import { describe, expect, it } from 'vitest';
import { getUserData, markPlayed, markUnplayed, restoreUserData, saveUserData } from './watch-state.js';
import { fakeClient } from './testing/fake-fetch.js';
import { fixtureJson, withoutField } from './testing/fixtures.js';

// Contract tests for the watch-state reads and writes, against an answer recorded from Jellyfin 12.4.0 (#13). Each
// "fails when" test deletes one field the code relies on and expects a contract error naming it.

const USER = 'b0000000000000000000000000000002';
const ITEM = 'e0000000000000000000000000000102';
const RELIED_ON = ['PlaybackPositionTicks', 'PlayCount', 'Played'];
const PROGRESS = {
  playbackPositionTicks: 10506000000,
  playCount: 0,
  played: false,
  lastPlayedDate: '2026-11-20T21:40:00.0000000Z',
};

describe('markPlayed', () => {
  it('marks the item played for the named user, sent once, and reads the new user data', async () => {
    const client = fakeClient(() => ({
      json: { ...(fixtureJson('user-data.json') as object), Played: true, PlayCount: 1 },
    }));
    const result = await markPlayed(client.http, USER, ITEM, '2026-11-27T20:15:00.000Z');
    expect(result).toEqual({ ...PROGRESS, played: true, playCount: 1 });
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0].method).toBe('POST');
    expect(client.calls[0].url).toBe(
      `http://jellyfin.test:8096/UserPlayedItems/${ITEM}?userId=${USER}&datePlayed=2026-11-27T20%3A15%3A00.000Z`,
    );
  });

  it('leaves the date out when none is given, and is never retried after a failure', async () => {
    const client = fakeClient(() => ({ status: 503 }));
    await expect(markPlayed(client.http, USER, ITEM)).rejects.toMatchObject({ kind: 'http', status: 503 });
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0].url).toBe(`http://jellyfin.test:8096/UserPlayedItems/${ITEM}?userId=${USER}`);
  });

  it('treats an answer with no body as a contract error, never as success with no data', async () => {
    const client = fakeClient(() => ({ status: 204 }));
    await expect(markPlayed(client.http, USER, ITEM)).rejects.toMatchObject({
      kind: 'contract',
      message: 'POST /UserPlayedItems/{itemId}: response is not an object',
    });
  });

  it.each(RELIED_ON)('fails when %s is missing', async (path) => {
    const client = fakeClient(() => ({ json: withoutField(fixtureJson('user-data.json'), path) }));
    await expect(markPlayed(client.http, USER, ITEM)).rejects.toMatchObject({
      kind: 'contract',
      message: `POST /UserPlayedItems/{itemId}: response.${path} is missing`,
    });
  });
});

describe('markUnplayed', () => {
  it('marks the item unplayed for the named user with a DELETE, sent once', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('user-data.json') }));
    await expect(markUnplayed(client.http, USER, ITEM)).resolves.toEqual(PROGRESS);
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0].method).toBe('DELETE');
    expect(client.calls[0].url).toBe(`http://jellyfin.test:8096/UserPlayedItems/${ITEM}?userId=${USER}`);
  });

  it.each(RELIED_ON)('fails when %s is missing', async (path) => {
    const client = fakeClient(() => ({ json: withoutField(fixtureJson('user-data.json'), path) }));
    await expect(markUnplayed(client.http, USER, ITEM)).rejects.toMatchObject({
      message: `DELETE /UserPlayedItems/{itemId}: response.${path} is missing`,
    });
  });
});

describe('getUserData', () => {
  it('reads the user progress on the item', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('user-data.json') }));
    await expect(getUserData(client.http, USER, ITEM)).resolves.toEqual(PROGRESS);
    expect(client.calls[0].method).toBe('GET');
    expect(client.calls[0].url).toBe(`http://jellyfin.test:8096/UserItems/${ITEM}/UserData?userId=${USER}`);
  });

  it('reads an item never watched, with no last played date', async () => {
    const answer = withoutField(fixtureJson('user-data.json'), 'LastPlayedDate');
    const client = fakeClient(() => ({ json: { ...(answer as object), PlaybackPositionTicks: 0 } }));
    await expect(getUserData(client.http, USER, ITEM)).resolves.toEqual({
      playbackPositionTicks: 0,
      playCount: 0,
      played: false,
      lastPlayedDate: null,
    });
  });

  it.each(RELIED_ON)('fails when %s is missing', async (path) => {
    const client = fakeClient(() => ({ json: withoutField(fixtureJson('user-data.json'), path) }));
    await expect(getUserData(client.http, USER, ITEM)).rejects.toMatchObject({
      message: `GET /UserItems/{itemId}/UserData: response.${path} is missing`,
    });
  });
});

describe('saveUserData', () => {
  it('sends only the parts that are set, sent once, and reads the saved user data', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('user-data.json') }));
    await expect(saveUserData(client.http, USER, ITEM, { playbackPositionTicks: 10506000000 })).resolves.toEqual(
      PROGRESS,
    );
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0].method).toBe('POST');
    expect(client.calls[0].url).toBe(`http://jellyfin.test:8096/UserItems/${ITEM}/UserData?userId=${USER}`);
    expect(client.calls[0].body).toBe('{"PlaybackPositionTicks":10506000000}');
    expect(client.calls[0].headers['content-type']).toBe('application/json');
  });

  it('sends every part when all are set', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('user-data.json') }));
    await saveUserData(client.http, USER, ITEM, {
      playbackPositionTicks: 0,
      played: true,
      playCount: 2,
      lastPlayedDate: '2026-11-27T20:15:00.000Z',
    });
    expect(JSON.parse(client.calls[0].body ?? '')).toEqual({
      PlaybackPositionTicks: 0,
      Played: true,
      PlayCount: 2,
      LastPlayedDate: '2026-11-27T20:15:00.000Z',
    });
  });

  it.each(RELIED_ON)('fails when %s is missing', async (path) => {
    const client = fakeClient(() => ({ json: withoutField(fixtureJson('user-data.json'), path) }));
    await expect(saveUserData(client.http, USER, ITEM, { played: true })).rejects.toMatchObject({
      message: `POST /UserItems/{itemId}/UserData: response.${path} is missing`,
    });
  });
});

describe('restoreUserData', () => {
  it('puts back the earlier position, played state, play count and date in one write', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('user-data.json') }));
    await expect(restoreUserData(client.http, USER, ITEM, PROGRESS)).resolves.toEqual(PROGRESS);
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0].method).toBe('POST');
    expect(client.calls[0].url).toBe(`http://jellyfin.test:8096/UserItems/${ITEM}/UserData?userId=${USER}`);
    expect(JSON.parse(client.calls[0].body ?? '')).toEqual({
      PlaybackPositionTicks: 10506000000,
      Played: false,
      PlayCount: 0,
      LastPlayedDate: '2026-11-20T21:40:00.0000000Z',
    });
  });

  it('reports a refused write as an http error, sent once', async () => {
    const client = fakeClient(() => ({ status: 500 }));
    const failed = restoreUserData(client.http, USER, ITEM, PROGRESS);
    await expect(failed).rejects.toMatchObject({ kind: 'http', status: 500 });
    expect(client.calls).toHaveLength(1);
  });

  it('clears the date by marking the item unplayed first when it had none, and never sends a null date', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('user-data.json') }));
    const neverWatched = { playbackPositionTicks: 0, playCount: 0, played: false, lastPlayedDate: null };
    await restoreUserData(client.http, USER, ITEM, neverWatched);
    expect(client.calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      `DELETE http://jellyfin.test:8096/UserPlayedItems/${ITEM}?userId=${USER}`,
      `POST http://jellyfin.test:8096/UserItems/${ITEM}/UserData?userId=${USER}`,
    ]);
    expect(client.calls[1].body).toBe('{"PlaybackPositionTicks":0,"Played":false,"PlayCount":0}');
  });
});
