// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask, NfsExport, NfsExportClient, NfsExportsOverview, NfsSquash } from '@servix/types';
import { hostCmd, hostCmdOk } from '../host-cmd.js';
import { hostRead, hostStat, hostWhich, hostWrite } from '../host-fs.js';
import { AgentError, bad, notFound } from '../http.js';
import { serviceCtl } from '../settings/service-ctl.js';
import { installTool } from '../settings/tools/actions.js';

const conflict = (message: string) => new AgentError(409, 'NFS_EXPORT_CONFLICT', message);
const ok = { ok: true } as const;
/** exportfs reads every *.exports file here after /etc/exports; this one is ours alone. */
const DIR = '/etc/exports.d';
const FILE = `${DIR}/servix.exports`;
const HEADER = '# Folders shared from Servix (Storage › NFS shares). Changed there: edits made here are overwritten.';
const SERVICES = ['nfs-server', 'nfs-kernel-server', 'nfs'];
const PATH_OK = /^\/(mnt|srv|home|media|data|opt|storage|tank|pool)(\/[A-Za-z0-9._@+ -]+)*$/;
/** A host name, an address, a network (a.b.c.d/nn) or a name pattern (*.lan). No brackets, commas or spaces: they would end the entry. */
const CLIENT = /^(\*|[A-Za-z0-9*?_.:-]{1,253}(\/\d{1,3})?)$/;

export interface ParsedExport {
  path: string;
  clients: NfsExportClient[];
  squash: NfsSquash;
}

const unescape = (s: string) => s.replace(/\\([0-7]{3})/g, (_, o: string) => String.fromCharCode(parseInt(o, 8)));
const escape = (s: string) => s.replace(/[ \t\\"#]/g, (c) => `\\${c.charCodeAt(0).toString(8).padStart(3, '0')}`);

/** The folders in an exports file, with who may mount each. Pure (tested). */
export function parseExports(text: string): ParsedExport[] {
  const out: ParsedExport[] = [];
  for (const raw of text.replace(/\\\n/g, ' ').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const quoted = /^"([^"]*)"\s*(.*)$/.exec(line);
    const plain = /^(\S+)\s*(.*)$/.exec(line);
    const path = quoted ? quoted[1]! : unescape(plain![1]!);
    const rest = (quoted ? quoted[2]! : plain![2]!).replace(/\s#.*$/, '');
    if (!path.startsWith('/')) continue;
    let defaults: string[] = [];
    const clients: NfsExportClient[] = [];
    const all: string[] = [];
    for (const tok of rest.split(/\s+/).filter(Boolean)) {
      if (tok.startsWith('-')) {
        defaults = tok.slice(1).split(',');
        continue;
      }
      const m = /^([^()]*)(?:\(([^)]*)\))?$/.exec(tok);
      if (!m) continue;
      const opts = [...defaults, ...(m[2] ? m[2].split(',') : [])];
      all.push(...opts);
      // Read-only is NFS's own default: "rw" has to be said.
      clients.push({ host: m[1] || '*', readOnly: opts.lastIndexOf('rw') <= opts.lastIndexOf('ro') });
    }
    if (!clients.length) clients.push({ host: '*', readOnly: !defaults.includes('rw') });
    out.push({ path, clients, squash: all.includes('all_squash') ? 'all' : all.includes('no_root_squash') ? 'none' : 'root' });
  }
  return out;
}

/** One line of our exports file. Pure (tested). */
export function exportLine(e: ParsedExport): string {
  const squash = e.squash === 'all' ? 'all_squash' : e.squash === 'none' ? 'no_root_squash' : 'root_squash';
  return `${escape(e.path)} ${e.clients.map((c) => `${c.host}(${c.readOnly ? 'ro' : 'rw'},sync,no_subtree_check,${squash})`).join(' ')}`;
}

const render = (list: ParsedExport[]) => `${HEADER}\n${list.map(exportLine).join('\n')}${list.length ? '\n' : ''}`;

