// Author: RAUSHAN KUMAR CHAUDHARY
import { access, chmod, chown, mkdir, lstat, readdir, realpath, rm, stat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { read } from '../../fs-util.js';

export const DEFAULT_COMPUTE_WORKSPACE_ROOT = '/var/lib/servix/compute';
export const FALLBACK_TEST_WORKSPACE_ROOT = '/tmp/servix-compute';

const UNPRIVILEGED_UID = 65534; // nobody
const UNPRIVILEGED_GID = 65534; // nogroup

const exists = (p: string) => access(p).then(() => true, () => false);

/** Validate that a workspace base path is an approved absolute non-system path. */
export function isSafeStorageRoot(pathStr: string): boolean {
  const abs = resolve(pathStr);
  if (!isAbsolute(pathStr) || abs !== pathStr || abs === '/' || abs.includes('..') || /[,\x00-\x1f:]/.test(abs)) return false;
  const forbidden = ['/etc', '/bin', '/sbin', '/usr', '/boot', '/dev', '/proc', '/sys', '/root', '/run', '/lib', '/lib64'];
  return !forbidden.some((f) => abs === f || abs.startsWith(`${f}/`));
}

export function allocationKey(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(value)) throw new Error('Invalid allocation ID');
  return value;
}

export async function pathAbsent(path: string): Promise<boolean> {
  try { await lstat(path); return false; }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return true;
    throw error;
  }
}

/** Check each existing ancestor before creating beneath it. */
export async function secureDirectory(path: string, mode = 0o700): Promise<void> {
  if (await pathAbsent(path)) {
    await secureDirectory(dirname(path), mode);
    await mkdir(path, { mode }).catch(error => { if (error.code !== 'EEXIST') throw error; });
  }
  if (await realpath(path) !== path || !(await lstat(path)).isDirectory()) throw new Error('Unsafe workspace directory');
}

/** Management directories are never writable by workload identities. */
export async function assertManagedDirectory(path: string) {
  const info = await lstat(path);
  if (!info.isDirectory() || await realpath(path) !== path || info.uid !== process.getuid?.() || (info.mode & 0o022)) {
    throw new Error('Compute management directory must be owned by the agent and protected against writes');
  }
}

export async function createIsolatedWorkspace(opts: { allocationId: string; approvedPaths: string[] }) {
  const id = allocationKey(opts.allocationId);
  const candidate = opts.approvedPaths.find(isSafeStorageRoot);
  if (!candidate) throw new Error('No approved compute storage root');
  await secureDirectory(candidate, 0o755);
  await assertManagedDirectory(candidate);
  const root = join(candidate, 'workspaces');
  await secureDirectory(root, 0o755);
  await assertManagedDirectory(root);
  const dir = join(root, `alloc-${id}`);
  // Exclusive allocation ownership; an existing workspace belongs to a live or interrupted execution.
  await mkdir(dir, { mode: 0o700 });
  try {
    for (const path of [dir, ...['inputs', 'outputs', 'tmp'].map(name => join(dir, name))]) {
      if (path !== dir) await mkdir(path, { mode: 0o700 });
      if (process.getuid?.() === 0) await chown(path, UNPRIVILEGED_UID, UNPRIVILEGED_GID);
      await chmod(path, 0o700);
    }
    return { root, dir };
  } catch (error) {
    await removeIsolatedWorkspace(dir);
    throw error;
  }
}

/** Recursively measure bytes used by a directory (for storage usage reporting). */
export async function measureDirectoryBytes(dir: string): Promise<number> {
  if (!(await exists(dir))) return 0;
  let total = 0;
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      total += await measureDirectoryBytes(full);
    } else if (entry.isFile()) {
      const s = await stat(full).catch(() => null);
      if (s) total += s.size;
    }
  }
  return total;
}

/** Remove an allocation workspace and verify it no longer exists. */
export async function removeIsolatedWorkspace(dir: string | null | undefined): Promise<boolean> {
  if (!dir) return true;
  if (await pathAbsent(dir)) return true;
  if (basename(dirname(dir)) !== 'workspaces' || !/^alloc-[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(basename(dir))) return false;
  await assertManagedDirectory(dirname(dir));
  const mountInfo = await read('/proc/self/mountinfo');
  if (!mountInfo) return false;
  for (const line of mountInfo.split('\n')) {
    const mount = line.split(' ')[4]?.replace(/\\([0-7]{3})/g, (_, n: string) => String.fromCharCode(parseInt(n, 8)));
    if (mount === dir || mount?.startsWith(dir + '/')) return false;
  }
  await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  return pathAbsent(dir);
}
