// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash } from 'node:crypto';
import type { SshAuthorizedKey } from '@servix/types';
import { hostCmdOk } from '../../host-cmd.js';
import { hostRead, hostStat } from '../../host-fs.js';
import { AgentError, bad, notFound } from '../../http.js';
import { effectiveConfig } from './effective.js';
import { loginUsers, type PasswdUser } from '../accounts/passwd.js';

const TYPES = /^(ssh-ed25519|ssh-rsa|ssh-dss|ecdsa-sha2-nistp256|ecdsa-sha2-nistp384|ecdsa-sha2-nistp521|sk-ssh-ed25519@openssh\.com|sk-ecdsa-sha2-nistp256@openssh\.com)$/;
const LABEL: Record<string, string> = { 'ssh-ed25519': 'ED25519', 'ssh-rsa': 'RSA', 'ssh-dss': 'DSA', 'ecdsa-sha2-nistp256': 'ECDSA 256', 'ecdsa-sha2-nistp384': 'ECDSA 384', 'ecdsa-sha2-nistp521': 'ECDSA 521', 'sk-ssh-ed25519@openssh.com': 'ED25519-SK', 'sk-ecdsa-sha2-nistp256@openssh.com': 'ECDSA-SK' };

/** RSA modulus size from the key blob (string type, mpint e, mpint n). */
function rsaBits(blob: Buffer): number | null {
  try {
    let o = 0;
    const next = () => {
      const len = blob.readUInt32BE(o);
      const v = blob.subarray(o + 4, o + 4 + len);
      o += 4 + len;
      return v;
    };
    next();
    next();
    const n = next();
    let i = 0;
    while (i < n.length && n[i] === 0) i++;
    return (n.length - i) * 8 - Math.clz32(n[i]!) + 24;
  } catch {
    return null;
  }
}

export interface ParsedKey {
  type: string;
  label: string;
  fingerprint: string;
  comment: string;
  options: string | null;
  line: string;
}

