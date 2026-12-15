// Author: RAUSHAN KUMAR CHAUDHARY
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { SmbAccessLevel, SmbGrant, SmbShare, SmbShareSettings } from '@servix/types';
import { env } from '../env.js';
import { AgentError, bad, notFound } from '../http.js';
import { hostCmd, hostCmdOk } from './cmd.js';
import { findSection, getBool, getKey, parseConf, readConf, removeSection, renameSection, setKeys, writeConf, type ConfSection } from './conf.js';

/** Sections that are not file shares. */
const SPECIAL = new Set(['global', 'printers', 'print$', 'homes']);
const SHARE_NAME = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,79}$/;
/** Shares may point anywhere under these roots (never at the system itself). */
const PATH_OK = /^\/(mnt|srv|home|media|data|opt|storage|tank|pool)(\/[^\0\n]*)?$/;

// ── Servix's own notes per share (created/updated times) ──
interface Meta {
  createdAt: string;
  updatedAt: string;
}
const metaFile = () => join(env.stateDir, process.env.SMB_TARGET_PID ? 'smb-shares.dev.json' : 'smb-shares.json');
async function readMeta(): Promise<Record<string, Meta>> {
  try {
    return JSON.parse(await readFile(metaFile(), 'utf8')) as Record<string, Meta>;
  } catch {
    return {};
  }
}
async function saveMeta(m: Record<string, Meta>) {
  await mkdir(env.stateDir, { recursive: true });
  await writeFile(metaFile(), JSON.stringify(m, null, 2));
}

// ── Folder sizes (du), refreshed in the background, at most every 10 minutes per path ──
const sizes = new Map<string, { at: number; bytes: number | null; running: boolean }>();
function sizeOf(path: string): number | null {
  const c = sizes.get(path);
  if (!c || (!c.running && Date.now() - c.at > 10 * 60_000)) {
    sizes.set(path, { at: Date.now(), bytes: c?.bytes ?? null, running: true });
    void hostCmd(['du', '-sbx', path], 5 * 60_000).then((r) => {
      const n = Number(r.out.split(/\s/)[0]);
      sizes.set(path, { at: Date.now(), bytes: Number.isFinite(n) && r.out ? n : null, running: false });
    });
  }
  return c?.bytes ?? null;
}
export const forgetSize = (path: string) => sizes.delete(path);

const list = (v: string | undefined) => (v ?? '').split(/[\s,]+/).map((x) => x.trim().replace(/^"|"$/g, '')).filter(Boolean);
const principal = (g: SmbGrant) => (g.kind === 'group' ? `@${g.name}` : g.name);

/** smb.conf user lists → grants. */
function grantsOf(s: ConfSection): SmbGrant[] {
  const readOnly = getBool(s, 'read only', true);
  const valid = list(getKey(s, 'valid users'));
  const write = new Set(list(getKey(s, 'write list')));
  const read = new Set(list(getKey(s, 'read list')));
  const admin = new Set(list(getKey(s, 'admin users')));
  const invalid = list(getKey(s, 'invalid users'));
  const level = (p: string): SmbAccessLevel => (admin.has(p) ? 'full' : read.has(p) ? 'read' : write.has(p) ? 'write' : readOnly ? 'read' : 'write');
  const toGrant = (p: string, lv: SmbAccessLevel): SmbGrant => (p.startsWith('@') || p.startsWith('+') ? { kind: 'group', name: p.replace(/^[@+&]+/, ''), level: lv } : { kind: 'user', name: p, level: lv });
  const grants: SmbGrant[] = [];
  if (getBool(s, 'guest ok', false)) grants.push({ kind: 'everyone', name: '', level: readOnly ? 'read' : 'write' });
  if (valid.length) {
    for (const p of valid) grants.push(toGrant(p, level(p)));
  } else if (!grants.length) grants.push({ kind: 'users', name: '', level: readOnly ? 'read' : 'write' });
  // Write/admin entries outside `valid users` only matter when valid users is empty.
  if (!valid.length) for (const p of new Set([...write, ...admin])) grants.push(toGrant(p, level(p)));
  for (const p of invalid) grants.push(toGrant(p, 'none'));
  return grants;
}

