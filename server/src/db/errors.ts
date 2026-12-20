import { SchemaRefusal } from './migrate.js';

// The lines GGTV prints when its database won't open at start-up (#142, #147, #148). Every set ends with a step a person
// can take: the /data hint for a file-system or SQLite open, permission, read-only, I/O or disk-full failure; the busy
// hint when another program holds the database; the damaged hint when the file is corrupt or isn't a SQLite database;
// nothing more for a schema refusal from runMigrations, whose own message says what to do; and the report hint for
// anything else.
const FILE_SYSTEM_CODES = [
  'SQLITE_CANTOPEN',
  'SQLITE_READONLY',
  'SQLITE_PERM',
  'SQLITE_IOERR',
  'SQLITE_FULL',
  'EACCES',
  'EPERM',
  'EROFS',
  'ENOENT',
  'ENOTDIR',
  'ENOSPC',
];

export const MOUNT_HINT = 'If /data is not mounted or GGTV cannot write to it, fix that and start GGTV again.';

export const BUSY_HINT = 'Another program or GGTV container is using this database. Stop it, then start GGTV again.';

export const REPORT_HINT = 'GGTV stopped before serving anything. Report the line above as a GGTV bug.';

export const DAMAGED_HINT =
  'The database file is damaged. Stop GGTV, move ggtv.db, ggtv.db-wal and ggtv.db-shm aside together, then either restore ggtv.db from a backup or leave it out to start with an empty database, and start GGTV again.';

const BUSY_CODES = ['SQLITE_BUSY', 'SQLITE_LOCKED'];

const DAMAGED_CODES = ['SQLITE_CORRUPT', 'SQLITE_NOTADB'];

// True for a listed code and its SQLite extended forms, such as SQLITE_READONLY_DBMOVED or SQLITE_BUSY_RECOVERY.
function hasCode(code: unknown, listed: readonly string[]): boolean {
  if (typeof code !== 'string') {
    return false;
  }
  return listed.some((name) => code === name || code.startsWith(`${name}_`));
}

export function databaseErrorLines(path: string, error: unknown): string[] {
  const reason = error instanceof Error ? error.message : String(error);
  const lines = [`error: GGTV couldn't open its database at ${path}: ${reason}`];
  const code = typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;
  if (hasCode(code, FILE_SYSTEM_CODES)) {
    lines.push(MOUNT_HINT);
  } else if (hasCode(code, BUSY_CODES)) {
    lines.push(BUSY_HINT);
  } else if (hasCode(code, DAMAGED_CODES)) {
    lines.push(DAMAGED_HINT);
  } else if (!(error instanceof SchemaRefusal)) {
    lines.push(REPORT_HINT);
  }
  return lines;
}
