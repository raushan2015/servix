// Author: RAUSHAN KUMAR CHAUDHARY
import { hostRead } from '../../host-fs.js';

export interface PasswdUser {
  name: string;
  /** GECOS field (full name, room, phones). */
  gecos: string;
  uid: number;
  gid: number;
  home: string;
  shell: string;
  groups: string[];
}

export interface GroupEntry {
  name: string;
  gid: number;
  members: string[];
}

/** /etc/group. Pure (tested). */
export function parseGroups(text: string): GroupEntry[] {
  return text
    .split('\n')
    .map((l) => l.split(':'))
    .filter((f) => f.length >= 4 && f[0] && !f[0].startsWith('#'))
    .map((f) => ({ name: f[0]!, gid: Number(f[2]), members: (f[3] ?? '').split(',').map((m) => m.trim()).filter(Boolean) }));
}

/** /etc/passwd with each user's groups (primary + supplementary). Pure (tested). */
export function parsePasswd(text: string, groups: GroupEntry[]): PasswdUser[] {
  return text
    .split('\n')
    .map((l) => l.split(':'))
    .filter((f) => f.length >= 7 && f[0] && !f[0].startsWith('#') && !f[0].startsWith('+'))
    .map((f) => {
      const [name, , uid, gid, gecos, home, shell] = f as [string, string, string, string, string, string, string];
      const primary = groups.find((g) => g.gid === Number(gid))?.name;
      return { name, gecos, uid: Number(uid), gid: Number(gid), home, shell, groups: [...new Set([...(primary ? [primary] : []), ...groups.filter((g) => g.members.includes(name)).map((g) => g.name)])] };
    });
}

export const NO_LOGIN = /(nologin|false|sync|halt|shutdown)$/;

/** Lowest regular-user UID (login.defs UID_MIN; 1000 by default, 500 on old RHEL). Pure. */
export const uidMin = (loginDefs: string) => Number(/^\s*UID_MIN\s+(\d+)/m.exec(loginDefs)?.[1] ?? 1000);

export async function groupsList(): Promise<GroupEntry[]> {
  return parseGroups((await hostRead('/etc/group')) ?? '');
}

/**
 * People who could log in: root and regular users (UID_MIN…60000). With
 * `all`, system accounts too (keys can be added for service users).
 */
export async function loginUsers(all = false): Promise<PasswdUser[]> {
  const [passwd, defs, groups] = await Promise.all([hostRead('/etc/passwd'), hostRead('/etc/login.defs'), groupsList()]);
  const min = uidMin(defs ?? '');
  const users = parsePasswd(passwd ?? '', groups);
  return all ? users : users.filter((u) => u.uid === 0 || (u.uid >= min && u.uid < 60000));
}

export interface ShadowInfo {
  /** Account expired (disabled). */
  locked: boolean;
  noPassword: boolean;
  mustChange: boolean;
  changedAt: string | null;
  maxDays: number | null;
  expired: boolean;
}

/**
 * /etc/shadow, reduced to status: the password hash itself is never kept
 * or returned. Pure (tested).
 */
export function parseShadow(text: string, now = Date.now()): Map<string, ShadowInfo> {
  const out = new Map<string, ShadowInfo>();
  const day = 86_400_000;
  for (const line of text.split('\n')) {
    const f = line.split(':');
    if (f.length < 8 || !f[0]) continue;
    const hash = f[1] ?? '';
    const last = f[2] === '' ? null : Number(f[2]);
    const max = f[4] === '' || Number(f[4]) >= 99999 ? null : Number(f[4]);
    const expire = f[7] === '' ? null : Number(f[7]);
    out.set(f[0], {
      locked: expire != null && expire * day <= now,
      // "!" in front of a real hash is a locked account that still has its password.
      noPassword: ['', '*', 'x'].includes(hash.replace(/^!+/, '')),
      mustChange: last === 0,
      changedAt: last ? new Date(last * day).toISOString() : null,
      maxDays: max,
      expired: expire != null && expire * day <= now,
    });
  }
  return out;
}

export const gidMin = (loginDefs: string) => Number(/^\s*GID_MIN\s+(\d+)/m.exec(loginDefs)?.[1] ?? 1000);
