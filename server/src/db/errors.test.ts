import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { BUSY_HINT, MOUNT_HINT, REPORT_HINT, databaseErrorLines } from './errors.js';
import { runMigrations, type Migration } from './migrate.js';
import { openDatabase } from './open.js';

const one: Migration = { version: 1, name: 'shows', sql: 'CREATE TABLE shows (id INTEGER PRIMARY KEY)' };
const two: Migration = { version: 2, name: 'shows_year', sql: 'ALTER TABLE shows ADD COLUMN year INTEGER' };
const three: Migration = { version: 3, name: 'shows_rating', sql: 'ALTER TABLE shows ADD COLUMN rating TEXT' };
const start = "error: GGTV couldn't open its database at /data/ggtv.db: ";

function lines(run: () => unknown): string[] {
  try {
    run();
  } catch (error) {
    return databaseErrorLines('/data/ggtv.db', error);
  }
  throw new Error('expected an error');
}

describe('databaseErrorLines', () => {
  it('adds the /data hint to file-system failures only', () => {
    const fail = (code: string) => () => {
      throw Object.assign(new Error('x'), { code });
    };
    expect(lines(fail('SQLITE_CANTOPEN'))).toEqual([`${start}x`, MOUNT_HINT]);
    for (const code of ['EACCES', 'EROFS', 'ENOSPC', 'SQLITE_READONLY_DBMOVED', 'SQLITE_IOERR_WRITE']) {
      expect(lines(fail(code))).toEqual([`${start}x`, MOUNT_HINT]);
    }
    expect(lines(fail('SQLITE_CORRUPT'))).toEqual([`${start}x`, REPORT_HINT]);
    expect(lines(fail('SQLITE_BUSY'))).toEqual([`${start}x`, BUSY_HINT]);
    expect(lines(fail('SQLITE_LOCKED_SHAREDCACHE'))).toEqual([`${start}x`, BUSY_HINT]);
    expect(databaseErrorLines('/data/ggtv.db', 'disk gone')).toEqual([`${start}disk gone`, REPORT_HINT]);
    // A folder can't be made inside this test file, so openDatabase fails the way a missing mount does.
    expect(lines(() => openDatabase(join(fileURLToPath(import.meta.url), 'data', 'ggtv.db'), '0.1.6'))).toContain(
      MOUNT_HINT,
    );
  });

  it('gives schema refusals their own operator message and no /data hint', () => {
    const db = new Database(':memory:');
    runMigrations(db, [one, two]);
    expect(lines(() => runMigrations(db, [two]))).toEqual([
      `${start}Shipped migration 1 (shows) is missing from this GGTV build. ` +
        "This GGTV build doesn't match the database; the data has not been changed. " +
        'Install the release you were running before.',
    ]);
    expect(lines(() => runMigrations(db, [one]))).toHaveLength(1);
    const below = new Database(':memory:');
    runMigrations(below, [one, three]);
    expect(lines(() => runMigrations(below, [one, two, three]))).toEqual([
      `${start}Migration 2 (shows_year) was never applied but is below the database's schema version 3. ` +
        'Give it a version above every shipped migration instead; the data has not been changed. ' +
        'Install the release you were running before.',
    ]);
    db.close();
    below.close();
  });

  it('says where the database stands after a failed migration', () => {
    const broken: Migration = { version: 3, name: 'broken', sql: 'NOT SQL;' };
    const db = new Database(':memory:');
    runMigrations(db, [one]);
    const first = lines(() => runMigrations(db, [one, two, broken]));
    expect(first).toHaveLength(2);
    expect(first[0]).toContain('Migration 3 (broken) failed and was undone');
    expect(first[0]).toContain('This start applied migration 2 first, so the database is now at schema version 2.');
    expect(first[1]).toBe(REPORT_HINT);
    expect(db.prepare('SELECT MAX(version) AS v FROM schema_migrations').get()).toEqual({ v: 2 });
    const again = lines(() => runMigrations(db, [one, two, broken]));
    expect(again[0]).toContain('Nothing was changed: the database stays at schema version 2.');
    expect(again[1]).toBe(REPORT_HINT);
    let caught: unknown;
    try {
      runMigrations(db, [one, two, broken]);
    } catch (error) {
      caught = error;
    }
    expect(caught).toMatchObject({ code: 'SQLITE_ERROR' });
    expect((caught as Error).cause).toMatchObject({ code: 'SQLITE_ERROR' });
    const renamed = new Database(':memory:');
    runMigrations(renamed, [one]);
    expect(lines(() => runMigrations(renamed, [{ ...one, name: 'series' }]))).toHaveLength(1);
    db.close();
    renamed.close();
  });
});
