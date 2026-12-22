import { headerSafe } from '../jellyfin/http.js';

// The feasibility spike's settings (#14), read from the environment because there is no settings store until #17.
// This is a deliberate, temporary exception to "no hidden settings": the spike is a test harness for stage 0, off
// unless GGTV_SPIKE=1, and stage 3 removes it together with these variables.

export interface SpikeConfig {
  /** The Jellyfin server, such as 'http://jellyfin:8096' (GGTV_SPIKE_JELLYFIN_URL). */
  jellyfinUrl: string;
  /** A dedicated Jellyfin API key (GGTV_SPIKE_API_KEY). Never logged. */
  apiKey: string;
  /** The Jellyfin user whose library the episodes are read from (GGTV_SPIKE_USER_ID). */
  userId: string;
  /** The two episodes the channel plays, in order (GGTV_SPIKE_EPISODE_1, GGTV_SPIKE_EPISODE_2). */
  episodeIds: [string, string];
  /** Where episode 1 starts, in whole seconds (GGTV_SPIKE_START_SECONDS, default 0). */
  startSeconds: number;
  /** What is missing or wrong, one sentence each. The spike's URLs answer 503 with these until they are fixed. */
  problems: string[];
}

const REQUIRED = [
  'GGTV_SPIKE_JELLYFIN_URL',
  'GGTV_SPIKE_API_KEY',
  'GGTV_SPIKE_USER_ID',
  'GGTV_SPIKE_EPISODE_1',
  'GGTV_SPIKE_EPISODE_2',
];

/** null unless GGTV_SPIKE is '1', so a normal install has no spike URLs (they answer 404). */
export function readSpikeConfig(env: NodeJS.ProcessEnv): SpikeConfig | null {
  if (env.GGTV_SPIKE !== '1') {
    return null;
  }
  const value = (name: string): string => (env[name] ?? '').trim();
  // Jellyfin writes ids as 32 lower-case hex digits; an id copied with dashes or capitals is written the same way.
  const id = (name: string): string => value(name).replace(/-/g, '').toLowerCase();
  const problems = REQUIRED.filter((name) => value(name) === '').map((name) => `${name} is not set.`);
  const startText = value('GGTV_SPIKE_START_SECONDS');
  const start = startText === '' ? 0 : Number(startText);
  const startIsValid = Number.isInteger(start) && start >= 0;
  if (!startIsValid) {
    problems.push('GGTV_SPIKE_START_SECONDS must be a whole number of seconds, 0 or more.');
  }
  const url = value('GGTV_SPIKE_JELLYFIN_URL');
  if (url !== '' && !(URL.canParse(url) && ['http:', 'https:'].includes(new URL(url).protocol))) {
    problems.push('GGTV_SPIKE_JELLYFIN_URL must be an http:// or https:// address.');
  } else if (url.includes('?') || url.includes('#') || url.includes('@')) {
    // A path such as http://host/jellyfin is a Jellyfin base address, but a ? or # (an address copied from the
    // browser) would swallow every request path, and fetch refuses an address holding a login.
    problems.push(
      'GGTV_SPIKE_JELLYFIN_URL must be just the server address, such as http://jellyfin:8096, with no login, ? or #.',
    );
  }
  // A key no HTTP header could carry would stop GGTV starting when the spike's Jellyfin client is built, and an address
  // without http:// fails every request, so both are named here and the spike's URLs answer 503 instead (#163).
  const key = value('GGTV_SPIKE_API_KEY');
  if (key !== '' && !headerSafe(key)) {
    problems.push("GGTV_SPIKE_API_KEY holds a character an HTTP header can't carry.");
  }
  return {
    jellyfinUrl: value('GGTV_SPIKE_JELLYFIN_URL'),
    apiKey: value('GGTV_SPIKE_API_KEY'),
    userId: id('GGTV_SPIKE_USER_ID'),
    episodeIds: [id('GGTV_SPIKE_EPISODE_1'), id('GGTV_SPIKE_EPISODE_2')],
    startSeconds: startIsValid ? start : 0,
    problems,
  };
}

/**
 * What GGTV logs at start-up while the spike is on: where it is, that its stream playlist carries the Jellyfin API key
 * (/spike/channel.m3u8 answers anyone on the network, and every segment address in it holds the key), and whether it
 * is ready.
 */
export function spikeStartupWarning(config: SpikeConfig): string {
  const state = config.problems.length === 0 ? 'It is ready.' : `It is not ready: ${config.problems.join(' ')}`;
  return (
    'The feasibility spike is on (GGTV_SPIKE=1) under /spike/. Its stream playlist gives the Jellyfin API key to ' +
    'anyone on the network who requests it: use a dedicated key and turn the spike off after testing. ' +
    state
  );
}
