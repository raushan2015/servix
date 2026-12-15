// Author: RAUSHAN KUMAR CHAUDHARY
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { DriveHealth, DriveKind, StorageDrive, StorageFreeRegion, StorageOverview, StoragePartition } from '@servix/types';
import { env } from '../env.js';
import { AgentError, notFound } from '../http.js';
import { hostCmd, hostCmdOk } from '../host-cmd.js';
import { smartReport } from './smart.js';

interface Blk {
  name: string;
  path: string;
  size: number;
  type: string;
  fstype: string | null;
  label: string | null;
  uuid: string | null;
  mountpoints: (string | null)[];
  model: string | null;
  serial: string | null;
  tran: string | null;
  rota: boolean;
  rm: boolean;
  hotplug: boolean;
  pttype: string | null;
  parttypename: string | null;
  partn: number | null;
  start: number | null;
  fsused: number | null;
  fsavail: number | null;
  children?: Blk[];
}

const COLUMNS = 'NAME,PATH,SIZE,TYPE,FSTYPE,LABEL,UUID,MOUNTPOINTS,MODEL,SERIAL,TRAN,ROTA,RM,HOTPLUG,PTTYPE,PARTTYPENAME,PARTN,START,FSUSED,FSAVAIL';
const SKIP = /^(ram|zram|sr|fd|nbd|md)\d/;
const MiB = 1024 * 1024;

/** Mounts the running system depends on: never formatted, wiped, deleted or unmounted from here. */
const SYSTEM_MOUNTS = ['/', '/boot', '/boot/efi', '/efi', '/usr', '/var', '/home', '/etc', '/opt', '/srv', '/var/lib/docker'];

/** A mount the system (or Servix itself, e.g. its app data) lives on. */
export function isSystemMount(mp: string | null | undefined): boolean {
  if (!mp) return false;
  if (mp === '[SWAP]' || SYSTEM_MOUNTS.includes(mp)) return true;
  const own = [env.stacksDir, env.stateDir];
  return own.some((p) => p === mp || p.startsWith(`${mp}/`));
}

/** An lsblk from before util-linux 2.39 (Debian 12, Ubuntu 22.04) knows neither PARTN nor, before 2.38, START: found out once, at the first call. */
let oldLsblk = false;

export async function lsblk(device?: string): Promise<Blk[]> {
  const run = (columns: string) => hostCmd(['lsblk', '-J', '-b', '-o', columns, ...(device ? [device] : [])]);
  let r = oldLsblk ? null : await run(COLUMNS);
  if (r && r.code !== 0 && /unknown column/i.test(r.err)) {
    oldLsblk = true;
    r = null;
  }
  if (r) {
    if (r.code !== 0) throw new AgentError(422, 'COMMAND_FAILED', `lsblk failed: ${r.err.trim().split('\n').slice(-1)[0] ?? ''}`);
    return (JSON.parse(r.out) as { blockdevices: Blk[] }).blockdevices;
  }
  // The same two facts from where lsblk itself reads them: the kernel's own files for each partition.
  const out = await hostCmdOk(['lsblk', '-J', '-b', '-o', COLUMNS.replace(',PARTN,START', ''), ...(device ? [device] : [])]);
  const sys = await hostCmd(['sh', '-c', 'for d in /sys/class/block/*; do [ -r "$d/partition" ] && echo "${d##*/} $(cat "$d/partition") $(cat "$d/start")"; done; true']);
  const parts = new Map(sys.out.split('\n').filter(Boolean).map((l) => l.split(' ')).map(([name, n, start]) => [name!, { partn: Number(n), start: Number(start) }]));
  const fill = (b: Blk): Blk => ({ ...b, partn: parts.get(b.name)?.partn ?? null, start: parts.get(b.name)?.start ?? null, ...(b.children ? { children: b.children.map(fill) } : {}) });
  return (JSON.parse(out) as { blockdevices: Blk[] }).blockdevices.map(fill);
}

const mounts = (b: Blk) => b.mountpoints.filter((m): m is string => !!m);
/** Snap packages are squashfs loop images — not drives. Attached disk images (losetup) are shown. */
const isSnapLoop = (b: Blk) => b.name.startsWith('loop') && (b.fstype === 'squashfs' || mounts(b).some((m) => m.startsWith('/snap/')));

/** Device-mapper names escape '-' as '--': 'ubuntu--vg-ubuntu--lv' → 'ubuntu-vg/ubuntu-lv'. */
const dmName = (n: string) => n.split('--').map((part) => part.replace(/-/g, '/')).join('-');

