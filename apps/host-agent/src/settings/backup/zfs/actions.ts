// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask, ZfsLayout, ZfsPool } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../../host-cmd.js';
import { AgentError, bad, notFound } from '../../../http.js';
import { isPartitionOf } from '../pool-members.js';
import { raidCandidates } from '../raid/overview.js';
import { forgetImportable, listPools, zfsInstalled } from './overview.js';
import { installTool } from '../../tools/actions.js';

const conflict = (message: string) => new AgentError(409, 'ZFS_CONFLICT', message);
const ok = { ok: true } as const;

const MIN: Record<ZfsLayout, number> = { stripe: 1, mirror: 2, raidz1: 3, raidz2: 4, raidz3: 5 };
const LABEL: Record<ZfsLayout, string> = { stripe: 'A stripe', mirror: 'A mirror', raidz1: 'RAID-Z1', raidz2: 'RAID-Z2', raidz3: 'RAID-Z3' };
const POOL_NAME = /^[A-Za-z][A-Za-z0-9_.-]{0,40}$/;
const RESERVED = /^(mirror|raidz|draid|spare|log|cache|special|dedup|c\d)/;
const PART = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,60}$/;
const MOUNT_ROOT = /^\/(mnt|media|srv)\/[A-Za-z0-9._@+-]+(\/[A-Za-z0-9._@+-]+)*$/;
const COMPRESSION = ['on', 'off', 'lz4', 'zstd', 'gzip'];

export const installZfs = (): Promise<HostTask> =>
  installTool('zfs');

async function requireZfs() {
  if (!(await zfsInstalled())) throw new AgentError(422, 'NOT_INSTALLED', 'ZFS is not installed on this server — install it first');
}

async function pool(name: unknown): Promise<ZfsPool> {
  if (typeof name !== 'string' || !POOL_NAME.test(name)) throw bad('INVALID_INPUT', 'pool: the name of a pool');
  await requireZfs();
  const p = (await listPools()).find((x) => x.name === name);
  if (!p) throw notFound('ZFS pool');
  return p;
}

/** A free drive from the live list — nothing else is ever handed to zpool. */
async function candidate(device: unknown): Promise<string> {
  const c = (await raidCandidates()).find((x) => x.path === device);
  if (!c) throw bad('INVALID_DEVICE', `${typeof device === 'string' ? device.slice(0, 60) : 'That drive'} cannot be used: it holds the running system, is mounted, or is already in an array or pool`);
  return c.path;
}

function member(p: ZfsPool, device: unknown) {
  const m = p.devices.find((d) => d.name === device);
  if (!m) throw bad('INVALID_DEVICE', `That drive is not in ${p.name}`);
  return m;
}

const settle = () => hostCmd(['udevadm', 'settle', '--timeout=10'], 15_000);

/** Build a pool from free drives. Everything on them is erased. */
export async function createPool(body: Record<string, unknown>): Promise<{ name: string; mountPoint: string }> {
  await requireZfs();
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!POOL_NAME.test(name) || RESERVED.test(name)) throw bad('INVALID_INPUT', 'name: letters, digits, "-", "_" and "."; it starts with a letter and is not a word ZFS keeps for itself (mirror, raidz, spare, log…)');
  const layout = (Object.keys(MIN) as ZfsLayout[]).find((l) => l === body.layout);
  if (!layout) throw bad('INVALID_INPUT', `layout: one of ${Object.keys(MIN).join(', ')}`);
  const devices = Array.isArray(body.devices) ? [...new Set(body.devices.filter((d): d is string => typeof d === 'string'))] : [];
  if (devices.length < MIN[layout]) throw bad('INVALID_INPUT', `${LABEL[layout]} needs at least ${MIN[layout]} drive${MIN[layout] === 1 ? '' : 's'}`);
  const mountPoint = (typeof body.mountPoint === 'string' && body.mountPoint.trim() ? body.mountPoint.trim() : `/mnt/${name}`).replace(/\/+$/, '');
  if (!MOUNT_ROOT.test(mountPoint) || mountPoint.includes('..')) throw bad('INVALID_MOUNT_POINT', 'Mount under /mnt, /media or /srv (e.g. /mnt/tank)');
  for (const d of devices) await candidate(d);
  // A drive and one of its own partitions would be the same disk twice.
  const clash = devices.find((d) => devices.some((o) => isPartitionOf(o, d)));
  if (clash) throw bad('INVALID_INPUT', `${clash} and one of its partitions were both chosen`);
  if ((await listPools()).some((p) => p.name === name)) throw conflict(`A pool named ${name} already exists`);

  for (const d of devices) await hostCmdOk(['wipefs', '-a', d], 60_000);
  await hostCmdOk(['zpool', 'create', '-f', '-o', 'ashift=12', '-O', 'compression=lz4', '-m', mountPoint, name, ...(layout === 'stripe' ? [] : [layout]), ...devices], 180_000);
  await settle();
  forgetImportable();
  return { name, mountPoint };
}

