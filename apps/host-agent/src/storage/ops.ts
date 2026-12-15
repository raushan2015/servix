// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes } from 'node:crypto';
import type { BenchmarkResult, ExecResult, FsInfo, MountContents, MountEntry, StorageDrive, StorageFsType, StoragePartition } from '@servix/types';
import { AgentError, bad, notFound } from '../http.js';
import { hostCmd, hostCmdOk } from '../host-cmd.js';
import { listDrives } from './inventory.js';
import { forgetSmart } from './smart.js';
import { poolMembers, UNLOCKED } from '../settings/backup/pool-members.js';

const MiB = 1024 * 1024;
const LONG = 10 * 60_000;
const FS_TYPES: StorageFsType[] = ['ext4', 'xfs', 'btrfs', 'exfat', 'vfat', 'ntfs'];
/** Where Servix mounts drives (and the only places it will). */
const MOUNT_ROOT = /^\/(mnt|media|srv)\/[A-Za-z0-9._@+ -]+(\/[A-Za-z0-9._@+ -]+)*$/;

const conflict = (message: string) => new AgentError(409, 'STORAGE_CONFLICT', message);

interface Target {
  drive: StorageDrive;
  part: StoragePartition | null;
}

/** Resolve '/dev/sdb' or '/dev/sdb1' against the live inventory (nothing else is accepted). */
async function target(device: unknown): Promise<Target> {
  if (typeof device !== 'string' || !/^\/dev\/[A-Za-z0-9._/-]+$/.test(device)) throw bad('INVALID_DEVICE', 'Choose a drive or partition');
  for (const drive of await listDrives(false)) {
    if (drive.path === device) return { drive, part: drive.wholeDiskFs ? drive.partitions[0]! : null };
    const part = drive.partitions.find((p) => p.path === device);
    if (part) return { drive, part };
  }
  throw notFound('Drive or partition');
}

const refreshTables = async (disk: string) => {
  await hostCmd(['partprobe', disk], 30_000);
  await hostCmd(['udevadm', 'settle', '--timeout=10'], 15_000);
};

/** Devices that belong to a running software RAID array ("md0 : active raid1 sdc[1] sdb[0]"). Pure (tested). */
export function raidMembers(mdstat: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const l of mdstat.split('\n')) {
    const m = /^(md\S+)\s*:\s*(.*)$/.exec(l);
    if (m) for (const dev of m[2]!.matchAll(/(\S+?)\[\d+\]/g)) out.set(dev[1]!, m[1]!);
  }
  return out;
}

/** The kernel would refuse with "Device or resource busy"; say which array holds it instead. */
async function guardRaid(paths: string[], what: string) {
  const members = raidMembers((await hostCmd(['cat', '/proc/mdstat'])).out);
  for (const p of paths) {
    const array = members.get(p.replace('/dev/', ''));
    if (array) throw conflict(`${p} is part of the RAID array ${array} — remove it from the array before ${what}.`);
  }
  // A ZFS member shows no mount point, and a Btrfs volume shows it on one of its drives only.
  const pools = await poolMembers();
  for (const p of paths) {
    const owner = pools.get(p);
    if (owner === UNLOCKED) throw conflict(`${p} is an encrypted drive that is unlocked — lock it (Storage › ⋮ › Encrypted drives) before ${what}.`);
    if (owner) throw conflict(`${p} is part of ${owner} — take it out there (Backup & Recovery › Manage RAID) before ${what}.`);
  }
}

async function guardDrive(d: StorageDrive, what: string) {
  if (d.system) throw conflict(`${d.path} holds the running system — ${what} is not allowed on it.`);
  const mounted = d.partitions.filter((p) => p.mountPoint);
  if (mounted.length) throw conflict(`Unmount ${mounted.map((p) => p.mountPoint).join(', ')} first.`);
  await guardRaid([d.path, ...d.partitions.map((p) => p.path)], what);
}

async function guardPartition(p: StoragePartition, what: string) {
  if (p.system) throw conflict(`${p.path} holds the running system — ${what} is not allowed on it.`);
  if (p.mountPoint) throw conflict(`${p.path} is mounted at ${p.mountPoint} — unmount it first.`);
  await guardRaid([p.path], what);
}

// ── Reads ──

