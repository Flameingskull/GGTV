import { JellyfinError } from './errors.js';
import { buildUrl } from './http.js';
import type { JellyfinHttp, Query } from './http.js';

// An episode's HLS stream from Jellyfin (#13): the master.m3u8 address, and the master playlist itself with the paths
// of its stream playlists. GGTV never streams video itself; it reads Jellyfin's playlists (design, "Jellyfin
// delivers all media"). The API key is never put in these addresses: fetch them through JellyfinHttp.

const MASTER_ENDPOINT = 'GET /Videos/{itemId}/master.m3u8';

export interface MasterPlaylistOptions {
  /** Jellyfin 10.9 and later require it; for most items it is the item's own id. */
  mediaSourceId: string;
  /** With playSessionId, names the stream's session so DELETE /Videos/ActiveEncodings can end it. */
  deviceId: string;
  playSessionId: string;
  videoCodec?: string;
  audioCodec?: string;
  maxStreamingBitrate?: number;
  /** Such as 'ts' or 'mp4'. */
  segmentContainer?: string;
  startTimeTicks?: number;
}

export function masterPlaylistPath(itemId: string): string {
  return `/Videos/${encodeURIComponent(itemId)}/master.m3u8`;
}

function masterPlaylistQuery(options: MasterPlaylistOptions): Query {
  return {
    mediaSourceId: options.mediaSourceId,
    deviceId: options.deviceId,
    playSessionId: options.playSessionId,
    videoCodec: options.videoCodec,
    audioCodec: options.audioCodec,
    maxStreamingBitrate: options.maxStreamingBitrate,
    segmentContainer: options.segmentContainer,
    startTimeTicks: options.startTimeTicks,
  };
}

/** The full master.m3u8 address for an item, without the API key. */
export function buildMasterPlaylistUrl(baseUrl: string, itemId: string, options: MasterPlaylistOptions): string {
  return buildUrl(baseUrl, masterPlaylistPath(itemId), masterPlaylistQuery(options));
}

/**
 * The paths of the stream playlists a master playlist names, resolved against /Videos/{itemId}/ so they can be read
 * with http.getText. Any api_key or ApiKey in them is removed. A playlist that names none is a contract error.
 */
export function variantPaths(itemId: string, playlist: string): string[] {
  const uris = playlist
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));
  if (uris.length === 0) {
    throw new JellyfinError('contract', MASTER_ENDPOINT, 'the playlist names no stream');
  }
  return uris.map((uri) => {
    if (uri.startsWith('/') || uri.includes('://')) {
      throw new JellyfinError('contract', MASTER_ENDPOINT, 'a stream address is not relative');
    }
    const url = new URL(uri, `http://jellyfin.invalid${masterPlaylistPath(itemId).replace(/master\.m3u8$/, '')}`);
    url.searchParams.delete('api_key');
    url.searchParams.delete('ApiKey');
    return url.pathname + url.search;
  });
}

/** The master playlist's text isn't kept: Jellyfin puts the API key in it (api_key in each stream address). */
export interface MasterPlaylist {
  /** From variantPaths: each stream playlist's path and query, ready for http.getText. */
  variantPaths: string[];
}

/** Reads an item's master playlist (GET /Videos/{itemId}/master.m3u8). Text that isn't HLS is a contract error. */
export async function getMasterPlaylist(
  http: JellyfinHttp,
  itemId: string,
  options: MasterPlaylistOptions,
): Promise<MasterPlaylist> {
  const text = await http.getText(masterPlaylistPath(itemId), masterPlaylistQuery(options));
  if (!text.trimStart().startsWith('#EXTM3U')) {
    throw new JellyfinError('contract', MASTER_ENDPOINT, 'the answer is not an HLS playlist');
  }
  return { variantPaths: variantPaths(itemId, text) };
}

/**
 * Ends the transcode behind one stream (DELETE /Videos/ActiveEncodings), named by the deviceId and playSessionId its
 * master.m3u8 address carried. Sent once. Both are required: a deviceId alone would end every stream of that device.
 */
export async function stopEncoding(http: JellyfinHttp, deviceId: string, playSessionId: string): Promise<void> {
  if (deviceId.trim() === '' || playSessionId.trim() === '') {
    throw new RangeError('stopEncoding needs a deviceId and a playSessionId, so it never ends another stream');
  }
  await http.send('DELETE', '/Videos/ActiveEncodings', { query: { deviceId, playSessionId } });
}
