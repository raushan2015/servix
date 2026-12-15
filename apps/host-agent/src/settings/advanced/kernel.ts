// Author: RAUSHAN KUMAR CHAUDHARY
import type { AdvancedOverview, KernelParam } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostRead, hostWrite } from '../../host-fs.js';
import { AgentError, bad } from '../../http.js';

/** Our own sysctl.d file: read last, so it wins over the distribution's defaults on every boot. */
export const SYSCTL_FILE = '/etc/sysctl.d/99-servix.conf';
const THP = '/sys/kernel/mm/transparent_hugepage/enabled';

type Spec = Omit<KernelParam, 'value' | 'persisted'>;
const int = (key: string, label: string, hint: string, group: Spec['group'], min: number, max: number): Spec => ({ key, label, hint, group, kind: 'int', min, max });
const flag = (key: string, label: string, hint: string, group: Spec['group']): Spec => ({ key, label, hint, group, kind: 'bool' });

/** The parameters worth a control. Anything else can be added as a custom parameter. */
export const CURATED: Spec[] = [
  int('vm.swappiness', 'Swappiness', 'How readily memory is moved to swap (0 = avoid, 100 = eager)', 'Memory', 0, 200),
  int('vm.vfs_cache_pressure', 'VFS cache pressure', 'How quickly directory and inode caches are reclaimed', 'Memory', 0, 1000),
  int('vm.dirty_ratio', 'Dirty ratio (%)', 'Share of memory that may hold unwritten data before writers block', 'Memory', 1, 90),
  int('vm.dirty_background_ratio', 'Dirty background ratio (%)', 'Share of memory at which background writing starts', 'Memory', 0, 90),
  { key: 'vm.overcommit_memory', label: 'Memory overcommit', hint: '0 = heuristic, 1 = always allow, 2 = never overcommit', group: 'Memory', kind: 'enum', options: ['0', '1', '2'] },
  int('vm.max_map_count', 'Max memory map areas', 'Per-process mapping limit (Elasticsearch and some databases need 262144+)', 'Memory', 65530, 2147483647),
  int('fs.file-max', 'Max open files (system)', 'Open file handles for the whole system', 'File System', 8192, 9223372036854775807),
  int('fs.inotify.max_user_watches', 'inotify watches per user', 'Files a user may watch (IDEs, sync tools, containers)', 'File System', 8192, 4194304),
  int('fs.inotify.max_user_instances', 'inotify instances per user', 'Watch groups a user may create', 'File System', 128, 65536),
  flag('net.ipv4.ip_forward', 'IPv4 forwarding', 'Route packets between interfaces (Docker, VMs and VPNs need it)', 'Network'),
  flag('net.ipv6.conf.all.forwarding', 'IPv6 forwarding', 'Route IPv6 packets between interfaces', 'Network'),
  { key: 'net.ipv4.tcp_congestion_control', label: 'TCP congestion control', hint: 'Algorithm for outgoing TCP connections', group: 'Network', kind: 'enum' },
  int('net.core.somaxconn', 'Listen backlog', 'Pending connections a listening socket may queue', 'Network', 128, 65535),
  flag('net.ipv4.tcp_syncookies', 'TCP SYN cookies', 'Keep accepting connections during a SYN flood', 'Network'),
  flag('net.ipv4.icmp_echo_ignore_all', 'Ignore ping', 'Do not answer ICMP echo requests', 'Network'),
  { key: 'net.ipv4.conf.all.rp_filter', label: 'Reverse path filter', hint: '0 = off, 1 = strict, 2 = loose (anti-spoofing)', group: 'Network', kind: 'enum', options: ['0', '1', '2'] },
  { key: 'net.ipv4.tcp_fastopen', label: 'TCP Fast Open', hint: '0 = off, 1 = client, 2 = server, 3 = both', group: 'Network', kind: 'enum', options: ['0', '1', '2', '3'] },
  int('kernel.panic', 'Reboot after panic (s)', 'Seconds to wait before rebooting after a kernel panic (0 = stay halted)', 'Kernel', 0, 3600),
  int('kernel.sysrq', 'Magic SysRq', 'Bit mask of allowed SysRq functions (0 = off, 1 = all)', 'Kernel', 0, 511),
  int('kernel.pid_max', 'Max process id', 'Highest process id before numbers wrap', 'Kernel', 32768, 4194304),
  flag('kernel.dmesg_restrict', 'Restrict kernel log', 'Only administrators may read the kernel log', 'Kernel'),
];