/** Destroy the pool and clear its drives' ZFS marks. What was stored on it is gone. */
export async function destroyPool(body: Record<string, unknown>): Promise<typeof ok> {
  const p = await pool(body.pool);
  if (p.system) throw conflict(`${p.name} holds the running system and cannot be destroyed`);
  const r = await hostCmd(['zpool', 'destroy', p.name], 120_000);
  if (r.code !== 0) throw conflict(/busy/i.test(r.err) ? `${p.name} is busy — close the files, shares and containers using it, then try again.` : r.err.trim() || 'zpool destroy failed');
  for (const d of p.devices) if (d.name.startsWith('/dev/')) await hostCmd(['zpool', 'labelclear', '-f', d.name], 30_000);
  // The folders the datasets were mounted on, deepest first (rmdir only removes empty ones).
  for (const mp of p.datasets.map((d) => d.mountPoint).filter((m): m is string => !!m && MOUNT_ROOT.test(m)).sort((a, b) => b.length - a.length)) await hostCmd(['rmdir', mp]);
  await settle();
  forgetImportable();
  return ok;
}

/** Read every block and repair what a second copy can repair. Progress shows on the pool. */
export async function scrubPool(body: Record<string, unknown>): Promise<typeof ok> {
  const p = await pool(body.pool);
  if (body.stop === true) {
    if (p.busy !== 'scrub') throw conflict(`No scrub is running on ${p.name}`);
    await hostCmdOk(['zpool', 'scrub', '-s', p.name], 30_000);
    return ok;
  }
  if (p.busy) throw conflict(`${p.name} is busy with a ${p.busy} — wait for it to finish`);
  await hostCmdOk(['zpool', 'scrub', p.name], 30_000);
  return ok;
}

/** Forget the error counts, after the cause (a cable, a replaced drive) was dealt with. */
export async function clearPool(body: Record<string, unknown>): Promise<typeof ok> {
  const p = await pool(body.pool);
  await hostCmdOk(['zpool', 'clear', p.name], 60_000);
  return ok;
}

/**
 * Add a free drive: as a second copy of a drive that is there ("mirror"), in
 * place of one ("replace"), as a spare, or as more space on a pool without
 * redundancy ("stripe").
 */
