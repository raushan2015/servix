// Author: RAUSHAN KUMAR CHAUDHARY
import { readFile, readlink, stat } from 'node:fs/promises';
import { posix } from 'node:path';
import { host } from './fs-util.js';
import { hostCmd, hostCmdOk } from './host-cmd.js';

/**
 * Host files for the Settings pages. Reads go through the read-only /host
 * mount; writes run on the host (nsenter), atomically via a temp file.
 */
/**
 * The path with every symbolic link followed the way the host follows it. A
 * link to an absolute path (/etc/resolv.conf → /run/systemd/resolve/…,
 * Fedora's CA bundle) must be looked up under the host mount, not in the
 * agent's own file system, where plain fs calls would take it.
 */
export async function hostResolve(path: string, depth = 0): Promise<string> {
  let cur = '';
  for (const part of posix.normalize(path).split('/').filter(Boolean)) {
    const next = `${cur}/${part}`;
    const target = depth < 20 ? await readlink(host(next)).catch(() => null) : null;
    cur = target == null ? next : await hostResolve(posix.resolve(cur || '/', target), depth + 1);
  }
  return cur || '/';
}

export async function hostRead(path: string): Promise<string | null> {
  try {
    return await readFile(host(await hostResolve(path)), 'utf8');
  } catch {
    return null;
  }
}

export async function hostStat(path: string): Promise<{ mtime: Date; size: number; dir: boolean } | null> {
  try {
    const s = await stat(host(await hostResolve(path)));
    return { mtime: s.mtime, size: s.size, dir: s.isDirectory() };
  } catch {
    return null;
  }
}

/**
 * Replace a host file; the new file keeps the old one's mode and owner when
 * there was one. A file that is itself a mount point (/etc/hosts and
 * /etc/resolv.conf inside LXC and Docker) cannot be renamed over, so it is
 * rewritten in place. A symbolic link is written through, not replaced
 * (/etc/default/locale → ../locale.conf on Ubuntu must stay one file).
 */
export async function hostWrite(path: string, content: string, mode = '644'): Promise<void> {
  const script = 'set -e; p=$(readlink -f -- "$1" 2>/dev/null) || p=; [ -n "$p" ] || p=$1; t="$p.servix-tmp"; umask 022; cat > "$t"; if [ -e "$p" ]; then chmod --reference="$p" "$t" 2>/dev/null || chmod "$2" "$t"; chown --reference="$p" "$t" 2>/dev/null || true; else chmod "$2" "$t"; fi; mv -f "$t" "$p" 2>/dev/null || { cat "$t" > "$p" && rm -f "$t"; }';
  await hostCmdOk(['sh', '-c', script, 'sh', path, mode], 30_000, content);
}

/** Copy a file once (the first time Servix changes it) so "Reset to Default" can bring it back. */
export async function hostBackupOnce(path: string, backup: string): Promise<void> {
  await hostCmd(['sh', '-c', '[ -e "$2" ] || cp -p "$1" "$2"', 'sh', path, backup]);
}

/** First of these programs found on the host's PATH, or null. */
export async function hostWhich(...bins: string[]): Promise<string | null> {
  const r = await hostCmd(['sh', '-c', 'for b in "$@"; do command -v "$b" >/dev/null 2>&1 && { echo "$b"; exit 0; }; done; exit 1', 'sh', ...bins]);
  return r.code === 0 ? r.out.trim() || null : null;
}

/** Whether systemd is PID 1 on the host. */
export async function hostHasSystemd(): Promise<boolean> {
  return (await hostCmd(['sh', '-c', 'test -d /run/systemd/system'])).code === 0;
}
