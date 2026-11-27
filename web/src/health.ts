// Asks the GGTV server how it is (#11). The GUI talks only to its own server's HTTP API, by relative URL.

export type HealthResult = { kind: 'ok'; version: string } | { kind: 'problem'; message: string };

export interface HealthResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

/** How a check asks for /healthz: the signal stops the request when the check runs out of time. */
export type FetchLike = (url: string, signal: AbortSignal) => Promise<HealthResponse>;

/** How long a check waits for the server before it says the server didn't answer. */
export const HEALTH_TIMEOUT_MS = 10_000;

const NO_ANSWER = "The GGTV server didn't answer. Check that its container is running.";
const TOO_SLOW = "The GGTV server didn't answer within 10 seconds. Check that its container is running.";

interface HealthBody {
  status?: unknown;
  version?: unknown;
  database?: unknown;
}

// Gives up after HEALTH_TIMEOUT_MS, so a server that never answers can't leave the page checking for ever. The
// browser is asked for a fresh answer every time (no cache).
export async function fetchHealth(
  fetchImpl: FetchLike = (url, signal) => fetch(url, { signal, cache: 'no-store' }),
): Promise<HealthResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
  try {
    return await readHealth(fetchImpl, controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

async function readHealth(fetchImpl: FetchLike, signal: AbortSignal): Promise<HealthResult> {
  let response: HealthResponse;
  try {
    response = await fetchImpl('/healthz', signal);
  } catch {
    return { kind: 'problem', message: signal.aborted ? TOO_SLOW : NO_ANSWER };
  }
  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    if (signal.aborted) {
      return { kind: 'problem', message: TOO_SLOW };
    }
    return {
      kind: 'problem',
      message: `The GGTV server sent an answer this page couldn't read (HTTP ${response.status}).`,
    };
  }
  const body: HealthBody = typeof parsed === 'object' && parsed !== null ? (parsed as HealthBody) : {};
  if (response.ok && body.status === 'ok' && typeof body.version === 'string') {
    return { kind: 'ok', version: body.version };
  }
  if (body.database === 'error') {
    return { kind: 'problem', message: "The GGTV server is running, but it can't use its database in /data." };
  }
  return { kind: 'problem', message: `The GGTV server reported a problem (HTTP ${response.status}).` };
}
