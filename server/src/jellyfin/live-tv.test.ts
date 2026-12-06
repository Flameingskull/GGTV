import { describe, expect, it } from 'vitest';
import {
  addListingProvider,
  addTunerHost,
  deleteListingProvider,
  deleteTunerHost,
  getLiveTvConfiguration,
} from './live-tv.js';
import { fakeClient } from './testing/fake-fetch.js';
import { fixtureJson, withoutField } from './testing/fixtures.js';

// Contract tests for the Live TV setup calls, against answers recorded from Jellyfin 12.4.0 (#13). Each "fails when"
// test deletes one field the code relies on and expects a contract error naming it.

const BASE = 'http://jellyfin.test:8096';
const TUNER = '71000000000000000000000000000001';
const GUIDE = '72000000000000000000000000000001';
const TUNER_URL = 'http://ggtv.test:8410/example/channels.m3u';
const GUIDE_URL = 'http://ggtv.test:8410/example/guide.xml';

describe('getLiveTvConfiguration', () => {
  it('reads every registered tuner and guide', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('live-tv-config.json') }));
    await expect(getLiveTvConfiguration(client.http)).resolves.toEqual({
      tunerHosts: [{ id: TUNER, type: 'm3u', url: TUNER_URL, friendlyName: 'GGTV', tunerCount: 0 }],
      listingProviders: [{ id: GUIDE, type: 'xmltv', path: GUIDE_URL, enableAllTuners: true }],
    });
    expect(client.calls[0].url).toBe(`${BASE}/System/Configuration/livetv`);
  });

  it('reads a server with no Live TV set up as empty lists', async () => {
    const client = fakeClient(() => ({ json: { TunerHosts: [], ListingProviders: [] } }));
    await expect(getLiveTvConfiguration(client.http)).resolves.toEqual({ tunerHosts: [], listingProviders: [] });
  });

  it.each([
    'TunerHosts',
    'ListingProviders',
    'TunerHosts.0.Id',
    'TunerHosts.0.Type',
    'TunerHosts.0.Url',
    'ListingProviders.0.Id',
    'ListingProviders.0.Type',
    'ListingProviders.0.EnableAllTuners',
  ])('fails when %s is missing', async (path) => {
    const client = fakeClient(() => ({ json: withoutField(fixtureJson('live-tv-config.json'), path) }));
    const where = `response.${path}`.replace(/\.(\d+)\./g, '[$1].');
    await expect(getLiveTvConfiguration(client.http)).rejects.toMatchObject({
      kind: 'contract',
      message: `GET /System/Configuration/livetv: ${where} is missing`,
    });
  });

});

describe('addTunerHost', () => {
  it('registers an M3U tuner, sent once, and reads it back', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('tuner-host.json') }));
    const tuner = await addTunerHost(client.http, { url: TUNER_URL, friendlyName: 'GGTV', tunerCount: 0 });
    expect(tuner).toEqual({ id: TUNER, type: 'm3u', url: TUNER_URL, friendlyName: 'GGTV', tunerCount: 0 });
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0].method).toBe('POST');
    expect(client.calls[0].url).toBe(`${BASE}/LiveTv/TunerHosts`);
    expect(JSON.parse(client.calls[0].body ?? '')).toEqual({
      Type: 'm3u',
      Url: TUNER_URL,
      FriendlyName: 'GGTV',
      TunerCount: 0,
    });
  });

  it('changes a registered tuner when its id is given', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('tuner-host.json') }));
    await addTunerHost(client.http, { id: TUNER, url: TUNER_URL });
    expect(JSON.parse(client.calls[0].body ?? '')).toEqual({ Id: TUNER, Type: 'm3u', Url: TUNER_URL });
  });

  it.each(['Id', 'Type', 'Url'])('fails when %s is missing', async (path) => {
    const client = fakeClient(() => ({ json: withoutField(fixtureJson('tuner-host.json'), path) }));
    await expect(addTunerHost(client.http, { url: TUNER_URL })).rejects.toMatchObject({
      kind: 'contract',
      message: `POST /LiveTv/TunerHosts: response.${path} is missing`,
    });
  });
});

describe('addListingProvider', () => {
  it('registers an XMLTV guide for every tuner, without validation by default, and reads it back', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('listing-provider.json') }));
    const guide = await addListingProvider(client.http, { path: GUIDE_URL });
    expect(guide).toEqual({ id: GUIDE, type: 'xmltv', path: GUIDE_URL, enableAllTuners: true });
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0].url).toBe(`${BASE}/LiveTv/ListingProviders?validateListings=false&validateLogin=false`);
    expect(JSON.parse(client.calls[0].body ?? '')).toEqual({ Type: 'xmltv', Path: GUIDE_URL, EnableAllTuners: true });
  });

  it('asks Jellyfin to check the guide first when told to', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('listing-provider.json') }));
    await addListingProvider(client.http, { path: GUIDE_URL, validate: true, enableAllTuners: false });
    expect(client.calls[0].url).toContain('validateListings=true');
    expect(JSON.parse(client.calls[0].body ?? '')).toMatchObject({ EnableAllTuners: false });
  });

  it.each(['Id', 'Type', 'EnableAllTuners'])('fails when %s is missing', async (path) => {
    const client = fakeClient(() => ({ json: withoutField(fixtureJson('listing-provider.json'), path) }));
    await expect(addListingProvider(client.http, { path: GUIDE_URL })).rejects.toMatchObject({
      kind: 'contract',
      message: `POST /LiveTv/ListingProviders: response.${path} is missing`,
    });
  });
});

describe('deleteTunerHost and deleteListingProvider', () => {
  it('remove the one named by its id, each sent once', async () => {
    const client = fakeClient(() => ({ status: 204 }));
    await deleteTunerHost(client.http, TUNER);
    await deleteListingProvider(client.http, GUIDE);
    expect(client.calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      `DELETE ${BASE}/LiveTv/TunerHosts?id=${TUNER}`,
      `DELETE ${BASE}/LiveTv/ListingProviders?id=${GUIDE}`,
    ]);
  });

  it('report a refused removal as an http error', async () => {
    const client = fakeClient(() => ({ status: 404 }));
    await expect(deleteTunerHost(client.http, TUNER)).rejects.toMatchObject({ kind: 'http', status: 404 });
  });
});
