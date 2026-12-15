// Author: RAUSHAN KUMAR CHAUDHARY
import type { SudoSettings } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostRead, hostStat, hostWrite } from '../../host-fs.js';
import { AgentError } from '../../http.js';

export const SUDOERS = '/etc/sudoers';
/** Servix's settings; sorts late so they win over earlier drop-ins. */
export const SUDOERS_DROPIN = '/etc/sudoers.d/90-servix';

export interface SudoRules {
  /** Groups granted sudo (%sudo ALL=…). */
  groups: string[];
  users: string[];
  /** Groups whose rule says NOPASSWD. */
  nopasswdGroups: string[];
  timeout: number | null;
  logFile: string | null;
}

/** sudoers text (main file + drop-ins concatenated in order). Pure (tested). */
export function parseSudoers(text: string): SudoRules {
  const out: SudoRules = { groups: [], users: [], nopasswdGroups: [], timeout: null, logFile: null };
  // Join continuation lines.
  for (const raw of text.replace(/\\\n/g, ' ').split('\n')) {
    const line = raw.replace(/(^|\s)#(?!include|\d).*$/, '').trim();
    if (!line || /^[@#]include/.test(line)) continue;
    const def = /^Defaults\b(?:[:@!>]\S+)?\s+(.*)$/.exec(line);
    if (def) {
      for (const item of def[1]!.split(/,\s*/)) {
        const t = /^timestamp_timeout\s*=\s*(-?\d+(?:\.\d+)?)/.exec(item);
        if (t) out.timeout = Number(t[1]);
        const l = /^logfile\s*=\s*"?([^",\s]+)"?/.exec(item);
        if (l) out.logFile = l[1]!;
        if (/^!logfile$/.test(item)) out.logFile = null;
      }
      continue;
    }
    const rule = /^(%?[A-Za-z0-9_.-]+)\s+\S+\s*=\s*(.*)$/.exec(line);
    if (!rule || /^(User|Runas|Host|Cmnd)_Alias$/.test(rule[1]!)) continue;
    if (!/\bALL\b/.test(rule[2]!)) continue;
    const who = rule[1]!;
    if (who.startsWith('%')) {
      const g = who.slice(1);
      if (!out.groups.includes(g)) out.groups.push(g);
      if (/NOPASSWD\s*:/.test(rule[2]!) && !out.nopasswdGroups.includes(g)) out.nopasswdGroups.push(g);
    } else if (!out.users.includes(who)) out.users.push(who);
  }
  return out;
}

/** sudoers and every file it includes, in the order sudo reads them. */
export async function sudoersText(): Promise<string> {
  const main = (await hostRead(SUDOERS)) ?? '';
  const parts = [main];
  for (const m of main.matchAll(/^[@#]includedir\s+(\S+)/gm)) {
    // sudo skips files with a "." or ending in "~" in included directories.
    const r = await hostCmd(['sh', '-c', 'for f in "$1"/*; do case "${f##*/}" in *.*|*~) ;; *) [ -f "$f" ] && echo "$f";; esac; done', 'sh', m[1]!]);
    for (const f of r.out.split('\n').filter(Boolean).sort()) parts.push((await hostRead(f)) ?? '');
  }
  for (const m of main.matchAll(/^[@#]include\s+(\S+)/gm)) parts.push((await hostRead(m[1]!)) ?? '');
  return parts.join('\n');
}

export async function sudoRules(): Promise<SudoRules> {
  return parseSudoers(await sudoersText());
}

/** The group Servix adds people to for sudo: sudo (Debian), wheel (RHEL/Arch/SUSE/Alpine) or admin. */
export async function sudoGroup(rules?: SudoRules): Promise<string | null> {
  const r = rules ?? (await sudoRules());
  return ['sudo', 'wheel', 'admin'].find((g) => r.groups.includes(g)) ?? r.groups[0] ?? null;
}

export async function sudoSettings(): Promise<SudoSettings> {
  const installed = (await hostCmd(['sh', '-c', 'command -v sudo'])).code === 0;
  const r = await sudoRules();
  return {
    installed,
    groups: r.groups,
    requirePassword: !r.groups.some((g) => r.nopasswdGroups.includes(g)),
    timeoutMinutes: r.timeout ?? 15,
    logFile: r.logFile,
    sudoersPath: SUDOERS,
  };
}

/** Write Servix's sudoers drop-in, refusing anything visudo rejects (a broken sudoers locks out sudo). */
export async function writeSudoersDropin(lines: string[]): Promise<void> {
  const main = (await hostRead(SUDOERS)) ?? '';
  if (!/^[@#]includedir\s+\/etc\/sudoers\.d\b/m.test(main)) throw new AgentError(422, 'NO_INCLUDEDIR', '/etc/sudoers does not read /etc/sudoers.d — add "@includedir /etc/sudoers.d" with Edit sudoers first');
  const text = `# Managed by Servix (My Server › Settings › Users & Groups)\n${lines.join('\n')}\n`;
  const tmp = `${SUDOERS_DROPIN}.servix-check`;
  await hostWrite(tmp, text, '440');
  const check = await hostCmd(['visudo', '-cf', tmp]);
  await hostCmd(['rm', '-f', tmp]);
  if (check.code !== 0) throw new AgentError(422, 'SUDOERS_INVALID', `sudo rejected the change: ${(check.err || check.out).trim()}`);
  await hostCmd(['mkdir', '-p', '/etc/sudoers.d']);
  await hostWrite(SUDOERS_DROPIN, text, '440');
  await hostCmd(['chmod', '440', SUDOERS_DROPIN]);
  const all = await hostCmd(['visudo', '-c']);
  if (all.code !== 0) {
    await hostCmd(['rm', '-f', SUDOERS_DROPIN]);
    throw new AgentError(422, 'SUDOERS_INVALID', `sudo rejected the result, so it was removed: ${(all.err || all.out).trim().split('\n').slice(-2).join(' ')}`);
  }
}

export const dropinExists = () => hostStat(SUDOERS_DROPIN);
