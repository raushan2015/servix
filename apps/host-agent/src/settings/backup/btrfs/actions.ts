// Author: RAUSHAN KUMAR CHAUDHARY
import type { BtrfsProfile, BtrfsVolume, HostTask } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../../host-cmd.js';
import { AgentError, bad, notFound } from '../../../http.js';
import { fstabAdd, fstabRemove } from '../../../storage/ops.js';
import { startHostTask } from '../../tasks.js';
import { isPartitionOf } from '../pool-members.js';
import { raidCandidates } from '../raid/overview.js';
import { btrfsInstalled, listVolumes } from './overview.js';
import { installTool } from '../../tools/actions.js';

const conflict = (message: string) => new AgentError(409, 'BTRFS_CONFLICT', message);
const ok = { ok: true } as const;

/** Drives a profile needs, and the metadata profile that goes with it. */
export const PROFILES: Record<BtrfsProfile, { min: number; metadata: string }> = {
  single: { min: 1, metadata: 'raid1' },
  raid0: { min: 2, metadata: 'raid1' },
  raid1: { min: 2, metadata: 'raid1' },
  raid1c3: { min: 3, metadata: 'raid1c3' },
  raid10: { min: 4, metadata: 'raid10' },
  raid5: { min: 3, metadata: 'raid1' },
  raid6: { min: 4, metadata: 'raid1c3' },
};
const LABEL = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,60}$/;
const MOUNT_ROOT = /^\/(mnt|media|srv)\/[A-Za-z0-9._@+-]+(\/[A-Za-z0-9._@+-]+)*$/;
const SUBPATH = /^[A-Za-z0-9._@+-]+(\/[A-Za-z0-9._@+-]+)*$/;

export const installBtrfs = (): Promise<HostTask> => installTool('btrfs');

async function requireBtrfs() {
  if (!(await btrfsInstalled())) throw new AgentError(422, 'NOT_INSTALLED', 'The Btrfs tools are not installed on this server — install them first');
}

async function volume(uuid: unknown): Promise<BtrfsVolume> {
  if (typeof uuid !== 'string' || !/^[0-9a-f-]{36}$/i.test(uuid)) throw bad('INVALID_INPUT', 'uuid: the id of a volume');
  await requireBtrfs();
  const v = (await listVolumes()).find((x) => x.uuid === uuid);
  if (!v) throw notFound('Btrfs volume');
  return v;
}

const nameOf = (v: BtrfsVolume) => v.label ?? v.uuid.slice(0, 8);

async function mounted(uuid: unknown): Promise<BtrfsVolume & { mountPoint: string }> {
  const v = await volume(uuid);
  if (!v.mountPoint) throw conflict(`${nameOf(v)} is not mounted — mount it first`);
  return v as BtrfsVolume & { mountPoint: string };
}

async function candidate(device: unknown): Promise<string> {
  const c = (await raidCandidates()).find((x) => x.path === device);
  if (!c) throw bad('INVALID_DEVICE', `${typeof device === 'string' ? device.slice(0, 60) : 'That drive'} cannot be used: it holds the running system, is mounted, or is already in an array or pool`);
  return c.path;
}

function mountPointOf(raw: unknown, fallback: string): string {
  const mp = (typeof raw === 'string' && raw.trim() ? raw.trim() : fallback).replace(/\/+$/, '');
  if (!MOUNT_ROOT.test(mp) || mp.includes('..')) throw bad('INVALID_MOUNT_POINT', 'Mount under /mnt, /media or /srv (e.g. /mnt/data)');
  return mp;
}

function subPath(raw: unknown, name: string): string {
  if (typeof raw !== 'string' || !SUBPATH.test(raw) || raw.split('/').some((s) => s === '.' || s === '..') || raw.length > 200) throw bad('INVALID_INPUT', `${name}: a path inside the volume, like photos or snapshots/photos-monday`);
  return raw;
}