export async function rescan(): Promise<{ ok: true }> {
  // New SATA/SAS drives appear after a SCSI host rescan; the loop takes no user input.
  const scan = (async () => {
    await hostCmd(['sh', '-c', 'for h in /sys/class/scsi_host/host*/scan; do echo "- - -" > "$h"; done 2>/dev/null; true'], 30_000);
    await hostCmd(['udevadm', 'trigger', '--subsystem-match=block'], 15_000);
    await hostCmd(['udevadm', 'settle', '--timeout=10'], 15_000);
  })();
  // A drive that has stopped answering holds its controller's scan for minutes; the list is shown without it.
  await Promise.race([scan, new Promise((r) => setTimeout(r, 20_000))]);
  forgetSmart();
  return { ok: true };
}

export async function fsInfo(device: unknown): Promise<FsInfo> {
  const { part } = await target(device);
  if (!part) throw bad('NOT_A_FILESYSTEM', 'Choose a partition');
  const base: FsInfo = { device: part.path, fsType: part.fsType, mountPoint: part.mountPoint, totalBytes: part.sizeBytes, usedBytes: part.usedBytes ?? 0, freeBytes: part.freeBytes ?? 0, inodes: null, inodesUsed: null };
  if (!part.mountPoint || part.mountPoint === 'swap') return base;
  const r = await hostCmd(['stat', '-f', '-c', '%b %f %a %S %c %d', part.mountPoint]);
  const [blocks, bfree, bavail, bsize, files, ffree] = r.out.trim().split(/\s+/).map(Number);
  if (r.code !== 0 || !blocks || !bsize) return base;
  return {
    ...base,
    totalBytes: blocks * bsize,
    usedBytes: (blocks - (bfree ?? 0)) * bsize,
    freeBytes: (bavail ?? 0) * bsize,
    inodes: files || null,
    inodesUsed: files ? files - (ffree ?? 0) : null,
  };
}

/** Top-level entries of a mounted filesystem (read-only listing). */
export async function mountContents(mountPoint: unknown, sub: unknown): Promise<MountContents> {
  const mounts = (await listDrives(false)).flatMap((d) => d.partitions.map((p) => p.mountPoint)).filter((m): m is string => !!m && m !== 'swap');
  if (typeof mountPoint !== 'string' || !mounts.includes(mountPoint)) throw notFound('Mount point');
  const rel = typeof sub === 'string' ? sub.replace(/^\/+|\/+$/g, '') : '';
  if (rel.split('/').some((s) => s === '..')) throw bad('INVALID_PATH', 'Invalid folder');
  const path = rel ? `${mountPoint.replace(/\/$/, '')}/${rel}` : mountPoint;
  const r = await hostCmd(['find', path, '-mindepth', '1', '-maxdepth', '1', '-xdev', '-printf', '%y\t%s\t%T@\t%f\n']);
  if (r.code !== 0 && !r.out) throw bad('LIST_FAILED', r.err.trim() || 'Could not list the folder');
  const rows = r.out
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t'))
    .map(([y, s, t, name]): MountEntry => ({ name: name!, type: y === 'd' ? 'folder' : y === 'l' ? 'link' : 'file', items: null, sizeBytes: y === 'f' ? Number(s) : null, modifiedAt: t ? new Date(Number(t) * 1000).toISOString() : null }))
    .sort((a, b) => (a.type === 'folder') === (b.type === 'folder') ? a.name.localeCompare(b.name) : a.type === 'folder' ? -1 : 1)
    .slice(0, 200);
  const dirs = rows.filter((e) => e.type === 'folder');
  if (dirs.length) {
    // Item counts in one call; paths travel as arguments, never inside the script.
    const c = await hostCmd(['sh', '-c', 'for d in "$@"; do find "$d" -mindepth 1 -maxdepth 1 2>/dev/null | head -n 10000 | wc -l; done', 'count', ...dirs.map((d) => `${path.replace(/\/$/, '')}/${d.name}`)], 20_000);
    c.out.split('\n').filter(Boolean).forEach((n, i) => (dirs[i]!.items = Number(n)));
  }
  return { mountPoint, path, entries: rows };
}

// ── Changes ──

export async function fstabAdd(uuid: string | null, mountPoint: string, fsType: string | null) {
  if (!uuid) return;
  const fstab = (await hostCmd(['cat', '/etc/fstab'])).out;
  if (fstab.split('\n').some((l) => l.trim().startsWith(`UUID=${uuid}`))) return;
  const line = `UUID=${uuid} ${mountPoint.replace(/ /g, '\\040')} ${fsType ?? 'auto'} defaults,nofail 0 ${fsType === 'ext4' || fsType === 'xfs' || fsType === 'btrfs' ? 2 : 0} # added by Servix`;
  await hostCmdOk(['sh', '-c', 'printf "%s\\n" "$1" >> /etc/fstab', 'fstab', line]);
}

