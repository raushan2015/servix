// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostService, HostServiceDetail, HostServiceState, ServiceStartup } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostRead } from '../../host-fs.js';
import { CUSTOM_MARK, isProtected } from './init.js';
import { procInfo } from './proc.js';

/** ACTIVE + SUB → one state. Pure. */
export function stateOf(active: string, sub: string): HostServiceState {
  if (active === 'failed') return 'failed';
  if (active === 'active' || active === 'activating' || active === 'reloading') return sub === 'exited' ? 'exited' : 'running';
  if (active === 'inactive' || active === 'deactivating') return 'stopped';
  return 'unknown';
}

/** `list-units --plain --no-legend` + `list-unit-files --no-legend` + `show -p Id,Description`. Pure (tested). */
export function parseSystemdServices(units: string, files: string, descs: string): Omit<HostService, 'protected' | 'custom'>[] {
  const out = new Map<string, Omit<HostService, 'protected' | 'custom'>>();
  for (const line of units.split('\n')) {
    const m = /^\s*●?\s*(\S+\.service)\s+(\S+)\s+(\S+)\s+(\S+)\s*(.*)$/.exec(line);
    if (!m || m[2] === 'not-found') continue;
    out.set(m[1]!, { name: m[1]!.replace(/\.service$/, ''), unit: m[1]!, description: m[5]!.trim(), state: stateOf(m[3]!, m[4]!), sub: m[4]!, startup: 'unknown' });
  }
  const startups = new Map<string, ServiceStartup>();
  for (const line of files.split('\n')) {
    const m = /^(\S+\.service)\s+(\S+)/.exec(line.trim());
    if (!m || m[1]!.includes('@.')) continue;
    const st = (['enabled', 'disabled', 'static', 'masked', 'indirect', 'generated'].includes(m[2]!) ? m[2] : m[2] === 'enabled-runtime' ? 'enabled' : m[2] === 'alias' ? 'static' : 'unknown') as ServiceStartup;
    startups.set(m[1]!, st);
    if (!out.has(m[1]!)) out.set(m[1]!, { name: m[1]!.replace(/\.service$/, ''), unit: m[1]!, description: '', state: 'stopped', sub: 'dead', startup: st });
  }
  const d = new Map<string, string>();
  for (const block of descs.split(/\n\s*\n/)) {
    const id = /^Id=(.*)$/m.exec(block)?.[1];
    const desc = /^Description=(.*)$/m.exec(block)?.[1];
    if (id && desc) d.set(id, desc);
  }
  for (const s of out.values()) {
    s.startup = startups.get(s.unit) ?? (s.unit.includes('@') ? 'indirect' : s.startup);
    if (!s.description) s.description = d.get(s.unit) ?? '';
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function systemdServices(): Promise<HostService[]> {
  const [u, f] = await Promise.all([hostCmd(['systemctl', 'list-units', '--type=service', '--all', '--no-legend', '--plain', '--no-pager'], 30_000), hostCmd(['systemctl', 'list-unit-files', '--type=service', '--no-legend', '--no-pager'], 30_000)]);
  const base = parseSystemdServices(u.out, f.out, '');
  const missing = base.filter((s) => !s.description).map((s) => s.unit);
  const d = missing.length ? await hostCmd(['systemctl', 'show', '--property=Id,Description', '--no-pager', ...missing], 30_000) : null;
  const custom = await hostCmd(['sh', '-c', `grep -lsx '${CUSTOM_MARK}' /etc/systemd/system/*.service`]);
  const mine = new Set(custom.out.split('\n').filter(Boolean).map((p) => p.split('/').pop()!));
  return parseSystemdServices(u.out, f.out, d?.out ?? '').map((s) => ({ ...s, protected: isProtected(s.name), custom: mine.has(s.unit) }));
}

const PROPS = ['Id', 'Description', 'ActiveState', 'SubState', 'UnitFileState', 'ActiveEnterTimestampMonotonic', 'MainPID', 'MemoryCurrent', 'CPUUsageNSec', 'TasksCurrent', 'FragmentPath', 'Documentation', 'Requires', 'Wants', 'After', 'WantedBy', 'RequiredBy', 'ExecStart', 'User', 'Restart', 'Type', 'CanReload'];

/** `systemctl show -p …` → key/value. Pure (tested). */
export function parseShow(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const l of text.split('\n')) {
    const i = l.indexOf('=');
    if (i > 0) out[l.slice(0, i)] = l.slice(i + 1);
  }
  return out;
}

const n = (v: string | undefined) => {
  if (!v || v === '[not set]' || v === 'infinity') return null;
  const x = Number(v);
  return Number.isFinite(x) && x < 1.8e19 ? x : null;
};
const list = (v: string | undefined) => (v ? v.split(/\s+/).filter(Boolean) : []);

export async function systemdDetail(unit: string, base: HostService): Promise<HostServiceDetail> {
  const a = parseShow((await hostCmd(['systemctl', 'show', unit, `--property=${PROPS.join(',')}`, '--no-pager'])).out);
  const state = a.ActiveState ? stateOf(a.ActiveState, a.SubState ?? '') : base.state;
  const running = state === 'running';
  let cpuPct: number | null = null;
  const c1 = n(a.CPUUsageNSec);
  if (c1 != null && running) {
    await new Promise((r) => setTimeout(r, 500));
    const c2 = n(parseShow((await hostCmd(['systemctl', 'show', unit, '--property=CPUUsageNSec'])).out).CPUUsageNSec);
    if (c2 != null) cpuPct = Math.round(((c2 - c1) / 5e8) * 1000) / 10;
  }
  const stat = (await hostRead('/proc/stat')) ?? '';
  const btime = Number(/^btime (\d+)/m.exec(stat)?.[1] ?? 0);
  const mono = n(a.ActiveEnterTimestampMonotonic);
  const exec = /path=(\S+) ; argv\[\]=([^;]+)/.exec(a.ExecStart ?? '');
  const pid = running ? n(a.MainPID) || null : null;
  // cgroup accounting can be off (CPU/tasks "[not set]"): fall back to the main process in /proc.
  const p = pid && (cpuPct == null || n(a.TasksCurrent) == null || n(a.MemoryCurrent) == null) ? await procInfo(pid) : null;
  return {
    ...base,
    state,
    sub: a.SubState || base.sub,
    description: a.Description || base.description,
    activeSince: mono && btime && running ? new Date(btime * 1000 + mono / 1000).toISOString() : null,
    mainPid: pid,
    mainName: p?.comm || (pid ? ((await hostRead(`/proc/${pid}/comm`)) ?? '').trim() || null : null),
    memoryBytes: running ? (n(a.MemoryCurrent) ?? p?.rssBytes ?? null) : null,
    cpuPct: running ? (cpuPct ?? p?.cpuPct ?? null) : null,
    tasks: running ? (n(a.TasksCurrent) ?? p?.threads ?? null) : null,
    file: a.FragmentPath || null,
    docs: list(a.Documentation),
    requires: list(a.Requires),
    wants: list(a.Wants),
    after: list(a.After),
    wantedBy: list(a.WantedBy),
    requiredBy: list(a.RequiredBy),
    execStart: exec ? exec[2]!.trim() : null,
    user: a.User || p?.user || null,
    restart: a.Restart || null,
    type: a.Type || null,
    canReload: a.CanReload === 'yes',
    unitText: (await hostCmd(['systemctl', 'cat', unit, '--no-pager'])).out,
    overridePath: `/etc/systemd/system/${unit}.d/override.conf`,
  };
}
