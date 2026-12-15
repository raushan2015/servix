// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes } from 'node:crypto';
import type { EncryptedDrive, EncryptionOverview, HostTask, StorageFsType } from '@servix/types';
import { hostCmd, hostCmdOk } from '../host-cmd.js';
import { hostHasSystemd, hostRead, hostStat, hostWhich, hostWrite } from '../host-fs.js';
import { AgentError, bad, notFound } from '../http.js';
import { raidCandidates } from '../settings/backup/raid/overview.js';
import { isSystemMount, lsblk } from './inventory.js';
import { mkfsArgs } from './ops.js';
import { installTool } from '../settings/tools/actions.js';

const conflict = (message: string) => new AgentError(409, 'ENCRYPTION_CONFLICT', message);
const ok = { ok: true } as const;
const MARK = '# added by Servix';
/** Key files for drives the server unlocks by itself. Root only; on the system drive. */
const KEY_DIR = '/etc/servix/luks-keys';
const MOUNT_ROOT = /^\/(mnt|media|srv)\/[A-Za-z0-9._@+-]+(\/[A-Za-z0-9._@+-]+)*$/;
const FS: StorageFsType[] = ['ext4', 'xfs', 'btrfs'];
const LONG = 10 * 60_000;

const keyFile = (uuid: string) => `${KEY_DIR}/${uuid}.key`;
const mapperName = (uuid: string) => `luks-${uuid}`;

/** Version and number of keys from `cryptsetup luksDump`. Pure (tested). */
export function parseLuksDump(text: string): { version: string | null; keySlots: number } {
  const v = /^Version:\s*(\d+)/m.exec(text)?.[1];
  const slots = v === '1' ? [...text.matchAll(/^Key Slot \d+: ENABLED/gm)].length : [...text.matchAll(/^\s+\d+: luks2\b/gm)].length;
  return { version: v ? `LUKS${v}` : null, keySlots: slots };
}