/** "Read/Write" + "Everyone" / "Family" / "Admins" / "Users" / "Owner Only". */
function labels(settings: SmbShareSettings): { accessLabel: string; whoLabel: string } {
  const g = settings.grants.filter((x) => x.level !== 'none');
  const canWrite = g.some((x) => x.level === 'write' || x.level === 'full');
  const accessLabel = canWrite ? 'Read/Write' : 'Read Only';
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  let whoLabel = 'No one';
  if (g.some((x) => x.kind === 'everyone')) whoLabel = 'Everyone';
  else if (g.some((x) => x.kind === 'users')) whoLabel = 'Users';
  else if (g.length === 1 && g[0]!.kind === 'group') whoLabel = cap(g[0]!.name);
  else if (g.length === 1) whoLabel = 'Owner Only';
  else if (g.length) whoLabel = g.every((x) => x.kind === 'group') ? g.map((x) => cap(x.name)).join(', ') : 'Users';
  return { accessLabel, whoLabel };
}

function settingsOf(s: ConfSection): SmbShareSettings {
  const vfs = list(getKey(s, 'vfs objects'));
  return {
    path: getKey(s, 'path') ?? '',
    comment: getKey(s, 'comment') ?? '',
    enabled: getBool(s, 'available', true),
    browseable: getBool(s, 'browseable', true),
    guestOk: getBool(s, 'guest ok', false),
    readOnly: getBool(s, 'read only', true),
    hideUnreadable: getBool(s, 'access based share enum', false),
    recycleBin: vfs.includes('recycle'),
    audit: vfs.includes('full_audit'),
    customVfs: vfs.filter((v) => v !== 'recycle' && v !== 'full_audit').join(' '),
    hostsAllow: getKey(s, 'hosts allow') ?? '',
    hostsDeny: getKey(s, 'hosts deny') ?? '',
    grants: grantsOf(s),
  };
}

export async function listShares(connections: Map<string, number> = new Map()): Promise<SmbShare[]> {
  const { sections } = parseConf(await readConf());
  const meta = await readMeta();
  const out: SmbShare[] = [];
  for (const s of sections) {
    if (SPECIAL.has(s.name.toLowerCase()) || getBool(s, 'printable', false)) continue;
    const st = settingsOf(s);
    const exists = st.path ? (await hostCmd(['test', '-d', st.path])).code === 0 : false;
    out.push({
      name: s.name,
      ...st,
      sizeBytes: exists ? sizeOf(st.path) : null,
      connections: connections.get(s.name.toLowerCase()) ?? 0,
      managed: !!meta[s.name],
      createdAt: meta[s.name]?.createdAt ?? null,
      updatedAt: meta[s.name]?.updatedAt ?? null,
      pathExists: exists,
      ...labels(st),
    });
  }
  return out;
}

export async function findShare(name: unknown): Promise<SmbShare> {
  const s = (await listShares()).find((x) => x.name.toLowerCase() === String(name).toLowerCase());
  if (!s) throw notFound('Share');
  return s;
}

// ── Writes ──

const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\n\r]/g, ' ').trim().slice(0, max) : '');
const hostList = (v: unknown) => str(v, 500).replace(/[^A-Za-z0-9.:/,_\s-]/g, '');

function parseGrants(v: unknown): SmbGrant[] {
  if (!Array.isArray(v)) return [];
  const NAME = /^[a-z_][a-z0-9_.-]{0,31}$/i;
  return v.flatMap((g): SmbGrant[] => {
    const x = g as Partial<SmbGrant>;
    if (!x || !['everyone', 'users', 'user', 'group'].includes(x.kind as string) || !['full', 'write', 'read', 'none'].includes(x.level as string)) return [];
    if ((x.kind === 'user' || x.kind === 'group') && !NAME.test(x.name ?? '')) throw bad('INVALID_GRANT', `Invalid ${x.kind} name "${x.name}"`);
    return [{ kind: x.kind!, name: x.kind === 'user' || x.kind === 'group' ? x.name! : '', level: x.level! }];
  });
}