function profile(raw: unknown, drives: number): BtrfsProfile {
  const p = (Object.keys(PROFILES) as BtrfsProfile[]).find((x) => x === raw);
  if (!p) throw bad('INVALID_INPUT', `profile: one of ${Object.keys(PROFILES).join(', ')}`);
  if (drives < PROFILES[p].min) throw bad('INVALID_INPUT', `${p === 'single' ? 'A volume' : p.toUpperCase()} needs at least ${PROFILES[p].min} drive${PROFILES[p].min === 1 ? '' : 's'}`);
  return p;
}

/** Metadata is kept twice even on one drive ("dup"). */
const metadataFor = (p: BtrfsProfile, drives: number) => (drives === 1 ? 'dup' : PROFILES[p].metadata);

/** Build a volume from free drives and mount it. Everything on them is erased. */
export async function createVolume(body: Record<string, unknown>): Promise<{ uuid: string; mountPoint: string }> {
  await requireBtrfs();
  const label = typeof body.label === 'string' ? body.label.trim() : '';
  if (!LABEL.test(label)) throw bad('INVALID_INPUT', 'name: letters, digits, "-", "_" and "."');
  const devices = Array.isArray(body.devices) ? [...new Set(body.devices.filter((d): d is string => typeof d === 'string'))] : [];
  const p = profile(body.profile, devices.length);
  const mountPoint = mountPointOf(body.mountPoint, `/mnt/${label}`);
  for (const d of devices) await candidate(d);
  // A drive and one of its own partitions would be the same disk twice.
  const clash = devices.find((d) => devices.some((o) => isPartitionOf(o, d)));
  if (clash) throw bad('INVALID_INPUT', `${clash} and one of its partitions were both chosen`);
  if ((await listVolumes()).some((v) => v.label === label)) throw conflict(`A volume named ${label} already exists`);
  if ((await hostCmd(['mountpoint', '-q', mountPoint])).code === 0) throw conflict(`Something is already mounted at ${mountPoint}`);

  for (const d of devices) await hostCmdOk(['wipefs', '-a', d], 60_000);
  await hostCmdOk(['mkfs.btrfs', '-f', '-L', label, '-d', p, '-m', metadataFor(p, devices.length), ...devices], 300_000);
  await hostCmd(['udevadm', 'settle', '--timeout=10'], 15_000);
  await hostCmd(['btrfs', 'device', 'scan'], 30_000);
  const uuid = (await hostCmdOk(['blkid', '-s', 'UUID', '-o', 'value', devices[0]!], 15_000)).trim();
  await hostCmdOk(['mkdir', '-p', mountPoint]);
  await hostCmdOk(['mount', '-t', 'btrfs', devices[0]!, mountPoint], 60_000);
  await fstabAdd(uuid, mountPoint, 'btrfs');
  return { uuid, mountPoint };
}

export async function mountVolume(body: Record<string, unknown>): Promise<{ mountPoint: string }> {
  const v = await volume(body.uuid);
  if (v.mountPoint) throw conflict(`${nameOf(v)} is already mounted at ${v.mountPoint}`);
  const dev = v.devices.find((d) => d.path)?.path;
  if (!dev) throw conflict(`None of the drives of ${nameOf(v)} is connected`);
  const mountPoint = mountPointOf(body.mountPoint, `/mnt/${nameOf(v)}`);
  await hostCmd(['btrfs', 'device', 'scan'], 30_000);
  await hostCmdOk(['mkdir', '-p', mountPoint]);
  // With a drive gone the volume only mounts when told that this is expected.
  await hostCmdOk(['mount', '-t', 'btrfs', ...(v.missing ? ['-o', 'degraded'] : []), dev, mountPoint], 60_000);
  if (body.persist !== false) await fstabAdd(v.uuid, mountPoint, 'btrfs');
  return { mountPoint };
}

