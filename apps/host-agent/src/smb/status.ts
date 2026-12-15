// Author: RAUSHAN KUMAR CHAUDHARY
import type { SmbActivity, SmbActivityAction, SmbConnection, SmbGlobalSettings } from '@servix/types';
import { bad, notFound } from '../http.js';
import { hostCmd, hostCmdOk } from './cmd.js';
import { findSection, getKey, parseConf, readConf, setKeys, writeConf } from './conf.js';

interface StatusJson {
  sessions?: Record<string, { server_id: { pid: string }; uid?: number; username: string; groupname: string; remote_machine: string; hostname: string; session_dialect?: string; encryption?: { degree?: string }; signing?: { degree?: string } }>;
  tcons?: Record<string, { service: string; server_id: { pid: string }; session_id: string; connected_at?: string }>;
  open_files?: Record<string, { opens?: Record<string, { server_id: { pid: string } }> }>;
}

/** Live sessions from `smbstatus --json` (one per client connection). */
export async function connections(): Promise<SmbConnection[]> {
  const r = await hostCmd(['smbstatus', '--json'], 15_000);
  let j: StatusJson;
  try {
    j = JSON.parse(r.out) as StatusJson;
  } catch {
    return [];
  }
  const tcons = Object.values(j.tcons ?? {});
  const opens = Object.values(j.open_files ?? {}).flatMap((f) => Object.values(f.opens ?? {}));
  return Object.values(j.sessions ?? {}).map((s) => {
    const pid = Number(s.server_id.pid);
    // IPC$ is Samba's own control share — every client opens it.
    const mine = tcons.filter((t) => Number(t.server_id.pid) === pid && t.service.toUpperCase() !== 'IPC$');
    const since = mine.map((t) => t.connected_at).filter((x): x is string => !!x).sort()[0] ?? null;
    return {
      pid,
      user: s.uid === 65534 || s.username === 'nobody' ? 'guest' : s.username,
      group: s.groupname,
      ip: /ipv[46]:([^\]]+?):\d+$/.exec(s.hostname)?.[1]?.replace(/^\[|\]$/g, '') ?? s.remote_machine,
      machine: s.remote_machine,
      protocol: s.session_dialect ?? null,
      encrypted: !!s.encryption?.degree && s.encryption.degree !== 'none',
      signed: !!s.signing?.degree && s.signing.degree !== 'none',
      connectedAt: since,
      shares: [...new Set(mine.map((t) => t.service))],
      openFiles: opens.filter((o) => Number(o.server_id.pid) === pid).length,
    };
  });
}

/** Ends one client session (its smbd process). */
export async function disconnect(body: Record<string, unknown>): Promise<{ ok: true }> {
  const pid = Number(body.pid);
  if (!Number.isInteger(pid) || pid < 2) throw bad('INVALID_PID', 'Choose a connection');
  if (!(await connections()).some((c) => c.pid === pid)) throw notFound('Connection');
  await hostCmdOk(['smbcontrol', String(pid), 'shutdown']);
  return { ok: true };
}

// ── Activity (full_audit) ──

const LABELS: Record<SmbActivityAction, string> = {
  created: 'Created file',
  modified: 'Modified file',
  deleted: 'Deleted file',
  renamed: 'Renamed',
  permissions: 'Changed permissions',
  folder: 'Created folder',
  other: 'Changed',
};

interface Raw {
  at: string;
  msg: string;
}