const installed = async () => !!(await hostWhich('exportfs'));
/** The kernel's NFS server has threads when it runs — the same on every init system. */
const running = async () => Number((await hostCmd(['cat', '/proc/fs/nfsd/threads'], 5000)).out.trim()) > 0;

async function ours(): Promise<ParsedExport[]> {
  return parseExports((await hostRead(FILE)) ?? '');
}

/** Other exports files: /etc/exports and whatever else sits in /etc/exports.d. */
async function foreign(): Promise<ParsedExport[]> {
  const r = await hostCmd(['sh', '-c', `cat /etc/exports 2>/dev/null; for f in ${DIR}/*.exports; do [ "$f" = ${FILE} ] || { echo; cat "$f" 2>/dev/null; }; done`], 10_000);
  return parseExports(r.out);
}

async function addresses(): Promise<string[]> {
  const [route, all] = await Promise.all([hostCmd(['ip', '-4', 'route', 'get', '1.1.1.1'], 5000), hostCmd(['ip', '-4', '-o', 'addr', 'show', 'scope', 'global'], 5000)]);
  const primary = /\bsrc (\S+)/.exec(route.out)?.[1];
  const rest = all.out
    .split('\n')
    .map((l) => /^\d+:\s+(\S+)\s+inet\s+([\d.]+)/.exec(l))
    .filter((m): m is RegExpExecArray => !!m && !/^(docker|br-|veth|virbr|lxc|cni|flannel)/.test(m[1]!))
    .map((m) => m[2]!);
  return [...new Set([...(primary ? [primary] : []), ...rest])];
}

