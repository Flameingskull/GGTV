import { describe, expect, it } from 'vitest';
import { loadConfig } from '../config.js';
import { readSpikeConfig, spikeStartupWarning } from './config.js';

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

  it('writes ids the way Jellyfin does: 32 lower-case hex digits, without dashes', () => {
    const config = readSpikeConfig({
      ...FULL,
      GGTV_SPIKE_USER_ID: 'U0000000-0000-0000-0000-000000000001',
      GGTV_SPIKE_EPISODE_1: 'E0000000-0000-0000-0000-000000000101',
      GGTV_SPIKE_EPISODE_2: ' e0000000-0000-0000-0000-000000000102 ',
    });
    expect(config?.userId).toBe('u0000000000000000000000000000001');
    expect(config?.episodeIds).toEqual(['e0000000000000000000000000000101', 'e0000000000000000000000000000102']);
    expect(config?.problems).toEqual([]);
  });
});

describe('spikeStartupWarning', () => {
  const ON =
    'The feasibility spike is on (GGTV_SPIKE=1) under /spike/. Its stream playlist gives the Jellyfin API key to ' +
    'anyone on the network who requests it: use a dedicated key and turn the spike off after testing.';

  it('says the stream playlist carries the API key, and that the spike is ready', () => {
    const config = readSpikeConfig(FULL);
    expect(config && spikeStartupWarning(config)).toBe(`${ON} It is ready.`);
  });

  it('names what is missing when the spike is not ready', () => {
    const config = readSpikeConfig({ ...FULL, GGTV_SPIKE_API_KEY: '' });
    expect(config && spikeStartupWarning(config)).toBe(`${ON} It is not ready: GGTV_SPIKE_API_KEY is not set.`);
  });
});

describe('readSpikeConfig with an address or key Jellyfin would refuse (#163)', () => {
  const FINE = { ...FULL, GGTV_SPIKE_JELLYFIN_URL: 'https://jellyfin.example:8920' };
  const SCHEME = 'GGTV_SPIKE_JELLYFIN_URL must be an http:// or https:// address.';
  const SERVER_ONLY =
    'GGTV_SPIKE_JELLYFIN_URL must be just the server address, such as http://jellyfin:8096, with no login, ? or #.';
  const problemsFor = (url: string) => readSpikeConfig({ ...FINE, GGTV_SPIKE_JELLYFIN_URL: url })?.problems;

  it('takes an https:// address, an address with a path prefix, and a plain key', () => {
    expect(readSpikeConfig(FINE)?.problems).toEqual([]);
    expect(problemsFor('http://jellyfin.example/jellyfin')).toEqual([]);
  });

  it('names an address that is not http or https, or does not parse at all, and never throws', () => {
    for (const url of ['jellyfin:8096', 'ftp://jellyfin:8096', '192.168.1.10:8096', 'jellyfin 8096']) {
      expect(problemsFor(url)).toEqual([SCHEME]);
    }
  });

  it('names an address copied with a login, a ? or a #', () => {
    const copied = [
      'http://jellyfin:8096/web/#/home.html',
      'http://jellyfin:8096/?x=1',
      'http://jellyfin:8096/#',
      'http://user:pass@jellyfin:8096',
    ];
    for (const url of copied) {
      expect(problemsFor(url)).toEqual([SERVER_ONLY]);
    }
  });

  it('names a key holding a character an HTTP header cannot carry', () => {
    for (const key of ['"abc"', 'café-key']) {
      expect(readSpikeConfig({ ...FINE, GGTV_SPIKE_API_KEY: key })?.problems).toEqual([
        "GGTV_SPIKE_API_KEY holds a character an HTTP header can't carry.",
      ]);
    }
  });
});
