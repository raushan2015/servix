// Author: RAUSHAN KUMAR CHAUDHARY
import { cpSync, createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { pack } from 'tar-stream';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assembleSource, checkSource, extractTarGz, installSource, removeSourceUpdate, skillCatalog, skillEntry, skillSources, sourceCommit } from '../src/index.js';

const vendor = new URL('../vendor/', import.meta.url).pathname;
const work = mkdtempSync(join(tmpdir(), 'skills-update-'));
const from = { repo: 'tt-a1i/archify', commit: 'a'.repeat(40), date: '2026-11-01T00:00:00Z' };

/** A checkout of the Archify repository as GitHub hands it out: the skill's folder, its license, and things a skill does not carry. */
function checkout(name: string, change: (skill: string) => void = () => undefined) {
  const repo = join(work, name);
  cpSync(join(vendor, 'archify/skills/creative/archify'), join(repo, 'archify'), { recursive: true });
  cpSync(join(vendor, 'archify/LICENSE'), join(repo, 'LICENSE'));
  mkdirSync(join(repo, 'archify/test'), { recursive: true });
  writeFileSync(join(repo, 'archify/test/a.test.mjs'), '// a test of the project');
  writeFileSync(join(repo, 'archify/package-lock.json'), '{}');
  change(join(repo, 'archify'));
  return repo;
}

describe('updating a source of the library', () => {
  beforeAll(() => {
    process.env.SERVIX_SKILLS_DIR = join(work, 'updates');
  });
  afterAll(() => {
    removeSourceUpdate('archify');
    delete process.env.SERVIX_SKILLS_DIR;
    rmSync(work, { recursive: true, force: true });
  });

  it('takes the skill out of a checkout, checks it and uses it from then on', { timeout: 30_000 }, () => {
    expect(sourceCommit('archify')).toMatchObject({ commit: 'bb990b17b886e83d633e273221615eb259a92c78', updated: false });
    const built = join(work, 'built');
    assembleSource('archify', checkout('repo', (skill) => writeFileSync(join(skill, 'references/new-in-this-version.md'), '# new')), built, from);
    expect(checkSource('archify', built)).toEqual({ skills: 1, broken: [] });
    installSource('archify', built);

    expect(sourceCommit('archify')).toEqual({ commit: from.commit, date: from.date, updated: true });
    const e = skillEntry('archify/archify')!;
    expect(e.files).toContain('references/new-in-this-version.md');
    // What a published skill does not carry stays behind.
    expect(e.files.some((f) => f.startsWith('test/') || f === 'package-lock.json')).toBe(false);
    expect(skillSources().find((s) => s.id === 'archify')!.about).toContain(`at commit \`${from.commit}\``);
    expect(skillCatalog()).toHaveLength(209);

    removeSourceUpdate('archify');
    expect(sourceCommit('archify').updated).toBe(false);
    expect(skillEntry('archify/archify')!.files).not.toContain('references/new-in-this-version.md');
  });

  it('refuses a download that is not a library, and leaves the skills in use alone', () => {
    const empty = join(work, 'empty');
    assembleSource('archify', checkout('no-skill', (skill) => rmSync(join(skill, 'SKILL.md'))), empty, from);
    expect(() => checkSource('archify', empty)).toThrow(/no skill was found/);

    const linked = join(work, 'linked');
    assembleSource('archify', checkout('with-link', (skill) => symlinkSync('/etc/passwd', join(skill, 'references/passwd'))), linked, from);
    // A link is not copied at all: it could point out of the library.
    expect(checkSource('archify', linked).skills).toBe(1);
    expect(sourceCommit('archify').updated).toBe(false);
  });

  it('leaves out a skill whose SKILL.md cannot be read instead of failing the whole library', { timeout: 30_000 }, () => {
    // A checkout with most of the real skills (an update that lost most of them is refused) and one unreadable file.
    const repo = join(work, 'hermes');
    cpSync(join(vendor, 'hermes-agent/skills'), join(repo, 'skills'), { recursive: true });
    cpSync(join(vendor, 'hermes-agent/optional-skills'), join(repo, 'optional-skills'), { recursive: true });
    cpSync(join(vendor, 'hermes-agent/LICENSE'), join(repo, 'LICENSE'));
    mkdirSync(join(repo, 'skills/creative/broken'), { recursive: true });
    writeFileSync(join(repo, 'skills/creative/broken/SKILL.md'), '---\nname: [unclosed\n---\n# Broken\n');
    const built = join(work, 'bad-yaml');
    assembleSource('hermes-agent', join(work, 'hermes'), built, { ...from, repo: 'NousResearch/hermes-agent' });
    expect(checkSource('hermes-agent', built).broken).toEqual(['skills/creative/broken']);
  });
});

async function buildTarGz(archivePath: string, entries: Array<{ name: string; type?: 'directory' | 'file' | 'symlink'; body?: string; linkname?: string; mode?: number }>) {
  const p = pack();
  const done = pipeline(p, createGzip(), createWriteStream(archivePath));
  for (const e of entries) {
    if (e.type === 'directory') p.entry({ name: e.name, type: 'directory', mode: e.mode ?? 0o755 });
    else if (e.type === 'symlink') p.entry({ name: e.name, type: 'symlink', linkname: e.linkname ?? '/etc/passwd' });
    else p.entry({ name: e.name, type: 'file', mode: e.mode ?? 0o644 }, Buffer.from(e.body ?? ''));
  }
  p.finalize();
  await done;
}

describe('extractTarGz', () => {
  it('extracts standard, long PAX UTF-8, and executable entries while skipping symlinks', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'skills-tar-'));
    try {
      const archive = join(dir, 'repo.tar.gz');
      const tree = join(dir, 'tree');
      const longPath = `archify-main/archify/references/${'very-long-segment-'.repeat(6)}résumé-guide.md`;
      await buildTarGz(archive, [
        { name: 'archify-main/', type: 'directory' },
        { name: 'archify-main/LICENSE', body: readFileSync(join(vendor, 'archify/LICENSE'), 'utf8') },
        { name: 'archify-main/archify/SKILL.md', body: readFileSync(join(vendor, 'archify/skills/creative/archify/SKILL.md'), 'utf8') },
        { name: 'archify-main/archify/scripts/run.sh', body: '#!/bin/sh\necho ok\n', mode: 0o755 },
        { name: 'archify-main/archify/bad-link', type: 'symlink', linkname: '/etc/shadow' },
        { name: longPath, body: '# Deep PAX file\n' },
      ]);

      await extractTarGz(archive, tree);

      expect(readFileSync(join(tree, longPath), 'utf8')).toBe('# Deep PAX file\n');
      expect((statSync(join(tree, 'archify-main/archify/scripts/run.sh')).mode & 0o111) !== 0).toBe(true);
      expect(existsSync(join(tree, 'archify-main/archify/bad-link'))).toBe(false);

      const built = join(dir, 'built');
      assembleSource('archify', join(tree, 'archify-main'), built, from);
      expect(checkSource('archify', built)).toEqual({ skills: 1, broken: [] });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('rejects archives containing path traversal entries', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'skills-tar-bad-'));
    try {
      const archive = join(dir, 'evil.tar.gz');
      await buildTarGz(archive, [{ name: 'pkg/../../escape.txt', body: 'nope' }]);
      await expect(extractTarGz(archive, join(dir, 'tree'))).rejects.toThrow(/Unsafe path/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
