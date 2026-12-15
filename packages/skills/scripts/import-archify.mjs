#!/usr/bin/env node
// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Imports the Archify skill (tt-a1i/archify, MIT) into packages/skills/vendor/archify,
 * pinned to one commit: the skill as the project itself releases it (archify.zip in the
 * repository — the clean copy without its tests), with the license and a record of
 * where it came from.
 *
 *   node packages/skills/scripts/import-archify.mjs [commit]
 *
 * Needs git and unzip. Re-running with a newer commit updates the copy; review the diff before committing.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const REPO = 'https://github.com/tt-a1i/archify.git';
const commit = process.argv[2] ?? 'main';
const dest = resolve(import.meta.dirname, '../vendor/archify');
const tmp = mkdtempSync(join(tmpdir(), 'archify-'));

try {
  execFileSync('git', ['clone', '--quiet', '--filter=blob:none', REPO, join(tmp, 'repo')], { stdio: 'inherit' });
  execFileSync('git', ['-C', join(tmp, 'repo'), 'checkout', '--quiet', commit], { stdio: 'inherit' });
  const sha = execFileSync('git', ['-C', join(tmp, 'repo'), 'rev-parse', 'HEAD']).toString().trim();
  const date = execFileSync('git', ['-C', join(tmp, 'repo'), 'show', '-s', '--format=%cI', 'HEAD']).toString().trim();
  mkdirSync(join(tmp, 'zip'));
  execFileSync('unzip', ['-q', join(tmp, 'repo', 'archify.zip'), '-d', join(tmp, 'zip')], { stdio: 'inherit' });

  rmSync(dest, { recursive: true, force: true });
  // skills/<category>/<name>, as the catalog reads every source.
  cpSync(join(tmp, 'zip', 'archify'), join(dest, 'skills/creative/archify'), { recursive: true });
  cpSync(join(tmp, 'repo', 'LICENSE'), join(dest, 'LICENSE'));
  writeFileSync(
    join(dest, 'SOURCE.md'),
    `# Archify

Imported from ${REPO.replace(/\.git$/, '')} at commit \`${sha}\` (${date}): the contents of its
\`archify.zip\`, the skill as the project releases it.

Copyright (c) tt-a1i (Archify) and Cocoon AI. Licensed under the MIT License (see LICENSE);
what it bundles from others is listed in the skill's THIRD_PARTY_NOTICES.md.

Servix changes nothing in these files. The skill is a set of Node.js programs (Node 18 or
newer), so it works only while the organization has skill scripts turned on. Its check for a
newer release is turned off in Servix runtimes (ARCHIFY_UPDATE_CHECK_DISABLED=1): this copy is
updated by importing a newer commit here.
`,
  );
  console.log(`Imported Archify @ ${sha.slice(0, 12)} into ${dest}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
