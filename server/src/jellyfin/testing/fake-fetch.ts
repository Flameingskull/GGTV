import { createJellyfinHttp } from '../http.js';
import type { JellyfinHttp } from '../http.js';

// A stand-in for fetch in the Jellyfin client's tests (#13): it records every call and answers from a script. Test
// support only: tsconfig.build.json leaves src/**/testing/ out of the server build.

export const TEST_BASE_URL = 'http://jellyfin.test:8096';
export const TEST_API_KEY = 'test-api-key-0123456789';

export interface FakeCall {
  method: string;
  url: string;
  /** Header names in lower case, such as 'authorization'. */
  headers: Record<string, string>;
  body: string | null;
}

/** A status with JSON or text, 'hang' (never answers, so the timeout fires) or 'unreachable' (fetch rejects). */
export type FakeAnswer = { status?: number; json?: unknown; text?: string } | 'hang' | 'unreachable';

export interface FakeFetch {
  fetch: typeof fetch;
  calls: FakeCall[];
}

export function fakeFetch(answer: (call: FakeCall, index: number) => FakeAnswer): FakeFetch {
  const calls: FakeCall[] = [];
  const fake = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const call: FakeCall = {
      method: init?.method ?? 'GET',
      url: String(input),
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      body: typeof init?.body === 'string' ? init.body : null,
    };
    calls.push(call);
    const reply = answer(call, calls.length - 1);
    if (reply === 'unreachable') {
      throw new TypeError('fetch failed');
    }
    if (reply === 'hang') {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation timed out.', 'TimeoutError'));
        });
      });
    }
    const status = reply.status ?? 200;
    const body = reply.text ?? (reply.json === undefined ? null : JSON.stringify(reply.json));
    return new Response(status === 204 ? null : body, { status });
  };
  return { fetch: fake, calls };
}

export interface FakeClient {
  http: JellyfinHttp;
  calls: FakeCall[];
  logLines: string[];
}

/** A client on the fake fetch, with no retry delay, a 50 ms timeout and every log line kept. */
export function fakeClient(answer: (call: FakeCall, index: number) => FakeAnswer): FakeClient {
  const fake = fakeFetch(answer);
  const logLines: string[] = [];
  const http = createJellyfinHttp({
    baseUrl: TEST_BASE_URL,
    apiKey: TEST_API_KEY,
    clientVersion: '0.1.2',
    timeoutMs: 50,
    retryDelayMs: 0,
    log: (line) => logLines.push(line),
    fetch: fake.fetch,
  });
  return { http, calls: fake.calls, logLines };
}
