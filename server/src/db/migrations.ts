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
  {
    version: 2,
    name: 'channels',
    // Channels (#17). The rule tree is stored as JSON. tvg_id is permanent and never all digits, so Jellyfin never
    // reads it as a channel number. A new table only: every existing row is kept.
    sql: [
      'CREATE TABLE channels (',
      '  id INTEGER PRIMARY KEY,',
      '  owner_user_id TEXT NOT NULL,',
      "  visibility TEXT NOT NULL CHECK (visibility IN ('private', 'shared')),",
      '  number INTEGER NOT NULL UNIQUE,',
      "  tvg_id TEXT NOT NULL UNIQUE CHECK (tvg_id GLOB '*[^0-9]*'),",
      '  name TEXT NOT NULL,',
      '  rules TEXT NOT NULL CHECK (json_valid(rules)),',
      "  guide_category TEXT NOT NULL DEFAULT 'Series',",
      '  owner_favourited INTEGER NOT NULL DEFAULT 0,',
      '  mirror INTEGER NOT NULL DEFAULT 0,',
      '  enabled INTEGER NOT NULL DEFAULT 1,',
      '  created_at TEXT NOT NULL,',
      '  updated_at TEXT NOT NULL',
      ');',
    ].join('\n'),
  },
  {
    version: 3,
    name: 'channel_working_state',
    // Queue overrides, viewing sessions and mirror playlists (#17). Deleting a channel deletes its overrides and
    // sessions, but not its mirror playlists: each must be removed from Jellyfin first, so its id is never lost.
    // New tables only: every existing row is kept.
    sql: [
      'CREATE TABLE queue_overrides (',
      '  id INTEGER PRIMARY KEY,',
      '  channel_id INTEGER NOT NULL REFERENCES channels (id) ON DELETE CASCADE,',
      '  user_id TEXT NOT NULL,',
      '  series_id TEXT NOT NULL,',
      '  action TEXT NOT NULL,',
      '  expires_at TEXT,',
      '  created_at TEXT NOT NULL,',
      '  UNIQUE (channel_id, user_id, series_id, action)',
      ');',
      'CREATE TABLE viewing_sessions (',
      '  id TEXT PRIMARY KEY,',
      '  channel_id INTEGER NOT NULL REFERENCES channels (id) ON DELETE CASCADE,',
      '  user_id TEXT NOT NULL,',
      '  current_item_id TEXT,',
      '  position_ticks INTEGER NOT NULL DEFAULT 0,',
      '  state TEXT NOT NULL,',
      '  started_at TEXT NOT NULL,',
      '  last_playlist_request_at TEXT',
      ');',
      'CREATE TABLE mirror_playlists (',
      '  channel_id INTEGER NOT NULL REFERENCES channels (id),',
      '  user_id TEXT NOT NULL,',
      '  playlist_id TEXT NOT NULL UNIQUE,',
      '  content_hash TEXT NOT NULL,',
      '  PRIMARY KEY (channel_id, user_id)',
      ');',
    ].join('\n'),
  },
  {
    version: 4,
    name: 'activity_metadata_settings',
    // The activity log, metadata overrides and the settings store (#17). The log records GGTV's own actions for undo;
    // it is not a watch history. New tables only: every existing row is kept.
    sql: [
      'CREATE TABLE activity_log (',
      '  id INTEGER PRIMARY KEY,',
      '  at TEXT NOT NULL,',
      '  actor TEXT NOT NULL,',
      '  user_id TEXT,',
      '  action TEXT NOT NULL,',
      '  item_id TEXT,',
      '  state_before TEXT,',
      '  state_after TEXT,',
      '  undone_at TEXT',
      ');',
      'CREATE INDEX activity_log_at ON activity_log (at);',
      'CREATE TABLE metadata_overrides (',
      '  item_id TEXT NOT NULL,',
      '  field TEXT NOT NULL,',
      "  source TEXT NOT NULL CHECK (source IN ('lookup', 'manual')),",
      '  value TEXT NOT NULL,',
      '  fetched_at TEXT NOT NULL,',
      '  PRIMARY KEY (item_id, field, source)',
      ');',
      'CREATE TABLE settings (',
      '  key TEXT PRIMARY KEY,',
      '  value TEXT NOT NULL,',
      '  updated_at TEXT NOT NULL',
      ');',
    ].join('\n'),
  },
  {
    version: 5,
    name: 'secrets',
    // Secrets such as the Jellyfin API key (#17), each encrypted with the install's key file (db/secrets.ts). A table
    // of its own, so the settings list never shows one. A new table only: every existing row is kept.
    sql: 'CREATE TABLE secrets (name TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)',
  },
];
