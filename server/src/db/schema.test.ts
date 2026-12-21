import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from './migrate.js';
import { MIGRATIONS } from './migrations.js';

let dir: string;
let dbPath: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ggtv-schema-'));
  dbPath = join(dir, 'test.db');
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

// A database with every real migration applied, foreign keys on, the way openDatabase leaves it.
function migrated(): Database.Database {
  const db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  runMigrations(db, MIGRATIONS);
  return db;
}

// GGTV's real migrations (#17, standing rule 1).
describe('the GGTV schema', () => {
  it('keeps every record of a 0.1.1 install through every later migration', () => {
    const before = new Database(dbPath);
    runMigrations(before, MIGRATIONS.slice(0, 1));
    const insert = before.prepare('INSERT INTO app_info (key, value) VALUES (?, ?)');
    insert.run('created_with_version', '0.1.1');
    insert.run('test_row', 'kept');
    before.close();
    const db = new Database(dbPath);
    expect(runMigrations(db, MIGRATIONS)).toEqual(MIGRATIONS.slice(1).map((migration) => migration.version));
    expect(db.prepare('SELECT key, value FROM app_info ORDER BY key').all()).toEqual([
      { key: 'created_with_version', value: '0.1.1' },
      { key: 'test_row', value: 'kept' },
    ]);
    db.close();
  });

  it('prevents deleting a channel that has mirror playlists and removes overrides and sessions', () => {
    const db = migrated();
    const at = '2026-12-17T18:00:00.000Z';
    db.prepare(
      'INSERT INTO channels (id, owner_user_id, visibility, number, tvg_id, name, rules, created_at, updated_at) ' +
        "VALUES (1, 'user-sam', 'private', 101, 'ggtv-a', 'Comedy', '{}', ?, ?)",
    ).run(at, at);
    db.prepare(
      'INSERT INTO queue_overrides (channel_id, user_id, series_id, action, expires_at, created_at) ' +
        "VALUES (1, 'user-sam', 'series-1', 'pause', ?, ?)",
    ).run(at, at);
    db.prepare(
      'INSERT INTO viewing_sessions (id, channel_id, user_id, current_item_id, position_ticks, state, started_at) ' +
        "VALUES ('session-1', 1, 'user-sam', 'item-1', 6000000000, 'playing', ?)",
    ).run(at);
    db.prepare(
      'INSERT INTO mirror_playlists (channel_id, user_id, playlist_id, content_hash) ' +
        "VALUES (1, 'user-sam', 'playlist-1', 'hash-1')",
    ).run();
    expect(() => db.prepare('DELETE FROM channels').run()).toThrow('FOREIGN KEY constraint failed');
    db.prepare('DELETE FROM mirror_playlists').run();
    db.prepare('DELETE FROM channels').run();
    for (const table of ['channels', 'queue_overrides', 'viewing_sessions']) {
      expect(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()).toEqual({ n: 0 });
    }
    db.close();
  });

  it('stores rules as JSON, a log entry, an override and a setting, and nothing about libraries or history', () => {
    const db = migrated();
    const at = '2026-12-17T18:00:00.000Z';
    const channel = db.prepare(
      'INSERT INTO channels (owner_user_id, visibility, number, tvg_id, name, rules, created_at, updated_at) ' +
        "VALUES ('user-sam', 'shared', 5, ?, 'Films', ?, ?, ?)",
    );
    expect(() => channel.run('ggtv-b', 'not json', at, at)).toThrow('CHECK constraint failed');
    expect(() => channel.run('105', '{}', at, at)).toThrow('CHECK constraint failed');
    channel.run('ggtv-b', '{"all":[]}', at, at);
    expect(db.prepare('SELECT rules FROM channels').get()).toEqual({ rules: '{"all":[]}' });
    db.prepare(
      'INSERT INTO activity_log (at, actor, user_id, action, item_id, state_before, state_after) ' +
        "VALUES (?, 'ggtv', 'user-sam', 'mark_played', 'item-1', '{}', '{}')",
    ).run(at);
    db.prepare(
      'INSERT INTO metadata_overrides (item_id, field, source, value, fetched_at) ' +
        "VALUES ('series-1', 'country', 'manual', 'GB', ?)",
    ).run(at);
    db.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('guideHorizonHours', '24', ?)").run(at);
    const names = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all();
    expect(names.map((row) => (row as { name: string }).name).join(' ')).toBe(
      'activity_log app_info channels metadata_overrides mirror_playlists queue_overrides schema_migrations ' +
        'secrets settings viewing_sessions',
    );
    db.close();
  });

  it('keeps every record of a 0.1.9 install when the secrets table is added', () => {
    const before = new Database(dbPath);
    before.pragma('foreign_keys = ON');
    runMigrations(before, MIGRATIONS.slice(0, 4));
    const at = '2026-12-20T18:00:00.000Z';
    before.prepare('INSERT INTO app_info (key, value) VALUES (?, ?)').run('created_with_version', '0.1.9');
    const channel =
      'INSERT INTO channels (id, owner_user_id, visibility, number, tvg_id, name, rules, created_at, updated_at) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)';
    before.prepare(channel).run(1, 'user-sam', 'private', 101, 'ggtv-a', 'Comedy', '{}', at, at);
    before.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)').run('guideHorizonHours', '24', at);
    before.prepare('INSERT INTO activity_log (at, actor, action) VALUES (?, ?, ?)').run(at, 'ggtv', 'mark_played');
    const override =
      'INSERT INTO metadata_overrides (item_id, field, source, value, fetched_at) VALUES (?, ?, ?, ?, ?)';
    before.prepare(override).run('series-1', 'country', 'manual', 'GB', at);
    const queue =
      'INSERT INTO queue_overrides (channel_id, user_id, series_id, action, created_at) VALUES (?, ?, ?, ?, ?)';
    before.prepare(queue).run(1, 'user-sam', 'series-1', 'pause', at);
    const session = 'INSERT INTO viewing_sessions (id, channel_id, user_id, state, started_at) VALUES (?, ?, ?, ?, ?)';
    before.prepare(session).run('session-1', 1, 'user-sam', 'playing', at);
    const mirror = 'INSERT INTO mirror_playlists (channel_id, user_id, playlist_id, content_hash) VALUES (?, ?, ?, ?)';
    before.prepare(mirror).run(1, 'user-sam', 'playlist-1', 'hash-1');
    // Every table the install has, read from the database itself, so a table added later without a record fails here.
    const names = "SELECT name FROM sqlite_master WHERE type = 'table' AND name <> 'schema_migrations' ORDER BY name";
    const tables = before
      .prepare(names)
      .all()
      .map((row) => (row as { name: string }).name);
    expect(tables).toHaveLength(8);
    const rows = tables.map((table) => before.prepare(`SELECT * FROM ${table}`).all());
    expect(rows.map((found) => found.length)).toEqual(tables.map(() => 1));
    before.close();
    const db = new Database(dbPath);
    expect(runMigrations(db, MIGRATIONS)).toEqual([5]);
    expect(tables.map((table) => db.prepare(`SELECT * FROM ${table}`).all())).toEqual(rows);
    expect(db.prepare('SELECT COUNT(*) AS n FROM secrets').get()).toEqual({ n: 0 });
    db.close();
  });

  // END OF TESTS
});
