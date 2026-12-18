import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// CI installs the Node version in .nvmrc (#94); the image is built from the Dockerfile's `FROM node:<x.y.z>-` lines.
// A change to one without the other fails here, naming both versions (#137).
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const NVMRC = readFileSync(resolve(ROOT, '.nvmrc'), 'utf8').trim();
const DOCKERFILE = readFileSync(resolve(ROOT, 'Dockerfile'), 'utf8');

function nodeTags(dockerfile: string): string[] {
  return [...dockerfile.matchAll(/^FROM node:(\d+\.\d+\.\d+)-/gm)].map((match) => match[1]);
}

function mismatches(nvmrc: string, dockerfile: string): string[] {
  return nodeTags(dockerfile)
    .filter((tag) => tag !== nvmrc)
    .map((tag) => `.nvmrc says ${nvmrc} but Dockerfile line says node:${tag}`);
}

describe('the Node version CI tests on and the one the image ships', () => {
  it('.nvmrc names one exact version', () => {
    expect(NVMRC).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('the Dockerfile names an exact Node version in both stages', () => {
    expect(nodeTags(DOCKERFILE).length).toBeGreaterThanOrEqual(2);
  });

  it('every Dockerfile Node version matches .nvmrc', () => {
    expect(mismatches(NVMRC, DOCKERFILE)).toEqual([]);
  });

  it('reports a drifted stage either way, and skips a floating tag', () => {
    const drifted = 'FROM node:22.23.5-bookworm-slim AS build\nRUN npm ci\nFROM node:22.24.0-bookworm-slim\n';
    expect(mismatches('22.23.5', drifted)).toEqual(['.nvmrc says 22.23.5 but Dockerfile line says node:22.24.0']);
    expect(mismatches('22.24.0', drifted)).toEqual(['.nvmrc says 22.24.0 but Dockerfile line says node:22.23.5']);
    expect(nodeTags('FROM node:22-bookworm-slim\n')).toEqual([]);
  });

  // END OF TESTS
});
