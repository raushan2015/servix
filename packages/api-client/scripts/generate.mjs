// Author: RAUSHAN KUMAR CHAUDHARY
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import openapiTS, { astToString } from 'openapi-typescript';

const root = dirname(fileURLToPath(import.meta.url));
const inputPath = resolve(root, '../../../apps/api/openapi/openapi.json');
const outputPath = resolve(root, '../src/schema.d.ts');

const spec = JSON.parse(readFileSync(inputPath, 'utf8'));

const ast = await openapiTS(spec);
const header = '// Generated from apps/api/openapi/openapi.json by `pnpm --filter @servix/api-client generate`.\n// Do not edit by hand.\n\n';
writeFileSync(outputPath, header + astToString(ast), 'utf8');
