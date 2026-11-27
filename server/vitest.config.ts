import { defineConfig } from 'vitest/config';

// Server tests sit beside the code they drive, as <name>.test.ts (#11).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
