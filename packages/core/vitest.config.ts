import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The random-conversation checks run 300 seeds each. They take a second or two alone and longer when other packages are testing at the same time.
  test: { environment: 'node', include: ['src/**/*.test.ts'], testTimeout: 30_000 },
});
