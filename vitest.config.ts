import { defineConfig } from 'vitest/config';

// Fixed timezone with DST so local-date logic is tested against a real offset, not UTC.
process.env.TZ = 'Europe/Stockholm';

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify('test'),
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
  },
});
