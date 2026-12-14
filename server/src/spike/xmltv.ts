import { TICKS_PER_SECOND } from '../jellyfin/types.js';
import type { JellyfinItem } from '../jellyfin/types.js';
import { SPIKE_CHANNEL_ID, SPIKE_CHANNEL_NAME } from './m3u.js';

// The feasibility spike's guide (#14): an XMLTV document for its one channel, with episode 1 from the start position
// and then episode 2 as programmes. Jellyfin reads it as a listings provider. Stage 2 replaces it with the real guide.

export interface GuideProgramme {
  item: JellyfinItem;
  /** Milliseconds since 1970. */
  start: number;
  stop: number;
}

// Characters XML 1.0 forbids even when escaped: C0 controls other than tab, line feed and carriage return, U+FFFE,
// U+FFFF, and surrogates that aren't part of a pair. One in a title or overview would make the whole guide unreadable.
// eslint-disable-next-line no-control-regex
const NOT_XML_CHARACTER = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/** Text for an XML element or a double-quoted attribute, without the characters XML can't carry. */
export function escapeXml(text: string): string {
  return text
    .replace(NOT_XML_CHARACTER, '')
    .replace(LONE_SURROGATE, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** XMLTV's time format, in UTC, such as '20261127143000 +0000'. */
export function xmltvTime(ms: number): string {
  return `${new Date(ms).toISOString().replace(/[-:T]/g, '').slice(0, 14)} +0000`;
}

/**
 * Episode 1 from startedAt, then episode 2 straight after it. While someone is tuned in, stitchedSeconds holds how long
 * each episode plays in the stream (SpikeChannel.episodeSeconds), so the guide changes episode when the stream does;
 * otherwise each lasts its running time, less the start position for episode 1.
 */
export function guideProgrammes(
  episodes: readonly JellyfinItem[],
  startSeconds: number,
  startedAt: number,
  stitchedSeconds: readonly number[] | null = null,
): GuideProgramme[] {
  let start = startedAt;
  return episodes.map((item, index) => {
    if (item.runTimeTicks === null) {
      throw new Error(`Jellyfin has no running time for episode ${index + 1} (${item.id}).`);
    }
    const seconds = stitchedSeconds?.[index] ?? item.runTimeTicks / TICKS_PER_SECOND - (index === 0 ? startSeconds : 0);
    const programme = { item, start, stop: start + Math.max(0, Math.round(seconds * 1000)) };
    start = programme.stop;
    return programme;
  });
}

function programmeLines(programme: GuideProgramme): string[] {
  const { item } = programme;
  const times = `start="${xmltvTime(programme.start)}" stop="${xmltvTime(programme.stop)}"`;
  const lines = [
    `  <programme ${times} channel="${SPIKE_CHANNEL_ID}">`,
    `    <title>${escapeXml(item.seriesName ?? item.name)}</title>`,
  ];
  if (item.seriesName !== null) {
    lines.push(`    <sub-title>${escapeXml(item.name)}</sub-title>`);
  }
  if (item.overview !== null) {
    lines.push(`    <desc>${escapeXml(item.overview)}</desc>`);
  }
  const season = item.parentIndexNumber;
  const episode = item.indexNumber;
  if (season !== null && episode !== null && season >= 1 && episode >= 1) {
    lines.push(`    <episode-num system="xmltv_ns">${season - 1}.${episode - 1}.</episode-num>`);
  }
  lines.push('  </programme>');
  return lines;
}

/** The XMLTV document: the spike's channel, then each programme. */
export function renderGuide(programmes: readonly GuideProgramme[]): string {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<tv generator-info-name="GGTV">',
    `  <channel id="${SPIKE_CHANNEL_ID}">`,
    `    <display-name>${escapeXml(SPIKE_CHANNEL_NAME)}</display-name>`,
    '  </channel>',
    ...programmes.flatMap(programmeLines),
    '</tv>',
  ];
  return `${lines.join('\n')}\n`;
}
