// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostService, HostServiceDetail, InitSystem, ServiceStartup } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostRead } from '../../host-fs.js';
import { isProtected } from './init.js';
import { procInfo } from './proc.js';

/** Boot plumbing in /etc/init.d that isn't a service. */
const NOT_SERVICES = /^(README|skeleton|functions|rc|rcS|halt|reboot|single|killprocs|sendsigs|umountfs|umountnfs\.sh|umountroot|mountall.*|mountkernfs\.sh|mountdevsubfs\.sh|checkroot.*|checkfs\.sh|bootmisc\.sh|hostname\.sh|hwclock\.sh|urandom|.*\.dpkg-.*|.*~)$/;
/** Slackware/Unraid rc scripts that run boot stages, not services. */
const NOT_RC = /^rc\.([0-6KMS]|local.*|modules.*|sysvinit|inet1\.conf|.*\.conf|.*\.new|.*\.orig|font|keymap|serial|loop|cpufreq|elogind)$/;

/** "name code" lines of a status loop → state (LSB exit codes). Pure (tested). */
export function statusFromCode(code: number): HostService['state'] {
  return code === 0 ? 'running' : code === 1 || code === 2 ? 'failed' : code === 3 ? 'stopped' : 'unknown';
}

/** `rc-status -a` / `rc-status -s` lines ("sshd  [ started ]"). Pure (tested). */
export function parseRcStatus(text: string): Map<string, HostService['state']> {
  const out = new Map<string, HostService['state']>();
  for (const l of text.split('\n')) {
    const m = /^\s*(\S+)\s+\[\s*(\w+)\s*\]/.exec(l);
    if (m) out.set(m[1]!, m[2] === 'started' ? 'running' : m[2] === 'crashed' ? 'failed' : m[2] === 'stopped' ? 'stopped' : 'unknown');
  }
  return out;
}

async function listScripts(init: InitSystem): Promise<{ name: string; path: string }[]> {
  if (init === 'slackware') {
    const r = await hostCmd(['sh', '-c', 'ls -1 /etc/rc.d/ 2>/dev/null | grep "^rc\\."']);
    return r.out.split('\n').filter((n) => n && !NOT_RC.test(n)).map((n) => ({ name: n.replace(/^rc\./, ''), path: `/etc/rc.d/${n}` }));
  }
  const r = await hostCmd(['sh', '-c', 'for f in /etc/init.d/*; do [ -f "$f" ] && [ -x "$f" ] && echo "${f##*/}"; done']);
  return r.out.split('\n').filter((n) => n && !NOT_SERVICES.test(n)).map((n) => ({ name: n, path: `/etc/init.d/${n}` }));
}

async function descriptions(paths: string[]): Promise<Map<string, string>> {
  const r = await hostCmd(['sh', '-c', 'for f in "$@"; do d=$(grep -m1 -E "^(# Short-Description:|description=|# Description:)" "$f" 2>/dev/null | sed -E "s/^(# Short-Description:|description=|# Description:)[[:space:]]*//; s/^\\"//; s/\\"$//"); [ -z "$d" ] && d=$(sed -n "2,6p" "$f" 2>/dev/null | grep -m1 "^# [A-Za-z]" | sed "s/^# //"); printf "%s\\t%s\\n" "$f" "$d"; done', 'sh', ...paths], 20_000);
  return new Map(r.out.split('\n').filter(Boolean).map((l) => [l.slice(0, l.indexOf('\t')), l.slice(l.indexOf('\t') + 1).trim()]));
}

async function startups(init: InitSystem, scripts: { name: string; path: string }[]): Promise<Map<string, ServiceStartup>> {
  const out = new Map<string, ServiceStartup>();
  if (init === 'openrc') {
    const r = await hostCmd(['rc-update', 'show', '-v']);
    for (const l of r.out.split('\n')) {
      const m = /^\s*(\S+)\s*\|\s*(.*)$/.exec(l);
      if (m) out.set(m[1]!, m[2]!.trim() ? 'enabled' : 'disabled');
    }
  } else if (init === 'slackware') {
    const r = await hostCmd(['sh', '-c', 'for f in "$@"; do [ -x "$f" ] && echo "${f##*/}"; done', 'sh', ...scripts.map((s) => s.path)]);
    const x = new Set(r.out.split('\n'));
    for (const s of scripts) out.set(s.name, x.has(`rc.${s.name}`) ? 'enabled' : 'disabled');
  } else {
    const r = await hostCmd(['sh', '-c', 'ls -1 /etc/rc2.d /etc/rc3.d /etc/rc5.d 2>/dev/null | grep "^S"']);
    const on = new Set(r.out.split('\n').map((l) => l.replace(/^S\d+/, '')));
    for (const s of scripts) out.set(s.name, on.has(s.name) ? 'enabled' : 'disabled');
  }
  return out;
}

