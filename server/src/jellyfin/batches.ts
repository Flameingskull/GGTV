// Long id lists go to Jellyfin in batches, so no request address grows too long for it to accept (#13). 100 ids of 32
// hex digits keep an address near 3,500 characters, well under the 8 KB limit web servers usually set.

/** Ids per request when a call names many items. */
export const ID_BATCH_SIZE = 100;

/** Splits ids into lists of at most ID_BATCH_SIZE, in order. No ids gives no lists. */
export function idBatches(ids: readonly string[]): string[][] {
  const result: string[][] = [];
  for (let start = 0; start < ids.length; start += ID_BATCH_SIZE) {
    result.push(ids.slice(start, start + ID_BATCH_SIZE));
  }
  return result;
}
