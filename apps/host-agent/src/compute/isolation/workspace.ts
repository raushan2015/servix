import { access, chmod, chown, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export const DEFAULT_COMPUTE_WORKSPACE_ROOT = '/var/lib/servix/compute';
export const FALLBACK_TEST_WORKSPACE_ROOT = '/tmp/servix-compute';

const UNPRIVILEGED_UID = 65534; // nobody
const UNPRIVILEGED_GID = 65534; // nogroup

const exists = (p: string) => access(p).then(() => true, () => false);

/** Validate that a workspace base path is an approved absolute non-system path. */
export function isSafeStorageRoot(pathStr: string): boolean {
  const abs = resolve(pathStr);
  if (abs === '/' || abs.includes('..')) return false;
  const forbidden = ['/etc', '/bin', '/sbin', '/usr', '/boot', '/dev', '/proc', '/sys', '/root', '/run', '/lib', '/lib64'];
  return !forbidden.some((f) => abs === f || abs.startsWith(`${f}/`));
}

/** Pick an approved workspace root and create an isolated per-allocation 0700 directory. */
export async function createIsolatedWorkspace(opts: {
  allocationId: string;
  approvedPaths: string[];
}): Promise<{ root: string; dir: string }> {
  const candidate = opts.approvedPaths.find((p) => isSafeStorageRoot(p)) ?? DEFAULT_COMPUTE_WORKSPACE_ROOT;
  await mkdir(resolve(candidate), { recursive: true, mode: 0o755 }).catch(() => undefined);
  await chmod(resolve(candidate), 0o755).catch(() => undefined);
  const root = resolve(candidate, 'workspaces');
  await mkdir(root, { recursive: true, mode: 0o755 });
  await chmod(root, 0o755).catch(() => undefined);
  const dir = join(root, `alloc-${opts.allocationId}`);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    await chown(dir, UNPRIVILEGED_UID, UNPRIVILEGED_GID).catch(() => undefined);
  }
  await chmod(dir, 0o700).catch(() => undefined);
  return { root, dir };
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
  await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  return !(await exists(dir));
}
