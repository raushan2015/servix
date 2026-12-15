// Author: RAUSHAN KUMAR CHAUDHARY
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/unit/**/*.spec.ts'],
    testTimeout: 10_000,
  },
});
