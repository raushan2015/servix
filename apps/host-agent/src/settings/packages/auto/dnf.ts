// Author: RAUSHAN KUMAR CHAUDHARY
import type { AutoUpdates } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostRead, hostWrite } from '../../../host-fs.js';
import { setTimer, timerTime } from './schedule.js';

const FILE = '/etc/dnf/automatic.conf';

/** Read one key of an ini section. Pure (tested). */
export function iniGet(text: string, section: string, key: string): string | null {
  let cur = '';
  for (const l of text.split('\n')) {
    const h = /^\s*\[([^\]]+)\]/.exec(l);
    if (h) cur = h[1]!;
    else if (cur === section) {
      const m = new RegExp(`^\\s*${key}\\s*=\\s*(.*)$`).exec(l);
      if (m) return m[1]!.trim();
    }
  }
  return null;
}

/** Set (or add) one key in an ini section, keeping everything else. Pure (tested). */
export function iniSet(text: string, section: string, key: string, value: string | null): string {
  const ls = text.split('\n');
  let cur = '';
  let end = -1;
  for (let i = 0; i < ls.length; i++) {
    const h = /^\s*\[([^\]]+)\]/.exec(ls[i]!);
    if (h) {
      cur = h[1]!;
      if (cur === section) end = i;
      continue;
    }
    if (cur !== section) continue;
    if (ls[i]!.trim()) end = i;
    if (new RegExp(`^\\s*#?\\s*${key}\\s*=`).test(ls[i]!) && !/^\s*#/.test(ls[i]!)) {
      if (value == null) ls.splice(i, 1);
      else ls[i] = `${key} = ${value}`;
      return ls.join('\n');
    }
  }
  if (value == null) return text;
  if (end < 0) return `${text.trimEnd()}\n\n[${section}]\n${key} = ${value}\n`;
  ls.splice(end + 1, 0, `${key} = ${value}`);
  return ls.join('\n');
}

async function timerName(): Promise<string | null> {
  for (const t of ['dnf-automatic.timer', 'dnf5-automatic.timer']) if ((await hostCmd(['systemctl', 'cat', t])).code === 0) return t;
  return null;
}

/** Fedora/RHEL: dnf-automatic. */
export async function dnfAuto(): Promise<AutoUpdates> {
  const timer = await timerName();
  const text = (await hostRead(FILE)) ?? '';
  const on = (v: string | null) => /^(yes|true|1|on)$/i.test(v ?? '');
  const enabled = !!timer && (await hostCmd(['systemctl', 'is-enabled', timer])).out.trim() === 'enabled' && on(iniGet(text, 'commands', 'apply_updates'));
  const type = iniGet(text, 'commands', 'upgrade_type') ?? 'default';
  return {
    tool: 'dnf-automatic',
    installed: !!timer,
    package: (await hostCmd(['sh', '-c', 'dnf --version | head -1'])).out.includes('dnf5') ? 'dnf5-plugin-automatic' : 'dnf-automatic',
    enabled,
    security: true,
    regular: type === 'default',
    kernel: !/kernel/.test(iniGet(text, 'base', 'excludepkgs') ?? ''),
    removeUnused: false,
    download: iniGet(text, 'commands', 'download_updates') == null || on(iniGet(text, 'commands', 'download_updates')),
    schedule: 'daily',
    time: (timer && (await timerTime(timer))) || '06:00',
    onBattery: 'run',
    notify: /motd|email/.test(iniGet(text, 'emitters', 'emit_via') ?? ''),
    supports: { security: false, regular: true, kernel: true, removeUnused: false, download: true, time: true, onBattery: false, notify: true },
  };
}

export async function setDnfAuto(a: AutoUpdates) {
  let text = (await hostRead(FILE)) ?? '[commands]\n';
  text = iniSet(text, 'commands', 'upgrade_type', a.regular ? 'default' : 'security');
  text = iniSet(text, 'commands', 'download_updates', a.download || a.enabled ? 'yes' : 'no');
  text = iniSet(text, 'commands', 'apply_updates', a.enabled ? 'yes' : 'no');
  text = iniSet(text, 'emitters', 'emit_via', a.notify ? 'motd' : 'stdio');
  text = iniSet(text, 'base', 'excludepkgs', a.kernel ? null : 'kernel*');
  await hostWrite(FILE, text);
  const timer = await timerName();
  if (timer) await setTimer(timer, a.time, a.schedule === 'weekly', a.enabled);
}