/** The fstab line of an unlocked drive: where it is mounted, and whether at start-up. Pure (tested). */
export function mapperMount(fstab: string, mapper: string): { mountPoint: string; auto: boolean; ours: boolean } | null {
  for (const line of fstab.split('\n')) {
    const c = line.replace(/#.*/, '').trim().split(/\s+/);
    if (c.length >= 4 && c[0] === mapper) return { mountPoint: c[1]!.replace(/\\040/g, ' '), auto: !c[3]!.split(',').includes('noauto'), ours: line.trimEnd().endsWith(MARK) };
  }
  return null;
}

/** fstab with our line for the unlocked drive replaced (or removed when `to` is null). Pure (tested). */
export function withMapperMount(fstab: string, mapper: string, to: { mountPoint: string; fsType: string; auto: boolean } | null): string {
  const kept = fstab.split('\n').filter((line) => !(line.trimEnd().endsWith(MARK) && line.trim().split(/\s+/)[0] === mapper));
  while (kept.length && kept[kept.length - 1] === '') kept.pop();
  // "noauto": a drive that needs its passphrase typed is not there at start-up, and must not hold it up.
  if (to) kept.push(`${mapper} ${to.mountPoint.replace(/ /g, '\\040')} ${to.fsType} ${to.auto ? 'defaults,nofail' : 'noauto,nofail'} 0 ${to.auto ? 2 : 0} ${MARK}`);
  return `${kept.join('\n')}\n`;
}

/** crypttab with the drive's line set (or removed when `key` is null). Only lines that use one of our key files are ours. Pure (tested). */
export function withCrypttab(crypttab: string, uuid: string, key: string | null): string {
  const kept = crypttab.split('\n').filter((line) => {
    const c = line.trim().split(/\s+/);
    return !(c[0] === mapperName(uuid) && c[2]?.startsWith(`${KEY_DIR}/`));
  });
  while (kept.length && kept[kept.length - 1] === '') kept.pop();
  if (key) kept.push(`${mapperName(uuid)} UUID=${uuid} ${key} luks,nofail`);
  return kept.length ? `${kept.join('\n')}\n` : '';
}

type Blk = Awaited<ReturnType<typeof lsblk>>[number];
const below = (b: Blk): Blk[] => (b.children ?? []).flatMap((c) => [c, ...below(c)]);
const mountsOf = (b: Blk) => b.mountpoints.filter((m): m is string => !!m);

async function drives(): Promise<EncryptedDrive[]> {
  const [blk, fstab, crypttab] = await Promise.all([lsblk(), hostRead('/etc/fstab'), hostRead('/etc/crypttab')]);
  const seen = new Set<string>();
  const found: { disk: Blk; node: Blk }[] = [];
  for (const disk of blk) for (const node of [disk, ...below(disk)]) if (node.fstype === 'crypto_LUKS' && node.uuid && !seen.has(node.path) && seen.add(node.path)) found.push({ disk, node });
  return Promise.all(
    found.map(async ({ disk, node }): Promise<EncryptedDrive> => {
      const uuid = node.uuid!;
      const open = (node.children ?? []).find((c) => c.type === 'crypt') ?? null;
      const inside = open ? [open, ...below(open)] : [];
      const mounts = inside.flatMap(mountsOf);
      const mounted = inside.find((b) => mountsOf(b).length) ?? null;
      const dump = parseLuksDump((await hostCmd(['cryptsetup', 'luksDump', node.path], 15_000)).out);
      const mapper = open ? open.path : `/dev/mapper/${mapperName(uuid)}`;
      const saved = mapperMount(fstab ?? '', mapper);
      const what = disk.model?.trim() || (disk.name.startsWith('loop') ? 'Disk image' : 'Drive');
      return {
        device: node.path,
        uuid,
        sizeBytes: node.size,
        description: node.type === 'part' ? `Partition of ${what}` : node.type === 'disk' || node.type === 'loop' ? what : `${node.type} on ${what}`,
        version: dump.version,
        keySlots: dump.keySlots,
        unlocked: !!open,
        mapper: open ? open.path : null,
        fsType: open?.fstype ?? null,
        mountPoint: mounts.sort((a, b) => a.length - b.length)[0] ?? null,
        usedBytes: mounted?.fsused ?? null,
        freeBytes: mounted?.fsavail ?? null,
        savedMountPoint: saved?.mountPoint ?? null,
        autoUnlock: (crypttab ?? '').split('\n').some((l) => l.trim().split(/\s+/)[2] === keyFile(uuid)),
        system: mounts.some((m) => isSystemMount(m)),
      };
    }),
  );
}

const installed = async () => !!(await hostWhich('cryptsetup'));
/** /etc/crypttab is read at start-up by systemd, and by the cryptdisks script on Debian without it. */
const autoSupported = async () => (await hostHasSystemd()) || !!(await hostStat('/etc/init.d/cryptdisks'));

/** GET /v1/storage/encrypted */
export async function encryptionOverview(): Promise<EncryptionOverview> {
  const has = await installed();
  const [list, candidates, auto] = await Promise.all([has ? drives() : Promise.resolve([]), raidCandidates(), autoSupported()]);
  return { installed: has, drives: list.sort((a, b) => a.device.localeCompare(b.device, undefined, { numeric: true })), candidates: candidates.filter((c) => !list.some((d) => d.device === c.path)), autoUnlockSupported: auto };
}

export const installEncryption = (): Promise<HostTask> => installTool('cryptsetup');

async function drive(device: unknown): Promise<EncryptedDrive> {
  if (!(await installed())) throw new AgentError(422, 'NOT_INSTALLED', 'cryptsetup is not installed on this server — install it first');
  const d = (await drives()).find((x) => x.device === device);
  if (!d) throw notFound('Encrypted drive');
  if (d.system) throw conflict(`${d.device} holds the running system — it is not changed from here`);
  return d;
}

function secret(v: unknown, what: string): string {
  if (typeof v !== 'string' || v.length < 8 || v.length > 512 || /[\r\n\0]/.test(v)) throw bad('INVALID_INPUT', `${what}: 8–512 characters on one line`);
  return v;
}

const wrong = (r: { err: string; out: string }) => /No key available|No usable keyslot|incorrect passphrase/i.test(r.err + r.out);
const WRONG = new AgentError(422, 'WRONG_PASSPHRASE', 'That passphrase does not open the drive');
const lastLine = (r: { err: string; out: string }, fallback: string) => (r.err || r.out).trim().split('\n').filter(Boolean).pop() ?? fallback;

async function setFstab(mapper: string, to: Parameters<typeof withMapperMount>[2]) {
  const fstab = (await hostRead('/etc/fstab')) ?? '';
  const next = withMapperMount(fstab, mapper, to);
  if (next !== fstab && (to || next.trim() !== fstab.trim())) await hostWrite('/etc/fstab', next);
}

async function setCrypttab(uuid: string, key: string | null) {
  const cur = (await hostRead('/etc/crypttab')) ?? '';
  const next = withCrypttab(cur, uuid, key);
  if (next !== cur && (key || next.trim() !== cur.trim())) await hostWrite('/etc/crypttab', next, '600');
}

const reload = () => hostCmd(['sh', '-c', '[ -d /run/systemd/system ] && systemctl daemon-reload; true'], 30_000);

/** Open the drive with its passphrase (on stdin: it never shows in the process list). */
async function open(device: string, uuid: string, passphrase: string) {
  const r = await hostCmd(['cryptsetup', 'open', '--type', 'luks', '--key-file', '-', device, mapperName(uuid)], 120_000, passphrase);
  if (r.code === 0) return `/dev/mapper/${mapperName(uuid)}`;
  if (wrong(r)) throw WRONG;
  throw new AgentError(422, 'COMMAND_FAILED', `The drive could not be unlocked: ${lastLine(r, 'cryptsetup failed')}`);
}

/** Give the drive a second key, kept in a root-only file, and have the server open it with that at start-up. */
async function addAutoKey(d: Pick<EncryptedDrive, 'device' | 'uuid'>, passphrase: string) {
  if (!(await autoSupported())) throw new AgentError(422, 'UNSUPPORTED', 'This server does not read /etc/crypttab at start-up, so it cannot unlock drives by itself');
  const file = keyFile(d.uuid);
  await hostCmdOk(['sh', '-c', 'umask 077; mkdir -p "$1" && chmod 700 "$1" && head -c 64 /dev/urandom > "$2"', 'sh', KEY_DIR, file]);
  const r = await hostCmd(['cryptsetup', 'luksAddKey', '--batch-mode', '--key-file', '-', d.device, file], 120_000, passphrase);
  if (r.code !== 0) {
    await hostCmd(['rm', '-f', file]);
    if (wrong(r)) throw WRONG;
    throw new AgentError(422, 'COMMAND_FAILED', `The key file could not be added: ${lastLine(r, 'cryptsetup failed')}`);
  }
  await setCrypttab(d.uuid, file);
}

/**
 * Erase a free drive or partition and make it an encrypted one with a file
 * system inside, mounted and ready. Without `autoUnlock` nothing on this
 * server can open it: the passphrase is typed after every restart.
 */
export async function encryptDrive(body: Record<string, unknown>): Promise<{ device: string; mountPoint: string }> {
  if (!(await installed())) throw new AgentError(422, 'NOT_INSTALLED', 'cryptsetup is not installed on this server — install it first');
  const c = (await raidCandidates()).find((x) => x.path === body.device);
  if (!c) throw conflict('That drive is not free: it holds the running system, is mounted, or belongs to an array, pool or volume');
  const passphrase = secret(body.passphrase, 'Passphrase');
  const fsType = FS.includes(body.fsType as StorageFsType) ? (body.fsType as StorageFsType) : 'ext4';
  const label = typeof body.label === 'string' ? body.label.trim() : '';
  if (label && !/^[A-Za-z0-9._-]{1,16}$/.test(label)) throw bad('INVALID_LABEL', 'Name: letters, digits, . _ - (max 16)');
  const mountPoint = (typeof body.mountPoint === 'string' && body.mountPoint.trim() ? body.mountPoint.trim() : `/mnt/disks/${label || c.path.replace('/dev/', '').replace(/[^A-Za-z0-9._-]/g, '_')}`).replace(/\/+$/, '');
  if (!MOUNT_ROOT.test(mountPoint)) throw bad('INVALID_MOUNT_POINT', 'Mount under /mnt, /media or /srv (e.g. /mnt/disks/vault)');
  if ((await hostCmd(['mountpoint', '-q', mountPoint], 5000)).code === 0) throw conflict(`Something is already mounted at ${mountPoint}`);
  if (body.autoUnlock === true && !(await autoSupported())) throw new AgentError(422, 'UNSUPPORTED', 'This server does not read /etc/crypttab at start-up, so it cannot unlock drives by itself');

  await hostCmdOk(['wipefs', '-a', c.path], 60_000);
  const f = await hostCmd(['cryptsetup', 'luksFormat', '--type', 'luks2', '--batch-mode', '--key-file', '-', ...(label ? ['--label', label] : []), c.path], 180_000, passphrase);
  if (f.code !== 0) throw new AgentError(422, 'COMMAND_FAILED', `The drive could not be encrypted: ${lastLine(f, 'cryptsetup failed')}`);
  await hostCmd(['udevadm', 'settle', '--timeout=10'], 15_000);
  const uuid = (await hostCmdOk(['cryptsetup', 'luksUUID', c.path], 15_000)).trim();
  const mapper = await open(c.path, uuid, passphrase);
  try {
    await hostCmdOk(mkfsArgs(fsType, mapper, label), LONG);
    await hostCmdOk(['mkdir', '-p', mountPoint]);
    await hostCmdOk(['mount', mapper, mountPoint], 60_000);
  } catch (e) {
    await hostCmd(['cryptsetup', 'close', mapperName(uuid)], 30_000);
    throw e;
  }
  if (body.autoUnlock === true) await addAutoKey({ device: c.path, uuid }, passphrase);
  await setFstab(mapper, { mountPoint, fsType, auto: body.autoUnlock === true });
  await reload();
  return { device: c.path, mountPoint };
}

/** Open a locked drive with its passphrase and mount what is inside. */
export async function unlockDrive(body: Record<string, unknown>): Promise<{ mountPoint: string | null }> {
  const d = await drive(body.device);
  if (d.unlocked) throw conflict(`${d.device} is already unlocked`);
  const passphrase = secret(body.passphrase, 'Passphrase');
  const mapper = await open(d.device, d.uuid, passphrase);
  await hostCmd(['udevadm', 'settle', '--timeout=10'], 15_000);
  const inner = (await lsblk(mapper).catch(() => []))[0];
  // LVM, RAID or nothing inside: unlocked is all this page does; the rest is on its own page.
  if (!inner?.fstype || ['LVM2_member', 'linux_raid_member', 'zfs_member', 'swap'].includes(inner.fstype)) return { mountPoint: null };
  const mountPoint = d.savedMountPoint ?? `/mnt/disks/${(inner.label || d.device.replace('/dev/', '')).replace(/[^A-Za-z0-9._-]/g, '_')}`;
  await hostCmdOk(['mkdir', '-p', mountPoint]);
  const m = await hostCmd(['mount', mapper, mountPoint], 60_000);
  if (m.code !== 0) throw new AgentError(422, 'MOUNT_FAILED', `The drive is unlocked, but what is inside could not be mounted: ${lastLine(m, 'mount failed')}`);
  if (!d.savedMountPoint) await setFstab(mapper, { mountPoint, fsType: inner.fstype, auto: d.autoUnlock });
  return { mountPoint };
}

async function close(d: EncryptedDrive) {
  if (!d.unlocked || !d.mapper) return;
  if (d.mountPoint) {
    const u = await hostCmd(['umount', d.mountPoint], 60_000);
    if (u.code !== 0) throw conflict(/busy/i.test(u.err) ? `${d.mountPoint} is busy — close the files, shares and containers using it, then try again.` : lastLine(u, 'umount failed'));
    // The folder stays while the drive is expected back at it.
    if (d.mountPoint.startsWith('/mnt/disks/') && d.mountPoint !== d.savedMountPoint) await hostCmd(['rmdir', d.mountPoint]);
  }
  const r = await hostCmd(['cryptsetup', 'close', d.mapper.replace('/dev/mapper/', '')], 60_000);
  if (r.code !== 0) throw conflict(/in use|busy/i.test(r.err) ? `${d.device} is still in use — something on it (a volume group, an array, a second mount) has to be stopped first.` : lastLine(r, 'cryptsetup close failed'));
}

/** Unmount and lock: the data cannot be read again without the passphrase (or the key file). */
export async function lockDrive(body: Record<string, unknown>): Promise<typeof ok> {
  const d = await drive(body.device);
  if (!d.unlocked) throw conflict(`${d.device} is already locked`);
  await close(d);
  return ok;
}

async function forgetAutoKey(d: EncryptedDrive) {
  const file = keyFile(d.uuid);
  // The key file's slot is removed with the key file itself; the passphrase stays.
  if (d.keySlots > 1 && (await hostStat(file))) await hostCmd(['cryptsetup', 'luksRemoveKey', '--batch-mode', d.device, file], 120_000);
  await hostCmd(['rm', '-f', file]);
  await setCrypttab(d.uuid, null);
}

/** Have the server unlock the drive by itself at start-up, or stop doing so. */
export async function setAutoUnlock(body: Record<string, unknown>): Promise<typeof ok> {
  const d = await drive(body.device);
  const on = body.on === true;
  if (on === d.autoUnlock) return ok;
  if (on) await addAutoKey(d, secret(body.passphrase, 'Passphrase'));
  else {
    if (d.keySlots <= 1) throw conflict('The key file is the only key of this drive — set a passphrase first, or the drive could never be opened again');
    await forgetAutoKey(d);
  }
  const mapper = d.mapper ?? `/dev/mapper/${mapperName(d.uuid)}`;
  const fstab = (await hostRead('/etc/fstab')) ?? '';
  const saved = mapperMount(fstab, mapper);
  if (saved?.ours) await setFstab(mapper, { mountPoint: saved.mountPoint, fsType: d.fsType ?? 'auto', auto: on });
  await reload();
  return ok;
}

/** Replace the passphrase. The new one travels through a file in memory (/run), gone right after. */
export async function changePassphrase(body: Record<string, unknown>): Promise<typeof ok> {
  const d = await drive(body.device);
  const current = secret(body.current, 'Current passphrase');
  const next = secret(body.next, 'New passphrase');
  const tmp = `/run/servix-luks-${randomBytes(8).toString('hex')}`;
  try {
    await hostCmdOk(['sh', '-c', 'umask 077; cat > "$1"', 'sh', tmp], 15_000, next);
    const r = await hostCmd(['cryptsetup', 'luksChangeKey', '--batch-mode', '--key-file', '-', d.device, tmp], 180_000, current);
    if (r.code !== 0) {
      if (wrong(r)) throw new AgentError(422, 'WRONG_PASSPHRASE', 'The current passphrase is not right');
      throw new AgentError(422, 'COMMAND_FAILED', `The passphrase could not be changed: ${lastLine(r, 'cryptsetup failed')}`);
    }
  } finally {
    await hostCmd(['rm', '-f', tmp]);
  }
  return ok;
}

/** Lock the drive and wipe its encryption header: everything on it is gone for good, and the drive is free again. */
export async function eraseEncryptedDrive(body: Record<string, unknown>): Promise<typeof ok> {
  const d = await drive(body.device);
  await close(d);
  await hostCmd(['rm', '-f', keyFile(d.uuid)]);
  await setCrypttab(d.uuid, null);
  await setFstab(`/dev/mapper/${mapperName(d.uuid)}`, null);
  if (d.savedMountPoint?.startsWith('/mnt/disks/')) await hostCmd(['rmdir', d.savedMountPoint]);
  // Every key slot first: without them the data is unreadable even if the header were recovered.
  await hostCmd(['cryptsetup', 'erase', '--batch-mode', d.device], 60_000);
  await hostCmdOk(['wipefs', '-a', d.device], 60_000);
  // Without the nudge the device keeps its old "encrypted" label in the kernel's list for a while.
  await hostCmd(['udevadm', 'trigger', '--name-match', d.device], 15_000);
  await hostCmd(['udevadm', 'settle', '--timeout=10'], 15_000);
  await reload();
  return ok;
}
