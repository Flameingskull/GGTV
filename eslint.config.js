// ESLint for the whole repository (#11): the recommended JavaScript and TypeScript rules. CI runs it as `npm run lint`.
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default [
  { ignores: ['**/dist/**', '**/node_modules/**', 'nimbalyst-local/**', '.claude/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // No `!` non-null assertions anywhere (#73): AGENTS.md forbids them, and this enforces it.
  { rules: { '@typescript-eslint/no-non-null-assertion': 'error' } },
  // The GUI's hooks (#73): React's recommended hook rules, with a missing effect dependency an error, not a warning.
  { files: ['web/src/**/*.{ts,tsx}'], ...reactHooks.configs.flat.recommended },
  { files: ['web/src/**/*.{ts,tsx}'], rules: { 'react-hooks/exhaustive-deps': 'error' } },
];
