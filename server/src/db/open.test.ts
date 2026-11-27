import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MIGRATIONS } from './migrations.js';
import { openDatabase } from './open.js';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ggtv-open-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('openDatabase', () => {
  it('creates the folder, the file and the schema on the first start', () => {
    const path = join(dir, 'data', 'ggtv.db');
    const { db, applied } = openDatabase(path, '0.1.1');
    expect(existsSync(path)).toBe(true);
    expect(applied).toEqual(MIGRATIONS.map((migration) => migration.version));
    expect(db.prepare("SELECT value FROM app_info WHERE key = 'created_with_version'").get()).toEqual({
      value: '0.1.1',
    });
    expect(db.pragma('journal_mode', { simple: true })).toBe('wal');
    db.close();
  });

  it('applies nothing on a second start and keeps every row', () => {
    const path = join(dir, 'ggtv.db');
    const first = openDatabase(path, '0.1.1');
    first.db.prepare('INSERT INTO app_info (key, value) VALUES (?, ?)').run('test_row', 'kept');
    first.db.close();
    const second = openDatabase(path, '0.1.2');
    expect(second.applied).toEqual([]);
    expect(second.db.prepare('SELECT key, value FROM app_info ORDER BY key').all()).toEqual([
      { key: 'created_with_version', value: '0.1.1' },
      { key: 'test_row', value: 'kept' },
    ]);
    expect(second.db.prepare('SELECT COUNT(*) AS n FROM schema_migrations').get()).toEqual({ n: MIGRATIONS.length });
    second.db.close();
  });
});