export async function fstabRemove(uuid: string | null) {
  if (!uuid) return;
  // Only our own lines are removed.
  await hostCmd(['sed', '-i', `/^UUID=${uuid.replace(/[^A-Za-z0-9-]/g, '')} .*# added by Servix$/d`, '/etc/fstab']);
}

export async function mount(body: Record<string, unknown>): Promise<{ mountPoint: string }> {
  const { part } = await target(body.device);
  if (!part) throw bad('NOT_A_FILESYSTEM', 'Choose a partition to mount');
  if (part.mountPoint) throw conflict(`${part.path} is already mounted at ${part.mountPoint}.`);
  if (!part.fsType || ['swap', 'LVM2_member', 'crypto_LUKS', 'linux_raid_member'].includes(part.fsType)) throw bad('NOT_MOUNTABLE', `${part.path} has no mountable filesystem${part.fsType ? ` (${part.fsType})` : ''}.`);
  const fallback = `/mnt/disks/${(part.label || part.name).replace(/[^A-Za-z0-9._-]/g, '_')}`;
  const mountPoint = (typeof body.mountPoint === 'string' && body.mountPoint.trim() ? body.mountPoint.trim() : fallback).replace(/\/+$/, '');
  if (!MOUNT_ROOT.test(mountPoint) || mountPoint.includes('..')) throw bad('INVALID_MOUNT_POINT', 'Mount under /mnt, /media or /srv (e.g. /mnt/disks/data)');
  await hostCmdOk(['mkdir', '-p', mountPoint]);
  const opts = body.readOnly === true ? ['-o', 'ro'] : [];
  await hostCmdOk(['mount', ...opts, part.path, mountPoint], 60_000);
  if (body.persist === true) await fstabAdd(part.uuid, mountPoint, part.fsType);
  return { mountPoint };
}

export async function unmount(body: Record<string, unknown>): Promise<{ ok: true }> {
  const { part } = await target(body.device);
  if (!part?.mountPoint) throw conflict('That partition is not mounted.');
  if (part.system) throw conflict(`${part.mountPoint} is used by the running system and cannot be unmounted here.`);
  const r = await hostCmd(['umount', part.mountPoint], 60_000);
  if (r.code !== 0) throw conflict(/busy/i.test(r.err) ? `${part.mountPoint} is busy — close the files and containers using it, then try again.` : r.err.trim() || 'umount failed');
  if (body.forget === true) await fstabRemove(part.uuid);
  // Folders Servix made for mounts go away with them (rmdir only removes empty ones).
  if (part.mountPoint.startsWith('/mnt/disks/')) await hostCmd(['rmdir', part.mountPoint]);
  return { ok: true };
}

export function mkfsArgs(fsType: StorageFsType, device: string, label: string): string[] {
  const l = label.trim();
  switch (fsType) {
    case 'ext4':
      return ['mkfs.ext4', '-F', ...(l ? ['-L', l.slice(0, 16)] : []), device];
    case 'xfs':
      return ['mkfs.xfs', '-f', ...(l ? ['-L', l.slice(0, 12)] : []), device];
    case 'btrfs':
      return ['mkfs.btrfs', '-f', ...(l ? ['-L', l.slice(0, 255)] : []), device];
    case 'exfat':
      return ['mkfs.exfat', ...(l ? ['-L', l.slice(0, 15)] : []), device];
    case 'vfat':
      return ['mkfs.vfat', '-F', '32', ...(l ? ['-n', l.slice(0, 11).toUpperCase()] : []), device];
    case 'ntfs':
      return ['mkfs.ntfs', '-f', '-Q', ...(l ? ['-L', l.slice(0, 32)] : []), device];
  }
}

const fsTypeOf = (v: unknown): StorageFsType => {
  if (!FS_TYPES.includes(v as StorageFsType)) throw bad('INVALID_FS', `Choose a filesystem: ${FS_TYPES.join(', ')}`);
  return v as StorageFsType;
};
/** mkfs.xfs refuses anything under 300 MB, and says so above a page of its options: said here in one line, before anything is erased. */
function guardFsSize(fsType: StorageFsType, bytes: number, what: string) {
  if (fsType === 'xfs' && bytes < 300 * MiB) throw bad('TOO_SMALL', `XFS needs at least 300 MB, and ${what} has ${Math.floor(bytes / MiB)} MB — choose ext4 or another file system.`);
}

