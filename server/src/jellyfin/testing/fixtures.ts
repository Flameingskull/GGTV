import { readFileSync } from 'node:fs';

// Recorded Jellyfin answers for the contract tests (#13). They were taken from Jellyfin 12.4.0, trimmed to the fields
// the client reads, and every name, id and address in them was replaced with a made-up one.

export function fixtureText(name: string): string {
  return readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
}

/** A fresh copy on every call, so a test may change it. */
export function fixtureJson(name: string): unknown {
  return JSON.parse(fixtureText(name)) as unknown;
}

/** A copy of the value without the field at a dotted path, such as 'Items.0.UserData.Played'. */
export function withoutField(value: unknown, path: string): unknown {
  const copy: unknown = structuredClone(value);
  const steps = path.split('.');
  let node = copy as Record<string, unknown>;
  for (const step of steps.slice(0, -1)) {
    node = node[step] as Record<string, unknown>;
  }
  delete node[steps[steps.length - 1]];
  return copy;
}
