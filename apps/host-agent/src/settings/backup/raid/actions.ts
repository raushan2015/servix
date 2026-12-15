// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask, RaidLevel } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../../host-cmd.js';
import { hostRead, hostStat, hostWhich, hostWrite } from '../../../host-fs.js';
import { AgentError, bad, notFound } from '../../../http.js';
import { isPartitionOf } from '../pool-members.js';
import { MIN_DRIVES, canLoseDrive, withArrayLine } from './detail.js';
import { listArrays, raidCandidates } from './overview.js';
import { installTool } from '../../tools/actions.js';

const conflict = (message: string) => new AgentError(409, 'RAID_CONFLICT', message);
const LEVELS: RaidLevel[] = ['raid0', 'raid1', 'raid5', 'raid6', 'raid10'];

export const installMdadm = (): Promise<HostTask> => installTool('mdadm');

async function requireMdadm() {
  if (!(await hostWhich('mdadm'))) throw new AgentError(422, 'NOT_INSTALLED', 'mdadm is not installed on this server — install it first');
}

async function array(name: unknown) {
  if (typeof name !== 'string' || !/^md[A-Za-z0-9_]+$/.test(name)) throw bad('INVALID_INPUT', 'array: a name like md0');
  await requireMdadm();
  const a = (await listArrays()).find((x) => x.name === name);
  if (!a) throw notFound('RAID array');
  return a;
}

/** A free drive or partition from the live list — nothing else is ever handed to mdadm. */
async function candidate(device: unknown) {
  const c = (await raidCandidates()).find((x) => x.path === device);
  if (!c) throw bad('INVALID_DEVICE', `${typeof device === 'string' ? device.slice(0, 60) : 'That drive'} cannot be used: it holds the running system, is mounted, or is already in an array`);
  return c;
}

/** Debian keeps it in /etc/mdadm, everyone else in /etc. */
async function confPath(): Promise<string> {
  if (await hostStat('/etc/mdadm/mdadm.conf')) return '/etc/mdadm/mdadm.conf';
  if (await hostStat('/etc/mdadm.conf')) return '/etc/mdadm.conf';
  return (await hostStat('/etc/mdadm')) ? '/etc/mdadm/mdadm.conf' : '/etc/mdadm.conf';
}

/** Keep mdadm.conf in step, so the array comes back under the same name after a reboot. */
async function recordArray(uuid: string | null, line: string | null) {
  if (!uuid) return;
  const path = await confPath();
  const cur = (await hostRead(path)) ?? '';
  const next = withArrayLine(cur, uuid, line);
  if (next !== cur) await hostWrite(path, next);
}

/** Build a new array from free drives. Everything on them is erased. */
export async function createArray(body: Record<string, unknown>): Promise<{ name: string }> {
  await requireMdadm();
  const level = LEVELS.find((l) => l === body.level);
  if (!level) throw bad('INVALID_INPUT', `level: one of ${LEVELS.join(', ')}`);
  const devices = Array.isArray(body.devices) ? [...new Set(body.devices.filter((d): d is string => typeof d === 'string'))] : [];
  const min = MIN_DRIVES[level]!;
  if (devices.length < min) throw bad('INVALID_INPUT', `${level.replace('raid', 'RAID ')} needs at least ${min} drives`);
  if (level === 'raid10' && devices.length % 2) throw bad('INVALID_INPUT', 'RAID 10 needs an even number of drives');
  for (const d of devices) await candidate(d);
  // A drive and one of its own partitions would be the same disk twice.
  const clash = devices.find((d) => devices.some((o) => isPartitionOf(o, d)));
  if (clash) throw bad('INVALID_INPUT', `${clash} and one of its partitions were both chosen`);

  const used = new Set((await listArrays()).map((a) => a.name));
  let n = 0;
  while (used.has(`md${n}`) || (await hostStat(`/dev/md${n}`))) n++;
  const name = `md${n}`;
  for (const d of devices) await hostCmdOk(['wipefs', '-a', d], 60_000);
  await hostCmdOk(['mdadm', '--create', `/dev/${name}`, '--run', '--metadata=1.2', `--level=${level.replace('raid', '')}`, `--raid-devices=${devices.length}`, ...devices], 120_000);
  await hostCmd(['udevadm', 'settle', '--timeout=10'], 15_000);
  const brief = await hostCmd(['mdadm', '--detail', '--brief', `/dev/${name}`], 15_000);
  const uuid = /UUID=(\S+)/.exec(brief.out)?.[1] ?? null;
  // The first build of a RAID 5 runs with one drive as a "spare"; that count must not stay in the file.
  await recordArray(uuid, brief.out.trim().split('\n')[0]?.replace(/\s+spares=\d+/, '') ?? null);
  return { name };
}

