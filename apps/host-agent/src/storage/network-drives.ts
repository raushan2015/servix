// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask, NetworkDrive, NetworkDriveType, NetworkDrivesOverview } from '@servix/types';
import { hostCmd, hostCmdOk } from '../host-cmd.js';
import { hostRead, hostWhich, hostWrite } from '../host-fs.js';
import { AgentError, bad, notFound } from '../http.js';
import { installPackages } from '../settings/install-package.js';

const conflict = (message: string) => new AgentError(409, 'NETWORK_DRIVE_CONFLICT', message);
const ok = { ok: true } as const;
const MARK = '# added by Servix';
const CRED_DIR = '/etc/servix/credentials';
const MOUNT_ROOT = /^\/(mnt|media|srv)\/[A-Za-z0-9._@+-]+(\/[A-Za-z0-9._@+-]+)*$/;
const HOST = /^(?=.{1,253}$)([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$|^\[?[0-9A-Fa-f:]{2,39}\]?$/;
const NFS_PATH = /^\/[A-Za-z0-9._@+/ -]{0,200}$/;
const SMB_SHARE = /^[A-Za-z0-9._$ -]{1,80}(\/[A-Za-z0-9._ -]{1,80}){0,8}$/;
const FS: Record<string, NetworkDriveType> = { nfs: 'nfs', nfs4: 'nfs', cifs: 'smb', smb3: 'smb' };

/**
 * A command that may never answer because the other machine is off (mount,
 * umount, df): `timeout` ends it together with the helper it started, which a
 * plain kill would leave behind.
 */
const bounded = (args: string[], seconds = 30) => hostCmd(['sh', '-c', 'if command -v timeout >/dev/null; then exec timeout -k 3 "$0" "$@"; else shift 0; exec "$@"; fi', String(seconds), ...args], (seconds + 15) * 1000);
/** timeout's own exit codes (124, or 137 after the kill), or the agent's limit. */
const gaveUp = (r: { code: number | null }) => r.code === null || r.code === 124 || r.code === 137;

/** fstab and findmnt write a space as "\040". */
const esc = (s: string) => s.replace(/ /g, '\\040');
const unesc = (s: string) => s.replace(/\\040/g, ' ');

interface FstabDrive {
  type: NetworkDriveType;
  source: string;
  mountPoint: string;
  options: string[];
  ours: boolean;
}

/** The NFS and SMB lines of /etc/fstab. Pure (tested). */
export function fstabDrives(fstab: string): FstabDrive[] {
  const out: FstabDrive[] = [];
  for (const line of fstab.split('\n')) {
    const c = line.replace(/#.*/, '').trim().split(/\s+/);
    const type = FS[c[2] ?? ''];
    if (c.length < 4 || !type) continue;
    out.push({ type, source: unesc(c[0]!), mountPoint: unesc(c[1]!), options: c[3]!.split(','), ours: line.trimEnd().endsWith(MARK) });
  }
  return out;
}

/** The fstab line for a drive. Pure (tested). */
export function fstabLine(d: { type: NetworkDriveType; source: string; mountPoint: string; options: string[] }): string {
  return `${esc(d.source)} ${esc(d.mountPoint)} ${d.type === 'nfs' ? 'nfs' : 'cifs'} ${d.options.join(',')} 0 0 ${MARK}`;
}

/** fstab without the line this page added for the mount point (lines of other origin are kept). Pure (tested). */
export function withoutDrive(fstab: string, mountPoint: string): string {
  return fstab
    .split('\n')
    .filter((line) => {
      const c = line.replace(/#.*/, '').trim().split(/\s+/);
      return !(line.trimEnd().endsWith(MARK) && FS[c[2] ?? ''] && unesc(c[1] ?? '') === mountPoint);
    })
    .join('\n');
}

const credFile = (mountPoint: string) => `${CRED_DIR}/${mountPoint.replace(/^\//, '').replace(/[^A-Za-z0-9._-]/g, '_')}`;
const credOf = (options: string[]) => options.find((o) => o.startsWith('credentials='))?.slice(12) ?? null;

async function tools(): Promise<Record<NetworkDriveType, boolean>> {
  const [nfs, smb] = await Promise.all([hostWhich('mount.nfs', 'mount.nfs4'), hostWhich('mount.cifs')]);
  return { nfs: !!nfs, smb: !!smb };
}

/**
 * What is mounted, from the kernel's own table. Nothing here touches the
 * mounts themselves: a share whose machine is gone would never answer, and
 * the whole page would wait on it.
 */
async function liveMounts() {
  const live = await hostCmd(['findmnt', '-rn', '-t', 'nfs,nfs4,cifs,smb3', '-o', 'SOURCE,TARGET,FSTYPE,OPTIONS'], 15_000);
  return live.out
    .split('\n')
    .map((l) => l.split(' '))
    .filter((c) => c.length >= 4)
    .map((c) => ({ source: unesc(c[0]!), mountPoint: unesc(c[1]!), type: FS[c[2]!] ?? ('nfs' as const), options: c[3]!.split(',') }));
}

const isMounted = async (mountPoint: string) => (await liveMounts()).some((m) => m.mountPoint === mountPoint);

/** Size and use of a mounted share, or null when it does not answer within a few seconds. */
async function usage(mountPoint: string): Promise<{ sizeBytes: number; usedBytes: number } | null> {
  const r = await bounded(['df', '-B1', '--output=size,used', mountPoint], 4);
  const c = r.out.trim().split('\n').pop()?.trim().split(/\s+/) ?? [];
  return r.code === 0 && c.length === 2 ? { sizeBytes: Number(c[0]) || 0, usedBytes: Number(c[1]) || 0 } : null;
}

async function drives(withUsage = true): Promise<(NetworkDrive & { options: string[] })[]> {
  const [fstab, mounted] = await Promise.all([hostRead('/etc/fstab'), liveMounts()]);
  const saved = fstabDrives(fstab ?? '');
  const points = [...new Set([...saved.map((s) => s.mountPoint), ...mounted.map((m) => m.mountPoint)])];
  return Promise.all(
    points.map(async (mountPoint) => {
      const s = saved.find((x) => x.mountPoint === mountPoint);
      const m = mounted.find((x) => x.mountPoint === mountPoint);
      const options = s?.options ?? m!.options;
      const cred = credOf(options);
      // The account is in the password file; the live mount only says "username=" for a mount made by hand.
      const user = /^username=(.*)$/m.exec((cred && (await hostRead(cred))) || '')?.[1] ?? m?.options.find((o) => o.startsWith('username='))?.slice(9) ?? null;
      const u = m && withUsage ? await usage(mountPoint) : null;
      return { type: s?.type ?? m!.type, source: s?.source ?? m!.source, mountPoint, mounted: !!m, persistent: !!s, ours: !!s?.ours, readOnly: options.includes('ro'), username: user || null, sizeBytes: u?.sizeBytes ?? null, usedBytes: u?.usedBytes ?? null, stalled: !!m && withUsage && !u, options };
    }),
  );
}

/** GET /v1/storage/network-drives */
export async function networkDrives(): Promise<NetworkDrivesOverview> {
  const [t, list] = await Promise.all([tools(), drives()]);
  return { tools: t, drives: list.map(({ options: _options, ...d }) => d).sort((a, b) => a.mountPoint.localeCompare(b.mountPoint)) };
}

export function installNetworkDriveTools(body: Record<string, unknown>): Promise<HostTask> {
  if (body.type === 'nfs') return installPackages('Install NFS client', { default: ['nfs-utils'], apt: ['nfs-common'], zypper: ['nfs-client'] });
  if (body.type === 'smb') return installPackages('Install SMB client', { default: ['cifs-utils'] });
  throw bad('INVALID_INPUT', 'type: nfs or smb');
}

/** mount's failure, in words for the page. */
function why(err: string, type: NetworkDriveType): string {
  if (/Permission denied|access denied|NT_STATUS_LOGON_FAILURE|error\(13\)/i.test(err)) return type === 'smb' ? 'The other machine refused the user name or password' : 'The other machine does not allow this server to mount that folder';
  if (/No such file or directory|error\(2\)|NT_STATUS_BAD_NETWORK_NAME|does not exist/i.test(err)) return 'The other machine has no share of that name';
  if (/timed out|Connection timed out|No route to host|Host is down|error\(11[0-3]\)|Connection refused|error\(111\)/i.test(err)) return 'The other machine did not answer — check the address, and that it shares files over this protocol';
  if (/could not resolve|Name or service not known|Temporary failure in name resolution/i.test(err)) return 'That server name is not known — try its IP address';
  return err.trim().split('\n').filter(Boolean).pop() ?? 'The share could not be mounted';
}

/** Mount a share of another machine and keep it mounted after a restart. */
export async function addNetworkDrive(body: Record<string, unknown>): Promise<{ mountPoint: string }> {
  const type = body.type === 'nfs' || body.type === 'smb' ? body.type : null;
  if (!type) throw bad('INVALID_INPUT', 'type: nfs or smb');
  if (!(await tools())[type]) throw new AgentError(422, 'NOT_INSTALLED', `The ${type === 'nfs' ? 'NFS' : 'SMB'} client is not installed on this server — install it first`);
  const server = typeof body.server === 'string' ? body.server.trim() : '';
  if (!HOST.test(server)) throw bad('INVALID_INPUT', 'server: a host name or IP address');
  const share = typeof body.share === 'string' ? body.share.trim().replace(/^\/+(?=[^/])/, type === 'nfs' ? '/' : '').replace(/\/+$/, '') : '';
  if (type === 'nfs' ? !NFS_PATH.test(share) || share.includes('..') : !SMB_SHARE.test(share) || share.includes('..')) throw bad('INVALID_INPUT', type === 'nfs' ? 'share: the exported folder, like /volume1/media' : 'share: the share name, like media');
  const source = type === 'nfs' ? `${server.includes(':') && !server.startsWith('[') ? `[${server}]` : server}:${share}` : `//${server}/${share}`;
  const fallback = `/mnt/remotes/${`${server}_${share.split('/').filter(Boolean).pop() ?? 'share'}`.replace(/[^A-Za-z0-9._-]/g, '_')}`;
  const mountPoint = (typeof body.mountPoint === 'string' && body.mountPoint.trim() ? body.mountPoint.trim() : fallback).replace(/\/+$/, '');
  if (!MOUNT_ROOT.test(mountPoint) || mountPoint.includes('..')) throw bad('INVALID_MOUNT_POINT', 'Mount under /mnt, /media or /srv (e.g. /mnt/remotes/media)');
  const all = await drives(false);
  if (all.some((d) => d.mountPoint === mountPoint)) throw conflict(`${mountPoint} is already used by a network drive`);
  if ((await bounded(['mountpoint', '-q', mountPoint], 5)).code === 0) throw conflict(`Something is already mounted at ${mountPoint}`);

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (/[\r\n]/.test(username + password) || username.length > 120 || password.length > 250) throw bad('INVALID_INPUT', 'The user name or password cannot be used');
  // nofail + _netdev: the server still starts when the other machine is off.
  const options = ['_netdev', 'nofail', ...(body.readOnly === true ? ['ro'] : [])];
  const cred = credFile(mountPoint);
  if (type === 'smb') {
    options.push('iocharset=utf8');
    if (username) {
      // DOMAIN\user or user@domain are both understood by mount.cifs from the user name itself.
      await hostCmdOk(['mkdir', '-p', '-m', '700', CRED_DIR]);
      await hostWrite(cred, `username=${username}\npassword=${password}\n`, '600');
      options.push(`credentials=${cred}`);
    } else options.push('guest');
  }
  await hostCmdOk(['mkdir', '-p', mountPoint]);
  // retry=0: a machine that is not there is given up on at once, not after NFS's own two minutes.
  // This first mount is the test of the address and the password, so it runs without "nofail" (with it a share
  // that cannot be reached counts as success).
  const trial = [...options.filter((o) => o !== 'nofail' && o !== '_netdev'), ...(type === 'nfs' ? ['retry=0'] : [])];
  const r = await bounded(['mount', '-t', type === 'nfs' ? 'nfs' : 'cifs', ...(trial.length ? ['-o', trial.join(',')] : []), source, mountPoint]);
  if (r.code !== 0 || !(await isMounted(mountPoint))) {
    await hostCmd(['umount', '-l', mountPoint], 15_000);
    await hostCmd(['rm', '-f', cred]);
    await hostCmd(['rmdir', mountPoint]);
    throw new AgentError(422, 'MOUNT_FAILED', gaveUp(r) ? 'The other machine did not answer in time — check the address, and that it shares files over this protocol' : why(r.err || r.out, type));
  }
  await hostCmdOk(['sh', '-c', 'printf "%s\\n" "$1" >> /etc/fstab', 'fstab', fstabLine({ type, source, mountPoint, options })]);
  await hostCmd(['systemctl', 'daemon-reload'], 30_000);
  return { mountPoint };
}

async function drive(mountPoint: unknown) {
  const d = (await drives(false)).find((x) => x.mountPoint === mountPoint);
  if (!d) throw notFound('Network drive');
  return d;
}

/** Mount a saved drive that is not mounted now (the other machine was off, or it was unmounted). */
export async function mountNetworkDrive(body: Record<string, unknown>): Promise<typeof ok> {
  const d = await drive(body.mountPoint);
  if (d.mounted) throw conflict(`${d.mountPoint} is already mounted`);
  if (!d.persistent) throw conflict(`${d.mountPoint} is not saved on this server`);
  await hostCmdOk(['mkdir', '-p', d.mountPoint]);
  const r = await bounded(['mount', d.mountPoint]);
  // "nofail" in the saved line makes mount report success for a share that did not answer.
  if (r.code !== 0 || !(await isMounted(d.mountPoint))) throw new AgentError(422, 'MOUNT_FAILED', gaveUp(r) || !(r.err || r.out).trim() ? 'The other machine did not answer — it may be off or out of reach' : why(r.err || r.out, d.type));
  return ok;
}

async function umount(d: Pick<NetworkDrive, 'mountPoint'>) {
  const r = await bounded(['umount', d.mountPoint], 15);
  if (r.code === 0) return;
  if (/busy/i.test(r.err)) throw conflict(`${d.mountPoint} is busy — close the files, shares and containers using it, then try again.`);
  // A machine that is gone leaves a mount that never answers: it is cut loose, and goes when its last user lets go.
  const lazy = await bounded(['umount', '-f', '-l', d.mountPoint], 15);
  if (lazy.code !== 0 && (await isMounted(d.mountPoint))) throw conflict(r.err.trim() || lazy.err.trim() || 'The drive could not be unmounted');
}

export async function unmountNetworkDrive(body: Record<string, unknown>): Promise<typeof ok> {
  const d = await drive(body.mountPoint);
  if (!d.mounted) throw conflict(`${d.mountPoint} is not mounted`);
  await umount(d);
  return ok;
}

/** Unmount a drive this page set up and forget it: its fstab line, its password file and its folder. */
export async function removeNetworkDrive(body: Record<string, unknown>): Promise<typeof ok> {
  const d = await drive(body.mountPoint);
  if (d.persistent && !d.ours) throw conflict(`${d.mountPoint} was not set up from this page — remove its line from /etc/fstab (Configuration Files) to forget it`);
  if (d.mounted) await umount(d);
  const fstab = (await hostRead('/etc/fstab')) ?? '';
  const next = withoutDrive(fstab, d.mountPoint);
  if (next !== fstab) await hostWrite('/etc/fstab', next);
  const cred = credOf(d.options);
  if (cred?.startsWith(`${CRED_DIR}/`)) await hostCmd(['rm', '-f', cred]);
  await hostCmd(['rmdir', d.mountPoint]);
  await hostCmd(['systemctl', 'daemon-reload'], 30_000);
  return ok;
}