async function rawAudit(limit: number): Promise<Raw[]> {
  // journald (syslog ident smbd_audit) on systemd hosts…
  const j = await hostCmd(['journalctl', '-t', 'smbd_audit', '-o', 'json', '-n', String(limit * 4), '--no-pager'], 20_000);
  const out: Raw[] = [];
  if (j.code === 0) {
    for (const line of j.out.split('\n')) {
      try {
        const e = JSON.parse(line) as { MESSAGE?: string; __REALTIME_TIMESTAMP?: string };
        if (e.MESSAGE) out.push({ at: new Date(Number(e.__REALTIME_TIMESTAMP) / 1000).toISOString(), msg: e.MESSAGE });
      } catch {
        /* skip */
      }
    }
  }
  // …and Samba's own logs where audit lines go without syslog (header line, then the message).
  const f = await hostCmd(['sh', '-c', 'grep -h -B1 -E "^  [^|]*\\|[^|]*\\|[^|]*\\|(create_file|mkdirat|renameat|unlinkat|fchmod|fchown)\\|ok\\|" /var/log/samba/log.* 2>/dev/null | tail -n 4000'], 20_000);
  let when: string | null = null;
  for (const line of f.out.split('\n')) {
    const h = /^\[(\d{4})\/(\d{2})\/(\d{2}) (\d{2}:\d{2}:\d{2})(\.\d+)?/.exec(line);
    if (h) when = new Date(`${h[1]}-${h[2]}-${h[3]}T${h[4]}${h[5] ?? ''}Z`).toISOString();
    else if (when && line.startsWith('  ') && line.includes('|')) out.push({ at: when, msg: line.trim() });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/** File activity on audited shares, newest first: created/modified/deleted/renamed/permissions. */
export async function activity(limit = 20, share?: string): Promise<SmbActivity[]> {
  const raw = await rawAudit(Math.min(500, limit * 5));
  const seen = new Set<string>();
  const kinds = new Map<string, 'file' | 'dir'>();
  const out: SmbActivity[] = [];
  for (const { at, msg } of raw) {
    const [user, ip, sh, op, ok, ...rest] = msg.split('|');
    if (ok !== 'ok' || !user || !sh || (share && sh.toLowerCase() !== share.toLowerCase())) continue;
    let action: SmbActivityAction | null = null;
    let path = rest.at(-1) ?? '';
    if (op === 'create_file') {
      const [mask, type, disp] = rest;
      kinds.set(path, type === 'dir' ? 'dir' : 'file');
      const writes = (Number.parseInt(mask ?? '0', 16) & 0x6) !== 0;
      if (type === 'dir') action = disp === 'create' ? 'folder' : null;
      else if (disp === 'create') action = 'created';
      else if (['overwrite', 'overwrite_if', 'supersede', 'open_if'].includes(disp ?? '') || (disp === 'open' && writes)) action = seen.has(path) ? 'modified' : 'created';
    } else if (op === 'mkdirat') {
      action = null; // the create_file 'dir create' line that follows says the same
      kinds.set(path, 'dir');
    } else if (op === 'unlinkat') action = 'deleted';
    else if (op === 'renameat') {
      action = 'renamed';
      path = `${rest[0]} → ${rest[1]}`;
    } else if (op === 'fchmod' || op === 'fchown') action = 'permissions';
    seen.add(rest.at(-1) ?? '');
    if (!action) continue;
    const isDir = kinds.get(rest.at(-1) ?? '') === 'dir';
    out.push({
      at,
      user: user === 'nobody' ? 'guest' : user,
      ip: ip ?? '',
      share: sh,
      action,
      label: action === 'deleted' && isDir ? 'Deleted folder' : LABELS[action],
      path,
    });
  }
  // Collapse bursts (a save is several opens) into one line per user/file/action/minute.
  const uniq = new Map<string, SmbActivity>();
  for (const a of out) uniq.set(`${a.user}|${a.path}|${a.action}|${a.at.slice(0, 16)}`, a);
  return [...uniq.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

/** Tail of the Samba daemon log (journal first, then log.smbd). */
export async function logs(tail = 200): Promise<{ lines: string[] }> {
  const n = String(Math.min(2000, Math.max(10, tail)));
  for (const unit of ['smbd', 'smb']) {
    const j = await hostCmd(['journalctl', '-u', `${unit}.service`, '-n', n, '--no-pager', '-o', 'short-iso'], 20_000);
    const lines = j.out.split('\n').filter((l) => l && !l.startsWith('-- '));
    if (j.code === 0 && lines.length) return { lines };
  }
  const f = await hostCmd(['tail', '-n', n, '/var/log/samba/log.smbd']);
  return { lines: f.out.split('\n').filter(Boolean) };
}

// ── Server-wide settings ([global]) ──

export async function globalSettings(): Promise<SmbGlobalSettings> {
  const g = findSection(parseConf(await readConf()).sections, 'global');
  const enc = (getKey(g, 'smb encrypt') ?? getKey(g, 'server smb encrypt') ?? 'default').toLowerCase();
  return {
    workgroup: getKey(g, 'workgroup') ?? 'WORKGROUP',
    serverString: getKey(g, 'server string') ?? '',
    netbiosName: getKey(g, 'netbios name') ?? '',
    minProtocol: (getKey(g, 'server min protocol') ?? getKey(g, 'min protocol') ?? 'SMB2_02').toUpperCase() as SmbGlobalSettings['minProtocol'],
    encryption: (['desired', 'required', 'off'].includes(enc) ? enc : enc === 'mandatory' ? 'required' : enc === 'disabled' || enc === 'no' ? 'off' : 'default') as SmbGlobalSettings['encryption'],
    guestAccess: /bad user/i.test(getKey(g, 'map to guest') ?? ''),
    hostsAllow: getKey(g, 'hosts allow') ?? '',
    hostsDeny: getKey(g, 'hosts deny') ?? '',
    logLevel: Number.parseInt(getKey(g, 'log level') ?? '0', 10) || 0,
  };
}

export async function updateGlobalSettings(body: Record<string, unknown>): Promise<SmbGlobalSettings> {
  const s = (v: unknown, max: number, re: RegExp) => {
    const t = typeof v === 'string' ? v.trim().slice(0, max) : '';
    if (t && !re.test(t)) throw bad('INVALID_SETTING', `Invalid value "${t}"`);
    return t;
  };
  const cur = await globalSettings();
  const workgroup = s(body.workgroup ?? cur.workgroup, 15, /^[A-Za-z0-9_.-]+$/) || 'WORKGROUP';
  const netbios = s(body.netbiosName ?? cur.netbiosName, 15, /^[A-Za-z0-9_-]+$/);
  const server = s(body.serverString ?? cur.serverString, 100, /^[^\n\r]*$/);
  const minProtocol = s(body.minProtocol ?? cur.minProtocol, 10, /^(NT1|SMB2|SMB2_02|SMB2_10|SMB3|SMB3_00|SMB3_02|SMB3_11)$/);
  const enc = ['default', 'desired', 'required', 'off'].includes(body.encryption as string) ? (body.encryption as string) : cur.encryption;
  const hosts = (v: unknown, c: string) => (typeof v === 'string' ? v.replace(/[^A-Za-z0-9.:/,_\s-]/g, '').trim().slice(0, 500) : c);
  const logLevel = Math.max(0, Math.min(10, Number(body.logLevel ?? cur.logLevel) || 0));
  const text = await readConf();
  const g = findSection(parseConf(text).sections, 'global');
  const prevLog = getKey(g, 'log level') ?? '0';
  const extras = prevLog.split(/\s+/).slice(1).join(' '); // keep class levels such as full_audit:1
  await writeConf(
    setKeys(text, 'global', [
      ['workgroup', workgroup],
      ['server string', server || null],
      ['netbios name', netbios || null],
      ['server min protocol', minProtocol || null],
      ['min protocol', null],
      ['smb encrypt', null],
      ['server smb encrypt', enc === 'default' ? null : enc],
      ['map to guest', body.guestAccess === undefined ? (cur.guestAccess ? 'bad user' : 'never') : body.guestAccess === true ? 'bad user' : 'never'],
      ['hosts allow', hosts(body.hostsAllow, cur.hostsAllow) || null],
      ['hosts deny', hosts(body.hostsDeny, cur.hostsDeny) || null],
      ['log level', `${logLevel}${extras ? ` ${extras}` : ''}`],
    ]),
  );
  return globalSettings();
}

/** Current smb.conf (Export Config). */
export async function exportConf(): Promise<{ text: string }> {
  return { text: await readConf() };
}

/** Replace smb.conf (Import Config); rejected configs are rolled back by writeConf. */
export async function importConf(body: Record<string, unknown>): Promise<{ ok: true }> {
  const text = typeof body.text === 'string' ? body.text : '';
  if (!text.trim() || text.length > 256 * 1024 || !findSection(parseConf(text).sections, 'global')) throw bad('INVALID_CONFIG', 'Paste a full smb.conf with a [global] section');
  await writeConf(text);
  return { ok: true };
}

