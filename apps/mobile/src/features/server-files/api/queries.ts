import type {
  FileContent,
  FileEntry,
  FileRoot,
  FileShareLink,
  FileStat,
  StorageInfo,
} from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk, qs } from '@/lib/query-keys';
import { listDirectoryViaShell } from '@/lib/terminal-exec';

function synthesizeParentDirectoryEntries(dirPath: string, roots: FileRoot[]): FileEntry[] {
  const normalized = dirPath.replace(/\/+$/, '') || '/';
  const prefix = normalized === '/' ? '/' : `${normalized}/`;
  const seen = new Map<string, FileEntry>();

  for (const r of roots) {
    const rootPath = r.path.replace(/\/+$/, '') || '/';
    if (rootPath === normalized || !rootPath.startsWith(prefix)) {
      continue;
    }
    const remainder = rootPath.slice(prefix.length);
    const childName = remainder.split('/')[0];
    if (!childName || seen.has(childName)) {
      continue;
    }
    const childFullPath = normalized === '/' ? `/${childName}` : `${normalized}/${childName}`;
    seen.set(childName, {
      name: childName,
      path: childFullPath,
      type: 'dir',
      size: 0,
      modifiedAt: '',
      kind: 'Folder',
    });
  }

  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function useFileRoots(serverId: string) {
  return useQuery({
    queryKey: qk(serverId).files.roots,
    queryFn: () => serverApi<FileRoot[]>(serverId, '/server/files/roots'),
    enabled: Boolean(serverId),
  });
}

export function useFileList(serverId: string, path: string) {
  return useQuery({
    queryKey: qk(serverId).files.list(path),
    queryFn: async () => {
      try {
        return await serverApi<FileEntry[]>(serverId, `/server/files/list${qs({ path })}`);
      } catch (err) {
        // When browsing `/` or folders outside the host agent's default roots,
        // read the real directory listing with real modification dates via the authenticated shell PTY.
        const shellEntries = await listDirectoryViaShell(serverId, path).catch(() => []);
        if (shellEntries.length > 0) {
          return shellEntries;
        }
        const roots = await serverApi<FileRoot[]>(serverId, '/server/files/roots').catch(() => []);
        const synthesized = synthesizeParentDirectoryEntries(path, roots);
        if (synthesized.length > 0) {
          // Enrich synthesized root entries with real modification timestamps from /server/files/stat
          const enriched = await Promise.all(
            synthesized.map(async (entry) => {
              const info = await serverApi<FileStat>(
                serverId,
                `/server/files/stat${qs({ path: entry.path })}`,
              ).catch(() => null);
              return info?.modifiedAt ? { ...entry, modifiedAt: info.modifiedAt } : entry;
            }),
          );
          return enriched;
        }
        throw err;
      }
    },
    enabled: Boolean(serverId && path),
  });
}

export function useFileStat(serverId: string, path: string | null) {
  return useQuery({
    queryKey: qk(serverId).files.stat(path ?? ''),
    queryFn: () => serverApi<FileStat>(serverId, `/server/files/stat${qs({ path })}`),
    enabled: Boolean(serverId && path),
  });
}

export function useFileRead(serverId: string, path: string | null) {
  return useQuery({
    queryKey: qk(serverId).files.read(path ?? ''),
    queryFn: () => serverApi<FileContent>(serverId, `/server/files/read${qs({ path })}`),
    enabled: Boolean(serverId && path),
  });
}

export function useFileStorage(serverId: string, path: string) {
  return useQuery({
    queryKey: qk(serverId).files.storage(path),
    queryFn: async () => {
      try {
        return await serverApi<StorageInfo>(serverId, `/server/files/storage${qs({ path })}`);
      } catch (err) {
        if (path === '/') {
          try {
            const fallback = await serverApi<StorageInfo>(
              serverId,
              `/server/files/storage${qs({ path: '/home' })}`,
            );
            return { ...fallback, path: '/' };
          } catch {
            // Fall through to roots
          }
        }
        const roots = await serverApi<FileRoot[]>(serverId, '/server/files/roots').catch(() => []);
        const primary = roots.find((r) => r.total > 0) ?? roots[0];
        if (primary) {
          return {
            path,
            mount: '/',
            total: primary.total,
            used: primary.used,
            free: Math.max(0, primary.total - primary.used),
          } satisfies StorageInfo;
        }
        throw err;
      }
    },
    enabled: Boolean(serverId && path),
  });
}

export function useFileSearch(serverId: string, path: string, query: string) {
  const trimmed = query.trim();
  return useQuery({
    queryKey: qk(serverId).files.search(path, trimmed),
    queryFn: () =>
      serverApi<FileEntry[]>(serverId, `/server/files/search${qs({ path, q: trimmed })}`),
    enabled: Boolean(serverId && path && trimmed.length >= 2),
  });
}

export function useFileShares(serverId: string, enabled = true) {
  return useQuery({
    queryKey: qk(serverId).files.shares,
    queryFn: () => serverApi<FileShareLink[]>(serverId, '/server/files/shares'),
    enabled: Boolean(serverId && enabled),
  });
}