export async function unmountVolume(body: Record<string, unknown>): Promise<typeof ok> {
  const v = await mounted(body.uuid);
  if (v.system) throw conflict(`${v.mountPoint} is used by the running system and cannot be unmounted here.`);
  const r = await hostCmd(['umount', v.mountPoint], 60_000);
  if (r.code !== 0) throw conflict(/busy/i.test(r.err) ? `${v.mountPoint} is busy — close the files, shares and containers using it, then try again.` : r.err.trim() || 'umount failed');
  await fstabRemove(v.uuid);
  // The folder made for the mount goes with it (rmdir only removes an empty one).
  await hostCmd(['rmdir', v.mountPoint]);
  return ok;
}

/** Wipe every drive of an unmounted volume. What was stored on it is gone. */
export async function deleteVolume(body: Record<string, unknown>): Promise<typeof ok> {
  const v = await volume(body.uuid);
  if (v.system) throw conflict(`${nameOf(v)} holds the running system and cannot be deleted`);
  if (v.mountPoint) throw conflict(`${nameOf(v)} is mounted at ${v.mountPoint} — unmount it first`);
  for (const d of v.devices) if (d.path) await hostCmdOk(['wipefs', '-a', d.path], 60_000);
  await fstabRemove(v.uuid);
  await hostCmd(['udevadm', 'settle', '--timeout=10'], 15_000);
  return ok;
}

/** One more drive: more space at once; a balance afterwards spreads the data over it. */
export async function addDevice(body: Record<string, unknown>): Promise<typeof ok> {
  const v = await mounted(body.uuid);
  const dev = await candidate(body.device);
  await hostCmdOk(['wipefs', '-a', dev], 60_000);
  await hostCmdOk(['btrfs', 'device', 'add', '-f', dev, v.mountPoint], 120_000);
  return ok;
}

/** Take a drive out; what it holds is moved to the others first (background task). `device: 'missing'` drops a drive that is gone. */
export async function removeDevice(body: Record<string, unknown>): Promise<HostTask> {
  const v = await mounted(body.uuid);
  const gone = body.device === 'missing';
  if (gone ? !v.missing : !v.devices.some((d) => d.path === body.device)) throw bad('INVALID_DEVICE', `That drive is not in ${nameOf(v)}`);
  const left = v.devices.filter((d) => d.path).length - (gone ? 0 : 1);
  const need = Math.max(...(v.dataProfile ?? 'single').split('+').map((p) => PROFILES[p as BtrfsProfile]?.min ?? 1));
  if (left < need) throw conflict(`${(v.dataProfile ?? 'single').toUpperCase()} needs ${need} drives — add another drive first, or convert the volume to a profile that needs fewer.`);
  const dev = String(body.device);
  return startHostTask(`Remove ${gone ? 'the missing drive' : dev} from Btrfs volume ${nameOf(v)}`, `btrfs device remove '${dev}' '${v.mountPoint}' 2>&1 && ${gone ? 'true' : `wipefs -a '${dev}'`} && echo "Done."`, 24 * 60 * 60_000);
}

/** Put a free drive in the place of one in the volume, or of a missing one given by its number (background task). */
export async function replaceDevice(body: Record<string, unknown>): Promise<HostTask> {
  const v = await mounted(body.uuid);
  const dev = await candidate(body.device);
  const source = typeof body.devid === 'number' && Number.isInteger(body.devid) && body.devid > 0 ? String(body.devid) : v.devices.find((d) => d.path === body.target)?.path;
  if (!source) throw bad('INVALID_DEVICE', 'target: a drive of the volume, or devid: the number of the missing one');
  await hostCmdOk(['wipefs', '-a', dev], 60_000);
  return startHostTask(`Replace ${/^\d+$/.test(source) ? `drive ${source}` : source} with ${dev} in Btrfs volume ${nameOf(v)}`, `btrfs replace start -B -f '${source}' '${dev}' '${v.mountPoint}' 2>&1 && echo "Done."`, 24 * 60 * 60_000);
}

