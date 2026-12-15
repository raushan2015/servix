// Author: RAUSHAN KUMAR CHAUDHARY
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { SmbGroup, SmbUser } from '@servix/types';
import { env } from '../env.js';
import { AgentError, bad, notFound } from '../http.js';
import { hostCmd, hostCmdOk } from './cmd.js';

const NAME = /^[a-z_][a-z0-9_-]{0,31}$/;
const checkName = (v: unknown, what: string): string => {
  if (typeof v !== 'string' || !NAME.test(v)) throw bad('INVALID_NAME', `${what} names use lowercase letters, digits, - and _ (max 32), starting with a letter`);
  return v;
};
const checkPassword = (v: unknown): string => {
  if (typeof v !== 'string' || v.length < 8 || v.length > 128 || /[\n\r]/.test(v)) throw bad('INVALID_PASSWORD', 'Passwords need 8–128 characters');
  return v;
};

// ── Groups Servix created (so the page lists them even before they have members) ──
const metaFile = () => join(env.stateDir, process.env.SMB_TARGET_PID ? 'smb-groups.dev.json' : 'smb-groups.json');
async function managedGroups(): Promise<string[]> {
  try {
    return JSON.parse(await readFile(metaFile(), 'utf8')) as string[];
  } catch {
    return [];
  }
}
async function saveManagedGroups(list: string[]) {
  await mkdir(env.stateDir, { recursive: true });
  await writeFile(metaFile(), JSON.stringify([...new Set(list)].sort()));
}

interface UnixGroup {
  name: string;
  gid: number;
  members: string[];
}
async function unixGroups(): Promise<UnixGroup[]> {
  const r = await hostCmd(['getent', 'group']);
  return r.out
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split(':'))
    .map(([name, , gid, members]) => ({ name: name!, gid: Number(gid), members: members ? members.split(',').filter(Boolean) : [] }));
}

/** Samba users (pdbedit) with their unix groups. */
export async function listUsers(): Promise<SmbUser[]> {
  const r = await hostCmd(['pdbedit', '-L', '-v']);
  if (r.code !== 0) return [];
  const groups = await unixGroups();
  const users: SmbUser[] = [];
  for (const block of r.out.split(/^-{5,}$/m)) {
    const get = (k: string) => new RegExp(`^${k}:[ \\t]*(.*)$`, 'm').exec(block)?.[1]?.trim() ?? '';
    const name = get('Unix username');
    if (!name) continue;
    const uidLine = await hostCmd(['id', '-u', name]);
    users.push({
      name,
      fullName: get('Full Name'),
      uid: Number(uidLine.out.trim()) || null,
      enabled: !/D/.test(get('Account Flags')),
      groups: groups.filter((g) => g.members.includes(name)).map((g) => g.name),
      access: [],
    });
  }
  return users.sort((a, b) => a.name.localeCompare(b.name));
}

