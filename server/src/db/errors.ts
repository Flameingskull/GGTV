// The lines GGTV prints when its database won't open at start-up (#142). The /data hint is added only when the error
// is a file-system or SQLite open, permission, read-only, I/O or disk-full failure. A schema refusal from
// runMigrations means the mount is fine, so its own message, which says what to do, is the whole explanation.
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

// True for a listed code and its SQLite extended forms, such as SQLITE_READONLY_DBMOVED or SQLITE_IOERR_WRITE.
function isFileSystemCode(code: unknown): boolean {
  if (typeof code !== 'string') {
    return false;
  }
  return FILE_SYSTEM_CODES.some((listed) => code === listed || code.startsWith(`${listed}_`));
}

export function databaseErrorLines(path: string, error: unknown): string[] {
  const reason = error instanceof Error ? error.message : String(error);
  const lines = [`error: GGTV couldn't open its database at ${path}: ${reason}`];
  const code = typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;
  if (isFileSystemCode(code)) {
    lines.push(MOUNT_HINT);
  }
  return lines;
}
