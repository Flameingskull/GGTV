import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Builds the GUI into web/dist, which the server serves (#11). Tests sit beside the code as <name>.test.ts(x).
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
