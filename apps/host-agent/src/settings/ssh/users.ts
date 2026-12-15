// Author: RAUSHAN KUMAR CHAUDHARY
import type { SshUser } from '@servix/types';
import { bad, notFound } from '../../http.js';
import { accessOf } from './access.js';
import { changeSshdConfig } from './apply.js';
import { effectiveConfig } from './effective.js';
import { listKeys } from './keys.js';
import { loginUsers } from '../accounts/passwd.js';
import { sftpSettings } from './sftp.js';
import { setDirectives } from './sshd-config.js';

export async function sshUsers(): Promise<SshUser[]> {
  const [users, cfg, sftp] = await Promise.all([loginUsers(), effectiveConfig(), sftpSettings()]);
  const keys = await listKeys(users);
  // SFTP-only members can have system UIDs: list them too.
  const extra = (await loginUsers(true)).filter((u) => sftp.users.includes(u.name) && !users.some((x) => x.name === u.name));
  return [...users, ...extra].map((u) => accessOf(u, cfg, sftp, keys.filter((k) => k.user === u.name).length));
}

/** Allow or deny SSH logins for one user (DenyUsers / AllowUsers; PermitRootLogin for root). */
export async function setUserAccess(body: Record<string, unknown>): Promise<{ ok: true }> {
  const name = body.user;
  if (typeof name !== 'string' || !/^[a-z_][a-z0-9_.-]{0,31}\$?$/i.test(name)) throw bad('INVALID_INPUT', 'Invalid user name');
  if (typeof body.allow !== 'boolean') throw bad('INVALID_INPUT', '"allow" must be true or false');
  const u = (await loginUsers(true)).find((x) => x.name === name);
  if (!u) throw notFound(`User ${name}`);
  const c = await effectiveConfig();
  if (!c) throw bad('SSH_NOT_READY', 'The SSH server configuration could not be read');
  const allow = body.allow;
  const values: Record<string, string | null> = {};
  if (u.uid === 0) values.PermitRootLogin = allow ? (c.permitRootLogin === 'no' ? 'prohibit-password' : c.permitRootLogin) : 'no';
  const deny = c.denyUsers.filter((d) => d.split('@')[0] !== name);
  if (!allow && u.uid !== 0) deny.push(name);
  values.DenyUsers = deny.length ? deny.join(' ') : null;
  if (c.allowUsers.length) {
    const al = c.allowUsers.filter((a) => a.split('@')[0] !== name);
    if (allow) al.push(name);
    values.AllowUsers = al.length ? al.join(' ') : null;
  }
  await changeSshdConfig((t) => setDirectives(t, values));
  return { ok: true };
}
