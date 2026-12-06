import { describe, expect, it } from 'vitest';
import { PROVEN_AGAINST, SUPPORTED_FROM, isSupportedVersion } from './version.js';

// The client supports Jellyfin 10.9 and later, and is proven against 12.4.0 (#13).
describe('isSupportedVersion', () => {
  it('accepts 10.9 and every later version', () => {
    for (const version of [SUPPORTED_FROM, '10.9.11', '10.10.7', '10.11.0', '11.0.0', PROVEN_AGAINST, ' 12.4.0 ']) {
      expect(isSupportedVersion(version)).toBe(true);
    }
  });

  it('refuses older versions and text that is not a version', () => {
    for (const version of ['10.8.13', '10.0.0', '9.9.9', '', 'unknown', '12.4']) {
      expect(isSupportedVersion(version)).toBe(false);
    }
  });
});
