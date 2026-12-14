import { JellyfinError } from './errors.js';

// Readers for Jellyfin's JSON answers (#13). A field the code relies on that is missing or of the wrong type is a
// contract error, so an API change after a Jellyfin upgrade fails loudly instead of giving wrong watch state.

export interface Fields {
  str(key: string): string;
  optStr(key: string): string | null;
  num(key: string): number;
  optNum(key: string): number | null;
  bool(key: string): boolean;
  optBool(key: string): boolean | null;
  /** A list of strings; a missing list reads as empty. */
  strList(key: string): string[];
  obj(key: string): Fields;
  optObj(key: string): Fields | null;
  /** A required list of objects. */
  objList(key: string): Fields[];
}

export function contractError(endpoint: string, where: string, problem: string): JellyfinError {
  return new JellyfinError('contract', endpoint, `${where} ${problem}`);
}

/** Reads a list of objects, such as the answer of GET /Sessions. */
export function fieldsList(value: unknown, endpoint: string, where = 'response'): Fields[] {
  if (!Array.isArray(value)) {
    throw contractError(endpoint, where, 'is not a list');
  }
  return value.map((entry: unknown, index: number) => fields(entry, endpoint, `${where}[${index}]`));
}

/** Reads one object. Each reader names the missing field in its error, such as 'response.Items[0].Id is missing'. */
export function fields(value: unknown, endpoint: string, where = 'response'): Fields {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw contractError(endpoint, where, 'is not an object');
  }
  const record = value as Readonly<Record<string, unknown>>;
  const fail = (key: string, problem: string): JellyfinError => contractError(endpoint, `${where}.${key}`, problem);
  const missing = (key: string): boolean => record[key] === undefined || record[key] === null;
  const typed = (key: string, type: 'string' | 'number' | 'boolean'): unknown => {
    const found = record[key];
    if (found === undefined || found === null) {
      throw fail(key, 'is missing');
    }
    if (typeof found !== type) {
      throw fail(key, `is not a ${type}`);
    }
    return found;
  };
  return {
    str: (key) => String(typed(key, 'string')),
    optStr: (key) => (missing(key) ? null : String(typed(key, 'string'))),
    num: (key) => Number(typed(key, 'number')),
    optNum: (key) => (missing(key) ? null : Number(typed(key, 'number'))),
    bool: (key) => typed(key, 'boolean') === true,
    optBool: (key) => (missing(key) ? null : typed(key, 'boolean') === true),
    strList: (key) => {
      if (missing(key)) {
        return [];
      }
      const list = record[key];
      if (!Array.isArray(list) || !list.every((entry: unknown) => typeof entry === 'string')) {
        throw fail(key, 'is not a list of text');
      }
      return list.map((entry: unknown) => String(entry));
    },
    obj: (key) => {
      if (missing(key)) {
        throw fail(key, 'is missing');
      }
      return fields(record[key], endpoint, `${where}.${key}`);
    },
    optObj: (key) => (missing(key) ? null : fields(record[key], endpoint, `${where}.${key}`)),
    objList: (key) => {
      if (missing(key)) {
        throw fail(key, 'is missing');
      }
      return fieldsList(record[key], endpoint, `${where}.${key}`);
    },
  };
}
