// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../../host-cmd.js';
import { AgentError, bad, notFound } from '../../../http.js';
import { fstabAdd, fstabRemove } from '../../../storage/ops.js';
import { startHostTask } from '../../tasks.js';
import { isPartitionOf } from '../pool-members.js';
import { raidCandidates } from '../raid/overview.js';
import { listGroups, lvmInstalled } from './overview.js';
import { installTool } from '../../tools/actions.js';

const conflict = (message: string) => new AgentError(409, 'LVM_CONFLICT', message);
const ok = { ok: true } as const;
const NAME = /^[A-Za-z0-9_][A-Za-z0-9_.+-]{0,60}$/;
const MOUNT_ROOT = /^\/(mnt|media|srv)\/[A-Za-z0-9._@+-]+(\/[A-Za-z0-9._@+-]+)*$/;
const FS = ['ext4', 'xfs', 'btrfs'] as const;
const MiB = 1024 * 1024;

export const installLvm = (): Promise<HostTask> => installTool('lvm');

async function requireLvm() {
  if (!(await lvmInstalled())) throw new AgentError(422, 'NOT_INSTALLED', 'LVM is not installed on this server — install it first');
}

function name(raw: unknown, what: string): string {
  const v = typeof raw === 'string' ? raw.trim() : '';
  if (!NAME.test(v) || v === '.' || v === '..') throw bad('INVALID_INPUT', `${what}: letters, digits, "_", "-", "+" and "."`);
  return v;
}

async function group(raw: unknown) {
  await requireLvm();
  const g = (await listGroups()).find((x) => x.name === raw);
  if (!g) throw notFound('Volume group');
  return g;
}

async function volume(body: Record<string, unknown>) {
  const g = await group(body.group);
  const v = g.volumes.find((x) => x.name === body.volume);
  if (!v) throw notFound('Logical volume');
  return { g, v, uuid: g.uuids.get(v.name) ?? null };
}

async function candidate(device: unknown): Promise<string> {
  const c = (await raidCandidates()).find((x) => x.path === device);
  if (!c) throw bad('INVALID_DEVICE', `${typeof device === 'string' ? device.slice(0, 60) : 'That drive'} cannot be used: it holds the running system, is mounted, or is already in an array, pool or volume group`);
  return c.path;
}

/** A size in whole MiB (LVM rounds to its extents anyway); null means "everything that is free". */
function size(raw: unknown, what: string): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 4 * MiB) throw bad('INVALID_INPUT', `${what}: at least 4 MB`);
  return Math.floor(raw / MiB);
}

const settle = () => hostCmd(['udevadm', 'settle', '--timeout=10'], 15_000);

/** A new volume group from free drives. Everything on them is erased. */
export async function createGroup(body: Record<string, unknown>): Promise<{ name: string }> {
  await requireLvm();
  const n = name(body.name, 'name');
  const devices = Array.isArray(body.devices) ? [...new Set(body.devices.filter((d): d is string => typeof d === 'string'))] : [];
  if (!devices.length) throw bad('INVALID_INPUT', 'Choose at least one drive');
  for (const d of devices) await candidate(d);
  const clash = devices.find((d) => devices.some((o) => isPartitionOf(o, d)));
  if (clash) throw bad('INVALID_INPUT', `${clash} and one of its partitions were both chosen`);
  if ((await listGroups()).some((g) => g.name === n)) throw conflict(`A volume group named ${n} already exists`);
  for (const d of devices) await hostCmdOk(['wipefs', '-a', d], 60_000);
  await hostCmdOk(['vgcreate', '-y', n, ...devices], 120_000);
  await settle();
  return { name: n };
}

/** One more drive in the group: its space can then go to new or grown volumes. */
export async function extendGroup(body: Record<string, unknown>): Promise<typeof ok> {
  const g = await group(body.group);
  const dev = await candidate(body.device);
  await hostCmdOk(['wipefs', '-a', dev], 60_000);
  await hostCmdOk(['vgextend', '-y', g.name, dev], 120_000);
  return ok;
}

/** Take a drive out of the group; what it holds is moved to the others first (background task). */
export async function reduceGroup(body: Record<string, unknown>): Promise<HostTask> {
  const g = await group(body.group);
  const d = g.devices.find((x) => x.path === body.device);
  if (!d) throw bad('INVALID_DEVICE', `That drive is not in ${g.name}`);
  if (g.devices.length < 2) throw conflict(`${d.path} is the only drive of ${g.name} — delete the group instead`);
  const used = d.sizeBytes - d.freeBytes;
  const room = g.freeBytes - d.freeBytes;
  if (used > room) throw conflict(`The other drives of ${g.name} have too little free space to take what ${d.path} holds`);
  const move = used > 0 ? `pvmove -y '${d.path}' 2>&1 && ` : '';
  return startHostTask(`Remove ${d.path} from volume group ${g.name}`, `${move}vgreduce '${g.name}' '${d.path}' 2>&1 && pvremove -y '${d.path}' 2>&1 && udevadm trigger -c change '${d.path}' && echo "Done."`, 24 * 60 * 60_000);
}

