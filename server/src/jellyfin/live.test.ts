import { describe, expect, it } from 'vitest';
import { getSystemInfo, getUsers } from './auth.js';
import { createJellyfinHttp } from './http.js';
import { getEpisodes, getItems, getNextUp, getResumeItems } from './items.js';
import { getLiveTvConfiguration } from './live-tv.js';
import { getPlaylistItems } from './playlists.js';
import { getSessions } from './sessions.js';
import { REFRESH_GUIDE_TASK_KEY, getScheduledTasks } from './tasks.js';
import { isSupportedVersion } from './version.js';
import { getUserData } from './watch-state.js';

// The opt-in live contract test (#13): the client's read-only calls against a real Jellyfin server. It runs only when
// GGTV_LIVE_URL (such as http://jellyfin:8096) and GGTV_LIVE_KEY (an API key) are both set, so CI skips it. It changes
// nothing on the server: it makes GET requests only, and never asks for a stream, since that starts a transcode.

const LIVE_URL = process.env.GGTV_LIVE_URL ?? '';
const LIVE_KEY = process.env.GGTV_LIVE_KEY ?? '';
const LIVE_TIMEOUT_MS = 60_000;

describe.skipIf(LIVE_URL === '' || LIVE_KEY === '')('the live contract (GGTV_LIVE_URL and GGTV_LIVE_KEY)', () => {
  const http = createJellyfinHttp({
    baseUrl: LIVE_URL,
    apiKey: LIVE_KEY,
    clientVersion: 'live-test',
    timeoutMs: 20_000,
  });

  it('reads the server identity of a supported Jellyfin version', { timeout: LIVE_TIMEOUT_MS }, async () => {
    const info = await getSystemInfo(http);
    console.info(`GGTV live contract check, ${new Date().toISOString()}: Jellyfin ${info.version}`);
    expect(isSupportedVersion(info.version)).toBe(true);
  });

  it('reads the server-wide lists', { timeout: LIVE_TIMEOUT_MS }, async () => {
    expect((await getUsers(http)).length).toBeGreaterThan(0);
    expect(Array.isArray(await getSessions(http))).toBe(true);
    expect(await getLiveTvConfiguration(http)).toHaveProperty('tunerHosts');
    expect((await getScheduledTasks(http)).some((task) => task.key === REFRESH_GUIDE_TASK_KEY)).toBe(true);
  });

  it('reads one user library, progress and playlists', { timeout: LIVE_TIMEOUT_MS }, async () => {
    const userId = (await getUsers(http))[0].id;
    const page = await getItems(http, { userId, recursive: true, includeItemTypes: ['Episode', 'Movie'], limit: 5 });
    expect(page.items.length).toBeLessThanOrEqual(5);
    await getNextUp(http, { userId, limit: 5 });
    await getResumeItems(http, { userId, limit: 5 });
    const first = page.items[0];
    if (first !== undefined) {
      await getUserData(http, userId, first.id);
    }
    if (first?.seriesId) {
      await getEpisodes(http, first.seriesId, { userId, limit: 5 });
    }
    const playlists = await getItems(http, { userId, recursive: true, includeItemTypes: ['Playlist'], limit: 1 });
    if (playlists.items[0] !== undefined) {
      await getPlaylistItems(http, playlists.items[0].id, { userId, limit: 5 });
    }
  });
});
