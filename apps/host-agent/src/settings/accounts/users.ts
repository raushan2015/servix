// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostUser } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostRead, hostWrite } from '../../host-fs.js';
import { AgentError, bad, notFound } from '../../http.js';
import { lastLogins } from './logins.js';
import { groupsList, NO_LOGIN, parsePasswd, parseShadow, uidMin } from './passwd.js';
import { sudoGroup, sudoRules } from './sudoers.js';
import { accountTools, USER_NAME } from './tools.js';

async function shells(): Promise<string[]> {
  const t = (await hostRead('/etc/shells')) ?? '';
  return [...new Set([...t.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('/')), '/usr/sbin/nologin', '/sbin/nologin', '/bin/false'])];
}
export { shells as loginShells };

export async function listUsers(): Promise<HostUser[]> {
  const [passwd, shadow, defs, groups, rules, last] = await Promise.all([hostRead('/etc/passwd'), hostRead('/etc/shadow'), hostRead('/etc/login.defs'), groupsList(), sudoRules(), lastLogins()]);
  const min = uidMin(defs ?? '');
  const sh = parseShadow(shadow ?? '');
  const users = parsePasswd(passwd ?? '', groups);
  const homes = users.filter((u) => u.uid === 0 || (u.uid >= min && u.uid < 60000)).map((u) => u.home);
  // Home folder birth times (filesystems that record them), in one call.
  const born = new Map<string, string>();
  if (homes.length) {
    const r = await hostCmd(['stat', '-c', '%W %n', ...homes], 10_000);
    for (const l of r.out.split('\n')) {
      const m = /^(\d+) (.+)$/.exec(l);
      if (m && Number(m[1]) > 946_684_800) born.set(m[2]!, new Date(Number(m[1]) * 1000).toISOString());
    }
  }
  return users.map((u): HostUser => {
    const s = sh.get(u.name);
    const primary = groups.find((g) => g.gid === u.gid)?.name ?? null;
    const l = last.get(u.name);
    return {
      name: u.name,
      uid: u.uid,
      gid: u.gid,
      fullName: u.gecos.split(',')[0] ?? '',
      home: u.home,
      shell: u.shell,
      primaryGroup: primary,
      groups: u.groups.filter((g) => g !== primary),
      system: u.uid !== 0 && (u.uid < min || u.uid >= 60000) ? true : u.uid === 0,
      loginShell: !NO_LOGIN.test(u.shell),
      locked: s?.locked ?? false,
      noPassword: s?.noPassword ?? false,
      mustChange: s?.mustChange ?? false,
      sudo: u.uid === 0 || rules.users.includes(u.name) || u.groups.some((g) => rules.groups.includes(g)),
      lastLogin: l?.at ?? null,
      lastLoginFrom: l?.from ?? null,
      createdAt: born.get(u.home) ?? null,
      passwordChangedAt: s?.changedAt ?? null,
      passwordMaxDays: s?.maxDays ?? null,
    };
  });
}

async function findUser(name: unknown): Promise<HostUser> {
  if (typeof name !== 'string' || !USER_NAME.test(name)) throw bad('INVALID_INPUT', 'Invalid user name');
  const u = (await listUsers()).find((x) => x.name === name);
  if (!u) throw notFound(`User ${name}`);
  return u;
}

const text = (v: unknown, max: number, what: string) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (s.length > max || /[:\n\r]/.test(s)) throw bad('INVALID_INPUT', `${what}: up to ${max} characters, no ":"`);
  return s;
};

async function checkShell(v: unknown): Promise<string> {
  const s = typeof v === 'string' ? v : '';
  if (!(await shells()).includes(s)) throw bad('INVALID_INPUT', 'Choose a shell listed in /etc/shells');
  return s;
}

function checkPassword(v: unknown): string {
  if (typeof v !== 'string' || v.length < 8 || v.length > 256 || /[\n\r]/.test(v)) throw bad('WEAK_PASSWORD', 'Passwords need at least 8 characters (one line)');
  return v;
}

async function setPasswordRaw(name: string, password: string) {
  // user:password on stdin — never on the command line.
  await hostCmdOk(['chpasswd'], 30_000, `${name}:${password}\n`);
}