export async function listGroups(): Promise<SmbGroup[]> {
  const [groups, users, managed] = await Promise.all([unixGroups(), listUsers(), managedGroups()]);
  const smbUsers = new Set(users.map((u) => u.name));
  // Groups that matter for shares: ours, or ones with at least one Samba user in them (system groups hidden).
  return groups
    .filter((g) => managed.includes(g.name) || (g.gid >= 1000 && g.gid < 60000 && g.members.some((m) => smbUsers.has(m))))
    .map((g) => ({ name: g.name, gid: g.gid, members: g.members, managed: managed.includes(g.name) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function setSmbPassword(name: string, password: string, add: boolean) {
  // smbpasswd -s reads the password twice from stdin.
  await hostCmdOk(['smbpasswd', '-s', ...(add ? ['-a'] : []), name], 20_000, `${password}\n${password}\n`);
}

/** New Samba user: a login-less system account plus its Samba password. */
export async function createUser(body: Record<string, unknown>): Promise<{ ok: true }> {
  const name = checkName(body.name, 'User');
  const password = checkPassword(body.password);
  const exists = (await hostCmd(['id', '-u', name])).code === 0;
  if (!exists) {
    const nologin = (await hostCmd(['sh', '-c', 'command -v nologin || echo /usr/sbin/nologin'])).out.trim();
    await hostCmdOk(['useradd', '--no-create-home', '--shell', nologin, ...(typeof body.fullName === 'string' && body.fullName ? ['--comment', body.fullName.replace(/[:\n]/g, ' ').slice(0, 60)] : []), name]);
  }
  await setSmbPassword(name, password, true);
  for (const g of Array.isArray(body.groups) ? body.groups : []) await addMember(g, name);
  return { ok: true };
}

export async function updateUser(body: Record<string, unknown>): Promise<{ ok: true }> {
  const name = checkName(body.name, 'User');
  if (!(await listUsers()).some((u) => u.name === name)) throw notFound('Samba user');
  if (body.password !== undefined && body.password !== '') await setSmbPassword(name, checkPassword(body.password), false);
  if (body.enabled === true) await hostCmdOk(['smbpasswd', '-e', name]);
  if (body.enabled === false) await hostCmdOk(['smbpasswd', '-d', name]);
  if (Array.isArray(body.groups)) {
    const want = new Set(body.groups.map((g) => checkName(g, 'Group')));
    const all = await unixGroups();
    const managed = await managedGroups();
    // Only groups the Samba page shows are changed; system groups are left alone.
    for (const g of all.filter((x) => managed.includes(x.name) || (x.gid >= 1000 && x.gid < 60000))) {
      const has = g.members.includes(name);
      if (want.has(g.name) && !has) await addMember(g.name, name);
      if (!want.has(g.name) && has) await hostCmdOk(['gpasswd', '-d', name, g.name]);
    }
    for (const g of want) if (!all.some((x) => x.name === g)) await addMember(g, name);
  }
  return { ok: true };
}

/** Remove from Samba; the system account goes too when Servix made it (no home, nologin shell). */
export async function deleteUser(body: Record<string, unknown>): Promise<{ ok: true }> {
  const name = checkName(body.name, 'User');
  await hostCmdOk(['pdbedit', '-x', name]);
  const pw = (await hostCmd(['getent', 'passwd', name])).out.trim().split(':');
  const uid = Number(pw[2]);
  if (body.removeAccount === true && uid >= 1000 && /nologin|false/.test(pw[6] ?? '')) await hostCmd(['userdel', name]);
  return { ok: true };
}

async function addMember(group: unknown, user: string) {
  const g = checkName(group, 'Group');
  if ((await hostCmd(['getent', 'group', g])).code !== 0) {
    await hostCmdOk(['groupadd', g]);
    await saveManagedGroups([...(await managedGroups()), g]);
  }
  await hostCmdOk(['gpasswd', '-a', user, g]);
}

export async function createGroup(body: Record<string, unknown>): Promise<{ ok: true }> {
  const name = checkName(body.name, 'Group');
  if ((await hostCmd(['getent', 'group', name])).code === 0) throw new AgentError(409, 'SMB_GROUP_EXISTS', `Group ${name} already exists`);
  await hostCmdOk(['groupadd', name]);
  await saveManagedGroups([...(await managedGroups()), name]);
  for (const m of Array.isArray(body.members) ? body.members : []) await hostCmdOk(['gpasswd', '-a', checkName(m, 'User'), name]);
  return { ok: true };
}

export async function setGroupMembers(body: Record<string, unknown>): Promise<{ ok: true }> {
  const name = checkName(body.name, 'Group');
  const g = (await unixGroups()).find((x) => x.name === name);
  if (!g) throw notFound('Group');
  const want = (Array.isArray(body.members) ? body.members : []).map((m) => checkName(m, 'User'));
  await hostCmdOk(['gpasswd', '-M', want.join(','), name]);
  return { ok: true };
}

/** Only groups Servix created can be deleted here. */
export async function deleteGroup(body: Record<string, unknown>): Promise<{ ok: true }> {
  const name = checkName(body.name, 'Group');
  const managed = await managedGroups();
  if (!managed.includes(name)) throw new AgentError(409, 'SMB_GROUP_NOT_MANAGED', `${name} is a system group — it is not deleted from here.`);
  await hostCmdOk(['groupdel', name]);
  await saveManagedGroups(managed.filter((g) => g !== name));
  return { ok: true };
}
