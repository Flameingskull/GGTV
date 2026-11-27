// ESLint for the whole repository (#11): the recommended JavaScript and TypeScript rules. CI runs it as `npm run lint`.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default [
  { ignores: ['**/dist/**', '**/node_modules/**', 'nimbalyst-local/**', '.claude/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
];
