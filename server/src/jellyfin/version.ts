// The Jellyfin versions this client is written for (#13): supported from 10.9, proven against 12.4.0 by the recorded
// fixtures in testing/fixtures/. A server older than 10.9 is refused rather than half-working.
export const SUPPORTED_FROM = '10.9.0';
export const PROVEN_AGAINST = '12.4.0';

/** True for Jellyfin 10.9.0 and later. Text that isn't a version, such as '', is not supported. */
export function isSupportedVersion(version: string): boolean {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version.trim());
  if (match === null) {
    return false;
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  return major > 10 || (major === 10 && minor >= 9);
}
