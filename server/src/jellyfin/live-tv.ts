import { fields } from './contract.js';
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
  /** Set to change a tuner already registered; leave out to add a new one. */
  id?: string;
  url: string;
  friendlyName?: string;
  tunerCount?: number;
}

export interface ListingProviderInput {
  /** Set to change a guide already registered; leave out to add a new one. */
  id?: string;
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

/** Registers an M3U tuner, or changes the one named by input.id (POST /LiveTv/TunerHosts). */
export async function addTunerHost(http: JellyfinHttp, input: TunerHostInput): Promise<TunerHost> {
  const answer = await http.send('POST', '/LiveTv/TunerHosts', {
    body: { Id: input.id, Type: 'm3u', Url: input.url, FriendlyName: input.friendlyName, TunerCount: input.tunerCount },
  });
  return parseTunerHost(fields(answer, 'POST /LiveTv/TunerHosts'));
}

/** Removes a registered tuner (DELETE /LiveTv/TunerHosts). */
export async function deleteTunerHost(http: JellyfinHttp, id: string): Promise<void> {
  await http.send('DELETE', '/LiveTv/TunerHosts', { query: { id } });
}

/** Registers an XMLTV guide, or changes the one named by input.id (POST /LiveTv/ListingProviders). */
export async function addListingProvider(http: JellyfinHttp, input: ListingProviderInput): Promise<ListingProvider> {
  const answer = await http.send('POST', '/LiveTv/ListingProviders', {
    query: { validateListings: input.validate === true, validateLogin: false },
    body: { Id: input.id, Type: 'xmltv', Path: input.path, EnableAllTuners: input.enableAllTuners ?? true },
  });
  return parseListingProvider(fields(answer, 'POST /LiveTv/ListingProviders'));
}

/** Removes a registered guide (DELETE /LiveTv/ListingProviders). */
export async function deleteListingProvider(http: JellyfinHttp, id: string): Promise<void> {
  await http.send('DELETE', '/LiveTv/ListingProviders', { query: { id } });
}
