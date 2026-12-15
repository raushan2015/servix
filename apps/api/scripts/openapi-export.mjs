#!/usr/bin/env node
// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * The API's OpenAPI document as a file, apps/api/openapi/openapi.json: what the phone apps generate their API
 * client from. The same document /api/docs serves, built without starting the API (no database, no Redis):
 * Nest's preview mode reads the controllers and creates nothing.
 *
 *   pnpm --filter @servix/api docs:openapi    write the file (after changing a route, its input or its response)
 *
 * The file follows the code, not a release: its version is the API's (v1). api-docs.e2e.ts fails when the file
 * is not what the API serves. Needs the workspace packages built, as the typecheck does.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const API = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(API, 'openapi', 'openapi.json');
// The tests' build directory: dist/ is what the dev containers run from.
const BUILD = join(API, 'dist-test');

execFileSync('pnpm', ['exec', 'tsc', '-p', 'tsconfig.build.json', '--outDir', BUILD], { cwd: API, stdio: 'inherit' });

await import('reflect-metadata');
const { NestFactory } = await import('@nestjs/core');
const { AppModule } = await import(pathToFileURL(join(BUILD, 'app.module.js')).href);
const { buildApiDocument } = await import(pathToFileURL(join(BUILD, 'core/http/openapi-document.js')).href);

const app = await NestFactory.create(AppModule, { preview: true, logger: false, abortOnError: false });
app.setGlobalPrefix('api/v1'); // as main.ts
const document = buildApiDocument(app);
document.info.version = 'v1';
writeFileSync(OUT, `${JSON.stringify(document, null, 2)}\n`);
await app.close();
console.log(`${OUT}: ${Object.keys(document.paths).length} paths`);
process.exit(0);
