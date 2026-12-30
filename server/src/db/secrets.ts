import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { chmodSync, closeSync, fsyncSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type Database from 'better-sqlite3';
import { headerSafe } from '../jellyfin/http.js';
import { MOUNT_HINT } from './errors.js';

// Secrets at rest (#17): each is encrypted with AES-256-GCM under this install's own key, 32 random bytes in the key
// file ggtv.key beside the database. Losing the key file never loses data: the Jellyfin API key is entered again.
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
// The stored form's version prefix. Stored rows depend on it, so never change it: a new format gets a new prefix.
const FORMAT = 'v1:';

export const KEY_MISSING =
  'The Jellyfin API key is saved, but the key file that unlocks it (ggtv.key, beside the database) is missing. Restore ggtv.key from the backup the database came from, or enter the Jellyfin API key again.';

export const KEY_DAMAGED =
  'The saved Jellyfin API key cannot be unlocked: the key file ggtv.key beside the database is damaged or belongs to another install. Restore ggtv.key from the backup the database came from, or enter the Jellyfin API key again.';

export function keyFileProblem(path: string, reason: string): string {
  return `GGTV could not read or write its key file at ${path}: ${reason}. ${MOUNT_HINT}`;
}

export type KeyFile =
  { kind: 'ok'; key: Buffer } | { kind: 'missing' } | { kind: 'damaged' } | { kind: 'unreadable'; reason: string };

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Reads the key file without ever creating or changing it.
export function readKeyFile(path: string): KeyFile {
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    if ((error as { code?: unknown }).code === 'ENOENT') {
      return { kind: 'missing' };
    }
    return { kind: 'unreadable', reason: reasonOf(error) };
  }
  return bytes.length === KEY_BYTES ? { kind: 'ok', key: bytes } : { kind: 'damaged' };
}

// Writes a file in one step: the bytes go to a temporary file beside it, are flushed to disk, and replace the file by
// a rename, so a crash leaves the old file or the new one, never a short one. Only the user GGTV runs as can read it.
export function writeFileAtomic(path: string, bytes: Buffer): void {
  const temp = `${path}.tmp`;
  try {
    const fd = openSync(temp, 'w', 0o600);
    try {
      writeFileSync(fd, bytes);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(temp, path);
  } catch (error) {
    rmSync(temp, { force: true });
    throw error;
  }
  chmodSync(path, 0o600);
  syncFolder(dirname(path));
}

// Flushes a folder's list of files, so a rename in it survives a power cut. Windows cannot open a folder this way and
// some network file systems refuse; the file itself is already on disk, so both are skipped.
function syncFolder(folder: string): void {
  if (process.platform === 'win32') {
    return;
  }
  try {
    const fd = openSync(folder, 'r');
    try {
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
  } catch {
    // The rename has happened; only how soon it reaches the disk is left to the file system.
  }
}

// The key to encrypt with. A missing or damaged file is replaced by a new random key that only GGTV's user can read:
// nothing could be decrypted with the old one. Only a deliberate save calls this, never a read.
export function loadOrCreateKey(path: string): Buffer {
  const file = readKeyFile(path);
  if (file.kind === 'ok') {
    return file.key;
  }
  if (file.kind === 'unreadable') {
    throw new Error(keyFileProblem(path, file.reason));
  }
  const key = randomBytes(KEY_BYTES);
  try {
    writeFileAtomic(path, key);
  } catch (error) {
    throw new Error(keyFileProblem(path, reasonOf(error)));
  }
  return key;
}

// Encrypts a secret for storage. The name is bound in, so a stored value only decrypts under its own name.
export function encryptSecret(key: Buffer, name: string, plain: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(name, 'utf8'));
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return FORMAT + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

// Decrypts a stored secret, or returns null for a wrong key, a wrong name, or a changed or malformed value.
export function decryptSecret(key: Buffer, name: string, stored: string): string | null {
  if (!stored.startsWith(FORMAT)) {
    return null;
  }
  const bytes = Buffer.from(stored.slice(FORMAT.length), 'base64');
  if (bytes.length < IV_BYTES + TAG_BYTES) {
    return null;
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, IV_BYTES));
    decipher.setAAD(Buffer.from(name, 'utf8'));
    decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    const plain = Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]);
    return plain.toString('utf8');
  } catch {
    return null;
  }
}

// The secrets table's name for the Jellyfin API key. Stored rows depend on it, so never rename it.
const JELLYFIN_API_KEY = 'jellyfin_api_key';

export type SecretRead =
  | { status: 'none' }
  | { status: 'ok'; value: string }
  | { status: 'reenter'; reason: string }
  | { status: 'unreadable'; reason: string };

// Reads the Jellyfin API key. It never creates or replaces the key file, and never throws for a lost or damaged key:
// the GUI asks for the key again ('reenter') or shows what to fix ('unreadable').
export function getJellyfinApiKey(db: Database.Database, keyPath: string): SecretRead {
  const select = db.prepare('SELECT value FROM secrets WHERE name = ?');
  const row = select.get(JELLYFIN_API_KEY) as { value: string } | undefined;
  if (row === undefined) {
    return { status: 'none' };
  }
  const file = readKeyFile(keyPath);
  if (file.kind === 'missing') {
    return { status: 'reenter', reason: KEY_MISSING };
  }
  if (file.kind === 'damaged') {
    return { status: 'reenter', reason: KEY_DAMAGED };
  }
  if (file.kind === 'unreadable') {
    return { status: 'unreadable', reason: keyFileProblem(keyPath, file.reason) };
  }
  const value = decryptSecret(file.key, JELLYFIN_API_KEY, row.value);
  return value === null ? { status: 'reenter', reason: KEY_DAMAGED } : { status: 'ok', value };
}

// Saves the Jellyfin API key encrypted, without surrounding spaces, or throws the reason in a sentence.
export function setJellyfinApiKey(db: Database.Database, keyPath: string, value: string): void {
  const trimmed = value.trim();
  if (trimmed === '') {
    throw new Error('The Jellyfin API key must not be empty.');
  }
  // The Jellyfin client refuses such a key, so it is refused here, where the person can still correct it (#179).
  if (!headerSafe(trimmed)) {
    throw new Error("The Jellyfin API key holds a character an HTTP header can't carry.");
  }
  const stored = encryptSecret(loadOrCreateKey(keyPath), JELLYFIN_API_KEY, trimmed);
  db.prepare(
    'INSERT INTO secrets (name, value, updated_at) VALUES (?, ?, ?) ' +
      'ON CONFLICT (name) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
  ).run(JELLYFIN_API_KEY, stored, new Date().toISOString());
}

// Removes the saved Jellyfin API key. The key file stays, for any other secret.
export function clearJellyfinApiKey(db: Database.Database): void {
  db.prepare('DELETE FROM secrets WHERE name = ?').run(JELLYFIN_API_KEY);
}
