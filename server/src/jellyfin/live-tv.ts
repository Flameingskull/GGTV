import { contractError, fields } from './contract.js';
import type { Fields } from './contract.js';
import type { JellyfinHttp } from './http.js';

// Live TV setup (#13): the M3U tuner and the XMLTV guide GGTV registers in Jellyfin. getLiveTvConfiguration reads back
// what is registered, so setup can check it and never registers the same tuner twice. Writes are sent once.

export interface TunerHost {
  id: string;
  /** 'm3u' for GGTV's tuner. */
  type: string;
  /** The channel list address Jellyfin reads. */
  url: string;
  friendlyName: string | null;
  /** How many channels may play at once; 0 means no limit. */
  tunerCount: number | null;
}

export interface ListingProvider {
  id: string;
  /** 'xmltv' for GGTV's guide. */
  type: string;
  /** The guide address Jellyfin reads. */
  path: string | null;
  enableAllTuners: boolean;
}

export interface LiveTvConfiguration {
  tunerHosts: TunerHost[];
  listingProviders: ListingProvider[];
}

export interface TunerHostInput {
  url: string;
  friendlyName?: string;
  tunerCount?: number;
}

/** What updateTunerHost changes; every field left out keeps what Jellyfin has stored. */
export interface TunerHostChanges {
  url?: string;
  friendlyName?: string;
  tunerCount?: number;
}

/** What updateListingProvider changes; every field left out keeps what Jellyfin has stored. */
export interface ListingProviderChanges {
  path?: string;
  enableAllTuners?: boolean;
}

export interface ListingProviderInput {
  path: string;
  /** Default true: the guide covers every tuner. */
  enableAllTuners?: boolean;
  /** Default false. True has Jellyfin read the guide first, and refuse it if it can't. */
  validate?: boolean;
}

function parseTunerHost(f: Fields): TunerHost {
  return {
    id: f.str('Id'),
    type: f.str('Type'),
    url: f.str('Url'),
    friendlyName: f.optStr('FriendlyName'),
    tunerCount: f.optNum('TunerCount'),
  };
}

function parseListingProvider(f: Fields): ListingProvider {
  return { id: f.str('Id'), type: f.str('Type'), path: f.optStr('Path'), enableAllTuners: f.bool('EnableAllTuners') };
}

/** Every registered tuner and guide (GET /System/Configuration/livetv). */
export async function getLiveTvConfiguration(http: JellyfinHttp): Promise<LiveTvConfiguration> {
  const f = fields(await http.getJson('/System/Configuration/livetv'), 'GET /System/Configuration/livetv');
  return {
    tunerHosts: f.objList('TunerHosts').map(parseTunerHost),
    listingProviders: f.objList('ListingProviders').map(parseListingProvider),
  };
}

/** Registers a new M3U tuner (POST /LiveTv/TunerHosts). To change a registered one, use updateTunerHost. */
export async function addTunerHost(http: JellyfinHttp, input: TunerHostInput): Promise<TunerHost> {
  const answer = await http.send('POST', '/LiveTv/TunerHosts', {
    body: { Type: 'm3u', Url: input.url, FriendlyName: input.friendlyName, TunerCount: input.tunerCount },
  });
  return parseTunerHost(fields(answer, 'POST /LiveTv/TunerHosts'));
}

/** Removes a registered tuner (DELETE /LiveTv/TunerHosts). */
export async function deleteTunerHost(http: JellyfinHttp, id: string): Promise<void> {
  await http.send('DELETE', '/LiveTv/TunerHosts', { query: { id } });
}

/** Registers a new XMLTV guide (POST /LiveTv/ListingProviders). To change one, use updateListingProvider. */
export async function addListingProvider(http: JellyfinHttp, input: ListingProviderInput): Promise<ListingProvider> {
  const answer = await http.send('POST', '/LiveTv/ListingProviders', {
    query: { validateListings: input.validate === true, validateLogin: false },
    body: { Type: 'xmltv', Path: input.path, EnableAllTuners: input.enableAllTuners ?? true },
  });
  return parseListingProvider(fields(answer, 'POST /LiveTv/ListingProviders'));
}

/** Removes a registered guide (DELETE /LiveTv/ListingProviders). */
export async function deleteListingProvider(http: JellyfinHttp, id: string): Promise<void> {
  await http.send('DELETE', '/LiveTv/ListingProviders', { query: { id } });
}

// Jellyfin replaces the whole stored entry when one is saved, so a change starts from every field stored now, read raw.
async function storedEntry(
  http: JellyfinHttp,
  list: 'TunerHosts' | 'ListingProviders',
  id: string,
): Promise<Record<string, unknown>> {
  const endpoint = 'GET /System/Configuration/livetv';
  const answer = await http.getJson('/System/Configuration/livetv');
  const index = fields(answer, endpoint)
    .objList(list)
    .findIndex((entry) => entry.str('Id') === id);
  if (index === -1) {
    throw contractError(endpoint, `response.${list}`, `has no entry with the id ${id}`);
  }
  return { ...((answer as Record<string, unknown[]>)[list][index] as Record<string, unknown>) };
}

/**
 * Changes a registered tuner (POST /LiveTv/TunerHosts). Jellyfin replaces the whole stored entry, so this sends every
 * stored field back with only the given changes, and settings made in Jellyfin's dashboard stay. An id that isn't
 * registered is a contract error, and nothing is sent.
 */
export async function updateTunerHost(http: JellyfinHttp, id: string, changes: TunerHostChanges): Promise<TunerHost> {
  const entry = await storedEntry(http, 'TunerHosts', id);
  const body = {
    ...entry,
    Url: changes.url ?? entry.Url,
    FriendlyName: changes.friendlyName ?? entry.FriendlyName,
    TunerCount: changes.tunerCount ?? entry.TunerCount,
  };
  const answer = await http.send('POST', '/LiveTv/TunerHosts', { body });
  return parseTunerHost(fields(answer, 'POST /LiveTv/TunerHosts'));
}

/**
 * Changes a registered guide (POST /LiveTv/ListingProviders), keeping every stored field it isn't given, such as the
 * channel mappings and categories set in Jellyfin's dashboard. An id that isn't registered is a contract error.
 */
export async function updateListingProvider(
  http: JellyfinHttp,
  id: string,
  changes: ListingProviderChanges,
): Promise<ListingProvider> {
  const entry = await storedEntry(http, 'ListingProviders', id);
  const body = {
    ...entry,
    Path: changes.path ?? entry.Path,
    EnableAllTuners: changes.enableAllTuners ?? entry.EnableAllTuners,
  };
  const answer = await http.send('POST', '/LiveTv/ListingProviders', {
    query: { validateListings: false, validateLogin: false },
    body,
  });
  return parseListingProvider(fields(answer, 'POST /LiveTv/ListingProviders'));
}
