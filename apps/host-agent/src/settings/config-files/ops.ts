// Author: RAUSHAN KUMAR CHAUDHARY
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { ConfigDirEntry, ConfigFile } from '@servix/types';
import { host } from '../../fs-util.js';
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostRead, hostStat, hostWhich, hostWrite } from '../../host-fs.js';
import { AgentError, bad } from '../../http.js';
import { checkEtcPath } from './policy.js';

const MAX = 1024 * 1024;
const BAK = '.servix-bak';

/** Owner, group and mode as the host's own `stat` reports them (names resolved on the host, not in this container). */
async function ownership(path: string): Promise<Pick<ConfigFile, 'owner' | 'group' | 'mode' | 'modeText'>> {
  // GNU stat first, then BusyBox/BSD-style fallbacks give the same four fields.
  const r = await hostCmd(['stat', '-c', '%U\t%G\t%a\t%A', path], 10_000);
  const [owner, group, mode, modeText] = r.code === 0 ? r.out.trim().split('\t') : [];
  return { owner: owner ?? null, group: group ?? null, mode: mode ?? null, modeText: modeText ?? null };
}

/** Files the server cannot start, log in or resolve names without. */
const ESSENTIAL = /^\/etc\/(passwd|group|fstab|hostname|hosts|resolv\.conf|sudoers|nsswitch\.conf|os-release|machine-id|ld\.so\.conf|ld\.so\.cache|inittab|shells|profile|pam\.d\/[^/]+|ssh\/sshd_config|systemd\/system\.conf|default\/grub|crypttab|mtab|localtime)$/;

export async function readConfigFile(v: unknown): Promise<ConfigFile> {
  const path = checkEtcPath(v);
  const s = await hostStat(path);
  if (s?.dir) throw bad('IS_DIRECTORY', `${path} is a folder`);
  if (s && s.size > MAX) throw bad('TOO_LARGE', `${path} is larger than 1 MB`);
  const content = s ? ((await hostRead(path)) ?? '') : '';
  if (content.includes('\0')) throw bad('BINARY', `${path} is not a text file`);
  return { path, exists: !!s, content, size: s?.size ?? 0, modifiedAt: s?.mtime.toISOString() ?? null, hasBackup: !!(await hostStat(path + BAK)), ...(await ownership(path)) };
}

export async function listConfigDir(v: unknown): Promise<ConfigDirEntry[]> {
  const dir = checkEtcPath(v, 'dir');
  const names = await readdir(host(dir)).catch(() => {
    throw bad('NOT_FOUND', `${dir} not found`);
  });
  const out: ConfigDirEntry[] = [];
  for (const name of names.sort()) {
    const s = await stat(host(join(dir, name))).catch(() => null);
    if (s && !name.endsWith(BAK)) out.push({ name, path: join(dir, name), size: s.size, modifiedAt: s.mtime.toISOString(), dir: s.isDirectory() });
  }
  return out;
}

/** Check a candidate file with the owning program before it replaces the real one. */
async function validate(path: string, content: string) {
  const checks: [RegExp, (f: string) => string[] | null][] = [
    [/^\/etc\/sudoers(\.d\/[^/]+)?$/, (f) => ['visudo', '-cf', f]],
    [/^\/etc\/ssh\/sshd_config$/, (f) => ['sshd', '-t', '-f', f]],
    [/^\/etc\/fstab$/, (f) => ['findmnt', '--verify', '--tab-file', f]],
  ];
  const hit = checks.find(([re]) => re.test(path));
  if (!hit || !(await hostWhich(hit[1]('x')![0]!))) return;
  const tmp = (await hostCmdOk(['mktemp', '/tmp/servix-check.XXXXXX'])).trim();
  try {
    await hostCmdOk(['sh', '-c', 'cat > "$1"', 'sh', tmp], 10_000, content);
    const r = await hostCmd(hit[1](tmp)!, 30_000);
    if (r.code !== 0) throw bad('INVALID_CONFIG', `${path} has errors: ${(r.err || r.out).trim().replaceAll(tmp, path).split('\n').slice(0, 3).join(' ')}`);
  } finally {
    await hostCmd(['rm', '-f', tmp]);
  }
}

/** Save with a copy of the previous version (<file>.servix-bak) and the program's own syntax check where one exists. */
export async function writeConfigFile(body: Record<string, unknown>): Promise<ConfigFile> {
  const path = checkEtcPath(body.path);
  const content = typeof body.content === 'string' ? body.content : null;
  if (content == null || content.length > MAX || content.includes('\0')) throw bad('INVALID_INPUT', 'Text up to 1 MB');
  const cur = await hostStat(path);
  if (cur?.dir) throw bad('IS_DIRECTORY', `${path} is a folder`);
  if (typeof body.expectedModifiedAt === 'string' && cur && cur.mtime.toISOString() !== body.expectedModifiedAt) throw new AgentError(409, 'CHANGED_ON_DISK', `${path} changed on the server since you opened it — reload it first`);
  await validate(path, content);
  if (cur) await hostCmdOk(['cp', '-p', path, path + BAK]);
  await hostWrite(path, content);
  return readConfigFile(path);
}

