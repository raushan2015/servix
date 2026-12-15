// Author: RAUSHAN KUMAR CHAUDHARY
import type { SshIpRule } from '@servix/types';

/**
 * sshd_config editing that keeps the admin's own lines. sshd takes the first
 * value it reads for most keywords, so Servix's settings live in a marked
 * block before any other directive (and before Include). Port and
 * ListenAddress add up instead, so other active lines for them are switched
 * off with a marker that can be undone. Match blocks (SFTP-only users, IP
 * rules) go in a second marked block at the end of the file.
 */
export const BEGIN = '# BEGIN SERVIX (My Server › Settings › Remote Access)';
export const END = '# END SERVIX';
export const BEGIN_MATCH = '# BEGIN SERVIX MATCH';
export const END_MATCH = '# END SERVIX MATCH';
export const OFF = '#servix-off ';
const ADDITIVE = ['port', 'listenaddress'];

const directive = (l: string) => /^\s*([A-Za-z]+)(?:\s+|\s*=\s*)(.*?)\s*$/.exec(l.startsWith('#') ? '' : l);

function splitBlock(lines: string[], begin: string, end: string): { before: string[]; block: string[]; after: string[] } | null {
  const a = lines.indexOf(begin);
  const b = a >= 0 ? lines.indexOf(end, a) : -1;
  if (a < 0 || b < 0) return null;
  return { before: lines.slice(0, a), block: lines.slice(a + 1, b), after: lines.slice(b + 1) };
}

/** Keyword → values set in Servix's block. Pure (tested). */
export function managedValues(text: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const s = splitBlock(text.split('\n'), BEGIN, END);
  for (const l of s?.block ?? []) {
    const d = directive(l);
    if (!d) continue;
    const k = d[1]!.toLowerCase();
    out.set(k, [...(out.get(k) ?? []), d[2]!]);
  }
  return out;
}

/** Canonical capitalisation for keywords Servix writes. */
const NAMES: Record<string, string> = {
  port: 'Port',
  listenaddress: 'ListenAddress',
  passwordauthentication: 'PasswordAuthentication',
  pubkeyauthentication: 'PubkeyAuthentication',
  permitrootlogin: 'PermitRootLogin',
  permitemptypasswords: 'PermitEmptyPasswords',
  kbdinteractiveauthentication: 'KbdInteractiveAuthentication',
  challengeresponseauthentication: 'ChallengeResponseAuthentication',
  usepam: 'UsePAM',
  maxauthtries: 'MaxAuthTries',
  maxsessions: 'MaxSessions',
  allowusers: 'AllowUsers',
  denyusers: 'DenyUsers',
  allowgroups: 'AllowGroups',
  denygroups: 'DenyGroups',
  printlastlog: 'PrintLastLog',
};

/**
 * Set keywords in Servix's block (null / [] removes one). A keyword given as
 * a list writes one line per value (Port 22 / Port 2222). Pure (tested).
 */
export function setDirectives(text: string, values: Record<string, string | string[] | null>): string {
  let lines = text.split('\n');
  const current = managedValues(text);
  const existing = splitBlock(lines, BEGIN, END);
  // The blank line written after the block goes with it.
  if (existing) lines = [...existing.before, ...(existing.after[0] === '' ? existing.after.slice(1) : existing.after)];
  for (const [k, v] of Object.entries(values)) {
    const key = k.toLowerCase();
    const list = v == null ? [] : Array.isArray(v) ? v : [v];
    if (list.length) current.set(key, list);
    else current.delete(key);
  }
  // Port / ListenAddress from other lines would add to ours: switch them off (outside Match blocks).
  let inMatch = false;
  lines = lines.map((l) => {
    const d = directive(l);
    if (d && d[1]!.toLowerCase() === 'match') inMatch = true;
    if (!inMatch && d && ADDITIVE.includes(d[1]!.toLowerCase()) && current.has(d[1]!.toLowerCase())) return `${OFF}${l}`;
    return l;
  });
  // Lines we switched off earlier come back when Servix no longer sets that keyword.
  lines = lines.map((l) => {
    if (!l.startsWith(OFF)) return l;
    const d = directive(l.slice(OFF.length));
    return d && !current.has(d[1]!.toLowerCase()) ? l.slice(OFF.length) : l;
  });
  if (!current.size) return lines.join('\n');
  const block = [BEGIN, ...[...current].flatMap(([k, vs]) => vs.map((v) => `${NAMES[k] ?? k} ${v}`)), END];
  // Before the first directive: the header comment stays on top.
  const first = lines.findIndex((l) => l.trim() !== '' && !l.trim().startsWith('#'));
  const at = first < 0 ? lines.length : first;
  // Nothing above the block is touched, so removing the block later gives the file back exactly as it was.
  return [...lines.slice(0, at), ...block, '', ...lines.slice(at)].join('\n');
}

export interface MatchState {
  sftp: { group: string; chroot: string | null; allowWrite: boolean; maxSessions: number | null } | null;
  allowed: SshIpRule[];
  blocked: SshIpRule[];
}