/** Everything mounted on a device or on volumes stacked on it (LVM, LUKS). */
function stack(b: Blk): { mount: string; via: string | null; used: number | null; avail: number | null; fs: string | null }[] {
  const own = mounts(b).map((m) => ({ mount: m, via: null, used: b.fsused, avail: b.fsavail, fs: b.fstype }));
  const deeper = (b.children ?? []).flatMap((c) => stack(c).map((s) => ({ ...s, via: s.via ?? dmName(c.name) })));
  return [...own, ...deeper];
}

// ── Friendly names (by serial, else by device) ──
const aliasFile = () => join(env.stateDir, 'storage-aliases.json');
async function aliases(): Promise<Record<string, string>> {
  try {
    return JSON.parse(await readFile(aliasFile(), 'utf8')) as Record<string, string>;
  } catch {
    return {};
  }
}
export async function setAlias(key: string, alias: string) {
  const all = await aliases();
  if (alias) all[key] = alias.slice(0, 60);
  else delete all[key];
  await mkdir(env.stateDir, { recursive: true });
  await writeFile(aliasFile(), JSON.stringify(all, null, 2));
}

/** A software RAID array (lsblk types it by level: raid1, raid5…). It is formatted and mounted like a drive. */
const isArray = (b: Blk) => /^md/.test(b.name) && /^(raid\d+|linear|md)$/.test(b.type);

function kindOf(b: Blk): { kind: DriveKind; typeLabel: string; iface: string } {
  const tran = (b.tran ?? '').toLowerCase();
  if (b.name.startsWith('nvme') || tran === 'nvme') return { kind: 'nvme', typeLabel: 'NVMe', iface: 'NVMe' };
  if (tran === 'usb') return { kind: 'usb', typeLabel: b.rota ? 'USB HDD' : 'USB SSD', iface: 'USB' };
  if (/^(vd|xvd)/.test(b.name) || tran === 'virtio') return { kind: 'virtual', typeLabel: 'Virtual', iface: 'VirtIO' };
  if (isArray(b)) return { kind: 'virtual', typeLabel: 'RAID array', iface: 'mdadm' };
  if (b.name.startsWith('loop')) return { kind: 'virtual', typeLabel: 'Disk image', iface: 'Loop' };
  if (b.name.startsWith('mmcblk')) return { kind: 'other', typeLabel: 'SD/eMMC', iface: 'MMC' };
  const iface = tran === 'sata' || tran === 'ata' ? 'SATA' : tran === 'sas' ? 'SAS' : tran ? tran.toUpperCase() : 'SCSI';
  return b.rota ? { kind: 'hdd', typeLabel: 'HDD', iface } : { kind: 'ssd', typeLabel: 'SSD', iface };
}

function freeRegions(disk: Blk, parts: StoragePartition[]): StorageFreeRegion[] {
  if (!disk.pttype) return [];
  const end = disk.size - MiB; // GPT backup header / alignment at the end
  const out: StorageFreeRegion[] = [];
  let cursor = MiB;
  for (const p of [...parts].sort((a, b) => a.startBytes - b.startBytes)) {
    if (p.startBytes - cursor >= 16 * MiB) out.push({ startBytes: cursor, sizeBytes: p.startBytes - cursor });
    cursor = Math.max(cursor, p.startBytes + p.sizeBytes);
  }
  if (end - cursor >= 16 * MiB) out.push({ startBytes: cursor, sizeBytes: end - cursor });
  return out;
}

function toPartition(p: Blk, swaps: Set<string>): StoragePartition {
  const s = stack(p);
  const primary = s.sort((a, b) => (a.mount === '/' ? -1 : b.mount === '/' ? 1 : a.mount.length - b.mount.length))[0];
  const swap = swaps.has(p.path);
  const mountPoint = primary ? (primary.mount === '[SWAP]' ? 'swap' : primary.mount) : swap ? 'swap' : null;
  return {
    name: p.name,
    path: p.path,
    number: p.partn,
    startBytes: (p.start ?? 0) * 512,
    sizeBytes: p.size,
    fsType: p.fstype,
    label: p.label,
    uuid: p.uuid,
    typeName: p.parttypename,
    mountPoint,
    via: primary?.via ?? null,
    mountedFs: primary?.fs ?? null,
    usedBytes: primary?.used ?? null,
    freeBytes: primary?.avail ?? null,
    system: swap || s.some((x) => isSystemMount(x.mount)),
  };
}

async function activeSwaps(): Promise<Set<string>> {
  const r = await hostCmd(['cat', '/proc/swaps']);
  return new Set(r.out.split('\n').slice(1).map((l) => l.split(/\s+/)[0]!).filter((d) => d.startsWith('/dev/')));
}