export async function addDevice(body: Record<string, unknown>): Promise<typeof ok> {
  const p = await pool(body.pool);
  const dev = await candidate(body.device);
  const as = body.as;
  if (as !== 'mirror' && as !== 'replace' && as !== 'spare' && as !== 'stripe') throw bad('INVALID_INPUT', 'as: mirror, replace, spare or stripe');
  if (as === 'stripe' && p.devices.some((d) => d.role === 'data' && d.group !== 'stripe')) throw conflict(`${p.name} keeps copies of its data; one more drive on its own would have none. Add it as a spare, or build a new pool.`);
  if (as === 'mirror' || as === 'replace') {
    const t = member(p, body.target);
    if (t.role !== 'data') throw conflict(`${t.name} is a ${t.role} drive of ${p.name}`);
    if (as === 'mirror' && /^raidz|^draid/.test(t.group)) throw conflict(`${t.name} is in a ${t.group.replace(/-\d+$/, '').toUpperCase()} group, which cannot take a mirror — replace the drive or add a spare instead.`);
  }
  await hostCmdOk(['wipefs', '-a', dev], 60_000);
  const args = as === 'mirror' ? ['attach', '-f', p.name, String(body.target), dev] : as === 'replace' ? ['replace', '-f', p.name, String(body.target), dev] : as === 'spare' ? ['add', '-f', p.name, 'spare', dev] : ['add', '-f', p.name, dev];
  await hostCmdOk(['zpool', ...args], 180_000);
  await settle();
  // The drive that was replaced keeps its mark and would show up as a second, broken copy of the pool: clear it once the copy is done.
  if (as === 'replace' && String(body.target).startsWith('/dev/')) void hostCmd(['sh', '-c', 'zpool wait -t replace "$1"; zpool labelclear -f "$2"', 'sh', p.name, String(body.target)], 24 * 60 * 60_000).then(forgetImportable);
  return ok;
}

/** Take a drive out: one side of a mirror, a spare, a log or cache drive. Its ZFS mark is cleared. */
export async function removeDevice(body: Record<string, unknown>): Promise<typeof ok> {
  const p = await pool(body.pool);
  const m = member(p, body.device);
  if (m.role === 'data') {
    if (!m.group.startsWith('mirror')) throw conflict(m.group === 'stripe' ? `${m.name} holds part of ${p.name}'s data with no second copy — it cannot be taken out.` : `A drive cannot be taken out of a ${m.group.replace(/-\d+$/, '').toUpperCase()} group — replace it instead.`);
    const healthy = p.devices.filter((d) => d.group === m.group && d.state === 'ONLINE' && d.name !== m.name);
    if (!healthy.length) throw conflict(`${m.name} holds the last working copy in ${m.group} — it cannot be taken out.`);
    await hostCmdOk(['zpool', 'detach', p.name, m.name], 60_000);
  } else {
    await hostCmdOk(['zpool', 'remove', p.name, m.name], 60_000);
  }
  if (m.name.startsWith('/dev/')) await hostCmd(['zpool', 'labelclear', '-f', m.name], 30_000);
  return ok;
}

/** Stop using a drive (before pulling it out), or use it again. */
export async function setDeviceOnline(body: Record<string, unknown>): Promise<typeof ok> {
  const p = await pool(body.pool);
  const m = member(p, body.device);
  if (m.role !== 'data') throw conflict(`${m.name} is a ${m.role} drive`);
  if (body.online === true) await hostCmdOk(['zpool', 'online', p.name, m.name], 60_000);
  else {
    const r = await hostCmd(['zpool', 'offline', p.name, m.name], 60_000);
    if (r.code !== 0) throw conflict(/no valid replicas/.test(r.err) ? `${p.name} has no other copy of what is on ${m.name} — it cannot be switched off.` : r.err.trim() || 'zpool offline failed');
  }
  return ok;
}

/** Detach the pool cleanly so its drives can move to another server. */
export async function exportPool(body: Record<string, unknown>): Promise<typeof ok> {
  const p = await pool(body.pool);
  if (p.system) throw conflict(`${p.name} holds the running system and cannot be exported`);
  const r = await hostCmd(['zpool', 'export', p.name], 120_000);
  if (r.code !== 0) throw conflict(/busy/i.test(r.err) ? `${p.name} is busy — close the files, shares and containers using it, then try again.` : r.err.trim() || 'zpool export failed');
  forgetImportable();
  return ok;
}

/** Bring a pool found on the drives into use, by its numeric id. */
export async function importPool(body: Record<string, unknown>): Promise<typeof ok> {
  await requireZfs();
  if (typeof body.id !== 'string' || !/^\d{1,24}$/.test(body.id)) throw bad('INVALID_INPUT', 'id: the pool id');
  await hostCmdOk(['zpool', 'import', ...(body.force === true ? ['-f'] : []), body.id], 180_000);
  forgetImportable();
  return ok;
}

// ── Datasets ──

