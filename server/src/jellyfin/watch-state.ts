import { fields } from './contract.js';
import type { JellyfinHttp } from './http.js';
import { parseUserData } from './parse.js';
import type { UserData } from './types.js';

// Watch state (#13): mark an item played or unplayed, and read or save a person's progress on it. Each call names the
// user, because GGTV's API key acts for no one in particular. Writes are sent once, and each answers the item's user
// data after the change. For undo, read getUserData before the write and pass that to restoreUserData afterwards.

export interface UserDataUpdate {
  playbackPositionTicks?: number;
  played?: boolean;
  playCount?: number;
  /** ISO 8601, such as '2026-11-27T20:15:00.000Z'. */
  lastPlayedDate?: string;
}

function playedPath(itemId: string): string {
  return `/UserPlayedItems/${encodeURIComponent(itemId)}`;
}

function userDataPath(itemId: string): string {
  return `/UserItems/${encodeURIComponent(itemId)}/UserData`;
}

/** Marks an item played for the user (POST /UserPlayedItems/{itemId}), on datePlayed if given, else now. */
export async function markPlayed(
  http: JellyfinHttp,
  userId: string,
  itemId: string,
  datePlayed?: string,
): Promise<UserData> {
  const answer = await http.send('POST', playedPath(itemId), { query: { userId, datePlayed } });
  return parseUserData(fields(answer, 'POST /UserPlayedItems/{itemId}'));
}

/**
 * Marks an item unplayed for the user (DELETE /UserPlayedItems/{itemId}). Jellyfin also clears its play count, resume
 * point and last-played date, so the item counts as never watched: this is not an undo. Use restoreUserData for that.
 */
export async function markUnplayed(http: JellyfinHttp, userId: string, itemId: string): Promise<UserData> {
  const answer = await http.send('DELETE', playedPath(itemId), { query: { userId } });
  return parseUserData(fields(answer, 'DELETE /UserPlayedItems/{itemId}'));
}

/** The user's progress on an item (GET /UserItems/{itemId}/UserData). */
export async function getUserData(http: JellyfinHttp, userId: string, itemId: string): Promise<UserData> {
  const answer = await http.getJson(userDataPath(itemId), { userId });
  return parseUserData(fields(answer, 'GET /UserItems/{itemId}/UserData'));
}

/**
 * Saves the parts of the user's progress that are set, such as a resume position (POST /UserItems/{itemId}/UserData).
 * Parts left out stay as they are in Jellyfin.
 */
export async function saveUserData(
  http: JellyfinHttp,
  userId: string,
  itemId: string,
  update: UserDataUpdate,
): Promise<UserData> {
  const answer = await http.send('POST', userDataPath(itemId), {
    query: { userId },
    body: {
      PlaybackPositionTicks: update.playbackPositionTicks,
      Played: update.played,
      PlayCount: update.playCount,
      LastPlayedDate: update.lastPlayedDate,
    },
  });
  return parseUserData(fields(answer, 'POST /UserItems/{itemId}/UserData'));
}

/**
 * Puts the user's progress on an item back to what getUserData read before a write: the undo for watch-state writes.
 * Jellyfin's UserData save leaves a field sent as null as it is (UserDataManager.SaveUserData sets LastPlayedDate only
 * when it has a value, from 10.9 on), so a null date can't be sent. When the earlier date was null, the item is first
 * marked unplayed, the one call that clears the date, and the rest is then saved: two writes. If the second fails,
 * the item is left as never watched; calling restoreUserData again finishes the undo.
 */
export async function restoreUserData(
  http: JellyfinHttp,
  userId: string,
  itemId: string,
  before: UserData,
): Promise<UserData> {
  if (before.lastPlayedDate === null) {
    await markUnplayed(http, userId, itemId);
  }
  return saveUserData(http, userId, itemId, {
    playbackPositionTicks: before.playbackPositionTicks,
    played: before.played,
    playCount: before.playCount,
    lastPlayedDate: before.lastPlayedDate ?? undefined,
  });
}