const labelOf = (v: unknown) => {
  const l = typeof v === 'string' ? v.trim() : '';
  if (l && !/^[A-Za-z0-9._ -]{1,32}$/.test(l)) throw bad('INVALID_LABEL', 'Labels use letters, digits, space, . _ - (max 32)');
  return l;
};

const notWritable = (disk: string, why: string) =>
  new AgentError(422, 'DRIVE_NOT_WRITABLE', `${disk} did not accept the write — the drive is failing or write-protected. Try another drive. (${why.slice(0, 200)})`);

/** Drives the kernel is still retrying a write on (path → since when): whatever touches them now would only wait behind it. */
const stuck = new Map<string, number>();

/** Refuses at once what would wait behind a write the drive never answered. Pure but for the clock. */
function guardStuck(device: unknown) {
  if (typeof device !== 'string' || !device) return;
  for (const [disk, since] of stuck) {
    if (!device.startsWith(disk) && !disk.startsWith(device)) continue;
    const min = Math.max(1, Math.round((Date.now() - since) / 60_000));
    throw new AgentError(409, 'DRIVE_NOT_ANSWERING', `${disk} has not answered a write for ${min} min — the drive is failing. Unplug it; nothing can be done on it until it answers or is removed.`);
  }
}

/**
 * A drive that refuses a write (worn-out or fake-size USB sticks, a write-protect switch) fails with the
 * kernel's "Input/output error" — after minutes, because the kernel retries first, and a program waiting
 * on such a write cannot be stopped; reads of the same drive wait behind it. So the answer is given after
 * `patienceMs` at the latest, and the drive is left alone until the program has ended.
 */
