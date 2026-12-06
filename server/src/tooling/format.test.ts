import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';
import { describe, expect, it } from 'vitest';

// The repository's formatter settings (#79), applied the way `npm run format:check` applies them to every file.
const THIS_FILE = fileURLToPath(import.meta.url);

async function isFormatted(source: string): Promise<boolean> {
  const options = await prettier.resolveConfig(THIS_FILE);
  return prettier.check(source, { ...options, filepath: 'sample.ts' });
}

const HOUSE_STYLE = [
  'export function total(values: number[]): number {',
  "  const label = 'total';",
  '  let sum = 0;',
  '  for (const value of values) {',
  '    sum += value;',
  '  }',
  '  return label.length > 0 ? sum : 0;',
  '}',
  '',
].join('\n');

describe('the formatter settings', () => {
  it('reads the root .prettierrc: 120 columns, single quotes, trailing commas', async () => {
    const options = await prettier.resolveConfig(THIS_FILE);
    expect(options).toMatchObject({ printWidth: 120, singleQuote: true, trailingComma: 'all' });
  });

  it('accepts code written in the house style', async () => {
    expect(await isFormatted(HOUSE_STYLE)).toBe(true);
  });

  it('rejects a block indented by 3 spaces', async () => {
    const shifted = HOUSE_STYLE.replace('    sum += value;\n  }', '     sum += value;\n   }');
    expect(shifted).not.toBe(HOUSE_STYLE);
    expect(await isFormatted(shifted)).toBe(false);
  });

  it('rejects double quotes', async () => {
    expect(await isFormatted(HOUSE_STYLE.replace("'total'", '"total"'))).toBe(false);
  });

  // END OF TESTS
});
