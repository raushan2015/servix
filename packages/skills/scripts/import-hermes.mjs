#!/usr/bin/env node
// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Imports the skills of Nous Research's Hermes Agent (MIT) into
 * packages/skills/vendor/hermes-agent, pinned to one commit, keeping the
 * license and a record of where everything came from.
 *
 *   node packages/skills/scripts/import-hermes.mjs [commit]
 *
 * Re-running with a newer commit updates the copy; review the diff before committing.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const REPO = 'https://github.com/NousResearch/hermes-agent.git';
const commit = process.argv[2] ?? 'main';
const dest = resolve(import.meta.dirname, '../vendor/hermes-agent');
const tmp = mkdtempSync(join(tmpdir(), 'hermes-'));

try {
  execFileSync('git', ['clone', '--quiet', '--filter=blob:none', REPO, tmp], { stdio: 'inherit' });
  execFileSync('git', ['-C', tmp, 'checkout', '--quiet', commit], { stdio: 'inherit' });
  const sha = execFileSync('git', ['-C', tmp, 'rev-parse', 'HEAD']).toString().trim();
  const date = execFileSync('git', ['-C', tmp, 'show', '-s', '--format=%cI', 'HEAD']).toString().trim();

  rmSync(dest, { recursive: true, force: true });
  // Bundled (active by default in Hermes) and optional skills, plus skills shipped inside plugins.
  cpSync(join(tmp, 'skills'), join(dest, 'skills'), { recursive: true, filter: (src) => !src.includes('/index-cache') });
  cpSync(join(tmp, 'optional-skills'), join(dest, 'optional-skills'), { recursive: true });
  const meet = join(tmp, 'plugins/google_meet/SKILL.md');
  if (existsSync(meet)) cpSync(meet, join(dest, 'plugins/google_meet/SKILL.md'));
  cpSync(join(tmp, 'LICENSE'), join(dest, 'LICENSE'));
  writeFileSync(
    join(dest, 'SOURCE.md'),
    `# Hermes Agent skills

Imported from ${REPO.replace(/\.git$/, '')} at commit \`${sha}\` (${date}).

Copyright (c) Nous Research and contributors. Licensed under the MIT License (see LICENSE);
individual skills state their own license in SKILL.md (\`license:\` — MIT or Apache-2.0).

Servix changes nothing in these files. When a skill is installed into a workspace, a
\`.servix-skill\` marker is added next to it, and — while the organization has skill scripts
turned off — its scripts are left out and SKILL.md gets a one-line note saying so.
`,
  );
  console.log(`Imported Hermes Agent skills @ ${sha.slice(0, 12)} into ${dest}`);
  console.log(readFileSync(join(dest, 'SOURCE.md'), 'utf8').split('\n')[2]);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