const KEY = /^[a-z][a-z0-9_]*(\.[A-Za-z0-9_-]+){1,6}$/;
const procPath = (key: string) => `/proc/sys/${key.replaceAll('.', '/')}`;

/** key=value lines of a sysctl.d file. Pure (tested). */
export function parseSysctlFile(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;
    const i = line.indexOf('=');
    if (i > 0) out[line.slice(0, i).trim().replace(/^-/, '')] = line.slice(i + 1).trim();
  }
  return out;
}

export function formatSysctlFile(values: Record<string, string>): string {
  const body = Object.keys(values).sort().map((k) => `${k} = ${values[k]}`);
  return ['# Managed by Servix (My Server › Settings › Advanced). Edit there, or by hand.', ...body, ''].join('\n');
}

const persisted = async () => parseSysctlFile((await hostRead(SYSCTL_FILE)) ?? '');
const live = async (key: string) => (await hostRead(procPath(key)))?.trim().replace(/\s+/g, ' ') ?? null;

async function meminfo(): Promise<AdvancedOverview['memory']> {
  const text = await hostRead('/proc/meminfo');
  if (!text) return null;
  const kb = (k: string) => Number(new RegExp(`^${k}:\\s+(\\d+)`, 'm').exec(text)?.[1] ?? 0) * 1024;
  return { totalBytes: kb('MemTotal'), cachedBytes: kb('Cached') + kb('Buffers') + kb('SReclaimable'), swapTotalBytes: kb('SwapTotal'), swapUsedBytes: kb('SwapTotal') - kb('SwapFree') };
}

/** GET /v1/advanced — the kernel's live values, what we persist, and memory figures. */
export async function advancedOverview(): Promise<AdvancedOverview> {
  const saved = await persisted();
  const specs: Spec[] = [...CURATED, ...Object.keys(saved).filter((k) => !CURATED.some((c) => c.key === k)).map((key): Spec => ({ key, label: key, hint: 'Custom parameter', group: 'Custom', kind: 'text' }))];
  const cc = (await hostRead('/proc/sys/net/ipv4/tcp_available_congestion_control'))?.trim().split(/\s+/).filter(Boolean) ?? [];
  const params = await Promise.all(specs.map(async (s): Promise<KernelParam> => ({ ...s, ...(s.key === 'net.ipv4.tcp_congestion_control' ? { options: cc } : {}), value: await live(s.key), persisted: saved[s.key] ?? null })));
  const thpText = (await hostRead(THP))?.trim();
  const thp = thpText ? { value: /\[(\w+)\]/.exec(thpText)?.[1] ?? '', options: thpText.replace(/[[\]]/g, '').split(/\s+/) } : null;
  return { params, configPath: SYSCTL_FILE, thp, memory: await meminfo() };
}

function check(key: string, raw: unknown): string {
  if (!KEY.test(key)) throw bad('INVALID_INPUT', `"${key}" is not a kernel parameter name`);
  const value = typeof raw === 'string' ? raw.trim() : typeof raw === 'number' || typeof raw === 'boolean' ? String(Number(raw)) : '';
  // One line of plain values: nothing that could start a second setting in the file.
  if (!value || value.length > 200 || !/^[A-Za-z0-9_.:,/ \t-]+$/.test(value)) throw bad('INVALID_INPUT', `Invalid value for ${key}`);
  const spec = CURATED.find((c) => c.key === key);
  if (spec?.kind === 'bool' && value !== '0' && value !== '1') throw bad('INVALID_INPUT', `${key} is 0 or 1`);
  if (spec?.kind === 'int') {
    if (!/^\d+$/.test(value)) throw bad('INVALID_INPUT', `${spec.label} must be a whole number`);
    if (spec.min != null && BigInt(value) < BigInt(spec.min)) throw bad('INVALID_INPUT', `${spec.label} must be at least ${spec.min}`);
    if (spec.max != null && BigInt(value) > BigInt(spec.max)) throw bad('INVALID_INPUT', `${spec.label} must be at most ${spec.max}`);
  }
  if (spec?.options?.length && !spec.options.includes(value)) throw bad('INVALID_INPUT', `${spec.label}: choose one of ${spec.options.join(', ')}`);
  return value;
}

