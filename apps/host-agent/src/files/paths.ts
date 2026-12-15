// Author: RAUSHAN KUMAR CHAUDHARY
import { realpath } from 'node:fs/promises';
import { basename, dirname, join, normalize, posix } from 'node:path';
import { env } from '../env.js';
import { AgentError, bad } from '../http.js';

/** Never exposed, even inside a root: SSH/GPG keys and the agent's own state. */
const DENY = [/(^|\/)\.ssh(\/|$)/, /(^|\/)\.gnupg(\/|$)/, /(^|\/)servix-host-agent(\/|$)/];

export const allRoots = () => [...env.fileRoots.map((r) => ({ path: r, writable: true })), ...env.readOnlyRoots.map((r) => ({ path: r, writable: false }))];

const rootOf = (p: string) => allRoots().find((r) => p === r.path || p.startsWith(`${r.path}/`));

export interface Resolved {
  /** Host path as the user sees it, e.g. /mnt/user/appdata/x */
  path: string;
  /** Where the agent reads/writes it. */
  real: string;
  writable: boolean;
}

/** Validate a host path: absolute, normalised, inside a root, not denied. */
export function checkPath(raw: unknown): { path: string; writable: boolean } {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.includes('\0') || raw.length > 4096) throw bad('INVALID_PATH', 'Invalid path');
  const path = posix.normalize(raw).replace(/\/+$/, '') || '/';
  const root = rootOf(path);
  if (!root) throw new AgentError(403, 'OUTSIDE_ROOTS', `${path} is outside the allowed folders (${allRoots().map((r) => r.path).join(', ')})`);
  if (DENY.some((d) => d.test(path))) throw new AgentError(403, 'DENIED_PATH', 'This location is protected');
  return { path, writable: root.writable };
}

/**
 * Resolve to the agent-side path and make sure symlinks cannot lead outside
 * the roots (realpath must stay under /hostrw<root>).
 */
export async function resolve(raw: unknown, opts: { write?: boolean; mustExist?: boolean } = {}): Promise<Resolved> {
  const { path, writable } = checkPath(raw);
  if (opts.write && !writable) throw new AgentError(403, 'READ_ONLY', `${rootOf(path)!.path} is read-only`);
  const real = join(env.hostRw, path);
  const exists = await realpath(real).then(
    (r) => r,
    () => null,
  );
  if (opts.mustExist !== false && !exists) throw new AgentError(404, 'NOT_FOUND', `${path} not found`);
  const target = exists ?? join(await realpath(dirname(real)).catch(() => { throw new AgentError(404, 'NOT_FOUND', `${dirname(path)} not found`); }), basename(real));
  const inside = allRoots().some((r) => target === join(env.hostRw, r.path) || target.startsWith(`${join(env.hostRw, r.path)}/`));
  if (!inside || DENY.some((d) => d.test(target))) throw new AgentError(403, 'SYMLINK_ESCAPE', 'This link points outside the allowed folders');
  return { path, real, writable };
}

export const validName = (v: unknown): string => {
  if (typeof v !== 'string' || !v || v.length > 255 || v === '.' || v === '..' || v.includes('/') || v.includes('\0')) throw bad('INVALID_NAME', 'Invalid file name');
  return v;
};

export const childPath = (dir: string, name: string) => normalize(`${dir}/${name}`);
