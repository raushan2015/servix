// Author: RAUSHAN KUMAR CHAUDHARY
import type { MacProfile, MacStatus } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostRead, hostWrite } from '../../host-fs.js';
import { AgentError, bad, notFound } from '../../http.js';

/** /sys/kernel/security/apparmor/profiles ("name (enforce)"). Pure (tested). */
export function parseAaProfiles(text: string): Map<string, MacProfile['mode']> {
  const out = new Map<string, MacProfile['mode']>();
  for (const l of text.split('\n')) {
    const m = /^(.+?) \((\w+)\)$/.exec(l.trim());
    if (m) out.set(m[1]!, (['enforce', 'complain', 'kill', 'unconfined'].includes(m[2]!) ? m[2] : 'complain') as MacProfile['mode']);
  }
  return out;
}

/** Profile name → file under /etc/apparmor.d that defines it. Pure (tested). */
export function parseAaFiles(grep: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const l of grep.split('\n')) {
    const m = /^([^:]+):\s*(?:profile\s+)?("?)(\S+?)\2(?:\s|\{|$)/.exec(l);
    if (m && !out.has(m[3]!)) out.set(m[3]!, m[1]!);
  }
  return out;
}

async function apparmor(): Promise<MacStatus | null> {
  const en = (await hostCmd(['cat', '/sys/module/apparmor/parameters/enabled'])).out.trim();
  if (en !== 'Y') return null;
  const loaded = parseAaProfiles((await hostCmd(['cat', '/sys/kernel/security/apparmor/profiles'])).out);
  const files = parseAaFiles((await hostCmd(['sh', '-c', 'grep -rHE "^[[:space:]]*(profile[[:space:]]+[^[:space:]{]+|/[^[:space:]{]+)[[:space:]]*(flags=[^{]*)?\\{" /etc/apparmor.d --exclude-dir=abstractions --exclude-dir=tunables --exclude-dir=local --exclude-dir=cache 2>/dev/null | head -n 2000'], 20_000)).out);
  const disabled = (await hostCmd(['sh', '-c', 'ls -1 /etc/apparmor.d/disable 2>/dev/null'])).out.split('\n').filter(Boolean);
  const profiles: MacProfile[] = [...loaded].map(([name, mode]) => ({ name, mode, description: name.startsWith('/') ? name : name.replace(/[-_]/g, ' '), file: files.get(name) ?? null }));
  for (const [name, file] of files) {
    if (!loaded.has(name) && disabled.includes(file.split('/').pop()!)) profiles.push({ name, mode: 'disabled', description: name, file });
  }
  // apparmor-utils is optional (not on Ubuntu Server); the parser that loads profiles at boot is enough.
  const tools = (await hostCmd(['sh', '-c', 'command -v aa-enforce || command -v apparmor_parser'])).code === 0;
  const enforcing = profiles.filter((p) => p.mode === 'enforce').length;
  return { kind: 'apparmor', enabled: true, mode: enforcing ? 'enforce' : 'complain', profiles: profiles.sort((a, b) => a.name.localeCompare(b.name)), tools, policy: null };
}

async function selinux(): Promise<MacStatus | null> {
  const r = await hostCmd(['getenforce']);
  if (r.code !== 0) return null;
  const mode = r.out.trim().toLowerCase();
  const st = (await hostCmd(['sestatus'])).out;
  return { kind: 'selinux', enabled: mode !== 'disabled', mode, profiles: [], tools: true, policy: /Loaded policy name:\s*(\S+)/.exec(st)?.[1] ?? null };
}

export async function macStatus(): Promise<MacStatus> {
  return (await apparmor()) ?? (await selinux()) ?? { kind: null, enabled: false, mode: null, profiles: [], tools: false, policy: null };
}

/** AppArmor: put a profile in enforce/complain mode or disable it (aa-enforce / aa-complain / aa-disable). */
export async function setProfileMode(b: Record<string, unknown>): Promise<MacStatus> {
  const s = await macStatus();
  if (s.kind !== 'apparmor') throw new AgentError(422, 'NO_APPARMOR', 'AppArmor is not active on this server');
  if (!s.tools) throw new AgentError(422, 'NO_TOOLS', 'Install apparmor-utils to change profile modes');
  const mode = b.mode;
  if (mode !== 'enforce' && mode !== 'complain' && mode !== 'disabled') throw bad('INVALID_INPUT', 'Mode: enforce, complain or disabled');
  const p = s.profiles.find((x) => x.name === b.name);
  if (!p) throw notFound('Profile');
  if (!p.file) throw new AgentError(422, 'NO_FILE', `${p.name} is loaded by its application (no file in /etc/apparmor.d)`);
  const utils = (await hostCmd(['sh', '-c', 'command -v aa-enforce'])).code === 0;
  // Without apparmor-utils: the same links those tools manage (the parser reads force-complain/ and disable/ itself), then reload or unload the file.
  const byHand = {
    enforce: 'rm -f "$D/force-complain/$N" "$D/disable/$N"; apparmor_parser -r "$1"',
    complain: 'mkdir -p "$D/force-complain"; rm -f "$D/disable/$N"; ln -sf "$1" "$D/force-complain/$N"; apparmor_parser -r "$1"',
    disabled: 'mkdir -p "$D/disable"; apparmor_parser -R "$1"; rm -f "$D/force-complain/$N"; ln -sf "$1" "$D/disable/$N"',
  }[mode];
  const r = utils
    ? await hostCmd([mode === 'enforce' ? 'aa-enforce' : mode === 'complain' ? 'aa-complain' : 'aa-disable', p.file], 60_000)
    : await hostCmd(['sh', '-c', `D=/etc/apparmor.d; N=$(basename "$1"); ${byHand}`, 'sh', p.file], 60_000);
  if (r.code !== 0) throw new AgentError(422, 'AA_FAILED', (r.err || r.out).trim().split('\n').slice(-2).join(' '));
  return macStatus();
}

/** SELinux: enforcing or permissive, now and at boot. */
export async function setSelinuxMode(b: Record<string, unknown>): Promise<MacStatus> {
  const s = await macStatus();
  if (s.kind !== 'selinux' || !s.enabled) throw new AgentError(422, 'NO_SELINUX', 'SELinux is not enabled on this server (turning it on needs a relabel and reboot)');
  const mode = b.mode === 'enforcing' ? 'enforcing' : b.mode === 'permissive' ? 'permissive' : null;
  if (!mode) throw bad('INVALID_INPUT', 'Mode: enforcing or permissive');
  await hostCmd(['setenforce', mode === 'enforcing' ? '1' : '0']);
  const cfg = (await hostRead('/etc/selinux/config')) ?? '';
  if (/^SELINUX=/m.test(cfg)) await hostWrite('/etc/selinux/config', cfg.replace(/^SELINUX=.*$/m, `SELINUX=${mode}`));
  return macStatus();
}
