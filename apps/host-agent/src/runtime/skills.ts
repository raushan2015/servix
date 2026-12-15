// Author: RAUSHAN KUMAR CHAUDHARY
import { SKILL_FOLDERS, SKILL_MARKER, skillsTar } from '@servix/skills';
import type { Target } from './target.js';

const q = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`;

/**
 * Puts the chosen skills of the library where every agent CLI on the server finds them: the skill folders of the
 * home folder (~/.agents/skills, ~/.claude/skills), so an agent a person starts in a terminal has them as much as
 * AI Chat. Skill folders Servix put there before (those with its marker) are removed first, so a skill that was
 * taken out, or scripts that were turned off, disappear; skills the person added by hand are never touched.
 */
export async function installSkills(target: Target, home: string, keys: string[], allowScripts: boolean): Promise<string[]> {
  // .techshan-skill: the marker of versions before 1.0.314.
  const clean = SKILL_FOLDERS.map((f) => `for d in ${q(`${home}/${f}`)}/*/; do { [ -f "$d${SKILL_MARKER}" ] || [ -f "$d.techshan-skill" ]; } && rm -rf "$d"; done`).join('\n');
  const { tar, installed } = keys.length ? await skillsTar(keys, { allowScripts }) : { tar: null, installed: [] };
  if (!tar || !installed.length) {
    await target.exec(`${clean}\ntrue`, { timeoutMs: 60_000 });
    return [];
  }
  const r = await target.exec(`${clean}\nmkdir -p ${q(home)} && tar -x -C ${q(home)} -f -`, { timeoutMs: 120_000, input: tar });
  if (r.code !== 0) throw new Error(`Could not install the skills: ${r.output.trim().slice(-300)}`);
  return installed;
}
