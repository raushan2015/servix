#!/usr/bin/env node
// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Can the built services load everything they import, with only what a server gets installed?
 *
 *   node scripts/check-bundle-imports.mjs apps/host-agent/dist apps/api/dist apps/worker/dist
 *
 * build-release.sh runs it after the development dependencies are removed. Every package a built
 * file imports must then still be there, and every relative import must point at a file. A value
 * imported from a package that is only a devDependency compiles, passes every test and runs in
 * development — and stops the service on a real server (v1.0.272: the host agent and
 * '@servix/types'). A failure here fails the bundle, so that release is never offered.
 * Arguments are folders (their .js files) or single files.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { builtinModules, findPackageJSON } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const files = (p) =>
  statSync(p).isDirectory()
    ? readdirSync(p, { withFileTypes: true }).flatMap((e) =>
        e.name === 'node_modules' ? [] : e.isDirectory() ? files(join(p, e.name)) : /\.(js|mjs|cjs)$/.test(e.name) ? [join(p, e.name)] : [],
      )
    : [p];

/** Every module a file names: import … from '', import '', export … from '', import(''), require(''). */
// Statements only at the start of a line (the word "import" also turns up inside texts), calls anywhere.
const IMPORTS = /^[ \t]*(?:import|export)\s[^'"`;]*?\bfrom\s*['"]([^'"\n]+)['"]|^[ \t]*import\s*['"]([^'"\n]+)['"]|\b(?:import|require)\(\s*['"]([^'"\n]+)['"]\s*\)/gm;
const packageOf = (spec) => spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/');

const targets = process.argv.slice(2);
if (!targets.length) {
  console.error('usage: check-bundle-imports.mjs <folder or file>…');
  process.exit(2);
}
const missing = [];
let checked = 0;
for (const target of targets) {
  if (!existsSync(target)) {
    missing.push(`${target}: not built`);
    continue;
  }
  for (const file of files(resolve(target))) {
    checked++;
    for (const m of readFileSync(file, 'utf8').matchAll(IMPORTS)) {
      const spec = m[1] ?? m[2] ?? m[3];
      if (spec.startsWith('node:') || builtinModules.includes(packageOf(spec))) continue;
      if (spec.startsWith('.') || spec.startsWith('/')) {
        const path = resolve(dirname(file), spec);
        if (!existsSync(path) && !existsSync(`${path}.js`) && !existsSync(join(path, 'index.js'))) missing.push(`${file}: ${spec} (no such file)`);
        continue;
      }
      let found;
      try {
        found = findPackageJSON(packageOf(spec), pathToFileURL(file));
      } catch {
        found = undefined;
      }
      if (!found) missing.push(`${file}: ${packageOf(spec)} is not installed`);
    }
  }
}
if (missing.length) {
  console.error(`These imports cannot be loaded from what is installed (${missing.length}):`);
  for (const line of [...new Set(missing)]) console.error(`  ${line}`);
  console.error('A package a service imports a value from belongs under "dependencies" in that service’s package.json.');
  process.exit(1);
}
console.log(`${checked} built files: every import can be loaded.`);
