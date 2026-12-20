import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations, type Migration } from './migrate.js';

const first: Migration = {
  version: 1,
  name: 'shows',
  sql: 'CREATE TABLE shows (id INTEGER PRIMARY KEY, title TEXT NOT NULL)',
};
const second: Migration = { version: 2, name: 'shows_year', sql: 'ALTER TABLE shows ADD COLUMN year INTEGER' };

let dir: string;
let dbPath: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ggtv-migrate-'));
  dbPath = join(dir, 'test.db');
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function versions(db: Database.Database): number[] {
  const rows = db.prepare('SELECT version FROM schema_migrations ORDER BY version').all() as { version: number }[];
  return rows.map((row) => row.version);
}

describe('runMigrations', () => {
  it('applies every migration in order to a new database', () => {
    const db = new Database(dbPath);
    expect(runMigrations(db, [first, second])).toEqual([1, 2]);
    expect(versions(db)).toEqual([1, 2]);
    db.close();
  });

  it('applies nothing on a second run and keeps every row', () => {
    const before = new Database(dbPath);
    runMigrations(before, [first]);
    before.prepare('INSERT INTO shows (title) VALUES (?), (?)').run('Andor', 'Severance');
    before.close();
    const db = new Database(dbPath);
    expect(runMigrations(db, [first])).toEqual([]);
    expect(db.prepare('SELECT COUNT(*) AS n FROM shows').get()).toEqual({ n: 2 });
    expect(versions(db)).toEqual([1]);
    db.close();
  });

  it('applies only a new migration and keeps every row', () => {
    const before = new Database(dbPath);
    runMigrations(before, [first]);
    before.prepare('INSERT INTO shows (title) VALUES (?)').run('Andor');
    before.close();
    const db = new Database(dbPath);
    expect(runMigrations(db, [first, second])).toEqual([2]);
    expect(db.prepare('SELECT title, year FROM shows').all()).toEqual([{ title: 'Andor', year: null }]);
    expect(versions(db)).toEqual([1, 2]);
    db.close();
  });

  it('rolls back a failing migration and records nothing for it', () => {
    const db = new Database(dbPath);
    runMigrations(db, [first]);
    db.prepare('INSERT INTO shows (title) VALUES (?)').run('Andor');
    const broken: Migration = {
      version: 2,
      name: 'broken',
      sql: 'ALTER TABLE shows ADD COLUMN year INTEGER; NOT SQL;',
    };
    expect(() => runMigrations(db, [first, broken])).toThrow();
    expect(versions(db)).toEqual([1]);
    const columns = db.prepare('PRAGMA table_info(shows)').all() as { name: string }[];
    expect(columns.map((column) => column.name)).toEqual(['id', 'title']);
    expect(db.prepare('SELECT COUNT(*) AS n FROM shows').get()).toEqual({ n: 1 });
    db.close();
  });

  it('refuses a database newer than the code and leaves it unchanged', () => {
    const db = new Database(dbPath);
    runMigrations(db, [first, second]);
    expect(() => runMigrations(db, [first])).toThrow(/newer than this GGTV build supports/);
    expect(versions(db)).toEqual([1, 2]);
    db.close();
  });

  it('rejects migrations listed out of order', () => {
    const db = new Database(dbPath);
    expect(() => runMigrations(db, [second, first])).toThrow(/increasing version order/);
    db.close();
  });

  const channels: Migration = {
    version: 1,
    name: 'channels',
    sql: 'CREATE TABLE channels (id INTEGER PRIMARY KEY, name TEXT NOT NULL)',
  };
  const items: Migration = {
    version: 2,
    name: 'items',
    sql: 'CREATE TABLE items (id INTEGER PRIMARY KEY, channel_id INTEGER NOT NULL REFERENCES channels (id) ON DELETE CASCADE)',
  };

  // A database the way openDatabase leaves it (foreign keys on), with one channel and two items that point at it.
  function channelWithItems(): Database.Database {
    const db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    runMigrations(db, [channels, items]);
    db.prepare("INSERT INTO channels (id, name) VALUES (1, 'Comedy')").run();
    db.prepare('INSERT INTO items (channel_id) VALUES (1), (1)').run();
    return db;
  }

  it('keeps child rows when a migration rebuilds a referenced table', () => {
    const db = channelWithItems();
    const rebuild: Migration = {
      version: 3,
      name: 'channels_number',
      sql:
        'CREATE TABLE channels_new (id INTEGER PRIMARY KEY, name TEXT NOT NULL, number INTEGER); ' +
        'INSERT INTO channels_new (id, name) SELECT id, name FROM channels; ' +
        'DROP TABLE channels; ' +
        'ALTER TABLE channels_new RENAME TO channels;',
    };
    expect(runMigrations(db, [channels, items, rebuild])).toEqual([3]);
    expect(db.prepare('SELECT COUNT(*) AS n FROM items').get()).toEqual({ n: 2 });
    expect(db.prepare('SELECT id, name, number FROM channels').all()).toEqual([
      { id: 1, name: 'Comedy', number: null },
    ]);
    expect(db.pragma('foreign_keys', { simple: true })).toBe(1);
    db.close();
  });

  it('rolls back a migration that leaves a broken reference', () => {
    const db = channelWithItems();
    const drop: Migration = {
      version: 3,
      name: 'channels_drop',
      sql: 'DROP TABLE channels; CREATE TABLE channels (id INTEGER PRIMARY KEY, name TEXT NOT NULL);',
    };
    expect(() => runMigrations(db, [channels, items, drop])).toThrow(
      'Migration 3 (channels_drop) failed and was undone: it leaves rows that point at missing rows.',
    );
    expect(versions(db)).toEqual([1, 2]);
    expect(db.prepare('SELECT COUNT(*) AS n FROM channels').get()).toEqual({ n: 1 });
    expect(db.prepare('SELECT COUNT(*) AS n FROM items').get()).toEqual({ n: 2 });
    expect(db.pragma('foreign_keys', { simple: true })).toBe(1);
    db.close();
  });

  it('refuses a renamed shipped migration and changes nothing', () => {
    const db = new Database(dbPath);
    runMigrations(db, [first]);
    const renamed: Migration = { ...first, name: 'renamed' };
    expect(() => runMigrations(db, [renamed, second])).toThrow(
      'Shipped migration 1 was renamed from shows to renamed. ' +
        "This GGTV build doesn't match the database; the data has not been changed. " +
        'Install the release you were running before.',
    );
    expect(versions(db)).toEqual([1]);
    const columns = db.prepare('PRAGMA table_info(shows)').all() as { name: string }[];
    expect(columns.map((column) => column.name)).toEqual(['id', 'title']);
    db.close();
  });

  it('refuses a list that leaves out a shipped migration', () => {
    const db = new Database(dbPath);
    runMigrations(db, [first, second]);
    expect(() => runMigrations(db, [second])).toThrow(
      'Shipped migration 1 (shows) is missing from this GGTV build. ' +
        "This GGTV build doesn't match the database; the data has not been changed. " +
        'Install the release you were running before.',
    );
    expect(versions(db)).toEqual([1, 2]);
    db.close();
  });

  it('refuses a migration added below the database schema version and changes nothing', () => {
    const db = new Database(dbPath);
    const third: Migration = { version: 3, name: 'shows_rating', sql: 'ALTER TABLE shows ADD COLUMN rating TEXT' };
    runMigrations(db, [first, third]);
    expect(() => runMigrations(db, [first, second, third])).toThrow(
      "Migration 2 (shows_year) was never applied but is below the database's schema version 3. " +
        "This GGTV build doesn't match the database; the data has not been changed. " +
        'Install the release you were running before.',
    );
    expect(() => runMigrations(db, [first, second, third])).not.toThrow('Give it a version');
    expect(versions(db)).toEqual([1, 3]);
    const columns = db.prepare('PRAGMA table_info(shows)').all() as { name: string }[];
    expect(columns.map((column) => column.name)).toEqual(['id', 'title', 'rating']);
    db.close();
  });

  // END OF TESTS
});
