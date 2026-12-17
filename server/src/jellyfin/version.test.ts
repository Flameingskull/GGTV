import { describe, expect, it } from 'vitest';
import { fixtureJson } from './testing/fixtures.js';
import { PROVEN_AGAINST, SUPPORTED_FROM, isSupportedVersion } from './version.js';

// The client supports Jellyfin 12.4.0 and later: the version its recorded fixtures prove (#13, #90).
describe('isSupportedVersion', () => {
  it('supports from the proven version, 12.4.0', () => {
    expect(SUPPORTED_FROM).toBe('12.4.0');
    expect(SUPPORTED_FROM).toBe(PROVEN_AGAINST);
    expect((fixtureJson('system-info.json') as { Version: string }).Version).toBe(PROVEN_AGAINST);
  });

  it('accepts 12.4.0 and every later version', () => {
    for (const version of [SUPPORTED_FROM, ' 12.4.0 ', '12.4.1', '12.5.0', '12.10.0', '13.0.0']) {
      expect(isSupportedVersion(version)).toBe(true);
    }
  });

  it('refuses older versions and text that is not a version', () => {
    for (const version of ['12.3.9', '12.0.0', '11.99.99', '10.11.0', '10.9.0', '9.9.9', '', 'unknown', '12.4']) {
      expect(isSupportedVersion(version)).toBe(false);
    }
  });
});
