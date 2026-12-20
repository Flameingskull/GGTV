import type Database from 'better-sqlite3';

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

// Thrown when this build's migration list doesn't match what the database ran. Nothing has changed when it is thrown.
export class SchemaRefusal extends Error {}

// What the missing, renamed and below-version refusals tell the person reading the log (#145), kept in one place so
// the three can't drift apart.
const MISMATCH =
  "This GGTV build doesn't match the database; the data has not been changed. " +
  'Install the release you were running before.';

// Forward-only migrations (#11): each runs once, in version order, inside its own transaction, so a failure undoes only
// that migration; the ones before it in the same call stay applied. Returns the versions this call applied.
export function runMigrations(db: Database.Database, migrations: readonly Migration[]): number[] {
  for (let i = 1; i < migrations.length; i++) {
    if (migrations[i].version <= migrations[i - 1].version) {
      throw new Error(
        `Migrations must be in increasing version order: ${migrations[i].version} follows ${migrations[i - 1].version}`,
      );
    }
  }
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)',
  );
  const row = db.prepare('SELECT MAX(version) AS latest FROM schema_migrations').get() as { latest: number | null };
  const latest = row.latest ?? 0;
  const newest = migrations.length > 0 ? migrations[migrations.length - 1].version : 0;
  if (latest > newest) {
    throw new SchemaRefusal(
      `The database is at schema version ${latest}, newer than this GGTV build supports (${newest}). ` +
        'Install the newer GGTV release again; the data has not been changed.',
    );
  }
  // A shipped migration never changes (#76): an install that already ran it would keep the old schema while new
  // installs get the new one. So stop, before anything changes, when the list no longer matches what this database ran.
  const recorded = db.prepare('SELECT version, name FROM schema_migrations ORDER BY version').all() as {
    version: number;
    name: string;
  }[];
  for (const entry of recorded) {
    const shipped = migrations.find((migration) => migration.version === entry.version);
    if (shipped === undefined) {
      throw new SchemaRefusal(
        `Shipped migration ${entry.version} (${entry.name}) is missing from this GGTV build. ${MISMATCH}`,
      );
    }
    if (shipped.name !== entry.name) {
      throw new SchemaRefusal(
        `Shipped migration ${entry.version} was renamed from ${entry.name} to ${shipped.name}. ${MISMATCH}`,
      );
    }
  }
  // A migration added below the database's version would be skipped here but run on new installs (#76): refuse it.
  // The fix is a developer's: give the new migration a version above every shipped one, at the end of MIGRATIONS.
  const unapplied = migrations.find(
    (migration) => migration.version <= latest && !recorded.some((entry) => entry.version === migration.version),
  );
  if (unapplied !== undefined) {
    throw new SchemaRefusal(
      `Migration ${unapplied.version} (${unapplied.name}) was never applied but is below the database's schema ` +
        `version ${latest}. ${MISMATCH}`,
    );
  }
  const record = db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)');
  const applied: number[] = [];
  // With foreign keys on, rebuilding a table (copy, drop, rename) deletes the rows that point at it, and SQLite ignores the
  // setting inside a transaction. So it is off while migrations run, each one is checked before it commits, then restored.
  const foreignKeys = db.pragma('foreign_keys', { simple: true }) === 1;
  db.pragma('foreign_keys = OFF');
  try {
    for (const migration of migrations) {
      if (migration.version <= latest) {
        continue;
      }
      const apply = db.transaction(() => {
        db.exec(migration.sql);
        const broken = db.pragma('foreign_key_check') as unknown[];
        if (broken.length > 0) {
          throw new Error('it leaves rows that point at missing rows');
        }
        record.run(migration.version, migration.name, new Date().toISOString());
      });
      try {
        apply();
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        const current = applied.length > 0 ? applied[applied.length - 1] : latest;
        const where =
          applied.length > 0
            ? `This start applied migration${applied.length > 1 ? 's' : ''} ${applied.join(', ')} first, ` +
              `so the database is now at schema version ${current}.`
            : `Nothing was changed: the database stays at schema version ${current}.`;
        const failed = new Error(
          `Migration ${migration.version} (${migration.name}) failed and was undone: ${reason}. ${where}`,
          { cause: error },
        );
        const code = typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;
        if (code !== undefined) {
          Object.assign(failed, { code });
        }
        throw failed;
      }
      applied.push(migration.version);
    }
  } finally {
    db.pragma(`foreign_keys = ${foreignKeys ? 'ON' : 'OFF'}`);
  }
  return applied;
}