/** Settings → smb.conf keys (null removes a key). */
function keysFor(st: SmbShareSettings, journald: boolean): [string, string | null][] {
  const g = st.grants;
  const everyone = g.find((x) => x.kind === 'everyone' && x.level !== 'none');
  const users = g.find((x) => x.kind === 'users' && x.level !== 'none');
  const named = g.filter((x) => x.kind === 'user' || x.kind === 'group');
  const allowed = named.filter((x) => x.level !== 'none');
  const open = !!everyone || !!users;
  const anyWrite = (x?: SmbGrant) => x?.level === 'write' || x?.level === 'full';
  // Default for everyone who gets in without an explicit entry.
  const readOnly = open ? !anyWrite(everyone ?? users) : true;
  const vfs = [...st.customVfs.split(/\s+/).filter(Boolean), ...(st.recycleBin ? ['recycle'] : []), ...(st.audit ? ['full_audit'] : [])];
  return [
    ['path', st.path],
    ['comment', st.comment || null],
    ['browseable', st.browseable ? 'yes' : 'no'],
    ['available', st.enabled ? null : 'no'],
    ['guest ok', everyone ? 'yes' : 'no'],
    ['read only', readOnly ? 'yes' : 'no'],
    // Open shares list nobody in valid users; closed ones list exactly who may enter.
    ['valid users', open || !allowed.length ? null : allowed.map(principal).join(' ')],
    ['write list', allowed.filter((x) => x.level === 'write' || x.level === 'full').map(principal).join(' ') || null],
    ['read list', open && !readOnly ? allowed.filter((x) => x.level === 'read').map(principal).join(' ') || null : null],
    ['admin users', allowed.filter((x) => x.level === 'full').map(principal).join(' ') || null],
    ['invalid users', named.filter((x) => x.level === 'none').map(principal).join(' ') || null],
    ['access based share enum', st.hideUnreadable ? 'yes' : null],
    ['hosts allow', st.hostsAllow || null],
    ['hosts deny', st.hostsDeny || null],
    ['vfs objects', vfs.length ? [...new Set(vfs)].join(' ') : null],
    ['recycle:repository', st.recycleBin ? '.recycle/%U' : null],
    ['recycle:keeptree', st.recycleBin ? 'yes' : null],
    ['recycle:versions', st.recycleBin ? 'yes' : null],
    ['recycle:touch', st.recycleBin ? 'yes' : null],
    ['full_audit:prefix', st.audit ? '%u|%I|%S' : null],
    ['full_audit:success', st.audit ? 'create_file mkdirat renameat unlinkat fchmod fchown' : null],
    ['full_audit:failure', st.audit ? 'none' : null],
    ['full_audit:facility', st.audit && journald ? 'LOCAL5' : null],
    ['full_audit:priority', st.audit && journald ? 'NOTICE' : null],
    ['full_audit:syslog', st.audit && !journald ? 'false' : null],
    ['create mask', '0664'],
    ['directory mask', '0775'],
  ];
}

async function hasJournald() {
  return (await hostCmd(['sh', '-c', 'test -d /run/systemd/journal && command -v journalctl'])).code === 0;
}

/** Without journald, audit lines go to Samba's own log — which needs the full_audit debug class. */
function withAuditLogLevel(text: string, st: SmbShareSettings, journald: boolean): string {
  if (!st.audit || journald) return text;
  const g = findSection(parseConf(text).sections, 'global');
  const cur = getKey(g, 'log level') ?? '0';
  return cur.includes('full_audit') ? text : setKeys(text, 'global', [['log level', `${cur} full_audit:1`]]);
}