/** Read every block and repair what a second copy can repair. Runs in the kernel; progress shows on the volume. */
export async function scrubVolume(body: Record<string, unknown>): Promise<typeof ok> {
  const v = await mounted(body.uuid);
  if (body.stop === true) {
    if (v.busy !== 'scrub') throw conflict(`No scrub is running on ${nameOf(v)}`);
    await hostCmdOk(['btrfs', 'scrub', 'cancel', v.mountPoint], 60_000);
    return ok;
  }
  if (v.busy) throw conflict(`${nameOf(v)} is busy with a ${v.busy} — wait for it to finish`);
  await hostCmdOk(['btrfs', 'scrub', 'start', v.mountPoint], 60_000);
  return ok;
}

/** Spread the data evenly over the drives, or rewrite it in another profile (background task). */
export async function balanceVolume(body: Record<string, unknown>): Promise<HostTask> {
  const v = await mounted(body.uuid);
  if (v.busy) throw conflict(`${nameOf(v)} is busy with a ${v.busy} — wait for it to finish`);
  const drives = v.devices.filter((d) => d.path).length;
  const filters = body.profile === undefined ? ['--full-balance'] : (() => {
    const p = profile(body.profile, drives);
    return [`-dconvert=${p}`, `-mconvert=${metadataFor(p, drives)}`];
  })();
  const what = body.profile === undefined ? 'Balance' : `Convert to ${String(body.profile).toUpperCase()}:`;
  return startHostTask(`${what} Btrfs volume ${nameOf(v)}`, `btrfs balance start ${filters.join(' ')} '${v.mountPoint}' 2>&1`, 24 * 60 * 60_000);
}

// ── Subvolumes and snapshots ──

export async function createSubvolume(body: Record<string, unknown>): Promise<typeof ok> {
  const v = await mounted(body.uuid);
  const path = subPath(body.path, 'path');
  if (path.includes('/')) await hostCmdOk(['mkdir', '-p', `${v.mountPoint}/${path.slice(0, path.lastIndexOf('/'))}`]);
  await hostCmdOk(['btrfs', 'subvolume', 'create', `${v.mountPoint}/${path}`], 60_000);
  return ok;
}

/** A snapshot of a subvolume (or of the volume's top level when no source is given). */
export async function snapshotSubvolume(body: Record<string, unknown>): Promise<{ path: string }> {
  const v = await mounted(body.uuid);
  const source = body.source ? subPath(body.source, 'source') : '';
  if (source && !v.subvolumes.some((s) => s.path === source)) throw notFound('Subvolume');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const path = subPath(typeof body.path === 'string' && body.path.trim() ? body.path.trim() : `snapshots/${(source || 'volume').replace(/\//g, '-')}-${stamp}`, 'path');
  if (path.includes('/')) await hostCmdOk(['mkdir', '-p', `${v.mountPoint}/${path.slice(0, path.lastIndexOf('/'))}`]);
  await hostCmdOk(['btrfs', 'subvolume', 'snapshot', ...(body.readOnly === false ? [] : ['-r']), `${v.mountPoint}/${source}`.replace(/\/$/, ''), `${v.mountPoint}/${path}`], 60_000);
  return { path };
}

/** Delete a subvolume or snapshot with everything in it. */
export async function deleteSubvolume(body: Record<string, unknown>): Promise<typeof ok> {
  const v = await mounted(body.uuid);
  const path = subPath(body.path, 'path');
  const sub = v.subvolumes.find((s) => s.path === path);
  if (!sub) throw notFound('Subvolume');
  const inside = v.subvolumes.find((s) => s.path.startsWith(`${path}/`));
  if (inside) throw conflict(`${path} holds the subvolume ${inside.path} — delete that first`);
  await hostCmdOk(['btrfs', 'subvolume', 'delete', `${v.mountPoint}/${path}`], 120_000);
  return ok;
}
