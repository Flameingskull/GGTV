import { describe, expect, it } from 'vitest';
import {
  addPlaylistItems,
  createPlaylist,
  getPlaylistItems,
  movePlaylistItem,
  removePlaylistItems,
} from './playlists.js';
import { fakeClient } from './testing/fake-fetch.js';
import { fixtureJson, withoutField } from './testing/fixtures.js';

// Contract tests for the mirror playlists, against answers recorded from Jellyfin 12.4.0 (#13). Each "fails when"
// test deletes one field the code relies on and expects a contract error naming it.

const USER = 'b0000000000000000000000000000002';
const PLAYLIST = '90000000000000000000000000000001';
const BASE = 'http://jellyfin.test:8096';

function ids(count: number, prefix: string): string[] {
  return Array.from({ length: count }, (_, index) => `${prefix}${index}`);
}

describe('createPlaylist', () => {
  it('creates the playlist for the user with its first items, sent once, and reads its id', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('playlist-created.json') }));
    const id = await createPlaylist(client.http, { name: 'Example Channel', userId: USER, itemIds: ['e1', 'e2'] });
    expect(id).toBe(PLAYLIST);
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0].method).toBe('POST');
    expect(client.calls[0].url).toBe(`${BASE}/Playlists`);
    expect(JSON.parse(client.calls[0].body ?? '')).toEqual({
      Name: 'Example Channel',
      Ids: ['e1', 'e2'],
      UserId: USER,
      MediaType: 'Video',
      IsPublic: false,
    });
  });

  it('creates an empty playlist when no items are given', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('playlist-created.json') }));
    await createPlaylist(client.http, { name: 'Example Channel', userId: USER });
    expect(JSON.parse(client.calls[0].body ?? '')).toMatchObject({ Ids: [], IsPublic: false });
  });

  it('makes the playlist visible to everyone only when asked', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('playlist-created.json') }));
    await createPlaylist(client.http, { name: 'Example Channel', userId: USER, isPublic: true });
    expect(JSON.parse(client.calls[0].body ?? '')).toMatchObject({ IsPublic: true });
  });

  it('fails when Id is missing', async () => {
    const client = fakeClient(() => ({ json: withoutField(fixtureJson('playlist-created.json'), 'Id') }));
    await expect(createPlaylist(client.http, { name: 'Example Channel', userId: USER })).rejects.toMatchObject({
      kind: 'contract',
      message: 'POST /Playlists: response.Id is missing',
    });
  });
});

describe('getPlaylistItems', () => {
  it('reads the entries in order, each with its playlist entry id', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('playlist-items.json') }));
    const page = await getPlaylistItems(client.http, PLAYLIST, { userId: USER });
    expect(client.calls[0].url).toBe(
      `${BASE}/Playlists/${PLAYLIST}/Items?userId=${USER}&fields=Overview%2CGenres&enableUserData=true`,
    );
    expect(page.totalRecordCount).toBe(2);
    expect(page.items.map((item) => [item.id, item.playlistItemId])).toEqual([
      ['e0000000000000000000000000000102', '91000000000000000000000000000001'],
      ['e0000000000000000000000000000901', '91000000000000000000000000000002'],
    ]);
    expect(page.items[0].userData).toMatchObject({ playbackPositionTicks: 10506000000, played: false });
  });

  it("adds a caller's fields to Overview and Genres", async () => {
    const client = fakeClient(() => ({ json: { Items: [], TotalRecordCount: 0 } }));
    await getPlaylistItems(client.http, PLAYLIST, { userId: USER, fields: ['ProviderIds', 'Genres'] });
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0].url).toContain('&fields=Overview%2CGenres%2CProviderIds&');
  });

  it('reads an empty playlist as no entries', async () => {
    const client = fakeClient(() => ({ json: { Items: [], TotalRecordCount: 0, StartIndex: 0 } }));
    await expect(getPlaylistItems(client.http, PLAYLIST, { userId: USER })).resolves.toEqual({
      items: [],
      totalRecordCount: 0,
      startIndex: 0,
    });
  });

  it.each([
    'Items',
    'TotalRecordCount',
    'Items.0.Id',
    'Items.0.Name',
    'Items.0.Type',
    'Items.0.UserData',
    'Items.0.UserData.Played',
  ])('fails when %s is missing', async (path) => {
    const client = fakeClient(() => ({ json: withoutField(fixtureJson('playlist-items.json'), path) }));
    const where = `response.${path}`.replace(/\.(\d+)\./g, '[$1].');
    await expect(getPlaylistItems(client.http, PLAYLIST, { userId: USER })).rejects.toMatchObject({
      kind: 'contract',
      message: `GET /Playlists/{playlistId}/Items: ${where} is missing`,
    });
  });
});

