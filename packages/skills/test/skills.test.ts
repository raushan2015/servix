// Author: RAUSHAN KUMAR CHAUDHARY
import { extract } from 'tar-stream';
import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { skillCatalog, skillEntry, skillsPromptList, skillsTar } from '../src/index.js';

async function entries(tar: Buffer) {
  const x = extract();
  const out = new Map<string, string>();
  x.on('entry', (h, stream, next) => {
    let body = '';
    stream.on('data', (c: Buffer) => (body += c.toString('utf8')));
    stream.on('end', () => {
      if (h.type === 'file') out.set(h.name, body);
      next();
    });
  });
  const done = new Promise((r) => x.on('finish', r));
  Readable.from(tar).pipe(x);
  await done;
  return out;
}

describe('skills catalog', () => {
  it('indexes every imported skill with its license', () => {
    const all = skillCatalog();
    // 208 from Hermes Agent and Archify whole from its own project, in place of Hermes's pointer to it.
    expect(all.length).toBe(209);
    expect(new Set(all.map((s) => s.key)).size).toBe(209);
    expect(new Set(all.map((s) => s.name)).size).toBe(209);
    expect(skillEntry('archify/archify')).toMatchObject({ source: 'archify', category: 'creative', license: 'MIT', author: 'tt-a1i', version: '3.0', linux: true, hermesSpecific: false });
    expect(skillEntry('archify/archify')!.scriptFiles).toContain('bin/archify.mjs');
    // Whoever turned the pointer on keeps the skill: the old key finds the full copy.
    expect(skillEntry('hermes/archify')?.key).toBe('archify/archify');
    expect(all.every((s) => ['MIT', 'Apache-2.0'].includes(s.license))).toBe(true);
    expect(skillEntry('hermes/test-driven-development')).toMatchObject({ tier: 'bundled', category: 'software-development', linux: true });
    expect(all.filter((s) => !s.linux).map((s) => s.platforms)).toEqual(expect.arrayContaining([['macos']]));
  });
});

describe('skills bundle', () => {
  const withScripts = skillCatalog().find((s) => s.scriptFiles.length && s.linux)!;

  it('writes each skill to .agents/skills and .claude/skills with a marker', async () => {
    const { tar, installed } = await skillsTar(['hermes/test-driven-development'], { allowScripts: true });
    const files = await entries(tar);
    expect(installed).toEqual(['test-driven-development']);
    for (const folder of ['.agents/skills', '.claude/skills']) {
      expect(files.get(`${folder}/test-driven-development/SKILL.md`)).toContain('RED');
      expect(JSON.parse(files.get(`${folder}/test-driven-development/.servix-skill`)!)).toMatchObject({ key: 'hermes/test-driven-development', license: 'MIT' });
    }
  });

  it('leaves scripts out while the organization has them off, and says so in SKILL.md', async () => {
    const off = await entries((await skillsTar([withScripts.key], { allowScripts: false })).tar);
    const on = await entries((await skillsTar([withScripts.key], { allowScripts: true })).tar);
    const script = `.agents/skills/${withScripts.name}/${withScripts.scriptFiles[0]}`;
    expect(off.has(script)).toBe(false);
    expect(on.has(script)).toBe(true);
    expect(off.get(`.agents/skills/${withScripts.name}/SKILL.md`)).toMatch(/scripts are turned off/);
    // The frontmatter stays first, so every CLI still parses the skill.
    expect(off.get(`.agents/skills/${withScripts.name}/SKILL.md`)).toMatch(/^---\n/);
  });

  it('skips unknown and macOS-only skills, and lists the rest for the run prompt', async () => {
    const mac = skillCatalog().find((s) => !s.linux)!;
    const { installed } = await skillsTar(['hermes/nope', mac.key, 'hermes/systematic-debugging'], { allowScripts: false });
    expect(installed).toEqual(['systematic-debugging']);
    expect(skillsPromptList(['hermes/systematic-debugging', mac.key])).toBe(
      `- systematic-debugging: ${skillEntry('hermes/systematic-debugging')!.description} (.agents/skills/systematic-debugging/SKILL.md)`,
    );
  });
});
