import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';
import { runMigrations } from './migrate.js';
import { MIGRATIONS } from './migrations.js';

export interface OpenedDatabase {
  db: Database.Database;
  /** The migration versions this start applied; empty when the schema was already current. */
  applied: number[];
}

// Opens (or creates) GGTV's database and brings its schema up to date, keeping every existing row (#11).
export function openDatabase(path: string, version: string): OpenedDatabase {
  mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  try {
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    const applied = runMigrations(db, MIGRATIONS);
    // Records the release that created this database; later starts leave it as it is.
    db.prepare("INSERT OR IGNORE INTO app_info (key, value) VALUES ('created_with_version', ?)").run(version);
    return { db, applied };
  } catch (error) {
    db.close();
    throw error;
  }
}
