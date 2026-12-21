import type Database from 'better-sqlite3';

export type SettingValue = string | number | boolean;

// One setting: its default and the one line the GUI shows beside it (#17; GUI principle "no hidden settings").
export interface SettingDefinition {
  key: string;
  label: string;
  defaultValue: SettingValue;
  explanation: string;
  /** Numbers only: the smallest and largest whole number allowed. */
  min?: number;
  max?: number;
}

// Every setting GGTV has. The key is stored in the database, so never rename one once it has shipped.
export const SETTINGS: readonly SettingDefinition[] = [
  {
    key: 'playedThresholdPercent',
    label: 'Played threshold',
    defaultValue: 90,
    explanation: 'An episode counts as watched once this much of it, in percent, has played.',
    min: 50,
    max: 100,
  },
  {
    key: 'guideHorizonHours',
    label: 'Guide horizon',
    defaultValue: 12,
    explanation: 'How many hours ahead the guide shows for each channel.',
    min: 1,
    max: 72,
  },
  {
    key: 'activityLogRetentionDays',
    label: 'Activity log retention',
    defaultValue: 90,
    explanation: 'How many days the activity log keeps an entry before removing it.',
    min: 1,
    max: 3650,
  },
];

export interface SettingState {
  key: string;
  label: string;
  value: SettingValue;
  defaultValue: SettingValue;
  explanation: string;
  isDefault: boolean;
  /** The stored text when it no longer fits the setting's rules, so the default is used instead; else null (#141). */
  ignoredStoredValue: string | null;
}

function definitionOf(key: string): SettingDefinition {
  const definition = SETTINGS.find((setting) => setting.key === key);
  if (definition === undefined) {
    throw new Error(`There is no setting called ${key}.`);
  }
  return definition;
}

// Why a value can't be stored for this setting, in a sentence, or null when it can.
export function settingProblem(definition: SettingDefinition, value: unknown): string | null {
  const kind = typeof definition.defaultValue;
  if (typeof value !== kind || (typeof value === 'number' && !Number.isInteger(value))) {
    const words = kind === 'number' ? 'a whole number' : kind === 'boolean' ? 'on or off' : 'text';
    return `${definition.label} must be ${words}.`;
  }
  if (typeof value === 'number' && definition.min !== undefined && value < definition.min) {
    return `${definition.label} must be at least ${definition.min}.`;
  }
  if (typeof value === 'number' && definition.max !== undefined && value > definition.max) {
    return `${definition.label} must be at most ${definition.max}.`;
  }
  return null;
}

// Reads a setting. An unset one, or a stored value that no longer fits its rules, reads as its default.
export function getSetting(db: Database.Database, key: string): SettingValue {
  const definition = definitionOf(key);
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  if (row === undefined) {
    return definition.defaultValue;
  }
  let stored: unknown;
  try {
    stored = JSON.parse(row.value);
  } catch {
    return definition.defaultValue;
  }
  return settingProblem(definition, stored) === null ? (stored as SettingValue) : definition.defaultValue;
}

// Stores a setting, or throws the reason in a sentence and leaves the stored value as it was.
export function setSetting(db: Database.Database, key: string, value: SettingValue): void {
  const definition = definitionOf(key);
  const problem = settingProblem(definition, value);
  if (problem !== null) {
    throw new Error(problem);
  }
  db.prepare(
    'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ' +
      'ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
  ).run(key, JSON.stringify(value), new Date().toISOString());
}

// Puts a setting back to its default by removing the stored value.
export function resetSetting(db: Database.Database, key: string): void {
  definitionOf(key);
  db.prepare('DELETE FROM settings WHERE key = ?').run(key);
}

// The stored text of a setting whose stored value no longer fits its rules or isn't JSON, else null (#141).
function ignoredStoredText(db: Database.Database, definition: SettingDefinition): string | null {
  const { key } = definition;
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  if (row === undefined) {
    return null;
  }
  try {
    return settingProblem(definition, JSON.parse(row.value)) === null ? null : row.value;
  } catch {
    return row.value;
  }
}

// Every setting with its label, value, default and explanation, in the order of SETTINGS. A stored value that no
// longer fits its rules reads as the default, and its stored text is given in ignoredStoredValue so it can be shown.
export function listSettings(db: Database.Database): SettingState[] {
  return SETTINGS.map((definition) => {
    const value = getSetting(db, definition.key);
    return {
      key: definition.key,
      label: definition.label,
      value,
      defaultValue: definition.defaultValue,
      explanation: definition.explanation,
      isDefault: value === definition.defaultValue,
      ignoredStoredValue: ignoredStoredText(db, definition),
    };
  });
}