/** Servix's Match blocks, read back. Pure (tested). */
export function readMatchBlock(text: string): MatchState {
  const s = splitBlock(text.split('\n'), BEGIN_MATCH, END_MATCH);
  const out: MatchState = { sftp: null, allowed: [], blocked: [] };
  if (!s) return out;
  let section: 'sftp' | 'allowed' | 'blocked' | null = null;
  for (const raw of s.block) {
    const l = raw.trim();
    const rule = /^# (allow|block) (\S+)(?: = (.*))?$/.exec(l);
    if (rule) {
      (rule[1] === 'allow' ? out.allowed : out.blocked).push({ address: rule[2]!, description: rule[3] ?? '' });
      continue;
    }
    const m = /^Match Group (\S+)$/.exec(l);
    if (m) {
      section = 'sftp';
      out.sftp = { group: m[1]!, chroot: null, allowWrite: true, maxSessions: null };
      continue;
    }
    if (/^Match Address /.test(l)) {
      section = l.includes('*,!') ? 'allowed' : 'blocked';
      continue;
    }
    if (section === 'sftp' && out.sftp) {
      const d = directive(l);
      if (d?.[1] === 'ChrootDirectory') out.sftp.chroot = d[2]!;
      if (d?.[1] === 'ForceCommand') out.sftp.allowWrite = !/\s-R\b/.test(` ${d[2]!}`);
      if (d?.[1] === 'MaxSessions') out.sftp.maxSessions = Number(d[2]);
    }
  }
  return out;
}

/** Write Servix's Match blocks at the end of the file (empty state removes them). Pure (tested). */
export function writeMatchBlock(text: string, m: MatchState): string {
  let lines = text.split('\n');
  const existing = splitBlock(lines, BEGIN_MATCH, END_MATCH);
  if (existing) lines = [...existing.before, ...existing.after];
  while (lines.length && lines[lines.length - 1]!.trim() === '') lines.pop();
  const block: string[] = [];
  const addrs = (rs: SshIpRule[]) => rs.map((r) => r.address).join(',');
  if (m.blocked.length) {
    block.push(...m.blocked.map((r) => `# block ${r.address}${r.description ? ` = ${r.description}` : ''}`), `Match Address ${addrs(m.blocked)}`, '    DenyUsers *');
  }
  if (m.allowed.length) {
    // Everyone outside the allowed ranges (localhost always stays allowed).
    const neg = [...m.allowed.map((r) => r.address), '127.0.0.1', '::1'].map((a) => `!${a}`).join(',');
    block.push(...m.allowed.map((r) => `# allow ${r.address}${r.description ? ` = ${r.description}` : ''}`), `Match Address *,${neg}`, '    DenyUsers *');
  }
  if (m.sftp) {
    block.push(`Match Group ${m.sftp.group}`, `    ForceCommand internal-sftp${m.sftp.allowWrite ? '' : ' -R'}`, '    AllowTcpForwarding no', '    X11Forwarding no', '    PermitTunnel no');
    if (m.sftp.chroot) block.push(`    ChrootDirectory ${m.sftp.chroot}`);
    if (m.sftp.maxSessions) block.push(`    MaxSessions ${m.sftp.maxSessions}`);
  }
  if (!block.length) return `${lines.join('\n')}\n`;
  return `${[...lines, '', BEGIN_MATCH, ...block, END_MATCH].join('\n')}\n`;
}

/** The sftp Subsystem line: on/off (off = switched off with the marker). Pure (tested). */
export function setSubsystem(text: string, on: boolean): string {
  const lines = text.split('\n');
  const i = lines.findIndex((l) => /^\s*Subsystem\s+sftp\s/i.test(l));
  const off = lines.findIndex((l) => l.startsWith(OFF) && /Subsystem\s+sftp\s/i.test(l));
  if (on) {
    if (i >= 0) return text;
    if (off >= 0) {
      lines[off] = lines[off]!.slice(OFF.length);
      return lines.join('\n');
    }
    // Before any Match block (a Subsystem line inside one is an error).
    const m = lines.findIndex((l) => /^\s*Match\s/i.test(l) || l === BEGIN_MATCH);
    lines.splice(m < 0 ? lines.length : m, 0, 'Subsystem sftp internal-sftp');
    return lines.join('\n');
  }
  if (i >= 0) lines[i] = `${OFF}${lines[i]}`;
  return lines.join('\n');
}

/** Include patterns in sshd_config (Include /etc/ssh/sshd_config.d/*.conf). Pure. */
export const includes = (text: string) => [...text.matchAll(/^\s*Include\s+(.+)$/gim)].flatMap((m) => m[1]!.trim().split(/\s+/)).map((p) => (p.startsWith('/') ? p : `/etc/ssh/${p}`));

/** Switch off active Port / ListenAddress lines in an included file (or bring back ours). Pure (tested). */
export function toggleAdditive(text: string, managed: Set<string>): string {
  let inMatch = false;
  return text
    .split('\n')
    .map((l) => {
      if (l.startsWith(OFF)) {
        const d = directive(l.slice(OFF.length));
        return d && !managed.has(d[1]!.toLowerCase()) ? l.slice(OFF.length) : l;
      }
      const d = directive(l);
      if (d && d[1]!.toLowerCase() === 'match') inMatch = true;
      return !inMatch && d && ADDITIVE.includes(d[1]!.toLowerCase()) && managed.has(d[1]!.toLowerCase()) ? `${OFF}${l}` : l;
    })
    .join('\n');
}
