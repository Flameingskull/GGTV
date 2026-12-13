import { JellyfinError } from '../jellyfin/errors.js';

// The feasibility spike's stitched live HLS playlist (#14). Every segment in it is one of Jellyfin's own HLS segments:
// GGTV lists their addresses and never touches the video (design, "How a channel is presented to Jellyfin"). A test
// harness for stage 0, not the product's channel output: stage 3 replaces it.

const MEDIA_ENDPOINT = 'GET /Videos/{itemId}/main.m3u8';

/** The most segments one answer lists: about 36 seconds with Jellyfin's usual 6-second segments. */
export const WINDOW_SEGMENTS = 6;

/** Where players join a live playlist: the third segment from its end (ffmpeg's live_start_index -3, hls.js's 3). */
const JOIN_FROM_END = 3;

export interface Segment {
  /** Seconds, from the segment's #EXTINF. */
  duration: number;
  /** The address as Jellyfin's playlist gives it, relative to /Videos/{itemId}/, such as 'hls1/main/0.ts?...'. */
  uri: string;
}

export interface StitchedSegment {
  /** The segment's full address on Jellyfin, with GGTV's API key. */
  url: string;
  duration: number;
  /** 0 for episode 1, 1 for episode 2. */
  episode: number;
}

/** The segments of a Jellyfin media playlist, in order. Text that isn't HLS, or that lists no segment, is a contract error. */
export function parseMediaPlaylist(text: string): Segment[] {
  if (!text.trimStart().startsWith('#EXTM3U')) {
    throw new JellyfinError('contract', MEDIA_ENDPOINT, 'the answer is not an HLS playlist');
  }
  const segments: Segment[] = [];
  let duration: number | null = null;
  for (const line of text.split(/\r?\n/).map((entry) => entry.trim())) {
    if (line.startsWith('#EXTINF:')) {
      duration = Number.parseFloat(line.slice('#EXTINF:'.length));
    } else if (line !== '' && !line.startsWith('#')) {
      if (duration === null || !Number.isFinite(duration) || duration <= 0) {
        throw new JellyfinError('contract', MEDIA_ENDPOINT, 'a segment has no valid duration');
      }
      segments.push({ duration, uri: line });
      duration = null;
    }
  }
  if (segments.length === 0) {
    throw new JellyfinError('contract', MEDIA_ENDPOINT, 'the playlist lists no segment');
  }
  return segments;
}

/** The segments from the one playing at startSeconds onwards: those that end at or before it are left out. */
export function segmentsFrom(segments: readonly Segment[], startSeconds: number): Segment[] {
  let end = 0;
  return segments.filter((segment) => {
    end += segment.duration;
    return end > startSeconds;
  });
}

/**
 * A segment's full address on Jellyfin, for Jellyfin's tuner to fetch: resolved against /Videos/{itemId}/, with GGTV's
 * API key as ApiKey (any key already in it is replaced). The stitched playlist that lists these addresses answers
 * anyone on the network, so anyone who requests it gets the key: the spike is off unless GGTV_SPIKE=1, warns about
 * this at start-up, and should use a dedicated key (stage 3 decides how channel segments are authorised). An address
 * that points away from Jellyfin is a contract error, so the key is never sent anywhere else.
 */
export function signedSegmentUrl(baseUrl: string, itemId: string, uri: string, apiKey: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '');
  const url = new URL(uri, `${base}/Videos/${encodeURIComponent(itemId)}/`);
  if (url.origin !== new URL(base).origin) {
    throw new JellyfinError('contract', MEDIA_ENDPOINT, 'a segment address points away from Jellyfin');
  }
  url.searchParams.delete('api_key');
  url.searchParams.delete('ApiKey');
  url.searchParams.set('ApiKey', apiKey);
  return url.toString();
}

/**
 * The live playlist `position` seconds after the tune-in. The segment playing then sits third from the end of the
 * window (JOIN_FROM_END), where players join, so a viewer sees what the guide says is on: the window holds up to 3
 * segments before it and 2 after it, WINDOW_SEGMENTS in all. #EXT-X-DISCONTINUITY comes before the first segment of
 * the next episode, #EXT-X-MEDIA-SEQUENCE and #EXT-X-DISCONTINUITY-SEQUENCE count what has left the window, and
 * #EXT-X-ENDLIST follows the last segment.
 */
export function renderLivePlaylist(segments: readonly StitchedSegment[], position: number): string {
  let playing = 0;
  let elapsed = 0;
  while (playing < segments.length - 1 && elapsed + segments[playing].duration <= position) {
    elapsed += segments[playing].duration;
    playing += 1;
  }
  const first = Math.max(0, playing - (WINDOW_SEGMENTS - JOIN_FROM_END));

  let discontinuities = 0;
  for (let index = 1; index <= first; index += 1) {
    if (segments[index].episode !== segments[index - 1].episode) {
      discontinuities += 1;
    }
  }

    const window = segments.slice(first, playing + JOIN_FROM_END);
  const targetDuration = Math.ceil(Math.max(...segments.map((segment) => segment.duration)));
  const lines = [
    '#EXTM3U',
    '#EXT-X-VERSION:3',
    `#EXT-X-TARGETDURATION:${targetDuration}`,
    `#EXT-X-MEDIA-SEQUENCE:${first}`,
    `#EXT-X-DISCONTINUITY-SEQUENCE:${discontinuities}`,
  ];

  window.forEach((segment, index) => {
    if (index > 0 && segment.episode !== window[index - 1].episode) {
      lines.push('#EXT-X-DISCONTINUITY');
    }
    lines.push(`#EXTINF:${segment.duration.toFixed(3)},`, segment.url);
  });
  if (first + window.length === segments.length) {
    lines.push('#EXT-X-ENDLIST');
  }
  return `${lines.join('\n')}\n`;
}
