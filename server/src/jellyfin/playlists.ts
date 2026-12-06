import { fields } from './contract.js';
import type { JellyfinHttp } from './http.js';
import { DEFAULT_ITEM_FIELDS } from './items.js';
import { parseItemsPage } from './parse.js';
import type { ItemsPage } from './types.js';

// Mirror playlists (#13): one Jellyfin playlist per channel, for clients without Live TV. Writes are sent once. An
// entry is named by its playlistItemId (from getPlaylistItems), not the item's own id, since an episode can be in a
// playlist twice. Long lists go in batches, so no request address grows too long for Jellyfin to accept.

/** Ids per request when adding or removing entries. */
export const PLAYLIST_BATCH_SIZE = 100;

export interface NewPlaylist {
  name: string;
  /** The person the playlist belongs to. */
  userId: string;
  /** Items to start with, in order. Default none. */
  itemIds?: readonly string[];
  /** Default 'Video'. */
  mediaType?: string;
}

export interface PlaylistItemsQuery {
  userId: string;
  startIndex?: number;
  limit?: number;
  /** Extra fields to ask for. Default DEFAULT_ITEM_FIELDS. */
  fields?: readonly string[];
}

function itemsPath(playlistId: string): string {
  return `/Playlists/${encodeURIComponent(playlistId)}/Items`;
}

function batches(ids: readonly string[]): string[][] {
  const result: string[][] = [];
  for (let start = 0; start < ids.length; start += PLAYLIST_BATCH_SIZE) {
    result.push(ids.slice(start, start + PLAYLIST_BATCH_SIZE));
  }
  return result;
}

/** Creates a playlist (POST /Playlists) and answers its id. */
export async function createPlaylist(http: JellyfinHttp, playlist: NewPlaylist): Promise<string> {
  const answer = await http.send('POST', '/Playlists', {
    body: {
      Name: playlist.name,
      Ids: playlist.itemIds ?? [],
      UserId: playlist.userId,
      MediaType: playlist.mediaType ?? 'Video',
    },
  });
  return fields(answer, 'POST /Playlists').str('Id');
}

/** A playlist's entries in order, each with its playlistItemId (GET /Playlists/{playlistId}/Items). */
export async function getPlaylistItems(
  http: JellyfinHttp,
  playlistId: string,
  query: PlaylistItemsQuery,
): Promise<ItemsPage> {
  const answer = await http.getJson(itemsPath(playlistId), {
    userId: query.userId,
    startIndex: query.startIndex,
    limit: query.limit,
    fields: query.fields ?? DEFAULT_ITEM_FIELDS,
  });
  return parseItemsPage(answer, 'GET /Playlists/{playlistId}/Items');
}

/**
 * Adds items at the end of a playlist, in order (POST /Playlists/{playlistId}/Items), PLAYLIST_BATCH_SIZE at a time.
 * No items sends nothing. If a batch fails, the batches before it stay added and the error says which call failed.
 */
export async function addPlaylistItems(
  http: JellyfinHttp,
  playlistId: string,
  userId: string,
  itemIds: readonly string[],
): Promise<void> {
  for (const batch of batches(itemIds)) {
    await http.send('POST', itemsPath(playlistId), { query: { ids: batch, userId } });
  }
}

/** Removes entries by their playlistItemId (DELETE /Playlists/{playlistId}/Items), in batches. None sends nothing. */
export async function removePlaylistItems(
  http: JellyfinHttp,
  playlistId: string,
  entryIds: readonly string[],
): Promise<void> {
  for (const batch of batches(entryIds)) {
    await http.send('DELETE', itemsPath(playlistId), { query: { entryIds: batch } });
  }
}

/**
 * Moves an entry, named by its playlistItemId, to a position counted from 0
 * (POST /Playlists/{playlistId}/Items/{itemId}/Move/{newIndex}).
 */
export async function movePlaylistItem(
  http: JellyfinHttp,
  playlistId: string,
  entryId: string,
  newIndex: number,
): Promise<void> {
  if (!Number.isInteger(newIndex) || newIndex < 0) {
    throw new RangeError(`newIndex must be a whole number of 0 or more, not ${newIndex}`);
  }
  await http.send('POST', `${itemsPath(playlistId)}/${encodeURIComponent(entryId)}/Move/${newIndex}`);
}
