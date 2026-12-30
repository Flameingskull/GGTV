import { JellyfinError } from './errors.js';

// The one way GGTV talks to Jellyfin (#13). The API key goes only in the Authorization header, never in a URL, an
// error or a log line. Every attempt has a timeout. GETs change nothing, so they are retried a bounded number of times
// after a network error, a timeout or a 5xx or 429 answer; POST and DELETE are sent once.

export type QueryValue = string | number | boolean | readonly string[] | null | undefined;
export type Query = Readonly<Record<string, QueryValue>>;

export interface JellyfinHttpOptions {
  /** The Jellyfin server, such as 'http://jellyfin:8096'. A path prefix ('http://host/jellyfin') is kept. */
  baseUrl: string;
  /** GGTV's dedicated Jellyfin API key. */
  apiKey: string;
  /** GGTV's version, sent in the Authorization header so Jellyfin's dashboard names the client. */
  clientVersion: string;
  /** Milliseconds before one attempt is abandoned. Default 10000. */
  timeoutMs?: number;
  /** Extra attempts for a GET. Default 2, so at most 3 attempts. */
  retries?: number;
  /** Retry n waits n times this many milliseconds first. Default 500. */
  retryDelayMs?: number;
  /** Receives one line per attempt: method, path without its query, status or failure, and time taken. */
  log?: (line: string) => void;
  /** Stands in for the global fetch in tests. */
  fetch?: typeof fetch;
}

export interface SendOptions {
  query?: Query;
  /** Sent as JSON. */
  body?: unknown;
  /** Leaves the API key out: sign-in sends the person's own name and password instead. */
  anonymous?: boolean;
  /** Sent as the Token instead of GGTV's API key: a person's own access token, as sign-out needs. */
  accessToken?: string;
  /** The DeviceId Jellyfin records for the call. Default 'ggtv-server'; sign-in sends the browser session's id. */
  deviceId?: string;
}

export interface JellyfinHttp {
  readonly baseUrl: string;
  /** A GET that answers JSON. Retried. An empty or non-JSON answer is a contract error. */
  getJson(path: string, query?: Query): Promise<unknown>;
  /** A GET that answers text, such as an HLS playlist. Retried. */
  getText(path: string, query?: Query): Promise<string>;
  /** A POST or DELETE, sent once. Resolves to the parsed JSON, or null when the answer has no body. */
  send(method: 'POST' | 'DELETE', path: string, options?: SendOptions): Promise<unknown>;
}

const BAD_ADDRESS = 'the Jellyfin address is not a valid http:// or https:// address';

/**
 * Joins the server address, a path (which may carry its own query) and query values; lists become 'a,b'. An address
 * that isn't a full http:// or https:// one throws a TypeError.
 */
export function buildUrl(baseUrl: string, path: string, query: Query = {}): string {
  const url = new URL(baseUrl.trim().replace(/\/+$/, '') + path);
  // 'jellyfin:8096' parses, with 'jellyfin:' as its scheme, and would fail later as an unreachable server (#164).
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new TypeError(BAD_ADDRESS);
  }
  for (const [name, value] of Object.entries(query)) {
    if (value === undefined || value === null) {
      continue;
    }
    url.searchParams.set(name, Array.isArray(value) ? value.join(',') : String(value));
  }
  return url.toString();
}

// Printable ASCII without '"': any other character can't go in a quoted value of the Authorization header.
export function headerSafe(value: string): boolean {
  return /^[\x20\x21\x23-\x7e]*$/.test(value);
}

function authorization(clientVersion: string, token: string | null, deviceId: string): string {
  const parts = ['Client="GGTV"', 'Device="GGTV server"', `DeviceId="${deviceId}"`, `Version="${clientVersion}"`];
  if (token !== null) {
    parts.push(`Token="${token}"`);
  }
  return `MediaBrowser ${parts.join(', ')}`;
}

