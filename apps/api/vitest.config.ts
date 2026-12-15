// Author: RAUSHAN KUMAR CHAUDHARY
import { defineConfig } from 'vitest/config';

/**
 * Black-box integration tests: global setup creates a fresh test database,
 * migrates it and starts the compiled API; tests talk HTTP to it.
 */
export default defineConfig({
  test: {
    include: ['test/**/*.e2e.ts'],
    env: { SERVIX_SKILLS_DIR: '/nonexistent/servix-skills' },
    globalSetup: ['test/setup/global.ts'],
    testTimeout: 20_000,
    hookTimeout: 90_000,
    fileParallelism: false,
  },
});
