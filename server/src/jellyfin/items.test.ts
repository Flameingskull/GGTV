import { describe, expect, it } from 'vitest';
import { getEpisodes, getItems, getNextUp, getResumeItems } from './items.js';
import { fakeClient } from './testing/fake-fetch.js';
import { fixtureJson, withoutField } from './testing/fixtures.js';

// Contract tests for the library reads, against answers recorded from Jellyfin 12.4.0 (#13). Each "fails when" test
// deletes one field the code relies on and expects a contract error naming it.

const ITEM_FIELDS = ['Items', 'TotalRecordCount', 'Items.0.Id', 'Items.0.Name', 'Items.0.Type'];
const USER_DATA_FIELDS = [
  'Items.0.UserData',
  'Items.0.UserData.PlaybackPositionTicks',
  'Items.0.UserData.PlayCount',
  'Items.0.UserData.Played',
];
/** The progress of an item never watched, as Jellyfin sends it when a read names a user. */
const USER_DATA = { PlaybackPositionTicks: 0, PlayCount: 0, Played: false };

function where(path: string): string {
  return `response.${path}`.replace(/\.(\d+)\./g, '[$1].');
}

describe('getItems', () => {
  it('reads every item with its metadata and the user progress, and asks for the extra fields', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('items.json') }));
    const page = await getItems(client.http, { userId: 'u1', includeItemTypes: ['Episode', 'Movie'], recursive: true });
    expect(page.totalRecordCount).toBe(2);
    expect(page.startIndex).toBe(0);
    expect(page.items.map((item) => item.type)).toEqual(['Episode', 'Movie']);
    expect(client.calls[0].url).toBe(
      'http://jellyfin.test:8096/Items?userId=u1&fields=Overview%2CGenres&includeItemTypes=Episode%2CMovie' +
        '&recursive=true&enableUserData=true',
    );
    expect(page.items[0]).toEqual({
      id: 'e0000000000000000000000000000101',
      name: 'The First Morning',
      type: 'Episode',
      mediaType: 'Video',
      seriesId: 'a0000000000000000000000000000001',
      seriesName: 'Example Show',
      seasonId: 'd0000000000000000000000000000011',
      seasonName: 'Season 1',
      indexNumber: 1,
      parentIndexNumber: 1,
      runTimeTicks: 26000000000,
      premiereDate: '2019-03-04T00:00:00.0000000Z',
      productionYear: 2019,
      overview: 'A made-up episode for the contract tests.',
      genres: ['Drama'],
      officialRating: null,
      communityRating: null,
      playlistItemId: null,
      userData: {
        playbackPositionTicks: 0,
        playCount: 1,
        played: true,
        lastPlayedDate: '2026-10-27T20:15:00.0000000Z',
      },
    });
    expect(page.items[1]).toMatchObject({ seriesId: null, indexNumber: null, genres: [], overview: null });
    expect(page.items[1].userData).toEqual({
      playbackPositionTicks: 0,
      playCount: 0,
      played: false,
      lastPlayedDate: null,
    });
  });

  it('reads an empty library as no items, and a large one in full', async () => {
    const empty = fakeClient(() => ({ json: { Items: [], TotalRecordCount: 0, StartIndex: 0 } }));
    await expect(getItems(empty.http, { userId: 'u1' })).resolves.toEqual({
      items: [],
      totalRecordCount: 0,
      startIndex: 0,
    });
    const many = Array.from({ length: 2000 }, (_, index) => ({
      Id: `id${index}`,
      Name: `Episode ${index}`,
      Type: 'Episode',
      UserData: USER_DATA,
    }));
    const large = fakeClient(() => ({ json: { Items: many, TotalRecordCount: 2000 } }));
    const page = await getItems(large.http, { userId: 'u1', limit: 2000 });
    expect(page.items).toHaveLength(2000);
    expect(page.items[1999]).toMatchObject({
      id: 'id1999',
      userData: { playbackPositionTicks: 0, playCount: 0, played: false, lastPlayedDate: null },
    });
    expect(page.startIndex).toBe(0);
  });

  it.each([...ITEM_FIELDS, ...USER_DATA_FIELDS])('fails when %s is missing', async (path) => {
    const client = fakeClient(() => ({ json: withoutField(fixtureJson('items.json'), path) }));
    await expect(getItems(client.http, { userId: 'u1' })).rejects.toMatchObject({
      kind: 'contract',
      message: `GET /Items: ${where(path)} is missing`,
    });
  });

  it('fails when a relied-on field has the wrong type', async () => {
    const answer = fixtureJson('items.json') as { Items: Record<string, unknown>[] };
    answer.Items[0].IndexNumber = '1';
    const client = fakeClient(() => ({ json: answer }));
    await expect(getItems(client.http, { userId: 'u1' })).rejects.toMatchObject({
      message: 'GET /Items: response.Items[0].IndexNumber is not a number',
    });
  });

  it('asks for a long id list in batches of 100 and joins the answers in order', async () => {
    const wanted = Array.from({ length: 250 }, (_, index) => `id${index}`);
    const asked = (url: string): string[] => (new URL(url).searchParams.get('ids') ?? '').split(',');
    const client = fakeClient((call) => {
      const items = asked(call.url).map((id) => ({ Id: id, Name: id, Type: 'Episode', UserData: USER_DATA }));
      return { json: { Items: items, TotalRecordCount: items.length } };
    });
    const page = await getItems(client.http, { userId: 'u1', ids: wanted });
    expect(client.calls.map((call) => asked(call.url).length)).toEqual([100, 100, 50]);
    expect(page.items.map((item) => item.id)).toEqual(wanted);
    expect(page.totalRecordCount).toBe(250);
    expect(page.startIndex).toBe(0);
  });

  it('refuses a sort, limit or start index with more than 100 ids, sending nothing', async () => {
    const client = fakeClient(() => ({ json: { Items: [], TotalRecordCount: 0 } }));
    const ids = Array.from({ length: 101 }, (_, index) => `id${index}`);
    const refused = [{ sortBy: ['SortName'] }, { sortOrder: 'Descending' as const }, { startIndex: 0 }, { limit: 10 }];
    for (const option of refused) {
      await expect(getItems(client.http, { userId: 'u1', ids, ...option })).rejects.toMatchObject({
        name: 'RangeError',
        message: "sort, limit and start index can't be used with more than 100 ids",
      });
    }
    expect(client.calls).toHaveLength(0);
    await getItems(client.http, { userId: 'u1', ids });
    expect(client.calls).toHaveLength(2);
    await getItems(client.http, { userId: 'u1', ids: ids.slice(0, 100), sortBy: ['SortName'], limit: 10 });
    expect(client.calls).toHaveLength(3);
    expect(client.calls[2].url).toContain('&limit=10&');
  });

  it('asks for 100 ids in one call, and answers no ids as no items without asking Jellyfin', async () => {
    const client = fakeClient(() => ({ json: { Items: [], TotalRecordCount: 0 } }));
    await getItems(client.http, { userId: 'u1', ids: Array.from({ length: 100 }, (_, index) => `id${index}`) });
    expect(client.calls).toHaveLength(1);
    await expect(getItems(client.http, { userId: 'u1', ids: [] })).resolves.toEqual({
      items: [],
      totalRecordCount: 0,
      startIndex: 0,
    });
    expect(client.calls).toHaveLength(1);
  });
});

