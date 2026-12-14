import { describe, expect, it } from 'vitest';
import { buildMasterPlaylistUrl, getMasterPlaylist, stopEncoding, variantPaths } from './streams.js';
import { TEST_API_KEY, fakeClient } from './testing/fake-fetch.js';
import { fixtureText } from './testing/fixtures.js';

// Contract tests for an episode's HLS stream, against a master playlist recorded from Jellyfin 12.4.0 (#13).

const ITEM = 'e0000000000000000000000000000102';
const OPTIONS = { mediaSourceId: ITEM, deviceId: 'ggtv-test', playSessionId: 'p0001' };

describe('buildMasterPlaylistUrl', () => {
  it('builds the master.m3u8 address with the session names and never the API key', () => {
    const url = buildMasterPlaylistUrl('http://jellyfin.test:8096/', ITEM, { ...OPTIONS, videoCodec: 'h264' });
    expect(url).toBe(
      `http://jellyfin.test:8096/Videos/${ITEM}/master.m3u8?mediaSourceId=${ITEM}` +
        '&deviceId=ggtv-test&playSessionId=p0001&videoCodec=h264',
    );
    expect(url).not.toContain('api_key');
  });
});

describe('getMasterPlaylist', () => {
  it('reads the playlist and the path of each stream playlist, without any key in them', async () => {
    const client = fakeClient(() => ({ text: fixtureText('master.m3u8') }));
    const playlist = await getMasterPlaylist(client.http, ITEM, OPTIONS);
    expect(JSON.stringify(playlist)).not.toContain('made-up-key');
    expect(playlist.variantPaths).toEqual([
      `/Videos/${ITEM}/main.m3u8?DeviceId=ggtv-test&MediaSourceId=${ITEM}&PlaySessionId=p0001` +
        '&VideoCodec=h264&AudioCodec=aac&SegmentContainer=ts',
    ]);
    expect(client.calls[0].url).toContain(`/Videos/${ITEM}/master.m3u8?`);
    expect(client.calls[0].headers.authorization).toContain(`Token="${TEST_API_KEY}"`);
  });

  it('fails when the answer is not an HLS playlist', async () => {
    const client = fakeClient(() => ({ text: '<html>Error</html>' }));
    await expect(getMasterPlaylist(client.http, ITEM, OPTIONS)).rejects.toMatchObject({
      kind: 'contract',
      message: 'GET /Videos/{itemId}/master.m3u8: the answer is not an HLS playlist',
    });
  });
});

describe('variantPaths', () => {
  it('fails when the playlist names no stream', () => {
    expect(() => variantPaths(ITEM, '#EXTM3U\n#EXT-X-VERSION:3\n')).toThrow('the playlist names no stream');
  });

  it('fails when a stream address is absolute', () => {
    expect(() => variantPaths(ITEM, '#EXTM3U\nhttp://elsewhere/main.m3u8\n')).toThrow(
      'a stream address is not relative',
    );
    expect(() => variantPaths(ITEM, '#EXTM3U\n/Videos/x/main.m3u8\n')).toThrow('a stream address is not relative');
  });

  it('reads every stream of a playlist with several, with CRLF line ends', () => {
    const text =
      '#EXTM3U\r\n#EXT-X-STREAM-INF:BANDWIDTH=1\r\nlow.m3u8?ApiKey=k\r\n#EXT-X-STREAM-INF:BANDWIDTH=2\r\nhigh.m3u8\r\n';
    expect(variantPaths(ITEM, text)).toEqual([`/Videos/${ITEM}/low.m3u8`, `/Videos/${ITEM}/high.m3u8`]);
  });
});

describe('stopEncoding', () => {
  it('ends the one stream named by its device and session, sent once with the key in the header', async () => {
    const client = fakeClient(() => ({ status: 204 }));
    await expect(stopEncoding(client.http, 'ggtv-test', 'p0001')).resolves.toBeUndefined();
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0].method).toBe('DELETE');
    expect(client.calls[0].url).toBe(
      'http://jellyfin.test:8096/Videos/ActiveEncodings?deviceId=ggtv-test&playSessionId=p0001',
    );
    expect(client.calls[0].headers.authorization).toContain(`Token="${TEST_API_KEY}"`);
  });

  it('refuses an empty device or session without calling Jellyfin', async () => {
    const client = fakeClient(() => ({ status: 204 }));
    await expect(stopEncoding(client.http, 'ggtv-test', '')).rejects.toThrow(RangeError);
    await expect(stopEncoding(client.http, ' ', 'p0001')).rejects.toThrow(RangeError);
    expect(client.calls).toHaveLength(0);
  });

  it('reports a refused stop as an http error, never retried', async () => {
    const client = fakeClient(() => ({ status: 500 }));
    await expect(stopEncoding(client.http, 'ggtv-test', 'p0001')).rejects.toMatchObject({
      kind: 'http',
      status: 500,
      endpoint: 'DELETE /Videos/ActiveEncodings',
    });
    expect(client.calls).toHaveLength(1);
  });
});