/** GET /v1/storage/nfs-exports */
export async function nfsExports(): Promise<NfsExportsOverview> {
  const has = await installed();
  const [mine, others, live, up, addrs, clients, rmtab] = await Promise.all([
    ours(),
    foreign(),
    has ? hostCmd(['exportfs', '-s'], 10_000) : Promise.resolve({ out: '' }),
    running(),
    addresses(),
    hostCmd(['sh', '-c', 'cat /proc/fs/nfsd/clients/*/info 2>/dev/null'], 5000),
    hostRead('/var/lib/nfs/rmtab'),
  ]);
  const active = new Set(parseExports(live.out).map((e) => e.path));
  const rows = [...mine.map((e) => ({ ...e, ours: true })), ...others.filter((o) => !mine.some((m) => m.path === o.path)).map((e) => ({ ...e, ours: false }))];
  const exports: NfsExport[] = await Promise.all(rows.map(async (e) => ({ ...e, active: up && active.has(e.path), exists: !!(await hostStat(e.path))?.dir })));
  // NFSv4 clients are in the kernel's list; NFSv3 mounts are noted by mountd ("address:/path:count").
  const v3 = up ? [...(rmtab ?? '').matchAll(/^([0-9A-Fa-f.:]+):\//gm)].map((m) => m[1]!) : [];
  const connected = [...new Set([...[...clients.out.matchAll(/^address:\s*"?\[?([0-9A-Fa-f.:]+?)\]?:\d+"?\s*$/gm)].map((m) => m[1]!), ...v3])];
  return { installed: has, running: up, exports: exports.sort((a, b) => a.path.localeCompare(b.path)), addresses: addrs, connected };
}

export const installNfsServer = (): Promise<HostTask> => installTool('nfs-server');

/** Write our file and have the NFS server read it; a file it refuses is put back as it was. */
async function apply(next: ParsedExport[]) {
  const before = await hostRead(FILE);
  await hostCmdOk(['mkdir', '-p', DIR]);
  await hostWrite(FILE, render(next));
  if (!(await running())) {
    if (!next.length) return;
    // The first share starts the server and keeps it on after a restart.
    if (!(await serviceCtl(SERVICES, 'enable')) || !(await running())) throw new AgentError(422, 'NFS_NOT_RUNNING', 'The share is saved, but the NFS server did not start — look at it under Services (nfs-server).');
  }
  const r = await hostCmd(['exportfs', '-ra'], 60_000);
  // exportfs warns about many things and still exports; only a refusal of our own file counts.
  if (r.code !== 0 && r.err.includes(FILE)) {
    if (before == null) await hostCmd(['rm', '-f', FILE]);
    else await hostWrite(FILE, before);
    await hostCmd(['exportfs', '-ra'], 60_000);
    throw new AgentError(422, 'EXPORT_FAILED', `The NFS server refused the share: ${r.err.trim().split('\n').filter(Boolean).pop() ?? 'unknown error'}`);
  }
}

function clean(body: Record<string, unknown>): ParsedExport {
  const path = typeof body.path === 'string' ? body.path.trim().replace(/\/+$/, '') : '';
  if (!PATH_OK.test(path) || path.split('/').includes('..') || path.length > 400) throw bad('INVALID_PATH', 'Share a folder under /mnt, /srv, /home, /media, /data or /opt');
  const clients = (Array.isArray(body.clients) ? body.clients : []).map((c): NfsExportClient => {
    const host = typeof (c as NfsExportClient)?.host === 'string' ? (c as NfsExportClient).host.trim() : '';
    if (!CLIENT.test(host)) throw bad('INVALID_INPUT', `"${host || '(empty)'}" is not a machine or network: use an address (192.168.1.20), a network (192.168.1.0/24), a name (nas.lan) or * for everyone`);
    return { host, readOnly: (c as NfsExportClient).readOnly === true };
  });
  if (!clients.length || clients.length > 50) throw bad('INVALID_INPUT', 'Say who may mount the folder: 1–50 machines or networks');
  if (new Set(clients.map((c) => c.host)).size !== clients.length) throw bad('INVALID_INPUT', 'The same machine or network is listed twice');
  const squash: NfsSquash = body.squash === 'all' || body.squash === 'none' ? body.squash : 'root';
  return { path, clients, squash };
}

/** Share a folder, or change who may mount a folder that is already shared from this page. */
export async function saveNfsExport(body: Record<string, unknown>): Promise<typeof ok> {
  if (!(await installed())) throw new AgentError(422, 'NOT_INSTALLED', 'The NFS server is not installed on this server — install it first');
  const e = clean(body);
  if ((await foreign()).some((o) => o.path === e.path)) throw conflict(`${e.path} is already shared in /etc/exports — change it there (Configuration Files)`);
  const st = await hostStat(e.path);
  if (st && !st.dir) throw bad('INVALID_PATH', `${e.path} is a file — share a folder`);
  if (!st) {
    if (body.create !== true) throw new AgentError(404, 'NO_SUCH_FOLDER', `${e.path} does not exist on this server`);
    await hostCmdOk(['mkdir', '-p', e.path]);
  }
  const mine = await ours();
  await apply(mine.some((m) => m.path === e.path) ? mine.map((m) => (m.path === e.path ? e : m)) : [...mine, e]);
  return ok;
}

/** Stop sharing a folder. The folder and its files stay. */
export async function removeNfsExport(body: Record<string, unknown>): Promise<typeof ok> {
  const mine = await ours();
  if (!mine.some((m) => m.path === body.path)) {
    if ((await foreign()).some((o) => o.path === body.path)) throw conflict(`${String(body.path)} was not shared from this page — remove its line from /etc/exports (Configuration Files)`);
    throw notFound('NFS share');
  }
  await apply(mine.filter((m) => m.path !== body.path));
  return ok;
}

/** Start the NFS server (and keep it on after a restart), or stop it. */
export async function setNfsServer(body: Record<string, unknown>): Promise<typeof ok> {
  if (!(await installed())) throw new AgentError(422, 'NOT_INSTALLED', 'The NFS server is not installed on this server — install it first');
  const on = body.on === true;
  if (!(await serviceCtl(SERVICES, on ? 'enable' : 'disable')) || (await running()) !== on) throw new AgentError(422, 'COMMAND_FAILED', `The NFS server could not be ${on ? 'started' : 'stopped'} — look at it under Services (nfs-server)`);
  if (on) await hostCmd(['exportfs', '-ra'], 60_000);
  return ok;
}
