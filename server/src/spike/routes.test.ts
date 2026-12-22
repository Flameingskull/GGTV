import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { TEST_API_KEY, TEST_BASE_URL, fakeClient } from '../jellyfin/testing/fake-fetch.js';
import type { FakeAnswer, FakeCall, FakeClient } from '../jellyfin/testing/fake-fetch.js';
import { readSpikeConfig, spikeStartupWarning } from './config.js';
import type { SpikeConfig } from './config.js';
import { parseXml } from './testing/xml.js';

// The spike's URLs driven through the real app with Fastify's inject and #13's fake Jellyfin (#14): each document
// parses, the stitched playlist's order and tags, 404 when the spike is off, and the request log line.

const EPISODE_1 = 'e0000000000000000000000000000101';
const EPISODE_2 = 'e0000000000000000000000000000102';
const TUNE_IN = Date.UTC(2026, 10, 27, 20, 0, 0);
const CONFIG: SpikeConfig = {
  jellyfinUrl: TEST_BASE_URL,
  apiKey: TEST_API_KEY,
  userId: 'u0000000000000000000000000000001',
  episodeIds: [EPISODE_1, EPISODE_2],
  startSeconds: 15,
  problems: [],
};

function master(id: string): string {
  return `#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=4000000\nmain.m3u8?MediaSourceId=${id}&api_key=from-jellyfin\n`;
}

// A media playlist of 10-second segments, as Jellyfin writes them.
function media(id: string, count: number): string {
  const lines = ['#EXTM3U', '#EXT-X-PLAYLIST-TYPE:VOD', '#EXT-X-VERSION:3', '#EXT-X-TARGETDURATION:10'];
  for (let n = 0; n < count; n += 1) {
    lines.push('#EXTINF:10.0000, nodesc', `hls1/main/${n}.ts?MediaSourceId=${id}&runtimeTicks=${n * 100000000}`);
  }
  return [...lines, '#EXT-X-ENDLIST', ''].join('\n');
}

const ITEMS = {
  Items: [
    {
      Id: EPISODE_2,
      Name: 'The Second Night',
      Type: 'Episode',
      SeriesName: 'Example Show & Friends',
      IndexNumber: 6,
      ParentIndexNumber: 1,
      RunTimeTicks: 300000000,
      UserData: { PlaybackPositionTicks: 0, PlayCount: 0, Played: false },
    },
    {
      Id: EPISODE_1,
      Name: 'The First <Morning>',
      Type: 'Episode',
      SeriesName: 'Example Show & Friends',
      IndexNumber: 5,
      ParentIndexNumber: 1,
      RunTimeTicks: 500000000,
      Overview: 'A made-up episode.',
      UserData: { PlaybackPositionTicks: 0, PlayCount: 0, Played: false },
    },
  ],
  TotalRecordCount: 2,
};

// Episode 1 has 5 segments (50 seconds) and episode 2 has 3 (30 seconds).
function jellyfin(call: FakeCall): FakeAnswer {
  for (const [id, count] of [
    [EPISODE_1, 5],
    [EPISODE_2, 3],
  ] as const) {
    if (call.url.includes(`/Videos/${id}/master.m3u8?`)) {
      return { text: master(id) };
    }
    if (call.url.includes(`/Videos/${id}/main.m3u8?`)) {
      return { text: media(id, count) };
    }
  }
  return call.url.includes('/Items?') ? { json: ITEMS } : { status: 404, text: '' };
}

let db: Database.Database;
let clock = TUNE_IN;

afterEach(() => {
  db.close();
  clock = TUNE_IN;
});

async function spikeApp(client: FakeClient, config: SpikeConfig = CONFIG, lines: string[] = []) {
  db = new Database(':memory:');
  const logger = { stream: { write: (line: string) => void lines.push(line) } };
  return buildApp({ version: '0.1.2', db, logger, spike: { config, http: client.http, now: () => clock } });
}

function segment(id: string, n: number): string {
  return (
    `${TEST_BASE_URL}/Videos/${id}/hls1/main/${n}.ts?MediaSourceId=${id}&runtimeTicks=${n * 100000000}` +
    `&ApiKey=${TEST_API_KEY}`
  );
}

