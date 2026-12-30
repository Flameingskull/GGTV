import { ID_BATCH_SIZE, idBatches } from './batches.js';
import type { JellyfinHttp } from './http.js';
import { parseItemsPage } from './parse.js';
import type { ItemsPage } from './types.js';

// Library reads: Items, Next Up, a series' episodes in order, and in-progress items (#13). Each names the user, so
// every answer carries that user's progress (UserData) and respects their library access.

/** Fields Jellyfin leaves out unless asked; the rest of JellyfinItem comes by default. */
export const DEFAULT_ITEM_FIELDS: readonly string[] = ['Overview', 'Genres'];

interface PageQuery {
  userId: string;
  startIndex?: number;
  limit?: number;
  /** Extra fields to ask for, added to Overview and Genres (DEFAULT_ITEM_FIELDS). */
  fields?: readonly string[];
}

export interface ItemsQuery extends PageQuery {
  parentId?: string;
  ids?: readonly string[];
  /** Such as ['Episode', 'Movie']. */
  includeItemTypes?: readonly string[];
  recursive?: boolean;
  isPlayed?: boolean;
  /** Such as ['IsResumable']. */
  filters?: readonly string[];
  /** Such as ['SortName']. */
  sortBy?: readonly string[];
  sortOrder?: 'Ascending' | 'Descending';
  searchTerm?: string;
}

export interface NextUpQuery extends PageQuery {
  seriesId?: string;
}

export interface EpisodesQuery extends PageQuery {
  seasonId?: string;
}

export interface ResumeQuery extends PageQuery {
  parentId?: string;
  /** Default ['Video']. */
  mediaTypes?: readonly string[];
}

function pageQuery(query: PageQuery): Record<string, string | number | readonly string[] | undefined> {
  return {
    userId: query.userId,
    startIndex: query.startIndex,
    limit: query.limit,
    fields: [...new Set([...DEFAULT_ITEM_FIELDS, ...(query.fields ?? [])])],
  };
}

/**
 * Library items with metadata and filters (GET /Items). A list of more than ID_BATCH_SIZE ids is asked for in
 * batches, so no address grows too long, and the answers are joined in batch order. A sort, limit or start index would
 * apply to each batch, not to the whole list, so with that many ids any of them is a RangeError before any call. An
 * empty id list answers no items without asking Jellyfin, which would read it as "every item".
 */
export async function getItems(http: JellyfinHttp, query: ItemsQuery): Promise<ItemsPage> {
  if (query.ids !== undefined && query.ids.length === 0) {
    return { items: [], totalRecordCount: 0, startIndex: 0 };
  }
  if (query.ids !== undefined && query.ids.length > ID_BATCH_SIZE) {
    const wholeList = [query.sortBy, query.sortOrder, query.startIndex, query.limit];
    if (wholeList.some((value) => value !== undefined)) {
      throw new RangeError(`sort, limit and start index can't be used with more than ${ID_BATCH_SIZE} ids`);
    }
    const pages: ItemsPage[] = [];
    for (const ids of idBatches(query.ids)) {
      pages.push(await getItems(http, { ...query, ids }));
    }
    const totalRecordCount = pages.reduce((sum, page) => sum + page.totalRecordCount, 0);
    return { items: pages.flatMap((page) => page.items), totalRecordCount, startIndex: 0 };
  }
  const answer = await http.getJson('/Items', {
    ...pageQuery(query),
    parentId: query.parentId,
    ids: query.ids,
    includeItemTypes: query.includeItemTypes,
    recursive: query.recursive,
    isPlayed: query.isPlayed,
    filters: query.filters,
    sortBy: query.sortBy,
    sortOrder: query.sortOrder,
    searchTerm: query.searchTerm,
    enableUserData: true,
  });
  return parseItemsPage(answer, 'GET /Items', true);
}

/** The user's Next Up episodes (GET /Shows/NextUp), optionally for one series. */
export async function getNextUp(http: JellyfinHttp, query: NextUpQuery): Promise<ItemsPage> {
  const answer = await http.getJson('/Shows/NextUp', {
    ...pageQuery(query),
    seriesId: query.seriesId,
    enableUserData: true,
  });
  return parseItemsPage(answer, 'GET /Shows/NextUp', true);
}

/** A series' episodes in Jellyfin's order, season by season (GET /Shows/{seriesId}/Episodes). */
export async function getEpisodes(http: JellyfinHttp, seriesId: string, query: EpisodesQuery): Promise<ItemsPage> {
  const answer = await http.getJson(`/Shows/${encodeURIComponent(seriesId)}/Episodes`, {
    ...pageQuery(query),
    seasonId: query.seasonId,
    enableUserData: true,
  });
  return parseItemsPage(answer, 'GET /Shows/{seriesId}/Episodes', true);
}

/** The user's started-but-unfinished items (GET /UserItems/Resume). */
export async function getResumeItems(http: JellyfinHttp, query: ResumeQuery): Promise<ItemsPage> {
  const answer = await http.getJson('/UserItems/Resume', {
    ...pageQuery(query),
    parentId: query.parentId,
    mediaTypes: query.mediaTypes ?? ['Video'],
    enableUserData: true,
  });
  return parseItemsPage(answer, 'GET /UserItems/Resume', true);
}
