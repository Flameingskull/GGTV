// The Jellyfin versions this client is written for (#13, #90): supported from 12.4.0, the version the recorded
// fixtures in testing/fixtures/ were taken from, so the contract tests prove it. A server older than that is to be
// refused by the Jellyfin connection check (#52) rather than left half-working.
export const SUPPORTED_FROM = '12.4.0';
export const PROVEN_AGAINST = '12.4.0';

/** A version's first three numbers, or null when the text doesn't start with three numbers joined by dots. */
function versionParts(version: string): [number, number, number] | null {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version.trim());
  if (match === null) {
    return null;
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** True for Jellyfin 12.4.0 (SUPPORTED_FROM) and later. Text that isn't a version, such as '' or '12.4', is false. */
export function isSupportedVersion(version: string): boolean {
  const have = versionParts(version);
  const floor = versionParts(SUPPORTED_FROM);
  if (have === null || floor === null) {
    return false;
  }
  const [major, minor, patch] = have;
  const [floorMajor, floorMinor, floorPatch] = floor;
  if (major !== floorMajor) {
    return major > floorMajor;
  }
  if (minor !== floorMinor) {
    return minor > floorMinor;
  }
  return patch >= floorPatch;
}
