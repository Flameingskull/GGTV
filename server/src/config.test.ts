import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_DB_PATH, KEY_FILE_NAME, PORT, loadConfig } from './config.js';

describe('loadConfig', () => {
  it('uses port 8410, /data/ggtv.db and the built GUI when nothing is set', () => {
    const config = loadConfig({});
    expect(PORT).toBe(8410);
    expect(DEFAULT_DB_PATH).toBe('/data/ggtv.db');
    expect(config.dbPath).toBe('/data/ggtv.db');
    expect(config.version).toBe('0.0.0-dev');
    expect(config.webRoot.endsWith(join('web', 'dist'))).toBe(true);
  });

  it('takes the database path and the version from the environment', () => {
    const config = loadConfig({ GGTV_DB_PATH: '/tmp/ggtv-test.db', GGTV_VERSION: '0.1.1' });
    expect(config.dbPath).toBe('/tmp/ggtv-test.db');
    expect(config.version).toBe('0.1.1');
  });

  it('falls back to the defaults for empty values', () => {
    const config = loadConfig({ GGTV_DB_PATH: '', GGTV_VERSION: '' });
    expect(config.dbPath).toBe('/data/ggtv.db');
    expect(config.version).toBe('0.0.0-dev');
  });

  it('keeps the key file beside the database', () => {
    expect(KEY_FILE_NAME).toBe('ggtv.key');
    expect(loadConfig({}).keyPath).toBe(join(dirname(DEFAULT_DB_PATH), 'ggtv.key'));
    expect(loadConfig({ GGTV_DB_PATH: '/tmp/ggtv-test.db' }).keyPath).toBe(join('/tmp', 'ggtv.key'));
  });
});