function parseJson(text: string, endpoint: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new JellyfinError('contract', endpoint, 'the answer is not valid JSON');
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface Answer {
  status: number;
  text: string;
}

export function createJellyfinHttp(options: JellyfinHttpOptions): JellyfinHttp {
  if (!headerSafe(options.apiKey)) {
    throw new JellyfinError('contract', 'configuration', "the Jellyfin API key holds a character a header can't carry");
  }
  if (!headerSafe(options.clientVersion)) {
    throw new JellyfinError('contract', 'configuration', "GGTV's version holds a character a header can't carry");
  }
  const timeoutMs = options.timeoutMs ?? 10_000;
  const retries = Math.max(0, options.retries ?? 2);
  const retryDelayMs = options.retryDelayMs ?? 500;
  const doFetch = options.fetch ?? fetch;

  // A log that throws never changes what a call answers.
  function log(line: string): void {
    try {
      options.log?.(line);
    } catch {
      // The line is lost; the call goes on.
    }
  }

  // One attempt, body included, inside one timeout. It resolves to the answer or to the error; it never throws. Only
  // fetch and the body read are inside the try, so nothing else is reported as "Jellyfin could not be reached".
  async function attempt(endpoint: string, url: string, init: RequestInit): Promise<Answer | JellyfinError> {
    const signal = AbortSignal.timeout(timeoutMs);
    const started = Date.now();
    let answer: Answer;
    try {
      const response = await doFetch(url, { ...init, signal });
      answer = { status: response.status, text: await response.text() };
    } catch {
      const kind = signal.aborted ? 'timeout' : 'network';
      log(`jellyfin ${endpoint} failed (${kind}) after ${Date.now() - started} ms`);
      const message = kind === 'timeout' ? `no answer within ${timeoutMs} ms` : 'Jellyfin could not be reached';
      return new JellyfinError(kind, endpoint, message);
    }
    log(`jellyfin ${endpoint} ${answer.status} in ${Date.now() - started} ms`);
    return answer;
  }

  async function request(method: string, path: string, query: Query | undefined, init: RequestInit): Promise<Answer> {
    const endpoint = `${method} ${path.split('?')[0]}`;
    let url = '';
    try {
      url = buildUrl(options.baseUrl, path, query);
    } catch {
      throw new JellyfinError('network', endpoint, BAD_ADDRESS);
    }
    const attempts = method === 'GET' ? retries + 1 : 1;
    let failure = new JellyfinError('network', endpoint, 'Jellyfin could not be reached');
    for (let n = 1; n <= attempts; n += 1) {
      if (n > 1) {
        await wait(retryDelayMs * (n - 1));
      }
      const outcome = await attempt(endpoint, url, { ...init, method });
      if (outcome instanceof JellyfinError) {
        failure = outcome;
        continue;
      }
      if (outcome.status >= 200 && outcome.status < 300) {
        return outcome;
      }
      failure = new JellyfinError('http', endpoint, `Jellyfin answered ${outcome.status}`, outcome.status);
      if (outcome.status < 500 && outcome.status !== 429) {
        break;
      }
    }
    throw failure;
  }

  function headers(accept: string, json: boolean, sendOptions: SendOptions = {}): Record<string, string> {
    const token = sendOptions.anonymous === true ? null : (sendOptions.accessToken ?? options.apiKey);
    const result: Record<string, string> = {
      Authorization: authorization(options.clientVersion, token, sendOptions.deviceId ?? 'ggtv-server'),
      Accept: accept,
    };
    if (json) {
      result['Content-Type'] = 'application/json';
    }
    return result;
  }

  return {
    baseUrl: options.baseUrl,
    async getJson(path, query) {
      const answer = await request('GET', path, query, { headers: headers('application/json', false) });
      return parseJson(answer.text, `GET ${path.split('?')[0]}`);
    },
    async getText(path, query) {
      const answer = await request('GET', path, query, { headers: headers('*/*', false) });
      return answer.text;
    },
    async send(method, path, sendOptions = {}) {
      for (const value of [sendOptions.accessToken, sendOptions.deviceId]) {
        if (value !== undefined && !headerSafe(value)) {
          const endpoint = `${method} ${path.split('?')[0]}`;
          throw new JellyfinError('contract', endpoint, "a device id or token holds a character a header can't carry");
        }
      }
      const json = sendOptions.body !== undefined;
      const answer = await request(method, path, sendOptions.query, {
        headers: headers('application/json', json, sendOptions),
        body: json ? JSON.stringify(sendOptions.body) : undefined,
      });
      return answer.text.trim() === '' ? null : parseJson(answer.text, `${method} ${path.split('?')[0]}`);
    },
  };
}
