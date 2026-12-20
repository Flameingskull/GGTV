import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Migration } from './migrate.js';
import { MIGRATIONS } from './migrations.js';

// The fingerprint of every migration GGTV has shipped, by version (#76). An install never runs a migration twice, so
// an edited one would leave old and new installs with different schemas. Change the schema with a new migration at
// the end of MIGRATIONS, then add its fingerprint here: this test's failure shows the value to add.
const SHIPPED: Record<number, string> = {
  1: 'a14c23c26d9dedeaecdedb0081699b5e1e9494d1caae7b9b096a271ae72afa0e',
  2: 'd926472fde2357cfdb36c0d42b6d8b303422d34bd2d0b106eb1e18f6934e18c2',
  3: 'd353d04694dadad71dcf3faeceaa171c7ca399499949af8792b925a712449bd6',
  4: '90a70df77e97e31b8c2bcdedcc71da903c4a2090420ff4d616bedb634751dbe9',
  5: '0553a17f93cb3712b524e92df95d11b45a5c292a7c32a9d66cbd8626cadbd825',
};

function fingerprint(migration: Migration): string {
  return createHash('sha256').update(`${migration.version}\n${migration.name}\n${migration.sql}`).digest('hex');
}

describe('MIGRATIONS', () => {
  it('keeps every shipped migration exactly as it was released', () => {
    const actual = Object.fromEntries(MIGRATIONS.map((migration) => [migration.version, fingerprint(migration)]));
    expect(actual).toEqual(SHIPPED);
  });
});
