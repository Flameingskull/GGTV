import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSpikeConfig, type SpikeConfig } from './spike/config.js';

// Identifiers existing installs depend on: Jellyfin and every user's setup use this port and this database file, so
// they never change (standing rule 1, #11).
export const PORT = 8410;
export const DEFAULT_DB_PATH = '/data/ggtv.db';
export const HOST = '0.0.0.0';
// The key file that encrypts stored secrets such as the Jellyfin API key (#17). It sits beside the database, so it is
// in the same volume and the same backup. Existing installs depend on this name, so it never changes (standing rule 1).
export const KEY_FILE_NAME = 'ggtv.key';

export interface Config {
  /** The SQLite file. GGTV_DB_PATH is for tests only; the container always uses /data/ggtv.db. */
  dbPath: string;
  /** The key file beside the database that encrypts stored secrets (#17). */
  keyPath: string;
  /** The release version, set in the image by the Dockerfile (GGTV_VERSION). */
  version: string;
  /** The built GUI (web/dist), found relative to this file both in the repository and in the image. */
  webRoot: string;
  /** The feasibility spike's settings (#14): null unless GGTV_SPIKE=1. */
  spike: SpikeConfig | null;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const dbPath = env.GGTV_DB_PATH || DEFAULT_DB_PATH;
  return {
    dbPath,
    keyPath: join(dirname(dbPath), KEY_FILE_NAME),
    version: env.GGTV_VERSION || '0.0.0-dev',
    webRoot: fileURLToPath(new URL('../../web/dist', import.meta.url)),
    spike: readSpikeConfig(env),
  };
}
