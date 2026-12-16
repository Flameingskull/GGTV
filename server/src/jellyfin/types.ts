// The Jellyfin shapes GGTV relies on, shared by the client's endpoint modules (#13). Supported from Jellyfin 12.4.0,
// and proven against it. Each is read by a parser in parse.ts that fails with a contract error when a field the code
// relies on is missing. Jellyfin's PascalCase names become camelCase here; dates stay Jellyfin's ISO 8601 text.

/** Jellyfin counts time in ticks: 10,000,000 ticks are one second. */
export const TICKS_PER_SECOND = 10_000_000;

export interface JellyfinUser {
  id: string;
  name: string;
  isAdministrator: boolean;
}

export interface SignInResult {
  user: JellyfinUser;
  /** The person's own Jellyfin session token. Never log it. */
  accessToken: string;
}

export interface SystemInfo {
  id: string;
  serverName: string;
  version: string;
}

export interface UserData {
  playbackPositionTicks: number;
  playCount: number;
  played: boolean;
  lastPlayedDate: string | null;
}

export interface JellyfinItem {
  id: string;
  name: string;
  /** Episode, Movie, Series, Season, Playlist, ... */
  type: string;
  mediaType: string | null;
  seriesId: string | null;
  seriesName: string | null;
  seasonId: string | null;
  seasonName: string | null;
  /** The episode's number in its season. */
  indexNumber: number | null;
  /** The season's number. */
  parentIndexNumber: number | null;
  runTimeTicks: number | null;
  premiereDate: string | null;
  productionYear: number | null;
  overview: string | null;
  genres: string[];
  officialRating: string | null;
  communityRating: number | null;
  /** The entry's own id in a playlist (GET /Playlists/{id}/Items only); moves and removals use it. */
  playlistItemId: string | null;
  /** The viewer's progress. Every read that names a user requires it; null only on a session's now-playing item. */
  userData: UserData | null;
}

export interface ItemsPage {
  items: JellyfinItem[];
  totalRecordCount: number;
  startIndex: number;
}