async function writing<T>(disk: string, patienceMs: number, work: () => Promise<T>): Promise<T> {
  guardStuck(disk);
  let timer: NodeJS.Timeout | undefined;
  const run = work();
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      stuck.set(disk, Date.now());
      // When the answer was already given, what the stuck program says in the end has no reader.
      void run.catch(() => undefined).finally(() => stuck.delete(disk));
      reject(notWritable(disk, `no answer from the drive in ${Math.round(patienceMs / 1000)} s`));
    }, patienceMs);
  });
  try {
    return await Promise.race([run, late]);
  } catch (e) {
    const why = e instanceof Error ? e.message : '';
    if (/Input\/output error|Read-only file system|\[stopped: SIG/i.test(why)) throw notWritable(disk, why.replace(/\s*\[stopped: SIG\w+\]/, ' did not finish'));
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** Looking a drive up reads it, which waits too when the drive has stopped answering. */
const reading = <T>(device: unknown, work: () => Promise<T>) => writing(typeof device === 'string' ? device : '', 30_000, work);

/**
 * Before a whole drive is formatted: one write to its last block, where the GPT keeps its second copy and
 * where worn or fake-size sticks fail first. Everything on the drive is about to be replaced anyway.
 */
async function proveWritable(disk: string) {
  const bytes = Number((await reading(disk, () => hostCmdOk(['blockdev', '--getsize64', disk]))).trim());
  if (!Number.isFinite(bytes) || bytes < 2 * MiB) return;
  // One block only: every block a bad drive refuses costs minutes of the kernel's retries.
  await writing(disk, 45_000, () => hostCmdOk(['dd', 'if=/dev/zero', `of=${disk}`, 'bs=4096', 'count=1', `seek=${Math.floor(bytes / 4096) - 1}`, 'oflag=direct', 'status=none'], 40_000));
}

/** The partition that appeared on a disk after a change. */
async function newPartition(disk: string, before: string[]): Promise<StoragePartition> {
  for (let i = 0; i < 10; i++) {
    const d = (await listDrives(false)).find((x) => x.path === disk);
    const p = d?.partitions.find((x) => !before.includes(x.path));
    if (p) return p;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new AgentError(500, 'PARTITION_NOT_FOUND', 'The partition was created but did not appear — rescan the drives.');
}

export async function createPartition(body: Record<string, unknown>): Promise<StoragePartition> {
  const { drive } = await reading(body.disk, () => target(body.disk));
  if (drive.system) throw conflict(`${drive.path} holds the running system — create partitions on another drive.`);
  await reading(drive.path, () => guardRaid([drive.path, ...drive.partitions.map((p) => p.path)], 'changing its partitions'));
  if (drive.wholeDiskFs) throw conflict(`${drive.path} has a filesystem on the whole disk — wipe it first.`);
  const fsType = body.fsType ? fsTypeOf(body.fsType) : null;
  const label = labelOf(body.label);
  if (!drive.partitionTable) {
    if (drive.partitions.length) throw conflict('The drive has no partition table but is in use.');
    await writing(drive.path, 45_000, () => hostCmdOk(['parted', '-s', drive.path, 'mklabel', 'gpt']));
    await refreshTables(drive.path);
  }
  const fresh = (await reading(drive.path, () => listDrives(false))).find((d) => d.path === drive.path)!;
  const region = [...fresh.free].sort((a, b) => b.sizeBytes - a.sizeBytes)[0];
  if (!region) throw conflict(`${drive.path} has no unallocated space.`);
  const startMiB = Math.ceil(region.startBytes / MiB);
  const maxMiB = Math.floor((region.startBytes + region.sizeBytes) / MiB);
  const want = typeof body.sizeMiB === 'number' && body.sizeMiB > 0 ? Math.floor(body.sizeMiB) : null;
  if (want && startMiB + want > maxMiB) throw bad('TOO_LARGE', `Only ${maxMiB - startMiB} MiB is free in the largest gap.`);
  const endMiB = want ? startMiB + want : maxMiB;
  if (fsType) guardFsSize(fsType, (endMiB - startMiB) * MiB, 'this partition');
  const before = fresh.partitions.map((p) => p.path);
  await writing(drive.path, 75_000, () => hostCmdOk(['parted', '-s', '-a', 'optimal', drive.path, 'mkpart', fresh.partitionTable === 'dos' ? 'primary' : (label || 'data').replace(/\s/g, '_'), `${startMiB}MiB`, `${endMiB}MiB`], 60_000));
  await refreshTables(drive.path);
  const part = await newPartition(drive.path, before);
  if (!fsType) return part;
  await writing(drive.path, LONG + 15_000, () => hostCmdOk(mkfsArgs(fsType, part.path, label), LONG));
  await refreshTables(drive.path);
  return (await target(part.path)).part ?? part;
}

export async function deletePartition(body: Record<string, unknown>): Promise<{ ok: true }> {
  const { drive, part } = await reading(body.device, () => target(body.device));
  if (!part || part.number == null) throw bad('NOT_A_PARTITION', 'Choose a partition');
  await reading(drive.path, () => guardPartition(part, 'deleting'));
  if (drive.system) throw conflict(`${drive.path} holds the running system — partitions on it are not changed here.`);
  await writing(drive.path, 75_000, async () => {
    await hostCmdOk(['wipefs', '-a', part.path]);
    await hostCmdOk(['parted', '-s', drive.path, 'rm', String(part.number)]);
    await refreshTables(drive.path);
  });
  return { ok: true };
}

/** Format a partition, or a whole drive (new GPT + one partition spanning it). */
export async function format(body: Record<string, unknown>): Promise<{ device: string }> {
  const t = await reading(body.device, () => target(body.device));
  const fsType = fsTypeOf(body.fsType);
  const label = labelOf(body.label);
  if (t.part && !t.drive.wholeDiskFs) {
    const part = t.part;
    guardFsSize(fsType, part.sizeBytes, part.path);
    await reading(t.drive.path, () => guardPartition(part, 'formatting'));
    await writing(t.drive.path, LONG + 15_000, async () => {
      await hostCmdOk(['wipefs', '-a', part.path]);
      await hostCmdOk(mkfsArgs(fsType, part.path, label), LONG);
    });
    await refreshTables(t.drive.path);
    return { device: part.path };
  }
  // The one partition starts after the first megabyte and ends before the table's second copy.
  guardFsSize(fsType, t.drive.sizeBytes - 2 * MiB, t.drive.path);
  await reading(t.drive.path, () => guardDrive(t.drive, 'formatting'));
  await proveWritable(t.drive.path);
  return writing(t.drive.path, LONG + 15_000, async () => {
    await wipeDisk(t.drive);
    await hostCmdOk(['parted', '-s', '-a', 'optimal', t.drive.path, 'mklabel', 'gpt', 'mkpart', (label || 'data').replace(/\s/g, '_'), '1MiB', '100%'], 60_000);
    await refreshTables(t.drive.path);
    const part = await newPartition(t.drive.path, []);
    await hostCmdOk(mkfsArgs(fsType, part.path, label), LONG);
    await refreshTables(t.drive.path);
    return { device: part.path };
  });
}

async function wipeDisk(d: StorageDrive) {
  for (const p of d.partitions) if (p.path !== d.path) await hostCmd(['wipefs', '-a', p.path]);
  await hostCmdOk(['wipefs', '-a', d.path]);
  await hostCmd(['sgdisk', '--zap-all', d.path], 60_000);
  await refreshTables(d.path);
}

export async function wipe(body: Record<string, unknown>): Promise<{ ok: true }> {
  const { drive, part } = await reading(body.disk, () => target(body.disk));
  if (part && !drive.wholeDiskFs) throw bad('NOT_A_DRIVE', 'Choose a whole drive');
  await reading(drive.path, () => guardDrive(drive, 'wiping'));
  await writing(drive.path, 3 * 60_000, () => wipeDisk(drive));
  forgetSmart(drive.name);
  return { ok: true };
}

export async function setLabel(body: Record<string, unknown>): Promise<{ ok: true }> {
  const { part } = await target(body.device);
  if (!part) throw bad('NOT_A_FILESYSTEM', 'Choose a partition');
  const label = labelOf(body.label);
  const dev = part.path;
  const cmds: Record<string, string[]> = {
    ext2: ['e2label', dev, label],
    ext3: ['e2label', dev, label],
    ext4: ['e2label', dev, label],
    xfs: ['xfs_admin', '-L', label || '--', dev],
    btrfs: part.mountPoint ? ['btrfs', 'filesystem', 'label', part.mountPoint, label] : ['btrfs', 'filesystem', 'label', dev, label],
    exfat: ['exfatlabel', dev, label],
    vfat: ['fatlabel', dev, label.toUpperCase()],
    ntfs: ['ntfslabel', dev, label],
  };
  const cmd = part.fsType ? cmds[part.fsType] : undefined;
  if (!cmd) throw bad('UNSUPPORTED', `Labels can't be changed on ${part.fsType ?? 'this partition'}.`);
  if (part.fsType === 'xfs' && part.mountPoint) throw conflict('Unmount the XFS filesystem to change its label.');
  const r = await hostCmd(cmd, 60_000);
  if (r.code !== 0) {
    const text = `${r.err}${r.out}`.trim();
    if (/scheduled for check|unclean file system|is hibernated/i.test(text)) throw conflict(`${dev} is marked as needing a check (it was not removed safely from Windows). Run Check Disk with repair on it, then change the label.`);
    throw new AgentError(422, 'COMMAND_FAILED', `${cmd[0]} failed: ${text.split('\n').filter(Boolean)[0] ?? `exit ${r.code}`}`);
  }
  await hostCmd(['udevadm', 'trigger', '--name-match', dev]);
  await hostCmd(['udevadm', 'settle', '--timeout=5']);
  return { ok: true };
}

/** Filesystem check: read-only by default; `repair` fixes errors (unmounted only). */
export async function checkDisk(body: Record<string, unknown>): Promise<ExecResult> {
  const { part } = await target(body.device);
  if (!part?.fsType || part.fsType === 'swap' || part.fsType === 'LVM2_member') throw bad('NOT_A_FILESYSTEM', 'Choose a partition with a filesystem');
  if (part.mountPoint) throw conflict(`${part.path} is mounted at ${part.mountPoint} — unmount it to check the filesystem.`);
  const repair = body.repair === true;
  // Each filesystem has its own checker and its own flags; plain `fsck` skips the ones it has no helper for and still reports success.
  const p = part.path;
  const byFs: Record<string, string[]> = {
    xfs: ['xfs_repair', ...(repair ? [] : ['-n']), p],
    btrfs: ['btrfs', 'check', ...(repair ? ['--repair'] : ['--readonly']), p],
    // -d also clears the "needs a check" mark Windows leaves after an unsafe removal, which blocks labelling and writing.
    ntfs: ['ntfsfix', ...(repair ? ['-d'] : ['-n']), p],
    exfat: ['fsck.exfat', repair ? '-y' : '-n', p],
    vfat: ['fsck.vfat', repair ? '-a' : '-n', p],
    ext2: ['e2fsck', '-f', repair ? '-y' : '-n', p],
    ext3: ['e2fsck', '-f', repair ? '-y' : '-n', p],
    ext4: ['e2fsck', '-f', repair ? '-y' : '-n', p],
  };
  const args = byFs[part.fsType] ?? ['fsck', repair ? '-y' : '-n', p];
  if ((await hostCmd(['sh', '-c', 'command -v "$1"', 'sh', args[0]!])).code !== 0) throw new AgentError(422, 'NO_FSCK_TOOL', `${args[0]} is not installed on this server, so ${part.fsType} filesystems can't be checked here.`);
  const r = await hostCmd(args, LONG);
  if (/fsck\.\S+ not found; ignore/.test(r.err + r.out)) throw new AgentError(422, 'NO_FSCK_TOOL', `No checker for ${part.fsType} is installed on this server.`);
  const output = `$ ${args.join(' ')}\n${r.out}${r.err}`.trim();
  return { exitCode: r.code, output: output.slice(-64_000), truncated: output.length > 64_000 };
}

const speed = (text: string): number | null => {
  // dd: "... copied, 1.2 s, 850 MB/s" (also kB/s, GB/s)
  const m = /([\d.]+)\s*([kMG])B\/s/.exec(text.split('\n').reverse().find((l) => /B\/s/.test(l)) ?? '');
  if (!m) return null;
  const f = m[2] === 'G' ? 1000 : m[2] === 'k' ? 0.001 : 1;
  return Math.round(Number(m[1]) * f * 10) / 10;
};

/** GNU dd (direct I/O). Ubuntu 26.04's default dd is uutils, which lacks iflag/oflag=direct; GNU's stays as gnudd. */
async function ddBinary(): Promise<{ bin: string; direct: boolean }> {
  if ((await hostCmd(['sh', '-c', 'command -v gnudd'])).code === 0) return { bin: 'gnudd', direct: true };
  const v = await hostCmd(['dd', '--version']);
  return { bin: 'dd', direct: !/uutils/i.test(v.out) };
}

/** Sequential read (raw device, 1 GiB) and write (temporary 256 MiB file on a mounted filesystem). */
export async function benchmark(body: Record<string, unknown>): Promise<BenchmarkResult> {
  const { drive } = await target(body.disk);
  const dd = await ddBinary();
  const read = await hostCmd([dd.bin, `if=${drive.path}`, 'of=/dev/null', 'bs=4M', 'count=256', ...(dd.direct ? ['iflag=direct'] : [])], 120_000);
  const writable = drive.partitions.filter((p) => p.mountPoint && p.mountPoint !== 'swap' && (p.freeBytes ?? 0) > 1024 * MiB).sort((a, b) => (b.freeBytes ?? 0) - (a.freeBytes ?? 0))[0];
  let writeMBps: number | null = null;
  let writeOut = '';
  let writeTarget: string | null = null;
  if (writable?.mountPoint) {
    writeTarget = `${writable.mountPoint.replace(/\/$/, '')}/.servix-bench-${randomBytes(4).toString('hex')}`;
    const w = await hostCmd([dd.bin, 'if=/dev/zero', `of=${writeTarget}`, 'bs=1M', 'count=256', ...(dd.direct ? ['oflag=direct'] : []), 'conv=fsync'], 120_000);
    await hostCmd(['rm', '-f', writeTarget]);
    writeMBps = speed(w.err);
    writeOut = w.err;
  }
  return { device: drive.path, readMBps: speed(read.err), writeMBps, writeTarget, output: `${read.err}\n${writeOut}`.trim() };
}

export async function smartSelfTest(body: Record<string, unknown>): Promise<ExecResult> {
  const { drive } = await target(body.disk);
  const kind = body.kind === 'long' ? 'long' : 'short';
  const r = await hostCmd(['smartctl', '-t', kind, drive.path], 30_000);
  forgetSmart(drive.name);
  if (r.code !== 0 && /Unknown USB bridge|specify device type|SMART support is:\s*Unavailable|lacks SMART capability/i.test(r.out + r.err)) throw new AgentError(422, 'NO_SMART', `${drive.path} does not report SMART data${drive.removable ? ' (most USB flash drives and many USB adapters do not)' : ''}, so it has no self-test.`);
  return { exitCode: r.code, output: `${r.out}${r.err}`.trim(), truncated: false };
}
