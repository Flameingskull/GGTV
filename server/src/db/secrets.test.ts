import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MOUNT_HINT } from './errors.js';
import { openDatabase } from './open.js';
import {
  KEY_DAMAGED,
  KEY_MISSING,
  clearJellyfinApiKey,
  decryptSecret,
  encryptSecret,
  getJellyfinApiKey,
  loadOrCreateKey,
  setJellyfinApiKey,
  writeFileAtomic,
} from './secrets.js';

// Made-up Jellyfin API keys: 32 hex characters, like real ones.
const API_KEY = '0123456789abcdef0123456789abcdef';
const OTHER_KEY = 'fedcba9876543210fedcba9876543210';

let dir: string;
let keyPath: string;
let db: Database.Database;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ggtv-secrets-'));
  keyPath = join(dir, 'ggtv.key');
  db = openDatabase(join(dir, 'test.db'), '0.1.10').db;
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

// Every stored secret exactly as it sits in the database.
function rawValues(): string[] {
  return (db.prepare('SELECT value FROM secrets').all() as { value: string }[]).map((row) => row.value);
}

describe('the Jellyfin API key at rest', () => {
  it('stores the key encrypted, never in plain text, and reads it back', () => {
    expect(getJellyfinApiKey(db, keyPath)).toEqual({ status: 'none' });
    setJellyfinApiKey(db, keyPath, API_KEY);
    const values = rawValues();
    expect(values).toHaveLength(1);
    expect(values[0]).not.toContain(API_KEY);
    expect(values[0].startsWith('v1:')).toBe(true);
    expect(db.prepare('SELECT COUNT(*) AS n FROM settings').get()).toEqual({ n: 0 });
    expect(getJellyfinApiKey(db, keyPath)).toEqual({ status: 'ok', value: API_KEY });
    expect(readFileSync(keyPath)).toHaveLength(32);
    if (process.platform !== 'win32') {
      expect(statSync(keyPath).mode & 0o777).toBe(0o600);
    }
  });

  it('reads the same key file after a restart, and a new save replaces the old value', () => {
    setJellyfinApiKey(db, keyPath, API_KEY);
    const keyFile = readFileSync(keyPath);
    db.close();
    db = openDatabase(join(dir, 'test.db'), '0.1.10').db;
    expect(getJellyfinApiKey(db, keyPath)).toEqual({ status: 'ok', value: API_KEY });
    setJellyfinApiKey(db, keyPath, `  ${OTHER_KEY}  `);
    expect(getJellyfinApiKey(db, keyPath)).toEqual({ status: 'ok', value: OTHER_KEY });
    expect(rawValues()).toHaveLength(1);
    expect(readFileSync(keyPath).equals(keyFile)).toBe(true);
    expect(loadOrCreateKey(keyPath).equals(keyFile)).toBe(true);
  });

  it('gives each install its own key, so a value copied from another install asks for the key again', () => {
    setJellyfinApiKey(db, keyPath, API_KEY);
    const otherDir = join(dir, 'other');
    const otherKeyPath = join(otherDir, 'ggtv.key');
    const other = openDatabase(join(otherDir, 'test.db'), '0.1.10').db;
    setJellyfinApiKey(other, otherKeyPath, API_KEY);
    const otherValue = (other.prepare('SELECT value FROM secrets').get() as { value: string }).value;
    other.close();
    expect(readFileSync(otherKeyPath).equals(readFileSync(keyPath))).toBe(false);
    expect(otherValue).not.toBe(rawValues()[0]);
    db.prepare('UPDATE secrets SET value = ?').run(otherValue);
    expect(getJellyfinApiKey(db, keyPath)).toEqual({ status: 'reenter', reason: KEY_DAMAGED });
  });

  it('asks for the key again when the key file is missing or damaged, and never makes a new one on a read', () => {
    setJellyfinApiKey(db, keyPath, API_KEY);
    rmSync(keyPath);
    expect(getJellyfinApiKey(db, keyPath)).toEqual({ status: 'reenter', reason: KEY_MISSING });
    expect(existsSync(keyPath)).toBe(false);
    writeFileSync(keyPath, Buffer.alloc(16, 1));
    expect(getJellyfinApiKey(db, keyPath)).toEqual({ status: 'reenter', reason: KEY_DAMAGED });
    expect(readFileSync(keyPath)).toHaveLength(16);
    setJellyfinApiKey(db, keyPath, OTHER_KEY);
    expect(readFileSync(keyPath)).toHaveLength(32);
    expect(getJellyfinApiKey(db, keyPath)).toEqual({ status: 'ok', value: OTHER_KEY });
  });

  it('asks for the key again when the stored value was changed, and never throws', () => {
    setJellyfinApiKey(db, keyPath, API_KEY);
    const stored = rawValues()[0];
    const bytes = Buffer.from(stored.slice(3), 'base64');
    bytes[bytes.length - 1] ^= 1;
    for (const value of [`v1:${bytes.toString('base64')}`, API_KEY, 'v1:', 'v1:AAAA']) {
      db.prepare('UPDATE secrets SET value = ?').run(value);
      expect(getJellyfinApiKey(db, keyPath)).toEqual({ status: 'reenter', reason: KEY_DAMAGED });
    }
    const key = loadOrCreateKey(keyPath);
    expect(decryptSecret(key, 'jellyfin_api_key', stored)).toBe(API_KEY);
    expect(decryptSecret(key, 'another_secret', stored)).toBeNull();
    expect(encryptSecret(key, 'jellyfin_api_key', API_KEY)).not.toBe(encryptSecret(key, 'jellyfin_api_key', API_KEY));
  });

  it('says what to fix when the key file cannot be read, and refuses to save', () => {
    setJellyfinApiKey(db, keyPath, API_KEY);
    rmSync(keyPath);
    mkdirSync(keyPath);
    expect(getJellyfinApiKey(db, keyPath)).toEqual({
      status: 'unreadable',
      reason: expect.stringContaining(keyPath),
    });
    expect(getJellyfinApiKey(db, keyPath)).toEqual({
      status: 'unreadable',
      reason: expect.stringContaining(MOUNT_HINT),
    });
    expect(() => setJellyfinApiKey(db, keyPath, OTHER_KEY)).toThrow(MOUNT_HINT);
    expect(rawValues()).toHaveLength(1);
  });

  it('refuses an empty key without making a key file, and clears a saved key', () => {
    expect(() => setJellyfinApiKey(db, keyPath, '   ')).toThrow('The Jellyfin API key must not be empty.');
    expect(existsSync(keyPath)).toBe(false);
    expect(rawValues()).toEqual([]);
    setJellyfinApiKey(db, keyPath, API_KEY);
    clearJellyfinApiKey(db);
    expect(getJellyfinApiKey(db, keyPath)).toEqual({ status: 'none' });
    expect(rawValues()).toEqual([]);
    expect(existsSync(keyPath)).toBe(true);
  });

  it('replaces a damaged key file in one step, over a temporary file left by a crash', () => {
    writeFileSync(keyPath, Buffer.alloc(16, 1));
    writeFileSync(`${keyPath}.tmp`, 'left by a crash', { mode: 0o644 });
    setJellyfinApiKey(db, keyPath, API_KEY);
    expect(readFileSync(keyPath)).toHaveLength(32);
    expect(existsSync(`${keyPath}.tmp`)).toBe(false);
    expect(getJellyfinApiKey(db, keyPath)).toEqual({ status: 'ok', value: API_KEY });
    if (process.platform !== 'win32') {
      expect(statSync(keyPath).mode & 0o777).toBe(0o600);
    }
  });

  it('removes its temporary file and keeps what was there when a write cannot finish', () => {
    const target = join(dir, 'folder');
    mkdirSync(target);
    expect(() => writeFileAtomic(target, Buffer.alloc(32, 7))).toThrow();
    expect(existsSync(`${target}.tmp`)).toBe(false);
    expect(statSync(target).isDirectory()).toBe(true);
  });

  it("refuses a key a header can't carry, and stores nothing", () => {
    const refusal = "The Jellyfin API key holds a character an HTTP header can't carry.";
    for (const key of ['"abc"', 'café-key']) {
      expect(() => setJellyfinApiKey(db, keyPath, key)).toThrow(refusal);
      expect(getJellyfinApiKey(db, keyPath)).toEqual({ status: 'none' });
    }
    expect(existsSync(keyPath)).toBe(false);
    setJellyfinApiKey(db, keyPath, API_KEY);
    expect(() => setJellyfinApiKey(db, keyPath, '"abc"')).toThrow(refusal);
    expect(getJellyfinApiKey(db, keyPath)).toEqual({ status: 'ok', value: API_KEY });
    // A key saved before this check existed still reads.
    const older = encryptSecret(loadOrCreateKey(keyPath), 'jellyfin_api_key', '"abc"');
    db.prepare('UPDATE secrets SET value = ?').run(older);
    expect(getJellyfinApiKey(db, keyPath)).toEqual({ status: 'ok', value: '"abc"' });
  });

  // END OF TESTS
});