describe('the spike switch', () => {
  it('answers 404 at every spike URL when the spike is off', async () => {
    db = new Database(':memory:');
    const app = await buildApp({ version: '0.1.2', db });
    for (const url of ['/spike/channels.m3u', '/spike/guide.xml', '/spike/channel.m3u8']) {
      expect((await app.inject({ method: 'GET', url })).statusCode).toBe(404);
    }
    await app.close();
  });

  it('answers 503 naming what is missing when the spike is on without its settings, and asks Jellyfin nothing', async () => {
    const client = fakeClient(jellyfin);
    const problems = ['GGTV_SPIKE_API_KEY is not set.', 'GGTV_SPIKE_EPISODE_2 is not set.'];
    const app = await spikeApp(client, { ...CONFIG, problems });
    for (const url of ['/spike/channels.m3u', '/spike/guide.xml', '/spike/channel.m3u8']) {
      const response = await app.inject({ method: 'GET', url });
      expect(response.statusCode).toBe(503);
      expect(response.body).toBe(`The spike is on, but: ${problems.join(' ')}\n`);
    }
    expect(client.calls).toHaveLength(0);
    await app.close();
  });
});

describe('GET /spike/channels.m3u', () => {
  it('lists the one channel, pointing at the stream on the address Jellyfin used', async () => {
    const app = await spikeApp(fakeClient(jellyfin));
    const response = await app.inject({
      method: 'GET',
      url: '/spike/channels.m3u',
      headers: { host: 'ggtv.lan:8410' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toBe('audio/x-mpegurl; charset=utf-8');
    const lines = response.body.split('\n');
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe('#EXTM3U');
    expect(lines[1]).toBe('#EXTINF:-1 tvg-id="ggtv-spike-1" tvg-name="GGTV spike" tvg-chno="901",GGTV spike');
    expect(new URL(lines[2]).toString()).toBe('http://ggtv.lan:8410/spike/channel.m3u8');
    expect(lines[3]).toBe('');
    await app.close();
  });
});

describe('GET /spike/guide.xml', () => {
  it('serves XMLTV that parses: episode 1 less the start position, then episode 2', async () => {
    const client = fakeClient(jellyfin);
    const app = await spikeApp(client);
    const response = await app.inject({ method: 'GET', url: '/spike/guide.xml' });
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toBe('application/xml; charset=utf-8');
    const tv = parseXml(response.body);
    expect(tv.name).toBe('tv');
    const [channel, first, second] = tv.children;
    expect(tv.children).toHaveLength(3);
    expect(channel.attributes).toEqual({ id: 'ggtv-spike-1' });
    expect(channel.children[0].text).toBe('GGTV spike');
    expect(first.attributes).toEqual({
      start: '20261127200000 +0000',
      stop: '20261127200035 +0000',
      channel: 'ggtv-spike-1',
    });
    expect(first.children.map((child) => [child.name, child.text])).toEqual([
      ['title', 'Example Show & Friends'],
      ['sub-title', 'The First <Morning>'],
      ['desc', 'A made-up episode.'],
      ['episode-num', '0.4.'],
    ]);
    expect(second.attributes).toEqual({
      start: '20261127200035 +0000',
      stop: '20261127200105 +0000',
      channel: 'ggtv-spike-1',
    });
    expect(second.children.map((child) => child.text)).toEqual(['Example Show & Friends', 'The Second Night', '0.5.']);
    expect(client.calls[0].url).toContain(`ids=${EPISODE_1}%2C${EPISODE_2}`);
    await app.close();
  });

  it('answers 502 naming the episode Jellyfin does not have', async () => {
    const app = await spikeApp(fakeClient(() => ({ json: { Items: [ITEMS.Items[1]], TotalRecordCount: 1 } })));
    const response = await app.inject({ method: 'GET', url: '/spike/guide.xml' });
    expect(response.statusCode).toBe(502);
    expect(response.body).toBe(
      `The spike could not build its guide: Jellyfin has no episode 2 (${EPISODE_2}) for this user.\n`,
    );
    await app.close();
  });
});

describe('GET /spike/channel.m3u8', () => {
  it('stitches episode 1 from the start position, a discontinuity, then episode 2, from Jellyfin segments', async () => {
    const client = fakeClient(jellyfin);
    const app = await spikeApp(client);
    // At the tune-in the playing segment is third from the end, where players join; 30 seconds on, the window holds
    // the end of episode 1, the discontinuity and the start of episode 2.
    const tuneIn = (await app.inject({ method: 'GET', url: '/spike/channel.m3u8' })).body;
    expect(tuneIn).toContain('#EXT-X-MEDIA-SEQUENCE:0\n');
    expect(tuneIn.endsWith(`#EXTINF:10.000,\n${segment(EPISODE_1, 3)}\n`)).toBe(true);
    clock = TUNE_IN + 30_000;
    const response = await app.inject({ method: 'GET', url: '/spike/channel.m3u8' });
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toBe('application/vnd.apple.mpegurl');
    expect(response.headers['cache-control']).toBe('no-cache');
    expect(response.body.split('\n')).toEqual([
      '#EXTM3U',
      '#EXT-X-VERSION:3',
      '#EXT-X-TARGETDURATION:10',
      '#EXT-X-MEDIA-SEQUENCE:0',
      '#EXT-X-DISCONTINUITY-SEQUENCE:0',
      '#EXTINF:10.000,',
      segment(EPISODE_1, 1),
      '#EXTINF:10.000,',
      segment(EPISODE_1, 2),
      '#EXTINF:10.000,',
      segment(EPISODE_1, 3),
      '#EXTINF:10.000,',
      segment(EPISODE_1, 4),
      '#EXT-X-DISCONTINUITY',
      '#EXTINF:10.000,',
      segment(EPISODE_2, 0),
      '#EXTINF:10.000,',
      segment(EPISODE_2, 1),
      '',
    ]);
    await app.close();
  });

  it('asks Jellyfin for each master and media playlist with the API key in the header, never the URL', async () => {
    const client = fakeClient(jellyfin);
    const app = await spikeApp(client);
    await app.inject({ method: 'GET', url: '/spike/channel.m3u8' });
    expect(client.calls.map((call) => new URL(call.url).pathname)).toEqual([
      `/Videos/${EPISODE_1}/master.m3u8`,
      `/Videos/${EPISODE_1}/main.m3u8`,
      `/Videos/${EPISODE_2}/master.m3u8`,
      `/Videos/${EPISODE_2}/main.m3u8`,
    ]);
    const first = new URL(client.calls[0].url).searchParams;
    expect(first.get('mediaSourceId')).toBe(EPISODE_1);
    expect(first.get('deviceId')).toBe('ggtv-spike');
    expect(first.get('playSessionId')).toBe(`ggtv-spike-${TUNE_IN}-1`);
    expect(first.get('segmentContainer')).toBe('ts');
    expect(new URL(client.calls[2].url).searchParams.get('playSessionId')).toBe(`ggtv-spike-${TUNE_IN}-2`);
    for (const call of client.calls) {
      expect(call.url).not.toContain(TEST_API_KEY);
      expect(call.url).not.toContain('from-jellyfin');
      expect(call.headers.authorization).toContain(`Token="${TEST_API_KEY}"`);
    }
    await app.close();
  });
});

describe('GET /spike/channel.m3u8 over time', () => {
  it('moves with the clock, keeps Jellyfin playlists while polled, and starts again after a minute idle', async () => {
    const client = fakeClient(jellyfin);
    const app = await spikeApp(client);
    await app.inject({ method: 'GET', url: '/spike/channel.m3u8' });
    clock = TUNE_IN + 40_000;
    const later = (await app.inject({ method: 'GET', url: '/spike/channel.m3u8' })).body;
    expect(later).toContain('#EXT-X-MEDIA-SEQUENCE:1\n#EXT-X-DISCONTINUITY-SEQUENCE:0\n');
    expect(later).toContain(
      `${segment(EPISODE_1, 4)}\n#EXT-X-DISCONTINUITY\n#EXTINF:10.000,\n${segment(EPISODE_2, 0)}\n`,
    );
    expect(later).not.toContain(segment(EPISODE_1, 1));
    expect(later.endsWith(`${segment(EPISODE_2, 2)}\n#EXT-X-ENDLIST\n`)).toBe(true);
    expect(client.calls).toHaveLength(4);
    clock = TUNE_IN + 40_000 + 60_001;
    const again = (await app.inject({ method: 'GET', url: '/spike/channel.m3u8' })).body;
    expect(again).toContain('#EXT-X-MEDIA-SEQUENCE:0\n');
    expect(again).toContain(segment(EPISODE_1, 1));
    expect(client.calls).toHaveLength(8);
    expect(new URL(client.calls[4].url).searchParams.get('playSessionId')).toBe(`ggtv-spike-${clock}-1`);
    await app.close();
  });

  it('puts the guide at the tune-in while the channel is watched', async () => {
    const app = await spikeApp(fakeClient(jellyfin));
    await app.inject({ method: 'GET', url: '/spike/channel.m3u8' });
    clock = TUNE_IN + 20_000;
    const tv = parseXml((await app.inject({ method: 'GET', url: '/spike/guide.xml' })).body);
    expect(tv.children[1].attributes.start).toBe('20261127200000 +0000');
    await app.close();
  });

  it('answers 502 with the reason when Jellyfin refuses, and tries Jellyfin again on the next request', async () => {
    let refuse = true;
    const client = fakeClient((call) => (refuse ? { status: 401, text: '' } : jellyfin(call)));
    const app = await spikeApp(client);
    const refused = await app.inject({ method: 'GET', url: '/spike/channel.m3u8' });
    expect(refused.statusCode).toBe(502);
    expect(refused.body).toBe(
      `The spike could not read its episodes from Jellyfin: GET /Videos/${EPISODE_1}/master.m3u8: Jellyfin answered 401\n`,
    );
    expect(refused.body).not.toContain(TEST_API_KEY);
    refuse = false;
    clock = TUNE_IN + 5_000;
    const working = await app.inject({ method: 'GET', url: '/spike/channel.m3u8' });
    expect(working.statusCode).toBe(200);
    expect(working.body).toContain('#EXT-X-MEDIA-SEQUENCE:0\n');
    await app.close();
  });

  it('answers 502 when the start position is past the end of episode 1', async () => {
    const app = await spikeApp(fakeClient(jellyfin), { ...CONFIG, startSeconds: 50 });
    const response = await app.inject({ method: 'GET', url: '/spike/channel.m3u8' });
    expect(response.statusCode).toBe(502);
    expect(response.body).toContain('GGTV_SPIKE_START_SECONDS (50) is past the end of episode 1.');
    await app.close();
  });
});

describe('the spike request log', () => {
  it('logs time, path, user agent and remote address for each spike request, and never the key', async () => {
    const lines: string[] = [];
    const app = await spikeApp(fakeClient(jellyfin), CONFIG, lines);
    const headers = { 'user-agent': 'Lavf/60.16.100' };
    await app.inject({ method: 'GET', url: '/spike/channel.m3u8?probe=1', headers, remoteAddress: '192.0.2.10' });
    await app.inject({ method: 'GET', url: '/spike/guide.xml' });
    await app.close();
    const entries = lines.map((line) => JSON.parse(line) as { msg: string; spike?: unknown });
    const spike = entries.filter((entry) => entry.msg === 'spike request').map((entry) => entry.spike);
    expect(spike).toEqual([
      {
        time: '2026-11-27T20:00:00.000Z',
        path: '/spike/channel.m3u8',
        userAgent: 'Lavf/60.16.100',
        remoteAddress: '192.0.2.10',
      },
      {
        time: '2026-11-27T20:00:00.000Z',
        path: '/spike/guide.xml',
        userAgent: 'lightMyRequest',
        remoteAddress: '127.0.0.1',
      },
    ]);
    const log = lines.join('');
    expect(log).not.toContain(TEST_API_KEY);
    expect(log).not.toContain('probe=1');
  });
});

describe('the guide while the channel is watched', () => {
  it('changes episode where the stream does, and goes back to running times once no one is tuned in', async () => {
    const app = await spikeApp(fakeClient(jellyfin));
    await app.inject({ method: 'GET', url: '/spike/channel.m3u8' });
    clock = TUNE_IN + 20_000;
    const watched = parseXml((await app.inject({ method: 'GET', url: '/spike/guide.xml' })).body);
    const [, first, second] = watched.children;
    // Episode 1 plays 4 stitched 10-second segments: from 10 seconds in (the one playing at the 15-second start).
    expect(first.attributes.start).toBe('20261127200000 +0000');
    expect(first.attributes.stop).toBe('20261127200040 +0000');
    expect(second.attributes.start).toBe('20261127200040 +0000');
    expect(second.attributes.stop).toBe('20261127200110 +0000');
    clock = TUNE_IN + 20_000 + 60_001;
    const idle = parseXml((await app.inject({ method: 'GET', url: '/spike/guide.xml' })).body);
    expect(idle.children[1].attributes).toEqual({
      start: '20261127200120 +0000',
      stop: '20261127200155 +0000',
      channel: 'ggtv-spike-1',
    });
    await app.close();
  });
});

describe('the guide with characters XML does not allow', () => {
  it('serves a guide that parses when the overview holds control characters and a lone surrogate', async () => {
    const overview = 'A\u000Bmade-up\u001Bepisode\uD800 \u{1F4FA}.';
    const items = { ...ITEMS, Items: [ITEMS.Items[0], { ...ITEMS.Items[1], Overview: overview }] };
    const client = fakeClient((call) => (call.url.includes('/Items?') ? { json: items } : jellyfin(call)));
    const app = await spikeApp(client);
    const response = await app.inject({ method: 'GET', url: '/spike/guide.xml' });
    expect(response.statusCode).toBe(200);
    const desc = parseXml(response.body).children[1].children.find((child) => child.name === 'desc');
    expect(desc?.text).toBe('Amade-upepisode \u{1F4FA}.');
    await app.close();
  });
});

describe('the spike with ids copied with dashes and capitals', () => {
  it('asks Jellyfin for each stream with the id as Jellyfin writes it', async () => {
    const config = readSpikeConfig({
      GGTV_SPIKE: '1',
      GGTV_SPIKE_JELLYFIN_URL: TEST_BASE_URL,
      GGTV_SPIKE_API_KEY: TEST_API_KEY,
      GGTV_SPIKE_USER_ID: 'U0000000-0000-0000-0000-000000000001',
      GGTV_SPIKE_EPISODE_1: 'E0000000-0000-0000-0000-000000000101',
      GGTV_SPIKE_EPISODE_2: 'E0000000-0000-0000-0000-000000000102',
      GGTV_SPIKE_START_SECONDS: '15',
    });
    expect(config).toEqual(CONFIG);
    const client = fakeClient(jellyfin);
    const app = await spikeApp(client, config ?? CONFIG);
    expect((await app.inject({ method: 'GET', url: '/spike/channel.m3u8' })).statusCode).toBe(200);
    expect(new URL(client.calls[0].url).searchParams.get('mediaSourceId')).toBe(EPISODE_1);
    expect(new URL(client.calls[2].url).searchParams.get('mediaSourceId')).toBe(EPISODE_2);
    await app.close();
  });
});

describe('the spike with a key or address Jellyfin would refuse (#163)', () => {
  const ENV = {
    GGTV_SPIKE: '1',
    GGTV_SPIKE_JELLYFIN_URL: 'jellyfin:8096',
    GGTV_SPIKE_API_KEY: '"abc"',
    GGTV_SPIKE_USER_ID: 'u0000000000000000000000000000001',
    GGTV_SPIKE_EPISODE_1: EPISODE_1,
    GGTV_SPIKE_EPISODE_2: EPISODE_2,
  };
  const PROBLEMS = [
    'GGTV_SPIKE_JELLYFIN_URL must be an http:// or https:// address.',
    "GGTV_SPIKE_API_KEY holds a character an HTTP header can't carry.",
  ];

  it('still starts GGTV, and names both mistakes at start-up and at every spike URL', async () => {
    const config = readSpikeConfig(ENV);
    expect(config?.problems).toEqual(PROBLEMS);
    expect(config && spikeStartupWarning(config)).toContain(`It is not ready: ${PROBLEMS.join(' ')}`);
    db = new Database(':memory:');
    // No fake client: buildApp makes the spike's own Jellyfin client, as index.ts does, and must still resolve.
    const app = await buildApp({ version: '0.1.2', db, spike: { config: config ?? CONFIG } });
    for (const url of ['/spike/channels.m3u', '/spike/guide.xml', '/spike/channel.m3u8']) {
      const response = await app.inject({ method: 'GET', url });
      expect(response.statusCode).toBe(503);
      expect(response.body.trim()).toBe(`The spike is on, but: ${PROBLEMS.join(' ')}`);
    }
    await app.close();
  });
});

// END OF TESTS