describe('the fields a read asks for', () => {
  it("adds a caller's fields to Overview and Genres", async () => {
    const client = fakeClient(() => ({ json: { Items: [], TotalRecordCount: 0 } }));
    const query = { userId: 'u1', fields: ['ProviderIds', 'Genres'] };
    await getItems(client.http, query);
    await getNextUp(client.http, query);
    await getEpisodes(client.http, 's1', query);
    await getResumeItems(client.http, query);
    expect(client.calls).toHaveLength(4);
    for (const call of client.calls) {
      expect(call.url).toContain('&fields=Overview%2CGenres%2CProviderIds&');
    }
  });

  it('asks for Overview and Genres when a caller names no fields', async () => {
    const client = fakeClient(() => ({ json: { Items: [], TotalRecordCount: 0 } }));
    await getItems(client.http, { userId: 'u1' });
    await getItems(client.http, { userId: 'u1', fields: [] });
    expect(client.calls).toHaveLength(2);
    for (const call of client.calls) {
      expect(call.url).toContain('&fields=Overview%2CGenres&');
    }
  });
});

describe('getNextUp', () => {
  it('reads the next episode for the user, optionally for one series', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('next-up.json') }));
    const page = await getNextUp(client.http, { userId: 'u1', seriesId: 'a0000000000000000000000000000001', limit: 1 });
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({ name: 'The Second Morning', indexNumber: 2, communityRating: 7.8 });
    expect(client.calls[0].url).toBe(
      'http://jellyfin.test:8096/Shows/NextUp?userId=u1&limit=1&fields=Overview%2CGenres' +
        '&seriesId=a0000000000000000000000000000001&enableUserData=true',
    );
  });

  it.each([...ITEM_FIELDS, ...USER_DATA_FIELDS])('fails when %s is missing', async (path) => {
    const client = fakeClient(() => ({ json: withoutField(fixtureJson('next-up.json'), path) }));
    await expect(getNextUp(client.http, { userId: 'u1' })).rejects.toMatchObject({
      message: `GET /Shows/NextUp: ${where(path)} is missing`,
    });
  });
});

