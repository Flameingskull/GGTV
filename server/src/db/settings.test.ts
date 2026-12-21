import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase } from './open.js';
import { SETTINGS, getSetting, listSettings, resetSetting, setSetting, settingProblem } from './settings.js';

let dir: string;
let db: Database.Database;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ggtv-settings-'));
  db = openDatabase(join(dir, 'test.db'), '0.1.5').db;
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('settings', () => {
  it('gives every setting a label, a valid default and a one-line explanation', () => {
    expect(SETTINGS.length).toBeGreaterThan(0);
    expect(new Set(SETTINGS.map((setting) => setting.key)).size).toBe(SETTINGS.length);
    for (const setting of SETTINGS) {
      expect(setting.label.length).toBeGreaterThan(0);
      expect(setting.explanation).toMatch(/^[A-Z][^\n]{9,118}\.$/);
      expect(settingProblem(setting, setting.defaultValue)).toBeNull();
    }
  });

  it('reads every unset setting as its default', () => {
    for (const setting of SETTINGS) {
      expect(getSetting(db, setting.key)).toBe(setting.defaultValue);
    }
    expect(listSettings(db).every((state) => state.isDefault)).toBe(true);
  });

  it('keeps a stored value after the database is opened again, and resets it to the default', () => {
    setSetting(db, 'guideHorizonHours', 24);
    db.close();
    db = openDatabase(join(dir, 'test.db'), '0.1.5').db;
    expect(getSetting(db, 'guideHorizonHours')).toBe(24);
    expect(listSettings(db).find((state) => state.key === 'guideHorizonHours')).toEqual({
      key: 'guideHorizonHours',
      label: 'Guide horizon',
      value: 24,
      defaultValue: 12,
      explanation: 'How many hours ahead the guide shows for each channel.',
      isDefault: false,
      ignoredStoredValue: null,
    });
    resetSetting(db, 'guideHorizonHours');
    expect(getSetting(db, 'guideHorizonHours')).toBe(12);
    expect(db.prepare('SELECT COUNT(*) AS n FROM settings').get()).toEqual({ n: 0 });
  });

  it('refuses a setting that does not exist', () => {
    expect(() => getSetting(db, 'colour')).toThrow('There is no setting called colour.');
    expect(() => setSetting(db, 'colour', 'red')).toThrow('There is no setting called colour.');
    expect(() => resetSetting(db, 'colour')).toThrow('There is no setting called colour.');
  });

  it('refuses a bad value with a reason and keeps the stored one', () => {
    setSetting(db, 'playedThresholdPercent', 80);
    expect(() => setSetting(db, 'playedThresholdPercent', 101)).toThrow('Played threshold must be at most 100.');
    expect(() => setSetting(db, 'playedThresholdPercent', 49)).toThrow('Played threshold must be at least 50.');
    expect(() => setSetting(db, 'playedThresholdPercent', 85.5)).toThrow('Played threshold must be a whole number.');
    expect(() => setSetting(db, 'playedThresholdPercent', 'high')).toThrow('Played threshold must be a whole number.');
    expect(getSetting(db, 'playedThresholdPercent')).toBe(80);
    const flag = { key: 'namePrefixes', label: 'Name prefixes', defaultValue: false, explanation: 'Off.' };
    expect(settingProblem(flag, 1)).toBe('Name prefixes must be on or off.');
    expect(settingProblem(flag, true)).toBeNull();
  });

  it('reads a stored value that no longer fits its rules as the default', () => {
    const insert = db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)');
    insert.run('guideHorizonHours', '"soon"', '2026-12-17T18:00:00.000Z');
    expect(getSetting(db, 'guideHorizonHours')).toBe(12);
    db.prepare('UPDATE settings SET value = ? WHERE key = ?').run('not json', 'guideHorizonHours');
    expect(getSetting(db, 'guideHorizonHours')).toBe(12);
  });

  it('shows a stored value that no longer fits its rules beside the default it reads as', () => {
    const insert = db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)');
    insert.run('guideHorizonHours', '200', '2026-12-21T09:00:00.000Z');
    insert.run('playedThresholdPercent', 'not json', '2026-12-21T09:00:00.000Z');
    setSetting(db, 'activityLogRetentionDays', 30);
    const states = listSettings(db);
    expect(states.find((state) => state.key === 'guideHorizonHours')).toMatchObject({
      value: 12,
      isDefault: true,
      ignoredStoredValue: '200',
    });
    expect(states.find((state) => state.key === 'playedThresholdPercent')).toMatchObject({
      value: 90,
      isDefault: true,
      ignoredStoredValue: 'not json',
    });
    expect(states.find((state) => state.key === 'activityLogRetentionDays')).toMatchObject({
      value: 30,
      isDefault: false,
      ignoredStoredValue: null,
    });
    expect(db.prepare('SELECT value FROM settings WHERE key = ?').get('guideHorizonHours')).toEqual({ value: '200' });
    resetSetting(db, 'guideHorizonHours');
    expect(listSettings(db).find((state) => state.key === 'guideHorizonHours')?.ignoredStoredValue).toBeNull();
  });

  // The key and kind of every setting GGTV has shipped (#141). Each key is stored in every install's database, so a
  // renamed key would drop each person's choice back to its default. Add a new setting at the end of SETTINGS, then
  // add its row here: this test's failure shows the row to add. Never change or remove a row.
  it('keeps every shipped setting key and its kind', () => {
    expect(SETTINGS.map((setting) => [setting.key, typeof setting.defaultValue])).toEqual([
      ['playedThresholdPercent', 'number'],
      ['guideHorizonHours', 'number'],
      ['activityLogRetentionDays', 'number'],
    ]);
  });

  // END OF TESTS
});