/** One authorized_keys line (options, type, base64 blob, comment). Pure (tested). */
export function parseKeyLine(line: string): ParsedKey | null {
  const l = line.trim();
  if (!l || l.startsWith('#')) return null;
  // Options may contain quoted spaces: find the key type token.
  const m = /^(?:((?:[^\s"]|"(?:[^"\\]|\\.)*")+)\s+)?(\S+)\s+([A-Za-z0-9+/]+={0,3})(?:\s+(.*))?$/.exec(l);
  if (!m) return null;
  let [, options, type, b64, comment] = m;
  if (!TYPES.test(type!)) {
    // Options-less line whose first token was taken as options.
    if (options && TYPES.test(options)) [options, type, b64, comment] = [undefined, options, type, [b64, comment].filter(Boolean).join(' ')];
    else return null;
    if (!/^[A-Za-z0-9+/]+={0,3}$/.test(b64!)) return null;
  }
  const blob = Buffer.from(b64!, 'base64');
  if (blob.length < 4 || blob.subarray(4, 4 + blob.readUInt32BE(0)).toString() !== type) return null;
  const bits = type === 'ssh-rsa' ? rsaBits(blob) : null;
  return {
    type: type!,
    label: bits ? `RSA ${bits}` : (LABEL[type!] ?? type!),
    fingerprint: `SHA256:${createHash('sha256').update(blob).digest('base64').replace(/=+$/, '')}`,
    comment: comment?.trim() ?? '',
    options: options ?? null,
    line: l,
  };
}

/** AuthorizedKeysFile pattern → path for a user (%h home, %u user, %% percent; relative = under home). Pure (tested). */
export function keysPath(pattern: string, u: { name: string; home: string; uid: number }): string | null {
  if (pattern === 'none') return null;
  const p = pattern.replace(/%(.)/g, (_, c: string) => (c === 'h' ? u.home : c === 'u' ? u.name : c === 'U' ? String(u.uid) : c === '%' ? '%' : ''));
  const abs = p.startsWith('/') ? p : `${u.home.replace(/\/$/, '')}/${p}`;
  return abs.includes('/../') ? null : abs;
}

async function pattern() {
  return (await effectiveConfig())?.authorizedKeysFile ?? '.ssh/authorized_keys';
}

export async function listKeys(users?: PasswdUser[]): Promise<SshAuthorizedKey[]> {
  const pat = await pattern();
  const out: SshAuthorizedKey[] = [];
  for (const u of users ?? (await loginUsers())) {
    const path = keysPath(pat, u);
    if (!path) continue;
    const [text, st] = await Promise.all([hostRead(path), hostStat(path)]);
    if (!text) continue;
    for (const line of text.split('\n')) {
      const k = parseKeyLine(line);
      if (k) out.push({ user: u.name, type: k.type, label: k.label, fingerprint: k.fingerprint, comment: k.comment, options: k.options, addedAt: st?.mtime.toISOString() ?? null });
    }
  }
  return out;
}

async function userFor(name: unknown): Promise<PasswdUser> {
  if (typeof name !== 'string' || !/^[a-z_][a-z0-9_.-]{0,31}\$?$/i.test(name)) throw bad('INVALID_INPUT', 'Invalid user name');
  const u = (await loginUsers(true)).find((x) => x.name === name);
  if (!u) throw notFound(`User ${name}`);
  if (!u.home || u.home === '/' || u.home === '/nonexistent') throw new AgentError(422, 'NO_HOME', `${name} has no home directory for SSH keys`);
  return u;
}

/** Add a public key for a user (the .ssh folder and file get the owner and modes sshd insists on). */
export async function addKey(body: Record<string, unknown>): Promise<SshAuthorizedKey> {
  const u = await userFor(body.user);
  const raw = typeof body.key === 'string' ? body.key.trim() : '';
  if (!raw || raw.includes('\n') || raw.length > 16_384) throw bad('INVALID_KEY', 'Paste one public key (one line, e.g. "ssh-ed25519 AAAA… name")');
  const k = parseKeyLine(raw);
  if (!k) throw bad('INVALID_KEY', 'That is not an OpenSSH public key (ssh-ed25519, ssh-rsa, ecdsa-sha2-…)');
  if (/PRIVATE KEY/.test(raw)) throw bad('INVALID_KEY', 'That is a private key — paste the .pub file instead');
  const path = keysPath(await pattern(), u);
  if (!path) throw new AgentError(422, 'NO_KEYS_FILE', 'sshd is set not to read authorized_keys files (AuthorizedKeysFile none)');
  const existing = ((await hostRead(path)) ?? '').split('\n').map(parseKeyLine);
  if (existing.some((e) => e?.fingerprint === k.fingerprint)) throw new AgentError(409, 'KEY_EXISTS', `${u.name} already has this key`);
  const label = typeof body.comment === 'string' && body.comment.trim() && !k.comment ? ` ${body.comment.trim().replace(/[\r\n]/g, ' ').slice(0, 200)}` : '';
  const script = 'set -e; f="$1"; d="${f%/*}"; mkdir -p "$d"; [ -e "$f" ] || : > "$f"; [ -z "$(tail -c1 "$f")" ] || echo >> "$f"; cat >> "$f"; case "$d" in "$3"/*|"$3") chown "$2" "$d"; chmod 700 "$d";; esac; chown "$2" "$f"; chmod 600 "$f"';
  await hostCmdOk(['sh', '-c', script, 'sh', path, `${u.uid}:${u.gid}`, u.home], 30_000, `${k.line}${label}\n`);
  return { user: u.name, type: k.type, label: k.label, fingerprint: k.fingerprint, comment: (k.comment || label.trim()), options: k.options, addedAt: new Date().toISOString() };
}

/** Remove a key (by fingerprint) from a user's authorized_keys. */
export async function removeKey(body: Record<string, unknown>): Promise<{ ok: true }> {
  const u = await userFor(body.user);
  const fp = typeof body.fingerprint === 'string' ? body.fingerprint : '';
  const path = keysPath(await pattern(), u);
  const text = path ? await hostRead(path) : null;
  if (!path || text == null) throw notFound('Key');
  const lines = text.split('\n');
  const keep = lines.filter((l) => parseKeyLine(l)?.fingerprint !== fp);
  if (keep.length === lines.length) throw notFound('Key');
  // Rewrite in place (keeps owner and mode).
  await hostCmdOk(['sh', '-c', 'cat > "$1.servix-tmp" && chown --reference="$1" "$1.servix-tmp" 2>/dev/null; chmod 600 "$1.servix-tmp" && mv -f "$1.servix-tmp" "$1"', 'sh', path], 30_000, keep.join('\n'));
  return { ok: true };
}

export const countKeys = (keys: SshAuthorizedKey[]) => ({ keys: keys.length, users: new Set(keys.map((k) => k.user)).size });