/** Turning IPv4 forwarding off cuts every container and VM off the network. */
async function guard(key: string, value: string) {
  if (key !== 'net.ipv4.ip_forward' || value !== '0') return;
  const docker = await hostCmd(['sh', '-c', 'docker ps -q 2>/dev/null | head -1'], 10_000);
  if (docker.out.trim()) throw new AgentError(422, 'PROTECTED', 'Containers are running on this server (Servix itself is one): they lose their network without IPv4 forwarding. Stop Docker first if you really mean it.');
}

/**
 * POST /v1/advanced/params — apply each value to the running kernel, then
 * keep it in our sysctl.d file. A value the kernel rejects is not persisted.
 */
export async function setKernelParams(body: Record<string, unknown>): Promise<{ ok: true; applied: string[] }> {
  const changes = body.changes && typeof body.changes === 'object' ? (body.changes as Record<string, unknown>) : null;
  if (!changes || !Object.keys(changes).length || Object.keys(changes).length > 50) throw bad('INVALID_INPUT', 'Nothing to change');
  const checked = Object.entries(changes).map(([k, v]) => [k, check(k, v)] as const);
  for (const [k, v] of checked) {
    if ((await live(k)) == null) throw bad('NOT_FOUND', `This kernel has no parameter ${k}`);
    await guard(k, v);
  }
  const saved = await persisted();
  const applied: string[] = [];
  const previous: Record<string, string> = {};
  for (const [k, v] of checked) {
    previous[k] = (await live(k)) ?? '';
    const r = await hostCmd(['sysctl', '-w', `${k}=${v}`], 15_000);
    if (r.code !== 0) {
      // Put back what this request already changed, so a half-applied set never stays.
      for (const done of applied) await hostCmd(['sysctl', '-w', `${done}=${previous[done]}`], 15_000);
      throw new AgentError(422, 'COMMAND_FAILED', `The kernel refused ${k} = ${v}: ${(r.err || r.out).trim().split('\n').pop() ?? ''}`);
    }
    saved[k] = v;
    applied.push(k);
  }
  await hostCmdOk(['mkdir', '-p', '/etc/sysctl.d']);
  await hostWrite(SYSCTL_FILE, formatSysctlFile(saved));
  return { ok: true, applied };
}

/** POST /v1/advanced/params/remove — stop persisting one parameter (the running value stays until reboot). */
export async function forgetKernelParam(v: unknown): Promise<{ ok: true }> {
  const key = typeof v === 'string' ? v : '';
  const saved = await persisted();
  if (!(key in saved)) throw bad('NOT_FOUND', `${key} is not set here`);
  delete saved[key];
  if (Object.keys(saved).length) await hostWrite(SYSCTL_FILE, formatSysctlFile(saved));
  else await hostCmdOk(['rm', '-f', SYSCTL_FILE]);
  return { ok: true };
}

/** POST /v1/advanced/reset — drop every value we persist and reload the distribution's own settings. */
export async function resetKernelParams(): Promise<{ ok: true }> {
  await hostCmdOk(['rm', '-f', SYSCTL_FILE]);
  // `--system` reloads every sysctl.d file; BusyBox sysctl only knows `-p`.
  const r = await hostCmd(['sysctl', '--system'], 30_000);
  if (r.code !== 0) await hostCmd(['sh', '-c', 'for f in /etc/sysctl.d/*.conf /etc/sysctl.conf; do [ -f "$f" ] && sysctl -p "$f"; done'], 30_000);
  return { ok: true };
}

/** POST /v1/advanced/thp — transparent huge pages mode (until reboot; the kernel has no persistent setting for it). */
export async function setThp(v: unknown): Promise<{ ok: true }> {
  const text = (await hostRead(THP))?.trim();
  if (!text) throw new AgentError(409, 'NOT_SUPPORTED', 'This kernel has no transparent huge pages');
  const options = text.replace(/[[\]]/g, '').split(/\s+/);
  if (typeof v !== 'string' || !options.includes(v)) throw bad('INVALID_INPUT', `Choose one of: ${options.join(', ')}`);
  await hostCmdOk(['sh', '-c', 'echo "$1" > "$2"', 'sh', v, THP]);
  return { ok: true };
}

/** POST /v1/advanced/cache/clear — write everything out, then drop the page cache, dentries and inodes. */
export async function dropCaches(): Promise<{ ok: true; freedBytes: number }> {
  const before = (await meminfo())?.cachedBytes ?? 0;
  await hostCmdOk(['sh', '-c', 'sync && echo 3 > /proc/sys/vm/drop_caches'], 120_000);
  return { ok: true, freedBytes: Math.max(0, before - ((await meminfo())?.cachedBytes ?? 0)) };
}
