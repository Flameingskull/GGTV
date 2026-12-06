import { describe, expect, it } from 'vitest';
import { loadConfig } from '../config.js';
import { readSpikeConfig } from './config.js';

// The spike's settings come from the environment until the settings store exists (#14, #17).

const FULL = {
  GGTV_SPIKE: '1',
  GGTV_SPIKE_JELLYFIN_URL: ' http://jellyfin:8096 ',
  GGTV_SPIKE_API_KEY: 'key-0123',
  GGTV_SPIKE_USER_ID: 'u0000000000000000000000000000001',
  GGTV_SPIKE_EPISODE_1: 'e0000000000000000000000000000101',
  GGTV_SPIKE_EPISODE_2: 'e0000000000000000000000000000102',
  GGTV_SPIKE_START_SECONDS: '90',
};

describe('readSpikeConfig', () => {
  it('is off unless GGTV_SPIKE is 1', () => {
    expect(readSpikeConfig({})).toBeNull();
    expect(readSpikeConfig({ ...FULL, GGTV_SPIKE: '0' })).toBeNull();
    expect(readSpikeConfig({ ...FULL, GGTV_SPIKE: 'true' })).toBeNull();
    expect(loadConfig({}).spike).toBeNull();
  });

  it('reads every setting, trimmed, with no problems', () => {
    expect(readSpikeConfig(FULL)).toEqual({
      jellyfinUrl: 'http://jellyfin:8096',
      apiKey: 'key-0123',
      userId: 'u0000000000000000000000000000001',
      episodeIds: ['e0000000000000000000000000000101', 'e0000000000000000000000000000102'],
      startSeconds: 90,
      problems: [],
    });
    expect(loadConfig(FULL).spike?.startSeconds).toBe(90);
  });

  it('starts at 0 seconds when no start is set', () => {
    expect(readSpikeConfig({ ...FULL, GGTV_SPIKE_START_SECONDS: '' })?.startSeconds).toBe(0);
  });

  it('names every missing setting and a start that is not a whole number', () => {
    const config = readSpikeConfig({ GGTV_SPIKE: '1', GGTV_SPIKE_START_SECONDS: '-5' });
    expect(config?.problems).toEqual([
      'GGTV_SPIKE_JELLYFIN_URL is not set.',
      'GGTV_SPIKE_API_KEY is not set.',
      'GGTV_SPIKE_USER_ID is not set.',
      'GGTV_SPIKE_EPISODE_1 is not set.',
      'GGTV_SPIKE_EPISODE_2 is not set.',
      'GGTV_SPIKE_START_SECONDS must be a whole number of seconds, 0 or more.',
    ]);
    expect(config?.startSeconds).toBe(0);
    expect(readSpikeConfig({ ...FULL, GGTV_SPIKE_START_SECONDS: '1.5' })?.problems).toHaveLength(1);
    expect(readSpikeConfig({ ...FULL, GGTV_SPIKE_START_SECONDS: 'soon' })?.problems).toHaveLength(1);
  });
});
