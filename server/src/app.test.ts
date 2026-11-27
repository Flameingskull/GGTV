import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { openDatabase } from './db/open.js';

let dir: string;
let db: Database.Database;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ggtv-app-'));
  db = openDatabase(join(dir, 'test.db'), '0.1.1').db;
});

afterEach(() => {
  if (db.open) {
    db.close();
  }
  rmSync(dir, { recursive: true, force: true });
});

describe('GET /healthz', () => {
  it('answers 200 with the version when the database works', async () => {
    const app = await buildApp({ version: '0.1.1', db });
    const response = await app.inject({ method: 'GET', url: '/healthz' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok', version: '0.1.1', database: 'ok' });
    await app.close();
  });

  it('answers 503 when the database is not available', async () => {
    const app = await buildApp({ version: '0.1.1', db });
    db.close();
    const response = await app.inject({ method: 'GET', url: '/healthz' });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ status: 'error', version: '0.1.1', database: 'error' });
    await app.close();
  });
});

describe('the GUI', () => {
  it('serves index.html at /, keeps /healthz and answers 404 for a missing file', async () => {
    const webRoot = join(dir, 'web');
    mkdirSync(webRoot);
    writeFileSync(join(webRoot, 'index.html'), '<!doctype html><title>GGTV</title>');
    const app = await buildApp({ version: '0.1.1', db, webRoot });
    const page = await app.inject({ method: 'GET', url: '/' });
    expect(page.statusCode).toBe(200);
    expect(page.headers['content-type']).toContain('text/html');
    expect(page.body).toContain('<title>GGTV</title>');
    const health = await app.inject({ method: 'GET', url: '/healthz' });
    expect(health.statusCode).toBe(200);
    const missing = await app.inject({ method: 'GET', url: '/missing.js' });
    expect(missing.statusCode).toBe(404);
    await app.close();
  });
});

describe('GET /healthz with a database it cannot write', () => {
  it('answers 503 while another connection holds the write lock, and 200 once it is free', async () => {
    const app = await buildApp({ version: '0.1.1', db });
    db.pragma('busy_timeout = 0');
    const other = new Database(join(dir, 'test.db'));
    other.exec('BEGIN EXCLUSIVE');
    const blocked = await app.inject({ method: 'GET', url: '/healthz' });
    expect(blocked.statusCode).toBe(503);
    expect(blocked.json()).toEqual({ status: 'error', version: '0.1.1', database: 'error' });
    other.exec('ROLLBACK');
    other.close();
    const working = await app.inject({ method: 'GET', url: '/healthz' });
    expect(working.statusCode).toBe(200);
    const row = db.prepare("SELECT value FROM app_info WHERE key = 'last_health_check'").get() as { value: string };
    expect(new Date(row.value).toISOString()).toBe(row.value);
    await app.close();
  });

  it('answers 503 when /data is read-only', async () => {
    db.close();
    const readOnly = new Database(join(dir, 'test.db'), { readonly: true });
    const app = await buildApp({ version: '0.1.1', db: readOnly });
    const response = await app.inject({ method: 'GET', url: '/healthz' });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ status: 'error', version: '0.1.1', database: 'error' });
    await app.close();
    readOnly.close();
  });
});

describe('the log', () => {
  it('leaves out health checks and query strings', async () => {
    const webRoot = join(dir, 'web');
    mkdirSync(webRoot);
    writeFileSync(join(webRoot, 'index.html'), '<!doctype html><title>GGTV</title>');
    const lines: string[] = [];
    const stream = { write: (line: string) => void lines.push(line) };
    const app = await buildApp({ version: '0.1.1', db, webRoot, logger: { stream } });
    expect((await app.inject({ method: 'GET', url: '/healthz?api_key=secret-one' })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/index.html?api_key=secret-two' })).statusCode).toBe(200);
    const missing = await app.inject({ method: 'GET', url: '/missing.js?api_key=secret-three' });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ message: 'Route GET:/missing.js not found', error: 'Not Found', statusCode: 404 });
    await app.close();
    const log = lines.join('');
    expect(log).not.toContain('secret');
    expect(log).not.toContain('/healthz');
    expect(log).toContain('"url":"/index.html"');
    expect(log).toContain('Route GET:/missing.js not found');
  });
});

// END OF TESTS