/** Delete an empty group and free its drives. */
export async function deleteGroup(body: Record<string, unknown>): Promise<typeof ok> {
  const g = await group(body.group);
  if (g.system) throw conflict(`${g.name} holds the running system and cannot be deleted`);
  if (g.volumes.length) throw conflict(`${g.name} still holds ${g.volumes.length} volume${g.volumes.length === 1 ? '' : 's'} — delete them first`);
  await hostCmdOk(['vgremove', '-y', g.name], 60_000);
  for (const d of g.devices) {
    await hostCmd(['pvremove', '-y', d.path], 30_000);
    // udev is not told when a label goes: without this the drive would still be listed as an LVM member.
    await hostCmd(['udevadm', 'trigger', '-c', 'change', d.path], 15_000);
  }
  await settle();
  return ok;
}

/** A new volume, formatted and mounted when a file system is chosen. */
export async function createVolume(body: Record<string, unknown>): Promise<{ path: string; mountPoint: string | null }> {
  const g = await group(body.group);
  const n = name(body.name, 'name');
  if (g.volumes.some((v) => v.name === n)) throw conflict(`${g.name} already has a volume named ${n}`);
  const mib = size(body.sizeBytes, 'sizeBytes');
  if (mib !== null && mib * MiB > g.freeBytes) throw conflict(`${g.name} has less free space than that`);
  if (g.freeBytes < 4 * MiB) throw conflict(`${g.name} has no free space — add a drive to it first`);
  const fs = body.fsType === undefined || body.fsType === null ? null : FS.find((f) => f === body.fsType);
  if (fs === undefined) throw bad('INVALID_INPUT', `fsType: one of ${FS.join(', ')}, or none`);
  const mountPoint = fs ? (typeof body.mountPoint === 'string' && body.mountPoint.trim() ? body.mountPoint.trim() : `/mnt/${n}`).replace(/\/+$/, '') : null;
  if (mountPoint && (!MOUNT_ROOT.test(mountPoint) || mountPoint.includes('..'))) throw bad('INVALID_MOUNT_POINT', 'Mount under /mnt, /media or /srv (e.g. /mnt/data)');
  if (mountPoint && (await hostCmd(['mountpoint', '-q', mountPoint])).code === 0) throw conflict(`Something is already mounted at ${mountPoint}`);

  const path = `/dev/${g.name}/${n}`;
  // -W y -Z y: an old signature where the volume lands must not be taken for its content.
  await hostCmdOk(['lvcreate', '-y', '-W', 'y', '-Z', 'y', '-n', n, ...(mib === null ? ['-l', '100%FREE'] : ['-L', `${mib}m`]), g.name], 120_000);
  await settle();
  if (fs && mountPoint) {
    try {
      await hostCmdOk(fs === 'ext4' ? ['mkfs.ext4', '-F', '-q', '-L', n.slice(0, 16), path] : fs === 'xfs' ? ['mkfs.xfs', '-f', '-q', '-L', n.slice(0, 12), path] : ['mkfs.btrfs', '-f', '-q', '-L', n, path], 600_000);
      await settle();
      const uuid = (await hostCmdOk(['blkid', '-s', 'UUID', '-o', 'value', path], 15_000)).trim();
      await hostCmdOk(['mkdir', '-p', mountPoint]);
      await hostCmdOk(['mount', path, mountPoint], 60_000);
      await fstabAdd(uuid, mountPoint, fs);
    } catch (e) {
      // Half a volume helps nobody: the space goes back to the group.
      await hostCmd(['lvremove', '-y', path], 60_000);
      throw e;
    }
  }
  return { path, mountPoint };
}

/** Make a volume larger; its file system grows with it, mounted or not. */
export async function extendVolume(body: Record<string, unknown>): Promise<typeof ok> {
  const { g, v } = await volume(body);
  if (v.snapshotOf) throw conflict(`${v.name} is a snapshot — its origin is the volume to grow`);
  const snaps = g.volumes.filter((x) => x.snapshotOf === v.name);
  if (snaps.length) throw conflict(`${v.name} has ${snaps.length === 1 ? 'a snapshot' : 'snapshots'} (${snaps.map((x) => x.name).join(', ')}), and LVM only grows such a volume while it is switched off — delete the snapshot${snaps.length === 1 ? '' : 's'} first`);
  const mib = size(body.addBytes, 'addBytes');
  if (g.freeBytes < 4 * MiB) throw conflict(`${g.name} has no free space — add a drive to it first`);
  if (mib !== null && mib * MiB > g.freeBytes) throw conflict(`${g.name} has less free space than that`);
  await hostCmdOk(['lvextend', '-y', ...(v.fsType && v.fsType !== 'swap' ? ['-r'] : []), ...(mib === null ? ['-l', '+100%FREE'] : ['-L', `+${mib}m`]), v.path], 600_000);
  return ok;
}

