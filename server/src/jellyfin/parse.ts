import { fields } from './contract.js';
import type { Fields } from './contract.js';
import type { ItemsPage, JellyfinItem, JellyfinUser, UserData } from './types.js';

// Parsers for the shared Jellyfin shapes (#13). Required fields use the throwing readers, so a missing one is a
// contract error that names it; everything else is optional and reads as null.

export function parseUserData(f: Fields): UserData {
  return {
    playbackPositionTicks: f.num('PlaybackPositionTicks'),
    playCount: f.num('PlayCount'),
    played: f.bool('Played'),
    lastPlayedDate: f.optStr('LastPlayedDate'),
  };
}

export function parseUser(f: Fields): JellyfinUser {
  return {
    id: f.str('Id'),
    name: f.str('Name'),
    isAdministrator: f.obj('Policy').bool('IsAdministrator'),
  };
}

/** With requireUserData, an item without UserData is a contract error: a read that names a user carries progress. */
export function parseItem(f: Fields, requireUserData = false): JellyfinItem {
  const userData = requireUserData ? f.obj('UserData') : f.optObj('UserData');
  return {
    id: f.str('Id'),
    name: f.str('Name'),
    type: f.str('Type'),
    mediaType: f.optStr('MediaType'),
    seriesId: f.optStr('SeriesId'),
    seriesName: f.optStr('SeriesName'),
    seasonId: f.optStr('SeasonId'),
    seasonName: f.optStr('SeasonName'),
    indexNumber: f.optNum('IndexNumber'),
    parentIndexNumber: f.optNum('ParentIndexNumber'),
    runTimeTicks: f.optNum('RunTimeTicks'),
    premiereDate: f.optStr('PremiereDate'),
    productionYear: f.optNum('ProductionYear'),
    overview: f.optStr('Overview'),
    genres: f.strList('Genres'),
    officialRating: f.optStr('OfficialRating'),
    communityRating: f.optNum('CommunityRating'),
    playlistItemId: f.optStr('PlaylistItemId'),
    userData: userData === null ? null : parseUserData(userData),
  };
}

/**
 * Reads the answer of Items, NextUp, Episodes, Resume and playlist items: { Items, TotalRecordCount, StartIndex }.
 * The reads that name a user pass requireUserData, so an answer without the viewer's progress fails loudly.
 */
export function parseItemsPage(value: unknown, endpoint: string, requireUserData = false): ItemsPage {
  const f = fields(value, endpoint);
  return {
    items: f.objList('Items').map((item) => parseItem(item, requireUserData)),
    totalRecordCount: f.num('TotalRecordCount'),
    startIndex: f.optNum('StartIndex') ?? 0,
  };
}