async function dataset(name: unknown) {
  if (typeof name !== 'string' || !name.split('/').every((s) => PART.test(s))) throw bad('INVALID_INPUT', 'dataset: a name like tank/photos');
  const p = await pool(name.split('/')[0]);
  const d = p.datasets.find((x) => x.name === name);
  if (!d) throw notFound('Dataset');
  return { p, d };
}

function props(body: Record<string, unknown>): string[] {
  const out: string[] = [];
  if (body.compression !== undefined) {
    if (!COMPRESSION.includes(body.compression as string)) throw bad('INVALID_INPUT', `compression: one of ${COMPRESSION.join(', ')}`);
    out.push(`compression=${body.compression as string}`);
  }
  if (body.quotaBytes !== undefined) {
    const q = body.quotaBytes;
    if (q !== null && (typeof q !== 'number' || !Number.isInteger(q) || q < 1024 * 1024)) throw bad('INVALID_INPUT', 'quotaBytes: at least 1 MB, or null for no limit');
    out.push(`quota=${q === null ? 'none' : q}`);
  }
  return out;
}

/** A new dataset: its own folder in the pool, with its own limit, compression and snapshots. */
export async function createDataset(body: Record<string, unknown>): Promise<{ name: string }> {
  const { d: parent } = await dataset(body.parent);
  if (typeof body.name !== 'string' || !PART.test(body.name)) throw bad('INVALID_INPUT', 'name: letters, digits, "-", "_", "." and ":"');
  const name = `${parent.name}/${body.name}`;
  await hostCmdOk(['zfs', 'create', ...props(body).flatMap((p) => ['-o', p]), name], 60_000);
  return { name };
}

export async function updateDataset(body: Record<string, unknown>): Promise<typeof ok> {
  const { d } = await dataset(body.dataset);
  for (const p of props(body)) await hostCmdOk(['zfs', 'set', p, d.name], 60_000);
  return ok;
}

/** Destroy a dataset with everything in and under it, its snapshots included. */
export async function destroyDataset(body: Record<string, unknown>): Promise<typeof ok> {
  const { p, d } = await dataset(body.dataset);
  if (d.name === p.name) throw conflict(`${d.name} is the pool itself — destroy the pool instead`);
  const r = await hostCmd(['zfs', 'destroy', '-r', d.name], 120_000);
  if (r.code !== 0) throw conflict(/busy/i.test(r.err) ? `${d.name} is busy — close the files, shares and containers using it, then try again.` : r.err.trim() || 'zfs destroy failed');
  return ok;
}

// ── Snapshots ──

async function snapshot(name: unknown) {
  if (typeof name !== 'string' || !name.includes('@')) throw bad('INVALID_INPUT', 'snapshot: a name like tank/photos@monday');
  const { p } = await dataset(name.split('@')[0]);
  const s = p.snapshots.find((x) => x.name === name);
  if (!s) throw notFound('Snapshot');
  return s;
}

/** Keep the dataset as it is now; takes a moment and no space until files change. */
export async function createSnapshot(body: Record<string, unknown>): Promise<{ name: string }> {
  const { d } = await dataset(body.dataset);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const label = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : `manual-${stamp}`;
  if (!PART.test(label)) throw bad('INVALID_INPUT', 'name: letters, digits, "-", "_", "." and ":"');
  const name = `${d.name}@${label}`;
  await hostCmdOk(['zfs', 'snapshot', ...(body.recursive === true ? ['-r'] : []), name], 60_000);
  return { name };
}

/** Put the dataset back to the snapshot. Later snapshots and every change since are lost. */
export async function rollbackSnapshot(body: Record<string, unknown>): Promise<typeof ok> {
  const s = await snapshot(body.snapshot);
  await hostCmdOk(['zfs', 'rollback', '-r', s.name], 300_000);
  return ok;
}

export async function destroySnapshot(body: Record<string, unknown>): Promise<typeof ok> {
  const s = await snapshot(body.snapshot);
  await hostCmdOk(['zfs', 'destroy', s.name], 120_000);
  return ok;
}