export async function mountVolume(body: Record<string, unknown>): Promise<{ mountPoint: string }> {
  const { v, uuid } = await volume(body);
  if (v.mountPoint) throw conflict(`${v.name} is already mounted at ${v.mountPoint}`);
  if (!v.fsType || v.fsType === 'swap') throw conflict(`${v.name} has no file system to mount`);
  const mountPoint = (typeof body.mountPoint === 'string' && body.mountPoint.trim() ? body.mountPoint.trim() : `/mnt/${v.name}`).replace(/\/+$/, '');
  if (!MOUNT_ROOT.test(mountPoint) || mountPoint.includes('..')) throw bad('INVALID_MOUNT_POINT', 'Mount under /mnt, /media or /srv (e.g. /mnt/data)');
  await hostCmdOk(['mkdir', '-p', mountPoint]);
  // A snapshot of an XFS volume carries the same id as its origin: it is mounted without the check for that, and not at start-up.
  await hostCmdOk(['mount', ...(v.snapshotOf && v.fsType === 'xfs' ? ['-o', 'nouuid'] : []), v.path, mountPoint], 60_000);
  if (!v.snapshotOf) await fstabAdd(uuid, mountPoint, v.fsType);
  return { mountPoint };
}

export async function unmountVolume(body: Record<string, unknown>): Promise<typeof ok> {
  const { v, uuid } = await volume(body);
  if (!v.mountPoint || v.mountPoint === 'swap') throw conflict(`${v.name} is not mounted`);
  if (v.system) throw conflict(`${v.mountPoint} is used by the running system and cannot be unmounted here.`);
  const r = await hostCmd(['umount', v.mountPoint], 60_000);
  if (r.code !== 0) throw conflict(/busy/i.test(r.err) ? `${v.mountPoint} is busy — close the files, shares and containers using it, then try again.` : r.err.trim() || 'umount failed');
  if (!v.snapshotOf) await fstabRemove(uuid);
  await hostCmd(['rmdir', v.mountPoint]);
  return ok;
}

/** Delete an unmounted volume (or a snapshot). What it stored is gone. */
export async function deleteVolume(body: Record<string, unknown>): Promise<typeof ok> {
  const { g, v, uuid } = await volume(body);
  if (v.system) throw conflict(`${v.name} holds the running system and cannot be deleted`);
  if (v.mountPoint) throw conflict(`${v.name} is ${v.mountPoint === 'swap' ? 'in use as swap' : `mounted at ${v.mountPoint}`} — unmount it first`);
  const snaps = g.volumes.filter((x) => x.snapshotOf === v.name);
  if (snaps.length) throw conflict(`${v.name} has the snapshot${snaps.length === 1 ? '' : 's'} ${snaps.map((s) => s.name).join(', ')} — delete ${snaps.length === 1 ? 'it' : 'them'} first`);
  await hostCmdOk(['lvremove', '-y', v.path], 120_000);
  if (!v.snapshotOf) await fstabRemove(uuid);
  return ok;
}

/** Keep the volume as it is now. The snapshot only needs room for what changes afterwards. */
export async function snapshotVolume(body: Record<string, unknown>): Promise<{ name: string }> {
  const { g, v } = await volume(body);
  if (v.snapshotOf) throw conflict(`${v.name} is itself a snapshot`);
  const mib = size(body.sizeBytes, 'sizeBytes') ?? Math.max(4, Math.floor(Math.min(g.freeBytes, v.sizeBytes / 5) / MiB));
  if (mib * MiB > g.freeBytes || g.freeBytes < 4 * MiB) throw conflict(`${g.name} has too little free space for a snapshot — add a drive to it first`);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const n = typeof body.name === 'string' && body.name.trim() ? name(body.name, 'name') : `${v.name}-snap-${stamp}`;
  if (g.volumes.some((x) => x.name === n)) throw conflict(`${g.name} already has a volume named ${n}`);
  await hostCmdOk(['lvcreate', '-y', '-s', '-n', n, '-L', `${mib}m`, v.path], 120_000);
  return { name: n };
}

/** Put the origin back to the snapshot, which is used up by it. Every change since is lost. */
export async function rollbackSnapshot(body: Record<string, unknown>): Promise<typeof ok> {
  const { g, v } = await volume(body);
  if (!v.snapshotOf) throw conflict(`${v.name} is not a snapshot`);
  const origin = g.volumes.find((x) => x.name === v.snapshotOf);
  if (origin?.system) throw conflict(`${origin.name} holds the running system — it can only be rolled back from a rescue system`);
  if (origin?.mountPoint) throw conflict(`${origin.name} is mounted at ${origin.mountPoint} — unmount it first`);
  if (v.mountPoint) throw conflict(`${v.name} is mounted at ${v.mountPoint} — unmount it first`);
  await hostCmdOk(['lvconvert', '-y', '--merge', v.path], 600_000);
  return ok;
}
