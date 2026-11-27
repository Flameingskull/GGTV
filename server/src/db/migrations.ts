import type { Migration } from './migrate.js';

// Every schema change GGTV has shipped, oldest first (#11). Never edit, reorder or remove a migration once it has been
// released: add a new one at the end with the next version, written so it keeps every existing row (standing rule 1).
// No BEGIN or COMMIT in the SQL: the runner wraps each migration in its own transaction.
export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: 'app_info',
    // Facts about this install, such as the release that created the database.
    sql: 'CREATE TABLE app_info (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
  },
];
