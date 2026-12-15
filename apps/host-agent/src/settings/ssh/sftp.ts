// Author: RAUSHAN KUMAR CHAUDHARY
import type { SftpSettings } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostRead } from '../../host-fs.js';
import { AgentError, bad, notFound } from '../../http.js';
import { changeSshdConfig } from './apply.js';
import { groupsList, loginUsers } from '../accounts/passwd.js';
import { OFF, readMatchBlock, setSubsystem, writeMatchBlock } from './sshd-config.js';
import { SSHD_CONFIG } from './status.js';

export const SFTP_GROUP = 'sftponly';

export async function sftpSettings(): Promise<SftpSettings> {
  const text = (await hostRead(SSHD_CONFIG)) ?? '';
  const sub = text.split('\n').find((l) => /^\s*Subsystem\s+sftp\s/i.test(l) && !l.startsWith(OFF));
  const m = readMatchBlock(text).sftp;
  const group = m?.group ?? SFTP_GROUP;
  const g = (await groupsList()).find((x) => x.name === group);
  const users = g ? [...new Set([...g.members, ...(await loginUsers(true)).filter((u) => u.gid === g.gid).map((u) => u.name)])] : [];
  return { enabled: !!sub, subsystem: sub?.trim().split(/\s+/).slice(2).join(' ') ?? null, group, chrootDirectory: m?.chroot ?? null, allowWrite: m?.allowWrite ?? true, maxSessions: m?.maxSessions ?? null, users };
}

const CHROOT = /^\/[A-Za-z0-9_./%-]{1,200}$/;

async function ensureGroup(group: string) {
  if ((await groupsList()).some((g) => g.name === group)) return;
  const r = await hostCmd(['sh', '-c', 'command -v groupadd >/dev/null && groupadd -r "$1" || addgroup -S "$1"', 'sh', group]);
  if (r.code !== 0) throw new AgentError(422, 'GROUP_FAILED', `Could not create the ${group} group: ${(r.err || r.out).trim()}`);
}

/**
 * sshd refuses a chroot unless every folder on the path is owned by root and
 * not group/world-writable: make the user's chroot like that, with a "files"
 * folder inside they can write to.
 */
async function prepareChroot(chroot: string, user: string) {
  const dir = chroot.replace(/%u/g, user).replace(/%h/g, '');
  if (dir.includes('%') || !dir.startsWith('/')) return;
  await hostCmdOk(['sh', '-c', 'set -e; mkdir -p "$1/files"; chown root:root "$1"; chmod 755 "$1"; chown "$2": "$1/files" 2>/dev/null || chown "$2" "$1/files"; chmod 750 "$1/files"', 'sh', dir, user], 30_000);
}

/** SFTP on/off and the restrictions for SFTP-only users (a Match Group block). */
export async function setSftp(body: Record<string, unknown>): Promise<SftpSettings> {
  const cur = await sftpSettings();
  const enabled = typeof body.enabled === 'boolean' ? body.enabled : cur.enabled;
  const chroot = body.chrootDirectory === undefined ? cur.chrootDirectory : body.chrootDirectory === null || body.chrootDirectory === '' ? null : String(body.chrootDirectory).trim();
  if (chroot && (!CHROOT.test(chroot) || chroot.includes('..') || chroot === '/')) throw bad('INVALID_INPUT', 'Chroot directory: an absolute path such as /srv/sftp/%u (%u = user name)');
  const allowWrite = typeof body.allowWrite === 'boolean' ? body.allowWrite : cur.allowWrite;
  const maxSessions = body.maxSessions === undefined ? cur.maxSessions : body.maxSessions === null || body.maxSessions === '' ? null : Number(body.maxSessions);
  if (maxSessions != null && (!Number.isInteger(maxSessions) || maxSessions < 1 || maxSessions > 100)) throw bad('INVALID_INPUT', 'Maximum sessions: 1–100');
  if (enabled) await ensureGroup(cur.group);
  for (const u of cur.users) if (chroot) await prepareChroot(chroot, u);
  await changeSshdConfig((t) => {
    const m = readMatchBlock(t);
    return writeMatchBlock(setSubsystem(t, enabled), { ...m, sftp: enabled ? { group: cur.group, chroot, allowWrite, maxSessions } : null });
  });
  return sftpSettings();
}

/** Make a user SFTP-only (member of the SFTP group) or give them their normal access back. */
export async function setSftpUser(body: Record<string, unknown>): Promise<SftpSettings> {
  const name = body.user;
  if (typeof name !== 'string' || !/^[a-z_][a-z0-9_.-]{0,31}\$?$/i.test(name)) throw bad('INVALID_INPUT', 'Invalid user name');
  const u = (await loginUsers(true)).find((x) => x.name === name);
  if (!u) throw notFound(`User ${name}`);
  if (u.uid === 0) throw bad('INVALID_INPUT', 'root cannot be limited to SFTP');
  let cur = await sftpSettings();
  if (body.on === true) {
    if (!cur.enabled || !readMatchBlock((await hostRead(SSHD_CONFIG)) ?? '').sftp) cur = await setSftp({ enabled: true });
    await ensureGroup(cur.group);
    const r = await hostCmd(['sh', '-c', 'command -v usermod >/dev/null && usermod -aG "$2" "$1" || addgroup "$1" "$2"', 'sh', name, cur.group]);
    if (r.code !== 0) throw new AgentError(422, 'GROUP_FAILED', (r.err || r.out).trim());
    if (cur.chrootDirectory) await prepareChroot(cur.chrootDirectory, name);
  } else {
    const r = await hostCmd(['sh', '-c', 'command -v gpasswd >/dev/null && gpasswd -d "$1" "$2" || delgroup "$1" "$2"', 'sh', name, cur.group]);
    if (r.code !== 0) throw new AgentError(422, 'GROUP_FAILED', (r.err || r.out).trim());
  }
  // Group membership is read at login: nothing to restart.
  return sftpSettings();
}