/** Edit one field of /etc/passwd (BusyBox has no usermod). */
async function editPasswdField(name: string, index: number, value: string) {
  const t = (await hostRead('/etc/passwd')) ?? '';
  let found = false;
  const next = t
    .split('\n')
    .map((l) => {
      const f = l.split(':');
      if (f[0] !== name) return l;
      found = true;
      f[index] = value;
      return f.join(':');
    })
    .join('\n');
  if (!found) throw notFound(`User ${name}`);
  await hostWrite('/etc/passwd', next);
}

/** Account expiry day in /etc/shadow (BusyBox has no usermod -e / chage). */
async function editShadowExpire(name: string, value: string) {
  const t = (await hostRead('/etc/shadow')) ?? '';
  const next = t
    .split('\n')
    .map((l) => {
      const f = l.split(':');
      if (f[0] !== name || f.length < 8) return l;
      f[7] = value;
      return f.join(':');
    })
    .join('\n');
  if (next !== t) await hostWrite('/etc/shadow', next, '640');
}

async function setSupplementary(name: string, want: string[], tools: 'shadow' | 'busybox', current: string[]) {
  const all = (await groupsList()).map((g) => g.name);
  const missing = want.find((g) => !all.includes(g));
  if (missing) throw bad('INVALID_INPUT', `Group ${missing} does not exist`);
  if (tools === 'shadow') return void (await hostCmdOk(['usermod', '-G', want.join(','), name]));
  for (const g of want.filter((x) => !current.includes(x))) await hostCmdOk(['addgroup', name, g]);
  for (const g of current.filter((x) => !want.includes(x))) await hostCmdOk(['delgroup', name, g]);
}

const groupList = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((g): g is string => typeof g === 'string' && /^[a-z_][a-z0-9_-]{0,31}$/.test(g)))] : []);

/** Create a local account (home folder, shell, groups, password, sudo). */
export async function createUser(b: Record<string, unknown>): Promise<HostUser> {
  const tools = await accountTools();
  if (!tools) throw new AgentError(422, 'NO_TOOLS', 'No user management tools (useradd or adduser) on this server');
  const name = typeof b.name === 'string' ? b.name : '';
  if (!USER_NAME.test(name)) throw bad('INVALID_INPUT', 'User name: lower-case letters, digits, - and _, starting with a letter');
  if ((await listUsers()).some((u) => u.name === name)) throw new AgentError(409, 'EXISTS', `${name} already exists`);
  if ((await groupsList()).some((g) => g.name === name)) throw new AgentError(409, 'EXISTS', `A group called ${name} already exists`);
  const fullName = text(b.fullName, 100, 'Full name');
  const shell = await checkShell(b.shell ?? '/bin/bash');
  const password = b.password ? checkPassword(b.password) : null;
  const groups = groupList(b.groups);
  const system = b.system === true;
  if (tools === 'shadow') await hostCmdOk(['useradd', ...(system ? ['-r'] : ['-m']), '-s', shell, '-c', fullName, ...(system ? [] : ['-U']), name], 60_000);
  else await hostCmdOk(['adduser', '-D', ...(system ? ['-S', '-H'] : []), '-s', shell, '-g', fullName, name], 60_000);
  try {
    if (groups.length) await setSupplementary(name, groups, tools, []);
    if (b.sudo === true) await setSudo(name, true);
    if (password) await setPasswordRaw(name, password);
    else if (tools === 'shadow') await hostCmd(['usermod', '-L', name]);
    if (password && b.mustChange === true && tools === 'shadow') await hostCmd(['chage', '-d', '0', name]);
  } catch (e) {
    // Don't leave half an account behind.
    await hostCmd(tools === 'shadow' ? ['userdel', '-r', name] : ['deluser', '--remove-home', name]);
    throw e;
  }
  return findUser(name);
}