async function states(init: InitSystem, scripts: { name: string; path: string }[]): Promise<Map<string, HostService['state']>> {
  if (init === 'openrc') {
    const m = parseRcStatus((await hostCmd(['rc-status', '-s'], 20_000)).out);
    if (m.size) return m;
  }
  // LSB status codes, a few seconds per script at most, in one shell.
  const r = await hostCmd(['sh', '-c', 'for f in "$@"; do timeout 3 "$f" status >/dev/null 2>&1; echo "${f##*/} $?"; done', 'sh', ...scripts.map((s) => s.path)], 120_000);
  const out = new Map<string, HostService['state']>();
  for (const l of r.out.split('\n')) {
    const [n, c] = l.split(' ');
    if (n) out.set(n.replace(/^rc\./, ''), statusFromCode(Number(c)));
  }
  return out;
}

export async function scriptServices(init: InitSystem): Promise<HostService[]> {
  const scripts = await listScripts(init);
  const [d, st, up] = await Promise.all([descriptions(scripts.map((s) => s.path)), states(init, scripts), startups(init, scripts)]);
  return scripts.map((s) => {
    const state = st.get(s.name) ?? 'unknown';
    return { name: s.name, unit: s.path, description: d.get(s.path) ?? '', state, sub: state, startup: up.get(s.name) ?? 'unknown', protected: isProtected(s.name) || isProtected(`rc.${s.name}`), custom: false };
  });
}

/** The pid file an init script uses, with its simple variables ($RUNDIR, ${NAME}) filled in. Pure (tested). */
export function scriptPidfile(text: string): string {
  const vars = new Map<string, string>();
  for (const m of text.matchAll(/^\s*([A-Za-z_][A-Za-z0-9_]*)=["']?([^"'\s;`$]*(?:\$\{?[A-Za-z_][A-Za-z0-9_]*\}?[^"'\s;`$]*)*)["']?\s*$/gm)) if (!vars.has(m[1]!)) vars.set(m[1]!, m[2]!);
  let pf = /(?:PIDFILE|pidfile)=["']?([^"'\s]+)/.exec(text)?.[1] ?? '';
  for (let i = 0; i < 5 && pf.includes('$'); i++) pf = pf.replace(/\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/g, (_, v: string) => vars.get(v) ?? '');
  return pf.startsWith('/') && !pf.includes('$') ? pf : '';
}

export async function scriptDetail(base: HostService): Promise<HostServiceDetail> {
  const text = (await hostRead(base.unit)) ?? '';
  // "Provides:" names (ssh → sshd), then the pid file the script mentions.
  const names = [base.name, ...(/# Provides:\s*(.*)/.exec(text)?.[1]?.trim().split(/\s+/) ?? [])];
  const pidfile = scriptPidfile(text);
  // The script's own pid file first (another copy of the program may run outside the service), then by name.
  const pid = (await hostCmd(['sh', '-c', 'pf="$1"; shift; if [ -n "$pf" ] && [ -f "$pf" ]; then p=$(head -1 "$pf" | tr -dc 0-9); [ -n "$p" ] && kill -0 "$p" 2>/dev/null && { echo "$p"; exit 0; }; fi; for n in "$@"; do p=$(pgrep -o -x "$n") && { echo "$p"; exit 0; }; done', 'sh', pidfile, ...names], 10_000)).out.trim().split('\n')[0];
  const p = pid && /^\d+$/.test(pid) ? await procInfo(Number(pid)) : null;
  const req = /# Required-Start:\s*(.*)/.exec(text)?.[1]?.trim().split(/\s+/) ?? (/^\s*need\s+(.*)$/m.exec(text)?.[1]?.split(/\s+/) ?? []);
  return { ...base, activeSince: p?.startedAt ?? null, mainPid: p ? Number(pid) : null, mainName: p?.comm || null, memoryBytes: p?.rssBytes ?? null, cpuPct: p?.cpuPct ?? null, tasks: p?.threads ?? null, file: base.unit, docs: [], requires: req.filter(Boolean), wants: [], after: (/^\s*after\s+(.*)$/m.exec(text)?.[1] ?? '').split(/\s+/).filter(Boolean), wantedBy: [], requiredBy: [], execStart: /^\s*command=["']?([^"'\n]+)/m.exec(text)?.[1] ?? /DAEMON=["']?([^"'\s]+)/.exec(text)?.[1] ?? null, user: p?.user ?? null, restart: null, type: null, canReload: /\breload\)/.test(text) || /extra_started_commands=.*reload/.test(text), unitText: text.slice(0, 100_000), overridePath: null };
}
