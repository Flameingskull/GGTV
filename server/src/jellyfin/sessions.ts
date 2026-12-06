import { fieldsList } from './contract.js';
import type { Fields } from './contract.js';
import type { JellyfinHttp } from './http.js';
import { parseItem } from './parse.js';
import type { JellyfinItem } from './types.js';

// Jellyfin's sessions (#13): who is watching what, on which device. GGTV reads them to see who is watching which
// channel; a channel played through Live TV shows here as its channel item.

export interface SessionPlayState {
  /** Where playback is; null when nothing plays. */
  positionTicks: number | null;
  isPaused: boolean;
  mediaSourceId: string | null;
  /** DirectPlay, DirectStream or Transcode; null when nothing plays. */
  playMethod: string | null;
}

export interface JellyfinSession {
  id: string;
  /** null for a session no one has signed in to (Jellyfin sends an all-zero id). */
  userId: string | null;
  userName: string | null;
  client: string | null;
  deviceId: string;
  deviceName: string | null;
  lastActivityDate: string;
  /** What the session plays now; null when nothing plays. */
  nowPlayingItem: JellyfinItem | null;
  playState: SessionPlayState;
}

export interface SessionsQuery {
  /** Only sessions active within this many seconds. */
  activeWithinSeconds?: number;
  deviceId?: string;
}

const NO_USER = /^0{8}-?0{4}-?0{4}-?0{4}-?0{12}$/;

function parsePlayState(f: Fields): SessionPlayState {
  return {
    positionTicks: f.optNum('PositionTicks'),
    isPaused: f.bool('IsPaused'),
    mediaSourceId: f.optStr('MediaSourceId'),
    playMethod: f.optStr('PlayMethod'),
  };
}

function parseSession(f: Fields): JellyfinSession {
  const userId = f.optStr('UserId');
  const nowPlaying = f.optObj('NowPlayingItem');
  return {
    id: f.str('Id'),
    userId: userId === null || NO_USER.test(userId) ? null : userId,
    userName: f.optStr('UserName'),
    client: f.optStr('Client'),
    deviceId: f.str('DeviceId'),
    deviceName: f.optStr('DeviceName'),
    lastActivityDate: f.str('LastActivityDate'),
    nowPlayingItem: nowPlaying === null ? null : parseItem(nowPlaying),
    playState: parsePlayState(f.obj('PlayState')),
  };
}

/** Jellyfin's current sessions (GET /Sessions). No sessions is an empty list. */
export async function getSessions(http: JellyfinHttp, query: SessionsQuery = {}): Promise<JellyfinSession[]> {
  const answer = await http.getJson('/Sessions', {
    activeWithinSeconds: query.activeWithinSeconds,
    deviceId: query.deviceId,
  });
  return fieldsList(answer, 'GET /Sessions').map(parseSession);
}