describe('getEpisodes', () => {
  it('reads a series episodes in order, season by season', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('episodes.json') }));
    const page = await getEpisodes(client.http, 'a0000000000000000000000000000001', { userId: 'u1' });
    expect(page.items.map((item) => [item.parentIndexNumber, item.indexNumber, item.userData?.played])).toEqual([
      [1, 1, true],
      [1, 2, false],
    ]);
    expect(client.calls[0].url).toBe(
      'http://jellyfin.test:8096/Shows/a0000000000000000000000000000001/Episodes?userId=u1&fields=Overview%2CGenres' +
        '&enableUserData=true',
    );
  });

  it.each([...ITEM_FIELDS, ...USER_DATA_FIELDS])('fails when %s is missing', async (path) => {
    const client = fakeClient(() => ({ json: withoutField(fixtureJson('episodes.json'), path) }));
    await expect(getEpisodes(client.http, 'a0000000000000000000000000000001', { userId: 'u1' })).rejects.toMatchObject({
      message: `GET /Shows/{seriesId}/Episodes: ${where(path)} is missing`,
    });
  });
});

describe('getResumeItems', () => {
  it('reads the started-but-unfinished items with their resume position', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('resume.json') }));
    const page = await getResumeItems(client.http, { userId: 'u1' });
    expect(page.items[0].userData).toEqual({
      playbackPositionTicks: 10506000000,
      playCount: 0,
      played: false,
      lastPlayedDate: '2026-11-20T21:40:00.0000000Z',
    });
    expect(client.calls[0].url).toBe(
      'http://jellyfin.test:8096/UserItems/Resume?userId=u1&fields=Overview%2CGenres&mediaTypes=Video' +
        '&enableUserData=true',
    );
  });

  it.each([...ITEM_FIELDS, ...USER_DATA_FIELDS])('fails when %s is missing', async (path) => {
    const client = fakeClient(() => ({ json: withoutField(fixtureJson('resume.json'), path) }));
    await expect(getResumeItems(client.http, { userId: 'u1' })).rejects.toMatchObject({
      message: `GET /UserItems/Resume: ${where(path)} is missing`,
    });
  });
});
