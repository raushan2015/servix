// Author: RAUSHAN KUMAR CHAUDHARY
import { defineConfig } from 'vitest/config';
export default defineConfig({
    test: {
        // The library as it ships: never the newer copies a server keeps beside its data (catalog.ts skillUpdatesDir).
        env: { SERVIX_SKILLS_DIR: '/nonexistent/servix-skills' },
    },
});