/** Add a free drive: it replaces a missing one (the rebuild starts by itself) or waits as a spare. */
export async function addMember(body: Record<string, unknown>): Promise<{ ok: true }> {
  const a = await array(body.array);
  const c = await candidate(body.device);
  if (a.level === 'raid0') throw conflict('RAID 0 has no spare drives; a larger array has to be built again');
  await hostCmdOk(['wipefs', '-a', c.path], 60_000);
  await hostCmdOk(['mdadm', '--manage', a.path, '--add', c.path], 60_000);
  return { ok: true };
}

async function member(body: Record<string, unknown>) {
  const a = await array(body.array);
  const m = a.members.find((x) => x.device === body.device);
  if (!m) throw bad('INVALID_DEVICE', `That drive is not in ${a.name}`);
  return { a, m };
}

/** Mark a working drive as failed, before pulling it out. */
export async function failMember(body: Record<string, unknown>): Promise<{ ok: true }> {
  const { a, m } = await member(body);
  if (m.state === 'faulty') return { ok: true };
  if (m.state === 'active' && !canLoseDrive(a)) throw conflict(`${a.name} cannot lose another drive — its data would be gone. Add a replacement and let it rebuild first.`);
  await hostCmdOk(['mdadm', '--manage', a.path, '--fail', m.device], 60_000);
  return { ok: true };
}

/** Take a failed or spare drive out of the array and clear its RAID mark, so it is free again. */
export async function removeMember(body: Record<string, unknown>): Promise<{ ok: true }> {
  const { a, m } = await member(body);
  if (m.state === 'active' || m.state === 'rebuilding') throw conflict(`${m.device} is in use by ${a.name} — mark it as failed first`);
  await hostCmdOk(['mdadm', '--manage', a.path, '--remove', m.device], 60_000);
  await hostCmd(['mdadm', '--zero-superblock', m.device], 30_000);
  return { ok: true };
}

/** Read every block and compare the copies (a scrub). Runs in the kernel; progress shows on the array. */
export async function checkArray(body: Record<string, unknown>): Promise<{ ok: true }> {
  const a = await array(body.array);
  if (a.level === 'raid0') throw conflict('RAID 0 keeps no second copy to check against');
  if (a.status !== 'Healthy' || a.progress) throw conflict(`${a.name} is ${a.progress ? 'busy' : a.status.toLowerCase()} — a check runs on a healthy, idle array`);
  await hostCmdOk(['sh', '-c', 'echo check > "/sys/block/$1/md/sync_action"', 'sh', a.name], 15_000);
  return { ok: true };
}

/** Stop the array and clear its drives' RAID marks. What was stored on it is gone. */
export async function deleteArray(body: Record<string, unknown>): Promise<{ ok: true }> {
  const a = await array(body.array);
  if (a.system) throw conflict(`${a.name} holds the running system and cannot be deleted`);
  if (a.mountPoint) throw conflict(`${a.name} is mounted at ${a.mountPoint} — unmount it on the Storage page first`);
  await hostCmdOk(['mdadm', '--stop', a.path], 60_000);
  for (const m of a.members) await hostCmd(['mdadm', '--zero-superblock', m.device], 30_000);
  await recordArray(a.uuid, null);
  return { ok: true };
}
