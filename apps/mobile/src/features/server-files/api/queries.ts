// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  FileContent,
  FileEntry,
  FileRoot,
  FileShareLink,
  FileStat,
  StorageInfo,
} from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useOptionalCurrentServer } from '@/features/servers/server-context';
import { qk, qs } from '@/lib/query-keys';
import { peerAwareServerApi, scopedServerId } from '@/lib/server-aware-api';
import { listDirectoryViaShell } from '@/lib/terminal-exec';

function useFilesPeerScope(serverId: string) {
  const ctx = useOptionalCurrentServer();
  const isThis = ctx?.serverId === serverId;
  const peerId = isThis ? ctx.activePeerId : null;
  const canRead =
    !peerId || (Boolean(ctx?.activePeer?.supportsRemoteAdmin) && Boolean(ctx?.hasScope('files:read')));
  const canDownload =
    !peerId || (Boolean(ctx?.activePeer?.supportsRemoteAdmin) && Boolean(ctx?.hasScope('files:download')));
  const canShellFallback =
    !peerId || (Boolean(ctx?.activePeer?.supportsRemoteAdmin) && Boolean(ctx?.hasScope('terminal:access')));
  return { peerId, scopeId: scopedServerId(serverId, peerId), canRead, canDownload, canShellFallback };
}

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
  const { peerId, scopeId, canRead } = useFilesPeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).files.roots,
    queryFn: () => peerAwareServerApi<FileRoot[]>(serverId, peerId, '/server/files/roots'),
    enabled: Boolean(serverId) && canRead,
  });
}

export function useFileList(serverId: string, path: string) {
  const { peerId, scopeId, canRead, canShellFallback } = useFilesPeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).files.list(path),
    queryFn: async () => {
      try {
        return await peerAwareServerApi<FileEntry[]>(
          serverId,
          peerId,
          `/server/files/list${qs({ path })}`,
        );
      } catch (err) {
        if (canShellFallback) {
          const shellEntries = await listDirectoryViaShell(serverId, path, peerId).catch(() => []);
          if (shellEntries.length > 0) {
            return shellEntries;
          }
        }
        const roots = await peerAwareServerApi<FileRoot[]>(
          serverId,
          peerId,
          '/server/files/roots',
        ).catch(() => []);
        const synthesized = synthesizeParentDirectoryEntries(path, roots);
        if (synthesized.length > 0) {
          // Enrich synthesized root entries with real modification timestamps from /server/files/stat
          const enriched = await Promise.all(
            synthesized.map(async (entry) => {
              const info = await peerAwareServerApi<FileStat>(
                serverId,
                peerId,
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
    enabled: Boolean(serverId && path) && canRead,
  });
}

export function useFileStat(serverId: string, path: string | null) {
  const { peerId, scopeId, canRead } = useFilesPeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).files.stat(path ?? ''),
    queryFn: () =>
      peerAwareServerApi<FileStat>(serverId, peerId, `/server/files/stat${qs({ path })}`),
    enabled: Boolean(serverId && path) && canRead,
  });
}

export function useFileRead(serverId: string, path: string | null) {
  const { peerId, scopeId, canDownload } = useFilesPeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).files.read(path ?? ''),
    queryFn: () =>
      peerAwareServerApi<FileContent>(serverId, peerId, `/server/files/read${qs({ path })}`),
    enabled: Boolean(serverId && path) && canDownload,
  });
}

export function useFileStorage(serverId: string, path: string) {
  const { peerId, scopeId, canRead } = useFilesPeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).files.storage(path),
    queryFn: async () => {
      try {
        return await peerAwareServerApi<StorageInfo>(
          serverId,
          peerId,
          `/server/files/storage${qs({ path })}`,
        );
      } catch (err) {
        if (path === '/') {
          try {
            const fallback = await peerAwareServerApi<StorageInfo>(
              serverId,
              peerId,
              `/server/files/storage${qs({ path: '/home' })}`,
            );
            return { ...fallback, path: '/' };
          } catch {
            // Fall through to roots
          }
        }
        const roots = await peerAwareServerApi<FileRoot[]>(
          serverId,
          peerId,
          '/server/files/roots',
        ).catch(() => []);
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
    enabled: Boolean(serverId && path) && canRead,
  });
}

export function useFileSearch(serverId: string, path: string, query: string) {
  const { peerId, scopeId, canRead } = useFilesPeerScope(serverId);
  const trimmed = query.trim();
  return useQuery({
    queryKey: qk(scopeId).files.search(path, trimmed),
    queryFn: () =>
      peerAwareServerApi<FileEntry[]>(
        serverId,
        peerId,
        `/server/files/search${qs({ path, q: trimmed })}`,
      ),
    enabled: Boolean(serverId && path && trimmed.length >= 2) && canRead,
  });
}

export function useFileShares(serverId: string, enabled = true) {
  const { peerId, scopeId, canRead } = useFilesPeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).files.shares,
    queryFn: () => peerAwareServerApi<FileShareLink[]>(serverId, peerId, '/server/files/shares'),
    enabled: Boolean(serverId && enabled) && canRead,
  });
}