function settingsFrom(body: Record<string, unknown>, base?: SmbShareSettings): SmbShareSettings {
  const path = str(body.path ?? base?.path, 400).replace(/\/+$/, '');
  if (!PATH_OK.test(path) || path.split('/').includes('..')) throw bad('INVALID_PATH', 'Share a folder under /mnt, /srv, /home, /media or /data');
  const grants = body.grants === undefined ? (base?.grants ?? []) : parseGrants(body.grants);
  if (!grants.some((g) => g.level !== 'none')) throw bad('NO_ACCESS', 'Give at least one user, group or everyone access');
  return {
    path,
    comment: body.comment === undefined ? (base?.comment ?? '') : str(body.comment, 200),
    enabled: bool(body.enabled, base?.enabled ?? true),
    browseable: bool(body.browseable, base?.browseable ?? true),
    guestOk: grants.some((g) => g.kind === 'everyone' && g.level !== 'none'),
    readOnly: base?.readOnly ?? true,
    hideUnreadable: bool(body.hideUnreadable, base?.hideUnreadable ?? false),
    recycleBin: bool(body.recycleBin, base?.recycleBin ?? false),
    audit: bool(body.audit, base?.audit ?? true),
    customVfs: body.customVfs === undefined ? (base?.customVfs ?? '') : str(body.customVfs, 200).replace(/[^A-Za-z0-9_\s]/g, ''),
    hostsAllow: body.hostsAllow === undefined ? (base?.hostsAllow ?? '') : hostList(body.hostsAllow),
    hostsDeny: body.hostsDeny === undefined ? (base?.hostsDeny ?? '') : hostList(body.hostsDeny),
    grants,
  };
}

/**
 * Folder permissions that let the granted people actually read/write:
 * POSIX ACLs (+ defaults so new files inherit) where setfacl exists, else
 * group ownership with setgid. Guests write as the guest account, so a share
 * everyone may write to is opened up (0777).
 */
export async function applyFolderPermissions(st: SmbShareSettings): Promise<string> {
  const g = st.grants.filter((x) => x.level !== 'none');
  const writes = (x: SmbGrant) => x.level === 'write' || x.level === 'full';
  const everyone = g.find((x) => x.kind === 'everyone' || x.kind === 'users');
  if (everyone) {
    await hostCmdOk(['chmod', writes(everyone) ? '0777' : '0755', st.path]);
    return writes(everyone) ? 'Open to everyone (0777)' : 'Readable by everyone (0755)';
  }
  const named = g.filter((x) => x.kind === 'user' || x.kind === 'group');
  const acl = (await hostCmd(['sh', '-c', 'command -v setfacl'])).code === 0;
  if (acl) {
    const spec = named.map((x) => `${x.kind === 'group' ? 'g' : 'u'}:${x.name}:${writes(x) ? 'rwX' : 'rX'}`).join(',');
    await hostCmdOk(['chmod', '0770', st.path]);
    await hostCmdOk(['setfacl', '-R', '-m', spec, st.path], 5 * 60_000);
    await hostCmdOk(['setfacl', '-R', '-d', '-m', spec, st.path], 5 * 60_000);
    return `ACLs: ${spec}`;
  }
  // No ACL tools: the first writing group (or the only user) owns the folder.
  const group = named.find((x) => x.kind === 'group' && writes(x)) ?? named.find((x) => x.kind === 'group');
  const user = named.length === 1 && named[0]!.kind === 'user' ? named[0]! : null;
  if (user) {
    await hostCmdOk(['chown', '-R', user.name, st.path], 5 * 60_000);
    await hostCmdOk(['chmod', '0700', st.path]);
    return `Owned by ${user.name} (0700)`;
  }
  if (group) {
    await hostCmdOk(['chgrp', '-R', group.name, st.path], 5 * 60_000);
    await hostCmdOk(['chmod', '2775', st.path]);
    return `Group ${group.name} (2775, new files keep the group)`;
  }
  return 'Unchanged';
}

export async function fixPermissions(body: Record<string, unknown>): Promise<{ result: string }> {
  const s = await findShare(body.name);
  if (!s.pathExists) throw bad('NO_FOLDER', `${s.path} does not exist`);
  return { result: await applyFolderPermissions(s) };
}

