// Every failed Jellyfin call ends in a JellyfinError, never in a silent empty result (#13).
export type JellyfinErrorKind = 'network' | 'timeout' | 'http' | 'contract';

export class JellyfinError extends Error {
  /** network: no answer; timeout: no answer in time; http: a non-2xx status; contract: an answer GGTV can't read. */
  readonly kind: JellyfinErrorKind;
  /** The HTTP status for kind 'http', otherwise null. */
  readonly status: number | null;
  /** The method and path that failed, such as 'GET /Items'. Never holds the API key or a query string. */
  readonly endpoint: string;

  constructor(kind: JellyfinErrorKind, endpoint: string, message: string, status: number | null = null) {
    super(`${endpoint}: ${message}`);
    this.name = 'JellyfinError';
    this.kind = kind;
    this.status = status;
    this.endpoint = endpoint;
  }
}
