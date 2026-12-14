import { describe, expect, it, vi } from 'vitest';
import type { Health } from '../../server/src/app';
import { HEALTH_TIMEOUT_MS, fetchHealth, type HealthResponse } from './health';

function answer(status: number, body: unknown): () => Promise<HealthResponse> {
  return async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });
}

describe('fetchHealth', () => {
  it('asks /healthz and reports a healthy server with its version', async () => {
    const urls: string[] = [];
    const result = await fetchHealth(async (url) => {
      urls.push(url);
      const body = { status: 'ok', version: '0.1.1', database: 'ok' } satisfies Health;
      return { ok: true, status: 200, json: async () => body };
    });
    expect(urls).toEqual(['/healthz']);
    expect(result).toEqual({ kind: 'ok', version: '0.1.1' });
  });

  it('explains a database problem', async () => {
    const result = await fetchHealth(
      answer(503, { status: 'error', version: '0.1.1', database: 'error' } satisfies Health),
    );
    expect(result).toEqual({
      kind: 'problem',
      message: "The GGTV server is running, but it can't use its database in /data.",
    });
  });

  it('explains a server that does not answer', async () => {
    const result = await fetchHealth(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(result).toEqual({
      kind: 'problem',
      message: "The GGTV server didn't answer. Check that its container is running.",
    });
  });

  it('explains an answer it cannot read', async () => {
    const result = await fetchHealth(async () => ({
      ok: false,
      status: 502,
      json: async () => {
        throw new SyntaxError('Unexpected token <');
      },
    }));
    expect(result).toEqual({
      kind: 'problem',
      message: "The GGTV server sent an answer this page couldn't read (HTTP 502).",
    });
  });

  it('treats an empty answer as a problem', async () => {
    const result = await fetchHealth(answer(200, null));
    expect(result).toEqual({ kind: 'problem', message: 'The GGTV server reported a problem (HTTP 200).' });
  });

  it('gives up on a server that never answers, after 10 seconds', async () => {
    vi.useFakeTimers();
    try {
      const signals: AbortSignal[] = [];
      const pending = fetchHealth(
        (_url, signal) =>
          new Promise<HealthResponse>((_resolve, reject) => {
            signals.push(signal);
            signal.addEventListener('abort', () =>
              reject(new DOMException('The operation was aborted.', 'AbortError')),
            );
          }),
      );
      await vi.advanceTimersByTimeAsync(HEALTH_TIMEOUT_MS - 1);
      expect(signals[0].aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(signals[0].aborted).toBe(true);
      expect(await pending).toEqual({
        kind: 'problem',
        message: "The GGTV server didn't answer within 10 seconds. Check that its container is running.",
      });
      expect(HEALTH_TIMEOUT_MS).toBe(10_000);
    } finally {
      vi.useRealTimers();
    }
  });

  it('gives up on an answer that never finishes arriving', async () => {
    vi.useFakeTimers();
    try {
      const pending = fetchHealth(async (_url, signal) => ({
        ok: true,
        status: 200,
        json: () =>
          new Promise<unknown>((_resolve, reject) => {
            signal.addEventListener('abort', () =>
              reject(new DOMException('The operation was aborted.', 'AbortError')),
            );
          }),
      }));
      await vi.advanceTimersByTimeAsync(HEALTH_TIMEOUT_MS);
      expect(await pending).toEqual({
        kind: 'problem',
        message: "The GGTV server didn't answer within 10 seconds. Check that its container is running.",
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops its time limit once the server has answered', async () => {
    vi.useFakeTimers();
    try {
      const result = await fetchHealth(
        answer(200, { status: 'ok', version: '0.1.1', database: 'ok' } satisfies Health),
      );
      expect(result).toEqual({ kind: 'ok', version: '0.1.1' });
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('asks the browser for a fresh answer, with a signal that can stop it', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return { ok: true, status: 200, json: async () => ({ status: 'ok', version: '0.1.1', database: 'ok' }) };
    });
    try {
      expect(await fetchHealth()).toEqual({ kind: 'ok', version: '0.1.1' });
    } finally {
      vi.unstubAllGlobals();
    }
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('/healthz');
    expect(calls[0].init?.cache).toBe('no-store');
    expect(calls[0].init?.signal).toBeInstanceOf(AbortSignal);
  });

  it.each<[number, unknown]>([
    [200, { status: 'ok' }],
    [404, { message: 'Not Found' }],
  ])('reports HTTP %i without a version or a database as a problem', async (status, body) => {
    const result = await fetchHealth(answer(status, body));
    expect(result).toEqual({ kind: 'problem', message: `The GGTV server reported a problem (HTTP ${status}).` });
  });

  // END OF TESTS
});
