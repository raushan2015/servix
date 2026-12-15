// Author: RAUSHAN KUMAR CHAUDHARY
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pack } from 'tar-stream';
import { skillCatalog, skillDir, skillEntry, type SkillEntry } from './catalog.js';

/** Folders every supported CLI discovers skills in: .agents/skills (Codex, Gemini CLI), .claude/skills (Claude Code, Copilot CLI). */
export const SKILL_FOLDERS = ['.agents/skills', '.claude/skills'] as const;
export const SKILL_MARKER = '.servix-skill';

export interface BundleOptions {
  /** Organization allows skill scripts; otherwise scripts are left out and SKILL.md says so. */
  allowScripts: boolean;
}

/** SKILL.md with Servix's notes after the frontmatter (scripts off / Hermes-only tools). */
export function annotate(md: string, e: SkillEntry, o: BundleOptions): string {
  const notes: string[] = [];
  if (!o.allowScripts && e.scriptFiles.length) notes.push('> **Servix:** this skill’s scripts are turned off in your organization (Knowledge › Skills). Follow the instructions without them, or report that you need them.');
  if (e.hermesSpecific) notes.push('> **Servix:** written for Hermes Agent. Where it names Hermes-only tools (send_message, delegate_task, skill_manage, …), use your own tools or the Servix task tools instead, or skip that step.');
  if (!notes.length) return md;
  const m = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/.exec(md);
  const head = m ? m[0] : '';
  return `${head}\n${notes.join('\n>\n')}\n\n${md.slice(head.length)}`;
}

/**
 * A tar archive that places the chosen skills into a workspace, once per
 * skill folder, each with a marker file so Servix can later remove what it
 * installed without touching skills the team added themselves.
 */
export async function skillsTar(keys: string[], o: BundleOptions): Promise<{ tar: Buffer; installed: string[] }> {
  const p = pack();
  const chunks: Buffer[] = [];
  p.on('data', (c: unknown) => chunks.push(c as Buffer));
  const ended = new Promise<void>((resolve, reject) => {
    p.on('end', resolve);
    p.on('error', reject);
  });
  const installed: string[] = [];
  const dirs = new Set<string>();
  const dir = (path: string) => {
    const parts = path.split('/');
    for (let i = 1; i < parts.length; i++) {
      const d = parts.slice(0, i).join('/');
      if (!dirs.has(d)) {
        dirs.add(d);
        p.entry({ name: `${d}/`, type: 'directory', mode: 0o755 });
      }
    }
  };
  const file = (path: string, data: Buffer, mode = 0o644) => {
    dir(path);
    p.entry({ name: path, size: data.length, mode }, data);
  };

  for (const key of keys) {
    const e = skillEntry(key);
    const src = skillDir(key);
    if (!e || !src || !e.linux) continue;
    installed.push(e.name);
    const marker = Buffer.from(JSON.stringify({ key: e.key, source: e.source, version: e.version, license: e.license, scripts: o.allowScripts }, null, 2) + '\n');
    for (const folder of SKILL_FOLDERS) {
      const base = `${folder}/${e.name}`;
      file(`${base}/${SKILL_MARKER}`, marker);
      for (const f of e.files) {
        if (!o.allowScripts && e.scriptFiles.includes(f)) continue;
        const abs = join(src, f);
        const data = f === 'SKILL.md' ? Buffer.from(annotate(readFileSync(abs, 'utf8'), e, o)) : readFileSync(abs);
        file(`${base}/${f}`, data, statSync(abs).mode & 0o111 ? 0o755 : 0o644);
      }
    }
  }
  p.finalize();
  await ended;
  return { tar: Buffer.concat(chunks), installed };
}

/** One line per skill for the run prompt: every CLI learns what is available, and loads a skill's SKILL.md only when it needs it. */
export function skillsPromptList(keys: string[]): string {
  return keys
    .map((k) => skillEntry(k))
    .filter((e): e is SkillEntry => !!e && e.linux)
    .map((e) => `- ${e.name}: ${e.description} (.agents/skills/${e.name}/SKILL.md)`)
    .join('\n');
}

const usable = () => skillCatalog().filter((e) => e.linux);

/**
 * The whole library in a few lines for a prompt: the names of every usable
 * skill under its category. Names say what a skill is for; the description
 * and the instructions are read only when one is needed (searchSkills,
 * skillText), so 200 skills cost a run about a thousand tokens, not ten.
 */
export function skillsIndex(): string {
  const by = new Map<string, string[]>();
  for (const e of usable()) by.set(e.category, [...(by.get(e.category) ?? []), e.name]);
  return [...by].map(([category, names]) => `- ${category}: ${names.join(', ')}`).join('\n');
}

/** A usable skill by its name as the index shows it (or its key); case and a leading source ("hermes/", "archify/") do not matter. */
export function findSkill(name: string): SkillEntry | undefined {
  const n = name.trim().toLowerCase().replace(/\/skill\.md$/, '').split('/').pop() ?? '';
  return usable().find((e) => e.name.toLowerCase() === n);
}

/** Usable skills whose name, description, tags or category contain every word of the search; a category alone lists it. */
export function searchSkills(o: { search?: string; category?: string }): SkillEntry[] {
  const words = (o.search ?? '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
  const category = o.category?.trim().toLowerCase();
  return usable().filter((e) => {
    if (category && e.category.toLowerCase() !== category && !e.category.toLowerCase().startsWith(`${category}/`)) return false;
    const text = `${e.name} ${e.description} ${e.tags.join(' ')} ${e.category}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** A skill's instructions as an agent is given them: SKILL.md with Servix's notes. */
export function skillText(key: string, o: BundleOptions): string | undefined {
  const e = skillEntry(key);
  const dir = skillDir(key);
  return e && dir ? annotate(readFileSync(join(dir, 'SKILL.md'), 'utf8'), e, o) : undefined;
}

/** Words that say nothing about what a piece of work is. */
const COMMON = new Set('the and for with that this from into your you are was not but all any can will have has its their them then than when what which who how use used using make made new one two three file files write find get set run add work task tasks goal project agent agents team about over under after before each every more most some such only also need needs should must done does did'.split(' '));
const stem = (w: string) => (w.length > 4 ? w.replace(/(ing|ies|es|s)$/, '') : w);
const wordsOf = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !COMMON.has(w)).map(stem);

/**
 * The skills that look closest to a piece of work, from its text alone: a
 * word of the skill's name counts most, then its tags, then its description.
 * A hint for the run prompt — small models start working without looking at
 * the library, and a name put in front of them is usually enough.
 */
export function suggestSkills(text: string, max = 3): SkillEntry[] {
  const task = new Set(wordsOf(text));
  if (!task.size) return [];
  return usable()
    .map((e) => {
      const name = new Set(wordsOf(e.name.replace(/-/g, ' ')));
      const tags = new Set(wordsOf(e.tags.join(' ')));
      const about = new Set(wordsOf(e.description));
      let score = 0;
      for (const w of task) score += name.has(w) ? 4 : tags.has(w) ? 2 : about.has(w) ? 1 : 0;
      // A name of several words has to match in more than one of them ("test" alone is not test-driven-development).
      const named = [...name].filter((w) => task.has(w)).length;
      return { e, score: named || score >= 6 ? score : 0, named: named / Math.max(1, name.size) };
    })
    .filter((x) => x.score >= 5)
    .sort((a, b) => b.named - a.named || b.score - a.score)
    .slice(0, max)
    .map((x) => x.e);
}
