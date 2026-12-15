// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostGroup } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostRead } from '../../host-fs.js';
import { AgentError, bad, notFound } from '../../http.js';
import { gidMin, groupsList, parsePasswd } from './passwd.js';
import { sudoRules } from './sudoers.js';
import { accountTools, GROUP_NAME, USER_NAME } from './tools.js';

/** What well-known groups are for (the same on every distribution). */
const KNOWN: Record<string, string> = {
  root: 'System root group',
  sudo: 'Users with sudo privileges',
  wheel: 'Users with sudo (administrator) privileges',
  admin: 'Administrators (legacy sudo group)',
  adm: 'System log readers',
  docker: 'Docker users group',
  libvirt: 'Virtual machine managers',
  kvm: 'Access to hardware virtualization',
  lxd: 'LXD container managers',
  incus: 'Incus container managers',
  users: 'Standard users',
  nogroup: 'Unmapped user group',
  nobody: 'Unmapped user group',
  sftponly: 'SFTP access only (Remote Access)',
  ssh: 'SSH access',
  'systemd-journal': 'Journal readers',
  plugdev: 'Removable devices',
  dialout: 'Serial ports and modems',
  audio: 'Sound devices',
  video: 'Video devices',
  cdrom: 'Optical drives',
  lpadmin: 'Printer administrators',
  www: 'Web server files',
  'www-data': 'Web server files',
  shadow: 'Password file readers',
  disk: 'Raw disk access',
  tty: 'Terminals',
  render: 'GPU render nodes',
  input: 'Input devices',
  netdev: 'Network devices',
  staff: 'Local system changes (/usr/local)',
};

export async function listGroups(): Promise<HostGroup[]> {
  const [groups, passwd, defs, rules] = await Promise.all([groupsList(), hostRead('/etc/passwd'), hostRead('/etc/login.defs'), sudoRules()]);
  const users = parsePasswd(passwd ?? '', groups);
  const min = gidMin(defs ?? '');
  return groups.map((g) => {
    const primaryOf = users.filter((u) => u.gid === g.gid).map((u) => u.name);
    const system = g.gid < min || g.gid >= 60000;
    return {
      name: g.name,
      gid: g.gid,
      members: [...new Set([...primaryOf, ...g.members])],
      system,
      description: KNOWN[g.name] ?? (primaryOf.length === 1 && primaryOf[0] === g.name ? `${g.name} primary group` : primaryOf.length ? `Primary group of ${primaryOf.join(', ')}` : ''),
      sudo: rules.groups.includes(g.name),
    };
  });
}

async function findGroup(name: unknown) {
  if (typeof name !== 'string' || !GROUP_NAME.test(name)) throw bad('INVALID_INPUT', 'Invalid group name');
  const g = (await listGroups()).find((x) => x.name === name);
  if (!g) throw notFound(`Group ${name}`);
  return g;
}

export async function createGroup(b: Record<string, unknown>): Promise<HostGroup> {
  const name = typeof b.name === 'string' ? b.name : '';
  if (!GROUP_NAME.test(name)) throw bad('INVALID_INPUT', 'Group name: lower-case letters, digits, - and _, starting with a letter');
  if ((await groupsList()).some((g) => g.name === name)) throw new AgentError(409, 'EXISTS', `${name} already exists`);
  const gid = b.gid == null || b.gid === '' ? null : Number(b.gid);
  if (gid != null && (!Number.isInteger(gid) || gid < 1 || gid > 59999)) throw bad('INVALID_INPUT', 'GID: 1–59999');
  const system = b.system === true;
  const tools = await accountTools();
  await hostCmdOk(tools === 'busybox' ? ['addgroup', ...(system ? ['-S'] : []), ...(gid != null ? ['-g', String(gid)] : []), name] : ['groupadd', ...(system ? ['-r'] : []), ...(gid != null ? ['-g', String(gid)] : []), name]);
  const members = Array.isArray(b.members) ? b.members.filter((m): m is string => typeof m === 'string' && USER_NAME.test(m)) : [];
  for (const m of members) await addMember({ group: name, user: m });
  return findGroup(name);
}

export async function deleteGroup(b: Record<string, unknown>): Promise<{ ok: true }> {
  const g = await findGroup(b.name);
  if (g.system) throw bad('PROTECTED', `${g.name} is a system group and can't be deleted here`);
  const users = parsePasswd((await hostRead('/etc/passwd')) ?? '', await groupsList());
  const primary = users.filter((u) => u.gid === g.gid).map((u) => u.name);
  if (primary.length) throw new AgentError(409, 'PRIMARY_GROUP', `${g.name} is the primary group of ${primary.join(', ')}`);
  const tools = await accountTools();
  await hostCmdOk(tools === 'busybox' ? ['delgroup', g.name] : ['groupdel', g.name]);
  return { ok: true };
}

export async function addMember(b: Record<string, unknown>): Promise<HostGroup> {
  const g = await findGroup(b.group);
  const user = typeof b.user === 'string' ? b.user : '';
  if (!USER_NAME.test(user) || !parsePasswd((await hostRead('/etc/passwd')) ?? '', []).some((u) => u.name === user)) throw bad('INVALID_INPUT', `No user called ${user}`);
  const tools = await accountTools();
  await hostCmdOk(tools === 'busybox' ? ['addgroup', user, g.name] : ['gpasswd', '-a', user, g.name]);
  return findGroup(g.name);
}

export async function removeMember(b: Record<string, unknown>): Promise<HostGroup> {
  const g = await findGroup(b.group);
  const user = typeof b.user === 'string' ? b.user : '';
  const users = parsePasswd((await hostRead('/etc/passwd')) ?? '', []);
  if (users.some((u) => u.name === user && u.gid === g.gid)) throw new AgentError(409, 'PRIMARY_GROUP', `${g.name} is ${user}'s primary group`);
  const tools = await accountTools();
  const r = await hostCmd(tools === 'busybox' ? ['delgroup', user, g.name] : ['gpasswd', '-d', user, g.name]);
  if (r.code !== 0) throw new AgentError(422, 'COMMAND_FAILED', (r.err || r.out).trim());
  return findGroup(g.name);
}
