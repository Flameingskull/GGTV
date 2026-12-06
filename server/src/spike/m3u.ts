// The feasibility spike's channel list (#14): an M3U with its one channel, for Jellyfin's M3U tuner. Stage 2 replaces
// it with the real channel list. The id and number are the spike's own, not a product channel's tvg-id.

export const SPIKE_CHANNEL_ID = 'ggtv-spike-1';
export const SPIKE_CHANNEL_NAME = 'GGTV spike';
export const SPIKE_CHANNEL_NUMBER = '901';

/** The M3U document. streamUrl is the channel's live HLS playlist, at an address Jellyfin can reach. */
export function renderChannelList(streamUrl: string): string {
  const attributes = `tvg-id="${SPIKE_CHANNEL_ID}" tvg-name="${SPIKE_CHANNEL_NAME}" tvg-chno="${SPIKE_CHANNEL_NUMBER}"`;
  return ['#EXTM3U', `#EXTINF:-1 ${attributes},${SPIKE_CHANNEL_NAME}`, streamUrl, ''].join('\n');
}
