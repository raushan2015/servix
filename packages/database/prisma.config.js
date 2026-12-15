// Author: RAUSHAN KUMAR CHAUDHARY
import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';
// Monorepo: the single .env lives at the repository root.
config({ path: '../../.env', quiet: true });
export default defineConfig({
    schema: 'prisma/schema.prisma',
    migrations: {
        path: 'prisma/migrations',
        seed: 'tsx prisma/seed.ts',
    },
    // `prisma generate` needs no database; migrate/seed fail clearly if this is unset.
    datasource: {
        url: process.env.DATABASE_URL ?? '',
    },
});
