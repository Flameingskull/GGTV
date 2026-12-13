import type { JellyfinHttp } from '../jellyfin/http.js';
import { getMasterPlaylist } from '../jellyfin/streams.js';
import type { SpikeConfig } from './config.js';
import { parseMediaPlaylist, renderLivePlaylist, segmentsFrom, signedSegmentUrl } from './hls.js';
import type { StitchedSegment } from './hls.js';

// The feasibility spike's one channel (#14): episode 1 from the start position, then episode 2. Jellyfin's playlists
// for both are read at the first request and kept while the channel is polled; the window moves with the clock from
// that first request. After IDLE_RESET_MS with no request, the next one starts again from the start position with new
// Jellyfin streaming sessions, so each test tune-in begins at the same place.

export const IDLE_RESET_MS = 60_000;
export const SPIKE_DEVICE_ID = 'ggtv-spike';

export interface SpikeChannel {
  /** The live HLS playlist as of now. */
  playlist(): Promise<string>;
  /** When the current tune-in started (milliseconds since 1970), or null when there is none. */
  startedAt(): number | null;
  /**
   * How long each episode plays in the current tune-in, in seconds: the sums of its stitched segments' durations,
   * episode 1 first. null when there is no tune-in or its read from Jellyfin failed.
   */
  episodeSeconds(): Promise<number[] | null>;
}

async function readEpisode(
  http: JellyfinHttp,
  config: SpikeConfig,
  episode: number,
  sessionId: string,
): Promise<StitchedSegment[]> {
  const itemId = config.episodeIds[episode];
  const master = await getMasterPlaylist(http, itemId, {
    mediaSourceId: itemId,
    deviceId: SPIKE_DEVICE_ID,
    playSessionId: `${sessionId}-${episode + 1}`,
    videoCodec: 'h264',
    audioCodec: 'aac',
    segmentContainer: 'ts',
  });
  const all = parseMediaPlaylist(await http.getText(master.variantPaths[0]));
  const segments = episode === 0 ? segmentsFrom(all, config.startSeconds) : all;
  if (segments.length === 0) {
    throw new Error(`GGTV_SPIKE_START_SECONDS (${config.startSeconds}) is past the end of episode 1.`);
  }
  return segments.map((segment) => ({
    url: signedSegmentUrl(config.jellyfinUrl, itemId, segment.uri, config.apiKey),
    duration: segment.duration,
    episode,
  }));
}

async function readChannel(http: JellyfinHttp, config: SpikeConfig, sessionId: string): Promise<StitchedSegment[]> {
  const first = await readEpisode(http, config, 0, sessionId);
  const second = await readEpisode(http, config, 1, sessionId);
  return [...first, ...second];
}

interface TuneIn {
  startedAt: number;
  segments: Promise<StitchedSegment[]>;
}

export function createSpikeChannel(http: JellyfinHttp, config: SpikeConfig, now: () => number): SpikeChannel {
  let tuneIn: TuneIn | null = null;
  let lastRequestAt = 0;

  return {
    async playlist() {
      const time = now();
      let current = tuneIn;
      if (current === null || time - lastRequestAt > IDLE_RESET_MS) {
        current = { startedAt: time, segments: readChannel(http, config, `ggtv-spike-${time}`) };
        tuneIn = current;
      }
      lastRequestAt = time;
      try {
        return renderLivePlaylist(await current.segments, (time - current.startedAt) / 1000);
      } catch (error) {
        // A failed read isn't kept: the next request tries Jellyfin again.
        if (tuneIn === current) {
          tuneIn = null;
        }
        throw error;
      }
    },
    startedAt() {
      return tuneIn !== null && now() - lastRequestAt <= IDLE_RESET_MS ? tuneIn.startedAt : null;
    },
    async episodeSeconds() {
      const current = tuneIn;
      if (current === null || now() - lastRequestAt > IDLE_RESET_MS) {
        return null;
      }
      try {
        const seconds = [0, 0];
        for (const segment of await current.segments) {
          seconds[segment.episode] += segment.duration;
        }
        return seconds;
      } catch {
        // The stream request that started this read reports the failure; the guide falls back to running times.
        return null;
      }
    },
  };
}