export async function createShare(body: Record<string, unknown>): Promise<SmbShare> {
  const name = str(body.name, 80);
  if (!SHARE_NAME.test(name) || SPECIAL.has(name.toLowerCase())) throw bad('INVALID_NAME', 'Share names use letters, digits, space, . _ - (max 80)');
  const text = await readConf();
  if (findSection(parseConf(text).sections, name)) throw new AgentError(409, 'SMB_SHARE_EXISTS', `A share called ${name} already exists`);
  const st = settingsFrom(body);
  const existed = (await hostCmd(['test', '-d', st.path])).code === 0;
  if (!existed) {
    if (body.createFolder === false) throw bad('NO_FOLDER', `${st.path} does not exist`);
    await hostCmdOk(['mkdir', '-p', st.path]);
  }
  // A new folder gets permissions to match; an existing one only when asked (it may hold other data).
  if (!existed || body.applyPermissions === true) await applyFolderPermissions(st);
  const journald = await hasJournald();
  await writeConf(withAuditLogLevel(setKeys(text, name, keysFor(st, journald)), st, journald));
  const now = new Date().toISOString();
  await saveMeta({ ...(await readMeta()), [name]: { createdAt: now, updatedAt: now } });
  return findShare(name);
}

export async function updateShare(body: Record<string, unknown>): Promise<SmbShare> {
  const cur = await findShare(body.name);
  const st = settingsFrom(body, cur);
  let text = await readConf();
  let name = cur.name;
  const rename = typeof body.newName === 'string' && body.newName.trim() && body.newName.trim() !== cur.name ? body.newName.trim() : null;
  if (rename) {
    if (!SHARE_NAME.test(rename) || SPECIAL.has(rename.toLowerCase())) throw bad('INVALID_NAME', 'Share names use letters, digits, space, . _ - (max 80)');
    if (findSection(parseConf(text).sections, rename)) throw new AgentError(409, 'SMB_SHARE_EXISTS', `A share called ${rename} already exists`);
    text = renameSection(text, cur.name, rename);
    name = rename;
  }
  const journald = await hasJournald();
  await writeConf(withAuditLogLevel(setKeys(text, name, keysFor(st, journald)), st, journald));
  if (body.applyPermissions === true && (await hostCmd(['test', '-d', st.path])).code === 0) await applyFolderPermissions(st);
  const meta = await readMeta();
  const prev = meta[cur.name];
  delete meta[cur.name];
  meta[name] = { createdAt: prev?.createdAt ?? new Date().toISOString(), updatedAt: new Date().toISOString() };
  await saveMeta(meta);
  if (st.path !== cur.path) forgetSize(cur.path);
  return findShare(name);
}

export async function setShareEnabled(body: Record<string, unknown>): Promise<SmbShare> {
  const cur = await findShare(body.name);
  const text = await readConf();
  await writeConf(setKeys(text, cur.name, [['available', body.enabled === false ? 'no' : null]]));
  const meta = await readMeta();
  meta[cur.name] = { createdAt: meta[cur.name]?.createdAt ?? new Date().toISOString(), updatedAt: new Date().toISOString() };
  await saveMeta(meta);
  return findShare(cur.name);
}

/** Removes the share from smb.conf; the folder and its files stay. */
export async function deleteShare(body: Record<string, unknown>): Promise<{ ok: true }> {
  const cur = await findShare(body.name);
  await writeConf(removeSection(await readConf(), cur.name));
  const meta = await readMeta();
  delete meta[cur.name];
  await saveMeta(meta);
  return { ok: true };
}

/** Filesystem size of the folder a share lives on. */
export async function shareStorage(name: unknown) {
  const s = await findShare(name);
  const r = await hostCmd(['df', '-B1', '--output=size,avail', s.path]);
  const [size, avail] = (r.out.trim().split('\n')[1] ?? '').trim().split(/\s+/).map(Number);
  return { share: s.name, path: s.path, usedBytes: s.sizeBytes, totalBytes: size || 0, freeBytes: avail || 0 };
}
