import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { createJellyfinHttp } from '../jellyfin/http.js';
import type { JellyfinHttp } from '../jellyfin/http.js';
import { getItems } from '../jellyfin/items.js';
import type { JellyfinItem } from '../jellyfin/types.js';
import { createSpikeChannel } from './channel.js';
import type { SpikeConfig } from './config.js';
import { renderChannelList } from './m3u.js';
import { guideProgrammes, renderGuide } from './xmltv.js';

// The feasibility spike's URLs (#14). buildApp registers them only when GGTV_SPIKE=1, so otherwise they answer 404.
// A test harness for stage 0 (#15), not the product's channel output: stage 3 removes it, and these paths are not
// protected identifiers.

export const SPIKE_PATHS = {
  channels: '/spike/channels.m3u',
  guide: '/spike/guide.xml',
  stream: '/spike/channel.m3u8',
} as const;

export interface SpikeOptions {
  config: SpikeConfig;
  /** Tests pass #13's fake client; otherwise one is made from the config. */
  http?: JellyfinHttp;
  /** Milliseconds since 1970; tests pass their own clock. */
  now?: () => number;
}

// One line per spike request, so the probe analysis (#15) can tell Jellyfin's guide refreshes and probes from a
// player's polling. The query string is left out: no key reaches the log.
function logSpikeRequest(request: FastifyRequest, time: number): void {
  const spike = {
    time: new Date(time).toISOString(),
    path: request.url.split('?')[0],
    userAgent: request.headers['user-agent'] ?? '',
    remoteAddress: request.ip,
  };
  request.log.info({ spike }, 'spike request');
}

function sendText(reply: FastifyReply, status: number, message: string): FastifyReply {
  return reply.code(status).type('text/plain; charset=utf-8').send(`${message}\n`);
}

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Jellyfin writes ids as 32 hex digits; an id copied with dashes or capitals still matches.
function sameId(a: string, b: string): boolean {
  return a.replace(/-/g, '').toLowerCase() === b.replace(/-/g, '').toLowerCase();
}

async function readEpisodes(http: JellyfinHttp, config: SpikeConfig): Promise<JellyfinItem[]> {
  const page = await getItems(http, { userId: config.userId, ids: config.episodeIds });
  return config.episodeIds.map((id, index) => {
    const item = page.items.find((candidate) => sameId(candidate.id, id));
    if (item === undefined) {
      throw new Error(`Jellyfin has no episode ${index + 1} (${id}) for this user.`);
    }
    return item;
  });
}

export function registerSpikeRoutes(app: FastifyInstance, options: SpikeOptions, version: string): void {
  const { config } = options;
  const now = options.now ?? Date.now;
  const notReady = `The spike is on, but: ${config.problems.join(' ')}`;
  if (config.problems.length > 0) {
    // Not set up right: each spike URL answers 503 naming the problems, and the Jellyfin client is never built, so a
    // key it would refuse can't stop GGTV starting (#163).
    for (const path of Object.values(SPIKE_PATHS)) {
      app.get(path, async (request, reply) => {
        logSpikeRequest(request, now());
        return sendText(reply, 503, notReady);
      });
    }
    return;
  }
  const http =
    options.http ??
    createJellyfinHttp({
      baseUrl: config.jellyfinUrl,
      apiKey: config.apiKey,
      clientVersion: version,
      log: (line) => app.log.info(line),
    });
  const channel = createSpikeChannel(http, config, now);

  app.get(SPIKE_PATHS.channels, async (request, reply) => {
    logSpikeRequest(request, now());
    const streamUrl = `${request.protocol}://${request.host}${SPIKE_PATHS.stream}`;
    return reply.type('audio/x-mpegurl; charset=utf-8').send(renderChannelList(streamUrl));
  });

  app.get(SPIKE_PATHS.guide, async (request, reply) => {
    const time = now();
    logSpikeRequest(request, time);
    try {
      const episodes = await readEpisodes(http, config);
      const stitched = await channel.episodeSeconds();
      const programmes = guideProgrammes(episodes, config.startSeconds, channel.startedAt() ?? time, stitched);
      return reply.type('application/xml; charset=utf-8').send(renderGuide(programmes));
    } catch (error) {
      return sendText(reply, 502, `The spike could not build its guide: ${reason(error)}`);
    }
  });

  app.get(SPIKE_PATHS.stream, async (request, reply) => {
    logSpikeRequest(request, now());
    try {
      const playlist = await channel.playlist();
      return reply.header('cache-control', 'no-cache').type('application/vnd.apple.mpegurl').send(playlist);
    } catch (error) {
      return sendText(reply, 502, `The spike could not read its episodes from Jellyfin: ${reason(error)}`);
    }
  });
}
