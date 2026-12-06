import { describe, expect, it } from 'vitest';
import { parseMediaPlaylist, renderLivePlaylist, segmentsFrom, signedSegmentUrl } from './hls.js';
import type { StitchedSegment } from './hls.js';

// The stitched playlist's pieces (#14): reading Jellyfin's media playlist, the start position, signing a segment's
// address and the live window as it moves through both episodes.

const MEDIA = [
  '#EXTM3U',
  '#EXT-X-PLAYLIST-TYPE:VOD',
  '#EXT-X-VERSION:3',
  '#EXT-X-TARGETDURATION:6',
  '#EXTINF:6.0000, nodesc',
  'hls1/main/0.ts?DeviceId=d&runtimeTicks=0',
  '#EXTINF:6.0000, nodesc',
  'hls1/main/1.ts?DeviceId=d&runtimeTicks=60000000',
  '#EXTINF:2.5000, nodesc',
  'hls1/main/2.ts?DeviceId=d&runtimeTicks=120000000',
  '#EXT-X-ENDLIST',
].join('\r\n');

function stitched(episode1: number, episode2: number): StitchedSegment[] {
  const one = Array.from({ length: episode1 }, (_, n) => ({ url: `http://j/a/${n}.ts`, duration: 10, episode: 0 }));
  const two = Array.from({ length: episode2 }, (_, n) => ({ url: `http://j/b/${n}.ts`, duration: 10, episode: 1 }));
  return [...one, ...two];
}

describe('parseMediaPlaylist', () => {
  it('reads each segment with its duration, in order, with CRLF line ends', () => {
    expect(parseMediaPlaylist(MEDIA)).toEqual([
      { duration: 6, uri: 'hls1/main/0.ts?DeviceId=d&runtimeTicks=0' },
      { duration: 6, uri: 'hls1/main/1.ts?DeviceId=d&runtimeTicks=60000000' },
      { duration: 2.5, uri: 'hls1/main/2.ts?DeviceId=d&runtimeTicks=120000000' },
    ]);
  });

  it('fails on text that is not HLS, a playlist with no segment, or a segment with no duration', () => {
    expect(() => parseMediaPlaylist('<html>Error</html>')).toThrow('the answer is not an HLS playlist');
    expect(() => parseMediaPlaylist('#EXTM3U\n#EXT-X-ENDLIST\n')).toThrow('the playlist lists no segment');
    expect(() => parseMediaPlaylist('#EXTM3U\nhls1/main/0.ts\n')).toThrow('a segment has no valid duration');
  });
});

describe('segmentsFrom', () => {
  const segments = parseMediaPlaylist(MEDIA);

  it('keeps every segment from 0, starts at the segment playing at the start, and keeps none past the end', () => {
    expect(segmentsFrom(segments, 0)).toHaveLength(3);
    expect(segmentsFrom(segments, 6)).toEqual(segments.slice(1));
    expect(segmentsFrom(segments, 7)).toEqual(segments.slice(1));
    expect(segmentsFrom(segments, 14.5)).toEqual([]);
  });
});

describe('signedSegmentUrl', () => {
  it('resolves the segment on Jellyfin, keeps a path prefix and replaces any key with ApiKey', () => {
    expect(signedSegmentUrl('http://jellyfin:8096/', 'e1', 'hls1/main/0.ts?DeviceId=d&api_key=old', 'k1')).toBe(
      'http://jellyfin:8096/Videos/e1/hls1/main/0.ts?DeviceId=d&ApiKey=k1',
    );
    expect(signedSegmentUrl('http://host/jellyfin', 'e1', 'hls1/main/0.ts?ApiKey=old', 'k1')).toBe(
      'http://host/jellyfin/Videos/e1/hls1/main/0.ts?ApiKey=k1',
    );
  });

  it('refuses an address on another server, so the key goes nowhere else', () => {
    expect(() => signedSegmentUrl('http://jellyfin:8096', 'e1', 'http://elsewhere/0.ts', 'k1')).toThrow(
      'a segment address points away from Jellyfin',
    );
  });
});

describe('renderLivePlaylist', () => {
  it('lists the window from the tune-in, with the discontinuity before episode 2 and no end yet', () => {
    expect(renderLivePlaylist(stitched(4, 4), 0).split('\n')).toEqual([
      '#EXTM3U',
      '#EXT-X-VERSION:3',
      '#EXT-X-TARGETDURATION:10',
      '#EXT-X-MEDIA-SEQUENCE:0',
      '#EXT-X-DISCONTINUITY-SEQUENCE:0',
      '#EXTINF:10.000,',
      'http://j/a/0.ts',
      '#EXTINF:10.000,',
      'http://j/a/1.ts',
      '#EXTINF:10.000,',
      'http://j/a/2.ts',
      '#EXTINF:10.000,',
      'http://j/a/3.ts',
      '#EXT-X-DISCONTINUITY',
      '#EXTINF:10.000,',
      'http://j/b/0.ts',
      '#EXTINF:10.000,',
      'http://j/b/1.ts',
      '',
    ]);
  });

  it('moves with the position and counts the discontinuity once episode 1 has left the window', () => {
    const at35 = renderLivePlaylist(stitched(4, 4), 35);
    expect(at35).toContain('#EXT-X-MEDIA-SEQUENCE:3\n#EXT-X-DISCONTINUITY-SEQUENCE:0\n#EXTINF:10.000,\nhttp://j/a/3.ts\n');
    expect(at35).toContain('http://j/a/3.ts\n#EXT-X-DISCONTINUITY\n#EXTINF:10.000,\nhttp://j/b/0.ts\n');
    expect(at35.endsWith('http://j/b/3.ts\n#EXT-X-ENDLIST\n')).toBe(true);
    const at40 = renderLivePlaylist(stitched(4, 4), 40);
    expect(at40).toContain('#EXT-X-MEDIA-SEQUENCE:4\n#EXT-X-DISCONTINUITY-SEQUENCE:1\n#EXTINF:10.000,\nhttp://j/b/0.ts\n');
    expect(at40).not.toContain('#EXT-X-DISCONTINUITY\n');
  });

  it('keeps the last segment and the end once the position is past both episodes', () => {
    const lines = renderLivePlaylist(stitched(1, 1), 500).split('\n');
    expect(lines.slice(3)).toEqual([
      '#EXT-X-MEDIA-SEQUENCE:1',
      '#EXT-X-DISCONTINUITY-SEQUENCE:1',
      '#EXTINF:10.000,',
      'http://j/b/0.ts',
      '#EXT-X-ENDLIST',
      '',
    ]);
  });
});

// END OF TESTS
