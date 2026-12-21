// Author: RAUSHAN KUMAR CHAUDHARY
import { useQueryClient } from '@tanstack/react-query';
import { copyToClipboard } from '@/lib/clipboard';
import { fileMediaType, type FileEntry } from '@servix/types';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Bookmark,
  Check,
  CheckSquare,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  FileArchive,
  FileText,
  Folder,
  FolderPlus,
  Grid,
  HardDrive,
  Home,
  Info,
  Link,
  List,
  MoreVertical,
  MoveRight,
  Plus,
  Search,
  Share2,
  Shield,
  Star,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react-native';
import { AppHeader } from '@/components/app-header';
import { Button } from '@/components/button';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { Skeleton } from '@/components/skeleton';
import { TextField } from '@/components/text-field';
import { hasAreaAccess, hasPermission, useMe } from '@/features/profile/api/queries';
import { RemotePeerBanner } from '@/features/connect/components/remote-peer-banner';
import { useServerOverview } from '@/features/server/api/queries';
import { useCurrentServer } from '@/features/servers/server-context';
import { appFetch } from '@/lib/app-fetch';
import { bytes, dateTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { qk } from '@/lib/query-keys';
import { scopedServerId } from '@/lib/server-aware-api';
import { getServerToken } from '@/lib/servers';
import { colors, radii, spacing } from '@/lib/theme';
import { fileDownloadUrl } from './api/file-download-url';
import { MediaViewer } from './media-viewer';
import {
  useCopyEntry,
  useCreateFile,
  useDeleteEntry,
  useExecFileCommand,
  useMakeFolder,
  useMoveEntry,
  useRenameEntry,
  useRevokeFileShare,
  useShareFile,
  useUploadFile,
  useWriteFile,
} from './api/actions/use-file-actions';
import {
  useFileList,
  useFileRead,
  useFileRoots,
  useFileSearch,
  useFileShares,
  useFileStat,
  useFileStorage,
} from './api/queries';

type SortBy = 'name' | 'size' | 'date';
type ViewKind = 'list' | 'grid' | 'compact';

function getFileBadgeMeta(entry: FileEntry): {
  label: string;
  bg: string;
  color: string;
  isScript?: boolean;
} {
  const lower = entry.name.toLowerCase();
  if (lower.endsWith('.sh') || lower.endsWith('.bash')) {
    return { label: '>_', bg: '#22354e', color: colors.brand2, isScript: true };
  }
  if (lower.endsWith('.yml') || lower.endsWith('.yaml')) {
    return { label: 'YML', bg: '#3e2778', color: '#c4b5fd' };
  }
  if (
    lower.endsWith('.gz') ||
    lower.endsWith('.tar') ||
    lower.endsWith('.tgz') ||
    lower.endsWith('.zip')
  ) {
    return { label: 'GZ', bg: '#633c12', color: '#fcd34d' };
  }
  if (lower.endsWith('.pdf')) {
    return { label: 'PDF', bg: '#5e1926', color: '#fda4af' };
  }
  if (lower.endsWith('.json')) {
    return { label: 'JSON', bg: '#133e54', color: colors.cyan };
  }
  if (lower.endsWith('.md')) {
    return { label: 'MD', bg: '#1e3a5f', color: colors.brand2 };
  }
  return { label: 'TXT', bg: '#21334a', color: colors.ink2 };
}

function parentPath(p: string): string {
  if (!p || p === '/') return '/';
  const parts = p.split('/').filter(Boolean);
  parts.pop();
  return parts.length === 0 ? '/' : `/${parts.join('/')}`;
}

export function FilesView() {
  const qc = useQueryClient();
  const { server, serverId, activePeerId, activePeer, isRemotePeer, hasScope } = useCurrentServer();
  const scopeId = scopedServerId(serverId, activePeerId);
  const meQuery = useMe(serverId);
  const allowed = !meQuery.data || hasAreaAccess(meQuery.data, 'files');
  const localManage = !meQuery.data || hasPermission(meQuery.data, 'server:manage');
  const canDownload = !isRemotePeer || (Boolean(activePeer?.supportsRemoteAdmin) && hasScope('files:download'));
  const canUpload = !isRemotePeer ? localManage : Boolean(activePeer?.supportsRemoteAdmin) && hasScope('files:upload');
  const canManage = !isRemotePeer ? localManage : Boolean(activePeer?.supportsRemoteAdmin) && hasScope('files:write');
  const canDelete = !isRemotePeer ? localManage : Boolean(activePeer?.supportsRemoteAdmin) && hasScope('files:delete');
  const canExec = !isRemotePeer ? localManage : Boolean(activePeer?.supportsRemoteAdmin) && hasScope('terminal:access');

  const rootsQuery = useFileRoots(serverId);
  const [currentPath, setCurrentPath] = useState<string>('/');
  const [historyStack, setHistoryStack] = useState<string[]>(['/']);
  const [historyCursor, setHistoryCursor] = useState<number>(0);

  const listQuery = useFileList(serverId, currentPath);
  const storageQuery = useFileStorage(serverId, currentPath);
  const overviewQuery = useServerOverview(serverId);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchResultsQuery = useFileSearch(serverId, currentPath, searchQuery);

  const [viewKind, setViewKind] = useState<ViewKind>('list');
  const [sortBy, setSortBy] = useState<SortBy>('name');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [favorites, setFavorites] = useState<string[]>(['/home', '/srv', '/var/log']);

  const [clipboard, setClipboard] = useState<{
    mode: 'copy' | 'move';
    paths: string[];
  } | null>(null);

  // Action modals
  const [activeEntry, setActiveEntry] = useState<FileEntry | null>(null);
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  const [propertiesPath, setPropertiesPath] = useState<string | null>(null);
  const [media, setMedia] = useState<{ entry: FileEntry; type: 'image' | 'video'; scopeId: string } | null>(null);
  const [editorPath, setEditorPath] = useState<string | null>(null);
  const [editedContent, setEditedContent] = useState<string | null>(null);

  useEffect(() => {
    setCurrentPath('/');
    setHistoryStack(['/']);
    setHistoryCursor(0);
    setSelectedPaths([]);
    setSelectionMode(false);
    setClipboard(null);
    setActiveEntry(null);
    setContextMenuOpen(false);
    setPropertiesPath(null);
    setMedia(null);
    setEditorPath(null);
    setEditedContent(null);
    setSearchQuery('');
  }, [scopeId]);

  const [newSheetOpen, setNewSheetOpen] = useState(false);
  const [newItemKind, setNewItemKind] = useState<'folder' | 'file' | 'upload'>('folder');
  const [newItemName, setNewItemName] = useState('');
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    tone: 'ok' | 'error';
    text: string;
  } | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showFeedback = (tone: 'ok' | 'error', text: string) => {
    setActionFeedback({ tone, text });
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = setTimeout(() => {
      setActionFeedback(null);
      feedbackTimerRef.current = null;
    }, 5000);
  };

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState('');

  const [chmodOpen, setChmodOpen] = useState(false);
  const [chmodValue, setChmodValue] = useState('755');

  const [chownOpen, setChownOpen] = useState(false);
  const [chownValue, setChownValue] = useState('root:root');

  const [symlinkOpen, setSymlinkOpen] = useState(false);
  const [symlinkValue, setSymlinkValue] = useState('');

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [shareSetupPath, setShareSetupPath] = useState<string | null>(null);
  const [shareExpiryHours, setShareExpiryHours] = useState<number>(24);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareLinkResult, setShareLinkResult] = useState<{
    id?: string;
    path: string;
    url: string;
    expiresAt: string | null;
  } | null>(null);
  const [sharesSheetOpen, setSharesSheetOpen] = useState(false);
  const [pendingRevokeShare, setPendingRevokeShare] = useState<{ id: string; path: string } | null>(
    null,
  );
  const [downloadingPath, setDownloadingPath] = useState<string | null>(null);

  const statQuery = useFileStat(serverId, propertiesPath);
  const readQuery = useFileRead(serverId, editorPath);
  const sharesQuery = useFileShares(serverId, canManage && (sharesSheetOpen || Boolean(shareLinkResult)));
  const editorContent = editedContent ?? readQuery.data?.content ?? '';

  const mkdirMutation = useMakeFolder(serverId);
  const createFileMutation = useCreateFile(serverId);
  const writeFileMutation = useWriteFile(serverId);
  const renameMutation = useRenameEntry(serverId);
  const moveMutation = useMoveEntry(serverId);
  const copyMutation = useCopyEntry(serverId);
  const deleteMutation = useDeleteEntry(serverId);
  const shareMutation = useShareFile(serverId);
  const revokeShareMutation = useRevokeFileShare(serverId);
  const uploadMutation = useUploadFile(serverId);
  const execMutation = useExecFileCommand(serverId);

  const navigateToPath = (nextPath: string) => {
    const cleaned = nextPath.replace(/\/+/g, '/') || '/';
    const nextStack = [...historyStack.slice(0, historyCursor + 1), cleaned];
    setHistoryStack(nextStack);
    setHistoryCursor(nextStack.length - 1);
    setCurrentPath(cleaned);
    setSelectedPaths([]);
  };

  const goBack = () => {
    if (historyCursor > 0) {
      const idx = historyCursor - 1;
      setHistoryCursor(idx);
      setCurrentPath(historyStack[idx] ?? '/');
      setSelectedPaths([]);
    }
  };

  const goForward = () => {
    if (historyCursor < historyStack.length - 1) {
      const idx = historyCursor + 1;
      setHistoryCursor(idx);
      setCurrentPath(historyStack[idx] ?? '/');
      setSelectedPaths([]);
    }
  };

  const goUp = () => {
    const up = parentPath(currentPath);
    if (up !== currentPath) {
      navigateToPath(up);
    }
  };

  const entries = useMemo(() => {
    const raw =
      searchOpen && searchQuery.trim().length >= 2
        ? (searchResultsQuery.data ?? [])
        : (listQuery.data ?? []);
    const copy = [...raw];
    copy.sort((a, b) => {
      if (a.type === 'dir' && b.type !== 'dir') return -1;
      if (a.type !== 'dir' && b.type === 'dir') return 1;
      if (sortBy === 'size') return b.size - a.size;
      if (sortBy === 'date') {
        return new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime();
      }
      return a.name.localeCompare(b.name);
    });
    return copy;
  }, [searchOpen, searchQuery, searchResultsQuery.data, listQuery.data, sortBy]);

  const selectedTotalBytes = useMemo(() => {
    const map = new Map(entries.map((e) => [e.path, e.size]));
    return selectedPaths.reduce((acc, p) => acc + (map.get(p) ?? 0), 0);
  }, [entries, selectedPaths]);

  const toggleSelect = (path: string) => {
    setSelectedPaths((prev) =>
      prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path],
    );
  };

  const handleOpenEntry = (entry: FileEntry) => {
    if (selectionMode || selectedPaths.length > 0) {
      toggleSelect(entry.path);
      return;
    }
    openEntry(entry);
  };

  const openEntry = (entry: FileEntry) => {
    if (entry.type === 'dir' || entry.kind === 'Folder') return navigateToPath(entry.path);
    if (!canDownload) return showFeedback('error', t('File read/download permission is required on this server.'));
    const type = fileMediaType(entry);
    if (type) return setMedia({ entry, type, scopeId });
    setEditedContent(null);
    setEditorPath(entry.path);
  };

  const handlePasteHere = async () => {
    if (!clipboard) return;
    const { mode, paths } = clipboard;
    try {
      for (const src of paths) {
        if (mode === 'copy') {
          await copyMutation.mutateAsync({ path: src, to: currentPath });
        } else {
          await moveMutation.mutateAsync({ path: src, to: currentPath });
        }
      }
      setClipboard(null);
      setSelectedPaths([]);
      setSelectionMode(false);
      await qc.invalidateQueries({ queryKey: qk(scopeId).files.all });
      await listQuery.refetch();
      showFeedback(
        'ok',
        mode === 'copy'
          ? t('Copied {count} item(s) to {path}', { count: paths.length, path: currentPath })
          : t('Moved {count} item(s) to {path}', { count: paths.length, path: currentPath }),
      );
    } catch (err) {
      showFeedback(
        'error',
        err instanceof Error ? err.message : t('Paste failed'),
      );
    }
  };

  const handleDownloadFile = async (entry: FileEntry) => {
    if (!canDownload) {
      showFeedback('error', t('File read/download permission is required on this server.'));
      return;
    }
    if (downloadingPath) return;
    setDownloadingPath(entry.path);
    try {
      const token = await getServerToken(serverId);
      const url = fileDownloadUrl(server.address, activePeerId, entry.path);
      const fetchDownload = () =>
        appFetch(url, {
          method: 'GET',
          credentials: 'omit',
          headers: token ? { authorization: `Bearer ${token}` } : undefined,
        });
      let res = await fetchDownload();
      if (res.status === 502 || res.status === 504) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        res = await fetchDownload();
      }
      if (!res.ok) {
        throw new Error(t('Download failed ({status})', { status: res.status }));
      }
      if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof URL !== 'undefined') {
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = entry.name;
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        setTimeout(() => {
          anchor.remove();
          URL.revokeObjectURL(objectUrl);
        }, 1500);
        showFeedback('ok', t('Downloaded {name}', { name: entry.name }));
      } else {
        showFeedback('ok', t('Downloaded {name}', { name: entry.name }));
      }
    } catch (err) {
      showFeedback(
        'error',
        err instanceof Error ? err.message : t('Download failed'),
      );
    } finally {
      setDownloadingPath(null);
    }
  };

  const handleUploadFromWeb = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      showFeedback('error', t('File picker upload is available in the web browser.'));
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.style.display = 'none';
    document.body.appendChild(input);

    const cleanup = () => {
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
    };

    input.onchange = async () => {
      const files = Array.from(input.files ?? []);
      cleanup();
      if (files.length === 0) return;
      let uploaded = 0;
      try {
        for (const file of files) {
          setUploadStatus(t('Uploading {name}…', { name: file.name }));
          const buffer = await file.arrayBuffer();
          await uploadMutation.mutateAsync({
            dir: currentPath,
            name: file.name,
            data: buffer,
            overwrite: false,
          });
          uploaded += 1;
        }
        setUploadStatus(null);
        setNewSheetOpen(false);
        await listQuery.refetch();
        showFeedback(
          'ok',
          uploaded === 1
            ? t('Uploaded {name} to {path}', { name: files[0]?.name ?? '', path: currentPath })
            : t('Uploaded {count} files to {path}', { count: uploaded, path: currentPath }),
        );
      } catch (err) {
        setUploadStatus(null);
        showFeedback(
          'error',
          err instanceof Error ? err.message : t('Upload failed'),
        );
      }
    };

    input.addEventListener('cancel', cleanup, { once: true });
    input.click();
  };

  const handleDeleteTargets = async (paths: string[]) => {
    try {
      for (const p of paths) {
        await deleteMutation.mutateAsync(p);
      }
      setConfirmDeleteOpen(false);
      setContextMenuOpen(false);
      setSelectedPaths([]);
      setSelectionMode(false);
      showFeedback('ok', t('Deleted {count} item(s)', { count: paths.length }));
    } catch (err) {
      showFeedback('error', err instanceof Error ? err.message : t('Delete failed'));
    }
  };

  const handleCompress = async (target: FileEntry) => {
    setContextMenuOpen(false);
    const archiveName = `${target.name}.tar.gz`;
    try {
      await execMutation.mutateAsync({
        cwd: currentPath,
        command: `tar -czf "${archiveName}" "${target.name}"`,
      });
      showFeedback('ok', t('Created {name}', { name: archiveName }));
    } catch (err) {
      showFeedback('error', err instanceof Error ? err.message : t('Compression failed'));
    }
  };

  const handleExtractHere = async (target: FileEntry) => {
    setContextMenuOpen(false);
    const lower = target.name.toLowerCase();
    const cmd = lower.endsWith('.zip')
      ? `unzip -o "${target.name}"`
      : `tar -xf "${target.name}"`;
    try {
      await execMutation.mutateAsync({
        cwd: currentPath,
        command: cmd,
      });
      showFeedback('ok', t('Extracted {name}', { name: target.name }));
    } catch (err) {
      showFeedback('error', err instanceof Error ? err.message : t('Extraction failed'));
    }
  };

  if (!allowed) {
    return (
      <View style={styles.screen}>
        <AppHeader activeNav="files" title={t('File Manager')} />
        <View style={styles.content}>
          <ErrorState
            title={t('Access restricted')}
            message={t('Your role does not allow access to File Manager.')}
          />
        </View>
      </View>
    );
  }

  const rawStorage = storageQuery.data;
  const rootOverviewDisk = overviewQuery.data?.disks.find((d) => d.mountPoint === '/');
  const storage = useMemo(() => {
    if (!rawStorage) return undefined;
    // Older host agents (<= v1.0.324) reported raw disk size in /files/storage instead of
    // filesystem capacity. Reconcile against the root filesystem capacity so all screens match.
    if (
      rawStorage.mount === '/' &&
      rootOverviewDisk?.capacity &&
      rootOverviewDisk.capacity > 0 &&
      Math.abs(rawStorage.total - rootOverviewDisk.size) < 1_000_000_000
    ) {
      const used = rootOverviewDisk.used ?? rawStorage.used;
      const total = rootOverviewDisk.capacity;
      return {
        ...rawStorage,
        used,
        total,
        free: Math.max(0, total - used),
      };
    }
    return rawStorage;
  }, [rawStorage, rootOverviewDisk]);
  const storagePct =
    storage && storage.total > 0 ? Math.round((storage.used / storage.total) * 100) : 0;

  return (
    <View style={styles.screen}>
      {selectedPaths.length > 0 ? (
        <View style={styles.selectionHeader}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setSelectedPaths([]);
              setSelectionMode(false);
            }}
            style={styles.headerIconBtn}
          >
            <X size={20} color={colors.white} />
          </Pressable>
          <View style={styles.selectionHeaderText}>
            <Text style={styles.selectionTitle}>
              {t('{count} items selected', { count: selectedPaths.length })}
            </Text>
            <Text style={styles.selectionSubtitle}>
              {t('{size} total', { size: bytes(selectedTotalBytes) })}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (selectedPaths.length === entries.length) {
                setSelectedPaths([]);
              } else {
                setSelectedPaths(entries.map((e) => e.path));
              }
            }}
            style={styles.headerIconBtn}
          >
            <CheckSquare size={19} color={colors.white} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setFavorites((prev) => [...new Set([...prev, ...selectedPaths])]);
            }}
            style={styles.headerIconBtn}
          >
            <Bookmark size={19} color={colors.white} />
          </Pressable>
        </View>
      ) : (
        <AppHeader
          activeNav="files"
          title={t('File Manager')}
          subtitle={activePeer?.displayName ?? server.name}
          badge={
            <View style={styles.folderHeaderBadge}>
              <Folder size={16} color={colors.amber} />
            </View>
          }
          rightSlot={
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Search files')}
                onPress={() => setSearchOpen((v) => !v)}
                style={styles.headerIconBtn}
              >
                <Search size={18} color={colors.white} />
              </Pressable>
              {canManage || canUpload ? (
                <>
                  {canManage ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('Active share links')}
                      onPress={() => setSharesSheetOpen(true)}
                      style={styles.headerIconBtn}
                    >
                      <Share2 size={17} color={colors.white} />
                    </Pressable>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('New file or folder')}
                    onPress={() => {
                      setNewItemKind(canManage ? 'folder' : 'upload');
                      setNewSheetOpen(true);
                    }}
                    style={styles.headerIconBtn}
                  >
                    <Plus size={20} color={colors.white} />
                  </Pressable>
                </>
              ) : null}
            </View>
          }
        />
      )}

      <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.xs }}>
        <RemotePeerBanner />
      </View>

      {/* Storage Roots & Favorites Pill Rail */}
      <View style={styles.rootsRail}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rootsScroll}
        >
          {[
            ...(rootsQuery.data?.some((r) => r.path === '/')
              ? []
              : [{ path: '/', writable: true, total: 0, used: 0 }]),
            ...(rootsQuery.data ?? []),
          ].map((root) => {
            const active = currentPath === root.path;
            const label = root.path === '/' ? '/ (Root)' : root.path;
            return (
              <Pressable
                key={root.path}
                accessibilityRole="button"
                onPress={() => navigateToPath(root.path)}
                style={[styles.rootChip, active && styles.rootChipActive]}
              >
                {root.path.includes('home') ? (
                  <Home size={13} color={active ? colors.white : colors.brand2} />
                ) : (
                  <HardDrive size={13} color={active ? colors.white : colors.ink2} />
                )}
                <Text style={[styles.rootChipText, active && styles.rootChipTextActive]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}

          {favorites.map((fav) => {
            const active = currentPath === fav;
            return (
              <Pressable
                key={`fav-${fav}`}
                accessibilityRole="button"
                onPress={() => navigateToPath(fav)}
                style={[styles.rootChip, active && styles.rootChipActive]}
              >
                <Star size={12} color={colors.amber} />
                <Text style={[styles.rootChipText, active && styles.rootChipTextActive]}>
                  {fav.split('/').filter(Boolean).pop() || fav}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Navigation & Path Bar */}
      <View style={styles.navBar}>
        <View style={styles.navArrows}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Back')}
            disabled={historyCursor <= 0}
            onPress={goBack}
            style={[styles.navArrowBtn, historyCursor <= 0 && styles.navArrowDisabled]}
          >
            <ArrowLeft size={16} color={colors.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Forward')}
            disabled={historyCursor >= historyStack.length - 1}
            onPress={goForward}
            style={[
              styles.navArrowBtn,
              historyCursor >= historyStack.length - 1 && styles.navArrowDisabled,
            ]}
          >
            <ArrowRight size={16} color={colors.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Parent folder')}
            disabled={currentPath === '/'}
            onPress={goUp}
            style={[styles.navArrowBtn, currentPath === '/' && styles.navArrowDisabled]}
          >
            <ArrowUp size={16} color={colors.ink} />
          </Pressable>
        </View>

        <View style={styles.pathBox}>
          <Text style={styles.pathText} numberOfLines={1}>
            {currentPath}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Copy path')}
            onPress={() => {
              void copyToClipboard(currentPath);
              showFeedback('ok', t('Path copied to clipboard.'));
            }}
          >
            <Copy size={14} color={colors.muted} />
          </Pressable>
        </View>
      </View>

      {/* Search Bar */}
      {searchOpen ? (
        <View style={styles.searchBarWrap}>
          <TextField
            placeholder={t('Search files in {path}...', { path: currentPath })}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
      ) : null}

      {/* View & Sort Toolbar */}
      <View style={styles.toolbarRow}>
        <View style={styles.viewSegment}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setViewKind('grid')}
            style={[styles.segmentBtn, viewKind === 'grid' && styles.segmentBtnActive]}
          >
            <Grid size={14} color={viewKind === 'grid' ? colors.white : colors.ink2} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setViewKind('list')}
            style={[styles.segmentBtn, viewKind === 'list' && styles.segmentBtnActive]}
          >
            <List size={14} color={viewKind === 'list' ? colors.white : colors.ink2} />
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() =>
            setSortBy((prev) => (prev === 'name' ? 'date' : prev === 'date' ? 'size' : 'name'))
          }
          style={styles.toolPill}
        >
          <ArrowUpDown size={13} color={colors.ink2} />
          <Text style={styles.toolPillText}>
            {sortBy === 'name' ? 'A-Z' : sortBy === 'date' ? t('Date') : t('Size')}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setSelectionMode((v) => !v);
            if (selectionMode) setSelectedPaths([]);
          }}
          style={[styles.toolPill, selectionMode && styles.toolPillActive]}
        >
          <CheckSquare size={13} color={selectionMode ? colors.white : colors.ink2} />
          <Text style={[styles.toolPillText, selectionMode && { color: colors.white }]}>
            {t('Select')}
          </Text>
        </Pressable>
      </View>

      {/* Clipboard Paste Banner */}
      {clipboard ? (
        <View style={styles.pasteBanner}>
          <Text style={styles.pasteBannerText}>
            {clipboard.mode === 'copy'
              ? t('{count} item(s) copied', { count: clipboard.paths.length })
              : t('{count} item(s) ready to move', { count: clipboard.paths.length })}
          </Text>
          <View style={styles.pasteBannerActions}>
            <Button
              label={t('Paste Here')}
              size="sm"
              loading={copyMutation.isPending || moveMutation.isPending}
              onPress={() => void handlePasteHere()}
            />
            <Button
              label={t('Cancel')}
              variant="ghost"
              size="sm"
              onPress={() => setClipboard(null)}
            />
          </View>
        </View>
      ) : null}

      {/* Action Feedback Banner */}
      {actionFeedback ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.feedbackBanner,
            actionFeedback.tone === 'error' ? styles.feedbackBannerError : styles.feedbackBannerOk,
          ]}
        >
          <Text
            style={[
              styles.feedbackBannerText,
              actionFeedback.tone === 'error'
                ? styles.feedbackBannerTextError
                : styles.feedbackBannerTextOk,
            ]}
          >
            {actionFeedback.text}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Dismiss')}
            onPress={() => setActionFeedback(null)}
            style={styles.feedbackDismissBtn}
          >
            <X size={14} color={colors.muted} />
          </Pressable>
        </View>
      ) : null}

      {/* File List */}
      <ScrollView
        style={styles.listScroll}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            tintColor={colors.brand}
            refreshing={listQuery.isRefetching}
            onRefresh={() => {
              void listQuery.refetch();
              void storageQuery.refetch();
            }}
          />
        }
      >
        {listQuery.isPending && !listQuery.data ? (
          <View style={styles.skeletonStack}>
            <Skeleton height={58} />
            <Skeleton height={58} />
            <Skeleton height={58} />
            <Skeleton height={58} />
          </View>
        ) : entries.length === 0 ? (
          <EmptyState
            title={t('Folder is empty')}
            description={t('No files or folders in {path}.', { path: currentPath })}
          />
        ) : viewKind === 'grid' ? (
          <View style={styles.gridWrap}>
            {entries.map((entry) => {
              const isSelected = selectedPaths.includes(entry.path);
              const badge = getFileBadgeMeta(entry);
              return (
                <Pressable
                  key={entry.path}
                  accessibilityRole="button"
                  onPress={() => handleOpenEntry(entry)}
                  onLongPress={() => {
                    setSelectionMode(true);
                    toggleSelect(entry.path);
                  }}
                  style={[styles.gridCard, isSelected && styles.entrySelected]}
                >
                  {entry.type === 'dir' ? (
                    <View style={styles.folderIconBox}>
                      <Folder size={26} color="#f6b93b" />
                    </View>
                  ) : (
                    <View style={[styles.fileBadgeBox, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.fileBadgeText, { color: badge.color }]}>
                        {badge.label}
                      </Text>
                    </View>
                  )}
                  <Text style={styles.gridName} numberOfLines={1}>
                    {entry.name}
                  </Text>
                  <Text style={styles.gridMeta} numberOfLines={1}>
                    {entry.type === 'dir' ? t('Folder') : bytes(entry.size)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={styles.rowsWrap}>
            {entries.map((entry) => {
              const isSelected = selectedPaths.includes(entry.path);
              const badge = getFileBadgeMeta(entry);
              return (
                <View
                  key={entry.path}
                  style={[styles.fileRow, isSelected && styles.entrySelected]}
                >
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => handleOpenEntry(entry)}
                    onLongPress={() => {
                      setSelectionMode(true);
                      toggleSelect(entry.path);
                    }}
                    style={styles.fileRowMain}
                  >
                    {selectionMode || selectedPaths.length > 0 ? (
                      <View
                        style={[
                          styles.checkbox,
                          isSelected && styles.checkboxChecked,
                        ]}
                      >
                        {isSelected ? <Check size={13} color={colors.white} /> : null}
                      </View>
                    ) : null}

                    {entry.type === 'dir' ? (
                      <View style={styles.folderIconBox}>
                        <Folder size={24} color="#f6b93b" />
                      </View>
                    ) : (
                      <View style={[styles.fileBadgeBox, { backgroundColor: badge.bg }]}>
                        <Text style={[styles.fileBadgeText, { color: badge.color }]}>
                          {badge.label}
                        </Text>
                      </View>
                    )}

                    <View style={styles.fileInfoCol}>
                      <Text style={styles.fileName} numberOfLines={1}>
                        {entry.name}
                      </Text>
                      <Text style={styles.fileSubtitle} numberOfLines={1}>
                        {entry.type === 'dir' ? t('Folder') : bytes(entry.size)} •{' '}
                        {dateTime(entry.modifiedAt)}
                      </Text>
                    </View>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('File actions for {name}', { name: entry.name })}
                    onPress={() => {
                      setActiveEntry(entry);
                      setRenameValue(entry.name);
                      setContextMenuOpen(true);
                    }}
                    style={styles.moreBtn}
                  >
                    <MoreVertical size={18} color={colors.muted} />
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Bottom Floating Selection Action Dock OR Storage Capacity Card */}
      {selectedPaths.length > 0 ? (
        <View style={styles.selectionDock}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setClipboard({ mode: 'copy', paths: selectedPaths });
            }}
            style={styles.dockItem}
          >
            <Copy size={18} color={colors.ink} />
            <Text style={styles.dockLabel}>{t('Copy')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setClipboard({ mode: 'move', paths: selectedPaths });
            }}
            style={styles.dockItem}
          >
            <MoveRight size={18} color={colors.ink} />
            <Text style={styles.dockLabel}>{t('Move')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setConfirmDeleteOpen(true)}
            style={styles.dockItem}
          >
            <Trash2 size={18} color={colors.red} />
            <Text style={[styles.dockLabel, { color: colors.red }]}>{t('Delete')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              const first = entries.find((e) => e.path === selectedPaths[0]);
              if (first) void handleCompress(first);
            }}
            style={styles.dockItem}
          >
            <FileArchive size={18} color={colors.ink} />
            <Text style={styles.dockLabel}>{t('Compress')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              const firstPath = selectedPaths[0];
              if (firstPath) {
                setShareExpiryHours(24);
                setShareSetupPath(firstPath);
              }
            }}
            style={styles.dockItem}
          >
            <Share2 size={18} color={colors.ink} />
            <Text style={styles.dockLabel}>{t('Share Link')}</Text>
          </Pressable>
        </View>
      ) : storage ? (
        <View style={styles.storageFooterCard}>
          <View style={styles.storageFooterTop}>
            <HardDrive size={18} color={colors.ink2} />
            <View style={styles.storageFooterInfo}>
              <Text style={styles.storageMountTitle}>
                {t('Filesystem ({mount})', {
                  mount: storage.mount === '/' ? '/ Root' : storage.mount,
                })}
              </Text>
              <Text style={styles.storageMountSub}>
                {t('{used} used of {total} ({pct}%)', {
                  used: bytes(storage.used),
                  total: bytes(storage.total),
                  pct: storagePct,
                })}
              </Text>
            </View>
            <ChevronRight size={16} color={colors.muted} />
          </View>
          <View style={styles.storageTrack}>
            <View
              style={[
                styles.storageFill,
                {
                  width: `${Math.min(100, storagePct)}%`,
                  backgroundColor:
                    storagePct > 85 ? colors.red : storagePct > 70 ? colors.amber : colors.green,
                },
              ]}
            />
          </View>
        </View>
      ) : null}

      {/* Context Menu Bottom Sheet (matching right phone in 1E0A74EC) */}
      <Sheet
        visible={contextMenuOpen}
        onClose={() => setContextMenuOpen(false)}
        title={activeEntry?.name ?? t('File Actions')}
      >
        {activeEntry ? (
          <View style={styles.menuCard}>
            {activeEntry.type !== 'dir' && canDownload ? (
              <ListRow
                title={fileMediaType(activeEntry) ? t('Open') : t('Open / Edit')}
                leading={<Edit3 size={17} color={colors.brand2} />}
                borderBottom
                onPress={() => {
                  setContextMenuOpen(false);
                  openEntry(activeEntry);
                }}
              />
            ) : null}
            {canManage ? (
              <>
                <ListRow
                  title={t('Copy')}
                  leading={<Copy size={17} color={colors.ink} />}
                  borderBottom
                  onPress={() => {
                    setClipboard({ mode: 'copy', paths: [activeEntry.path] });
                    setContextMenuOpen(false);
                  }}
                />
                <ListRow
                  title={t('Move')}
                  leading={<MoveRight size={17} color={colors.ink} />}
                  borderBottom
                  onPress={() => {
                    setClipboard({ mode: 'move', paths: [activeEntry.path] });
                    setContextMenuOpen(false);
                  }}
                />
                <ListRow
                  title={t('Rename')}
                  leading={<Edit3 size={17} color={colors.ink} />}
                  borderBottom
                  onPress={() => {
                    setContextMenuOpen(false);
                    setRenameOpen(true);
                  }}
                />
              </>
            ) : null}
            {canDelete ? (
              <ListRow
                title={t('Delete')}
                leading={<Trash2 size={17} color={colors.red} />}
                borderBottom
                onPress={() => {
                  setContextMenuOpen(false);
                  setConfirmDeleteOpen(true);
                }}
              />
            ) : null}
            {canExec ? (
              <>
                <ListRow
                  title={t('Compress (ZIP/TAR)')}
                  leading={<FileArchive size={17} color={colors.amber} />}
                  borderBottom
                  onPress={() => void handleCompress(activeEntry)}
                />
                {/\.(tar\.gz|tgz|tar|zip)$/i.test(activeEntry.name) ? (
                  <ListRow
                    title={t('Extract Here')}
                    leading={<FileArchive size={17} color={colors.green} />}
                    borderBottom
                    onPress={() => void handleExtractHere(activeEntry)}
                  />
                ) : null}
                <ListRow
                  title={t('Permissions (chmod)')}
                  leading={<Shield size={17} color={colors.ink} />}
                  borderBottom
                  onPress={() => {
                    setContextMenuOpen(false);
                    setChmodOpen(true);
                  }}
                />
                <ListRow
                  title={t('Owner / Group (chown)')}
                  leading={<Users size={17} color={colors.ink} />}
                  borderBottom
                  onPress={() => {
                    setContextMenuOpen(false);
                    setChownOpen(true);
                  }}
                />
                <ListRow
                  title={t('Create Link (symlink)')}
                  leading={<Link size={17} color={colors.ink} />}
                  borderBottom
                  onPress={() => {
                    setContextMenuOpen(false);
                    setSymlinkValue(`${activeEntry.path}-link`);
                    setSymlinkOpen(true);
                  }}
                />
              </>
            ) : null}
            {activeEntry.type !== 'dir' && canDownload ? (
              <ListRow
                title={t('Download')}
                subtitle={t('Save directly to this device (authenticated)')}
                leading={<Download size={17} color={colors.brand2} />}
                borderBottom
                onPress={() => {
                  const target = activeEntry;
                  setContextMenuOpen(false);
                  void handleDownloadFile(target);
                }}
              />
            ) : null}
            {activeEntry.type !== 'dir' && canManage ? (
              <ListRow
                title={t('Create Public Share Link')}
                subtitle={t('Generate a temporary public download URL')}
                leading={<Share2 size={17} color={colors.amber} />}
                borderBottom
                onPress={() => {
                  const targetPath = activeEntry.path;
                  setContextMenuOpen(false);
                  setShareExpiryHours(24);
                  setShareError(null);
                  setShareSetupPath(targetPath);
                }}
              />
            ) : null}
            <ListRow
              title={t('Add to Favorites')}
              leading={<Star size={17} color={colors.amber} />}
              borderBottom
              onPress={() => {
                setFavorites((prev) =>
                  prev.includes(activeEntry.path) ? prev : [...prev, activeEntry.path],
                );
                setContextMenuOpen(false);
              }}
            />
            <ListRow
              title={t('Properties')}
              leading={<Info size={17} color={colors.ink2} />}
              onPress={() => {
                setContextMenuOpen(false);
                setPropertiesPath(activeEntry.path);
              }}
            />
          </View>
        ) : null}
      </Sheet>

      {/* New Folder / New File / Upload Sheet */}
      <Sheet
        visible={newSheetOpen}
        onClose={() => setNewSheetOpen(false)}
        title={t('Add to {path}', { path: currentPath })}
      >
        <View style={styles.modalStack}>
          <View style={styles.kindRow}>
            {canManage ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setNewItemKind('folder')}
                  style={[styles.kindBtn, newItemKind === 'folder' && styles.kindBtnActive]}
                >
                  <FolderPlus size={15} color={colors.white} />
                  <Text style={styles.kindBtnText}>{t('New Folder')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setNewItemKind('file')}
                  style={[styles.kindBtn, newItemKind === 'file' && styles.kindBtnActive]}
                >
                  <FileText size={15} color={colors.white} />
                  <Text style={styles.kindBtnText}>{t('New File')}</Text>
                </Pressable>
              </>
            ) : null}
            {canUpload ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setNewItemKind('upload')}
                style={[styles.kindBtn, newItemKind === 'upload' && styles.kindBtnActive]}
              >
                <Upload size={15} color={colors.white} />
                <Text style={styles.kindBtnText}>{t('Upload')}</Text>
              </Pressable>
            ) : null}
          </View>
          {newItemKind === 'upload' ? (
            <View style={styles.modalStack}>
              <Text style={styles.mutedText}>
                {uploadStatus ??
                  t('Select one or more files from your device to upload into {path}.', {
                    path: currentPath,
                  })}
              </Text>
              <Button
                label={uploadMutation.isPending ? t('Uploading…') : t('Choose File to Upload')}
                loading={uploadMutation.isPending}
                onPress={handleUploadFromWeb}
              />
            </View>
          ) : (
            <>
              <TextField
                label={newItemKind === 'folder' ? t('Folder Name') : t('File Name')}
                placeholder={newItemKind === 'folder' ? 'backups' : 'config.yml'}
                value={newItemName}
                onChangeText={setNewItemName}
              />
              <Button
                label={t('Create')}
                loading={mkdirMutation.isPending || createFileMutation.isPending}
                disabled={!newItemName.trim()}
                onPress={() => {
                  const trimmed = newItemName.trim();
                  const target = `${currentPath === '/' ? '' : currentPath}/${trimmed}`;
                  if (newItemKind === 'folder') {
                    mkdirMutation.mutate(target, {
                      onSuccess: () => {
                        setNewItemName('');
                        setNewSheetOpen(false);
                        showFeedback('ok', t('Created folder {name}', { name: trimmed }));
                      },
                      onError: (err) => {
                        showFeedback(
                          'error',
                          err instanceof Error ? err.message : t('Failed to create folder'),
                        );
                      },
                    });
                  } else {
                    createFileMutation.mutate(target, {
                      onSuccess: () => {
                        setNewItemName('');
                        setNewSheetOpen(false);
                        showFeedback('ok', t('Created file {name}', { name: trimmed }));
                      },
                      onError: (err) => {
                        showFeedback(
                          'error',
                          err instanceof Error ? err.message : t('Failed to create file'),
                        );
                      },
                    });
                  }
                }}
              />
            </>
          )}
        </View>
      </Sheet>

      {/* Rename Sheet */}
      <Sheet
        visible={renameOpen}
        onClose={() => setRenameOpen(false)}
        title={t('Rename')}
      >
        <View style={styles.modalStack}>
          <TextField
            label={t('New Name')}
            value={renameValue}
            onChangeText={setRenameValue}
          />
          <Button
            label={t('Save')}
            loading={renameMutation.isPending}
            disabled={!renameValue.trim() || !activeEntry}
            onPress={() => {
              if (!activeEntry) return;
              renameMutation.mutate(
                { path: activeEntry.path, name: renameValue.trim() },
                { onSuccess: () => setRenameOpen(false) },
              );
            }}
          />
        </View>
      </Sheet>

      {/* Permissions (chmod) Sheet */}
      <Sheet
        visible={chmodOpen}
        onClose={() => setChmodOpen(false)}
        title={t('Permissions (chmod)')}
      >
        <View style={styles.modalStack}>
          <TextField
            label={t('Octal Mode (e.g. 755, 644, 600)')}
            value={chmodValue}
            onChangeText={setChmodValue}
          />
          <Button
            label={t('Apply Permissions')}
            loading={execMutation.isPending}
            onPress={() => {
              if (!activeEntry) return;
              execMutation.mutate(
                {
                  cwd: currentPath,
                  command: `chmod ${chmodValue.trim()} "${activeEntry.path}"`,
                },
                { onSuccess: () => setChmodOpen(false) },
              );
            }}
          />
        </View>
      </Sheet>

      {/* Owner / Group (chown) Sheet */}
      <Sheet
        visible={chownOpen}
        onClose={() => setChownOpen(false)}
        title={t('Owner / Group (chown)')}
      >
        <View style={styles.modalStack}>
          <TextField
            label={t('Owner:Group (e.g. root:root, www-data:www-data)')}
            value={chownValue}
            onChangeText={setChownValue}
          />
          <Button
            label={t('Apply Owner')}
            loading={execMutation.isPending}
            onPress={() => {
              if (!activeEntry) return;
              execMutation.mutate(
                {
                  cwd: currentPath,
                  command: `chown ${chownValue.trim()} "${activeEntry.path}"`,
                },
                { onSuccess: () => setChownOpen(false) },
              );
            }}
          />
        </View>
      </Sheet>

      {/* Create Link (symlink) Sheet */}
      <Sheet
        visible={symlinkOpen}
        onClose={() => setSymlinkOpen(false)}
        title={t('Create Symbolic Link')}
      >
        <View style={styles.modalStack}>
          <TextField
            label={t('Link Path')}
            value={symlinkValue}
            onChangeText={setSymlinkValue}
          />
          <Button
            label={t('Create Link')}
            loading={execMutation.isPending}
            onPress={() => {
              if (!activeEntry) return;
              execMutation.mutate(
                {
                  cwd: currentPath,
                  command: `ln -s "${activeEntry.path}" "${symlinkValue.trim()}"`,
                },
                { onSuccess: () => setSymlinkOpen(false) },
              );
            }}
          />
        </View>
      </Sheet>

      {/* Properties Sheet */}
      <Sheet
        visible={Boolean(propertiesPath)}
        onClose={() => setPropertiesPath(null)}
        title={t('Properties')}
      >
        {statQuery.data ? (
          <View style={styles.menuCard}>
            <ListRow title={t('Name')} subtitle={statQuery.data.name} borderBottom />
            <ListRow title={t('Path')} subtitle={statQuery.data.path} borderBottom />
            <ListRow title={t('Size')} subtitle={bytes(statQuery.data.size)} borderBottom />
            <ListRow
              title={t('Permissions')}
              subtitle={`${statQuery.data.mode} (${statQuery.data.octal})`}
              borderBottom
            />
            <ListRow
              title={t('Owner / Group')}
              subtitle={`${statQuery.data.owner}:${statQuery.data.group}`}
              borderBottom
            />
            <ListRow
              title={t('Modified')}
              subtitle={dateTime(statQuery.data.modifiedAt)}
            />
          </View>
        ) : (
          <Skeleton height={180} />
        )}
      </Sheet>

      {media && media.scopeId === scopeId && canDownload && (
        <MediaViewer name={media.entry.name} path={media.entry.path} type={media.type} onClose={() => setMedia(null)} />
      )}

      {/* Text File Viewer / Editor Sheet */}
      <Sheet
        visible={Boolean(editorPath)}
        onClose={() => {
          setEditedContent(null);
          setEditorPath(null);
        }}
        title={editorPath?.split('/').pop() ?? t('File Editor')}
      >
        {readQuery.isPending ? (
          <Skeleton height={220} />
        ) : readQuery.data?.binary ? (
          <Text style={styles.mutedText}>
            {t('Binary file ({size}) cannot be edited as text.', {
              size: bytes(readQuery.data.size),
            })}
          </Text>
        ) : (
          <View style={styles.modalStack}>
            <TextInput
              value={editorContent}
              onChangeText={setEditedContent}
              multiline
              editable={canManage}
              style={styles.codeEditor}
            />
            {canManage && editorPath ? (
              <Button
                label={t('Save File')}
                loading={writeFileMutation.isPending}
                onPress={() => {
                  writeFileMutation.mutate(
                    { path: editorPath, content: editorContent },
                    {
                      onSuccess: () => {
                        setEditedContent(null);
                        setEditorPath(null);
                      },
                    },
                  );
                }}
              />
            ) : null}
          </View>
        )}
      </Sheet>

      {/* Create Public Share Link Sheet (explicit expiry selection before creating) */}
      <Sheet
        visible={Boolean(shareSetupPath)}
        onClose={() => {
          setShareError(null);
          setShareSetupPath(null);
        }}
        title={t('Create Public Share Link')}
      >
        <View style={styles.modalStack}>
          {shareError ? (
            <View accessibilityRole="alert" style={[styles.feedbackBanner, styles.feedbackBannerError, { marginHorizontal: 0, marginBottom: 0 }]}>
              <Text style={[styles.feedbackBannerText, styles.feedbackBannerTextError]}>
                {shareError}
              </Text>
            </View>
          ) : null}
          <Text style={styles.mutedText}>
            {t('Anyone with this link can download {path} without signing in until it expires or is revoked.', {
              path: shareSetupPath ?? '',
            })}
          </Text>
          <View style={styles.kindRow}>
            {[
              { hours: 1, label: t('1 hour') },
              { hours: 24, label: t('24 hours') },
              { hours: 168, label: t('7 days') },
            ].map((opt) => (
              <Pressable
                key={opt.hours}
                accessibilityRole="button"
                onPress={() => setShareExpiryHours(opt.hours)}
                style={[styles.kindBtn, shareExpiryHours === opt.hours && styles.kindBtnActive]}
              >
                <Text style={styles.kindBtnText}>{opt.label}</Text>
              </Pressable>
            ))}
          </View>
          <Button
            label={t('Create Public Link')}
            loading={shareMutation.isPending}
            onPress={() => {
              if (!shareSetupPath) return;
              const targetPath = shareSetupPath;
              setShareError(null);
              shareMutation.mutate(
                { path: targetPath, hours: shareExpiryHours },
                {
                  onSuccess: (res) => {
                    setShareError(null);
                    setShareSetupPath(null);
                    setShareLinkResult({
                      id: res.id,
                      path: targetPath,
                      url: `${server.address.replace(/\/+$/, '')}${res.url}`,
                      expiresAt: res.expiresAt,
                    });
                  },
                  onError: (err) => {
                    const msg =
                      err instanceof Error ? err.message : t('Could not create share link');
                    setShareError(msg);
                    showFeedback('error', msg);
                  },
                },
              );
            }}
          />
        </View>
      </Sheet>

      {/* Created Public Share Link Result Sheet (with expiry + Revoke) */}
      <Sheet
        visible={Boolean(shareLinkResult)}
        onClose={() => setShareLinkResult(null)}
        title={t('Public Share Link Created')}
      >
        {shareLinkResult ? (
          <View style={styles.modalStack}>
            <Text style={styles.mutedText}>
              {shareLinkResult.expiresAt
                ? t('Expires: {time}', { time: dateTime(shareLinkResult.expiresAt) })
                : t('No expiry set')}
            </Text>
            <Text style={styles.shareUrlText} selectable>
              {shareLinkResult.url}
            </Text>
            <Button
              label={t('Copy Link')}
              onPress={() => {
                void copyToClipboard(shareLinkResult.url);
                showFeedback('ok', t('Public share link copied to clipboard.'));
              }}
            />
            <Button
              label={t('Revoke Link')}
              variant="danger"
              loading={revokeShareMutation.isPending}
              onPress={() => {
                const targetId =
                  shareLinkResult.id ??
                  sharesQuery.data?.find((s) => s.path === shareLinkResult.path)?.id;
                if (!targetId) {
                  setShareLinkResult(null);
                  setSharesSheetOpen(true);
                  return;
                }
                revokeShareMutation.mutate(targetId, {
                  onSuccess: () => {
                    setShareLinkResult(null);
                    showFeedback('ok', t('Public share link revoked.'));
                  },
                  onError: (err) =>
                    showFeedback(
                      'error',
                      err instanceof Error ? err.message : t('Could not revoke link'),
                    ),
                });
              }}
            />
          </View>
        ) : null}
      </Sheet>

      {/* Active Public Share Links Sheet (list + revoke) */}
      <Sheet
        visible={sharesSheetOpen}
        onClose={() => setSharesSheetOpen(false)}
        title={t('Active Public Share Links')}
      >
        <View style={styles.modalStack}>
          {sharesQuery.isPending && !sharesQuery.data ? (
            <Skeleton height={100} />
          ) : (sharesQuery.data ?? []).length === 0 ? (
            <Text style={styles.mutedText}>
              {t('No active public share links on this server.')}
            </Text>
          ) : (
            <View style={styles.menuCard}>
              {(sharesQuery.data ?? []).map((share, idx, arr) => (
                <ListRow
                  key={share.id}
                  title={share.path}
                  subtitle={
                    share.expiresAt
                      ? t('Expires {time}', { time: dateTime(share.expiresAt) })
                      : t('No expiry')
                  }
                  trailing={
                    <Button
                      label={t('Revoke')}
                      size="sm"
                      variant="danger"
                      loading={
                        revokeShareMutation.isPending && revokeShareMutation.variables === share.id
                      }
                      onPress={() => {
                        setSharesSheetOpen(false);
                        setPendingRevokeShare({ id: share.id, path: share.path });
                      }}
                    />
                  }
                  borderBottom={idx < arr.length - 1}
                />
              ))}
            </View>
          )}
        </View>
      </Sheet>

      {/* Revoke Share Link Confirmation */}
      <ConfirmSheet
        visible={Boolean(pendingRevokeShare)}
        title={t('Revoke public share link?')}
        message={t('Anyone with the link for {path} will immediately lose access.', {
          path: pendingRevokeShare?.path ?? '',
        })}
        confirmLabel={t('Revoke Link')}
        danger
        loading={revokeShareMutation.isPending}
        onCancel={() => {
          setPendingRevokeShare(null);
          setSharesSheetOpen(true);
        }}
        onConfirm={() => {
          if (!pendingRevokeShare) return;
          const target = pendingRevokeShare;
          revokeShareMutation.mutate(target.id, {
            onSuccess: () => {
              setPendingRevokeShare(null);
              showFeedback('ok', t('Public share link revoked.'));
            },
            onError: (err) => {
              setPendingRevokeShare(null);
              showFeedback(
                'error',
                err instanceof Error ? err.message : t('Could not revoke link'),
              );
            },
          });
        }}
      />

      {/* Delete Confirmation */}
      <ConfirmSheet
        visible={confirmDeleteOpen}
        title={t('Delete selected item(s)?')}
        message={t('A backup version is kept by Servix where supported.')}
        confirmLabel={t('Delete')}
        danger
        loading={deleteMutation.isPending}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          const targets =
            selectedPaths.length > 0
              ? selectedPaths
              : activeEntry
                ? [activeEntry.path]
                : [];
          void handleDeleteTargets(targets);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  content: {
    padding: spacing.lg,
  },
  folderHeaderBadge: {
    width: 28,
    height: 28,
    borderRadius: radii.sm,
    backgroundColor: '#2d200d',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    backgroundColor: '#1a1338',
    borderBottomWidth: 1,
    borderBottomColor: colors.purple,
    gap: spacing.sm,
  },
  selectionHeaderText: {
    flex: 1,
  },
  selectionTitle: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '700',
  },
  selectionSubtitle: {
    color: colors.ink2,
    fontSize: 11.5,
  },
  rootsRail: {
    backgroundColor: colors.topbar,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingVertical: 8,
    paddingHorizontal: spacing.sm,
  },
  rootsScroll: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  rootChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radii.md,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
  },
  rootChipActive: {
    backgroundColor: colors.purpleDeep,
    borderColor: colors.purple,
  },
  rootChipText: {
    color: colors.ink2,
    fontSize: 12,
    fontWeight: '600',
  },
  rootChipTextActive: {
    color: colors.white,
    fontWeight: '700',
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    backgroundColor: colors.app,
  },
  navArrows: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.panel,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 2,
    gap: 2,
  },
  navArrowBtn: {
    width: 30,
    height: 30,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navArrowDisabled: {
    opacity: 0.35,
  },
  pathBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.panel,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: spacing.md,
    height: 36,
    gap: spacing.sm,
  },
  pathText: {
    flex: 1,
    color: colors.white,
    fontFamily: 'monospace',
    fontSize: 12.5,
  },
  searchBarWrap: {
    paddingHorizontal: spacing.md,
    paddingBottom: 6,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: 8,
    gap: spacing.sm,
  },
  viewSegment: {
    flexDirection: 'row',
    backgroundColor: colors.panel,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 2,
    gap: 2,
  },
  segmentBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radii.sm,
  },
  segmentBtnActive: {
    backgroundColor: colors.purpleDeep,
  },
  toolPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.panel,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  toolPillActive: {
    backgroundColor: colors.purpleDeep,
    borderColor: colors.purple,
  },
  toolPillText: {
    color: colors.ink2,
    fontSize: 12,
    fontWeight: '600',
  },
  pasteBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: spacing.md,
    marginBottom: 8,
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: '#191438',
    borderWidth: 1,
    borderColor: colors.purple,
  },
  pasteBannerText: {
    color: colors.white,
    fontSize: 12.5,
    fontWeight: '600',
  },
  pasteBannerActions: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: spacing.md,
    marginBottom: 8,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.xs,
  },
  feedbackBannerOk: {
    backgroundColor: '#0e241b',
    borderColor: colors.green,
  },
  feedbackBannerError: {
    backgroundColor: '#2a1219',
    borderColor: colors.red,
  },
  feedbackBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  feedbackBannerTextOk: {
    color: colors.green,
  },
  feedbackBannerTextError: {
    color: colors.red,
  },
  feedbackDismissBtn: {
    padding: 4,
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
  },
  skeletonStack: {
    gap: spacing.sm,
  },
  rowsWrap: {
    gap: 6,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.panel,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
  },
  fileRowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minWidth: 0,
  },
  entrySelected: {
    backgroundColor: '#1a1438',
    borderColor: colors.purple,
  },
  checkbox: {
    width: 17,
    height: 17,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.purpleDeep,
    borderColor: colors.purple,
  },
  folderIconBox: {
    width: 30,
    height: 30,
    borderRadius: radii.sm,
    backgroundColor: '#291f0e',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileBadgeBox: {
    width: 30,
    height: 30,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  fileInfoCol: {
    flex: 1,
    gap: 1,
  },
  fileName: {
    color: colors.white,
    fontSize: 12.5,
    fontWeight: '600',
  },
  fileSubtitle: {
    color: colors.muted,
    fontSize: 10.5,
  },
  moreBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  gridCard: {
    width: '31%',
    flexGrow: 1,
    backgroundColor: colors.panel,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    alignItems: 'center',
    gap: 6,
  },
  gridName: {
    color: colors.white,
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  gridMeta: {
    color: colors.muted,
    fontSize: 10.5,
  },
  selectionDock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    margin: spacing.md,
    paddingVertical: 10,
    borderRadius: radii.lg,
    backgroundColor: '#13172e',
    borderWidth: 1,
    borderColor: colors.purple,
  },
  dockItem: {
    alignItems: 'center',
    gap: 4,
  },
  dockLabel: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '600',
  },
  storageFooterCard: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 8,
  },
  storageFooterTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  storageFooterInfo: {
    flex: 1,
  },
  storageMountTitle: {
    color: colors.white,
    fontSize: 13.5,
    fontWeight: '700',
  },
  storageMountSub: {
    color: colors.muted,
    fontSize: 11.5,
  },
  storageTrack: {
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.panel2,
    overflow: 'hidden',
  },
  storageFill: {
    height: '100%',
    borderRadius: radii.pill,
  },
  menuCard: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.panel,
    overflow: 'hidden',
  },
  modalStack: {
    gap: spacing.md,
  },
  kindRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  kindBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: radii.md,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  kindBtnActive: {
    backgroundColor: colors.purpleDeep,
    borderColor: colors.purple,
  },
  kindBtnText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '600',
  },
  codeEditor: {
    minHeight: 220,
    maxHeight: 340,
    backgroundColor: '#020810',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    padding: spacing.md,
    color: colors.ink,
    fontFamily: 'monospace',
    fontSize: 12,
    textAlignVertical: 'top',
  },
  shareUrlText: {
    color: colors.brand2,
    fontFamily: 'monospace',
    fontSize: 12.5,
    padding: spacing.md,
    backgroundColor: colors.panel,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  mutedText: {
    color: colors.muted,
    fontSize: 13,
  },
});
