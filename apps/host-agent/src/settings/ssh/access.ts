// Author: RAUSHAN KUMAR CHAUDHARY
import type { SftpSettings, SshAccess, SshConfig, SshUser } from '@servix/types';
import { NO_LOGIN, type PasswdUser } from '../accounts/passwd.js';

/** sshd pattern (* and ?, user part of user@host). Pure. */
export function patternMatch(pattern: string, value: string): boolean {
  const p = pattern.split('@')[0]!;
  const re = new RegExp(`^${p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`);
  return re.test(value);
}

/** Whether a user can log in over SSH, and why. Pure (tested). */
export function accessOf(u: PasswdUser, c: SshConfig | null, sftp: Pick<SftpSettings, 'group' | 'enabled'> | null, keys: number): SshUser {
  const base = { name: u.name, uid: u.uid, groups: u.groups, shell: u.shell, home: u.home, keys };
  const deny = (reason: string): SshUser => ({ ...base, access: 'disabled', reason });
  if (!c) return deny('SSH server not running');
  const any = (list: string[], v: string[]) => list.some((p) => v.some((x) => patternMatch(p, x)));
  if (any(c.denyUsers, [u.name])) return deny('Denied (DenyUsers)');
  if (c.allowUsers.length && !any(c.allowUsers, [u.name])) return deny('Not in AllowUsers');
  if (any(c.denyGroups, u.groups)) return deny('Group denied (DenyGroups)');
  if (c.allowGroups.length && !any(c.allowGroups, u.groups)) return deny('Not in AllowGroups');
  if (u.uid === 0 && c.permitRootLogin === 'no') return deny('PermitRootLogin no');
  const sftpOnly = !!sftp && sftp.enabled && u.groups.includes(sftp.group);
  if (sftpOnly) return { ...base, access: 'sftp' as SshAccess, reason: null };
  if (NO_LOGIN.test(u.shell)) return deny('No login shell');
  if (!c.passwordAuthentication && !keys) return { ...base, access: 'enabled', reason: 'Needs a key (password login is off)' };
  if (u.uid === 0 && c.permitRootLogin === 'prohibit-password') return { ...base, access: 'enabled', reason: 'Keys only' };
  return { ...base, access: 'enabled', reason: null };
}