export async function restoreConfigFile(v: unknown): Promise<ConfigFile> {
  const path = checkEtcPath(v);
  if (!(await hostStat(path + BAK))) throw bad('NO_BACKUP', 'There is no earlier version of this file');
  await validate(path, (await hostRead(path + BAK)) ?? '');
  await hostCmdOk(['cp', '-p', path + BAK, path]);
  return readConfigFile(path);
}

/** The kept previous version (<file>.servix-bak), for a diff against the current file. */
export async function readConfigBackup(v: unknown): Promise<{ path: string; content: string; modifiedAt: string | null }> {
  const path = checkEtcPath(v);
  const s = await hostStat(path + BAK);
  if (!s) throw bad('NO_BACKUP', 'There is no earlier version of this file');
  if (s.size > MAX) throw bad('TOO_LARGE', 'The earlier version is larger than 1 MB');
  return { path, content: (await hostRead(path + BAK)) ?? '', modifiedAt: s.mtime.toISOString() };
}

/** Keep a copy of the file as it is now (replaces the previous copy). */
export async function backupConfigFile(v: unknown): Promise<ConfigFile> {
  const path = checkEtcPath(v);
  const s = await hostStat(path);
  if (!s || s.dir) throw bad('NOT_FOUND', `${path} is not a file`);
  await hostCmdOk(['cp', '-p', path, path + BAK]);
  return readConfigFile(path);
}

/** Delete a file under /etc; a copy stays as <file>.servix-bak so History can bring it back. */
export async function deleteConfigFile(v: unknown): Promise<{ ok: true }> {
  const path = checkEtcPath(v);
  const s = await hostStat(path);
  if (!s) throw bad('NOT_FOUND', `${path} not found`);
  if (s.dir) throw bad('IS_DIRECTORY', `${path} is a folder`);
  if (ESSENTIAL.test(path)) throw new AgentError(422, 'PROTECTED', `${path} is needed for this server to boot, log in or resolve names. Edit it instead of deleting it.`);
  await hostCmdOk(['cp', '-p', path, path + BAK]);
  await hostCmdOk(['rm', '-f', '--', path]);
  return { ok: true };
}

/** chmod / chown one file under /etc. */
export async function setConfigFileMode(body: Record<string, unknown>): Promise<ConfigFile> {
  const path = checkEtcPath(body.path);
  const s = await hostStat(path);
  if (!s || s.dir) throw bad('NOT_FOUND', `${path} is not a file`);
  const mode = typeof body.mode === 'string' ? body.mode.trim() : '';
  if (mode && !/^[0-7]{3,4}$/.test(mode)) throw bad('INVALID_INPUT', 'Permissions: 3 or 4 octal digits, e.g. 644');
  const name = (x: unknown, what: string) => {
    const t = typeof x === 'string' ? x.trim() : '';
    if (t && !/^[A-Za-z_][A-Za-z0-9_.-]{0,31}\$?$|^\d{1,10}$/.test(t)) throw bad('INVALID_INPUT', `Invalid ${what}`);
    return t;
  };
  const owner = name(body.owner, 'owner');
  const group = name(body.group, 'group');
  if (!mode && !owner && !group) throw bad('INVALID_INPUT', 'Nothing to change');
  // Loosening these would let any local user read credentials or take over sudo/ssh.
  if (mode && /^\/etc\/(sudoers(\.d\/[^/]+)?|ssh\/sshd_config)$/.test(path) && Number.parseInt(mode.slice(-1), 8) & 2) throw new AgentError(422, 'PROTECTED', `${path} must not be writable by everyone`);
  if (owner || group) await hostCmdOk(['chown', `${owner}${group ? `:${group}` : ''}`, '--', path]);
  if (mode) await hostCmdOk(['chmod', mode, '--', path]);
  return readConfigFile(path);
}

/** Files and folders under /etc whose name contains the text (up to 200). */
export async function searchConfigFiles(v: unknown): Promise<ConfigDirEntry[]> {
  const q = typeof v === 'string' ? v.trim() : '';
  if (q.length < 2 || q.length > 64 || /[\0\n*?[\]\\]/.test(q)) throw bad('INVALID_INPUT', 'Search for 2–64 characters');
  const r = await hostCmd(['find', '/etc', '-xdev', '-iname', `*${q}*`, '-not', '-name', `*${BAK}`], 30_000);
  const out: ConfigDirEntry[] = [];
  for (const path of r.out.split('\n').filter(Boolean).sort().slice(0, 400)) {
    try {
      checkEtcPath(path);
    } catch {
      continue;
    }
    const st = await hostStat(path);
    if (st) out.push({ name: path.split('/').pop()!, path, size: st.size, modifiedAt: st.mtime.toISOString(), dir: st.dir });
    if (out.length >= 200) break;
  }
  return out;
}