function health(passed: boolean | null, reallocated: number | null, pending: number | null): DriveHealth {
  if (passed === false) return 'failing';
  if (passed == null) return 'unknown';
  return (reallocated ?? 0) > 0 || (pending ?? 0) > 0 ? 'warning' : 'good';
}

export async function toDrive(disk: Blk, swaps: Set<string>, names: Record<string, string>, withSmart = true): Promise<StorageDrive> {
  const parts = (disk.children ?? []).filter((c) => c.type === 'part').map((c) => toPartition(c, swaps));
  // A filesystem straight on the disk (no partition table) shows as one pseudo-partition.
  const whole = !parts.length && disk.fstype ? toPartition({ ...disk, partn: null, start: 0, parttypename: null }, swaps) : null;
  const system = [...parts, ...(whole ? [whole] : [])].some((p) => p.system) || isSystemMount(mounts(disk)[0]);
  // Every partition on the system disk (boot loader, EFI…) is off limits too.
  const all = (whole ? [whole] : parts).map((p) => (system ? { ...p, system: true } : p));
  const { kind, typeLabel, iface } = kindOf(disk);
  const smart = withSmart && !isArray(disk) ? await smartReport(disk.name) : null;
  const mountPoints = all.map((p) => p.mountPoint).filter((m): m is string => !!m);
  const withFs = all.filter((p) => p.fsType && p.fsType !== 'swap');
  const mountedFs = withFs.filter((p) => p.mountPoint);
  return {
    name: disk.name,
    path: disk.path,
    model: disk.model?.trim() || null,
    serial: disk.serial?.trim() || null,
    alias: names[disk.serial ?? disk.name] ?? null,
    kind,
    typeLabel,
    interface: iface,
    internal: !(disk.tran === 'usb' || disk.hotplug || disk.rm),
    removable: disk.rm || disk.hotplug,
    sizeBytes: disk.size,
    partitionTable: disk.pttype,
    partitions: all,
    free: freeRegions(disk, parts),
    wholeDiskFs: whole ? disk.fstype : null,
    fileSystems: [...new Set(all.map((p) => p.fsType).filter((f): f is string => !!f))],
    mountPoints,
    status: !mountPoints.length ? 'not_mounted' : mountedFs.length < withFs.length ? 'partial' : 'mounted',
    health: smart ? health(smart.passed, smart.reallocatedSectors, smart.pendingSectors) : 'unknown',
    temperatureC: smart?.temperatureC ?? null,
    system,
  };
}

export async function listDrives(withSmart = true): Promise<StorageDrive[]> {
  const [blk, swaps, names] = await Promise.all([lsblk(), activeSwaps(), aliases()]);
  const disks = blk.filter((b) => (b.type === 'disk' || b.type === 'loop') && !SKIP.test(b.name) && !isSnapLoop(b) && b.size > 0);
  // Arrays hang under each of their member drives in lsblk's tree: take each one once.
  const arrays = new Map<string, Blk>();
  const walk = (b: Blk) => {
    if (isArray(b) && b.size > 0) arrays.set(b.name, { ...b, model: `Software ${b.type.replace(/^raid/, 'RAID ')}` });
    (b.children ?? []).forEach(walk);
  };
  blk.forEach(walk);
  const drives = await Promise.all([...disks, ...arrays.values()].map((d) => toDrive(d, swaps, names, withSmart)));
  // Real drives first (internal before external), disk images last.
  const rank = (d: StorageDrive) => (d.kind === 'virtual' ? 2 : d.internal ? 0 : 1);
  return drives.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, undefined, { numeric: true }));
}

export async function findDrive(name: unknown): Promise<StorageDrive> {
  const d = (await listDrives()).find((x) => x.name === name || x.path === name);
  if (!d) throw notFound('Drive');
  return d;
}

export async function overview(): Promise<StorageOverview> {
  const drives = await listDrives();
  // Used = what mounted filesystems report; free = the rest of the raw capacity.
  let used = 0;
  for (const d of drives) for (const p of d.partitions) used += p.usedBytes ?? 0;
  const capacity = drives.reduce((s, d) => s + d.sizeBytes, 0);
  const mountable = drives.filter((d) => d.fileSystems.some((f) => f !== 'swap'));
  return {
    summary: {
      totalDrives: drives.length,
      internal: drives.filter((d) => d.internal).length,
      external: drives.filter((d) => !d.internal).length,
      capacityBytes: capacity,
      usedBytes: used,
      freeBytes: Math.max(0, capacity - used),
      mounted: mountable.filter((d) => d.status !== 'not_mounted').length,
      mountable: mountable.length,
      healthy: drives.filter((d) => d.health === 'good').length,
    },
    drives,
    scannedAt: new Date().toISOString(),
  };
}
