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
  const problems = REQUIRED.filter((name) => value(name) === '').map((name) => `${name} is not set.`);
  const startText = value('GGTV_SPIKE_START_SECONDS');
  const start = startText === '' ? 0 : Number(startText);
  const startIsValid = Number.isInteger(start) && start >= 0;
  if (!startIsValid) {
    problems.push('GGTV_SPIKE_START_SECONDS must be a whole number of seconds, 0 or more.');
  }
  return {
    jellyfinUrl: value('GGTV_SPIKE_JELLYFIN_URL'),
    apiKey: value('GGTV_SPIKE_API_KEY'),
    userId: value('GGTV_SPIKE_USER_ID'),
    episodeIds: [value('GGTV_SPIKE_EPISODE_1'), value('GGTV_SPIKE_EPISODE_2')],
    startSeconds: startIsValid ? start : 0,
    problems,
  };
}