describe('addPlaylistItems', () => {
  it('adds the items in order, sent once', async () => {
    const client = fakeClient(() => ({ status: 204 }));
    await addPlaylistItems(client.http, PLAYLIST, USER, ['e1', 'e2']);
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0].method).toBe('POST');
    expect(client.calls[0].url).toBe(`${BASE}/Playlists/${PLAYLIST}/Items?ids=e1%2Ce2&userId=${USER}`);
  });

  it('sends nothing for no items', async () => {
    const client = fakeClient(() => ({ status: 204 }));
    await addPlaylistItems(client.http, PLAYLIST, USER, []);
    expect(client.calls).toHaveLength(0);
  });

  it('adds a long list in batches of 100, in order', async () => {
    const client = fakeClient(() => ({ status: 204 }));
    await addPlaylistItems(client.http, PLAYLIST, USER, ids(250, 'e'));
    expect(client.calls).toHaveLength(3);
    const sent = client.calls.map((call) => (new URL(call.url).searchParams.get('ids') ?? '').split(','));
    expect(sent.map((batch) => batch.length)).toEqual([100, 100, 50]);
    expect(sent.flat()).toEqual(ids(250, 'e'));
  });

  it('stops at a failed batch with an http error, keeping the batches before it', async () => {
    const client = fakeClient((_call, index) => (index === 1 ? { status: 500 } : { status: 204 }));
    await expect(addPlaylistItems(client.http, PLAYLIST, USER, ids(250, 'e'))).rejects.toMatchObject({
      kind: 'http',
      status: 500,
      message: `POST /Playlists/${PLAYLIST}/Items: Jellyfin answered 500 after 100 of 250 items were added`,
    });
    expect(client.calls).toHaveLength(2);
  });
});

describe('removePlaylistItems', () => {
  it('removes the entries by their entry ids, in batches of 100', async () => {
    const client = fakeClient(() => ({ status: 204 }));
    await removePlaylistItems(client.http, PLAYLIST, ['91000000000000000000000000000001']);
    expect(client.calls[0].method).toBe('DELETE');
    expect(client.calls[0].url).toBe(`${BASE}/Playlists/${PLAYLIST}/Items?entryIds=91000000000000000000000000000001`);
    await removePlaylistItems(client.http, PLAYLIST, ids(101, 'x'));
    expect(client.calls).toHaveLength(3);
  });

  it('sends nothing for no entries', async () => {
    const client = fakeClient(() => ({ status: 204 }));
    await removePlaylistItems(client.http, PLAYLIST, []);
    expect(client.calls).toHaveLength(0);
  });

  it('stops at a failed batch with an http error that says how many entries were removed', async () => {
    const client = fakeClient((_call, index) => (index === 1 ? { status: 500 } : { status: 204 }));
    await expect(removePlaylistItems(client.http, PLAYLIST, ids(150, 'x'))).rejects.toMatchObject({
      kind: 'http',
      status: 500,
      message: `DELETE /Playlists/${PLAYLIST}/Items: Jellyfin answered 500 after 100 of 150 items were removed`,
    });
    expect(client.calls).toHaveLength(2);
  });
});

describe('movePlaylistItem', () => {
  it('moves the entry to the new position, sent once', async () => {
    const client = fakeClient(() => ({ status: 204 }));
    await movePlaylistItem(client.http, PLAYLIST, '91000000000000000000000000000002', 0);
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0].method).toBe('POST');
    expect(client.calls[0].url).toBe(`${BASE}/Playlists/${PLAYLIST}/Items/91000000000000000000000000000002/Move/0`);
  });

  it('refuses a position that is negative or not whole, without calling Jellyfin', async () => {
    const client = fakeClient(() => ({ status: 204 }));
    await expect(movePlaylistItem(client.http, PLAYLIST, 'x', -1)).rejects.toThrow(RangeError);
    await expect(movePlaylistItem(client.http, PLAYLIST, 'x', 1.5)).rejects.toThrow(RangeError);
    expect(client.calls).toHaveLength(0);
  });
});
