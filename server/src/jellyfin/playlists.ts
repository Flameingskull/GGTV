import { idBatches } from './batches.js';
import { fields } from './contract.js';
import { JellyfinError } from './errors.js';
import type { JellyfinHttp } from './http.js';
import { DEFAULT_ITEM_FIELDS } from './items.js';
import { parseItemsPage } from './parse.js';
import type { ItemsPage } from './types.js';

// Mirror playlists (#13): one Jellyfin playlist per channel, for clients without Live TV. Writes are sent once. An
// entry is named by its playlistItemId (from getPlaylistItems), not the item's own id, since an episode can be in a
// playlist twice. Long lists go in batches, so no request address grows too long for Jellyfin to accept.

export interface NewPlaylist {
  name: string;
  /** The person the playlist belongs to. */
  userId: string;
  /** Items to start with, in order. Default none. */
  itemIds?: readonly string[];
  /** Default 'Video'. */
  mediaType?: string;
  /** Whether everyone on the server may see it. Default false: only its owner does, as channels are private. */
  isPublic?: boolean;
}

export interface PlaylistItemsQuery {
  userId: string;
  startIndex?: number;
  limit?: number;
  /** Extra fields to ask for, added to Overview and Genres (DEFAULT_ITEM_FIELDS). */
  fields?: readonly string[];
}

function itemsPath(playlistId: string): string {
  return `/Playlists/${encodeURIComponent(playlistId)}/Items`;
}

// A failed batch's own error, with how far the list got added to its message. Kind, status and endpoint stay.
function withProgress(error: JellyfinError, progress: string): JellyfinError {
  const detail = error.message.replace(`${error.endpoint}: `, '');
  return new JellyfinError(error.kind, error.endpoint, `${detail} ${progress}`, error.status);
}

/** Creates a playlist (POST /Playlists) and answers its id. */
export async function createPlaylist(http: JellyfinHttp, playlist: NewPlaylist): Promise<string> {
  const answer = await http.send('POST', '/Playlists', {
    body: {
      Name: playlist.name,
      Ids: playlist.itemIds ?? [],
      UserId: playlist.userId,
      MediaType: playlist.mediaType ?? 'Video',
      IsPublic: playlist.isPublic ?? false,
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
    fields: [...new Set([...DEFAULT_ITEM_FIELDS, ...(query.fields ?? [])])],
    enableUserData: true,
  });
  return parseItemsPage(answer, 'GET /Playlists/{playlistId}/Items', true);
}

/**
 * Adds items at the end of a playlist, in order (POST /Playlists/{playlistId}/Items), ID_BATCH_SIZE at a time. No
 * items sends nothing. If a batch fails, the batches before it stay added and the error says how many items were
 * added before it. After a timeout the failed batch may have landed too: read getPlaylistItems before trying again.
 */
export async function addPlaylistItems(
  http: JellyfinHttp,
  playlistId: string,
  userId: string,
  itemIds: readonly string[],
): Promise<void> {
  let added = 0;
  for (const batch of idBatches(itemIds)) {
    try {
      await http.send('POST', itemsPath(playlistId), { query: { ids: batch, userId } });
    } catch (error) {
      if (error instanceof JellyfinError) {
        throw withProgress(error, `after ${added} of ${itemIds.length} items were added`);
      }
      throw error;
    }
    added += batch.length;
  }
}

/**
 * Removes entries by their playlistItemId (DELETE /Playlists/{playlistId}/Items), ID_BATCH_SIZE at a time. None sends
 * nothing. If a batch fails, the error says how many entries were removed before it; after a timeout the failed batch
 * may have gone too, so read getPlaylistItems before trying again.
 */
export async function removePlaylistItems(
  http: JellyfinHttp,
  playlistId: string,
  entryIds: readonly string[],
): Promise<void> {
  let removed = 0;
  for (const batch of idBatches(entryIds)) {
    try {
      await http.send('DELETE', itemsPath(playlistId), { query: { entryIds: batch } });
    } catch (error) {
      if (error instanceof JellyfinError) {
        throw withProgress(error, `after ${removed} of ${entryIds.length} items were removed`);
      }
      throw error;
    }
    removed += batch.length;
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