/** Change full name, shell, supplementary groups, sudo. */
export async function updateUser(b: Record<string, unknown>): Promise<HostUser> {
  const u = await findUser(b.name);
  const tools = await accountTools();
  if (!tools) throw new AgentError(422, 'NO_TOOLS', 'No user management tools on this server');
  // Checked before anything is changed, so a refusal leaves the account as it was.
  if (b.sudo === true && !u.sudo) await requireSudoGroup();
  if (b.fullName !== undefined) {
    const v = text(b.fullName, 100, 'Full name');
    if (tools === 'shadow') await hostCmdOk(['usermod', '-c', v, u.name]);
    else await editPasswdField(u.name, 4, v);
  }
  if (b.shell !== undefined) {
    const v = await checkShell(b.shell);
    if (tools === 'shadow') await hostCmdOk(['usermod', '-s', v, u.name]);
    else await editPasswdField(u.name, 6, v);
  }
  if (b.groups !== undefined) await setSupplementary(u.name, groupList(b.groups), tools, u.groups);
  if (typeof b.sudo === 'boolean' && b.sudo !== u.sudo) await setSudo(u.name, b.sudo);
  return findUser(u.name);
}

/** Give or take sudo through the distro's sudo group. */
async function requireSudoGroup(): Promise<string> {
  const g = await sudoGroup();
  if (g) return g;
  if ((await hostCmd(['sh', '-c', 'command -v sudo'])).code !== 0) throw new AgentError(422, 'NO_SUDO', 'sudo is not installed on this server — install it first (Users & Groups › Sudo)');
  throw new AgentError(422, 'NO_SUDO_GROUP', 'sudoers grants sudo to no group — add a rule (e.g. %sudo ALL=(ALL:ALL) ALL) with Edit sudoers first');
}

export async function setSudo(name: string, on: boolean) {
  const g = await requireSudoGroup();
  const tools = await accountTools();
  if ((await groupsList()).every((x) => x.name !== g)) await hostCmdOk(tools === 'busybox' ? ['addgroup', '-S', g] : ['groupadd', '-r', g]);
  if (on) await hostCmdOk(tools === 'busybox' ? ['addgroup', name, g] : ['usermod', '-aG', g, name]);
  else {
    const r = await hostCmd(tools === 'busybox' ? ['delgroup', name, g] : ['gpasswd', '-d', name, g]);
    if (r.code !== 0 && !/not a member/i.test(r.err)) throw new AgentError(422, 'COMMAND_FAILED', (r.err || r.out).trim());
  }
}

export async function changePassword(b: Record<string, unknown>): Promise<{ ok: true }> {
  const u = await findUser(b.name);
  await setPasswordRaw(u.name, checkPassword(b.password));
  if (b.mustChange === true) {
    const r = await hostCmd(['chage', '-d', '0', u.name]);
    if (r.code !== 0) await hostCmd(['passwd', '-e', u.name]);
  }
  return { ok: true };
}

/** Lock (password locked + account expired) or unlock an account. */
export async function setLocked(b: Record<string, unknown>): Promise<HostUser> {
  const u = await findUser(b.name);
  if (u.uid === 0) throw bad('PROTECTED', 'root cannot be disabled here');
  const tools = await accountTools();
  if (b.locked === true) {
    if (tools === 'shadow') await hostCmdOk(['usermod', '-L', '-e', '1', u.name]);
    else {
      await hostCmdOk(['passwd', '-l', u.name]);
      await editShadowExpire(u.name, '1');
    }
    // End what they have open.
    await hostCmd(['pkill', '-KILL', '-u', u.name]);
  } else {
    if (tools === 'shadow') await hostCmdOk(['usermod', '-U', '-e', '', u.name]).catch(async () => hostCmdOk(['usermod', '-e', '', u.name]));
    else {
      await hostCmd(['passwd', '-u', u.name]);
      await editShadowExpire(u.name, '');
    }
  }
  return findUser(u.name);
}

export async function deleteUser(b: Record<string, unknown>): Promise<{ ok: true }> {
  const u = await findUser(b.name);
  if (u.uid === 0 || u.system) throw bad('PROTECTED', `${u.name} is a system account and can't be deleted here`);
  const tools = await accountTools();
  const running = await hostCmd(['pgrep', '-u', u.name]);
  if (running.code === 0 && b.force !== true) throw new AgentError(409, 'USER_BUSY', `${u.name} has running processes; log them out first (or force)`);
  if (running.code === 0) await hostCmd(['pkill', '-KILL', '-u', u.name]);
  const home = b.removeHome === true;
  await hostCmdOk(tools === 'busybox' ? ['deluser', ...(home ? ['--remove-home'] : []), u.name] : ['userdel', ...(home ? ['-r'] : []), u.name], 120_000);
  return { ok: true };
}
